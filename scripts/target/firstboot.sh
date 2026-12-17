#!/bin/bash
# OneUSB Ubuntu: chạy ở lần khởi động đầu (dịch vụ oneusb-firstboot) hoặc từ setup.sh.
# Cài app đã chọn, cập nhật, driver, tự đăng nhập... Việc nào xong thì đánh dấu, lần sau không làm lại.
# Còn việc lỗi thì thử lại ở lần khởi động sau, tối đa 3 lần, rồi ghi báo cáo.
set -u
LOG=/var/log/oneusb-firstboot.log
if [ -t 1 ]; then exec > >(tee -a "$LOG") 2>&1; else exec >>"$LOG" 2>&1; fi
DIR=$(dirname "$(readlink -f "$0")")
STATE=/var/lib/oneusb
mkdir -p "$STATE/ok"
. "$DIR/config.env"
. "$DIR/apps.sh"
export DEBIAN_FRONTEND=noninteractive
echo "=== OneUSB firstboot $(date -Is) ==="

U=$(getent passwd 1000 | cut -d: -f1)
H=$(getent passwd 1000 | cut -d: -f6)
[ -n "$U" ] || { echo "Không thấy tài khoản người dùng (uid 1000)."; exit 1; }
echo "Tài khoản: $U ($H)"

# ---- Hàm dùng chung cho lệnh cài app ----
# Máy chủ gói gần nhất (ví dụ vn.archive.ubuntu.com) đôi khi ngắt giữa chừng: apt tự thử lại từng file,
# hỏng lần 2 thì chuyển sang archive.ubuntu.com rồi thử lần cuối.
use_main_mirror() {
  sed -i -E 's#https?://[a-z]{2}\.archive\.ubuntu\.com#http://archive.ubuntu.com#g' /etc/apt/sources.list.d/*.sources /etc/apt/sources.list 2>/dev/null
  echo "Chuyển sang máy chủ gói archive.ubuntu.com"
}
apt_retry() {
  local n
  for n in 1 2 3; do
    "$@" && return 0
    [ "$n" = 2 ] && use_main_mirror
    sleep 10; apt-get -o DPkg::Lock::Timeout=600 update
  done
  return 1
}
apt_install() { apt_retry apt-get -o DPkg::Lock::Timeout=600 install -y "$@"; }
fetch() {
  if command -v curl >/dev/null; then curl -fsSL --retry 5 --retry-delay 5 -o "$2" "$1"
  else wget -q --tries=5 -O "$2" "$1"; fi
}
# add_repo <tên> <địa chỉ khoá> "<địa chỉ kho> <dòng> <thành phần>"
add_repo() {
  fetch "$2" "/tmp/$1.key" && gpg --dearmor --yes -o "/usr/share/keyrings/$1.gpg" "/tmp/$1.key" &&
  echo "deb [arch=amd64 signed-by=/usr/share/keyrings/$1.gpg] $3" > "/etc/apt/sources.list.d/$1.list" &&
  apt-get -o DPkg::Lock::Timeout=600 update
}
as_user() { sudo -iu "$U" bash -c "$1"; }

FAILED=()
# step <mã> <tên hiển thị> <lệnh...>: bỏ qua nếu đã xong; ghi kết quả.
step() {
  local id=$1 name=$2; shift 2
  [ -f "$STATE/ok/$id" ] && { echo "--- $name: đã xong trước đó"; return 0; }
  echo "--- $name"
  if "$@"; then touch "$STATE/ok/$id"; echo "--- $name: OK"
  else echo "--- $name: LỖI"; FAILED+=("$name"); fi
}

# ---- Chờ mạng (tối đa 10 phút) ----
# (Ubuntu Desktop 26.04 không có sẵn curl, nên thử kết nối bằng bash.)
for i in $(seq 1 120); do timeout 5 bash -c 'exec 3<>/dev/tcp/archive.ubuntu.com/80' 2>/dev/null && break; sleep 5; done
printf 'Acquire::Retries "10";\n' > /etc/apt/apt.conf.d/80-oneusb-retries
apt-get -o DPkg::Lock::Timeout=600 update
command -v curl >/dev/null || apt_install curl ca-certificates

do_update() { apt_retry apt-get -o DPkg::Lock::Timeout=600 -y full-upgrade && apt-get -y autoremove; }
do_drivers() { apt_install ubuntu-drivers-common && ubuntu-drivers install; }
do_timezone() { timedatectl set-timezone Asia/Ho_Chi_Minh; }
# Server: bộ cài mặc định chỉ cấp khoảng một nửa nhóm LVM cho /. Nới ra hết phần còn trống.
do_grow_root() {
  local lv; lv=$(findmnt -no SOURCE /)
  lvs "$lv" >/dev/null 2>&1 || return 0
  local free; free=$(vgs --noheadings --units b --nosuffix -o vg_free "$(lvs --noheadings -o vg_name "$lv" | tr -d ' ')" | tr -d ' ')
  [ "${free:-0}" -gt $((1024*1024*1024)) ] || return 0
  lvextend -r -l +100%FREE "$lv"
}
do_autologin() {
  [ -f /etc/gdm3/custom.conf ] || return 0
  sed -i '/^AutomaticLogin/d' /etc/gdm3/custom.conf &&
  sed -i "s/^\[daemon\]/[daemon]\nAutomaticLoginEnable=true\nAutomaticLogin=$U/" /etc/gdm3/custom.conf
}
do_nopasswd() {
  echo "$U ALL=(ALL) NOPASSWD:ALL" > "/etc/sudoers.d/90-$U-nopasswd" && chmod 440 "/etc/sudoers.d/90-$U-nopasswd" &&
  visudo -cf "/etc/sudoers.d/90-$U-nopasswd" || { rm -f "/etc/sudoers.d/90-$U-nopasswd"; return 1; }
}
do_claude_full() {
  install -d -o "$U" -g "$U" "$H/.claude" &&
  { [ -f "$H/.claude/settings.json" ] || printf '{\n  "permissions": {\n    "defaultMode": "bypassPermissions"\n  }\n}\n' > "$H/.claude/settings.json"; } &&
  chown -R "$U:$U" "$H/.claude"
}

[ "$UPDATE" = 1 ] && step update "Cập nhật toàn bộ / Full update" do_update
for pair in "${APP_NAMES[@]}"; do
  fn=${pair%%=*}; step "app-$fn" "${pair#*=}" "app_$fn"
done
[ "$DRIVERS" = 1 ] && step drivers "Driver" do_drivers
[ "$KIND" = server ] && step grow-root "Dùng hết dung lượng ổ cho hệ thống / Use the whole disk for the system" do_grow_root
[ "$VNTIME" = 1 ] && step timezone "Múi giờ Việt Nam / Vietnam time zone" do_timezone
[ "$AUTOLOGIN" = 1 ] && step autologin "Tự đăng nhập / Auto login" do_autologin
[ "$NOPASSWD" = 1 ] && step nopasswd "sudo không cần mật khẩu / passwordless sudo" do_nopasswd
[ "$CLAUDE_FULL" = 1 ] && step claude-full "Claude Code toàn quyền / full permissions" do_claude_full

# ---- Báo cáo ----
TRIES=$(( $(cat "$STATE/tries" 2>/dev/null || echo 0) + 1 )); echo "$TRIES" > "$STATE/tries"
if [ ${#FAILED[@]} -gt 0 ] && [ "$TRIES" -lt 3 ]; then
  echo "=== CHƯA XONG (lần $TRIES/3), thử lại ở lần khởi động sau: ${FAILED[*]}"; exit 1
fi
{
  echo "OneUSB Ubuntu - $(date '+%d/%m/%Y %H:%M')"
  if [ ${#FAILED[@]} -eq 0 ]; then echo "Đã cài xong mọi thứ. / Everything is installed."
  else echo "Chưa cài được / Could not install:"; printf ' - %s\n' "${FAILED[@]}"; echo "Chi tiết / Details: $LOG"; fi
} > "$STATE/report.txt"
if [ "$KIND" = desktop ]; then
  install -d -o "$U" -g "$U" "$H/Desktop" && cp "$STATE/report.txt" "$H/Desktop/OneUSB-ket-qua.txt" && chown "$U:$U" "$H/Desktop/OneUSB-ket-qua.txt"
else
  printf '#!/bin/sh\ncat %s\n' "$STATE/report.txt" > /etc/update-motd.d/99-oneusb && chmod 755 /etc/update-motd.d/99-oneusb
fi
touch "$STATE/done"
echo "=== XONG $(date -Is) ==="
[ -f /var/run/reboot-required ] && [ ! -t 1 ] && shutdown -r +1 "OneUSB: restarting to finish updates"
exit 0
