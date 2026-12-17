const test = require('node:test'), assert = require('node:assert');
const { parseSums, pickIso, isoInfo, sumsUrl } = require('../src/core/releases');
const { sha512crypt, hashPassword } = require('../src/core/crypt');

const SUMS24 = `faabcf33ae53976d2b8207a001ff32f4e5daae013505ac7188c9ea63988f8328 *ubuntu-24.04.3-desktop-amd64.iso
c3514bf0056180d09376462a7a1b4f213c1d6e8ea67fae5c25099c6fd3d8274b *ubuntu-24.04.3-live-server-amd64.iso
c74833a55e525b1e99e1541509c566bb3e32bdb53bf27ea3347174364a57f47c *ubuntu-24.04.3-wsl-amd64.wsl
97f3d7ffb032c3eb3b23d2c8be9cc76e60c2c1f2c0146ba5ba9fe01cafae0fd8 *ubuntu-24.04.5-live-server-amd64.iso
4da4a0c9035da8e68a59a838674f403f0a54472c78a83b4fb7f78d03588f85a7 *ubuntu-24.04.5.1-desktop-amd64.iso
3a4c9877b483ab46d7c3fbe165a0db275e1ae3cfe56a5657e5a47c2f99a99d1e *ubuntu-24.04.10-desktop-amd64.iso`;

test('đọc SHA256SUMS', () => {
  const s = parseSums(SUMS24);
  assert.equal(s.length, 6);
  assert.deepEqual(s[1], { sha256: 'c3514bf0056180d09376462a7a1b4f213c1d6e8ea67fae5c25099c6fd3d8274b', name: 'ubuntu-24.04.3-live-server-amd64.iso' });
});
test('chọn ISO có số bản vá cao nhất, so theo số chứ không theo chữ', () => {
  const s = parseSums(SUMS24);
  assert.equal(pickIso(s, { kind: 'server', series: '24.04' }).name, 'ubuntu-24.04.5-live-server-amd64.iso');
  const d = pickIso(s, { kind: 'desktop', series: '24.04' });
  assert.equal(d.name, 'ubuntu-24.04.10-desktop-amd64.iso');
  assert.equal(d.url, 'https://releases.ubuntu.com/24.04/ubuntu-24.04.10-desktop-amd64.iso');
});
test('không có ISO phù hợp thì báo lỗi', () => {
  assert.throws(() => pickIso(parseSums(SUMS24), { kind: 'server', series: '26.04' }), /26\.04/);
  assert.throws(() => pickIso([], { kind: 'nas', series: '24.04' }));
});
test('nhận ra loại và dòng của file ISO', () => {
  assert.deepEqual(isoInfo('D:\\x\\ubuntu-26.04.1-live-server-amd64.iso'), { kind: 'server', series: '26.04', version: '26.04.1' });
  assert.deepEqual(isoInfo('ubuntu-24.04.5.1-desktop-amd64.iso'), { kind: 'desktop', series: '24.04', version: '24.04.5.1' });
  assert.equal(isoInfo('Win11_23H2_English_x64v2.iso'), null);
  assert.equal(sumsUrl('26.04'), 'https://releases.ubuntu.com/26.04/SHA256SUMS');
});
test('SHA-512 crypt đúng mẫu chuẩn của glibc', () => {
  assert.equal(sha512crypt('Hello world!', 'saltstring'),
    '$6$saltstring$svn8UoSVapNtMuq1ukKS4tPQd8iKwSMHWjl/O817G3uBnIFNjnQJuesI68u4OTLiBFdcbYEdFCoEOfaS35inz1');
  assert.equal(sha512crypt('Hello world!', 'saltstringsaltstring', 10000),
    '$6$rounds=10000$saltstringsaltst$OW1/O6BYHV6BcXZu8QVeXbDWra3Oeqh0sbHbbMCVNSnCM/UrjmM0Dp8vOuZeHBy/YTBmSK6H9qs/y3RnOaw5v.');
});
test('mật khẩu luôn lưu dạng hash, mỗi lần một muối khác', () => {
  const a = hashPassword('abc'), b = hashPassword('abc');
  assert.match(a, /^\$6\$[./0-9A-Za-z]{16}\$[./0-9A-Za-z]{86}$/);
  assert.notEqual(a, b);
  assert.ok(!a.includes('abc'));
});
