const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { isNewer, pickAsset, checkLatest, download, BASE_URL } = require('../src/core/update');

const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const LATEST = { version: '1.2.0', files: {
  exe: { name: 'OneUSB-Ubuntu-1.2.0-portable.exe', sha256: 'a'.repeat(64), mb: 119 },
  zip: { name: 'OneUSB-Ubuntu-1.2.0-win-x64.zip', sha256: 'b'.repeat(64), mb: 165 } } };

test('so phiên bản theo từng số, không theo chữ', () => {
  assert.equal(isNewer('1.2.0', '1.1.0'), true);
  assert.equal(isNewer('1.10.0', '1.9.0'), true);
  assert.equal(isNewer('1.1.0', '1.1.0'), false);
  assert.equal(isNewer('1.0.9', '1.1.0'), false);
  assert.equal(isNewer('abc', '1.1.0'), false);
});

test('bản portable lấy file exe, bản thư mục lấy file zip, chỉ từ tronglong.com', () => {
  assert.deepEqual(pickAsset(LATEST, true), { name: LATEST.files.exe.name, url: BASE_URL + LATEST.files.exe.name + '?v=' + 'a'.repeat(16), sha256: 'a'.repeat(64), mb: 119, kind: 'portable' });
  // ?v=<sha>: file trùng tên nhưng khác nội dung không bị Cloudflare trả bản cũ.
  assert.equal(pickAsset(LATEST, false).url, 'https://tronglong.com/oneusb-ubuntu/download/OneUSB-Ubuntu-1.2.0-win-x64.zip?v=' + 'b'.repeat(16));
  assert.equal(pickAsset(LATEST, false).kind, 'folder');
});

test('từ chối tên file lạ hoặc thiếu SHA-256', () => {
  const bad = (f) => pickAsset({ version: '1.2.0', files: { exe: f } }, true);
  assert.equal(bad({ name: '../evil.exe', sha256: 'a'.repeat(64) }), null);
  assert.equal(bad({ name: 'OneUSB-Ubuntu-1.2.0-portable.exe/../../x.exe', sha256: 'a'.repeat(64) }), null);
  assert.equal(bad({ name: 'OneUSB-Ubuntu-1.2.0-portable.exe', sha: 'abc' }), null);
  assert.equal(bad({ name: 'OneUSB-Ubuntu-1.3.0-portable.exe', sha256: 'a'.repeat(64) }), null, 'tên file phải khớp số phiên bản');
});

test('checkLatest: chỉ báo khi có bản mới hơn, lỗi mạng thì im lặng', async () => {
  const ok = async () => LATEST;
  assert.equal((await checkLatest({ current: '1.1.0', portable: true, fetchJson: ok })).version, '1.2.0');
  assert.equal(await checkLatest({ current: '1.2.0', portable: true, fetchJson: ok }), null);
  assert.equal(await checkLatest({ current: '1.1.0', portable: true, fetchJson: async () => { throw new Error('offline'); } }), null);
  assert.equal(await checkLatest({ current: '1.1.0', portable: true, fetchJson: async () => ({ version: '9' }) }), null);
});

const fakeFetch = body => async () => new Response(body, { status: 200, headers: { 'content-length': String(body.length) } });
const made = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'oneusb-uupd-')); made.push(d); return d; };
test.after(() => made.forEach(d => fs.rmSync(d, { recursive: true, force: true })));

test('download: đúng SHA-256 thì giữ file và báo tiến độ', async () => {
  const body = Buffer.from('new oneusb-ubuntu build'), dest = path.join(tmp(), 'x.exe'), seen = [];
  await download({ url: BASE_URL + 'OneUSB-Ubuntu-1.2.0-portable.exe', sha256: sha(body), dest, fetchImpl: fakeFetch(body), onProgress: p => seen.push(p) });
  assert.equal(fs.readFileSync(dest, 'utf8'), 'new oneusb-ubuntu build');
  assert.equal(seen.at(-1), 100);
});

test('download: sai SHA-256 thì xoá file và báo lỗi', async () => {
  const dest = path.join(tmp(), 'x.exe');
  await assert.rejects(download({ url: BASE_URL + 'OneUSB-Ubuntu-1.2.0-portable.exe', sha256: 'c'.repeat(64), dest, fetchImpl: fakeFetch(Buffer.from('tampered')) }), /SHA-256/);
  assert.equal(fs.existsSync(dest), false);
});

test('download: không tải từ nơi khác tronglong.com', async () => {
  await assert.rejects(download({ url: 'https://evil.example/OneUSB-Ubuntu-1.2.0-portable.exe', sha256: 'c'.repeat(64), dest: path.join(tmp(), 'x'), fetchImpl: fakeFetch(Buffer.from('x')) }), /tronglong/);
});

test('không nhận nhầm file của OneUSB cho Windows', async () => {
  assert.equal(pickAsset({ version: '1.2.0', files: { exe: { name: 'OneUSB-1.2.0-portable.exe', sha256: 'a'.repeat(64) } } }, true), null);
  await assert.rejects(download({ url: 'https://tronglong.com/oneusb/download/OneUSB-1.2.0-portable.exe', sha256: 'c'.repeat(64), dest: path.join(tmp(), 'x'), fetchImpl: fakeFetch(Buffer.from('x')) }), /tronglong/);
});
