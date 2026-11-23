// S41 M275 — Studio cũ giữ queue.lock: runner gặp loại việc không biết thì để chờ (không đánh lỗi), việc sau vẫn chạy;
// addItem báo rõ Studio cũ (pid, cổng) khi người giữ khoá chưa biết loại việc; người giữ khoá nhường cho runner mới hơn.
// Không chạy script xử lý thật. AVS_HOME là thư mục tạm. Chạy: node --test scripts/tests/s41_m275_queue.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-queue-m275-'));
process.env.AVS_HOME = HOME;
process.env.AVS_NO_LAUNCHCTL = '1';
process.env.AVS_NO_PORT_LOOKUP = '1';
const QFILE = path.join(HOME, 'queue.json'), LOCK = path.join(HOME, 'queue.lock');
let Q, other;

before(async () => {
  Q = await import('../queue.mjs');
  other = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' }); // a live pid that is not us
});
after(() => { other?.kill(); fs.rmSync(HOME, { recursive: true, force: true }); });

const write = items => fs.writeFileSync(QFILE, JSON.stringify({ version: 1, items }));
const item = (id, kind, extra = {}) => ({ id, kind, input: 'x', title: id, state: 'queued', opts: {}, outputs: [], error: null, ...extra });
const get = id => Q.loadQueue().items.find(x => x.id === id);
const quiet = () => {};

test('runItem: loại việc lạ (job của bản mới hơn) giữ trạng thái chờ, không thành lỗi', () => {
  fs.rmSync(LOCK, { force: true });
  write([item('u1', 'future_kind')]);
  const r = new Runner0();
  r.runItem(Q.loadQueue().items[0]);
  assert.equal(get('u1').state, 'queued');
  assert.equal(get('u1').error, null);
  assert.match(get('u1').step, /Chờ Studio bản mới/);
});

test('tick: bỏ qua loại việc lạ, chạy việc đứng sau', async () => {
  fs.rmSync(LOCK, { force: true });
  write([item('u1', 'future_kind'), item('k2', 'topic')]);
  const r = new Runner0(); const ran = [];
  r.runItem = it => { if (Q.isKind(it.kind)) ran.push(it.id); };
  await r.tick();
  assert.deepEqual(ran, ['k2']);
  assert.equal(get('u1').state, 'queued');
  r.stop({ requeue: false });
});

test('khoá ghi danh sách loại việc và cổng của Studio', async () => {
  fs.rmSync(LOCK, { force: true }); write([]);
  const r = new Q.Runner({ role: 'server', daemon: false, log: quiet, port: 5551 });
  await r.tick();
  const l = JSON.parse(fs.readFileSync(LOCK, 'utf8'));
  assert.equal(l.pid, process.pid); assert.equal(l.port, 5551);
  assert.ok(l.kinds.includes('merge_takes'));
  r.stop({ requeue: false });
});

test('addItem: Studio cũ (khoá không có kinds) giữ hàng đợi → báo rõ pid, cổng; loại cũ vẫn thêm được', () => {
  write([]);
  fs.writeFileSync(LOCK, JSON.stringify({ pid: other.pid, role: 'server', since: new Date().toISOString() }));
  assert.throws(() => Q.addItem({ kind: 'merge_takes', input: 'x' }), e => e.status === 409 && new RegExp(`Studio bản cũ \\(pid ${other.pid}`).test(e.message));
  assert.equal(Q.loadQueue().items.length, 0);
  assert.ok(Q.addItem({ kind: 'topic', input: 'chủ đề' }).id);
  fs.writeFileSync(LOCK, JSON.stringify({ pid: other.pid, role: 'server', port: 5187, kinds: ['topic'] }));
  assert.throws(() => Q.addItem({ kind: 'merge_takes', input: 'x' }), /pid \d+, cổng 5187/);
  fs.writeFileSync(LOCK, JSON.stringify({ pid: other.pid, role: 'server', kinds: Object.keys(Q.KINDS) }));
  assert.ok(Q.addItem({ kind: 'merge_takes', input: 'x' }).id);
  fs.rmSync(LOCK, { force: true });
});

test('nhường khoá: runner thụ động xin, người giữ khoá rảnh và không biết loại việc thì nhả', async () => {
  // người giữ khoá = "bản cũ" giả lập: isKind không biết merge_takes. Ở đây chính là process này với KINDS đầy đủ,
  // nên giả lập bằng một mục loại lạ mà file xin (want) biết.
  fs.rmSync(LOCK, { force: true });
  write([item('u1', 'future_kind')]);
  const holder = new Runner0();
  await holder.tick();
  assert.equal(JSON.parse(fs.readFileSync(LOCK, 'utf8')).pid, process.pid);
  fs.writeFileSync(LOCK + '.want', JSON.stringify({ pid: other.pid, kinds: ['future_kind'], t: Date.now() }));
  await holder.tick();
  assert.ok(!fs.existsSync(LOCK), 'khoá đã nhả');
  assert.equal(holder.active, false);
  await holder.tick(); // trong 30 s không lấy lại
  assert.ok(!fs.existsSync(LOCK));
  holder.stop({ requeue: false });
});

test('xin khoá: runner thụ động thấy việc mình biết mà người giữ chưa biết thì ghi file xin', async () => {
  write([item('m1', 'merge_takes')]);
  fs.writeFileSync(LOCK, JSON.stringify({ pid: other.pid, role: 'server', kinds: ['topic'] }));
  fs.rmSync(LOCK + '.want', { force: true });
  const r = new Runner0();
  await r.tick();
  const w = JSON.parse(fs.readFileSync(LOCK + '.want', 'utf8'));
  assert.equal(w.pid, process.pid); assert.ok(w.kinds.includes('merge_takes'));
  fs.rmSync(LOCK, { force: true }); fs.rmSync(LOCK + '.want', { force: true });
});

function Runner0() { return new Q.Runner({ role: 'test', daemon: true, log: quiet, execDue: () => {} }); }
