const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const { execFile } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createUsb } = require('./core/create');
const { loadCatalog, appsFor } = require('./core/catalog');
const { buildJob } = require('./core/job');
const { repairUsb } = require('./core/repair');
const { parseSums, pickIso, isoInfo, sumsUrl } = require('./core/releases');
const { sha256File, downloadIso } = require('./core/iso');
const update = require('./core/update');
// Kho ISO: ổ D nếu máy có, không thì thư mục OneUSB-Ubuntu trong hồ sơ người dùng.
const ISO_DIR = process.env.ONEUSB_HOME || (fs.existsSync('D:\\') ? 'D:\\OneUSB-Ubuntu' : path.join(os.homedir(), 'OneUSB-Ubuntu'));
const ROOT = path.join(__dirname, '..');
const CATALOG = path.join(ROOT, 'catalog', 'apps.json');
// 7-Zip đi kèm app (bản đóng gói), khi chạy từ mã nguồn thì dùng 7-Zip đã cài.
const SEVEN_ZIP = [path.join(ROOT, 'bundled', '7zip', '7z.exe'), 'C:\\Program Files\\7-Zip\\7z.exe'].find(p => fs.existsSync(p)) || path.join(ROOT, 'bundled', '7zip', '7z.exe');
const tr = (lang, vi, en) => (lang === 'vi' ? vi : en);

// Chỉ đọc thông tin USB, không ghi gì.
const QUERY = `
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$usb = @(Get-CimInstance Win32_DiskDrive | Where-Object { $_.InterfaceType -eq 'USB' -and $_.Size } |
  ForEach-Object { @{ model = $_.Model; serial = "$($_.SerialNumber)".Trim(); size = [double]$_.Size } })
@{ usb = $usb } | ConvertTo-Json -Depth 4
`;
const listTargets = () => new Promise((resolve, reject) => {
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', QUERY], { windowsHide: true, timeout: 20000 },
    (err, out) => { if (err) return reject(err); try { const r = JSON.parse(out); resolve({ usb: [].concat(r.usb || []) }); } catch (e) { reject(e); } });
});

ipcMain.handle('catalog', (_e, kind) => {
  const cat = loadCatalog(CATALOG);
  return { groups: cat.groups, apps: appsFor(cat, kind === 'server' ? 'server' : 'desktop').map(({ run, ...a }) => a) };
});
ipcMain.handle('targets', listTargets);
ipcMain.handle('app:version', () => app.getVersion());
ipcMain.handle('validate', (_e, form, lang) => {
  try { buildJob(form, lang); return { ok: true }; } catch (e) { return { ok: false, error: e.message }; }
});

// ---- ISO: bản mới nhất trên ubuntu.com, file có sẵn trong kho, tải về có kiểm tra mã ----
const sumsCache = {};
async function latest(series) {
  const c = sumsCache[series];
  if (c && Date.now() - c.at < 30 * 60e3) return c.sums;
  const res = await fetch(sumsUrl(series));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const sums = parseSums(await res.text());
  sumsCache[series] = { at: Date.now(), sums };
  return sums;
}
// Ghi nhớ file đã kiểm tra mã (theo kích thước + thời gian sửa) để không phải tính lại mỗi lần.
const verified = new Map();
const stamp = f => { const s = fs.statSync(f); return `${s.size}:${s.mtimeMs}`; };
function localIsos(kind, series) {
  try {
    return fs.readdirSync(ISO_DIR).filter(n => { const i = isoInfo(n); return i && i.kind === kind && i.series === series; })
      .map(n => path.join(ISO_DIR, n));
  } catch { return []; }
}
ipcMain.handle('iso:status', async (_e, kind, series) => {
  let want = null, error = null;
  try { want = pickIso(await latest(series), { kind, series }); } catch (e) { error = e.message; }
  const have = localIsos(kind, series);
  const best = want && have.find(p => path.basename(p) === want.name);
  const file = best || have.sort().pop() || null;
  return { latest: want, file, isLatest: !!best, verified: !!file && verified.get(file) === stamp(file), dir: ISO_DIR, offline: !!error };
});
let dl = null;
ipcMain.handle('iso:download', async (e, kind, series, lang) => {
  if (dl) return { ok: false, error: tr(lang, 'Đang tải rồi.', 'Already downloading.') };
  dl = new AbortController();
  try {
    const want = pickIso(await latest(series), { kind, series });
    fs.mkdirSync(ISO_DIR, { recursive: true });
    const dest = path.join(ISO_DIR, want.name);
    await downloadIso({ url: want.url, dest, sha256: want.sha256, signal: dl.signal,
      onProgress: p => { if (!e.sender.isDestroyed()) e.sender.send('iso:progress', p); } });
    verified.set(dest, stamp(dest));
    return { ok: true, file: dest };
  } catch (err) {
    if (dl.signal.aborted) return { ok: false, stopped: true };
    return { ok: false, error: tr(lang, 'Không tải được ISO: ', 'Could not download the ISO: ') + (/SHA-256/.test(err.message) ? tr(lang, 'file tải về bị lỗi (mã SHA-256 không khớp), đã xoá. Hãy tải lại.', 'the file is damaged (SHA-256 mismatch) and was deleted. Download again.') : err.message) };
  } finally { dl = null; }
});
ipcMain.handle('iso:cancel', () => { if (dl) dl.abort(); return true; });
// Kiểm tra mã một file ISO có sẵn so với danh sách của ubuntu.com.
ipcMain.handle('iso:verify', async (e, file, lang) => {
  try {
    const info = isoInfo(file);
    if (!info) throw new Error(tr(lang, 'Tên file không phải ISO Ubuntu chính thức (ví dụ ubuntu-26.04.1-desktop-amd64.iso).', 'The file name is not an official Ubuntu ISO (for example ubuntu-26.04.1-desktop-amd64.iso).'));
    const entry = (await latest(info.series)).find(s => s.name === path.basename(file));
    if (!entry) throw new Error(tr(lang, 'ubuntu.com không còn liệt kê file này, không kiểm tra được mã. Hãy tải bản mới.', 'ubuntu.com no longer lists this file, so it cannot be checked. Download the new one.'));
    const got = await sha256File(file, (d, t) => { if (!e.sender.isDestroyed()) e.sender.send('iso:progress', { phase: 'verify', done: d, total: t }); });
    if (got !== entry.sha256) throw new Error(tr(lang, 'Mã SHA-256 không khớp: file bị hỏng hoặc bị sửa. Hãy tải lại.', 'SHA-256 does not match: the file is damaged or modified. Download it again.'));
    verified.set(file, stamp(file));
    return { ok: true, info };
  } catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle('iso:pick', async (e, lang) => {
  const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
    title: tr(lang, 'Chọn file ISO Ubuntu', 'Choose the Ubuntu ISO file'), defaultPath: fs.existsSync(ISO_DIR) ? ISO_DIR : undefined,
    properties: ['openFile'], filters: [{ name: 'ISO', extensions: ['iso'] }] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('folder:open', () => { fs.mkdirSync(ISO_DIR, { recursive: true }); return shell.openPath(ISO_DIR); });

// Chỉ mở đúng các địa chỉ web đã duyệt.
const LINKS = new Set(['https://tronglong.com/oneusb-ubuntu', 'https://tronglong.com/ungho', 'https://apps.lankite.com/']);
ipcMain.handle('link:open', (_e, url) => (LINKS.has(url) ? shell.openExternal(url).then(() => true) : false));

// Chạy lại app với quyền admin: một lần bấm Yes, sau đó tạo hay sửa USB không phải xin quyền nữa.
const isAdmin = () => new Promise(r => execFile('net.exe', ['session'], { windowsHide: true }, err => r(!err)));
ipcMain.handle('admin:status', isAdmin);
ipcMain.handle('admin:relaunch', async () => {
  if (busy) return { ok: false, busy: true };
  const args = process.argv.slice(1).filter(a => !a.startsWith('--remote-debugging'));
  const ps = `$a = @($env:ONEUSB_ARGS | ConvertFrom-Json | ForEach-Object { '"' + $_ + '"' })
if ($a.Count) { Start-Process -FilePath $env:ONEUSB_EXE -ArgumentList $a -Verb RunAs -ErrorAction Stop }
else { Start-Process -FilePath $env:ONEUSB_EXE -Verb RunAs -ErrorAction Stop }`;
  // Bản portable: chạy lại chính file .exe portable, không chạy file đã giải nén tạm.
  const ok = await new Promise(r => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps],
    { windowsHide: true, env: { ...process.env, ONEUSB_EXE: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath, ONEUSB_ARGS: JSON.stringify(args) } }, err => r(!err)));
  if (ok) setTimeout(() => app.quit(), 300);
  return { ok };
});

const NEED_GB = { desktop: 16, server: 8 };
let busy = false;

// ---- Tự cập nhật (OTA) từ tronglong.com. Chỉ bản đã đóng gói; bản portable thay file .exe, bản thư mục chép đè. ----
const DOWNLOAD_PAGE = 'https://tronglong.com/oneusb-ubuntu';
const PORTABLE = process.env.PORTABLE_EXECUTABLE_FILE || '';
let offer = null, updating = false;
ipcMain.handle('update:check', async () => {
  if (!app.isPackaged) return null;
  offer = await update.checkLatest({ current: app.getVersion(), portable: !!PORTABLE });
  return offer && { version: offer.version, mb: offer.asset.mb };
});
const canWrite = dir => { const p = path.join(dir, `.oneusb-write-${process.pid}`); try { fs.writeFileSync(p, ''); fs.rmSync(p); return true; } catch { return false; } };
ipcMain.handle('update:install', async (e, lang) => {
  if (!offer || updating) return { ok: false };
  if (busy || dl) return { ok: false, error: tr(lang, 'Đang tạo USB hoặc tải ISO. Đợi xong rồi cập nhật.', 'Creating a USB or downloading an ISO. Update when it finishes.') };
  const win = BrowserWindow.fromWebContents(e.sender), { version, asset } = offer;
  const { response } = await dialog.showMessageBox(win, { type: 'info', buttons: [tr(lang, 'Để sau', 'Later'), tr(lang, 'Cập nhật', 'Update')], defaultId: 1, cancelId: 0,
    message: tr(lang, `Cập nhật OneUSB Ubuntu ${app.getVersion()} lên ${version}?`, `Update OneUSB Ubuntu ${app.getVersion()} to ${version}?`),
    detail: tr(lang, `Tải khoảng ${asset.mb || '?'} MB từ tronglong.com. Xong app tự đóng rồi mở lại bản mới. Có lỗi thì bản cũ được giữ nguyên.`, `Downloads about ${asset.mb || '?'} MB from tronglong.com. Then the app closes and reopens on the new version. If anything fails, the current version is kept.`) });
  if (response !== 1) return { ok: false, cancelled: true };
  const target = PORTABLE || path.dirname(process.execPath);
  if (!canWrite(PORTABLE ? path.dirname(PORTABLE) : target)) {
    shell.openExternal(DOWNLOAD_PAGE);
    return { ok: false, error: tr(lang, `Không ghi được vào ${path.dirname(target)}, nên app không tự cập nhật được. Đã mở trang tải bản mới trên trình duyệt.`, `Cannot write to ${path.dirname(target)}, so the app cannot update itself. The download page is open in your browser.`) };
  }
  updating = true;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oneusb-uupdate-'));
  try {
    const onProgress = p => { if (!e.sender.isDestroyed()) e.sender.send('update:progress', p); };
    let fresh;
    if (PORTABLE) fresh = await update.download({ url: asset.url, sha256: asset.sha256, dest: PORTABLE + '.new', onProgress });
    else {
      const zip = await update.download({ url: asset.url, sha256: asset.sha256, dest: path.join(tmp, asset.name), onProgress });
      await new Promise((r, j) => execFile(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', zip, '-C', tmp], { windowsHide: true }, err => err ? j(err) : r()));
      fresh = path.join(tmp, 'OneUSB-Ubuntu');
      if (!fs.existsSync(path.join(fresh, 'OneUSB-Ubuntu.exe'))) throw new Error('OneUSB-Ubuntu.exe not found in the downloaded zip.');
      fs.rmSync(zip, { force: true });
    }
    const script = path.join(tmp, 'self-update.ps1');
    fs.copyFileSync(path.join(ROOT, 'scripts', 'host', 'self-update.ps1'), script);
    // Chạy script qua Start-Process để nó sống tiếp sau khi app thoát (spawn detached làm PowerShell thoát ngay).
    const env = { ...process.env, ONEUSB_UPD_SCRIPT: script, ONEUSB_UPD_KIND: PORTABLE ? 'portable' : 'folder', ONEUSB_UPD_PID: String(process.pid),
      ONEUSB_UPD_NEW: fresh, ONEUSB_UPD_TARGET: target, ONEUSB_UPD_START: PORTABLE || path.join(target, 'OneUSB-Ubuntu.exe'),
      ONEUSB_UPD_LOG: path.join(os.tmpdir(), 'oneusb-uupdate.log') };
    await new Promise((r, j) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      `Start-Process powershell.exe -WindowStyle Hidden -ArgumentList ('-NoProfile -ExecutionPolicy Bypass -File "' + $env:ONEUSB_UPD_SCRIPT + '"')`],
      { windowsHide: true, env }, err => err ? j(err) : r()));
    setTimeout(() => app.quit(), 300);
    return { ok: true };
  } catch (err) {
    updating = false;
    if (PORTABLE) fs.rmSync(PORTABLE + '.new', { force: true });
    fs.rmSync(tmp, { recursive: true, force: true });
    return { ok: false, error: tr(lang, `Cập nhật không thành công, bản hiện tại được giữ nguyên. ${err.message}`, `The update failed; the current version is kept. ${err.message}`) };
  }
});
ipcMain.handle('create', async (e, form, iso, lang) => {
  if (updating) return { ok: false, error: tr(lang, 'Đang cập nhật app.', 'The app is updating.') };
  if (busy) return { ok: false, error: tr(lang, 'Đang tạo USB rồi.', 'A USB is already being created.') };
  busy = true;
  try {
    const job = buildJob(form, lang);
    const usb = (await listTargets()).usb.find(u => u.serial === job.target.serial);
    if (!usb) throw new Error(tr(lang, 'Không còn thấy USB đã chọn. Cắm lại rồi bấm Quét lại ổ đĩa.', 'The selected USB is gone. Plug it in again and press Rescan drives.'));
    if (!iso || !fs.existsSync(iso)) throw new Error(tr(lang, 'Chưa có file ISO Ubuntu. Vào bước Tải về để tải.', 'No Ubuntu ISO yet. Go to the Download step.'));
    if (verified.get(iso) !== stamp(iso)) throw new Error(tr(lang, 'File ISO chưa được kiểm tra mã SHA-256. Vào bước Tải về và bấm Kiểm tra file.', 'The ISO has not been checked (SHA-256) yet. Go to the Download step and press Check file.'));
    // USB "16 GB" thật ra khoảng 14.9 GiB: so theo GB thập phân.
    if (usb.size < NEED_GB[job.kind] * 0.9e9) throw new Error(tr(lang, `USB quá nhỏ: ${(usb.size / 1e9).toFixed(0)} GB, cần từ ${NEED_GB[job.kind]} GB.`, `USB too small: ${(usb.size / 1e9).toFixed(0)} GB, ${NEED_GB[job.kind]} GB or more needed.`));
    const win = BrowserWindow.fromWebContents(e.sender);
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning', buttons: [tr(lang, 'Huỷ', 'Cancel'), tr(lang, 'Xoá USB và tạo bộ cài', 'Erase USB and create installer')], defaultId: 0, cancelId: 0,
      message: tr(lang, `Xoá toàn bộ dữ liệu trên ${usb.model}?`, `Erase everything on ${usb.model}?`),
      detail: tr(lang, `Dung lượng ${Math.round(usb.size / 1e9)} GB, số serial ${usb.serial}.\nKhông lấy lại được.`, `Capacity ${Math.round(usb.size / 1e9)} GB, serial ${usb.serial}.\nThis cannot be undone.`) });
    if (response !== 1) return { ok: false, cancelled: true };
    const message = await createUsb({ job: { ...job, target: { serial: usb.serial, size: usb.size } }, iso, root: ROOT, catalog: loadCatalog(CATALOG),
      sevenZip: SEVEN_ZIP, tmpRoot: os.tmpdir(), lang, onProgress: s => { if (!e.sender.isDestroyed()) e.sender.send('progress', s); } });
    return { ok: true, message };
  } catch (err) {
    return { ok: false, error: err.message };
  } finally { busy = false; }
});

const REPAIR = {
  check: { vi: 'Kết quả kiểm tra USB', en: 'USB check result' },
  fix: { vi: 'Đã sửa lỗi USB', en: 'USB errors fixed' },
  unlock: { vi: 'Đã gỡ khoá ghi', en: 'Write lock removed' },
  format: { vi: 'Đã khôi phục USB', en: 'USB restored' },
};
ipcMain.handle('usb:repair', async (e, action, serial, lang) => {
  if (updating) return { ok: false, error: tr(lang, 'Đang cập nhật app.', 'The app is updating.') };
  if (busy) return { ok: false, error: tr(lang, 'Đang làm việc khác rồi.', 'Another job is already running.') };
  busy = true;
  try {
    if (!REPAIR[action]) throw new Error(tr(lang, 'Việc cần làm với USB không hợp lệ.', 'Invalid USB action.'));
    const usb = (await listTargets()).usb.find(u => u.serial === String(serial || '').trim());
    if (!usb) throw new Error(tr(lang, 'Không thấy USB đã chọn. Hãy chọn USB rồi bấm Quét lại ổ đĩa.', 'The selected USB was not found. Choose a USB and press Rescan drives.'));
    if (action === 'format') {
      const win = BrowserWindow.fromWebContents(e.sender);
      const { response } = await dialog.showMessageBox(win, {
        type: 'warning', buttons: [tr(lang, 'Huỷ', 'Cancel'), tr(lang, 'Xoá USB và khôi phục', 'Erase USB and restore')], defaultId: 0, cancelId: 0,
        message: tr(lang, `Xoá toàn bộ dữ liệu trên ${usb.model}?`, `Erase everything on ${usb.model}?`),
        detail: tr(lang, `Dung lượng ${Math.round(usb.size / 1e9)} GB, số serial ${usb.serial}.\nKhông lấy lại được.`, `Capacity ${Math.round(usb.size / 1e9)} GB, serial ${usb.serial}.\nThis cannot be undone.`) });
      if (response !== 1) return { ok: false, cancelled: true };
    }
    const message = await repairUsb({ action, serial: usb.serial, size: usb.size, root: ROOT, tmpRoot: os.tmpdir(), lang,
      onProgress: s => { if (!e.sender.isDestroyed()) e.sender.send('progress', s); } });
    return { ok: true, title: REPAIR[action][lang === 'vi' ? 'vi' : 'en'], message };
  } catch (err) {
    return { ok: false, error: err.message };
  } finally { busy = false; }
});

app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: 1000, height: 690, useContentSize: true, autoHideMenuBar: true, title: 'OneUSB Ubuntu', resizable: false, maximizable: false, fullscreenable: false,
    icon: path.join(ROOT, 'assets', 'icon.ico'), webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  win.removeMenu();
  win.on('close', ev => {
    if (!busy && !dl) return;
    ev.preventDefault();
    dialog.showMessageBox(win, { message: 'Đang làm việc, chưa đóng được. / Still working, cannot close yet.', detail: 'Đợi xong (hoặc dừng tải) rồi đóng cửa sổ. / Wait until it finishes (or stop the download), then close the window.' });
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', ev => ev.preventDefault());
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
});
app.on('window-all-closed', () => app.quit());
