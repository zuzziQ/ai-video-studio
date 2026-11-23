#!/usr/bin/env node
// S40 M260: xuất dự án Studio thành gói chuyển đổi cho After Effects (không ghi .aep):
//   node scripts/export_ae.mjs <timeline.json> [--out <thư mục>] [--no-bake] [--png]
// → <out>/<tên>_ae/ { build.jsx, assets/, manifest.json, captions.srt, README.txt }
// Chữ = text layer, hình = shape layer, nhóm grp = pre-comp, ảnh / clip = footage, âm thanh nhiều track giữ dB.
// Cảnh không dịch được dựng riêng bằng engine (Chrome headless) ra ProRes 4444 có alpha; máy thiếu prores_ks thì chuỗi PNG.
// Mặc định thư mục ra: <thư mục dự án>/out/. Spec: references/export-ae.md.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { rmSync } from './fs_rm.mjs';
import { mapTimeline, toSrt } from './export_ae_map.mjs';
import { buildJsx } from './export_ae_jsx.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(here, '..');
const AUDIO_EXT = ['.flac', '.wav', '.mp3', '.m4a', '.ogg'];

export function slug(s) {
  return String(s || 'du-an').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[^\w-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 60) || 'du-an';
}
const probeCache = new Map();
export function probe(abs) {
  if (probeCache.has(abs)) return probeCache.get(abs);
  let r = null;
  const p = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height,channels,sample_rate:format=duration', '-of', 'json', abs], { encoding: 'utf8' });
  if (p.status === 0) {
    try {
      const j = JSON.parse(p.stdout), v = (j.streams || []).find(s => s.codec_type === 'video'), as = (j.streams || []).find(s => s.codec_type === 'audio'), a = !!as;
      r = { w: v?.width || 0, h: v?.height || 0, dur: +j.format?.duration || 0, hasVideo: !!v && !/\.(png|jpe?g|webp|gif|bmp)$/i.test(abs), hasAudio: a, channels: as?.channels || 0, rate: +as?.sample_rate || 0 };
    } catch { r = null; }
  }
  probeCache.set(abs, r);
  return r;
}
const fmtSeq = (pat, n) => pat.replace(/%0?(\d*)d/, (_, w) => String(n).padStart(+w || 0, '0'));
function ffmpeg(args, stdin) {
  return new Promise((ok, bad) => {
    const p = spawn('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: [stdin ? 'pipe' : 'ignore', 'ignore', 'inherit'] });
    p.on('error', bad); p.on('close', c => (c ? bad(new Error(`ffmpeg exit ${c}`)) : ok()));
    if (stdin) stdin(p.stdin);
  });
}
// tham số ffmpeg đưa audio của file về stereo 48 kHz (giữ hình, giữ đuôi file), hoặc null khi đã đúng / không có tiếng
const A_CODEC = { '.mp3': ['libmp3lame', '-b:a', '320k'], '.wav': ['pcm_s16le'], '.flac': ['flac'], '.ogg': ['libvorbis', '-q:a', '8'] };
export function audioNormArgs(file, info) {
  if (!info?.hasAudio || (info.channels === 2 && info.rate === 48000)) return null;
  const ext = path.extname(file).toLowerCase(), ac = A_CODEC[ext] || ['aac', '-b:a', '256k'];
  return ['-map', '0', '-c:v', 'copy', '-c:a', ...ac, '-ac', '2', '-ar', '48000'];
}
export const hasProres = () => { const p = spawnSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' }); return p.status === 0 && /prores_ks/.test(p.stdout); };

// env cho mapTimeline: đường dẫn trong timeline tính từ thư mục dự án; nhạc / sfx thư viện ở assets/ của repo
export function makeEnv(tlDir, tl) {
  const abs = p => (path.isAbsolute(p) ? p : path.resolve(tlDir, p));
  const A = tl.audio || {};
  const findLib = (kind, name) => {
    if (!name) return null;
    const dirs = [kind === 'music' && A.music_dir ? abs(A.music_dir) : null, kind === 'sfx' && A.sfx_dir ? abs(A.sfx_dir) : null, path.join(ROOT, 'assets', kind)].filter(Boolean);
    for (const d of dirs) for (const e of AUDIO_EXT) { const f = path.join(d, name + e); if (fs.existsSync(f)) return f; }
    return null;
  };
  return {
    abs,
    exists: p => typeof p === 'string' && !/^[a-z]+:\/\//i.test(p) && fs.existsSync(abs(p)),
    seqExists: pat => typeof pat === 'string' && fs.existsSync(abs(fmtSeq(pat, 1))),
    hasVideo: p => typeof p === 'string' && fs.existsSync(abs(p)) && !!probe(abs(p))?.hasVideo,
    probe: p => { if (typeof p !== 'string') return null; if (/%0?\d*d/.test(p)) return probe(abs(fmtSeq(p, 1))); return fs.existsSync(abs(p)) ? probe(abs(p)) : null; },
    findLib,
  };
}

// chép / mã hoá footage vào assets/ (chuỗi ảnh → mp4 H.264 để AE nhập một file)
export async function stageFootage(desc, env, outDir, log) {
  for (const f of desc.footage) {
    const dst = path.join(outDir, f.file);
    if (fs.existsSync(dst)) continue; // gói dùng chung assets/ (After Effects + Premiere): file đã có thì giữ
    if (f.kind === 'seq') {
      log(`mã hoá chuỗi ảnh ${f.src} → ${f.file}`);
      await ffmpeg(['-framerate', String(f.fps || desc.fps), '-start_number', '1', '-i', env.abs(f.src), '-c:v', 'libx264', '-crf', '14', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', dst]);
    } else if (fs.existsSync(env.abs(f.src))) {
      // Premiere đòi số kênh của file khớp lúc tạo clip (mono → "different channel type"): audio đưa về stereo 48 kHz, hình giữ nguyên
      const na = audioNormArgs(f.file, f.kind === 'image' ? null : probe(env.abs(f.src)));
      if (na) { log(`chuẩn hoá audio ${f.file} → stereo 48 kHz`); await ffmpeg(['-i', env.abs(f.src), ...na, dst]); }
      else fs.copyFileSync(env.abs(f.src), dst);
    }
    else log(`thiếu file ${f.src}`);
  }
}

// dựng riêng từng cảnh bằng engine, nền trong suốt → ProRes 4444 (alpha) hoặc chuỗi PNG
export async function renderBakes(desc, tl, tlDir, outDir, { png, log }) {
  if (!desc.bakes.length) return;
  const { default: puppeteer } = await import('puppeteer-core');
  const { findChrome } = await import('./platform.mjs');
  const { interceptCdn } = await import('./net_cache.mjs');
  const { launchChrome, BACKGROUND_FLAGS } = await import('./render_hw.mjs');
  const W = desc.w, H = desc.h, fps = desc.fps, prores = !png && hasProres();
  const { browser } = await launchChrome(puppeteer, { executablePath: findChrome(), extra: BACKGROUND_FLAGS, quiet: true });
  try {
    const page = (await browser.pages())[0] || await browser.newPage();
    await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
    page.on('console', m => { if (m.type() === 'error') log(`[page] ${m.text()}`); });
    await interceptCdn(page);
    await page.goto(pathToFileURL(path.join(ROOT, 'engine', 'index.html')).href, { waitUntil: 'networkidle0' });
    // chỉ vẽ cảnh: không clip, không phụ đề, không mặt nạ burn-in; nền trong suốt
    await page.evaluate(() => {
      window.arollImg = () => ''; window.captionHTML = () => ''; window.burnMask = () => '';
      const st = document.createElement('style');
      st.textContent = 'html,body,#stage{background:transparent!important}';
      document.head.appendChild(st);
    });
    const cdp = await page.createCDPSession();
    await cdp.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    const base = pathToFileURL(tlDir).href + '/';
    for (const b of desc.bakes) {
      const list = (b.scenes || [b.scene]).map(i => ({ ...tl.scenes[i] })), s = list[0];
      const one = { ...tl, base, scenes: list, clips: [], aroll: undefined, captions: [], fx: [], efx: [], burnin: undefined, captionsHide: [] };
      await page.evaluate(t => window.init(t), one);
      const n = Math.max(1, Math.round((b.t1 - b.t0) * fps));
      log(`bake ${b.id} cảnh #${b.scene + 1} ${list.length > 1 ? `nhóm ${list.length} phần` : s.type} (${n} khung, ${prores ? 'ProRes 4444' : 'PNG'})`);
      const shot = async i => {
        await page.evaluate(x => window.renderFrame(x), b.t0 + i / fps);
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false });
        return Buffer.from(data, 'base64');
      };
      if (prores) {
        const file = path.join(outDir, b.file);
        await ffmpeg(['-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-', '-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', '-alpha_bits', '16', '-vendor', 'apl0', file], async stdin => {
          try { for (let i = 0; i < n; i++) { const buf = await shot(i); if (!stdin.write(buf)) await new Promise(r => stdin.once('drain', r)); } } finally { stdin.end(); }
        });
      } else {
        const dir = path.join(outDir, 'assets', b.id);
        fs.mkdirSync(dir, { recursive: true });
        for (let i = 0; i < n; i++) fs.writeFileSync(path.join(dir, `${String(i + 1).padStart(5, '0')}.png`), await shot(i));
        b.file = `assets/${b.id}/00001.png`; b.sequence = true;
      }
    }
  } finally { await browser.close(); }
}

const README = (desc, name, baked, prores) => `AI Video Studio -> After Effects: ${name}
(Dua tren AI Video Studio cua Nguyen Tat Kiem)

Cach mo
1. Mo After Effects (CC 2019 tro len), tao project moi hoac mo project co san.
2. File > Scripts > Run Script File... chon build.jsx trong thu muc nay.
   Giu nguyen thu muc assets/ canh build.jsx.
3. Script tao thu muc "${slugAscii(name)}" trong Project, comp chinh mo san trong Timeline.

Comp ${desc.w}x${desc.h} @ ${desc.fps} fps, dai ${desc.dur} s.
- Chu = text layer sua duoc, hinh = shape layer, nhom grp = pre-comp, anh / clip = footage.
- Hoat anh vao / ra / lap lay mau tu engine thanh keyframe (bo diem thang hang).
- ${baked} canh khong dich duoc dung san bang engine: ${prores ? 'ProRes 4444 co alpha (.mov)' : 'chuoi PNG co alpha'} trong assets/.
- Am thanh: nhac, sfx, track giu dB (Audio Levels); "Ban mix engine" la lop tham chieu da tat.
- Phu de: text layer trong pre-comp "Phu de" + captions.srt.
- manifest.json: tung phan native / approx (gan dung) / baked / skip kem ly do.

Font: cai cac font Google o manifest.json (fonts) truoc khi chay de chu dung kieu.
Chua kiem tren After Effects that o ban thu nay: xem manifest.json va bao lai phan lech.
`;
const slugAscii = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').replace(/[^\x20-\x7e]/g, '');

export async function exportAe(tlPath, o = {}) {
  const log = o.log || (m => console.error(`[export_ae] ${m}`));
  const tlAbs = path.resolve(tlPath), tlDir = path.dirname(tlAbs), tl = JSON.parse(fs.readFileSync(tlAbs, 'utf8'));
  let captions = tl.captions;
  if (typeof captions === 'string') { const f = path.resolve(tlDir, captions); captions = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : []; }
  const name = tl.title || path.basename(tlDir), env = makeEnv(tlDir, tl);
  const desc = mapTimeline(tl, { captions, css: fs.readFileSync(path.join(ROOT, 'engine', 'style.css'), 'utf8'), env, name });
  desc.name = name;
  const outDir = path.join(o.out ? path.resolve(o.out) : path.join(tlDir, 'out'), `${slug(path.basename(tlDir))}_ae`);
  rmSync(outDir, { recursive: true, force: true }); // fs_rm: Windows bỏ qua đường dẫn có dấu với fs.rmSync
  fs.mkdirSync(path.join(outDir, 'assets'), { recursive: true });
  await stageFootage(desc, env, outDir, log);
  const prores = !o.png && hasProres();
  if (o.bake === false) { for (const b of desc.bakes) b.file = null; log(`--no-bake: bỏ ${desc.bakes.length} cảnh baked`); }
  else await renderBakes(desc, tl, tlDir, outDir, { png: o.png, log });
  const fonts = new Map();
  const walk = L => { if (L.font) fonts.set(L.font.ps, L.font.family); };
  for (const c of desc.comps) c.layers.forEach(walk);
  fs.writeFileSync(path.join(outDir, 'build.jsx'), buildJsx(desc));
  fs.writeFileSync(path.join(outDir, 'captions.srt'), toSrt(captions));
  const count = m => desc.manifest.filter(x => x.mode === m).length;
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify({
    tool: 'AI Video Studio export_ae', version: 1, created: new Date().toISOString(), timeline: tlAbs, comp: { w: desc.w, h: desc.h, fps: desc.fps, dur: desc.dur, design: desc.design },
    summary: { native: count('native'), approx: count('approx'), baked: count('baked'), skip: count('skip'), comps: desc.comps.length, footage: desc.footage.length },
    bake_codec: o.bake === false ? null : prores ? 'prores_4444_alpha' : 'png_sequence',
    fonts: [...fonts].map(([ps, family]) => ({ family, postscript: ps })), parts: desc.manifest,
    bakes: desc.bakes.map(b => ({ id: b.id, scene: b.scene + 1, t0: b.t0, t1: b.t1, reason: b.reason, file: b.file })),
    untested: 'Chưa mở thử trên After Effects thật ở bản thử này.',
  }, null, 2));
  fs.writeFileSync(path.join(outDir, 'README.txt'), README(desc, name, desc.bakes.length, prores));
  log(`xong → ${outDir} (${count('native')} native, ${count('approx')} gần đúng, ${count('baked')} baked, ${count('skip')} bỏ)`);
  return { outDir, desc };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), opt = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  if (!a[0] || a[0].startsWith('--')) { console.error('dùng: node scripts/export_ae.mjs <timeline.json> [--out dir] [--no-bake] [--png]'); process.exit(2); }
  exportAe(a[0], { out: opt('--out'), bake: !a.includes('--no-bake'), png: a.includes('--png') }).catch(e => { console.error(e.stack || e); process.exit(1); });
}
