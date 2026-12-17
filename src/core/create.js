// Điều phối việc tạo USB: dựng payload, chạy write-usb.ps1 với quyền admin, theo dõi tiến độ, luôn dọn thư mục tạm.
const fs = require('node:fs'), path = require('node:path'), { execFile } = require('node:child_process');
const { writePayload } = require('./payload');
const { isoInfo } = require('./releases');

function elevate(script, paramsPath) {
  // Đường dẫn đi qua biến môi trường để không phải tự ghép dấu nháy vào câu lệnh.
  const cmd = `$a = '-NoProfile -ExecutionPolicy Bypass -File "{0}" -ParamsPath "{1}"' -f $env:ONEUSB_SCRIPT, $env:ONEUSB_PARAMS
Start-Process powershell.exe -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList $a -ErrorAction Stop`;
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `$ErrorActionPreference='Stop'\n${cmd}`],
      { windowsHide: true, env: { ...process.env, ONEUSB_SCRIPT: script, ONEUSB_PARAMS: paramsPath } },
      (err, _out, errText) => (err ? reject(new Error(errText || err.message)) : resolve()));
  });
}
const readStatus = file => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };

async function createUsb({ job, iso, root, catalog, sevenZip, tmpRoot, onProgress, pollMs = 700, lang = 'vi',
  runElevated = p => elevate(path.join(root, 'scripts', 'host', 'write-usb.ps1'), p) }) {
  const tr = (vi, en) => (lang === 'vi' ? vi : en);
  if (!iso || !fs.existsSync(iso)) throw new Error(tr('Không tìm thấy file ISO Ubuntu. Hãy tải về hoặc chọn file ISO.', 'Ubuntu ISO file not found. Download or choose the ISO file.'));
  const info = isoInfo(iso);
  if (!info || info.kind !== job.kind || info.series !== job.series)
    throw new Error(tr(`File ISO không phải Ubuntu ${job.kind === 'server' ? 'Server' : 'Desktop'} ${job.series}: ${path.basename(iso)}`,
      `The ISO is not Ubuntu ${job.kind === 'server' ? 'Server' : 'Desktop'} ${job.series}: ${path.basename(iso)}`));
  const dir = fs.mkdtempSync(path.join(tmpRoot, 'oneusb-job-'));
  try {
    onProgress({ message: tr('Chuẩn bị cấu hình', 'Preparing settings'), percent: 1 });
    const payload = path.join(dir, 'payload'), status = path.join(dir, 'status.json'), paramsPath = path.join(dir, 'params.json');
    writePayload(payload, job, { root, catalog });
    fs.writeFileSync(paramsPath, JSON.stringify({ iso, payload, status, lang, sevenZip, serial: job.target.serial, size: job.target.size }));
    const timer = setInterval(() => { const s = readStatus(status); if (s) onProgress(s); }, pollMs);
    try {
      onProgress({ message: tr('Chờ bạn bấm Yes ở hộp xin quyền admin', 'Waiting for you to click Yes on the administrator prompt'), percent: 1 });
      await runElevated(paramsPath);
    } catch (e) {
      throw new Error(tr(`Không chạy được với quyền admin (bạn đã bấm No hoặc hộp xin quyền hết giờ?).\n${e.message}`, `Could not run as administrator (did you click No, or did the prompt time out?).\n${e.message}`));
    } finally { clearInterval(timer); }
    const s = readStatus(status);
    if (s && s.error) throw new Error(`${s.error}\n${s.message}`);
    if (!s || !s.done) throw new Error(tr(`Việc tạo USB dừng giữa chừng${s ? ` ở bước: ${s.message}` : ''}.`, `Creating the USB stopped part way${s ? ` at: ${s.message}` : ''}.`));
    return s.message;
  } finally {
    // Thư mục tạm có hash mật khẩu: luôn xoá.
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}
module.exports = { createUsb, elevate, readStatus };
