const test = require('node:test'), assert = require('node:assert');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createUsb } = require('../src/core/create');
const { buildJob } = require('../src/core/job');
const { loadCatalog } = require('../src/core/catalog');
const root = path.join(__dirname, '..'), catalog = loadCatalog(path.join(root, 'catalog', 'apps.json'));
const job = () => buildJob({ kind: 'server', series: '26.04', apps: [], hostname: 'srv', username: 'long', password: 'x', options: {}, target: { serial: 'S1', size: 1 } });

// Thư mục tạm của các bài thử được xoá khi chạy xong.
const made = [];
test.after(() => made.forEach(d => fs.rmSync(d, { recursive: true, force: true })));
function setup(isoName) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oneusb-c-'));
  made.push(tmp);
  const iso = path.join(tmp, isoName); fs.writeFileSync(iso, 'x');
  return { tmp, iso };
}
test('chạy script admin với đủ tham số, trả lời của script được đọc, thư mục tạm bị xoá', async () => {
  const { tmp, iso } = setup('ubuntu-26.04.1-live-server-amd64.iso');
  let seen;
  const msg = await createUsb({ job: job(), iso, root, catalog, sevenZip: 'C:\\7z.exe', tmpRoot: tmp, onProgress: () => {}, pollMs: 5,
    runElevated: async p => {
      seen = JSON.parse(fs.readFileSync(p, 'utf8'));
      assert.ok(fs.existsSync(path.join(seen.payload, 'autoinstall.yaml')));
      fs.writeFileSync(seen.status, JSON.stringify({ message: 'Done', percent: 100, done: true, error: '' }));
    } });
  assert.equal(msg, 'Done');
  assert.equal(seen.serial, 'S1'); assert.equal(seen.iso, iso); assert.equal(seen.sevenZip, 'C:\\7z.exe');
  assert.deepEqual(fs.readdirSync(tmp), [path.basename(iso)], 'không còn thư mục tạm chứa hash mật khẩu');
});
test('ISO khác loại hoặc khác dòng với lựa chọn thì dừng trước khi xin quyền admin', async () => {
  const { tmp, iso } = setup('ubuntu-24.04.5-live-server-amd64.iso');
  let called = false;
  await assert.rejects(createUsb({ job: job(), iso, root, catalog, tmpRoot: tmp, onProgress: () => {}, lang: 'en', runElevated: async () => { called = true; } }), /not Ubuntu Server 26\.04/);
  assert.equal(called, false);
});
test('script báo lỗi thì lỗi được chuyển lên', async () => {
  const { tmp, iso } = setup('ubuntu-26.04.1-live-server-amd64.iso');
  await assert.rejects(createUsb({ job: job(), iso, root, catalog, tmpRoot: tmp, onProgress: () => {}, pollMs: 5,
    runElevated: async p => { const s = JSON.parse(fs.readFileSync(p, 'utf8')).status; fs.writeFileSync(s, JSON.stringify({ message: 'Nothing was erased.', done: true, error: 'boom' })); } }), /boom/);
});
