// Chọn đúng file ISO Ubuntu chính thức từ danh sách SHA256SUMS của releases.ubuntu.com.
const BASE = 'https://releases.ubuntu.com';
const SERIES = ['24.04', '26.04'];
const KINDS = { desktop: 'desktop', server: 'live-server' };
const sumsUrl = series => `${BASE}/${series}/SHA256SUMS`;

// Mỗi dòng: "<sha256> *<tên file>".
const parseSums = text => String(text).split(/\r?\n/).map(l => /^([0-9a-f]{64}) [ *]?(\S+)$/i.exec(l.trim()))
  .filter(Boolean).map(m => ({ sha256: m[1].toLowerCase(), name: m[2] }));

const RE = /^ubuntu-(\d{2}\.\d{2})((?:\.\d+)*)-(desktop|live-server)-amd64\.iso$/;
function isoInfo(file) {
  const m = RE.exec(String(file).split(/[\\/]/).pop());
  return m ? { kind: m[3] === 'desktop' ? 'desktop' : 'server', series: m[1], version: m[1] + m[2] } : null;
}
const cmp = (a, b) => {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
};
// Bản mới nhất (số bản vá cao nhất) của đúng loại và dòng.
function pickIso(sums, { kind, series }) {
  if (!KINDS[kind] || !SERIES.includes(series)) throw new Error(`Unsupported Ubuntu choice: ${kind} ${series}`);
  const hits = sums.map(s => ({ ...s, info: isoInfo(s.name) })).filter(s => s.info && s.info.kind === kind && s.info.series === series);
  if (!hits.length) throw new Error(`No Ubuntu ${series} ${kind} ISO found on releases.ubuntu.com.`);
  const best = hits.reduce((m, s) => (cmp(s.info.version, m.info.version) > 0 ? s : m));
  return { name: best.name, sha256: best.sha256, version: best.info.version, url: `${BASE}/${series}/${best.name}` };
}
module.exports = { SERIES, parseSums, pickIso, isoInfo, sumsUrl };
