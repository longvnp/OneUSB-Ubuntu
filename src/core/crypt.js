// Mã hoá mật khẩu kiểu SHA-512 crypt ($6$), đúng định dạng Ubuntu dùng trong /etc/shadow và autoinstall.
// Theo đặc tả của Ulrich Drepper (https://www.akkadia.org/drepper/SHA-crypt.txt). Mật khẩu chữ thô không bao giờ ghi ra USB.
const crypto = require('node:crypto');
const B64 = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const sha = (...parts) => { const h = crypto.createHash('sha512'); for (const p of parts) h.update(p); return h.digest(); };
// Lặp lại khối b cho đủ n byte.
const fill = (b, n) => { const out = Buffer.alloc(n); for (let i = 0; i < n; i++) out[i] = b[i % b.length]; return out; };

function sha512crypt(password, salt, rounds) {
  const custom = rounds !== undefined;
  rounds = Math.min(999999999, Math.max(1000, rounds || 5000));
  const P = Buffer.from(password, 'utf8'), S = Buffer.from(String(salt).slice(0, 16), 'utf8');
  const B = sha(P, S, P);
  const a = crypto.createHash('sha512').update(P).update(S).update(fill(B, P.length));
  for (let n = P.length; n > 0; n >>= 1) a.update(n & 1 ? B : P);
  let A = a.digest();
  const DP = (() => { const h = crypto.createHash('sha512'); for (let i = 0; i < P.length; i++) h.update(P); return h.digest(); })();
  const Pseq = fill(DP, P.length);
  const DS = (() => { const h = crypto.createHash('sha512'); for (let i = 0; i < 16 + A[0]; i++) h.update(S); return h.digest(); })();
  const Sseq = fill(DS, S.length);
  let C = A;
  for (let i = 0; i < rounds; i++) {
    const h = crypto.createHash('sha512');
    h.update(i & 1 ? Pseq : C);
    if (i % 3) h.update(Sseq);
    if (i % 7) h.update(Pseq);
    h.update(i & 1 ? C : Pseq);
    C = h.digest();
  }
  const order = [[0, 21, 42], [22, 43, 1], [44, 2, 23], [3, 24, 45], [25, 46, 4], [47, 5, 26], [6, 27, 48], [28, 49, 7], [50, 8, 29], [9, 30, 51],
    [31, 52, 10], [53, 11, 32], [12, 33, 54], [34, 55, 13], [56, 14, 35], [15, 36, 57], [37, 58, 16], [59, 17, 38], [18, 39, 60], [40, 61, 19], [62, 20, 41]];
  let out = '';
  const enc = (v, n) => { for (let i = 0; i < n; i++) { out += B64[v & 63]; v >>= 6; } };
  for (const [x, y, z] of order) enc((C[x] << 16) | (C[y] << 8) | C[z], 4);
  enc(C[63], 2);
  return `$6$${custom ? `rounds=${rounds}$` : ''}${S.toString('utf8')}$${out}`;
}
const randomSalt = () => Array.from(crypto.randomBytes(16), b => B64[b & 63]).join('');
const hashPassword = password => sha512crypt(String(password), randomSalt());
module.exports = { sha512crypt, hashPassword };
