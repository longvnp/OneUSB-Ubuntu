// Tải file ISO và kiểm tra SHA-256. Tải vào "<tên>.part", chỉ đổi tên thành file thật khi mã khớp.
const fs = require('node:fs'), crypto = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const { Readable, Transform } = require('node:stream');

async function sha256File(file, onProgress) {
  const h = crypto.createHash('sha256'), total = fs.statSync(file).size;
  let done = 0;
  await pipeline(fs.createReadStream(file, { highWaterMark: 4 << 20 }), new Transform({
    transform(chunk, _e, cb) { h.update(chunk); done += chunk.length; if (onProgress) onProgress(done, total); cb(); },
  }));
  return h.digest('hex');
}

// Tải tiếp nếu đã có file .part (máy chủ hỗ trợ Range). signal: AbortSignal để dừng.
async function downloadIso({ url, dest, sha256, onProgress = () => {}, signal, fetchImpl = fetch }) {
  const part = dest + '.part';
  let have = fs.existsSync(part) ? fs.statSync(part).size : 0;
  const res = await fetchImpl(url, { signal, headers: have ? { Range: `bytes=${have}-` } : {} });
  if (res.status === 200) have = 0;
  else if (res.status !== 206) throw new Error(`HTTP ${res.status}`);
  const total = have + Number(res.headers.get('content-length') || 0);
  let done = have, last = 0;
  const out = fs.createWriteStream(part, { flags: have ? 'a' : 'w' });
  await pipeline(Readable.fromWeb(res.body), new Transform({
    transform(chunk, _e, cb) {
      done += chunk.length;
      const now = Date.now();
      if (now - last > 500) { last = now; onProgress({ phase: 'download', done, total }); }
      cb(null, chunk);
    },
  }), out, { signal });
  onProgress({ phase: 'verify', done: 0, total });
  const got = await sha256File(part, (d, t) => onProgress({ phase: 'verify', done: d, total: t }));
  if (got !== sha256.toLowerCase()) { fs.rmSync(part, { force: true }); throw new Error('SHA-256 mismatch'); }
  fs.renameSync(part, dest);
  return dest;
}
module.exports = { sha256File, downloadIso };
