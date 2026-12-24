# OneUSB Ubuntu

Tạo USB cài Ubuntu Desktop hoặc Server (24.04 LTS, 26.04 LTS) cài xong là dùng được: tài khoản, ứng dụng, cập nhật, driver được làm sẵn theo ý bạn.
*Make a USB that installs Ubuntu Desktop or Server (24.04 LTS, 26.04 LTS) ready to use: account, apps, updates and drivers set up the way you chose.*

Tác giả: longvnp · Liên hệ: https://apps.lankite.com/ · Ủng hộ: https://tronglong.com/ungho

## Cần có

- Máy Windows 10/11 64-bit để tạo USB, có Internet để tải ISO từ ubuntu.com.
- USB từ 16 GB (Desktop) hoặc 8 GB (Server).
- Máy cần cài: khởi động kiểu UEFI (hầu hết máy từ 2013), có mạng ở lần khởi động đầu để cài ứng dụng.

## Cách dùng

1. Chạy `OneUSB-Ubuntu-<phiên bản>-portable.exe`, hoặc giải nén `OneUSB-Ubuntu-<phiên bản>-win-x64.zip` rồi chạy `OneUSB-Ubuntu.exe`.
2. **Ubuntu & ứng dụng**: chọn Desktop hoặc Server, bản 26.04 hoặc 24.04, tick ứng dụng.
3. **Tải về**: bấm Tải về (ISO chính thức, kiểm tra SHA-256 với ubuntu.com) hoặc chọn file ISO có sẵn rồi bấm Kiểm tra file.
4. **USB**: chọn USB (toàn bộ dữ liệu trên USB sẽ bị xoá).
5. **Tài khoản**: tên máy, tên đăng nhập, mật khẩu, tự đăng nhập (Desktop), khoá SSH (Server), các tuỳ chọn.
6. **Xem lại & tạo**: bấm Tạo USB, bấm Yes ở hộp xin quyền admin.

Trên máy cần cài: khởi động từ USB, chọn ổ để cài (**ổ đó sẽ bị xoá**). Server hỏi thêm "Continue with autoinstall?": gõ `yes`. Ubuntu tự cài, khởi động lại, rồi cài ứng dụng, cập nhật và driver. Kết quả ghi ở `~/Desktop/OneUSB-ket-qua.txt` (Desktop) hoặc hiện khi đăng nhập SSH (Server); nhật ký ở `/var/log/oneusb-firstboot.log`.

Nếu bộ cài Desktop không tự chạy theo cấu hình (ví dụ đã cài tay), sau khi cài xong hãy cắm USB và chạy:

```bash
sudo bash /media/$USER/ONEUSB/oneusb/setup.sh
```

## ISO nằm ở đâu

Máy có ổ D: `D:\OneUSB-Ubuntu`. Không có ổ D: `%USERPROFILE%\OneUSB-Ubuntu`.

## Dành cho người phát triển

```powershell
npm install
npm test
powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-Pester -Script test/ps"
npm start
npm run release
```

`npm run release` cần 7-Zip đã cài ở `C:\Program Files\7-Zip` (hoặc đặt `SEVENZIP_DIR`) và tạo `dist\OneUSB-Ubuntu-<phiên bản>-portable.exe`, `dist\OneUSB-Ubuntu-<phiên bản>-win-x64.zip`.

Thử trên máy ảo Hyper-V (cần quyền admin): `scripts/host/vm-test.ps1` tạo máy ảo từ ISO, `scripts/host/vm-watch.ps1` chụp màn hình và gõ phím. Mật khẩu thử nằm trong `scripts/host/vm-test.config.json` (không đưa lên git).
