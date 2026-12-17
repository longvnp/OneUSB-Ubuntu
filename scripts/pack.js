// Đóng gói bản chạy được vào dist\OneUSB-Ubuntu\ bằng Electron có sẵn trong node_modules (không tải gì).
const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), out = path.join(root, 'dist', 'OneUSB-Ubuntu');
const pkg = require(path.join(root, 'package.json'));
(async () => {
  fs.rmSync(out, { recursive: true, force: true });
  fs.cpSync(path.join(root, 'node_modules', 'electron', 'dist'), out, { recursive: true });
  fs.rmSync(path.join(out, 'resources', 'default_app.asar'), { force: true });
  const exe = path.join(out, 'OneUSB-Ubuntu.exe');
  fs.renameSync(path.join(out, 'electron.exe'), exe);
  const app = path.join(out, 'resources', 'app');
  for (const p of ['package.json', 'src', 'catalog', 'scripts/host', 'scripts/target', 'assets'])
    // Công cụ thử máy ảo (vm-*, make-payload, file cấu hình thử có mật khẩu) không đi theo bản phát hành.
    fs.cpSync(path.join(root, p), path.join(app, p), { recursive: true, filter: f => !/[\\/](vm-[^\\/]*|make-payload\.js)$/.test(f) });
  // 7-Zip đi kèm để bung ISO lên USB (7z.exe + 7z.dll từ bản 7-Zip đã cài trên máy đóng gói).
  const sz = process.env.SEVENZIP_DIR || 'C:\\Program Files\\7-Zip';
  const zdir = path.join(app, 'bundled', '7zip');
  fs.mkdirSync(zdir, { recursive: true });
  for (const f of ['7z.exe', '7z.dll', 'License.txt']) {
    if (!fs.existsSync(path.join(sz, f))) throw new Error('Không thấy ' + path.join(sz, f) + ' (cài 7-Zip hoặc đặt SEVENZIP_DIR)');
    fs.copyFileSync(path.join(sz, f), path.join(zdir, f));
  }
  // Đặt icon và thông tin phiên bản cho file .exe (thay icon Electron mặc định).
  const mod = await import('rcedit');
  await (mod.rcedit || mod.default)(exe, {
    icon: path.join(root, 'assets', 'icon.ico'),
    'version-string': { ProductName: 'OneUSB Ubuntu', FileDescription: 'OneUSB Ubuntu', CompanyName: 'longvnp', OriginalFilename: 'OneUSB-Ubuntu.exe', InternalName: 'OneUSB-Ubuntu' },
    'file-version': pkg.version, 'product-version': pkg.version,
  });
  console.log('OK', exe);
  // --zip: nén thư mục app thành file phát hành dist\OneUSB-Ubuntu-<phiên bản>-win-x64.zip (dùng tar có sẵn trong Windows).
  if (process.argv.includes('--zip')) {
    const zip = path.join(root, 'dist', `OneUSB-Ubuntu-${pkg.version}-win-x64.zip`);
    fs.rmSync(zip, { force: true });
    require('node:child_process').execFileSync(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-a', '-cf', zip, '-C', path.join(root, 'dist'), 'OneUSB-Ubuntu'], { stdio: 'inherit' });
    console.log('ZIP', zip, Math.round(fs.statSync(zip).size / 2 ** 20) + ' MB');
  }
  // --portable: gói thư mục app thành một file .exe chạy ngay (tự giải nén tạm khi mở), dist\OneUSB-Ubuntu-<phiên bản>-portable.exe.
  if (process.argv.includes('--portable')) {
    const { build, Platform } = require('electron-builder');
    const name = `OneUSB-Ubuntu-${pkg.version}-portable.exe`, tmpOut = path.join(root, 'dist', 'portable-build');
    fs.rmSync(tmpOut, { recursive: true, force: true });
    // executableName phải khớp tên file .exe trong thư mục app, không thì bản portable mở lên là thoát ngay.
    await build({ targets: Platform.WINDOWS.createTarget('portable', require('builder-util').Arch.x64), prepackaged: out, publish: 'never',
      config: { appId: 'com.tronglong.oneusb-ubuntu', productName: 'OneUSB Ubuntu', executableName: 'OneUSB-Ubuntu', copyright: 'longvnp', directories: { output: tmpOut },
        win: { icon: path.join(root, 'assets', 'icon.ico'), signAndEditExecutable: false }, portable: { artifactName: name, unpackDirName: 'OneUSB-Ubuntu' } } });
    const dest = path.join(root, 'dist', name);
    fs.rmSync(dest, { force: true }); fs.renameSync(path.join(tmpOut, name), dest); fs.rmSync(tmpOut, { recursive: true, force: true });
    console.log('PORTABLE', dest, Math.round(fs.statSync(dest).size / 2 ** 20) + ' MB');
  }
})().catch(e => { console.error(e); process.exit(1); });
