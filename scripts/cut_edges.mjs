// S45 M351–M352 · Mép cắt theo tiếng thật cho mọi đường cắt (docs/plans/S45-cat-ghep-tieng.md). Lõi thuần ở
// studio/features/97_cutedges.core.js (dùng chung với trình duyệt); file này là phần Node:
//   analysisOf(dir, file)     → { voiced, env, dur, words? } của một file nguồn: tái dùng cache lời .studio/takes/<hash>.json (đã có
//                               voiced / env từ Ghép cảnh, S41 M277), không có thì ffmpeg giải mã mono 8 kHz, RMS 10 ms → dB và
//                               cache .studio/cut_edges/<hash>.json theo đường dẫn + cỡ + mtime. Chữ whisper: takes cache, hoặc
//                               work/words.json cho work/aroll.mp4.
//   analysesFor(dir, files)   → Map(file → phân tích | null).
//   snapTimeline(dir, tl, caps, { frames }) → { tl, caps, fixes, summary }: nới / sửa mép mọi clip có tiếng của track chính
//                               (trimClip của studio/clips.js qua vm, phụ đề / cảnh dời theo) và track Voice off.
//   measureDb(abs)            → Float64Array dB mỗi 10 ms (null khi lỗi), dùng chung với merge_takes.mjs.
// CLI: node scripts/cut_edges.mjs <thư mục dự án> [--write]  → in JSON các chỗ sửa; --write ghi timeline.json (giữ .bak).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { clipsContext } from './ripple.mjs';

export const CE = createRequire(import.meta.url)('../studio/features/97_cutedges.core.js');
const rd = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const wr = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o)); };
export const cacheDir = dir => path.join(dir, '.studio', 'cut_edges');

/** dB mỗi 10 ms của tiếng file (mono 8 kHz); null khi không giải mã được hoặc không có tiếng. */
export const measureDb = abs => new Promise(ok => execFile('ffmpeg', ['-v', 'error', '-i', abs, '-vn', '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], { encoding: 'buffer', maxBuffer: 512 * 1024 * 1024, timeout: 300000, windowsHide: true }, (e, out) => {
  if (e || !out || out.length < 1600) return ok(null);
  const n = Math.floor(out.length / 160), db = new Float64Array(n); // 80 mẫu × 2 byte = 10 ms
  for (let i = 0; i < n; i++) { let sum = 0; for (let k = 0; k < 80; k++) { const x = out.readInt16LE(i * 160 + k * 2) / 32768; sum += x * x; } db[i] = 20 * Math.log10(Math.sqrt(sum / 80) + 1e-9); }
  ok(db);
}));

/** Lời + tiếng đã có trong cache Ghép cảnh (.studio/takes/*.json, khoá theo tên file). */
function takesIndex(dir) {
  const td = path.join(dir, '.studio', 'takes'), out = new Map();
  let fl = []; try { fl = fs.readdirSync(td).filter(f => f.endsWith('.json')); } catch { return out; }
  for (const f of fl) { const j = rd(path.join(td, f)); if (j && j.file && !out.has(j.file)) out.set(j.file, j); }
  return out;
}
const wordsOf = arr => (Array.isArray(arr) ? arr.filter(w => w && Number.isFinite(+w.s) && Number.isFinite(+w.e)).map(w => ({ w: w.w, s: +w.s, e: +w.e })) : null);

export async function analysisOf(dir, file, ti = null, { cache = !process.env.AVS_CUT_NOCACHE } = {}) { // cache=false (hoặc AVS_CUT_NOCACHE=1): không ghi .studio/cut_edges (thư mục người dùng, dự án chỉ đọc)
  if (!file || typeof file !== 'string') return null;
  const abs = path.resolve(dir, file); let st; try { st = fs.statSync(abs); } catch { return null; }
  const T = ti || takesIndex(dir), tk = T.get(path.basename(file));
  const words = file === 'work/aroll.mp4' ? wordsOf(rd(path.join(dir, 'work', 'words.json'))) : wordsOf(tk && tk.words);
  if (tk && Array.isArray(tk.voiced) && Array.isArray(tk.env)) return { voiced: tk.voiced, env: tk.env, dur: +tk.dur || tk.env.length * CE.K.ENV_STEP, ...(words ? { words } : {}) };
  const key = crypto.createHash('sha1').update(`${file}|${st.size}|${Math.round(st.mtimeMs)}`).digest('hex').slice(0, 20), cf = path.join(cacheDir(dir), key + '.json');
  let c = rd(cf);
  if (!c || !Array.isArray(c.voiced)) {
    const db = await measureDb(abs); if (!db) return null;
    c = { file, voiced: CE.voicedFromDb(db, 0.01), env: CE.envOf(db, 0.01), dur: Math.round(db.length) / 100 };
    if (cache) try { wr(cf, c); } catch { /* chỉ là cache */ }
  }
  return { voiced: c.voiced, env: c.env, dur: c.dur, ...(words ? { words } : {}) };
}

export async function analysesFor(dir, files) {
  const ti = takesIndex(dir), m = new Map();
  for (const f of [...new Set(files.filter(Boolean))]) m.set(f, await analysisOf(dir, f, ti));
  return m;
}

/**
 * Tham số `--voiced <file>` cho cut.py (cắt khoảng lặng): đo tiếng của src (đường dẫn tuyệt đối hoặc tương đối dir), ghi
 * <outDir>/voiced.json. Lỗi đo → [] (cut.py cắt theo giờ chữ như cũ).
 */
export async function voicedArgs(dir, src, outDir = path.join(dir, 'work')) {
  try {
    const an = await analysisOf(dir, src); if (!an || !an.voiced.length) return [];
    const f = path.join(outDir, 'voiced.json'); wr(f, an.voiced); return ['--voiced', f];
  } catch { return []; }
}
/** Khoảng lặng [[a, b]] ≥ min giây = phần bù của tiếng (thay silencedetect ngưỡng cứng -35 dB, ngưỡng theo chính file). */
export function silencesOf(an, min = 0.25) {
  if (!an || !Array.isArray(an.voiced)) return [];
  const out = []; let t = 0;
  for (const [a, b] of an.voiced) { if (a - t >= min) out.push([t, a]); t = Math.max(t, b); }
  if (+an.dur - t >= min) out.push([t, +an.dur]);
  return out;
}

/** File có tiếng mà timeline dùng: clip track chính không tắt tiếng + khúc Voice off. */
export function audibleFiles(tl) {
  const f = (tl?.clips || []).map(CE.keyOf).filter(Boolean);
  for (const tr of tl?.audio?.tracks || []) for (const it of tr.items || []) if (it && it.file) f.push(it.file);
  return [...new Set(f)];
}

export async function snapTimeline(dir, tl, caps, { frames = 0, an = null, trim = true } = {}) {
  const A = an || await analysesFor(dir, audibleFiles(tl));
  const anOf = k => A.get(k) || null;
  let fixes = [];
  const out = { tl, caps };
  if ((tl?.clips || []).length) {
    const c = clipsContext(tl, caps, frames, { CutEdgesCore: CE, __anOf: anOf, __trim: trim });
    fixes = vm.runInContext('CutEdgesCore.snapClips(TL.clips, __anOf, (i, e, d) => trimClip(i, e, d), { trim: __trim })', c);
    out.tl = JSON.parse(JSON.stringify(c.TL)); out.caps = JSON.parse(JSON.stringify(c.CAP));
    fixes = JSON.parse(JSON.stringify(fixes)).map(x => ({ track: 'main', ...x }));
  } else out.tl = JSON.parse(JSON.stringify(tl));
  for (const tr of out.tl?.audio?.tracks || []) if (Array.isArray(tr.items)) fixes.push(...CE.snapVo(tr.items, anOf, { trim }).map(x => ({ track: tr.id || 'vo', ...x })));
  return { ...out, fixes, summary: CE.fixSummary(fixes) };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const dir = path.resolve(process.argv[2] || '.'), write = process.argv.includes('--write');
  const tlf = path.join(dir, 'timeline.json'), tl = rd(tlf); if (!tl) { console.error('Không đọc được timeline.json'); process.exit(1); }
  const capf = typeof tl.captions === 'string' ? path.join(dir, tl.captions) : null, caps = capf ? rd(capf, []) : (tl.captions || []);
  const r = await snapTimeline(dir, tl, caps);
  if (write && r.fixes.length) {
    fs.copyFileSync(tlf, tlf + '.bak'); fs.writeFileSync(tlf, JSON.stringify(r.tl, null, 1));
    if (capf) fs.writeFileSync(capf, JSON.stringify(r.caps, null, 1));
  }
  console.log(JSON.stringify({ summary: r.summary, fixes: r.fixes }, null, 1));
}
