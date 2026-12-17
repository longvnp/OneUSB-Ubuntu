const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { repairUsb } = require('../src/core/repair');
const base = t => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'oneusb-rt-'));
  t.after(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));
  return { action: 'check', serial: '[', size: 100, root: 'x', tmpRoot, onProgress() {}, pollMs: 5 };
};
const leftovers = tmpRoot => fs.readdirSync(tmpRoot).filter(n => n.startsWith('oneusb-fix-'));

test('gửi đúng tham số cho script và trả thông báo khi xong', async t => {
  const o = base(t); let params;
  const msg = await repairUsb({ ...o, runElevated: async p => {
    params = JSON.parse(fs.readFileSync(p, 'utf8'));
    fs.writeFileSync(params.status, JSON.stringify({ message: 'Ổ E: không có lỗi', percent: 100, done: true, error: '' }));
  } });
  assert.strictEqual(msg, 'Ổ E: không có lỗi');
  assert.deepStrictEqual([params.action, params.serial, params.size], ['check', '[', 100]);
  assert.deepStrictEqual(leftovers(o.tmpRoot), []);
});
test('script báo lỗi thì ném lỗi và dọn thư mục tạm', async t => {
  const o = base(t);
  await assert.rejects(repairUsb({ ...o, action: 'format', runElevated: async p => {
    const { status } = JSON.parse(fs.readFileSync(p, 'utf8'));
    fs.writeFileSync(status, JSON.stringify({ message: 'Chưa có gì bị thay đổi.', percent: 0, done: true, error: 'boom' }));
  } }), /boom/);
  assert.deepStrictEqual(leftovers(o.tmpRoot), []);
});
test('UAC bị từ chối thì báo dễ hiểu', async t => {
  const o = base(t);
  await assert.rejects(repairUsb({ ...o, runElevated: async () => { throw new Error('canceled by user'); } }), /quyền admin/);
  assert.deepStrictEqual(leftovers(o.tmpRoot), []);
});
test('script chết giữa chừng không được báo thành công', async t => {
  await assert.rejects(repairUsb({ ...base(t), runElevated: async () => {} }), /dừng giữa chừng/);
});
test('việc lạ hoặc thiếu serial thì dừng trước khi xin quyền', async t => {
  let called = false; const runElevated = async () => { called = true; };
  await assert.rejects(repairUsb({ ...base(t), action: 'rm', runElevated }), /không hợp lệ/);
  await assert.rejects(repairUsb({ ...base(t), serial: ' ', runElevated }), /chọn một USB/);
  assert.strictEqual(called, false);
});
