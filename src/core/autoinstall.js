// File autoinstall.yaml cho bộ cài Ubuntu (subiquity). Chuỗi do người dùng nhập luôn ghi dạng JSON (cũng là YAML hợp lệ).
// Phần chọn ổ (storage) luôn để người dùng tự làm trên màn hình cài.
const q = s => JSON.stringify(String(s));
function buildAutoinstall(job) {
  const a = job.account, server = job.kind === 'server';
  const lines = [
    '#cloud-config',
    'autoinstall:',
    '  version: 1',
    '  interactive-sections:',
    '    - storage',
    `  locale: ${q('en_US.UTF-8')}`,
    '  keyboard:',
    `    layout: ${q('us')}`,
    `  timezone: ${q(job.options.vntime ? 'Asia/Ho_Chi_Minh' : 'geoip')}`,
    '  identity:',
    `    hostname: ${q(a.hostname)}`,
    `    realname: ${q(a.username)}`,
    `    username: ${q(a.username)}`,
    `    password: ${q(a.passwordHash)}`,
  ];
  if (server) {
    lines.push('  ssh:', '    install-server: true', `    allow-pw: ${a.sshKeys.length ? 'false' : 'true'}`);
    if (a.sshKeys.length) lines.push('    authorized-keys:', ...a.sshKeys.map(k => `      - ${q(k)}`));
    lines.push('  updates: security');
  }
  // Chép thư mục oneusb từ USB sang máy mới và bật dịch vụ chạy ở lần khởi động đầu.
  lines.push('  late-commands:',
    '    - mkdir -p /target/opt/oneusb',
    '    - cp -r /cdrom/oneusb/. /target/opt/oneusb/',
    '    - chmod 700 /target/opt/oneusb',
    '    - cp /cdrom/oneusb/oneusb-firstboot.service /target/etc/systemd/system/oneusb-firstboot.service',
    '    - curtin in-target --target=/target -- systemctl enable oneusb-firstboot.service');
  return lines.join('\n') + '\n';
}
module.exports = { buildAutoinstall };
