// Giao diện OneUSB Ubuntu: 6 bước, chọn Ubuntu + ứng dụng, tải ISO, chọn USB, tài khoản, xem lại và tạo.
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const NEED_GB = { desktop: 16, server: 8 };
const S = { kind: 'desktop', series: '26.04', cat: null, picked: { desktop: null, server: null }, iso: null, usb: [], busy: false };

// ---- Ngôn ngữ ----
function applyLang() {
  document.documentElement.lang = LANG;
  $$('[data-i18n]').forEach(e => { e.textContent = t(e.dataset.i18n); });
  $$('#lang button').forEach(b => b.classList.toggle('on', b.dataset.l === LANG));
  go(cur); renderApps(); renderIso(); renderUsb(); renderSum(); renderOta();
}
$$('#lang button').forEach(b => b.onclick = () => { LANG = b.dataset.l; localStorage.setItem('lang', LANG); applyLang(); });

// ---- Bước ----
const tabs = $$('#mt>button'), panes = $$('.pane');
let cur = 0;
function go(i) {
  cur = Math.max(0, Math.min(5, i));
  tabs.forEach((x, k) => { x.classList.toggle('on', k === cur); x.classList.toggle('done', k < cur); });
  panes.forEach((p, k) => p.classList.toggle('on', k === cur));
  $('#back').hidden = cur === 0;
  $('#next').textContent = t(cur === 5 ? 'b.create' : 'b.next');
  if (cur === 2) refreshIso();
  if (cur === 3 && !S.usb.length) rescan();
  if (cur === 5) renderSum();
}
tabs.forEach((x, k) => x.onclick = () => go(k));
$('#back').onclick = () => go(cur - 1);
$('#next').onclick = () => (cur === 5 ? create() : go(cur + 1));

// ---- Loại, phiên bản, ứng dụng ----
async function loadCatalog() {
  S.cat = await api.catalog(S.kind);
  if (!S.picked[S.kind]) S.picked[S.kind] = new Set(S.cat.apps.filter(a => a.default || a.fixed).map(a => a.id));
  renderApps();
}
function renderApps() {
  if (!S.cat) return;
  // Nhóm theo đúng thứ tự trong danh mục (Server: Luôn có, Nên có, Thêm), bỏ nhóm không có app.
  const picked = S.picked[S.kind], used = new Set(S.cat.apps.map(a => (S.kind === 'server' ? (a.serverGroup || a.group) : a.group)));
  const order = Object.keys(S.cat.groups).filter(g => used.has(g));
  $('#groups').innerHTML = order.map(g => `<div class="g"><b>${esc(S.cat.groups[g]?.[LANG] || g)}</b>${
    S.cat.apps.filter(a => (S.kind === 'server' ? (a.serverGroup || a.group) : a.group) === g).map(a =>
      `<label class="ck"><input type="checkbox" data-id="${esc(a.id)}" ${picked.has(a.id) ? 'checked' : ''} ${a.fixed ? 'disabled' : ''}><span><b>${esc(a.name)}${
        a.fixed ? '' : a.default ? ` <i class="tag">${t('rec')}</i>` : ''}</b><small>${esc(a.desc?.[LANG] || '')}</small></span></label>`).join('')}</div>`).join('');
  count();
}
function count() {
  $('#n').textContent = S.picked[S.kind] ? S.picked[S.kind].size : 0;
  const claude = S.picked[S.kind]?.has('claude-code');
  $('#claudefullrow').hidden = !claude;
  if (!claude) $('#o-claudefull').checked = false;
}
$('#groups').addEventListener('change', e => {
  const id = e.target.dataset.id; if (!id) return;
  e.target.checked ? S.picked[S.kind].add(id) : S.picked[S.kind].delete(id);
  count();
});
function setKind(k) {
  S.kind = k;
  $$('#kind .opt').forEach(o => o.classList.toggle('on', o.dataset.k === k));
  $$('.desk').forEach(e => { e.hidden = k !== 'desktop'; });
  $$('.srv').forEach(e => { e.hidden = k !== 'server'; });
  if ($('#hostname').value === (k === 'desktop' ? 'ubuntu-server' : 'ubuntu-pc')) $('#hostname').value = k === 'desktop' ? 'ubuntu-pc' : 'ubuntu-server';
  S.iso = null; loadCatalog(); renderUsb();
}
$$('#kind .opt').forEach(o => { o.onclick = () => setKind(o.dataset.k); o.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') setKind(o.dataset.k); }; });
$$('#vers .ver').forEach(v => v.onclick = () => { S.series = v.dataset.s; $$('#vers .ver').forEach(x => x.classList.toggle('on', x === v)); S.iso = null; });

// ---- ISO ----
let isoSt = null, dlStart = 0, dlFrom = 0, isoErr = '';
const gb = b => (b / 1e9).toFixed(1);
async function refreshIso() {
  isoSt = await api.isoStatus(S.kind, S.series);
  if (!S.iso || !S.iso.manual) S.iso = isoSt.file ? { file: isoSt.file, verified: isoSt.verified } : null;
  renderIso();
}
function renderIso(p) {
  const label = `${S.kind === 'desktop' ? 'Desktop' : 'Server'} ${S.series}`;
  const st = $('#isost'), name = $('#isoname'), note = $('#isonote'), bar = $('#isobar');
  bar.hidden = !p;
  $('#isoerr').hidden = !isoErr; $('#isoerr').textContent = isoErr;
  const dling = !!p && p.phase === 'download';
  $('#isodl').hidden = dling; $('#isostop').hidden = !dling;
  if (p) {
    bar.value = p.total ? Math.round(100 * p.done / p.total) : 0;
    if (p.phase === 'download') {
      const sec = (Date.now() - dlStart) / 1000, rate = sec > 1 ? (p.done - dlFrom) / sec / 1e6 : 0;
      note.textContent = t('iso.dling', gb(p.done), gb(p.total), rate.toFixed(0));
    } else note.textContent = t('iso.verifying', bar.value);
    return;
  }
  if (!isoSt) { name.textContent = ''; note.textContent = ''; return; }
  const latest = isoSt.latest ? t('iso.latest', isoSt.latest.name) : t('iso.offline');
  if (S.iso) {
    name.textContent = S.iso.file;
    note.textContent = (S.iso.verified ? t('iso.ok') : '') + (S.iso.verified ? ' · ' : '') + latest;
    st.className = 'st ' + (S.iso.verified ? 'ok' : 'miss');
    st.textContent = t(S.iso.verified ? 'iso.ready' : 'iso.unchecked');
    $('#isocheck').hidden = S.iso.verified;
    $('#isodl').hidden = !!isoSt.isLatest && S.iso.file === isoSt.file;
  } else {
    name.textContent = isoSt.latest ? isoSt.latest.name : label;
    note.textContent = isoSt.latest ? t('iso.none', label, isoSt.latest.name) : t('iso.offline');
    st.className = 'st miss'; st.textContent = t('iso.missing');
    $('#isocheck').hidden = true;
  }
}
api.onIso(p => renderIso(p));
$('#isodl').onclick = async () => {
  isoErr = ''; dlStart = Date.now(); dlFrom = 0; S.busy = true;
  renderIso({ phase: 'download', done: 0, total: 0 });
  const r = await api.download(S.kind, S.series, LANG);
  S.busy = false;
  if (r.ok) S.iso = { file: r.file, verified: true };
  else if (!r.stopped) isoErr = r.error;
  await refreshIso();
};
$('#isostop').onclick = () => api.stopDownload();
$('#isocheck').onclick = async () => {
  if (!S.iso) return;
  isoErr = ''; renderIso({ phase: 'verify', done: 0, total: 1 });
  const r = await api.verifyIso(S.iso.file, LANG);
  if (r.ok && (r.info.kind !== S.kind || r.info.series !== S.series)) isoErr = t('iso.wrongkind', S.kind === 'desktop' ? 'Desktop' : 'Server', S.series);
  else if (r.ok) S.iso.verified = true;
  else isoErr = r.error;
  renderIso();
};
$('#isopick').onclick = async () => {
  const f = await api.pickIso(LANG);
  if (!f) return;
  isoErr = ''; S.iso = { file: f, verified: false, manual: true };
  renderIso(); $('#isocheck').click();
};
$('#isodir').onclick = () => api.openFolder();

// ---- USB ----
async function rescan() {
  $('#usb').innerHTML = `<option>…</option>`;
  try { S.usb = (await api.targets()).usb; } catch { S.usb = []; }
  renderUsb();
}
function renderUsb() {
  const sel = $('#usb'), keep = sel.value;
  sel.innerHTML = S.usb.length ? S.usb.map(u => `<option value="${esc(u.serial)}">${esc(u.model)} · ${Math.round(u.size / 1e9)} GB · ${esc(u.serial)}</option>`).join('')
    : `<option value="">${t('usb.none')}</option>`;
  if (S.usb.some(u => u.serial === keep)) sel.value = keep;
  const u = S.usb.find(x => x.serial === sel.value), need = NEED_GB[S.kind];
  $('#need').textContent = t('need.p', S.kind === 'desktop' ? 'Desktop' : 'Server', need) + (u ? ' ' + t(u.size >= need * 0.9e9 ? 'need.ok' : 'need.small', Math.round(u.size / 1e9)) : '');
}
$('#usb').onchange = renderUsb;
$('#rescan').onclick = rescan;
$$('[data-fix]').forEach(b => b.onclick = async () => {
  const serial = $('#usb').value;
  if (!serial) return show(t('err.title'), t('err.usb'));
  work(t('work.fix'));
  const r = await api.repair(b.dataset.fix, serial, LANG);
  if (r.cancelled) return $('#dlg').close();
  show(r.ok ? r.title : t('err.title'), r.ok ? r.message : r.error);
});

// ---- Biểu mẫu & xem lại ----
function form() {
  const u = S.usb.find(x => x.serial === $('#usb').value);
  return {
    kind: S.kind, series: S.series, apps: [...(S.picked[S.kind] || [])],
    hostname: $('#hostname').value, username: $('#username').value, password: $('#password').value,
    autologin: $('#autologin').checked, sshKey: $('#sshkey').value,
    options: { update: $('#o-update').checked, drivers: $('#o-drivers').checked, vntime: $('#o-vntime').checked,
      nopasswd: $('#o-nopasswd').checked, claudeFull: $('#o-claudefull').checked },
    target: u ? { serial: u.serial, size: u.size } : {},
  };
}
function renderSum() {
  if (!S.cat) return;
  const f = form(), names = S.cat.apps.filter(a => f.apps.includes(a.id)).map(a => a.name);
  const u = S.usb.find(x => x.serial === f.target.serial);
  const opts = [['update', 'opt.update'], ['drivers', 'opt.drivers'], ['vntime', 'opt.vntime'], ['nopasswd', 'opt.nopasswd'], ['claudeFull', 'opt.claude']]
    .filter(([k]) => f.options[k] && (k !== 'drivers' || S.kind === 'desktop')).map(([, k]) => t(k));
  const acc = t('sum.accv', f.username, f.hostname) + t(f.password ? 'sum.pw' : 'sum.nopw') + (S.kind === 'desktop' && f.autologin ? t('sum.auto') : '') + (S.kind === 'server' && f.sshKey.trim() ? t('sum.key') : '');
  const rows = [
    [t('sum.os'), `${S.kind === 'desktop' ? 'Desktop' : 'Server'} ${S.series} LTS`, 1],
    [t('sum.apps', names.length), names.join(', ') || t('sum.none'), 1],
    [t('sum.iso'), S.iso ? S.iso.file : t('sum.none'), 2],
    [t('sum.usb'), u ? `${u.model} · ${Math.round(u.size / 1e9)} GB` : t('sum.none'), 3],
    [t('sum.acc'), acc, 4],
    [t('sum.opt'), opts.join(', ') || t('sum.none'), 4],
  ];
  $('#sum').innerHTML = `<div class="box" style="padding:0">${rows.map(([k, v, s]) =>
    `<div class="srow"><b>${esc(k)}</b><span>${esc(v)}</span><span class="link" data-go="${s}">${t('sum.edit')}</span></div>`).join('')}</div>`;
  $('#sumwarn').textContent = t('sum.warn', u ? u.model : '…');
}
$('#sum').addEventListener('click', e => { const s = e.target.dataset.go; if (s) go(+s); });

// ---- Tạo USB ----
async function create() {
  if (S.busy) return;
  const f = form();
  if (!S.iso || !S.iso.verified) return show(t('err.title'), t('err.iso'));
  if (!f.target.serial) return show(t('err.title'), t('err.usb'));
  const v = await api.validate(f, LANG);
  if (!v.ok) return show(t('err.title'), v.error);
  S.busy = true; work(t('work.create'));
  const r = await api.create(f, S.iso.file, LANG);
  S.busy = false;
  if (r.cancelled) return $('#dlg').close();
  show(r.ok ? t('done.title') : t('err.title'), r.ok ? t('done.p', r.message) : r.error);
}

// ---- Hộp thông báo và tiến độ ----
function show(title, text) {
  $('#dt').textContent = title; $('#dp').textContent = text; $('#bar').hidden = true; $('#ok').hidden = false;
  if (!$('#dlg').open) $('#dlg').showModal();
}
function work(title) {
  $('#dt').textContent = title; $('#dp').textContent = ''; $('#bar').hidden = false; $('#bar').value = 0; $('#ok').hidden = true;
  if (!$('#dlg').open) $('#dlg').showModal();
}
$('#dlg').addEventListener('cancel', e => { if ($('#ok').hidden) e.preventDefault(); });
$('#ok').onclick = () => $('#dlg').close();
api.onProgress(s => { $('#dp').textContent = s.message || ''; $('#bar').value = s.percent || 0; });

// ---- Quyền admin, phiên bản ----
(async () => {
  const admin = await api.isAdmin();
  $('#adminbtn').hidden = admin; $('#adminon').hidden = !admin;
  $('#ver').textContent = 'v' + await api.version();
})();
$('#adminbtn').onclick = () => api.relaunchAdmin();
document.querySelectorAll('a.ext').forEach(a => a.onclick = e => { e.preventDefault(); api.openLink(a.dataset.url); });


// ---- Tự cập nhật: nút ở chân trang khi web có bản mới ----
let ota = null;
function renderOta() { if (!ota) return; $('#updbtn').hidden = false; $('#updbtn').textContent = t('ota.btn', ota.version); $('#updbtn').title = t('ota.tip'); }
api.updateCheck().then(r => { ota = r; renderOta(); }).catch(() => {});
api.onUpdateProgress(p => { work(t('ota.work', ota.version)); $('#dp').textContent = p + '%'; $('#bar').value = p; });
$('#updbtn').onclick = async () => {
  $('#updbtn').disabled = true;
  const r = await api.updateInstall(LANG);
  $('#updbtn').disabled = false;
  if (r.ok) { work(t('ota.work', ota.version)); $('#dp').textContent = t('ota.done'); $('#bar').value = 100; }
  else if (r.error) show(t('err.title'), r.error);
  else if ($('#dlg').open && !r.cancelled) $('#dlg').close();
};
loadCatalog().then(applyLang);
