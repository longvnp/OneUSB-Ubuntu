// Dựng payload thử nghiệm cho máy ảo: node make-payload.js <thư mục ra> <desktop|server> <24.04|26.04>
// Dùng tài khoản thử nghiệm trong vm-test.config.json (chỉ dùng cho máy ảo).
const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..', '..');
const { buildJob } = require(path.join(root, 'src', 'core', 'job'));
const { writePayload } = require(path.join(root, 'src', 'core', 'payload'));
const { loadCatalog, appsFor } = require(path.join(root, 'src', 'core', 'catalog'));
const [out, kind = 'desktop', series = '26.04'] = process.argv.slice(2);
if (!out) { console.error('usage: node make-payload.js <out> <desktop|server> <24.04|26.04>'); process.exit(2); }
const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'vm-test.config.json'), 'utf8'));
const catalog = loadCatalog(path.join(root, 'catalog', 'apps.json'));
const apps = appsFor(catalog, kind).filter(a => a.default).map(a => a.id);
const job = buildJob({ kind, series, apps, hostname: `oneusb-${kind}`, username: cfg.username, password: cfg.password, autologin: true, sshKey: '',
  options: { update: true, drivers: true, vntime: true, nopasswd: false, claudeFull: false }, target: { serial: 'VM', size: 0 } }, 'en', catalog);
fs.rmSync(out, { recursive: true, force: true });
writePayload(out, job, { root, catalog });
console.log('payload', out, kind, series, apps.join(','));
