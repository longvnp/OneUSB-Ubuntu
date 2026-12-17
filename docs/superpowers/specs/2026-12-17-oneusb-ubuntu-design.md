# OneUSB Ubuntu – thiết kế

Ngày: 17/12/2026. Trạng thái: chờ duyệt.

## Mục đích

OneUSB hiện chỉ tạo USB cài Windows 11. Chủ app cũng cài lại máy Ubuntu, nhất là homeserver, và muốn làm việc đó nhanh như với Windows: cắm USB, chọn ổ, phần còn lại tự chạy. Kết quả mong muốn là app **OneUSB Ubuntu**. Đây là một app riêng, cùng họ OneUSB, tạo USB cài Ubuntu tự động cho 4 bản:

| | 24.04 LTS | 26.04 LTS |
|---|---|---|
| Desktop | có | có |
| Server | có | có |

## Mục tiêu

- Một app Windows (Electron, giống OneUSB) cho chọn bản Ubuntu, ứng dụng, tài khoản, USB, rồi tạo USB cài tự động.
- **Desktop:** tự tạo tài khoản và tự đăng nhập, cài ứng dụng đã tick, cập nhật hệ thống, cài driver, múi giờ Việt Nam, có bộ gõ tiếng Việt. Xong thì để báo cáo trên Desktop.
- **Server:** chỉ những gì máy chủ cần. Có SSH, tường lửa, tự vá bảo mật, Docker, cùng một số tuỳ chọn cho máy chủ. Xong thì ghi log và báo trong lời chào khi đăng nhập (motd).
- Tự tải đúng ISO từ ubuntu.com và kiểm tra SHA-256.
- Có công cụ sửa USB, giao diện EN/VI, bản portable và bản zip, trang web riêng.

## Không làm (non-goals)

- **Cài lại từ ổ cứng (không cần USB):** Ubuntu không có công cụ chính thức. Cách làm tay phải sửa GRUB và chia lại ổ, quá rủi ro, nên bỏ hẳn.
- Hỗ trợ BIOS cũ (Legacy). Chỉ hỗ trợ UEFI, giống OneUSB Windows.
- Bản Ubuntu khác (Kubuntu, Xubuntu…), bản không phải LTS, máy ARM.
- Cài app khi không có Internet. App được cài ở lần khởi động đầu, nên máy cần có mạng.
- Gộp chung mã nguồn với OneUSB (đã chọn cách 1, xem phần Các cách làm).

## Không được xảy ra (anti-goals)

- Tự xoá ổ cứng máy đích mà người dùng không chọn. Bước **chọn ổ cài (storage) luôn để người dùng tự làm** trên màn hình cài, giống bên Windows.
- Ghi đè hay xoá USB khi người dùng chưa xác nhận, hoặc ghi nhầm vào ổ không phải USB.
- Làm hỏng hoặc thay đổi OneUSB (Windows).
- Mở SSH bằng mật khẩu ra Internet khi người dùng đã đưa khoá SSH.

## Các cách làm đã cân nhắc

1. **Chép OneUSB sang thư mục mới, bỏ phần Windows, thêm phần Ubuntu.** *(Đã chọn)* Nhanh, không đụng OneUSB đang được sửa (OTA). Đổi lại, lỗi ở phần chung phải sửa ở hai nơi.
2. Một mã nguồn chung, build ra hai app. Sửa một lần là có ở cả hai, nhưng phải tách lại cấu trúc OneUSB ngay lúc phiên khác đang sửa nó.
3. Viết mới hoàn toàn. Phải làm lại những phần đã chạy tốt.

Chủ app chọn **cách 1**.

## Đã quyết

### Nơi đặt và tên

- Thư mục: `D:\claude\OneUSB-Ubuntu`, git riêng. Tạo repo GitHub riêng tư **chỉ khi chủ app đồng ý**.
- Tên app và file: `OneUSB Ubuntu`, `OneUSB-Ubuntu.exe`. Gói phát hành: `OneUSB-Ubuntu-<ver>-portable.exe` và `OneUSB-Ubuntu-<ver>-win-x64.zip`. Bắt đầu từ phiên bản 1.0.0.
- Lấy từ OneUSB bản đã đẩy lên GitHub (commit 7205b7d), **không lấy những file OTA chưa commit**. Giữ lại: khung Electron, giao diện, i18n, chọn và ghi USB, sửa USB, nút chạy quyền admin, đóng gói (pack.js, portable), cách làm web. Bỏ: ISO Windows và Media Creation Tool, phiên bản Windows, unattend.xml, chế độ cài từ ổ cứng, payload `$OEM$`, scripts PowerShell chạy trên máy đích, PC Smart Boost.

### Các bước trong app

0. Giới thiệu.
1. **Ubuntu và ứng dụng.** Chọn Desktop hoặc Server (radio), chọn 24.04 hoặc 26.04 (radio, mặc định 26.04). Danh sách ứng dụng đổi theo Desktop/Server.
2. **Tải về.** Tải ISO mới nhất của dòng đã chọn (bản vá cao nhất trong `SHA256SUMS`, ví dụ 24.04.5 hay 26.04.1). Kiểm tra SHA-256 và cho chọn file ISO có sẵn. Nếu file có sẵn trùng tên trong SHA256SUMS thì kiểm tra mã luôn. Không tải trước bộ cài app.
3. **USB.** Chọn USB, công cụ sửa USB, cho biết dung lượng cần: Server ≥ 8 GB, Desktop ≥ 16 GB.
4. **Tài khoản.** Gồm tên máy, tên đăng nhập, mật khẩu (bắt buộc, vì Ubuntu cần mật khẩu cho sudo), tự đăng nhập (chỉ Desktop, mặc định bật), khoá SSH công khai (chỉ Server, không bắt buộc), múi giờ Việt Nam (mặc định bật).
5. **Xem lại và tạo.**

### USB

- Một phân vùng FAT32 (MBR), giải nén toàn bộ ISO vào bằng 7-Zip, trừ `[BOOT]`, giống `D:\OS\Write-UbuntuUSB.ps1` đã chạy tốt.
- Thêm `autoinstall.yaml` ở gốc USB và thư mục `oneusb/` chứa script lần đầu, cấu hình đã chọn, danh sách app.
- Kiểm tra sau khi ghi: số file và tổng dung lượng khớp với ISO, có đủ các file bắt buộc.
- Nếu có file trong ISO lớn hơn 4 GB thì FAT32 không chứa được. App phải dừng và báo rõ, không ghi dở.

### Cài tự động (autoinstall)

- `interactive-sections: [storage]`: người dùng tự chọn ổ. Các phần còn lại tự điền: locale `en_US.UTF-8`, bàn phím `us`, múi giờ, identity (mật khẩu lưu dạng hash SHA-512, không lưu chữ thô), SSH.
- `late-commands`: chép `oneusb/` vào `/opt/oneusb`, bật service `oneusb-firstboot`.
- **Lần khởi động đầu** (`oneusb-firstboot.service`, chạy lại sau mỗi lần khởi động cho tới khi xong, giống `firstboot.sh` hiện có):
  1. Chờ mạng (tối đa 10 phút).
  2. Cập nhật toàn bộ (`apt full-upgrade`) nếu bật tuỳ chọn cập nhật.
  3. Cài từng app đã tick. App lỗi thì ghi lại rồi làm tiếp app sau.
  4. Desktop: cài driver (`ubuntu-drivers install`) nếu bật, bật tự đăng nhập GDM nếu bật.
  5. Ghi báo cáo, đánh dấu xong, rồi khởi động lại nếu cần (khi có kernel mới hoặc driver mới).
- Log: `/var/log/oneusb-firstboot.log`.

### Ứng dụng Desktop (danh sách ban đầu)

| Nhóm | App | Mặc định |
|---|---|---|
| Cơ bản | Google Chrome, bộ gõ tiếng Việt (ibus-bamboo), VLC, 7-Zip, LibreOffice | tick |
| Cơ bản | Firefox (có sẵn) | – |
| Công cụ | VS Code, Node.js LTS, AnyDesk, Zoom | – |
| Đồ hoạ | GIMP, Inkscape, Krita | – |
| Chat | Telegram | – |
| AI | Claude Code | – |

Không có bản Linux nên không đưa vào: Zalo, Microsoft Office, PC Smart Boost, Adobe, CapCut, UniKey (đã thay bằng ibus-bamboo).

### Server

- Luôn cài: `openssh-server`, `ufw` (chỉ mở SSH), `unattended-upgrades` (vá bảo mật), `curl git htop tmux jq unzip`.
- SSH: nếu có khoá SSH thì tắt đăng nhập bằng mật khẩu, nếu không thì giữ đăng nhập bằng mật khẩu.
- Tuỳ chọn tick: Docker + Compose (mặc định tick, cấu hình log như homeserver, tạo `/srv/stacks`), fail2ban (tick), avahi/mDNS `tên-máy.local` (tick, mở 5353/udp), Claude Code, Tailscale, Cockpit (quản lý qua web, cổng 9090, mở ufw khi tick), Node.js LTS.
- **Quyền cao (chủ app quyết: ô tick, mặc định TẮT):** "sudo không cần mật khẩu" và "Claude Code toàn quyền (bypassPermissions)". Ô thứ hai chỉ hiện khi tick Claude Code. Áp dụng cho cả Desktop. Không chép `CLAUDE.md` của homeserver.
- Báo cáo: dòng trạng thái trong motd và log.

### Nguồn cài app

Ưu tiên kho Ubuntu (apt). Kế đến là kho chính thức của hãng (Chrome, VS Code, AnyDesk, Docker, Tailscale, NodeSource). Cuối cùng là snap, chỉ khi hãng chỉ phát hành snap (Telegram). ibus-bamboo lấy từ PPA chính thức của dự án. Mỗi app nằm trong một file mô tả (`catalog/apps.json`), có id, tên, nhóm, desktop/server, và lệnh cài.

### Web

- `tronglong.com/oneusb-ubuntu` có `latest.json` (chỉ để trang web hiện link tải; *quyết định của người làm:* bản 1.0.0 chưa có tự cập nhật, sẽ chép từ OneUSB khi OTA bên đó xong), ảnh từng bước, bản EN/VI. Làm giống trang OneUSB.
- Trang OneUSB và trang chủ có link sang.
- Hỏi trước khi đăng web và đẩy GitHub.

### Kiểm thử

- Test tự động (node --test): tạo autoinstall.yaml, hash mật khẩu, chọn ISO mới nhất từ SHA256SUMS, chọn app, kiểm tra USB/file > 4 GB.
- Chạy thử trong máy ảo Hyper-V (Gen 2, Secure Boot dùng mẫu "Microsoft UEFI Certificate Authority"), ít nhất Server 26.04 và Desktop 24.04. Chủ app có thể bỏ qua bước này như lần trước.

## Để người làm tự quyết

- Bố cục cụ thể của giao diện, chữ trong giao diện (giữ giọng văn OneUSB).
- Lệnh cài chính xác của từng app.
- Cách ghi USB cụ thể (PowerShell + 7-Zip như script cũ, chạy quyền admin qua UAC giống OneUSB).
- Định dạng file báo cáo.

## Rủi ro cần kiểm tra sớm (làm trước giao diện)

- **Desktop có cho người dùng tự chọn ổ khi cài tự động không?** Thử trên máy ảo với 24.04 và 26.04: bộ cài Desktop (giao diện Flutter, lõi subiquity) có nhận `autoinstall.yaml` (ở gốc USB, hoặc qua tham số `autoinstall` trong `grub.cfg`) cùng `interactive-sections: [storage]` hay không.
  - Nếu được: Desktop tự động giống Server.
  - **Nếu không (chủ app đã chọn): Desktop cài tay một phần.** USB không có `autoinstall.yaml` cho Desktop; người dùng tự đi qua màn hình cài Ubuntu như bình thường, kể cả tài khoản. Sau lần đăng nhập đầu, mở Terminal chạy một lệnh duy nhất từ USB (ví dụ `sudo bash /media/$USER/<nhãn USB>/oneusb/setup.sh`), lệnh này làm toàn bộ phần "lần khởi động đầu" (app, cập nhật, driver, múi giờ, tự đăng nhập). App OneUSB Ubuntu ghi rõ lệnh này ở bước Xem lại và trong file `HUONG-DAN.txt` trên USB. Bước Tài khoản khi đó chỉ còn các tuỳ chọn, không hỏi tên/mật khẩu cho Desktop.
- Có file nào trong ISO Desktop lớn hơn 4 GB không.
