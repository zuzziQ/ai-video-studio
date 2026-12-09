// S47 M367: Kênh tự động xoá vùng của mẫu bằng videowipe (engine ngoài, người dùng tự cài) khi xử lý hàng loạt.
// Lệnh giả scripts/tests/fixtures/fake_videowipe.mjs (`clean <video> -m <mask.png> -o <dir>`), AVS_HOME / dự án tạm.
// Phần chạy ffmpeg thật trên 2 giây khung xám 321x181; máy không có ffmpeg thì bỏ qua phần đó.
// Chạy: node --test scripts/tests/s47_autochan_videowipe.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-acvw-'));
Object.assign(process.env, { AVS_HOME: HOME, AVS_NO_NOTIFY: '1', AVS_NO_PORT_LOOKUP: '1', AVS_WIPE_FAKE: '1' });
const FAKE = path.join(HERE, 'fixtures', 'fake_videowipe.mjs'), LOG = path.join(HOME, 'vw.log');
const setConf = c => fs.writeFileSync(path.join(HOME, 'config.json'), JSON.stringify(c));
const HAS_FF = spawnSync('ffmpeg', ['-version']).status === 0 && spawnSync('ffprobe', ['-version']).status === 0;
const A = await import('../autochan.mjs');
const J = await import('../autochan_job.mjs');
const WJ = await import('../wipe_job.mjs');
const BJ = await import('../bake_job.mjs');
const { killTree } = await import('../platform.mjs');
const B = createRequire(import.meta.url)('../../engine/bake.js');
after(() => fs.rmSync(HOME, { recursive: true, force: true }));

const FPS = 12, N = 24, BOX = { x: 10, y: 80, w: 80, h: 10 }, HEAD = { x: 5, y: 5, w: 30, h: 8, t0: 0, t1: 1 };
function project(name) { // 24 khung 321x181 (cỡ lẻ: videowipe nhận MP4 độn lên cỡ chẵn), đánh số từ 1 như work/frames
  const dir = path.join(HOME, name), fr = path.join(dir, 'work', 'frames');
  fs.mkdirSync(fr, { recursive: true });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=0x909090:size=320x180:rate=${FPS}`, '-frames:v', String(N), '-vf', 'scale=321:181,format=yuvj444p', '-q:v', '3', '-start_number', '1', path.join(fr, '%05d.jpg')]);
  fs.writeFileSync(path.join(dir, 'work/captions.json'), '[]');
  fs.writeFileSync(path.join(dir, 'timeline.json'), JSON.stringify({ width: 321, height: 181, fps: FPS, aroll: { frames: 'work/frames/%05d.jpg' }, captions: 'work/captions.json', scenes: [], audio: { voice: 'work/aroll.mp4', music: [] } }));
  return dir;
}
const RANGE = { seq: 'work/frames/%05d.jpg', fps: FPS, n0: 1, n1: N };
const logLines = () => (fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : []);
const luma = (f, x, y) => +execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-vf', `crop=4:4:${x}:${y},format=gray,scale=1:1`, '-f', 'rawvideo', '-'], { encoding: 'buffer' })[0];

test('mẫu: engine mặc định ffmpeg, nhận videowipe, giá trị lạ về ffmpeg; splitWipe tách vùng cả video / vùng theo giây', () => {
  assert.equal(A.cleanTemplate({ wipe: { boxes: [BOX] } }).wipe.engine, 'ffmpeg');
  assert.equal(A.cleanTemplate({ wipe: { engine: 'videowipe', boxes: [BOX] } }).wipe.engine, 'videowipe');
  assert.equal(A.cleanTemplate({ wipe: { engine: 'rm -rf', boxes: [] } }).wipe.engine, 'ffmpeg');
  const t = A.cleanTemplate({ wipe: { engine: 'videowipe', boxes: [BOX, HEAD] } });
  assert.deepEqual(A.splitWipe(t.wipe.boxes), { mask: [BOX], timed: [HEAD] });
  // applyTemplate không đổi theo engine: clip vẫn có mọi vùng (runVideo thay khi chạy videowipe)
  const { tl } = A.applyTemplate({ fps: 30, aroll: { frames: 'work/frames/%05d.jpg' }, scenes: [] }, [], t, { count: 30 });
  assert.deepEqual(tl.clips[0].bake.wipe, { mode: 'soft', boxes: [BOX, HEAD] });
});

test('maskRect phủ trọn vùng (làm tròn ra ngoài), kẹp trong khung; maskKey ổn định, khác vwKey', () => {
  assert.deepEqual(WJ.maskRect({ x: 10, y: 80, w: 80, h: 10 }, 321, 181), { X: 32, Y: 144, w: 257, h: 19 });
  assert.deepEqual(WJ.maskRect({ x: 90, y: 95, w: 20, h: 20 }, 100, 100), { X: 90, Y: 95, w: 10, h: 5 });
  assert.match(WJ.maskKey([BOX]), /^[0-9a-f]{16}$/);
  assert.equal(WJ.maskKey([BOX]), WJ.maskKey([{ ...BOX }]));
  assert.notEqual(WJ.maskKey([BOX]), WJ.maskKey([HEAD]));
  assert.notEqual(WJ.maskKey([BOX]), B.vwKey({ [JSON.stringify(BOX)]: 'remove' }));
});

test('maskClean: mặt nạ đúng cỡ MP4 đã độn, `clean -m`, đủ số khung, dùng lại lần sau; nướng ra đúng số khung gốc và vùng đã xoá', { skip: !HAS_FF && 'không có ffmpeg' }, async () => {
  setConf({ wipe: { cmd: FAKE } });
  process.env.FAKE_VW_LOG = LOG;
  const dir = project('p-mask'), r = { ...RANGE, d: WJ.rangeKey(RANGE) };
  const res = await WJ.maskClean(dir, r, [BOX], WJ.findCmd().cmd);
  assert.equal(res.d, r.d); assert.equal(res.a, WJ.maskKey([BOX])); assert.equal(res.cpu, false); assert.equal(res.reused, false);
  const call = logLines().find(a => a.includes('-m'));
  assert.ok(call, 'gọi clean -m'); assert.ok(!call.includes('--preview') && !call.includes('--plan'), 'không tự dò');
  // thư mục dự án thường có dấu tiếng Việt, OpenCV của videowipe không đọc được: chỉ truyền đường dẫn tương đối
  assert.deepEqual(['src.mp4', 'mask.png', 'out'].filter(x => !call.includes(x)), [], 'đường dẫn tương đối');
  assert.ok(fs.existsSync(res.mp4));
  assert.equal(+execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', res.mp4], { encoding: 'utf8' }).trim(), N);
  const W = WJ.wipeDir(dir, r.d);
  assert.deepEqual(fs.readdirSync(W).filter(f => /tmp/.test(f)), [], 'không còn thư mục tạm');
  assert.ok(!fs.existsSync(path.join(W, `full-${res.a}`, 'src.mp4')) && !fs.existsSync(path.join(W, `full-${res.a}`, 'mask.png')), 'chỉ giữ clean.mp4 + .ok');
  const n0 = logLines().length;
  assert.equal((await WJ.maskClean(dir, r, [BOX], WJ.findCmd().cmd)).reused, true);
  assert.equal(logLines().length, n0, 'lần sau không gọi lại videowipe');
  // job bake với ops.wipe.vw + vùng theo giây (ffmpeg): đúng số khung gốc, đúng cỡ gốc
  const sp = BJ.checkSpec(dir, { ...RANGE, ops: { wipe: { mode: 'soft', boxes: [HEAD], vw: { d: res.d, a: res.a } } } });
  const out = await BJ.bake(dir, sp);
  assert.equal(out.n, N);
  const fr = path.join(dir, path.dirname(out.seq));
  assert.equal(fs.readdirSync(fr).filter(f => /^\d{5}\.jpg$/.test(f)).length, N);
  const f1 = path.join(fr, '00001.jpg');
  // cùng cỡ với bản nướng không qua videowipe (MP4 độn lên cỡ chẵn được cắt lại; JPEG 4:2:0 lẻ cỡ thì ffmpeg tự làm chẵn như trước)
  const size = f => execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', f], { encoding: 'utf8' }).trim();
  const plain = await BJ.bake(dir, BJ.checkSpec(dir, { ...RANGE, ops: { wipe: { mode: 'soft', boxes: [HEAD] } } }));
  assert.equal(size(f1), size(path.join(dir, path.dirname(plain.seq), '00001.jpg')));
  assert.ok(luma(f1, 160, 155) < 30, 'vùng mặt nạ đã tô (lệnh giả tô đen)');
  assert.ok(luma(path.join(dir, 'work/frames/00001.jpg'), 160, 155) > 30, 'khung gốc vùng đó không đen');
});

test('maskClean: videowipe lỗi giữa chừng → ném lỗi nêu lý do, dọn tạm, không có kết quả', { skip: !HAS_FF && 'không có ffmpeg' }, async () => {
  setConf({ wipe: { cmd: FAKE } });
  const dir = project('p-fail'), r = { ...RANGE, d: WJ.rangeKey(RANGE) };
  process.env.FAKE_VW_FAIL = '1';
  try { await assert.rejects(WJ.maskClean(dir, r, [BOX], WJ.findCmd().cmd), /videowipe lỗi: .*CUDA out of memory/); }
  finally { delete process.env.FAKE_VW_FAIL; }
  const W = WJ.wipeDir(dir, r.d);
  assert.deepEqual(fs.readdirSync(W).filter(f => /tmp|full-/.test(f)), []);
});

test('khoá GPU: videowipe chờ lượt khác xong mới chạy (một lượt một lúc)', { skip: !HAS_FF && 'không có ffmpeg' }, async () => {
  setConf({ wipe: { cmd: FAKE } });
  const dir = project('p-lock'), r = { ...RANGE, d: WJ.rangeKey(RANGE) };
  let release, ran = false;
  const held = BJ.withLockFile(WJ.GPU_LOCK(), () => new Promise(ok => { release = ok; }));
  await new Promise(ok => setTimeout(ok, 50));
  const p = WJ.maskClean(dir, r, [BOX], WJ.findCmd().cmd).then(x => { ran = true; return x; });
  await new Promise(ok => setTimeout(ok, 2500));
  assert.equal(ran, false, 'chưa chạy khi lượt khác giữ khoá');
  release(); await held;
  assert.equal((await p).reused, false);
  assert.ok(!fs.existsSync(WJ.GPU_LOCK()), 'nhả khoá');
});

test('huỷ: giết cả cây (videowipe chết theo), tạm của tiến trình đã chết được dọn ở lần sau', { skip: !HAS_FF && 'không có ffmpeg' }, async () => {
  setConf({ wipe: { cmd: FAKE } });
  const dir = project('p-cancel'), W = WJ.wipeDir(dir, WJ.rangeKey(RANGE));
  const marker = path.join(HOME, 'cancel.log');
  const code = `const W=await import(${JSON.stringify(pathToFileURL(path.join(HERE, '..', 'wipe_job.mjs')).href)});await W.maskClean(${JSON.stringify(dir)},${JSON.stringify({ ...RANGE, d: WJ.rangeKey(RANGE) })},[${JSON.stringify(BOX)}],W.findCmd().cmd);`;
  const ch = spawn(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, FAKE_VW_SLEEP: '20000', FAKE_VW_LOG: marker }, stdio: 'ignore', detached: process.platform !== 'win32' });
  const t0 = Date.now();
  while (!fs.existsSync(marker) && Date.now() - t0 < 30000) await new Promise(ok => setTimeout(ok, 200));
  assert.ok(fs.existsSync(marker), 'videowipe giả đã chạy');
  const tmps = () => (fs.existsSync(W) ? fs.readdirSync(W).filter(f => /\.tmp-\d+$/.test(f)) : []);
  assert.equal(tmps().length, 1);
  await killTree(ch, { group: true });
  await new Promise(ok => (ch.exitCode != null || ch.signalCode != null ? ok() : ch.on('exit', ok)));
  await new Promise(ok => setTimeout(ok, 500));
  WJ.sweepDead(dir);
  assert.deepEqual(tmps(), [], 'dọn tạm của tiến trình đã chết');
  assert.ok(!fs.existsSync(path.join(W, `full-${WJ.maskKey([BOX])}`)), 'không có kết quả dở');
});

// ---------- runVideo ----------
function profileWith(engine, boxes, vid) {
  const ch = A.addProfile(`https://www.youtube.com/@vw${vid}`, { rights: true }).channel;
  const file = path.join(HOME, `${vid}.mp4`); fs.writeFileSync(file, 'x');
  A.mutateAuto(s => { const c = A.findProfile(s, ch.id); c.template = A.cleanTemplate({ wipe: { mode: 'soft', engine, boxes }, sub: {} }); c.videos = [{ id: vid, title: vid, url: 'https://x/' + vid, state: 'queued', file }]; });
  return ch.id;
}
const exportFake = async dir => { fs.mkdirSync(path.join(dir, 'out'), { recursive: true }); fs.writeFileSync(path.join(dir, 'out/a.mp4'), 'mp4'); return [{ out: 'out/a.mp4' }]; };
const noDownload = () => { throw new Error('không được tải'); };

test('runVideo engine videowipe chưa cài → video lỗi kèm lý do, không tải / dựng, không đổi sang ffmpeg', async () => {
  setConf({});
  const id = profileWith('videowipe', [BOX], 'nocmd');
  let built = false;
  const deps = { ytdlp: noDownload, newProject: async () => { built = true; throw new Error('không được dựng'); }, bake: async () => { throw new Error('không được nướng'); }, exportProject: exportFake };
  // PATH không có videowipe (máy dev có thể có): chỉ chạy phần này khi `where` / `command -v` không thấy
  if (WJ.findCmd()) return;
  await assert.rejects(J.runVideo(id, 'nocmd', { deps }), /chưa cài videowipe/);
  const v = A.findVideo(A.findProfile(A.loadAuto(), id), 'nocmd');
  assert.equal(v.state, 'error'); assert.match(v.error, /videowipe.*đổi mẫu sang ffmpeg/); assert.equal(built, false);
});

test('runVideo engine videowipe: vùng cả video qua mặt nạ, vùng N giây đầu bằng ffmpeg, đủ khung, rơi về CPU thì ghi chú', { skip: !HAS_FF && 'không có ffmpeg' }, async () => {
  setConf({ wipe: { cmd: FAKE } });
  const id = profileWith('videowipe', [BOX, HEAD], 'ok1');
  let dir = null;
  const deps = { ytdlp: noDownload, newProject: async () => (dir = project('p-run')), bake: (d, tl) => BJ.ensureWiped(d, tl), exportProject: exportFake };
  process.env.FAKE_VW_CPU = '1';
  try { assert.equal(await J.runVideo(id, 'ok1', { deps }), 'review'); } finally { delete process.env.FAKE_VW_CPU; }
  const v = A.findVideo(A.findProfile(A.loadAuto(), id), 'ok1');
  assert.equal(v.check.engine, 'videowipe');
  assert.ok(v.notes.some(n => /CPUExecutionProvider/.test(n)), JSON.stringify(v.notes));
  const tl = JSON.parse(fs.readFileSync(path.join(dir, 'timeline.json'), 'utf8')), w = tl.clips[0].bake.wipe;
  assert.deepEqual(w.boxes, [HEAD], 'chỉ vùng theo giây còn cho ffmpeg');
  assert.deepEqual(w.vw, { d: WJ.rangeKey(RANGE), a: WJ.maskKey([BOX]) });
  assert.ok(B.active(tl.clips[0], FPS), 'clip đã gắn kết quả nướng');
  assert.equal(fs.readdirSync(path.join(dir, path.dirname(tl.clips[0].bake.seq))).filter(f => /^\d{5}\.jpg$/.test(f)).length, N);
});

test('runVideo engine ffmpeg (mặc định): không gọi videowipe', async () => {
  const id = profileWith('ffmpeg', [BOX], 'ff1');
  let wiped = 0;
  const deps = { ytdlp: noDownload, newProject: async () => { const d = path.join(HOME, 'p-ff'); fs.mkdirSync(path.join(d, 'work/frames'), { recursive: true }); for (let i = 1; i <= 5; i++) fs.writeFileSync(path.join(d, 'work/frames', String(i).padStart(5, '0') + '.jpg'), 'x'); fs.writeFileSync(path.join(d, 'timeline.json'), JSON.stringify({ fps: 30, aroll: { frames: 'work/frames/%05d.jpg' }, captions: [], scenes: [] })); return d; },
    videowipe: async () => { wiped++; }, vwCmd: () => { wiped++; }, bake: async (d, tl) => { assert.equal(tl.clips[0].bake.wipe.vw, undefined); }, exportProject: exportFake };
  assert.equal(await J.runVideo(id, 'ff1', { deps }), 'review');
  assert.equal(wiped, 0);
  assert.equal(A.findVideo(A.findProfile(A.loadAuto(), id), 'ff1').check.engine, 'ffmpeg');
});
