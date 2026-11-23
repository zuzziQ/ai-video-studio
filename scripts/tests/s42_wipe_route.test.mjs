// S42 M272: route studio/routes/94_wipe.mjs + job `wipe` (scripts/wipe_job.mjs, scripts/queue.mjs) với lệnh giả
// scripts/tests/fixtures/fake_videowipe.mjs (CI không cài videowipe). AVS_HOME và dự án là thư mục tạm.
// Phần job chạy ffmpeg thật trên ~1 giây khung testsrc2; máy không có ffmpeg thì bỏ qua phần đó.
// Chạy: node --test scripts/tests/s42_wipe_route.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { readSrc } from './_src.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), SKILL = path.resolve(HERE, '../..');
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-wipe-'));
process.env.AVS_HOME = HOME;
process.env.AVS_WIPE_FAKE = '1'; // chỉ test bật lệnh giả .mjs (scripts/wipe_job.mjs fakeOk); mã thật không chạy .js / .mjs
const FAKE = path.join(HERE, 'fixtures', 'fake_videowipe.mjs'), LOG = path.join(HOME, 'vw.log');
const CONF = path.join(HOME, 'config.json');
const setConf = c => fs.writeFileSync(CONF, JSON.stringify(c));
const B = createRequire(import.meta.url)('../../engine/bake.js');
const HAS_FF = spawnSync('ffmpeg', ['-version']).status === 0 && spawnSync('ffprobe', ['-version']).status === 0;

// dự án tạm: 24 khung 322x182 (12 fps), khung đánh số từ 1 như work/frames của Studio
const DIR = path.join(HOME, 'proj'), FR = path.join(DIR, 'work', 'frames');
fs.mkdirSync(FR, { recursive: true }); fs.writeFileSync(path.join(DIR, 'timeline.json'), '{"clips":[]}');
if (HAS_FF) execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=322x182:rate=12', '-frames:v', '24', '-q:v', '3', '-start_number', '1', path.join(FR, '%05d.jpg')]);
const RANGE = { seq: 'work/frames/%05d.jpg', fps: 12, n0: 1, n1: 24 };

const { readJson } = await import('../../studio/security.mjs');
const json = (res, obj, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };
const ctx = { SKILL, json, body: req => readJson(req), project: { dir: DIR } };
const route = (await import('../../studio/routes/94_wipe.mjs')).default(ctx);
const srv = http.createServer(async (req, res) => { const u = new URL(req.url, 'http://x'); if (!(await route(req, res, u.pathname, u))) { res.writeHead(404); res.end('{}'); } });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
const URL0 = `http://127.0.0.1:${srv.address().port}`;
const call = async (p, body) => { const r = await fetch(URL0 + p, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { code: r.status, j: await r.json() }; };
const { argsFor, loadQueue } = await import('../queue.mjs');
after(() => { srv.close(); fs.rmSync(HOME, { recursive: true, force: true }); });

test('config: chỉ nhận đường dẫn tuyệt đối tới file chạy được, không kèm tham số, phải là videowipe', async () => {
  setConf({ llm: { provider: 'claude' } });
  for (const cmd of ['videowipe', 'rel/videowipe.exe', `${process.execPath} clean`, `${process.execPath};calc`, FAKE, path.join(HOME, 'nope.exe'), HOME]) {
    const { code, j } = await call('/api/wipe/config', { cmd });
    assert.equal(code, 400, `${cmd} → ${JSON.stringify(j)}`);
  }
  assert.match((await call('/api/wipe/config', { cmd: path.join(HOME, 'nope.exe') })).j.error, /Không thấy file/);
  // file chạy được nhưng không phải videowipe (node --version in số bản trơn)
  const { code, j } = await call('/api/wipe/config', { cmd: process.execPath });
  assert.equal(code, 400); assert.match(j.error, /không phải videowipe/);
  assert.deepEqual(JSON.parse(fs.readFileSync(CONF, 'utf8')), { llm: { provider: 'claude' } }, 'không lưu gì, giữ khoá khác');
  assert.equal((await call('/api/wipe/config', {})).code, 400);
});

test('status: theo config.wipe.cmd, rồi PATH; chạy --version (rơi về --help); đường dẫn đã lưu hỏng thì báo', async () => {
  setConf({ wipe: { cmd: path.join(HOME, 'gone', 'videowipe.exe') } });
  let { j } = await call('/api/wipe/status');
  assert.equal(j.ok, false); assert.equal(j.from, 'config'); assert.match(j.error, /đường dẫn đã lưu/);
  setConf({ wipe: { cmd: FAKE }, other: 1 });
  ({ j } = await call('/api/wipe/status'));
  assert.equal(j.ok, true, JSON.stringify(j)); assert.equal(j.from, 'config'); assert.equal(j.version, null);
  // bỏ đường dẫn: giữ khoá khác của config
  assert.equal((await call('/api/wipe/config', { cmd: '' })).j.ok, true);
  assert.deepEqual(JSON.parse(fs.readFileSync(CONF, 'utf8')), { other: 1 });
  setConf({ wipe: { cmd: FAKE } });
});

test('detect / trial / full: đường dẫn ngoài dự án bị chặn, cần xác nhận quyền, spec lạ bị từ chối', async () => {
  for (const seq of ['../x/%05d.jpg', path.join(HOME, 'x', '%05d.jpg'), 'work/frames/%05d.png', 'work/../../x/%05d.jpg', 'nope/%05d.jpg'])
    assert.equal((await call('/api/wipe/detect', { spec: { ...RANGE, seq }, ok: true })).code, 400, seq);
  assert.equal((await call('/api/wipe/detect', { spec: { ...RANGE, n1: 0 }, ok: true })).code, 400);
  const nc = await call('/api/wipe/detect', { spec: RANGE });
  assert.equal(nc.code, 403); assert.match(nc.j.error, /quyền/);
  assert.equal((await call('/api/wipe/full', { spec: { ...RANGE, ops: { wipe: { boxes: [{ x: 1, y: 1, w: 5, h: 5 }] } } } })).code, 400, 'không có vw');
  assert.equal((await call('/api/wipe/trial', { spec: RANGE, from: 'ffffffffffffffff', actions: {} })).code, 400);
  assert.equal((await call('/api/wipe/plan?d=../../x')).code, 400);
  const { j } = await call('/api/wipe/plan?d=ffffffffffffffff'); assert.equal(j.ready, null);
  assert.equal((await call('/api/wipe/other', {})).code, 404);
});

test('detect xếp việc `wipe` vào hàng đợi, ghi consent.json; argsFor lọc chế độ / from', async () => {
  const { code, j } = await call('/api/wipe/detect', { spec: RANGE, ok: true });
  assert.equal(code, 200, JSON.stringify(j)); assert.match(j.d, /^[0-9a-f]{16}$/); assert.equal(j.d, B.vwRange(RANGE));
  assert.ok(fs.existsSync(path.join(DIR, '.studio', 'wipe', 'consent.json')));
  const it = loadQueue().items.find(x => x.id === j.item.id);
  assert.equal(it.kind, 'wipe'); assert.equal(it.opts.mode, 'detect');
  assert.deepEqual(argsFor(it), [DIR, '--mode', 'detect', '--spec', JSON.stringify(RANGE)]);
  const again = await call('/api/wipe/detect', { spec: RANGE });
  assert.equal(again.j.item.id, j.item.id, 'việc đang chờ: trả việc đó, không xếp thêm (consent đã có)');
  assert.deepEqual(argsFor({ kind: 'wipe', input: DIR, opts: { mode: 'rm -rf', from: '../x', actions: { a: 'remove' } } }), [DIR, '--mode', 'detect', '--actions', '{"a":"remove"}']);
});

const job = (args, env = {}) => spawnSync(process.execPath, [path.join(SKILL, 'scripts', 'wipe_job.mjs'), DIR, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
const result = out => JSON.parse((out.match(/^RESULT (.*)$/m) || [])[1] || 'null');
const tmps = () => { const r = []; const walk = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { if (/\.tmp-\d+$/.test(f.name)) r.push(f.name); else if (f.isDirectory()) walk(path.join(d, f.name)); } }; walk(path.join(DIR, '.studio')); return r; };
// độ sáng trung bình một vùng của khung JPEG (ffmpeg thu về 1x1 xám)
const luma = (f, x, y, w, h) => execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-vf', `crop=${w}:${h}:${x}:${y},scale=1:1`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'])[0];

test('job: detect → full → chuỗi nướng đúng số khung; thử 3 giây; lỗi giữa chừng dọn tạm; plan lạ báo chưa hỗ trợ', { skip: !HAS_FF && 'máy không có ffmpeg' }, async () => {
  setConf({ wipe: { cmd: FAKE } });
  fs.rmSync(LOG, { force: true });
  // detect
  let r = job(['--mode', 'detect', '--spec', JSON.stringify(RANGE)], { FAKE_VW_LOG: LOG });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const d = result(r.stdout).d, W = path.join(DIR, '.studio', 'wipe', d);
  assert.equal(result(r.stdout).tracks, 2);
  assert.ok(fs.existsSync(path.join(W, '.ok')) && fs.existsSync(path.join(W, 'src.mp4')) && fs.existsSync(path.join(W, 'plan', 'wipe_plan.orig.json')));
  const argv0 = JSON.parse(fs.readFileSync(LOG, 'utf8').trim().split('\n').pop());
  assert.deepEqual([argv0[0], argv0[2], argv0[3]], ['clean', '--preview', '-o']);
  const pl = (await call('/api/wipe/plan?d=' + d)).j.ready;
  assert.deepEqual(pl.tracks.map(t => [t.id, t.kind, t.action]), [['sub-1', 'subtitle', 'remove'], ['logo-1', 'logo', 'keep']]);
  assert.equal(pl.n0, 1); assert.equal(pl.n1, 24); assert.ok(pl.tracks[0].ff.w > 0);
  // full: Xoá phụ đề, Giữ logo
  const act = { 'sub-1': 'remove', 'logo-1': 'keep' }, vw = { d, a: B.vwKey(act) };
  const sp = B.spec({ src: { seq: RANGE.seq, fps: 12, count: 24 }, in: 0, out: 23 / 12, bake: { wipe: { mode: 'delogo', boxes: [], vw } } }, 12);
  const spec = { seq: sp.seq, fps: sp.fps, n0: sp.n0, n1: sp.n1, ops: sp.ops, hash: sp.hash };
  const viaRoute = await call('/api/wipe/full', { spec, actions: act });
  assert.equal(viaRoute.code, 200, JSON.stringify(viaRoute.j));
  assert.equal((await call('/api/wipe/full', { spec, actions: { 'sub-1': 'remove', 'logo-1': 'remove' } })).code, 400, 'lựa chọn khác mã a');
  r = job(['--mode', 'full', '--spec', JSON.stringify(spec), '--actions', JSON.stringify(act)], { FAKE_VW_LOG: LOG });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const res = result(r.stdout); assert.equal(res.hash, sp.hash); assert.equal(res.n, 24);
  const out = path.join(DIR, '.studio', 'bake', sp.hash), frames = fs.readdirSync(out).filter(f => /^\d{5}\.jpg$/.test(f)).sort();
  assert.equal(frames.length, 24); assert.equal(frames[0], '00001.jpg'); assert.equal(frames[23], '00024.jpg');
  assert.ok(fs.existsSync(path.join(out, '.ok')));
  const reviewed = JSON.parse(fs.readFileSync(path.join(W, 'plan', 'wipe_plan.json'), 'utf8'));
  assert.deepEqual(reviewed.tracks.map(t => t.action), ['remove', 'keep'], 'Studio ghi lại plan đã duyệt');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(W, 'reviewed.json'), 'utf8')).actions, act);
  // vùng phụ đề (10–90% ngang, 80–90% dọc) bị tô đen; vùng logo còn nguyên như khung gốc
  const f = path.join(out, '00012.jpg'), g = path.join(FR, '00012.jpg');
  assert.ok(luma(f, 64, 150, 190, 12) < 30, 'vùng phụ đề đã xoá');
  assert.ok(Math.abs(luma(f, 230, 12, 60, 8) - luma(g, 230, 12, 60, 8)) < 12, 'vùng Giữ không đổi');
  const sz = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f], { encoding: 'utf8' }).trim();
  assert.equal(sz, '322,182', 'đúng cỡ khung gốc');
  // route thấy kết quả: trả ready, không xếp thêm việc
  assert.deepEqual(Object.keys((await call('/api/wipe/full', { spec, actions: act })).j.ready || {}).sort(), ['ms', 'n', 'p540', 'seq']);

  // thử 3 giây trên khung 7–18: dò lại đoạn ngắn, ghép theo vùng
  const tr = { seq: RANGE.seq, fps: 12, n0: 7, n1: 18 };
  r = job(['--mode', 'trial', '--spec', JSON.stringify(tr), '--from', d, '--actions', JSON.stringify(act)]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const t = result(r.stdout);
  assert.equal(t.matched, 1); assert.equal(t.n0, 7); assert.equal(t.n1, 18);
  assert.equal(fs.readdirSync(path.join(DIR, '.studio', 'bake', t.hash)).filter(x => /\.jpg$/.test(x)).length, 12);

  // videowipe lỗi giữa chừng: không để lại thư mục tạm / kết quả dở, không có chuỗi nướng mới
  const act2 = { 'sub-1': 'remove', 'logo-1': 'remove' }, vw2 = { d, a: B.vwKey(act2) };
  const sp2 = B.spec({ src: { seq: RANGE.seq, fps: 12, count: 24 }, in: 0, out: 23 / 12, bake: { wipe: { mode: 'delogo', boxes: [], vw: vw2 } } }, 12);
  r = job(['--mode', 'full', '--spec', JSON.stringify({ ...sp2, ops: sp2.ops }), '--actions', JSON.stringify(act2)], { FAKE_VW_FAIL: '1' });
  assert.notEqual(r.status, 0); assert.match(r.stdout, /LỖI: videowipe lỗi: videowipe: CUDA out of memory/);
  assert.deepEqual(tmps(), []); assert.ok(!fs.existsSync(path.join(W, `full-${vw2.a}`))); assert.ok(!fs.existsSync(path.join(DIR, '.studio', 'bake', sp2.hash)));

  // plan định dạng lạ: báo chưa hỗ trợ, không ghi kết quả dò
  const R2 = { ...RANGE, n1: 20 };
  r = job(['--mode', 'detect', '--spec', JSON.stringify(R2)], { FAKE_VW_PLAN: JSON.stringify({ kind: 'wipe_plan', schema_version: 9, tracks: [] }) });
  assert.notEqual(r.status, 0); assert.match(r.stdout, /chưa được hỗ trợ \(schema_version 9\)/);
  assert.ok(!fs.existsSync(path.join(DIR, '.studio', 'wipe', B.vwRange(R2)))); assert.deepEqual(tmps(), []);

  // chưa cài: báo rõ, không tự cài
  setConf({});
  r = job(['--mode', 'detect', '--spec', JSON.stringify(R2)], { PATH: path.dirname(process.execPath) });
  assert.match(r.stdout, /videowipe chưa được cài/);
  setConf({ wipe: { cmd: FAKE } });
});

test('huỷ giữa lúc videowipe chạy: killTree giết cả cây, lần chạy sau dọn thư mục tạm', { skip: !HAS_FF && 'máy không có ffmpeg' }, async () => {
  const { killTree } = await import('../platform.mjs');
  setConf({ wipe: { cmd: FAKE } });
  const R3 = { ...RANGE, n1: 16 }, log = path.join(HOME, 'cancel.log');
  const p = spawn(process.execPath, [path.join(SKILL, 'scripts', 'wipe_job.mjs'), DIR, '--mode', 'detect', '--spec', JSON.stringify(R3)],
    { detached: process.platform !== 'win32', env: { ...process.env, FAKE_VW_SLEEP: '30000', FAKE_VW_LOG: log } });
  for (let i = 0; i < 100 && !fs.existsSync(log); i++) await new Promise(ok => setTimeout(ok, 100));
  assert.ok(fs.existsSync(log), 'videowipe giả đã chạy');
  const t0 = Date.now();
  await killTree(p, { group: true });
  await new Promise(ok => (p.exitCode != null || p.signalCode != null ? ok() : p.on('close', ok)));
  assert.ok(Date.now() - t0 < 10000, 'không chờ hết 30 giây của videowipe giả');
  assert.ok(!fs.existsSync(path.join(DIR, '.studio', 'wipe', B.vwRange(R3), '.ok')));
  const r = job(['--mode', 'detect', '--spec', JSON.stringify(R3)]);
  assert.equal(r.status, 0, r.stdout);
  assert.deepEqual(tmps(), []);
});

test('Studio: feature 94_wipe chèn vào mục Xoá chữ / logo, không nút tự cài, ghi rõ GPL-3.0, không chữ watermark', () => {
  const rd = f => readSrc(f);
  const f = rd('studio/features/94_wipe.js'), w = rd('studio/features/86_wipe.js');
  assert.match(w, /S\.wipeAuto \? S\.wipeAuto\(c\) : ''/); assert.match(f, /S\.wipeAuto = c =>/);
  assert.match(f, /GPL-3\.0/); assert.match(f, /Tự tìm chữ/);
  assert.match(f, /\/api\/wipe\/config/); assert.doesNotMatch(f, /pip install(?![^<]*<\/pre>)/, 'lệnh cài chỉ là chữ hướng dẫn');
  assert.doesNotMatch(f, /data-vwact="install"|Tự cài/);
  for (const s of [f, rd('studio/routes/94_wipe.mjs')]) { assert.doesNotMatch(s, /watermark/i); }
  assert.doesNotMatch(f, /style="/);
  assert.doesNotMatch(rd('studio/routes/94_wipe.mjs'), /shell:\s*true|exec\(/);
  const job = rd('scripts/wipe_job.mjs');
  assert.match(job, /^import \{ execFile, execFileSync \} from 'node:child_process';$/m, 'chỉ execFile, không exec / spawn qua shell');
  assert.doesNotMatch(job, /shell:\s*true/);
});

test('lệnh giả .mjs chỉ chạy khi AVS_WIPE_FAKE=1 và nằm trong scripts/tests/fixtures', async () => {
  const { fakeOk, findCmd } = await import('../wipe_job.mjs');
  const other = path.join(HOME, 'evil.mjs'); fs.writeFileSync(other, '');
  assert.equal(fakeOk(FAKE), true); assert.equal(fakeOk(other), false, 'ngoài fixtures');
  assert.equal(fakeOk(path.join(HERE, 'fixtures', '..', 's42_wipe_route.test.mjs')), false, 'thoát khỏi fixtures bằng ..');
  process.env.AVS_WIPE_FAKE = '';
  try {
    assert.equal(fakeOk(FAKE), false);
    setConf({ wipe: { cmd: FAKE } });
    assert.equal(findCmd().cmd, '', 'mã thật không coi .mjs là lệnh chạy được');
    const { j } = await call('/api/wipe/status'); assert.equal(j.ok, false);
  } finally { process.env.AVS_WIPE_FAKE = '1'; setConf({ wipe: { cmd: FAKE } }); }
});

test('config: ghi nguyên tử qua file tạm rồi rename, giữ khoá khác, không để lại .tmp', async () => {
  setConf({ llm: { provider: 'claude' }, wipe: { other: 2 } });
  const r = await call('/api/wipe/config', { cmd: '' });
  assert.equal(r.j.ok, true, JSON.stringify(r.j));
  assert.deepEqual(JSON.parse(fs.readFileSync(CONF, 'utf8')), { llm: { provider: 'claude' }, wipe: { other: 2 } });
  assert.deepEqual(fs.readdirSync(HOME).filter(f => f.endsWith('.tmp')), []);
  assert.match(readSrc('studio/routes/94_wipe.mjs'), /renameSync\(t, f\)/);
  assert.match(readSrc('studio/routes/94_wipe.mjs'), /withFileLock\(f \+ '\.lock'/);
  assert.match(readSrc('studio/features/94_wipe.js'), /data-vwstale/, 'cắt lại sau khi Áp: Studio báo kết quả cũ bị bỏ');
  setConf({ wipe: { cmd: FAKE } });
});
