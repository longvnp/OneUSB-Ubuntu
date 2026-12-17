const test = require('node:test'), assert = require('node:assert');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), crypto = require('node:crypto');
const { sha256File, downloadIso } = require('../src/core/iso');
const DATA = crypto.randomBytes(300000), SHA = crypto.createHash('sha256').update(DATA).digest('hex');

function serve(t) {
  const srv = http.createServer((req, res) => {
    const m = /bytes=(\d+)-/.exec(req.headers.range || '');
    const from = m ? Number(m[1]) : 0, body = DATA.subarray(from);
    res.writeHead(m ? 206 : 200, { 'content-length': body.length }); res.end(body);
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => { t.after(() => srv.close()); r(`http://127.0.0.1:${srv.address().port}/x.iso`); }));
}
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'oneusb-iso-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };

test('tải xong, mã khớp thì có file thật, không còn .part', async t => {
  const url = await serve(t), dir = tmp(t), dest = path.join(dir, 'u.iso'), seen = new Set();
  await downloadIso({ url, dest, sha256: SHA, onProgress: p => seen.add(p.phase) });
  assert.ok(fs.readFileSync(dest).equals(DATA));
  assert.ok(!fs.existsSync(dest + '.part'));
  assert.ok(seen.has('verify'));
  assert.equal(await sha256File(dest), SHA);
});
test('tải tiếp từ file .part dở dang', async t => {
  const url = await serve(t), dir = tmp(t), dest = path.join(dir, 'u.iso');
  fs.writeFileSync(dest + '.part', DATA.subarray(0, 100000));
  await downloadIso({ url, dest, sha256: SHA });
  assert.ok(fs.readFileSync(dest).equals(DATA));
});
test('mã không khớp thì xoá file tải về và báo lỗi', async t => {
  const url = await serve(t), dir = tmp(t), dest = path.join(dir, 'u.iso');
  await assert.rejects(downloadIso({ url, dest, sha256: '0'.repeat(64) }), /SHA-256/);
  assert.ok(!fs.existsSync(dest) && !fs.existsSync(dest + '.part'));
});
