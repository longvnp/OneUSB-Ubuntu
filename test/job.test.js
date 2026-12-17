const test = require('node:test'), assert = require('node:assert');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const { loadCatalog, appsFor, resolveSelection } = require('../src/core/catalog');
const { buildJob } = require('../src/core/job');
const { buildAutoinstall } = require('../src/core/autoinstall');
const { writePayload, shq } = require('../src/core/payload');
const CATALOG = path.join(__dirname, '..', 'catalog', 'apps.json');
const cat = loadCatalog(CATALOG);

const form = (o = {}) => ({ kind: 'server', series: '26.04', apps: ['docker'], hostname: 'homeserver', username: 'long', password: 'pw',
  autologin: true, sshKey: '', options: { update: true, drivers: true, vntime: true, nopasswd: false, claudeFull: false },
  target: { serial: 'ABC123', size: 32e9 }, ...o });

test('danh mục: id không trùng, mỗi app có lệnh cài và mô tả hai thứ tiếng', () => {
  const ids = cat.apps.map(a => a.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const a of cat.apps) {
    assert.ok(a.run.length && a.desc.vi && a.desc.en && a.kinds.length, a.id);
    for (const k of a.kinds) assert.ok(cat.groups[k === 'server' && a.serverGroup ? a.serverGroup : a.group], a.id);
  }
});
test('Desktop và Server có danh sách app riêng; app bắt buộc của Server luôn được chọn', () => {
  assert.ok(appsFor(cat, 'desktop').some(a => a.id === 'chrome'));
  assert.ok(!appsFor(cat, 'server').some(a => a.id === 'chrome'));
  const sel = resolveSelection(cat, 'server', ['docker']).map(a => a.id);
  assert.deepEqual(sel, ['ssh', 'ufw', 'autoupdate', 'docker']);
  assert.throws(() => resolveSelection(cat, 'server', ['chrome']), /chrome/);
});
test('job hợp lệ: mật khẩu chỉ còn dạng hash', () => {
  const j = buildJob(form());
  assert.equal(j.kind, 'server');
  assert.match(j.account.passwordHash, /^\$6\$/);
  assert.ok(!JSON.stringify(j).includes('"pw"'));
  assert.deepEqual(j.apps, ['ssh', 'ufw', 'autoupdate', 'docker']);
  assert.equal(j.account.autologin, false, 'Server không tự đăng nhập');
});
test('job: chặn tên máy, tên đăng nhập, mật khẩu, khoá SSH sai', () => {
  assert.throws(() => buildJob(form({ hostname: 'my_pc' }), 'en'), /computer name/i);
  assert.throws(() => buildJob(form({ username: 'Long' }), 'en'), /user name/i);
  assert.throws(() => buildJob(form({ username: 'root' }), 'en'), /reserved/i);
  assert.throws(() => buildJob(form({ password: '' }), 'en'), /password/i);
  assert.throws(() => buildJob(form({ sshKey: 'hello' }), 'en'), /SSH key/i);
  assert.throws(() => buildJob(form({ series: '22.04' }), 'en'));
  assert.throws(() => buildJob(form({ target: { serial: '' } }), 'en'), /USB/);
  assert.throws(() => buildJob(form({ hostname: 'x' }), 'vi'), /tên máy/i);
});
test('Claude Code toàn quyền chỉ có nghĩa khi đã chọn Claude Code', () => {
  assert.equal(buildJob(form({ options: { claudeFull: true } })).options.claudeFull, false);
  assert.equal(buildJob(form({ apps: ['claude-code'], options: { claudeFull: true } })).options.claudeFull, true);
});
test('autoinstall Server: người dùng tự chọn ổ, có SSH khoá thì tắt mật khẩu', () => {
  const key = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIKW0YnceAx/23Lg4QZ9GnTefo47a+gHcgs+9DjsRbGGY me@pc';
  const y = buildAutoinstall(buildJob(form({ sshKey: key })));
  assert.match(y, /^#cloud-config\nautoinstall:\n  version: 1\n/);
  assert.match(y, /interactive-sections:\n    - storage\n/);
  assert.doesNotMatch(y, /^  storage:/m, 'không tự điền phần ổ đĩa');
  assert.match(y, /timezone: "Asia\/Ho_Chi_Minh"/);
  assert.match(y, /hostname: "homeserver"/);
  assert.match(y, /password: "\$6\$/);
  assert.match(y, /allow-pw: false/);
  assert.ok(y.includes(JSON.stringify(key)));
  assert.match(y, /systemctl enable oneusb-firstboot\.service/);
  assert.ok(!y.includes('"pw"'));
});
test('autoinstall: không khoá SSH thì vẫn cho đăng nhập bằng mật khẩu; tắt giờ VN thì đoán theo mạng', () => {
  const y = buildAutoinstall(buildJob(form({ options: { vntime: false } })));
  assert.match(y, /allow-pw: true/);
  assert.match(y, /timezone: "geoip"/);
});
test('payload: có đủ file, script bash đúng cú pháp, cấu hình được bọc nháy an toàn', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oneusb-u-'));
  try {
    const j = buildJob(form({ kind: 'desktop', apps: ['chrome', 'claude-code'], hostname: 'pc-1', options: { update: true, drivers: true, vntime: true, nopasswd: true, claudeFull: true } }));
    writePayload(dir, j, { root: path.join(__dirname, '..'), catalog: cat });
    for (const f of ['autoinstall.yaml', 'oneusb/firstboot.sh', 'oneusb/setup.sh', 'oneusb/apps.sh', 'oneusb/config.env', 'oneusb/oneusb-firstboot.service', 'HUONG-DAN.txt'])
      assert.ok(fs.existsSync(path.join(dir, f)), f);
    const env = fs.readFileSync(path.join(dir, 'oneusb/config.env'), 'utf8');
    assert.match(env, /^KIND='desktop'$/m);
    assert.match(env, /^APPS='chrome claude-code'$/m);
    assert.match(env, /^NOPASSWD='1'$/m);
    assert.match(env, /^CLAUDE_FULL='1'$/m);
    assert.ok(!env.includes('pw'));
    const apps = fs.readFileSync(path.join(dir, 'oneusb/apps.sh'), 'utf8');
    assert.match(apps, /^app_chrome\(\) \(\n  set -e$/m);
    assert.doesNotMatch(apps, /app_vlc/);
    for (const f of ['firstboot.sh', 'setup.sh', 'apps.sh', 'config.env']) {
      const b = fs.readFileSync(path.join(dir, 'oneusb', f));
      assert.ok(!b.includes('\r'), `${f} phải dùng xuống dòng kiểu Linux`);
      execFileSync('bash', ['-n', path.join(dir, 'oneusb', f).replace(/\\/g, '/')]);
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('shq bọc nháy đơn kể cả khi có dấu nháy bên trong', () => {
  assert.equal(shq("it's"), "'it'\\''s'");
  assert.equal(execFileSync('bash', ['-c', `printf %s ${shq("a'b $HOME `x`")}`]).toString(), "a'b $HOME `x`");
});

test('lần khởi động đầu không cần curl có sẵn và chịu được máy chủ gói chập chờn', () => {
  const sh = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'scripts', 'target', 'firstboot.sh'), 'utf8');
  const beforeSteps = sh.slice(0, sh.indexOf('step update'));
  // Chờ mạng không dùng curl (Ubuntu Desktop 26.04 không có sẵn curl).
  const wait = beforeSteps.split('\n').find(l => /for i in \$\(seq 1 120\)/.test(l));
  assert.ok(wait && !/curl/.test(wait), 'vòng chờ mạng không được dùng curl');
  assert.match(beforeSteps, /command -v curl .*\|\| apt_install curl/);
  assert.match(sh, /Acquire::Retries/);
  assert.match(sh, /use_main_mirror/);
  assert.match(sh, /do_update\(\) \{ apt_retry /);
});

test('Server tự nới phân vùng hệ thống ra hết nhóm LVM, Desktop thì không', () => {
  const sh = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'scripts', 'target', 'firstboot.sh'), 'utf8');
  assert.match(sh, /\[ "\$KIND" = server \] && step grow-root .* do_grow_root/);
  assert.match(sh, /lvextend -r -l \+100%FREE/);
});
