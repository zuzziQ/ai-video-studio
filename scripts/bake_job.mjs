// S29 M212 · Job nền `bake` (scripts/queue.mjs): nướng chuỗi khung của đoạn in–out của một clip bằng ffmpeg (C39) — phông xanh,
// LUT .cube, HSL, curves, ổn định hình. Lõi thuần (tham số, hash, lệnh ffmpeg): engine/bake.js.
//   node scripts/bake_job.mjs <thư mục dự án> --spec '<JSON { seq, fps, n0, n1, ops, hash }>'
// Kết quả .studio/bake/<hash>/%05d.jpg|png (+ .ok); chuỗi gốc có bản 540p (M213, work/frames_540/.ok) thì nướng luôn bản 540p
// .studio/bake/<hash>_540/. Không ghi timeline.json: Studio đọc kết quả (GET /api/bake) rồi gắn clip.bake.seq (86_bake.js).
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { rmSync } from './fs_rm.mjs';

const require = createRequire(import.meta.url);
const B = require('../engine/bake.js'), PP = require('../engine/preview_proxy.js');
const inside = (root, f) => { const r = path.relative(path.resolve(root), path.resolve(f)); return !!r && !r.startsWith('..') && !path.isAbsolute(r); };
export const HASH = /^[0-9a-f]{16}$/;
export const SEQ = /^[\p{L}\p{N} _./-]+\/%05d\.jpg$/u;

/** spec từ route / dòng lệnh → spec đã kiểm lại từ đầu (hash tính lại từ tham số; đường dẫn phải nằm trong dự án) hoặc ném lỗi */
export function checkSpec(dir, raw, { vwPending = false } = {}) { // vwPending: job `wipe` (M272) sắp tự tạo MP4 sạch
  const s = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!s || typeof s.seq !== 'string' || !SEQ.test(s.seq) || s.seq.includes('..')) throw new Error('Khung hình của clip không nằm đúng chỗ trong dự án');
  const fps = +s.fps, n0 = Math.floor(+s.n0), n1 = Math.floor(+s.n1);
  if (!(fps > 0 && fps <= 240) || !(n0 >= 1) || !(n1 >= n0) || n1 - n0 > 30 * 60 * 120) throw new Error('Đoạn khung hình của clip không hợp lệ');
  // dựng lại clip tối thiểu rồi để lõi tính hash: không tin hash của bên gọi
  const sp = B.spec({ src: { seq: s.seq, fps, count: n1 }, in: (n0 - 1) / fps, out: (n1 - 1) / fps, bake: s.ops }, fps);
  if (!sp || sp.n0 !== n0 || sp.n1 !== n1) throw new Error('Chưa bật hiệu chỉnh nào để xử lý');
  if (s.hash && s.hash !== sp.hash) throw new Error('Thiết lập đã đổi trong lúc chờ, bấm Xử lý lại');
  const frames = path.resolve(dir, path.dirname(sp.seq));
  if (!inside(dir, frames) || !fs.existsSync(frames)) throw new Error('Không thấy thư mục khung của clip trong dự án');
  // S42 M272: xoá bằng videowipe đọc MP4 sạch của job `wipe` (scripts/wipe_job.mjs); đoạn đã dò phải trùng đoạn clip hiện tại
  if (sp.ops.wipe?.vw) {
    const vw = sp.ops.wipe.vw, det = (() => { try { return JSON.parse(fs.readFileSync(path.join(dir, B.VW_DIR, vw.d, B.OK), 'utf8')); } catch { return null; } })();
    if (!det || det.seq !== sp.seq || det.n0 !== sp.n0 || det.n1 !== sp.n1) throw new Error('Đoạn clip đã đổi sau khi tìm chữ: bấm Tự tìm chữ lại ở mục Xoá chữ / logo');
    if (!vwPending && !fs.existsSync(path.join(dir, path.dirname(B.vwClean(vw)), B.OK))) throw new Error('Chưa có kết quả videowipe cho lựa chọn này: bấm Áp ở mục Xoá chữ / logo');
  }
  if (sp.ops.lut) { const f = path.resolve(dir, sp.ops.lut.file); if (!inside(path.join(dir, B.DIR, 'luts'), f) || !fs.existsSync(f)) throw new Error('Không thấy file LUT đã nhập'); }
  return sp;
}
export const outDir = (dir, hash, p540 = false) => path.join(dir, B.DIR, hash + (p540 ? PP.SUFFIX : ''));
/** kết quả đã nướng đủ: { seq, p540, n } hoặc null */
export function readResult(dir, hash) {
  if (!HASH.test(hash || '')) return null;
  try {
    const ok = JSON.parse(fs.readFileSync(path.join(outDir(dir, hash), B.OK), 'utf8'));
    return { seq: ok.seq, n: ok.n, p540: fs.existsSync(path.join(outDir(dir, hash, true), B.OK)), ms: ok.ms };
  } catch { return null; }
}
// cỡ ảnh JPEG (SOF0/SOF2) — ổn định hình cần cỡ gốc để phóng giấu mép
function jpegSize(f) {
  const b = fs.readFileSync(f);
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1], len = b.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xc3) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
    i += 2 + len;
  }
  return {};
}
function ff(args, cwd, onLine) {
  return new Promise((ok, bad) => {
    const p = spawn('ffmpeg', args, { cwd });
    let err = '';
    p.stderr.on('data', d => { err = (err + d).slice(-2000); });
    p.stdout.on('data', d => onLine?.(String(d)));
    p.on('error', bad);
    p.on('close', code => (code === 0 ? ok() : bad(new Error((err.trim().split('\n').pop() || `ffmpeg thoát mã ${code}`).slice(0, 300)))));
  });
}
const count = d => { try { return fs.readdirSync(d).filter(f => /^\d{5}\.(jpg|png)$/.test(f)).length; } catch { return 0; } };

async function bakeInto(dir, final, want, args, p0, p1, msg, run = ff) {
  const tmp = `${final}.tmp-${process.pid}`;
  rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  const rel = path.relative(dir, tmp).split(path.sep).join('/');
  const tick = setInterval(() => console.log(`@@ ${(p0 + (p1 - p0) * Math.min(1, count(tmp) / want)).toFixed(3)} ${msg} ${count(tmp)}/${want} khung`), 1000);
  try { await run(args(rel), dir); } catch (e) { rmSync(tmp, { recursive: true, force: true }); throw e; } finally { clearInterval(tick); }
  if (count(tmp) < want) { rmSync(tmp, { recursive: true, force: true }); throw new Error(`ffmpeg mới xuất được ${count(tmp)}/${want} khung`); }
  rmSync(final, { recursive: true, force: true });
  fs.renameSync(tmp, final);
}

// M364: khoá theo hash. Job `bake` / `wipe` của hàng đợi và ensureWiped lúc Xuất (render.mjs chạy ngoài hàng đợi) có thể cùng nướng
// một hash: bên đến sau chờ bên đang nướng xong rồi dùng lại kết quả, không nướng lần hai và không xoá thư mục tạm của bên kia.
// Khoá là file .studio/bake/<hash>.lock { pid, id }; bên giữ khoá chạm mtime mỗi LOCK_BEAT ms, khoá của tiến trình đã chết hoặc
// lâu không chạm (pid bị dùng lại sau khi máy khởi động lại) là khoá bỏ quên, được lấy lại.
export const LOCK_BEAT = 2000, LOCK_STALE = 30000;
export const lockFile = (dir, hash) => path.join(dir, B.DIR, `${hash}.lock`);
const alive = pid => { if (!(pid > 0)) return false; try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
function staleLock(f) {
  let st, raw; try { st = fs.statSync(f); raw = fs.readFileSync(f, 'utf8'); } catch { return null; } // vừa được nhả: thử lấy lại ngay
  const old = Date.now() - st.mtimeMs > LOCK_STALE;
  let pid = 0; try { pid = JSON.parse(raw).pid; } catch { return old ? raw : false; } // đang được ghi dở: chỉ coi là bỏ quên khi đã cũ
  return old || !alive(pid) ? raw : false;
}
/** chạy fn() khi giữ khoá của hash (chờ nếu tiến trình / lời gọi khác đang giữ) */
export async function withHashLock(dir, hash, fn, opts) {
  if (!HASH.test(hash || '')) throw new Error('Mã thiết lập xử lý không hợp lệ');
  return withLockFile(lockFile(dir, hash), fn, opts);
}
/** cùng cơ chế với file khoá bất kỳ (M367: một videowipe một lúc trên cả máy, scripts/wipe_job.mjs) */
export async function withLockFile(f, fn, { poll = 200, onWait } = {}) {
  const id = `${process.pid}-${Math.random().toString(36).slice(2)}`, me = JSON.stringify({ pid: process.pid, id });
  fs.mkdirSync(path.dirname(f), { recursive: true });
  for (let waited = false; ;) {
    try { const fd = fs.openSync(f, 'wx'); try { fs.writeSync(fd, me); } finally { fs.closeSync(fd); } break; } catch (e) { if (e.code !== 'EEXIST') throw e; }
    const st = staleLock(f);
    if (st) { try { if (fs.readFileSync(f, 'utf8') === st) fs.unlinkSync(f); } catch {} continue; } // vẫn đúng khoá cũ mới gỡ
    if (st === null) continue;
    if (!waited) { waited = true; onWait?.(); }
    await sleep(poll);
  }
  const beat = setInterval(() => { try { const t = new Date(); fs.utimesSync(f, t, t); } catch {} }, LOCK_BEAT);
  beat.unref?.();
  try { return await fn(); } finally {
    clearInterval(beat);
    try { if (fs.readFileSync(f, 'utf8') === me) fs.unlinkSync(f); } catch {}
  }
}

/** nướng spec đã qua checkSpec vào .studio/bake/<hash>/ (+ bản 540p, .ok) → readResult. Job `wipe` (M272) gọi lại sau khi có MP4 sạch.
 *  run: thay ffmpeg (test). Cùng hash đang nướng ở nơi khác thì chờ rồi dùng lại (withHashLock). */
export function bake(dir, sp, { run = ff } = {}) {
  return withHashLock(dir, sp.hash, () => bakeLocked(dir, sp, run), { onWait: () => console.log(`@@ 0.02 Chờ lượt xử lý khác cùng thiết lập (${B.label(sp.ops)}) xong`) });
}
async function bakeLocked(dir, sp, run) {
  const want = sp.n1 - sp.n0 + 1, final = outDir(dir, sp.hash);
  // việc huỷ / hỏng để lại thư mục tạm: dọn trước. Đang giữ khoá nên không ai khác nướng hash này; vẫn chỉ xoá tạm của tiến trình đã chết
  try {
    for (const f of fs.readdirSync(path.join(dir, B.DIR))) {
      const m = /\.tmp-(\d+)$/.exec(f);
      if (m && f.startsWith(sp.hash) && (+m[1] === process.pid || !alive(+m[1]))) rmSync(path.join(dir, B.DIR, f), { recursive: true, force: true });
    }
  } catch {}
  const t0 = Date.now();
  if (!readResult(dir, sp.hash)) {
    const first = path.join(dir, path.dirname(sp.seq), String(sp.n0).padStart(5, '0') + '.jpg');
    const dims = (sp.ops.stab || sp.ops.wipe) && fs.existsSync(first) ? jpegSize(first) : {}; // S42 M271: xoá vùng cần cỡ khung để đổi % → điểm ảnh
    console.log(`@@ 0.02 Xử lý ${B.label(sp.ops)} (${want} khung)`);
    await bakeInto(dir, final, want, rel => B.ffArgs(sp, `${rel}/%05d.${sp.ext}`, dims), 0.02, 0.85, 'Đang xử lý', run);
  } else console.log('@@ 0.85 Đã xử lý trước đó, dùng lại');
  // M213: nguồn có chuỗi 540p đã trích đủ → nướng luôn bản 540p từ chuỗi vừa nướng (cùng số khung)
  const px = PP.proxySeq(sp.seq), pxOk = px && fs.existsSync(path.join(dir, path.dirname(px), PP.OK));
  if (pxOk && !fs.existsSync(path.join(outDir(dir, sp.hash, true), B.OK))) {
    const f540 = outDir(dir, sp.hash, true), src = `${B.DIR}/${sp.hash}/%05d.${sp.ext}`;
    const pa = PP.ffArgs(src, 'x', sp.n0), scale = pa[pa.indexOf('-vf') + 1]; // cùng cỡ 540p với chuỗi gốc
    // bản 540p chỉ để xem trước cho nhẹ: lỗi thì bỏ qua, chuỗi chính vẫn xong (engine đọc bản đủ cỡ)
    try { await bakeInto(dir, f540, want, rel => ['-v', 'error', '-y', '-start_number', String(sp.n0), '-i', src, '-frames:v', String(want), '-vf', scale,
      ...(sp.ext === 'png' ? ['-compression_level', '3'] : ['-q:v', String(PP.Q)]), '-start_number', String(sp.n0), `${rel}/%05d.${sp.ext}`], 0.85, 0.98, 'Bản 540p', run);
      fs.writeFileSync(path.join(f540, B.OK), JSON.stringify({ n: want })); } catch (e) { console.log(`@@ 0.98 Bỏ qua bản 540p: ${String(e.message || e).slice(0, 120)}`); }
  }
  // .ok của chuỗi chính ghi sau cùng (sau cả bản 540p): Studio thấy "xong" là đã đủ mọi bản
  if (!readResult(dir, sp.hash)) fs.writeFileSync(path.join(final, B.OK), JSON.stringify({ seq: sp.out, n: want, n0: sp.n0, n1: sp.n1, ops: sp.ops, ms: Date.now() - t0, at: new Date().toISOString() }));
  console.log(`@@ 0.99 Xong ${want} khung trong ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  return readResult(dir, sp.hash);
}

/**
 * Trước khi render: mọi clip có xoá chữ / logo phải có chuỗi đã xoá, không để engine lặng lẽ đọc khung gốc (chữ cũ hiện lại trong
 * video xuất). Clip còn thiếu (cắt nới ra, vẽ vùng chưa Áp, mất thư mục nướng) thì nướng ngay và gắn vào tl trong bộ nhớ (không ghi
 * timeline.json); không nướng được thì ném lỗi nêu clip. → số clip vừa nướng
 */
export async function ensureWiped(dir, tl, { bakeFn = bake } = {}) {
  const fps = tl.fps || 30, done = new Map();
  for (const [i, c] of (tl.clips || []).entries()) {
    const o = B.ops(c?.bake);
    if (!o?.wipe || !c.src || typeof c.src !== 'object') continue;
    if (B.active(c, fps) && readResult(dir, c.bake.hash)) continue;
    try {
      const sp = B.spec(c, fps);
      if (!B.range(c, fps)) throw new Error('clip không có đoạn khung hình hợp lệ');
      if (!sp || sp.vwStale) throw new Error('đoạn clip đã đổi sau khi Tự tìm chữ, bấm Tự tìm chữ rồi Áp lại');
      let r = done.get(sp.hash);
      if (!r) {
        console.log(`Xoá chữ / logo clip ${i + 1} trước khi xuất`);
        r = await bakeFn(dir, checkSpec(dir, { seq: sp.seq, fps: sp.fps, n0: sp.n0, n1: sp.n1, ops: sp.ops, hash: sp.hash }));
        if (!r?.seq) throw new Error('không thấy kết quả xử lý');
        done.set(sp.hash, r);
      }
      c.bake = { ...c.bake, seq: r.seq, hash: sp.hash, n0: sp.n0, n1: sp.n1 }; delete c.bake.p540;
      if (!B.active(c, fps)) throw new Error('kết quả xử lý không khớp clip');
    } catch (e) {
      throw new Error(`Clip ${i + 1} chưa xoá được chữ / logo (${String(e.message || e).replace(/\s+/g, ' ').slice(0, 200)}). Mở Thuộc tính clip → Màu → Nâng cao → Xoá chữ / logo để Áp lại, hoặc bỏ vùng xoá rồi xuất.`);
    }
  }
  return done.size;
}

async function main(args) {
  const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
  const dir = args[0] && !args[0].startsWith('--') ? path.resolve(args[0]) : null;
  if (!dir || !fs.existsSync(path.join(dir, 'timeline.json'))) { console.log('LỖI: Không thấy dự án (thiếu timeline.json)'); process.exit(2); }
  const sp = checkSpec(dir, opt('--spec'));
  const r = await bake(dir, sp);
  console.log('RESULT ' + JSON.stringify({ hash: sp.hash, seq: r.seq, p540: r.p540, n: r.n }));
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main(process.argv.slice(2)).catch(e => { console.log('LỖI: ' + String(e.message || e).slice(0, 300)); process.exit(1); });
