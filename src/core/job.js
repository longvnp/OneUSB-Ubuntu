// Kiểm tra lựa chọn trên giao diện và dựng "job": mọi thứ cần để tạo USB. Mật khẩu chỉ còn dạng hash.
const path = require('node:path');
const { loadCatalog, resolveSelection } = require('./catalog');
const { hashPassword } = require('./crypt');
const { SERIES } = require('./releases');
const CATALOG = path.join(__dirname, '..', '..', 'catalog', 'apps.json');
// Tên hệ thống trong Ubuntu, không dùng làm tên đăng nhập.
const RESERVED = new Set(['root', 'admin', 'adm', 'sudo', 'daemon', 'bin', 'sys', 'sync', 'games', 'man', 'lp', 'mail', 'news', 'uucp', 'proxy',
  'www-data', 'backup', 'list', 'irc', 'nobody', 'nogroup', 'syslog', 'messagebus', 'sshd', 'docker', 'lxd', 'ubuntu-live', 'gdm', 'users', 'plugdev']);
const SSH_KEY = /^(ssh-(ed25519|rsa|dss)|ecdsa-sha2-nistp(256|384|521)|sk-(ssh-ed25519|ecdsa-sha2-nistp256)@openssh\.com) [A-Za-z0-9+/]+=*( .*)?$/;

function buildJob(form, lang = 'vi', catalog = loadCatalog(CATALOG)) {
  const tr = (vi, en) => (lang === 'vi' ? vi : en);
  const fail = (vi, en) => { throw new Error(tr(vi, en)); };
  const kind = form.kind, series = form.series;
  if (!['desktop', 'server'].includes(kind)) fail('Hãy chọn Desktop hoặc Server.', 'Choose Desktop or Server.');
  if (!SERIES.includes(series)) fail('Hãy chọn Ubuntu 24.04 hoặc 26.04.', 'Choose Ubuntu 24.04 or 26.04.');
  const hostname = String(form.hostname || '').trim();
  if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(hostname) || hostname.length < 2)
    fail('Tên máy chỉ gồm chữ thường không dấu, số và dấu gạch ngang (2-63 ký tự), không bắt đầu hay kết thúc bằng gạch ngang.',
      'The computer name may only use lowercase letters, digits and hyphens (2-63 characters), not starting or ending with a hyphen.');
  const username = String(form.username || '').trim();
  if (!/^[a-z_][a-z0-9_-]{0,31}$/.test(username))
    fail('Tên đăng nhập chỉ gồm chữ thường không dấu, số, "_" hoặc "-", bắt đầu bằng chữ (tối đa 32 ký tự).',
      'The user name may only use lowercase letters, digits, "_" or "-", starting with a letter (32 characters at most).');
  if (RESERVED.has(username)) fail(`"${username}" là tên dành riêng của hệ thống, hãy chọn tên khác.`, `"${username}" is reserved by the system, choose another user name.`);
  if (!form.password) fail('Hãy đặt mật khẩu. Ubuntu cần mật khẩu khi cài phần mềm hoặc đổi cài đặt.', 'Set a password. Ubuntu asks for it when installing software or changing settings.');
  const keys = String(form.sshKey || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (kind === 'server' && keys.some(k => !SSH_KEY.test(k)))
    fail('Khoá SSH không hợp lệ. Dán dòng khoá công khai, ví dụ "ssh-ed25519 AAAA... ten@may".', 'Invalid SSH key. Paste the public key line, for example "ssh-ed25519 AAAA... name@pc".');
  const t = form.target || {};
  if (!String(t.serial || '').trim()) fail('Hãy chọn USB.', 'Choose a USB.');
  const apps = resolveSelection(catalog, kind, form.apps || []).map(a => a.id);
  const o = form.options || {};
  return {
    kind, series, apps,
    account: { hostname, username, passwordHash: hashPassword(form.password), autologin: kind === 'desktop' && !!form.autologin, sshKeys: kind === 'server' ? keys : [] },
    options: { update: !!o.update, drivers: kind === 'desktop' && !!o.drivers, vntime: !!o.vntime, nopasswd: !!o.nopasswd, claudeFull: !!o.claudeFull && apps.includes('claude-code') },
    target: { serial: String(t.serial).trim(), size: t.size },
  };
}
module.exports = { buildJob };
