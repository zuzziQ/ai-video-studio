// S42 M272 · Job nền `wipe` (scripts/queue.mjs): xoá chữ / logo trên video của chính người dùng bằng videowipe — engine ngoài,
// tuỳ chọn, GPL-3.0, người dùng tự cài vào môi trường Python riêng (C54: không chép mã / model, không có trong trình cài). Studio chỉ
// gọi CLI của nó bằng một tiến trình riêng (execFile, không qua shell) và đọc file nó ghi ra. Lệnh: khoá `wipe.cmd` trong
// ~/.ai-video-studio/config.json, không có thì tìm `videowipe` trong PATH.
//   node scripts/wipe_job.mjs <thư mục dự án> --mode detect --spec '{ seq, fps, n0, n1 }'
//   node scripts/wipe_job.mjs <thư mục dự án> --mode full   --spec '<spec nướng có ops.wipe.vw { d, a }>' --actions '{ id: remove|keep }'
//   node scripts/wipe_job.mjs <thư mục dự án> --mode trial  --spec '{ seq, fps, n0, n1, ops }' --from <d của cả clip> --actions '{…}'
// detect: xuất đoạn in–out ra .studio/wipe/<d>/src.mp4 rồi `videowipe clean src.mp4 --preview -o plan/` (plan + .ok, chưa tô nền).
// full:   ghi plan đã duyệt (chỉ đổi action), `videowipe clean src.mp4 --plan plan/wipe_plan.json -o …` → full-<a>/clean.mp4, rồi
//         job bake (bake_job.mjs) tách khung đúng số khung gốc vào .studio/bake/<hash>/ (+ .ok). Âm thanh không đụng tới.
// trial:  như full trên ~3 s: plan gắn với video nguồn (sha256) nên dò lại đoạn ngắn, ghép track theo vùng với lựa chọn của cả clip.
// Lỗi giữa chừng: xoá thư mục tạm, clip giữ chuỗi gốc. Huỷ: runner của hàng đợi killTree cả cây (videowipe chết theo); job tự
// nghe SIGTERM để giết con và dọn tạm, lần chạy sau dọn nốt *.tmp-* còn sót.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { rmSync } from './fs_rm.mjs';
import { killTree } from './platform.mjs';
import { checkSpec, bake, withLockFile, SEQ, HASH } from './bake_job.mjs';
import { parsePlan, reviewPlan, normActions, mapActions } from './wipe_plan.mjs';

const B = createRequire(import.meta.url)('../engine/bake.js');
const IS_WIN = process.platform === 'win32';
export const MODES = ['detect', 'trial', 'full'];
export const PLAN = 'wipe_plan.json';
const inside = (root, f) => { const r = path.relative(path.resolve(root), path.resolve(f)); return !!r && !r.startsWith('..') && !path.isAbsolute(r); };
const rdJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

// ---------- lệnh videowipe ----------
const HOME = () => process.env.AVS_HOME || path.join(os.homedir(), '.ai-video-studio');
export const CONFIG = () => path.join(HOME(), 'config.json');
// M367: một videowipe một lúc trên cả máy (GPU 12 GB không đủ cho hai lượt): job `wipe` và `autorun` chờ nhau qua file khoá này
export const GPU_LOCK = () => path.join(HOME(), 'videowipe.lock');
export const configCmd = () => { const c = rdJson(CONFIG()); return typeof c?.wipe?.cmd === 'string' ? c.wipe.cmd : ''; };
/** file chạy được: đường dẫn tuyệt đối, là file; Windows chỉ .exe / .com (execFile không chạy .cmd / .bat khi không có shell) */
export function isRunnable(f) {
  if (typeof f !== 'string' || !f || f.length > 1024 || /[\0\r\n]/.test(f) || !path.isAbsolute(f)) return false;
  try {
    if (!fs.statSync(f).isFile()) return false;
    if (IS_WIN) return /\.(exe|com)$/i.test(f);
    fs.accessSync(f, fs.constants.X_OK); return true;
  } catch { return false; }
}
// lệnh giả của test chạy bằng node: chỉ khi AVS_WIPE_FAKE=1 và file nằm trong scripts/tests/fixtures (mã thật không chạy .js / .mjs)
const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'tests', 'fixtures');
const inFixtures = f => { const r = path.relative(FIXTURES, path.resolve(f)); return !!r && !r.startsWith('..') && !path.isAbsolute(r); };
export const fakeOk = f => process.env.AVS_WIPE_FAKE === '1' && typeof f === 'string' && /\.m?js$/i.test(f) && path.isAbsolute(f) && inFixtures(f) && fs.existsSync(f);
const argvOf = cmd => (fakeOk(cmd) ? [process.execPath, [cmd]] : [cmd, []]);
function onPath() {
  try {
    const out = IS_WIN ? execFileSync('where', ['videowipe'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true, timeout: 5000 })
      : execFileSync('/bin/sh', ['-c', 'command -v videowipe'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 });
    return out.split(/\r?\n/).map(s => s.trim()).find(isRunnable) || '';
  } catch { return ''; }
}
/** { cmd, from: 'config' | 'path' } hoặc null. config.wipe.cmd có nhưng hỏng → { cmd: '', from: 'config', bad } */
export function findCmd() {
  const c = configCmd();
  if (c) return isRunnable(c) || fakeOk(c) ? { cmd: c, from: 'config' } : { cmd: '', from: 'config', bad: c };
  const p = onPath();
  return p ? { cmd: p, from: 'path' } : null;
}
const cleanErr = s => String(s || '').split(/[\r\n]+/).map(l => l.trim()).filter(l => l && !/^\s*\d+%\|/.test(l)).pop()?.slice(0, 240) || '';
/** chạy `<cmd> --version` (videowipe 0.11.1 không có cờ này: rơi về `--help`) → { ok, version, error } */
export function probe(cmd, timeout = 30000) {
  const [exe, pre] = argvOf(cmd);
  const run = args => new Promise(ok => execFile(exe, [...pre, ...args], { timeout, windowsHide: true, maxBuffer: 1 << 20 }, (e, so, se) => ok({ code: e ? (e.code ?? 1) : 0, out: `${so}\n${se}`, killed: !!e?.killed })));
  return (async () => {
    const v = await run(['--version']);
    if (v.killed) return { ok: false, error: 'videowipe không trả lời trong 30 giây' };
    const m = /videowipe[^\d\n]{0,20}(\d+\.\d+(?:\.\d+)?)/i.exec(v.out); // phải có chữ videowipe: số bản trơn (vd. node --version) không tính
    if (v.code === 0 && m) return { ok: true, version: m[1] };
    const h = await run(['--help']);
    if (h.code === 0 && /videowipe/i.test(h.out) && /\bclean\b/.test(h.out)) return { ok: true, version: m ? m[1] : null };
    return { ok: false, error: `Lệnh không phải videowipe hoặc chạy lỗi: ${cleanErr(h.out || v.out) || 'mã thoát ' + h.code}` };
  })();
}

// ---------- đoạn clip ----------
export const rangeKey = r => B.vwRange(r);
export const wipeDir = (dir, d) => path.join(dir, ...B.VW_DIR.split('/'), d);
/** { seq, fps, n0, n1 } của route / dòng lệnh → đã kiểm (chuỗi khung nằm trong dự án) + d; sai thì ném lỗi */
export function checkRange(dir, raw) {
  const s = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!s || typeof s.seq !== 'string' || !SEQ.test(s.seq) || s.seq.includes('..')) throw new Error('Khung hình của clip không nằm đúng chỗ trong dự án');
  const fps = +s.fps, n0 = Math.floor(+s.n0), n1 = Math.floor(+s.n1);
  if (!(fps > 0 && fps <= 240) || !(n0 >= 1) || !(n1 > n0) || n1 - n0 > 30 * 60 * 120) throw new Error('Đoạn khung hình của clip không hợp lệ');
  const frames = path.resolve(dir, path.dirname(s.seq));
  if (!inside(dir, frames) || !fs.existsSync(frames)) throw new Error('Không thấy thư mục khung của clip trong dự án');
  const r = { seq: s.seq, fps, n0, n1 };
  return { ...r, d: rangeKey(r) };
}
/** kết quả dò của đoạn d: { ok (nội dung .ok), plan (parsePlan), raw } hoặc null */
export function readDetect(dir, d) {
  if (!HASH.test(d || '')) return null;
  const W = wipeDir(dir, d), ok = rdJson(path.join(W, B.OK)); if (!ok) return null;
  const f = fs.existsSync(path.join(W, 'plan', 'wipe_plan.orig.json')) ? 'wipe_plan.orig.json' : PLAN;
  let raw; try { raw = fs.readFileSync(path.join(W, 'plan', f), 'utf8'); } catch { return null; }
  return { ok, raw, plan: parsePlan(raw, { fps: ok.fps, t0: (ok.n0 - 1) / ok.fps }) };
}
export const readReviewed = (dir, d) => (HASH.test(d || '') ? rdJson(path.join(wipeDir(dir, d), 'reviewed.json')) : null);

// ---------- tiến trình con ----------
let CHILD = null; const TMPS = new Set();
const say = (p, m) => console.log(`@@ ${Math.max(0, Math.min(0.999, p)).toFixed(3)} ${m}`);
// onnxruntime thiếu DLL CUDA / cuDNN thì âm thầm chạy CPU (chậm hàng chục lần): bắt dòng này để báo người dùng
export const CPU_FALLBACK = /Falling back to \[?'CPUExecutionProvider'/;
/** chạy tiến trình con (execFile, không shell) → { cpu: có dòng rơi về CPU trong log } */
function proc(exe, args, { cwd, p0 = 0, p1 = 0, msg = '', label = exe } = {}) {
  return new Promise((ok, bad) => {
    let tail = '', last = 0, cpu = false;
    const ch = execFile(exe, args, { cwd, windowsHide: true, maxBuffer: 256 << 20, env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' } }, (e) => {
      CHILD = null;
      if (!e) return ok({ cpu });
      bad(new Error(`${label} lỗi: ${cleanErr(tail) || (e.signal ? 'bị dừng' : 'mã thoát ' + e.code)}`.slice(0, 300)));
    });
    CHILD = ch;
    const feed = d => {
      if (!cpu && CPU_FALLBACK.test(tail.slice(-200) + d)) cpu = true; // nối đuôi cũ: dòng có thể bị cắt giữa hai lần đọc
      tail = (tail + d).slice(-4000);
      if (!msg || Date.now() - last < 1000) return;
      // thanh tqdm "42%|████", hoặc "Processing frames 26-50/750" (clean -m, videowipe 0.11)
      const f = [...String(d).matchAll(/frames \d+-(\d+)\/(\d+)/g)].pop(), m = f ? [0, Math.round(+f[1] / +f[2] * 100)] : [...String(d).matchAll(/(\d{1,3})%\|/g)].pop();
      if (m) { last = Date.now(); say(p0 + (p1 - p0) * Math.min(1, +m[1] / 100), `${msg} ${m[1]}%`); }
    };
    ch.stdout?.on('data', feed); ch.stderr?.on('data', feed);
  });
}
const vw = (cmd, args, o) => {
  const [exe, pre] = argvOf(cmd);
  fs.mkdirSync(path.dirname(GPU_LOCK()), { recursive: true });
  return withLockFile(GPU_LOCK(), () => proc(exe, [...pre, ...args], { ...o, label: 'videowipe' }),
    { poll: 1000, onWait: () => say(o?.p0 || 0, 'Chờ lượt videowipe khác chạy xong (một lượt một lúc)') });
};
const ff = (args, cwd) => proc('ffmpeg', ['-v', 'error', '-y', ...args], { cwd, label: 'ffmpeg' });
function packets(f) {
  try { return +execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', f], { encoding: 'utf8', windowsHide: true, timeout: 120000 }).trim() || 0; } catch { return 0; }
}
const tmpOf = f => { const t = `${f}.tmp-${process.pid}`; rmSync(t, { recursive: true, force: true }); fs.mkdirSync(t, { recursive: true }); TMPS.add(t); return t; };
const dropTmp = t => { rmSync(t, { recursive: true, force: true }); TMPS.delete(t); };
function sweep(dir) { // việc huỷ / hỏng trước để lại thư mục tạm (hàng đợi chạy lần lượt: không có job wipe nào khác đang chạy)
  const root = path.join(dir, ...B.VW_DIR.split('/'));
  try {
    for (const f of fs.readdirSync(root)) {
      if (/\.tmp-\d+$/.test(f)) rmSync(path.join(root, f), { recursive: true, force: true });
      else if (HASH.test(f)) for (const g of fs.readdirSync(path.join(root, f))) if (/\.tmp-\d+$/.test(g)) rmSync(path.join(root, f, g), { recursive: true, force: true });
    }
  } catch {}
}
const want = r => r.n1 - r.n0 + 1;
/** MP4 kết quả trong thư mục -o: benchmark.json.output_path (nằm trong thư mục), không có thì MP4 mới nhất */
function outMp4(o) {
  const bm = rdJson(path.join(o, 'benchmark.json')), f = bm?.output_path ? path.resolve(o, String(bm.output_path)) : '';
  const got = f && inside(o, f) && fs.existsSync(f) ? f
    : fs.readdirSync(o).filter(x => /\.mp4$/i.test(x)).map(x => path.join(o, x)).sort((x, y) => fs.statSync(y).mtimeMs - fs.statSync(x).mtimeMs)[0];
  if (!got) throw new Error('videowipe chạy xong nhưng không thấy MP4 kết quả');
  return got;
}
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
/** M367: dọn thư mục tạm .tmp-<pid> của tiến trình đã chết trong .studio/wipe/ của một dự án (việc huỷ bằng taskkill /f không kịp dọn) */
export function sweepDead(dir) {
  const root = path.join(dir, ...B.VW_DIR.split('/')), dead = f => { const m = /\.tmp-(\d+)$/.exec(f); return m && +m[1] !== process.pid && !alive(+m[1]); };
  try {
    for (const f of fs.readdirSync(root)) {
      if (dead(f)) rmSync(path.join(root, f), { recursive: true, force: true });
      else if (HASH.test(f)) for (const g of fs.readdirSync(path.join(root, f))) if (dead(g)) rmSync(path.join(root, f, g), { recursive: true, force: true });
    }
  } catch {}
}
/** huỷ việc (SIGTERM của job gọi wipe_job như thư viện): giết videowipe / ffmpeg đang chạy, xoá thư mục tạm */
export async function abort() { if (CHILD) await killTree(CHILD); for (const t of TMPS) rmSync(t, { recursive: true, force: true }); TMPS.clear(); }

// ---------- các bước ----------
/** dò chữ trên đoạn r (đã có thì dùng lại) → readDetect */
export async function detect(dir, r, cmd, [p0, p1] = [0.02, 0.95]) {
  const d = r.d || rangeKey(r), W = wipeDir(dir, d), have = readDetect(dir, d);
  if (have?.plan?.ok) { say(p1, 'Đã tìm chữ đoạn này trước đó, dùng lại'); return have; }
  const t0 = Date.now(), tmp = tmpOf(W), N = want(r);
  try {
    say(p0, `Xuất đoạn clip (${N} khung)`);
    // khung gốc → MP4 tạm; độn lên cỡ chẵn cho libx264 (job bake cắt lại đúng cỡ khi tách khung)
    await ff(['-framerate', String(r.fps), '-start_number', String(r.n0), '-i', r.seq, '-frames:v', String(N), '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', '-pix_fmt', 'yuv420p', '-an', path.join(tmp, 'src.mp4')], dir);
    say(p0 + (p1 - p0) * 0.15, 'videowipe đang tìm chữ');
    await vw(cmd, ['clean', path.join(tmp, 'src.mp4'), '--preview', '-o', path.join(tmp, 'plan')], { cwd: tmp, p0: p0 + (p1 - p0) * 0.15, p1, msg: 'videowipe đang tìm chữ' });
    let raw; try { raw = fs.readFileSync(path.join(tmp, 'plan', PLAN), 'utf8'); } catch { throw new Error('videowipe chạy xong nhưng không ghi wipe_plan.json'); }
    const plan = parsePlan(raw, { fps: r.fps, t0: (r.n0 - 1) / r.fps });
    if (!plan.ok) throw new Error(plan.error);
    fs.copyFileSync(path.join(tmp, 'plan', PLAN), path.join(tmp, 'plan', 'wipe_plan.orig.json'));
    // kết quả theo mặt nạ của Kênh tự động (M367) không phụ thuộc plan: giữ lại; kết quả theo plan cũ thì bỏ (mã track có thể trùng tên)
    try { for (const g of fs.readdirSync(W)) if (/^full-[0-9a-f]{16}$/.test(g) && rdJson(path.join(W, g, B.OK))?.mask) fs.renameSync(path.join(W, g), path.join(tmp, g)); } catch {}
    rmSync(W, { recursive: true, force: true }); fs.renameSync(tmp, W); TMPS.delete(tmp);
    fs.writeFileSync(path.join(W, B.OK), JSON.stringify({ seq: r.seq, fps: r.fps, n0: r.n0, n1: r.n1, n: N, tracks: plan.tracks.length, schema: plan.schema, ms: Date.now() - t0, at: new Date().toISOString() }));
    return readDetect(dir, d);
  } catch (e) { dropTmp(tmp); throw e; }
}
/** chạy `--plan` với lựa chọn đã duyệt (đã có thì dùng lại) → đường dẫn clean.mp4 */
export async function cleanVideo(dir, d, actions, cmd, [p0, p1] = [0.05, 0.85]) {
  const det = readDetect(dir, d); if (!det?.plan?.ok) throw new Error(det?.plan?.error || 'Chưa tìm chữ cho đoạn clip này');
  const a = B.vwKey(actions), W = wipeDir(dir, d), out = path.join(W, `full-${a}`), mp4 = path.join(out, 'clean.mp4');
  if (fs.existsSync(path.join(out, B.OK)) && fs.existsSync(mp4)) { say(p1, 'Đã xoá bằng videowipe trước đó, dùng lại'); return mp4; }
  const { plan, removed } = reviewPlan(det.raw, actions);
  if (!removed) throw new Error('Chưa chọn Xoá track nào');
  // Studio ghi lại plan đã duyệt: videowipe đọc plan/wipe_plan.json (cạnh file mặt nạ .npz, không đụng tới), reviewed.json để mở lại
  fs.writeFileSync(path.join(W, 'plan', PLAN), JSON.stringify(plan, null, 2));
  fs.writeFileSync(path.join(W, 'reviewed.json'), JSON.stringify({ actions, a, removed, at: new Date().toISOString() }));
  const tmp = tmpOf(out), t0 = Date.now();
  try {
    say(p0, `videowipe đang xoá ${removed} track`);
    await vw(cmd, ['clean', path.join(W, 'src.mp4'), '--plan', path.join(W, 'plan', PLAN), '-o', tmp], { cwd: tmp, p0, p1, msg: 'videowipe đang xoá' });
    const got = outMp4(tmp);
    const N = det.ok.n, n = packets(got);
    if (n && n < N - Math.max(2, Math.ceil(N * 0.01))) throw new Error(`videowipe trả về ${n}/${N} khung`);
    fs.renameSync(got, path.join(tmp, 'clean.mp4'));
    fs.writeFileSync(path.join(tmp, B.OK), JSON.stringify({ a, removed, n, ms: Date.now() - t0, at: new Date().toISOString() }));
    rmSync(out, { recursive: true, force: true }); fs.renameSync(tmp, out); TMPS.delete(tmp);
    return mp4;
  } catch (e) { dropTmp(tmp); throw e; }
}

/** mã bộ vùng của mặt nạ (M367): 16 hex như vwKey, khác không gian với mã lựa chọn track nên không đè kết quả của `--plan` */
export const maskKey = boxes => B.hashOf(JSON.stringify({ mask: 1, boxes: boxes.map(b => [b.x, b.y, b.w, b.h]) }));
/** vùng % (x, y, w, h) → hình chữ nhật điểm ảnh phủ trọn vùng (làm tròn ra ngoài), kẹp trong khung W×H */
export function maskRect(b, W, H) {
  const X = Math.max(0, Math.floor(b.x / 100 * W)), Y = Math.max(0, Math.floor(b.y / 100 * H));
  const X1 = Math.min(W, Math.ceil((b.x + b.w) / 100 * W)), Y1 = Math.min(H, Math.ceil((b.y + b.h) / 100 * H));
  return { X, Y, w: Math.max(1, X1 - X), h: Math.max(1, Y1 - Y) };
}
function frameSize(f) {
  const [w, h] = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', f], { encoding: 'utf8', windowsHide: true, timeout: 30000 }).trim().split('x').map(Number);
  if (!(w > 16 && h > 16)) throw new Error('Không đọc được cỡ khung của clip');
  return { w, h };
}
/**
 * M367 · Kênh tự động: xoá các vùng cố định của mẫu bằng videowipe theo mặt nạ, không tự dò (dò tự động cho khung quá sát, bỏ sót chữ).
 * Đoạn r = { seq, fps, n0, n1 } (đã kiểm), boxes = vùng % cả video. Xuất đoạn → src.mp4, vẽ mặt nạ PNG (trắng = xoá) đúng cỡ src.mp4,
 * `videowipe clean src.mp4 -m mask.png -o …` → .studio/wipe/<d>/full-<maskKey>/clean.mp4 (+ .ok), ghi .studio/wipe/<d>/.ok để checkSpec
 * nhận đoạn. Job bake (ops.wipe.vw = { d, a }) tách khung từ MP4 này, đúng số khung gốc; âm thanh không đụng tới.
 * → { d, a, mp4, cpu (onnxruntime rơi về CPU), reused }
 */
export async function maskClean(dir, r, boxes, cmd, [p0, p1] = [0.02, 0.95]) {
  if (!Array.isArray(boxes) || !boxes.length) throw new Error('Không có vùng nào để xoá bằng videowipe');
  const d = rangeKey(r), a = maskKey(boxes), W = wipeDir(dir, d), out = path.join(W, `full-${a}`), mp4 = path.join(out, 'clean.mp4'), N = want(r);
  if (fs.existsSync(path.join(out, B.OK)) && fs.existsSync(mp4) && rdJson(path.join(W, B.OK))) { say(p1, 'Đã xoá bằng videowipe trước đó, dùng lại'); return { d, a, mp4, cpu: false, reused: true }; }
  sweepDead(dir);
  const tmp = tmpOf(out), t0 = Date.now();
  try {
    say(p0, `Xuất đoạn clip cho videowipe (${N} khung)`);
    const src = path.join(tmp, 'src.mp4'), mask = path.join(tmp, 'mask.png'), o = path.join(tmp, 'out');
    await ff(['-framerate', String(r.fps), '-start_number', String(r.n0), '-i', r.seq, '-frames:v', String(N), '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', '-pix_fmt', 'yuv420p', '-an', src], dir);
    // vùng % theo khung gốc; mặt nạ cùng cỡ src.mp4 (đã độn lên cỡ chẵn ở phải / dưới, toạ độ không đổi)
    const f = frameSize(path.join(dir, path.dirname(r.seq), String(r.n0).padStart(5, '0') + '.jpg')), PW = Math.ceil(f.w / 2) * 2, PH = Math.ceil(f.h / 2) * 2;
    const draw = boxes.map(b => { const p = maskRect(b, f.w, f.h); return `drawbox=x=${p.X}:y=${p.Y}:w=${p.w}:h=${p.h}:color=white:t=fill`; }).join(',');
    await ff(['-f', 'lavfi', '-i', `color=c=black:s=${PW}x${PH}`, '-frames:v', '1', '-vf', `${draw},format=gray`, mask], tmp);
    say(p0 + (p1 - p0) * 0.1, 'videowipe đang xoá vùng của mẫu');
    // Đường dẫn tương đối so với cwd: OpenCV của videowipe không đọc được đường dẫn có dấu tiếng Việt trên Windows
    const res = await vw(cmd, ['clean', 'src.mp4', '-m', 'mask.png', '-o', 'out'], { cwd: tmp, p0: p0 + (p1 - p0) * 0.1, p1, msg: 'videowipe đang xoá' });
    const got = outMp4(o), n = packets(got);
    if (n && n < N - Math.max(2, Math.ceil(N * 0.01))) throw new Error(`videowipe trả về ${n}/${N} khung`);
    fs.mkdirSync(path.join(tmp, 'res'));
    fs.renameSync(got, path.join(tmp, 'res', 'clean.mp4'));
    fs.writeFileSync(path.join(tmp, 'res', B.OK), JSON.stringify({ a, mask: boxes, n, cpu: !!res?.cpu, ms: Date.now() - t0, at: new Date().toISOString() }));
    if (!rdJson(path.join(W, B.OK))) fs.writeFileSync(path.join(W, B.OK), JSON.stringify({ seq: r.seq, fps: r.fps, n0: r.n0, n1: r.n1, n: N, mask: true, at: new Date().toISOString() }));
    rmSync(out, { recursive: true, force: true }); fs.renameSync(path.join(tmp, 'res'), out);
    dropTmp(tmp);
    return { d, a, mp4, cpu: !!res?.cpu, reused: false };
  } catch (e) { dropTmp(tmp); throw e; }
}

async function main(args) {
  const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
  const dir = args[0] && !args[0].startsWith('--') ? path.resolve(args[0]) : null;
  if (!dir || !fs.existsSync(path.join(dir, 'timeline.json'))) { console.log('LỖI: Không thấy dự án (thiếu timeline.json)'); process.exit(2); }
  const mode = opt('--mode'); if (!MODES.includes(mode)) throw new Error(`Chế độ lạ: ${mode}`);
  const found = findCmd();
  if (!found?.cmd) throw new Error(found?.bad ? 'Không thấy videowipe ở đường dẫn đã lưu' : 'videowipe chưa được cài (engine ngoài, tự cài)');
  const cmd = found.cmd, actions = opt('--actions') ? JSON.parse(opt('--actions')) : {};
  sweep(dir);
  const t0 = Date.now();
  if (mode === 'detect') {
    const r = checkRange(dir, opt('--spec'));
    const det = await detect(dir, r, cmd);
    console.log(`@@ 0.99 Tìm được ${det.plan.tracks.length} track trong ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    console.log('RESULT ' + JSON.stringify({ mode, d: r.d, tracks: det.plan.tracks.length }));
    return;
  }
  if (mode === 'full') {
    const sp = checkSpec(dir, opt('--spec'), { vwPending: true }), v = sp.ops.wipe?.vw;
    if (!v) throw new Error('Spec không có phần xoá bằng videowipe');
    const det = readDetect(dir, v.d);
    if (!det?.plan?.ok) throw new Error(det?.plan?.error || 'Chưa tìm chữ cho đoạn clip này');
    if (det.ok.seq !== sp.seq || det.ok.n0 !== sp.n0 || det.ok.n1 !== sp.n1) throw new Error('Đoạn clip đã đổi sau khi tìm chữ: bấm Tự tìm chữ lại');
    const act = normActions(actions, det.plan.tracks.map(t => t.id));
    if (B.vwKey(act) !== v.a) throw new Error('Lựa chọn Xoá / Giữ đã đổi trong lúc chờ, bấm Áp lại');
    await cleanVideo(dir, v.d, act, cmd, [0.02, 0.8]);
    const r = await bake(dir, checkSpec(dir, opt('--spec')));
    console.log('RESULT ' + JSON.stringify({ mode, hash: sp.hash, seq: r.seq, p540: r.p540, n: r.n }));
    return;
  }
  // trial: đoạn ~3 s, dò lại (plan gắn với video nguồn), ghép lựa chọn của cả clip theo vùng
  const raw = typeof opt('--spec') === 'string' ? JSON.parse(opt('--spec')) : null, r = checkRange(dir, raw), from = opt('--from');
  const main0 = readDetect(dir, from); if (!main0?.plan?.ok) throw new Error('Chưa tìm chữ cho cả clip');
  const act = normActions(actions, main0.plan.tracks.map(t => t.id));
  const det = await detect(dir, r, cmd, [0.02, 0.4]);
  const mapped = mapActions(main0.plan.tracks, act, det.plan.tracks), removed = Object.values(mapped).filter(x => x === 'remove').length;
  const ops = B.ops(raw.ops) || {}, w = ops.wipe ? { mode: ops.wipe.mode, boxes: ops.wipe.boxes } : { mode: 'delogo', boxes: [] };
  if (removed) w.vw = { d: r.d, a: B.vwKey(mapped) };
  const ops2 = B.ops({ ...ops, wipe: w });
  if (!ops2) throw new Error('Đoạn thử không có chữ nào khớp track đã chọn Xoá: dời playhead tới chỗ có chữ rồi thử lại');
  const sp = checkSpec(dir, { seq: r.seq, fps: r.fps, n0: r.n0, n1: r.n1, ops: ops2 }, { vwPending: true });
  if (removed) await cleanVideo(dir, r.d, mapped, cmd, [0.4, 0.85]);
  const res = await bake(dir, checkSpec(dir, { seq: r.seq, fps: r.fps, n0: r.n0, n1: r.n1, ops: ops2 }));
  console.log('RESULT ' + JSON.stringify({ mode, from, d: r.d, hash: sp.hash, seq: res.seq, n0: sp.n0, n1: sp.n1, fps: sp.fps, matched: removed, tracks: det.plan.tracks.length }));
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const stop = async () => { if (CHILD) await killTree(CHILD); for (const t of TMPS) rmSync(t, { recursive: true, force: true }); process.exit(1); };
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
  main(process.argv.slice(2)).catch(e => { for (const t of TMPS) rmSync(t, { recursive: true, force: true }); console.log('LỖI: ' + String(e.message || e).slice(0, 300)); process.exit(1); });
}
