# Nhật ký thay đổi – OneUSB Ubuntu

## 1.0.1 – 18/12/2026

### Mới
- Trang Giới thiệu có thêm phần tác giả, góp ý và ủng hộ (tronglong.com/ungho).

### Sửa
- Nhóm ứng dụng hiện đúng thứ tự trong danh mục (Server: Luôn có, Nên có, Thêm), bỏ nhãn "Luôn có" thừa trên từng app.

## 1.0.0 – 17/12/2026

### Mới
- Tạo USB cài Ubuntu Desktop hoặc Server, bản 24.04 LTS và 26.04 LTS, từ ISO chính thức của ubuntu.com (tự chọn bản vá mới nhất, kiểm tra SHA-256, tải tiếp được khi đứt mạng).
- Cài tự động (autoinstall): chỉ hỏi chọn ổ cài. Tài khoản, mật khẩu (lưu dạng mã hoá SHA-512), tên máy, múi giờ Việt Nam được đặt sẵn.
- Desktop: Chrome, bộ gõ tiếng Việt Bamboo, VLC, 7-Zip, LibreOffice, VS Code, Node.js, AnyDesk, Zoom, Telegram, GIMP, Inkscape, Krita, Claude Code; tự đăng nhập; cài driver.
- Server: OpenSSH (khoá SSH), tường lửa ufw, tự vá bảo mật luôn có; Docker, fail2ban, tên máy .local nên có; thêm Tailscale, Cockpit, Node.js, Claude Code.
- Lần khởi động đầu cài ứng dụng và cập nhật, bước nào hỏng thì thử lại ở lần khởi động sau (tối đa 3 lần), có file kết quả.
- Tuỳ chọn sudo không cần mật khẩu và Claude Code toàn quyền (mặc định tắt).
- Sửa USB: kiểm tra, sửa lỗi, gỡ khoá ghi, khôi phục về bình thường.
- Giao diện tiếng Việt và tiếng Anh, tông màu Ubuntu.
