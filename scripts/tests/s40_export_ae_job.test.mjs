// S40 M262: job nền `export_ae` (scripts/export_ae_job.mjs, kind trong scripts/queue.mjs) + route studio/routes/87_export_ae.mjs.
// Không render trong CI: chạy thật với --no-bake (không mở Chrome, không cần ffmpeg).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-xae-'));
process.env.AVS_HOME = path.join(TMP, 'home'); // queue.json riêng của test: đặt trước khi nạp queue.mjs
const { KINDS, argsFor, loadQueue } = await import('../queue.mjs');
const J = await import('../export_ae_job.mjs');
const route = (await import('../../studio/routes/87_export_ae.mjs')).default;
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));

function project(name) {
  const dir = path.join(TMP, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'timeline.json'), JSON.stringify({ fps: 30, width: 1080, height: 1920, duration: 3, scenes: [{ type: 'title', start: 0, end: 2, title: 'Xin chào' }] }));
  return dir;
}

test('normOpts: chỉ nhận ae / premiere, bỏ trùng và lạ; không còn đích nào thì báo lỗi', () => {
  assert.deepEqual(J.normOpts({ targets: ['premiere', 'ae', 'x', 'ae'] }), { targets: ['ae', 'premiere'], bake: true });
  assert.deepEqual(J.normOpts({ targets: 'premiere', bake: false }), { targets: ['premiere'], bake: false });
  assert.throws(() => J.normOpts({ targets: ['../x'] }), /After Effects, Premiere/);
  assert.throws(() => J.normOpts({}), /After Effects, Premiere/);
});

test('queue: kind export_ae có script, argsFor lọc đích và --no-bake', () => {
  assert.equal(KINDS.export_ae.script, 'export_ae_job.mjs');
  assert.ok(fs.existsSync(path.join(HERE, '..', KINDS.export_ae.script)));
  assert.deepEqual(argsFor({ kind: 'export_ae', input: '/p', opts: { targets: ['ae', 'premiere'], bake: false } }), ['/p', '--targets', 'ae,premiere', '--no-bake']);
  assert.deepEqual(argsFor({ kind: 'export_ae', input: '/p', opts: { targets: ['rm -rf'] } }), ['/p', '--targets', 'ae']);
  assert.deepEqual(argsFor({ kind: 'export_ae', input: '/p', opts: {} }), ['/p', '--targets', 'ae']);
});

test('progressFor: tăng dần, trong [0, 0.98], mỗi đích một đoạn', () => {
  const t = ['ae', 'premiere'];
  const seq = [[ 'ae', 0, 0 ], [ 'ae', 1, 3 ], [ 'ae', 3, 3 ], [ 'premiere', 0, 0 ], [ 'premiere', 2, 2 ]].map(([phase, done, total]) => J.progressFor(t, { phase, done, total }));
  for (let i = 1; i < seq.length; i++) assert.ok(seq[i] >= seq[i - 1], `không lùi ở bước ${i}`);
  assert.ok(seq[0] > 0 && seq.at(-1) <= 0.98);
  assert.ok(J.progressFor(['premiere'], { phase: 'premiere', done: 1, total: 1 }) > 0.9);
});

test('chạy job thật (--no-bake): gói có build.jsx + premiere.xml + manifest, RESULT trỏ thư mục gói', () => {
  const dir = project('Dự án Thử');
  assert.equal(J.readPack(dir), null, 'chưa xuất thì chưa có gói');
  const p = spawnSync(process.execPath, [path.join(HERE, '..', 'export_ae_job.mjs'), dir, '--targets', 'ae,premiere', '--no-bake'], { encoding: 'utf8' });
  assert.equal(p.status, 0, p.stdout + p.stderr);
  const steps = p.stdout.split('\n').filter(l => l.startsWith('@@ ')).map(l => +l.split(' ')[1]);
  assert.ok(steps.length >= 4 && steps.every((v, i) => i === 0 || v >= steps[i - 1]), 'tiến độ không lùi');
  const r = JSON.parse(p.stdout.split('\n').find(l => l.startsWith('RESULT ')).slice(7));
  assert.equal(r.outputs[0], J.packDir(dir));
  assert.equal(path.basename(r.pack), 'du-an-thu_ae');
  assert.equal(r.ae.baked, 0, 'không bake thì không có cảnh baked');
  for (const f of ['build.jsx', 'premiere.xml', 'manifest.json', 'captions.srt']) assert.ok(fs.existsSync(path.join(r.pack, f)), f);
  const pk = J.readPack(dir);
  assert.equal(pk.ae && pk.premiere, true);
  assert.equal(pk.codec, null, 'manifest ghi không dựng cảnh baked');
  assert.equal(typeof pk.summary.native, 'number');
});

test('chỉ Premiere: không xoá gói After Effects đã có', () => {
  const dir = project('Chi Premiere');
  assert.equal(spawnSync(process.execPath, [path.join(HERE, '..', 'export_ae_job.mjs'), dir, '--targets', 'ae', '--no-bake']).status, 0);
  const p = spawnSync(process.execPath, [path.join(HERE, '..', 'export_ae_job.mjs'), dir, '--targets', 'premiere', '--no-bake'], { encoding: 'utf8' });
  assert.equal(p.status, 0, p.stderr);
  const pk = J.readPack(dir);
  assert.ok(pk.ae && pk.premiere);
});

test('job lỗi: thiếu timeline.json → dòng LỖI và mã thoát khác 0 (queue không thử lại vì "Không thấy")', () => {
  const p = spawnSync(process.execPath, [path.join(HERE, '..', 'export_ae_job.mjs'), path.join(TMP, 'khong-co'), '--targets', 'ae'], { encoding: 'utf8' });
  assert.notEqual(p.status, 0);
  assert.match(p.stdout, /^LỖI: Không thấy dự án/m);
});

// route với ctx giả: json/body như server.mjs, project = dự án đang mở
function call(handler, method, p, body) {
  return new Promise(ok => {
    const res = {}, req = { method };
    handler.ctx.json = (_r, o, c = 200) => ok({ code: c, o });
    Promise.resolve(handler.fn(req, res, p, new URL('http://x' + p))).then(h => { if (h === false) ok({ code: 0, o: null }); });
  });
}
function mk(dir) {
  const h = { ctx: { project: dir ? { dir } : null, body: async () => h.b } };
  h.fn = route(h.ctx);
  return (method, p, b) => { h.b = b; return call(h, method, p, b); };
}

test('route: bỏ qua đường khác, cần dự án, kiểm đích, xếp việc, việc đang chờ thì không xếp thêm', async () => {
  assert.equal((await mk(null)('GET', '/api/other')).code, 0);
  assert.equal((await mk(null)('GET', '/api/export-ae')).code, 400);
  const dir = project('Route');
  const R = mk(dir);
  assert.deepEqual((await R('GET', '/api/export-ae')).o, { job: null, pack: null });
  const bad = await R('POST', '/api/export-ae', { ae: false, premiere: false });
  assert.equal(bad.code, 400); assert.match(bad.o.error, /After Effects/);
  const a = await R('POST', '/api/export-ae', { ae: true, premiere: true, bake: false });
  assert.equal(a.code, 200); assert.equal(a.o.item.state, 'queued');
  assert.deepEqual(a.o.item.targets, ['ae', 'premiere']); assert.equal(a.o.item.bake, false);
  const q = loadQueue().items.filter(x => x.kind === 'export_ae');
  assert.equal(q.length, 1); assert.equal(q[0].input, dir);
  const b = await R('POST', '/api/export-ae', { ae: true });
  assert.equal(b.o.already, true); assert.equal(b.o.item.id, a.o.item.id);
  assert.equal(loadQueue().items.filter(x => x.kind === 'export_ae').length, 1, 'không xếp trùng');
  assert.equal((await R('GET', '/api/export-ae')).o.job.id, a.o.item.id);
  const op = await R('POST', '/api/export-ae/open', {});
  assert.equal(op.code, 404, 'chưa có gói thì không mở');
  assert.equal((await R('GET', '/api/export-ae/open')).code, 0);
});
