// Danh mục app Linux: đọc file, lọc theo Desktop/Server, chọn app (app bắt buộc của loại đó luôn có).
const fs = require('node:fs');
const loadCatalog = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const groupOf = (a, kind) => (kind === 'server' && a.serverGroup ? a.serverGroup : a.group);
const appsFor = (cat, kind) => cat.apps.filter(a => a.kinds.includes(kind)).map(a => ({ ...a, group: groupOf(a, kind) }));
function resolveSelection(cat, kind, ids) {
  const list = appsFor(cat, kind), known = new Set(list.map(a => a.id));
  const bad = ids.filter(id => !known.has(id));
  if (bad.length) throw new Error(`Unknown app for Ubuntu ${kind}: ${bad.join(', ')}`);
  const want = new Set(ids);
  return list.filter(a => a.fixed || want.has(a.id));
}
module.exports = { loadCatalog, appsFor, resolveSelection };
