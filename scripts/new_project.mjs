// "Video mới": raw talking-head video → starter project (shared by studio/server.mjs /api/new and scripts/autopilot.mjs).
// usage: node scripts/new_project.mjs <video> [project_dir] [--model large-v3-turbo] [--lang vi|auto] [--pack slate] [--title "…"]
//                                     [--orient vertical|horizontal|auto] [--brand <id>]
// Không có project_dir: kèm --brand → <Kho của thương hiệu>/Du an/<tên>; không kèm → cạnh video (như bản cũ).
// Steps: whisper (transcribe.py) → cut silences (cut.py) → 30 fps frames → face position (find_face.py) → captions (captions.py)
// → timeline.json (frame_grid + title_card, music bed). manual:true (hộp Video mới của Studio, M201): không cắt khoảng lặng
// (cut.py --keep), không nhạc nền, `_starter.manual` để Studio không tự dựng theo gói; người dùng chọn việc ở bước Dựng. Progress lines "@@ <0..1> <step>" on stdout; exit ≠ 0 + Vietnamese error.
import fs from 'node:fs';
import { rmSync } from './fs_rm.mjs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { pyBin } from './platform.mjs';
import { defaultAudio } from './audio_defaults.mjs';
import { projectFix, fixArgs, fixWords } from './dict.mjs';
import { faceTrack } from './face_track_project.mjs';
import { voicedArgs } from './cut_edges.mjs';
import { forbiddenDir, AVS_HOME } from '../studio/security.mjs';
import { freeName, workspaceFor, ensureWorkspace, projectDirFor, workspaceOfProject, writeSource, hashFile, sub } from './workspace.mjs';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PY = pyBin(SKILL);

// Plain runner (the server passes its own, which also records job.proc for "Dừng").
export function runCmd(cmd, argv, onLine, { cwd } = {}) {
  return new Promise((ok, bad) => {
    const p = spawn(cmd, argv, { cwd: cwd || process.cwd() });
    let log = '';
    const feed = d => { const s = d.toString(); log = (log + s).slice(-4000); s.split(/[\r\n]/).forEach(l => l && onLine && onLine(l)); };
    p.stdout.on('data', feed); p.stderr.on('data', feed);
    p.on('error', bad);
    p.on('close', code => (code === 0 ? ok(log) : bad(Object.assign(new Error(`${path.basename(cmd)} lỗi (mã ${code})`), { log }))));
  });
}

/** Hộp "Video mới" điền sẵn tên file vào ô tiêu đề: giống tên file (bỏ đuôi, dấu cách / - _, hoa thường) thì không phải tiêu đề người dùng gõ. */
export function titleFromFile(title, src) {
  const n = s => String(s || '').replace(/\.\w+$/, '').toLowerCase().replace(/[\s_.-]+/g, '');
  return !n(title) || n(title) === n(path.basename(String(src || '')));
}
// Display orientation of a video (rotation metadata included): 'vertical' | 'horizontal'.
/** Tiêu đề + viên thương hiệu cho thẻ kết (title_card) theo brand kit; không có thì tiêu đề trống, không viên. S16 M120. */
export function endCard(brand, title = '') {
  const name = String(brand?.name || '').trim();
  return { title: name || String(title || '').trim() || [{ text: '' }], pill: name ? { icon: brand.logo || '', text: name } : false };
}
export function videoOrient(src) {
  try {
    const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:stream_side_data=rotation:stream_tags=rotate', '-of', 'json', src]).toString());
    const s = j.streams?.[0] || {};
    const rot = Math.abs(+(s.side_data_list?.find(x => x.rotation != null)?.rotation ?? s.tags?.rotate ?? 0)) % 180;
    const [w, h] = rot === 90 ? [s.height, s.width] : [s.width, s.height];
    return h > w ? 'vertical' : 'horizontal';
  } catch { return 'vertical'; }
}

const absPath = v => path.resolve(String(v).trim().replace(/^["']|["']$/g, '').replace(/^~(?=[\\/]|$)/, os.homedir()));
const VID = /\.(mp4|mov|m4v|webm|mkv)$/i, MAX_FILES = 60;
/** S41 M270: files[] của /api/new (thả nhiều video) → đường dẫn tuyệt đối các video ngoài video chính; null khi không có. Sai thì báo lỗi rõ. */
export function moreVideos(files, main) {
  if (files == null) return null;
  if (!Array.isArray(files) || files.length > MAX_FILES || files.some(f => typeof f !== 'string' || !f.trim())) throw new Error(`Danh sách video không hợp lệ (tối đa ${MAX_FILES} video)`);
  const fold = a => (process.platform === 'linux' ? a : a.toLowerCase()); // ổ đĩa Windows / macOS mặc định không phân biệt hoa thường
  const out = [], seen = new Set([fold(main)]);
  for (const f of files) {
    const a = absPath(f);
    if (seen.has(fold(a))) continue;
    seen.add(fold(a));
    if (!VID.test(a)) throw new Error(`Không phải video: ${path.basename(a)}`);
    const why = forbiddenDir(path.dirname(a)); // không chép gì từ thư mục cấu hình (token) vào dự án
    if (why) throw new Error(`Không lấy video từ ${why}: ${path.basename(a)}`);
    if (!fs.existsSync(a) || !fs.statSync(a).isFile()) throw new Error(`không thấy video ${a}`);
    out.push(a);
  }
  return out.length ? out : null;
}
/** Tên trong media/ như /api/upload (server.mjs upload): ký tự lạ → _, trùng tên thì "x (2).mp4". */
export function mediaName(file, taken) {
  const safe = path.basename(file).replace(/[^\w.\-À-ỹ ]+/g, '_'), ext = path.extname(safe), base = safe.slice(0, safe.length - ext.length);
  let n = safe, i = 2;
  while (taken.has(n.toLowerCase())) n = `${base} (${i++})${ext}`;
  taken.add(n.toLowerCase());
  return n;
}
// Video còn lại vào media/ của dự án (liên kết cứng tới bản trong Kho, khác ổ thì chép) + khung 30 fps như /api/upload, để Ghép cảnh quay
// (merge_takes listVideos) và Media › Dự án này thấy ngay. Âm thanh xem trước (audio.m4a) do mediaList của server tách khi cần.
async function importMedia(d, files, { run, onStep }) {
  const md = path.join(d, 'media'), taken = new Set();
  fs.mkdirSync(md, { recursive: true });
  for (let i = 0; i < files.length; i++) {
    const name = mediaName(files[i], taken), dst = path.join(md, name);
    onStep(`Chuẩn bị video ${i + 2}/${files.length + 1} (${name})`, +(.3 + .65 * i / files.length).toFixed(3));
    rmSync(dst, { force: true }); // M54: inode mới, không ghi đè tại chỗ
    try { fs.linkSync(files[i], dst); } catch { fs.copyFileSync(files[i], dst); }
    const fr = path.join(md, `${name.replace(/\.\w+$/, '')}_frames`);
    rmSync(fr, { recursive: true, force: true });
    fs.mkdirSync(fr, { recursive: true });
    await run('ffmpeg', ['-v', 'error', '-y', '-i', dst, '-vf', 'fps=30,scale=w=1280:h=1280:force_original_aspect_ratio=decrease', '-q:v', '3', path.join(fr, '%05d.jpg')]);
  }
}

/**
 * Build the starter project. Returns the project dir.
 * o: { video, dir?, model='large-v3-turbo', pack='slate', title='', orient='vertical'|'horizontal'|'auto', lang?, brand? (brand kit id),
 *      kho=true (không có dir → <Kho>/Du an/<tên>; false = cạnh video như bản cũ) }
 * env: { run(cmd, argv, onLine) → Promise, onStep(text, progress) }
 */
export async function newProject({ video, dir, model = 'large-v3-turbo', pack = 'slate', title = '', orient = 'vertical', lang, brand, kho = true, manual = false, files },{ run = runCmd, onStep = () => {} } = {}) {
  const src = absPath(video);
  if (!fs.existsSync(src)) throw new Error(`không thấy video ${src}`);
  const more = moreVideos(files, src); // S41 M270: thả nhiều video → các video còn lại (đã kiểm) vào media/; không chép lời video nào
  if (orient === 'auto') orient = videoOrient(src);
  let kit = null;
  if (brand) {
    const { loadBrand } = await import('./batch.mjs');
    kit = /^[a-z0-9][a-z0-9-]{0,39}$/.test(String(brand)) ? loadBrand(String(brand)) : null;
    if (!kit) throw new Error(`không thấy thương hiệu "${String(brand).slice(0, 40)}"`);
  }
  // S12 M98: không có `dir` → <Kho của thương hiệu>/Du an/<tiêu đề hoặc tên video> (Kho Chung khi không có thương hiệu).
  // kho:false (CLI cũ gọi không kèm --brand) giữ đường cũ: cạnh video, video trong thư mục cấu hình → ~/.ai-video-studio/footage/.
  let ws = null, d;
  if (dir) d = path.resolve(dir);
  else if (kho) { ws = ensureWorkspace(workspaceFor(brand || '')); d = projectDirFor(ws, String(title || '').trim() || path.basename(src, path.extname(src))); }
  else {
    const base = path.basename(src, path.extname(src)) + '_studio';
    const foot = path.join(AVS_HOME(), 'footage'); // two uploads with the same name must not overwrite each other's project
    d = path.resolve(forbiddenDir(path.dirname(src)) ? path.join(foot, fs.existsSync(foot) ? freeName(foot, base) : base) : path.join(path.dirname(src), base));
  }
  const why = forbiddenDir(d); // check before whisper runs, not after minutes of work
  if (why) throw new Error(`Không tạo dự án ở ${d}: ${why} — chọn thư mục dự án khác`);
  fs.mkdirSync(path.join(d, 'work/frames'), { recursive: true });
  try { return await build(d, ws, { src, model, pack, title, orient, lang, kit, manual: manual === true || !!more, more }, { run, onStep }); }
  catch (e) {
    // thư mục Studio tự đặt trong Du an/: lỗi giữa chừng thì không để lại thư mục rỗng (chỉ đúng một cấp dưới Du an/, chưa có timeline)
    if (ws && path.dirname(d) === sub(ws, 'projects') && !['', '.', '..'].includes(path.basename(d)) && !fs.existsSync(path.join(d, 'timeline.json'))) rmSync(d, { recursive: true, force: true });
    throw e;
  }
}
async function build(d, ws, { src, model, pack, title, orient, lang, kit, manual, more }, { run, onStep }) {
  const sha = hashFile(src).catch(() => null); // song song với whisper: video vài GB không làm chậm thêm
  const S = f => path.join(SKILL, 'scripts', f);
  // S41 M270: nhiều video thì không chép lời lúc tạo (chép lời từng video ở Nguồn → Ghép cảnh quay, cache M196), không cắt, không phụ đề
  if (more) fs.writeFileSync(path.join(d, 'work/words_raw.json'), '[]');
  else {
    onStep('Nhận dạng giọng nói (whisper)', .05);
    await run(PY, ['-I', '-X', 'utf8', S('transcribe.py'), src, path.join(d, 'work/words_raw.json'), '--model', model, ...(lang && lang !== 'vi' ? ['--lang', lang] : [])]);
  }
  // S16 M119: transcribe.py đã bỏ lời whisper bịa; không còn lời thật → dự án "không lời" (không phụ đề, không cắt theo lời)
  let speech = null;
  try { const m = JSON.parse(fs.readFileSync(path.join(d, 'work/words_raw.json.meta.json'), 'utf8')); if (m && m.speech === false) speech = { none: true, dropped: (m.dropped || []).length, ...(m.noAudio ? { noAudio: true } : {}) }; } catch { /* bản cũ của transcribe.py: không có meta */ }
  // S27 M201: tự làm (manual) thì giữ nguyên cả clip, chỉ đổi sang 30 fps; cắt là việc người dùng chọn ở bước Dựng (Cắt chỗ thừa)
  onStep(speech || manual ? `Chuẩn bị video${more ? ` 1/${more.length + 1}` : ''} (giữ nguyên cả clip)` : 'Cắt khoảng lặng', more ? .05 : .45);
  rmSync(path.join(d, 'work/aroll.mp4'), { force: true }); // M54: không ghi đè tại chỗ (có thể là liên kết cứng của bản anh em)
  const vArgs = manual || speech || more ? [] : await voicedArgs(d, src); // S45 M352: mép đảo lời theo tiếng thật
  await run(PY, ['-I', '-X', 'utf8', S('cut.py'), src, path.join(d, 'work/words_raw.json'), path.join(d, 'work'), ...(manual ? ['--keep'] : vArgs)]);
  onStep(`Trích khung hình ${orient === 'horizontal' ? '16:9' : '9:16'}`, more ? .12 : .6);
  const [FW, FH] = orient === 'horizontal' ? [1280, 720] : [720, 1280];
  // stale frames from an interrupted earlier run would make the clip longer than the audio
  for (const f of fs.readdirSync(path.join(d, 'work/frames'))) if (f.endsWith('.jpg')) rmSync(path.join(d, 'work/frames', f));
  await run('ffmpeg', ['-v', 'error', '-y', '-i', path.join(d, 'work/aroll.mp4'), '-vf', `scale=${FW}:${FH}:force_original_aspect_ratio=increase,crop=${FW}:${FH}`, '-q:v', '3', path.join(d, 'work/frames/%05d.jpg')]);
  // timeline.face (bubble / PIP / hook anchor): find_face.py on a few frames; keep the default if no person is found.
  onStep('Tìm vị trí mặt', more ? .2 : .75);
  let face = orient === 'horizontal' ? { x: 640, y: 300 } : { x: 360, y: 520 };
  await run(PY, ['-I', '-X', 'utf8', S('find_face.py'), path.join(d, 'work/frames'), '--design', `${FW}x${FH}`], l => { try { const f = JSON.parse(l); if (f.x != null) face = f; } catch {} }).catch(() => {});
  // face over time for bubble / PIP (engine/vertical.js faceAt); none → the fixed face above
  const faceTr = await faceTrack(d, 'work/frames/%05d.jpg', { py: PY }).catch(() => null);
  if (more) { // chưa có lời: phụ đề có sau khi Ghép cảnh quay dựng track, bật ở bước Dựng → Thêm phụ đề lên video
    fs.writeFileSync(path.join(d, 'work/captions.json'), '[]');
    await importMedia(d, more, { run, onStep });
  } else {
    onStep('Tạo phụ đề', .85);
    const fix = projectFix({ dir: d }), keep = fixWords(fix); // M89: dictionary of the default brand kit
    await run(PY, ['-I', '-X', 'utf8', S('captions.py'), path.join(d, 'work/words.json'), path.join(d, 'work/captions.json'), '--max', '4', ...fixArgs(fix)]);
    const caps = JSON.parse(fs.readFileSync(path.join(d, 'work/captions.json'), 'utf8'));
    for (const c of caps) for (const w of c.words) { w.w = w.w.replace(/[.,!?]+$/, ''); if (!keep.has(w.w)) w.w = w.w.toLowerCase(); }
    fs.writeFileSync(path.join(d, 'work/captions.json'), JSON.stringify(caps, null, 1));
  }
  const dur = +(fs.readdirSync(path.join(d, 'work/frames')).length / 30).toFixed(2);
  const tl = {
    width: orient === 'horizontal' ? 1920 : 1080, height: orient === 'horizontal' ? 1080 : 1920, fps: 30, duration: +(dur + 2.5).toFixed(2),
    pack, _starter: { pack, title, dur: +(dur + 2.5).toFixed(2), ...(titleFromFile(title, src) ? { title_auto: true } : {}), ...(manual ? { manual: true } : {}), ...(more ? { takes: more.length + 1 } : {}) },
    aroll: { frames: 'work/frames/%05d.jpg' }, face, ...(faceTr ? { face_track: faceTr } : {}),
    // S41 M267: tự làm (manual) có lời thoại nhưng phụ đề chưa hiện trên video (caption_style 'none'); bước Dựng → "Thêm phụ đề lên
    // video" (26_tasks) bật lại kiểu caption_prev. Phụ đề là một bước người dùng chọn, sau khi đã ghép / cắt xong.
    caption_style: manual ? 'none' : 'slate', ...(manual ? { caption_prev: 'slate' } : {}), captions: 'work/captions.json', ...(speech ? { speech } : {}),
    scenes: [
      // slate's card / title positions are laid out for 720x1280; a 1280x720 design needs its own (else they spill off the bottom)
      // S16 M120: khung thẻ trên nền lưới chỉ thuộc gói slate; gói khác để a-roll tràn khung. Huy hiệu = logo thương hiệu (thêm ở dưới), không có thì không hiện
      ...(pack === 'slate' ? [{ type: 'frame_grid', t0: 0, t1: dur, badge: false, ...(orient === 'horizontal' ? { card: { x: 120, y: 70, w: 1040, h: 585, r: 8 } } : {}) }] : []),
      { type: 'title_card', t0: dur, t1: +(dur + 2.5).toFixed(2), question: 'Bạn thấy sao?', ...(orient === 'horizontal' ? { y: 210 } : {}) },
    ],
    audio: manual ? { ...defaultAudio(+(dur + 2.5).toFixed(2)), music: [] } : defaultAudio(+(dur + 2.5).toFixed(2)), // M201: nhạc là việc Thêm nhạc và SFX
  };
  // Brand kit chosen in the onboarding / "Video mới" dialog: applied here so the project does not ask for it again.
  if (kit) { const { brandFields } = await import('./batch.mjs'); tl.brand = { ...brandFields(kit, d), kit: kit.id }; }
  const grid = tl.scenes.find(s => s.type === 'frame_grid');
  if (grid && tl.brand?.logo) grid.badge = { icon: tl.brand.logo, ...(orient === 'horizontal' ? { x: 640 } : {}) };
  // Thẻ kết mặc định của engine là bản trình diễn ("SKILL AI EDIT VIDEO" + viên Claude): dùng tên / logo thương hiệu, không có thì để trống
  const end = tl.scenes.find(s => s.type === 'title_card');
  if (end) Object.assign(end, endCard(tl.brand, title));
  fs.writeFileSync(path.join(d, 'timeline.json'), JSON.stringify(tl, null, 1));
  // source.json (S12 mục 2.2): video gốc theo đường dẫn tương đối với Kho + dung lượng + sha256
  writeSource(d, ws || workspaceOfProject(d, tl), src, { size: fs.statSync(src).size, sha256: await sha });
  return d;
}

// ---------- CLI ----------
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(path.resolve(process.argv[1]))).href) {
  const args = process.argv.slice(2);
  const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const pos = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
  if (!pos[0]) { console.error('usage: node scripts/new_project.mjs <video> [project_dir] [--model large-v3-turbo] [--lang vi|auto] [--pack slate] [--title …] [--orient vertical|horizontal|auto]'); process.exit(2); }
  newProject({ video: pos[0], dir: pos[1], model: opt('--model', 'large-v3-turbo'), pack: opt('--pack', 'slate'), title: opt('--title', ''), orient: opt('--orient', 'vertical'), lang: opt('--lang'), brand: opt('--brand'), kho: !!opt('--brand') },
    { onStep: (s, p) => console.log(`@@ ${p.toFixed(2)} ${s}`) })
    .then(d => { console.log(`@@ 1.00 Xong`); console.log(JSON.stringify({ dir: d })); })
    .catch(e => { console.error('LỖI: ' + e.message + (e.log ? '\n' + e.log.slice(-600) : '')); process.exit(1); });
}
