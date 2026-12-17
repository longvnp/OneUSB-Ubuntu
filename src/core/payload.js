// Dựng thư mục sẽ chép lên USB: autoinstall.yaml, thư mục oneusb/ (script lần đầu, cấu hình, lệnh cài app), hướng dẫn.
const fs = require('node:fs'), path = require('node:path');
const { buildAutoinstall } = require('./autoinstall');
const { resolveSelection } = require('./catalog');
// Bọc nháy đơn cho bash.
const shq = s => `'${String(s).replace(/'/g, `'\\''`)}'`;
const lf = s => s.replace(/\r\n/g, '\n');

function configEnv(job) {
  const o = job.options, a = job.account, b = v => (v ? '1' : '0');
  const vars = { KIND: job.kind, SERIES: job.series, APPS: job.apps.join(' '), UPDATE: b(o.update), DRIVERS: b(o.drivers), VNTIME: b(o.vntime),
    NOPASSWD: b(o.nopasswd), CLAUDE_FULL: b(o.claudeFull), AUTOLOGIN: b(a.autologin) };
  return '# OneUSB Ubuntu: lựa chọn khi tạo USB\n' + Object.entries(vars).map(([k, v]) => `${k}=${shq(v)}`).join('\n') + '\n';
}
function appsSh(job, catalog) {
  const apps = resolveSelection(catalog, job.kind, job.apps);
  return '# Lệnh cài từng app đã chọn (mỗi app một hàm chạy trong subshell, lệnh nào lỗi thì dừng app đó). Chạy bởi firstboot.sh, có sẵn: apt_install, fetch, add_repo, as_user, $U, $H.\n' +
    apps.map(a => `# ${a.name}\napp_${a.id.replace(/-/g, '_')}() (\n  set -e\n${a.run.map(l => `  ${l}`).join('\n')}\n)`).join('\n') + '\n' +
    `APP_NAMES=(${apps.map(a => shq(`${a.id.replace(/-/g, '_')}=${a.name}`)).join(' ')})\n`;
}
function guide(job) {
  const server = job.kind === 'server';
  return lf(`OneUSB Ubuntu - ${server ? 'Server' : 'Desktop'} ${job.series}

TIẾNG VIỆT
1. Cắm USB vào máy cần cài, bật máy và chọn khởi động từ USB (UEFI).
2. Chọn "Try or Install Ubuntu". Nếu được hỏi "Continue with autoinstall?", gõ yes.
3. Chọn ổ để cài Ubuntu. Ổ đó sẽ bị xoá sạch.
4. Ubuntu tự cài xong và khởi động lại. Rút USB khi máy khởi động lại.
5. Lần khởi động đầu máy tự cài ứng dụng và cập nhật (cần mạng). Xem tiến độ: sudo tail -f /var/log/oneusb-firstboot.log
Nếu bộ cài không tự chạy, cài Ubuntu như bình thường rồi chạy lệnh sau từ USB:
  sudo bash /media/$USER/ONEUSB/oneusb/setup.sh

ENGLISH
1. Plug the USB into the PC, power on and boot from USB (UEFI).
2. Pick "Try or Install Ubuntu". If asked "Continue with autoinstall?", type yes.
3. Pick the disk to install Ubuntu on. That disk will be erased.
4. Ubuntu installs and restarts. Remove the USB when it restarts.
5. On first boot the PC installs your apps and updates (needs Internet). Progress: sudo tail -f /var/log/oneusb-firstboot.log
If the installer does not run by itself, install Ubuntu normally, then run from the USB:
  sudo bash /media/$USER/ONEUSB/oneusb/setup.sh
`).replace(/\n/g, '\r\n');
}
function writePayload(out, job, { root, catalog }) {
  const dir = path.join(out, 'oneusb');
  fs.mkdirSync(dir, { recursive: true });
  const tgt = path.join(root, 'scripts', 'target');
  for (const f of ['firstboot.sh', 'setup.sh', 'oneusb-firstboot.service'])
    fs.writeFileSync(path.join(dir, f), lf(fs.readFileSync(path.join(tgt, f), 'utf8')));
  fs.writeFileSync(path.join(dir, 'config.env'), configEnv(job));
  fs.writeFileSync(path.join(dir, 'apps.sh'), appsSh(job, catalog));
  fs.writeFileSync(path.join(out, 'autoinstall.yaml'), buildAutoinstall(job));
  fs.writeFileSync(path.join(out, 'HUONG-DAN.txt'), guide(job));
}
module.exports = { writePayload, shq, configEnv };
