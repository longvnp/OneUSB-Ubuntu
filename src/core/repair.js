// Kiểm tra / sửa lỗi / gỡ khoá ghi / khôi phục USB: chạy repair-usb.ps1 với quyền admin và theo dõi tiến độ.
const fs = require('node:fs'), path = require('node:path');
const { elevate, readStatus } = require('./create');
const ACTIONS = ['check', 'fix', 'unlock', 'format'];

async function repairUsb({ action, serial, size, root, tmpRoot, onProgress, pollMs = 700, lang = 'vi',
  runElevated = p => elevate(path.join(root, 'scripts', 'host', 'repair-usb.ps1'), p) }) {
  const tr = (vi, en) => (lang === 'vi' ? vi : en);
  if (!ACTIONS.includes(action)) throw new Error(tr('Việc cần làm với USB không hợp lệ.', 'Invalid USB action.'));
  if (!String(serial || '').trim()) throw new Error(tr('Hãy cắm và chọn một USB.', 'Plug in and choose a USB.'));
  const dir = fs.mkdtempSync(path.join(tmpRoot, 'oneusb-fix-'));
  try {
    const status = path.join(dir, 'status.json'), paramsPath = path.join(dir, 'params.json');
    fs.writeFileSync(paramsPath, JSON.stringify({ action, serial: String(serial).trim(), size, status, lang }));
    const timer = setInterval(() => { const s = readStatus(status); if (s) onProgress(s); }, pollMs);
    try {
      onProgress({ message: tr('Chờ bạn bấm Yes ở hộp xin quyền admin', 'Waiting for you to click Yes on the administrator prompt'), percent: 1 });
      await runElevated(paramsPath);
    } catch (e) {
      throw new Error(tr(`Không chạy được với quyền admin (bạn đã bấm No hoặc hộp xin quyền hết giờ?).\n${e.message}`, `Could not run as administrator (did you click No, or did the prompt time out?).\n${e.message}`));
    } finally { clearInterval(timer); }
    const s = readStatus(status);
    if (s && s.error) throw new Error(`${s.error}\n${s.message}`);
    if (!s || !s.done) throw new Error(tr(`Việc xử lý USB dừng giữa chừng${s ? ` ở bước: ${s.message}` : ''}.`, `The USB job stopped part way${s ? ` at: ${s.message}` : ''}.`));
    return s.message;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}
module.exports = { repairUsb, ACTIONS };
