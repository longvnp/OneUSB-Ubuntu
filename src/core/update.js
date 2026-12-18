// Tự cập nhật (OTA): đọc latest.json trên tronglong.com, tải bản mới, kiểm tra SHA-256.
const fs = require('node:fs'), crypto = require('node:crypto');

const BASE_URL = 'https://tronglong.com/oneusb-ubuntu/download/';
const LATEST_URL = BASE_URL + 'latest.json';
const VER = /^\d+\.\d+\.\d+$/;

const parts = v => v.split('.').map(Number);
function isNewer(a, b) {
  if (!VER.test(a) || !VER.test(b)) return false;
  const x = parts(a), y = parts(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

// Chọn file đúng loại đang chạy. Tên file phải đúng mẫu và khớp số phiên bản, nên không thể trỏ ra ngoài thư mục tải.
function pickAsset(latest, portable) {
  if (!latest || !VER.test(latest.version) || !latest.files) return null;
  const f = latest.files[portable ? 'exe' : 'zip'];
  const name = `OneUSB-Ubuntu-${latest.version}-${portable ? 'portable.exe' : 'win-x64.zip'}`;
  if (!f || f.name !== name || !/^[0-9a-f]{64}$/.test(f.sha256 || '')) return null;
  return { name, url: `${BASE_URL}${name}?v=${f.sha256.slice(0, 16)}`, sha256: f.sha256, mb: f.mb, kind: portable ? 'portable' : 'folder' };
}

const fetchJsonDefault = async url => {
  const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
};

// Trả về { version, asset } khi web có bản mới hơn, null khi không (kể cả lỗi mạng: không làm phiền người dùng).
async function checkLatest({ current, portable, fetchJson = fetchJsonDefault }) {
  try {
    const latest = await fetchJson(LATEST_URL + '?t=' + Date.now());
    if (!isNewer(latest.version, current)) return null;
    const asset = pickAsset(latest, portable);
    return asset ? { version: latest.version, asset } : null;
  } catch { return null; }
}

async function download({ url, sha256, dest, fetchImpl = fetch, onProgress = () => {} }) {
  if (!url.startsWith(BASE_URL)) throw new Error('Only downloads from tronglong.com are allowed.');
  const r = await fetchImpl(url, { cache: 'no-store' });
  if (!r.ok || !r.body) throw new Error('HTTP ' + r.status);
  const total = Number(r.headers.get('content-length')) || 0;
  const hash = crypto.createHash('sha256'), out = fs.createWriteStream(dest);
  let got = 0, last = -1;
  try {
    for await (const chunk of r.body) {
      hash.update(chunk); got += chunk.length;
      if (!out.write(chunk)) await new Promise(res => out.once('drain', res));
      const pct = total ? Math.floor(got * 100 / total) : 0;
      if (pct !== last) { last = pct; onProgress(pct); }
    }
    await new Promise((res, rej) => out.end(err => err ? rej(err) : res()));
    if (hash.digest('hex') !== sha256) throw new Error('SHA-256 mismatch: the downloaded file is damaged or not the official build.');
  } catch (e) {
    out.destroy(); fs.rmSync(dest, { force: true }); throw e;
  }
  if (last !== 100) onProgress(100);
  return dest;
}

module.exports = { BASE_URL, LATEST_URL, isNewer, pickAsset, checkLatest, download };
