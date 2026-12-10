// S47 M365 · job nền của Kênh tự động (hàng đợi scripts/queue.mjs, loại `autoscan` và `autorun`; lõi scripts/autochan.mjs).
//   node scripts/autochan_job.mjs scan <id hồ sơ|all> [--auto]          kiểm video mới (--auto: chỉ hồ sơ đã tới lượt); hồ sơ bật Tự tải
//                                                                         thì xếp luôn việc `autorun` cho từng video mới
//   node scripts/autochan_job.mjs scan <id hồ sơ> --frame                lấy một khung của video mới nhất để đặt mẫu (M366)
//   node scripts/autochan_job.mjs run <id hồ sơ> --video <id> [--job <mã việc>]
//        tải video (≤ 1080p) vào <Kho>/Nguon/Kenh tu dong/<kênh>/ → chưa có mẫu: dừng ở "đã tải" và báo
//        → tạo dự án (new_project.mjs: whisper, khung hình) → áp mẫu (xoá vùng, logo, sub) → [M367: mẫu chọn videowipe thì xoá vùng
//        cả video bằng videowipe theo mặt nạ] → nướng vùng xoá → xuất → "chờ duyệt".
// Mỗi video chỉ chạy một lần: lỗi thì video ở trạng thái lỗi, việc không thử lại (NO_RETRY_KINDS). Không tự đăng.
// Tiến độ "@@ <0..1> <bước>", lỗi "LỖI: …", "PROJECT <thư mục>", kết quả "RESULT {…}" (giao thức của queue.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { findYtDlp, YTDLP_MISSING, YTDLP_UPDATE } from './style_segment.mjs';
import { workspaceFor, ensureWorkspace, sub, safeName, freeName } from './workspace.mjs';
import { notify } from './notify.mjs';
import { rmSync } from './fs_rm.mjs';
import { addItem } from './queue.mjs';
import * as R from './refs.mjs';
import { sweepTemp } from './refs_job.mjs';
import * as A from './autochan.mjs';

// AVS_FAKE_YTDLP: yt-dlp giả cho test (scripts/tests/fixtures/fake_ytdlp.mjs), như refs_job.mjs
const ytdlp = () => (process.env.AVS_FAKE_YTDLP ? { bin: process.execPath, pre: [process.env.AVS_FAKE_YTDLP], version: 'fake' } : findYtDlp());
const say = (p, step) => console.log(`@@ ${Math.max(0, Math.min(0.999, p)).toFixed(3)} ${step}`);
const label = ch => ch.title || ch.handle || ch.url;
export const AUTO_DIR = 'Kenh tu dong';

/** Thư mục <Kho của thương hiệu>/Nguon/Kenh tu dong/<kênh>/ (video của kênh người dùng có quyền: là nguồn, không phải Tham khao/). */
export function autoDir(ch, { mkdir = false } = {}) {
  const ws = mkdir ? ensureWorkspace(workspaceFor(ch.brand || '')) : workspaceFor(ch.brand || '');
  const d = path.join(sub(ws, 'source', { mkdir }), AUTO_DIR, safeName(label(ch)));
  if (mkdir) fs.mkdirSync(d, { recursive: true });
  return d;
}

/** Giữ chỗ video rồi xếp việc `autorun`. Không xếp được thì trả video về trạng thái cũ. */
export function enqueueRun(id, vid, { source = 'ui', title, only = false } = {}) {
  const prev = A.claimVideo(id, vid, { only });
  let it;
  try { it = addItem({ kind: 'autorun', input: id, opts: { video: vid }, source, title: title || vid }); }
  catch (e) { A.unclaimVideo(id, vid, prev); throw e; }
  A.patchVideo(id, vid, { job: it.id });
  return it;
}

// ---------- khung để đặt mẫu (M366) ----------
export const sampleFile = id => path.join(R.AVS_HOME(), 'autochan', `${id}.jpg`);

/** Một khung giữa video, cắt đúng khổ new_project.mjs sẽ dựng (vùng xoá theo % khung này). */
async function extractFrame(file, out) {
  const { videoOrient } = await import('./new_project.mjs');
  const [w, h] = videoOrient(file) === 'horizontal' ? [1280, 720] : [720, 1280];
  let dur = 0;
  try { dur = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString() || 0; } catch {}
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(+(dur / 2).toFixed(2)), '-i', file, '-frames:v', '1', '-vf', `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}`, '-q:v', '3', out]);
}

/** Lấy khung từ video đã tải của hồ sơ; chưa có thì tải tạm video mới nhất của kênh rồi bỏ (không ghi vào hồ sơ, không tính là đã xử lý). */
export async function sampleFrame(id, { deps = {} } = {}) {
  const ch = A.findProfile(A.loadAuto(), id);
  if (!ch) throw new Error('Không thấy hồ sơ kênh');
  const out = sampleFile(id), tmp = path.join(path.dirname(out), `.tmp-${id}-${process.pid}`);
  rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  try {
    let file = (ch.videos || []).find(v => v.file && fs.existsSync(v.file))?.file;
    if (!file) {
      const y = (deps.ytdlp || ytdlp)(); if (!y) throw new Error(YTDLP_MISSING);
      say(0.05, 'Đọc video mới nhất của kênh');
      let url = null, err = null;
      for (const tab of ch.tabs?.length ? ch.tabs : [ch.url]) {
        try { url = R.parseListing(JSON.parse(await R.runYtDlp(y, R.listArgs(tab, 1), { timeout: 90e3 })), { platform: ch.platform, tab }).videos[0]?.url; }
        catch (e) { err = e.message; }
        if (url) break;
      }
      if (!url) throw new Error(err || 'Kênh chưa có video nào');
      say(0.2, 'Tải một video để lấy khung');
      await R.runYtDlp(y, R.dlArgs(url, tmp), { timeout: 30 * 60e3, onLine: l => { const p = R.dlPct(l); if (p != null) say(0.2 + 0.7 * p, `Tải video: ${Math.round(p * 100)}%`); } });
      file = R.pickDownloaded(tmp);
      if (!file) throw new Error('yt-dlp không ra file video');
    }
    say(0.95, 'Lấy khung');
    const part = path.join(tmp, 'frame.jpg');
    await (deps.extract || extractFrame)(file, part);
    fs.renameSync(part, out);
    console.log('RESULT ' + JSON.stringify({ frame: out }));
    return out;
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

// ---------- kiểm video mới ----------
export async function scan(target, { auto = false } = {}) {
  const y = ytdlp(); if (!y) throw new Error('YTDLP_MISSING: ' + YTDLP_MISSING);
  const s = A.loadAuto();
  const list = target === 'all' ? (auto ? A.dueProfiles(s) : s.channels.filter(A.watched)) : [A.findProfile(s, target)].filter(Boolean);
  if (!list.length) { if (target !== 'all') throw new Error('Không thấy hồ sơ kênh'); console.log('RESULT ' + JSON.stringify({ scanned: 0, fresh: {}, queued: 0 })); return; }
  const fresh = {}, errs = [];
  let queued = 0;
  for (let i = 0; i < list.length; i++) {
    const ch = list[i];
    say(i / list.length, `Kiểm kênh ${label(ch)} (${i + 1}/${list.length})`);
    let info = {}, videos = [], err = null, tabErr = false;
    for (const tab of ch.tabs?.length ? ch.tabs : [ch.url]) {
      try {
        const out = await R.runYtDlp(y, R.listArgs(tab), { timeout: 90e3 });
        const r = R.parseListing(JSON.parse(out), { platform: ch.platform, tab });
        info = { ...r.info, ...Object.fromEntries(Object.entries(info).filter(([, v]) => v)) };
        const have = new Set(videos.map(v => v.id));
        videos.push(...r.videos.filter(v => !have.has(v.id)));
      } catch (e) {
        // kênh không có tab này (Shorts / Streams) = tab rỗng; lỗi khác (mạng, bị chặn) = tab chưa đọc được
        if (!/does not have an? \w+ tab/i.test(e.message)) { err = e.message; tabErr = true; }
      }
    }
    if (!videos.length && err) {
      errs.push(`${label(ch)}: ${err}`);
      // lỗi: chỉ hẹn lần kiểm sau (scanned), không đặt mốc ghi nhận (based) — mốc chỉ có ở lần kiểm thành công (mergeFound)
      A.mutateAuto(st => { const c = A.findProfile(st, ch.id); if (c) Object.assign(c, { err: `${err}. Thử cập nhật yt-dlp ("${YTDLP_UPDATE}") rồi Kiểm ngay.`, scanned: new Date().toISOString() }); });
      continue;
    }
    if (videos.some(v => v.date)) videos.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const got = A.mutateAuto(st => { const c = A.findProfile(st, ch.id); return c ? A.mergeFound(c, info, videos, undefined, { complete: !tabErr }) : []; });
    if (!got.length) continue;
    fresh[ch.id] = got.length;
    const cur = A.findProfile(A.loadAuto(), ch.id);
    let n = 0;
    if (cur?.auto) for (const v of got.slice(0, A.AUTO_PER_SCAN)) {
      try { enqueueRun(ch.id, v.id, { source: 'watch', title: `${v.title.slice(0, 50)} · ${label(cur)}` }); n++; }
      catch (e) { errs.push(`${v.title.slice(0, 40)}: ${e.message}`); }
    }
    queued += n;
    if (cur?.watch !== false) await notify(`Kênh ${label({ ...ch, ...info })} có ${got.length} video mới`, n ? `Đang tải và xử lý ${n} video` : got.slice(0, 3).map(v => v.title).join(' · '));
  }
  if (errs.length && errs.length === list.length && !Object.keys(fresh).length) throw new Error(errs[0]);
  console.log('RESULT ' + JSON.stringify({ scanned: list.length, fresh, queued, errors: errs }));
}

// ---------- tải → dự án → mẫu → xuất ----------
async function realDeps() {
  const NP = await import('./new_project.mjs');
  return {
    newProject: (o, env) => NP.newProject(o, env),
    bake: async (dir, tl) => (await import('./bake_job.mjs')).ensureWiped(dir, tl),
    exportProject: async (dir, onStep) => (await import('./autopilot.mjs')).exportProject(dir, { quality: '1080' }, onStep),
  };
}
// M367: mẫu chọn engine videowipe (engine ngoài, người dùng tự cài; scripts/wipe_job.mjs). Thiếu / lỗi thì video lỗi kèm lý do,
// không âm thầm đổi sang ffmpeg. Một videowipe một lúc (khoá GPU trong wipe_job.mjs); huỷ việc thì giết cả cây và dọn tạm.
let WJ = null;
async function vwDeps() {
  WJ = await import('./wipe_job.mjs');
  const B = (await import('node:module')).createRequire(import.meta.url)('../engine/bake.js');
  return {
    vwCmd: () => {
      const f = WJ.findCmd();
      if (f?.cmd) return f.cmd;
      throw new Error(f?.bad ? 'Mẫu chọn xoá bằng videowipe nhưng không thấy videowipe ở đường dẫn đã lưu (mục Xoá chữ / logo). Sửa đường dẫn hoặc đổi mẫu sang ffmpeg'
        : 'Mẫu chọn xoá bằng videowipe nhưng máy chưa cài videowipe (engine ngoài, tự cài). Cài rồi xử lý video khác, hoặc đổi mẫu sang ffmpeg');
    },
    videowipe: async (dir, clip, fps, boxes, cmd, { old = [] } = {}) => {
      for (const p of old) WJ.sweepDead(p); // tạm của lần chạy bị huỷ bằng taskkill /f (không kịp dọn)
      const r = B.range(clip, fps);
      if (!r) throw new Error('Dự án không có đoạn khung hình để xoá');
      return WJ.maskClean(dir, r, boxes, cmd, [0.6, 0.66]);
    },
  };
}
const rdJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const frameCount = d => { try { return fs.readdirSync(path.join(d, 'work/frames')).filter(n => n.endsWith('.jpg')).length; } catch { return 0; } };

async function download(y, ch, v, share = 0.18) {
  const dir = autoDir(ch, { mkdir: true });
  sweepTemp(dir);
  const tmp = path.join(dir, `.dl-${process.pid}-${Date.now().toString(36)}`);
  rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  try {
    let last = 0;
    await R.runYtDlp(y, R.dlArgs(v.url, tmp), { timeout: 30 * 60e3, onLine: l => { const p = R.dlPct(l); if (p != null && Date.now() - last > 800) { last = Date.now(); say(p * share, `Tải video: ${Math.round(p * 100)}%`); } } });
    const f = R.pickDownloaded(tmp);
    if (!f) throw new Error('yt-dlp không ra file video');
    const dst = path.join(dir, freeName(dir, R.refFileName(v, path.extname(f).toLowerCase() || '.mp4')));
    fs.renameSync(f, dst);
    fs.writeFileSync(dst.replace(/\.[^.]+$/, '.json'), JSON.stringify({ source: v.url, id: v.id, title: v.title, channel: label(ch), channelUrl: ch.url, platform: ch.platform,
      published: v.date || null, downloaded: new Date().toISOString(), rights: ch.rights?.at || null, note: 'Kênh tự động: người dùng xác nhận có quyền lấy video của kênh này.' }, null, 1));
    return dst;
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

/** Chạy chuỗi cho một video. deps (test): { ytdlp, newProject, bake, exportProject }. Trả trạng thái cuối của video. */
export async function runVideo(id, vid, { job = null, deps = {} } = {}) {
  const now = () => new Date().toISOString();
  // giữ video dưới khoá: chỉ video 'queued' (đã giữ chỗ qua enqueueRun) mới chạy; việc khác đã nhận thì thôi
  const { ch, v, interrupted } = A.mutateAuto(s => {
    const c = A.findProfile(s, id), x = A.findVideo(c, vid);
    if (!c || !x) throw new Error('Không thấy video trong hồ sơ kênh');
    // cùng việc chạy lại khi video đang 'running': Studio / runner tắt giữa chừng và hàng đợi xếp lại việc. Không làm lại (mỗi video một lần)
    if (x.state === 'running' && job && x.job === job) {
      Object.assign(x, { state: x.only ? 'new' : 'error', only: undefined, error: 'Studio tắt hoặc việc bị dừng giữa chừng khi đang xử lý; không tự chạy lại (mỗi video chỉ xử lý một lần). Mở dự án để làm tay nếu cần.', at: now() });
      return { interrupted: true };
    }
    if (x.state !== 'queued' || (job && x.job && x.job !== job)) throw new Error('Video đã xử lý hoặc đang làm ở việc khác (mỗi video chỉ xử lý một lần)');
    Object.assign(x, { state: 'running', ...(job ? { job } : {}), at: now(), error: null });
    return { ch: structuredClone(c), v: structuredClone(x) };
  });
  if (interrupted) throw new Error('Video bị dừng giữa chừng lần trước (Studio tắt), không chạy lại');
  const set = patch => A.patchVideo(id, vid, { ...patch, at: now() });
  try {
    const tpl = v.only ? null : A.cleanTemplate(ch.template), split = tpl ? A.splitWipe(tpl.wipe.boxes) : null;
    const useVw = tpl?.wipe.engine === 'videowipe' && split.mask.length > 0;
    const D = { ytdlp, ...(deps.newProject || v.only ? {} : await realDeps()), ...(useVw && !deps.videowipe ? await vwDeps() : {}), ...deps };
    const vwCmd = useVw ? D.vwCmd() : null; // trước khi tải: thiếu videowipe thì báo ngay, không tải / dựng phí
    let file = v.file && fs.existsSync(v.file) ? v.file : null;
    if (!file) {
      const y = D.ytdlp(); if (!y) throw new Error(YTDLP_MISSING);
      say(0, 'Tải video');
      try { file = await download(y, ch, v, v.only ? 0.99 : 0.18); } catch (e) { throw new Error(`Không tải được video: ${e.message}. Thử cập nhật yt-dlp ("${YTDLP_UPDATE}").`); }
      set({ file });
    }
    if (!tpl) {
      set({ state: 'downloaded', file, only: undefined });
      await notify(v.only ? `Đã tải video của ${label(ch)} về Kho` : `Đã tải video mới của ${label(ch)}`, v.only ? v.title.slice(0, 80) : `${v.title.slice(0, 80)} · chưa đặt mẫu, mở Kênh tự động để đặt mẫu rồi xử lý`);
      console.log('RESULT ' + JSON.stringify({ state: 'downloaded', file, outputs: [file] }));
      return 'downloaded';
    }
    say(0.2, 'Tạo dự án (nhận dạng giọng nói)');
    // manual: giữ nguyên cả video (cut.py --keep), không nhạc nền. Không cắt khoảng lặng: video của kênh đăng lại đủ độ dài; video không lời
    // mà cắt theo lời thì còn vài khung (chạy thử thật 2026-12-08: Shorts 12,4 s nhạc nền → dự án 0,3 s)
    const dir = await D.newProject({ video: file, brand: ch.brand || undefined, title: v.title, orient: 'auto', pack: 'basic', lang: tpl.lang, kho: true, manual: true },
      { onStep: (t, p) => say(0.2 + 0.35 * (+p || 0), t) });
    console.log('PROJECT ' + dir);
    set({ project: dir });
    say(0.56, 'Áp mẫu: xoá vùng, logo, phụ đề');
    const tlFile = path.join(dir, 'timeline.json'), tl0 = rdJson(tlFile, null);
    if (!tl0) throw new Error('Dự án mới không có timeline.json');
    const capRel = typeof tl0.captions === 'string' ? tl0.captions : 'work/captions.json';
    const caps0 = typeof tl0.captions === 'string' ? rdJson(path.join(dir, capRel), []) : (tl0.captions || []);
    const n = frameCount(dir);
    const { tl, caps, notes } = A.applyTemplate(tl0, caps0, tpl, { count: n, video: { profile: id, video: vid, url: v.url } });
    fs.writeFileSync(path.join(dir, capRel), JSON.stringify(caps, null, 1)); tl.captions = capRel;
    fs.writeFileSync(tlFile, JSON.stringify(tl, null, 1));
    if (useVw) {
      say(0.58, `Xoá ${split.mask.length} vùng chữ cũ bằng videowipe (chậm hơn ffmpeg)`);
      const old = (ch.videos || []).filter(x => x.id !== vid && x.state === 'error' && x.project && fs.existsSync(x.project)).map(x => x.project);
      const res = await D.videowipe(dir, tl.clips[0], tl.fps || 30, split.mask, vwCmd, { old });
      // vùng chỉ một đoạn (N giây đầu) vẫn xoá bằng ffmpeg trên MP4 đã sạch; job bake tách khung đúng số khung gốc
      tl.clips[0].bake = { wipe: { mode: tpl.wipe.mode, boxes: split.timed.map(b => ({ ...b })), vw: { d: res.d, a: res.a } } };
      if (res.cpu) notes.push('videowipe chạy bằng CPU (log có "Falling back to [\'CPUExecutionProvider\']"): GPU không dùng được, thường do thiếu DLL CUDA / cuDNN. Vẫn xoá được nhưng chậm hơn nhiều');
    }
    if (tpl.wipe.boxes.length) {
      say(0.66, `Xoá vùng chữ cũ (${useVw ? 'videowipe' + (split.timed.length ? ' + ' + tpl.wipe.mode : '') : tpl.wipe.mode})`);
      await D.bake(dir, tl);
      fs.writeFileSync(tlFile, JSON.stringify(tl, null, 1)); // clip.bake.seq / hash: Studio mở ra thấy ngay bản đã xoá
    }
    say(0.7, 'Xuất video');
    const outs = await D.exportProject(dir, (p, t) => say(0.7 + 0.29 * (+p || 0), t));
    const out = outs?.[0]?.out ? path.resolve(dir, outs[0].out) : null;
    if (!out || !fs.existsSync(out)) throw new Error('Xuất xong nhưng không thấy file video');
    // khung giữa video gốc + vùng xoá: người duyệt so được vùng xoá còn khớp bố cục video này không (kênh đổi bố cục thì lệch)
    const mid = Math.max(1, Math.round(n / 2)), frame = path.join(dir, 'work/frames', String(mid).padStart(5, '0') + '.jpg');
    const check = { frame: fs.existsSync(frame) ? frame : null, boxes: tpl.wipe.boxes, engine: useVw ? 'videowipe' : 'ffmpeg', design: A.designOf(tl), sub: tpl.sub };
    set({ state: 'review', output: out, project: dir, check, notes });
    await notify('Video mới chờ duyệt', `${v.title.slice(0, 80)} · ${label(ch)}`);
    console.log('RESULT ' + JSON.stringify({ state: 'review', project: dir, outputs: [out], notes }));
    return 'review';
  } catch (e) {
    const msg = String(e.message || e).replace(/\s+/g, ' ').slice(0, 300);
    try { set({ state: v.only ? 'new' : 'error', only: undefined, error: msg }); } catch {} // tải về Kho lỗi: chưa xử lý gì, chọn lại được
    throw new Error(msg);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(path.resolve(process.argv[1]))).href) {
  const [cmd, target] = process.argv.slice(2), arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
  // huỷ (POSIX: SIGTERM cả nhóm): giết videowipe / ffmpeg đang chạy, xoá tạm. Windows taskkill /t /f giết cả cây, tạm dọn ở lần chạy sau (sweepDead)
  const stop = async () => { try { await WJ?.abort(); } catch {} process.exit(1); };
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
  const go = cmd === 'scan' && process.argv.includes('--frame') ? sampleFrame(target)
    : cmd === 'scan' ? scan(target || 'all', { auto: process.argv.includes('--auto') })
    : cmd === 'run' ? runVideo(target, String(arg('--video') || ''), { job: arg('--job') })
    : Promise.reject(new Error('Lệnh lạ: dùng scan | run'));
  go.then(() => process.exit(0), e => { console.log('LỖI: ' + String(e.message || e).replace(/^YTDLP_MISSING: /, '')); process.exit(1); });
}
