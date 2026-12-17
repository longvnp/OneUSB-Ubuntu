#!/bin/bash
# OneUSB Ubuntu: chạy tay sau khi đã cài Ubuntu bằng màn hình cài bình thường.
#   sudo bash /media/$USER/ONEUSB/oneusb/setup.sh
set -eu
[ "$(id -u)" = 0 ] || { echo "Hãy chạy bằng sudo / Run with sudo: sudo bash $0"; exit 1; }
SRC=$(dirname "$(readlink -f "$0")")
mkdir -p /opt/oneusb
cp -r "$SRC"/. /opt/oneusb/
chmod 700 /opt/oneusb
cp /opt/oneusb/oneusb-firstboot.service /etc/systemd/system/oneusb-firstboot.service
systemctl daemon-reload
systemctl enable oneusb-firstboot.service
echo "OneUSB đang cài ứng dụng và cập nhật, có thể mất 10-30 phút. / Installing apps and updates, this can take 10-30 minutes."
set +e
bash /opt/oneusb/firstboot.sh
echo
cat /var/lib/oneusb/report.txt 2>/dev/null || echo "Chưa xong, sẽ thử lại khi khởi động lại máy. / Not finished, it will retry after a restart."
