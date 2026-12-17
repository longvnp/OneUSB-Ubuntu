// Tạo assets/icon.png và assets/icon.ico từ assets/logo.svg (chạy: node_modules\.bin\electron scripts\make-icon.js).
const { app, BrowserWindow, nativeImage } = require('electron');
const fs = require('node:fs'), path = require('node:path');
const dir = path.join(__dirname, '..', 'assets');
app.whenReady().then(async () => {
  const svg = fs.readFileSync(path.join(dir, 'logo.svg'), 'utf8');
  const win = new BrowserWindow({ show: false, width: 256, height: 256, useContentSize: true, transparent: true, frame: false });
  const html = `<body style="margin:0;background:transparent"><div style="width:256px;height:256px">${svg.replace('<svg ', '<svg width="256" height="256" ')}</div>`;
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  await new Promise(r => setTimeout(r, 400));
  const big = (await win.webContents.capturePage()).resize({ width: 256, height: 256, quality: 'best' });
  fs.writeFileSync(path.join(dir, 'icon.png'), big.toPNG());
  const sizes = [256, 64, 48, 32, 16];
  const pngs = sizes.map(s => (s === 256 ? big : big.resize({ width: s, height: s, quality: 'best' })).toPNG());
  const head = Buffer.alloc(6); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
  let off = 6 + 16 * sizes.length;
  const ents = sizes.map((s, i) => { const e = Buffer.alloc(16); e[0] = s === 256 ? 0 : s; e[1] = s === 256 ? 0 : s; e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6); e.writeUInt32LE(pngs[i].length, 8); e.writeUInt32LE(off, 12); off += pngs[i].length; return e; });
  fs.writeFileSync(path.join(dir, 'icon.ico'), Buffer.concat([head, ...ents, ...pngs]));
  console.log('OK icon');
  app.quit();
});
