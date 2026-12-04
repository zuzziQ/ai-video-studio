// Render timeline.json through engine/index.html with headless Chrome, pipe JPEG frames into ffmpeg.
// usage: node render.mjs <timeline.json> <out.mp4> [--from 0] [--to 10] [--still 12.5 still.jpg] [--audio mix.wav]
//                        [--workers N] [--fast] [--preset P] [--profile tiet-kiem|can-bang|toc-do|chat-luong|tuy-chinh]
// --profile:   profile hiệu năng (M64, scripts/perf_profile.mjs); mặc định theo $AVS_HOME/config.json (can-bang). Một lượt
//              render chờ chỗ trống (tối đa perf.slots trên cả máy, in "Đang chờ lượt render khác…"), ghi perf_log.jsonl.
// --workers N: N Chrome pages render contiguous chunks in parallel into temp segments, joined losslessly
//              (concat -c copy), audio muxed once at the end. Default min(4, physical cores-2), 3 above 1080p
//              (render_hw.mjs renderPlan). --workers 1 = serial.
// --fast:      ffmpeg -preset veryfast for a serial render too (parallel segments already use veryfast).
// --preset P:  x264 preset for every encode (e.g. medium to get the old parallel output back); x264 only, a hardware
//              encoder (M52) keeps its own settings.
// Chrome draws with the GPU when there is one (render_hw.mjs launchChrome); AVS_RENDER_GPU=0 forces SwiftShader.
// Video is H.264 from NVENC/QSV/VideoToolbox when ffmpeg can open it, else libx264 (M52); AVS_ENCODER=x264 forces libx264.
import fs from 'node:fs';
import { rmSync } from './fs_rm.mjs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { findChrome } from './platform.mjs';
import { interceptCdn } from './net_cache.mjs';
import { launchChrome, renderPlan, segmentRanges, pickEncoder, encoderArgs, encoderLabel, BACKGROUND_FLAGS } from './render_hw.mjs';
import { ensureWiped } from './bake_job.mjs';
import { resolvePerf, lowerPriority, acquireRenderSlot, appendPerfLog } from './perf_profile.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const [tlPath, outPath] = args;
const here = path.dirname(fileURLToPath(import.meta.url));
const tlDir = path.dirname(path.resolve(tlPath));
const tl = JSON.parse(fs.readFileSync(tlPath, 'utf8'));
tl.base = pathToFileURL(tlDir).href + '/';
if (typeof tl.captions === 'string') tl.captions = JSON.parse(fs.readFileSync(path.resolve(tlDir, tl.captions), 'utf8'));
const W = tl.width || 1280, H = tl.height || 720, fps = tl.fps || 30;
if (tl.aroll && !tl.aroll.count) tl.aroll.count = fs.readdirSync(path.resolve(tlDir, path.dirname(tl.aroll.frames))).filter(f => f.endsWith('.jpg')).length;

const CHROME = findChrome();

const browsers = [];
let chrome = '';
const engineUrl = pathToFileURL(path.join(here, '..', 'engine', 'index.html')).href;
// JPEG frame size from the SOF0/SOF2 marker (sanity check: a background tab can capture a wrong-sized surface).
const jpegSize = b => { for (let i = 2; i < b.length - 9;) { if (b[i] !== 0xff) return null; const m = b[i + 1]; if (m === 0xc0 || m === 0xc2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + b.readUInt16BE(i + 2); } return null; };
// One Chrome per worker, using its initial (foreground) tab: parallel tabs in one browser capture wrong-sized surfaces.
async function openPage() {
  const { browser, mode } = await launchChrome(puppeteer, { executablePath: CHROME, extra: BACKGROUND_FLAGS });
  chrome = mode;
  browsers.push(browser);
  const page = (await browser.pages())[0] || await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warn') console.error('[page]', m.text()); });
  await interceptCdn(page); // emoji/icons/fonts from the shared disk cache, not once per worker
  await page.goto(engineUrl, { waitUntil: 'networkidle0' });
  await page.evaluate(t => window.init(t), tl);
  const cdp = await page.createCDPSession();
  let fast = true;
  const shot = async (t, quality = 93) => {
    await page.evaluate(x => window.renderFrame(x), t);
    if (fast) {
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality, optimizeForSpeed: true, captureBeyondViewport: false, fromSurface: true });
      const buf = Buffer.from(data, 'base64'), sz = jpegSize(buf);
      if (sz && sz[0] === W && sz[1] === H) return buf;
      fast = false; console.error(`[render] CDP capture ${sz} ≠ ${W}x${H}, dùng page.screenshot`);
    }
    return page.screenshot({ type: 'jpeg', quality });
  };
  return { browser, page, shot };
}
const ffmpeg = (argv) => new Promise((ok, bad) => {
  const p = spawn('ffmpeg', ['-v', 'error', '-y', ...argv], { stdio: ['ignore', 'inherit', 'inherit'] });
  p.on('close', c => c ? bad(new Error(`ffmpeg exit ${c}`)) : ok());
});

const still = opt('--still');
if (still) {
  const { shot } = await openPage();
  fs.writeFileSync(args[args.indexOf('--still') + 2] || outPath, await shot(+still, 92));
  await Promise.all(browsers.map(b => b.close()));
  process.exit(0);
}

const t0 = +opt('--from', 0), t1 = +opt('--to', tl.duration);
const n = Math.round((t1 - t0) * fps);
// Audio: --audio, else tl.audio.mix, else the default mix_audio.py output (work/mix.wav) when it exists.
const defMix = path.resolve(tlDir, tl.audio?.mix || 'work/mix.wav');
const audio = opt('--audio', tl.audio && fs.existsSync(defMix) ? defMix : null);
// M64: profile hiệu năng (perf_profile.mjs). Cờ CLI > biến môi trường > profile; can-bang = hành vi tự động như trước.
const perf = resolvePerf({ profile: opt('--profile'), job: { kind: 'render', cli: { workers: opt('--workers'), preset: opt('--preset'), fast: args.includes('--fast') } } });
lowerPriority(process.pid, perf.priority); // tiet-kiem: Chrome + ffmpeg mở sau đây thừa hưởng BelowNormal
// Tối đa perf.slots lượt render cùng lúc trên cả máy (Studio, hàng đợi, CLI); chỗ tự nhả khi thoát. Xin chỗ trước rồi mới
// đo RAM: lúc đang chờ thì lượt kia còn chiếm RAM.
const slot = await acquireRenderSlot({ slots: perf.slots, info: { W, H, frames: n }, onWait: () => process.stdout.write('Đang chờ lượt render khác…\n') });
// Xoá chữ / logo chưa xử lý xong thì xử lý nốt; không được thì dừng, không xuất video còn chữ cũ (references/wipe.md)
try { await ensureWiped(tlDir, tl); } catch (e) { console.error('LỖI: ' + e.message); process.exit(1); }
// RAM chỉ hạ worker tự động/của profile, không hạ --workers gõ tay; macOS: os.freemem() bỏ qua bộ nhớ cache nên không dùng.
const freeGB = perf.from.workers === 'cli' || process.platform === 'darwin' ? null : os.freemem() / 2 ** 30;
const { workers, threads, preset, ramCap } = renderPlan({ W, H, n, fps, workers: perf.workers, preset: perf.preset, freeMemGB: freeGB });
if (ramCap) console.error(`[render] RAM trống ${freeGB.toFixed(1)} GB: hạ ${ramCap} → ${workers} worker`);
// M52: NVENC/QSV/VideoToolbox when this machine's ffmpeg can open it (render_hw.mjs pickEncoder), else libx264 at `preset`.
const enc = pickEncoder({ use: workers > 1 ? 'segment' : 'final', env: { ...process.env, AVS_ENCODER: perf.encoder } });
const venc = [...encoderArgs(enc.kind, { preset, crf: 17, threads }), '-r', String(fps)];

const started = Date.now();
let done = 0, lastShown = -1;
const tick = () => {
  done++;
  const sec = Math.floor(done / (fps * 2));
  if (sec !== lastShown) { lastShown = sec; process.stdout.write(`\r${(t0 + done / fps).toFixed(1)}s / ${t1}s  (${((Date.now() - started) / 1000).toFixed(0)}s elapsed)`); }
};

// Abort (failed worker, or SIGTERM from the studio's cancel): stop every Chrome + ffmpeg, drop temp segments.
const procs = []; let tmp = null;
// M365: dọn thư mục tạm không bao giờ ném lỗi. Windows: ffmpeg vừa bị kill / vừa thoát, hay Defender đang quét seg*.mp4, còn giữ file
// → EPERM / EBUSY; ném ở đây thì che mất lỗi thật của worker và làm hỏng cả lượt xuất đã ra file. Thử lại (retries) khi còn thời gian;
// còn sót thì hàng đợi dọn .render_* sau job hỏng (queue.mjs) và lần xuất sau trong cùng thư mục dọn nốt (sweepOld).
const dropTmp = (retries = 0, quiet = false) => {
  if (!tmp) return;
  try { rmSync(tmp, { recursive: true, force: true, maxRetries: retries, retryDelay: 200 }); tmp = null; }
  catch (e) { if (!quiet) console.error(`[render] chưa xoá được thư mục tạm ${path.basename(tmp)} (${e.code || e.message}), để lần sau dọn`); }
};
const abort = () => { for (const p of procs) p.kill('SIGKILL'); for (const b of browsers) b.process()?.kill('SIGKILL'); dropTmp(0, true); }; // tiến trình vừa bị kill còn giữ file: lần dọn sau (finally) thử lại
for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(sig, () => { abort(); process.exit(130); });
// The studio server died (app quit): progress writes hit a closed pipe — clean up instead of leaving Chrome running.
for (const s of [process.stdout, process.stderr]) s.on('error', () => { abort(); process.exit(1); });

// One worker: frames [a, b) -> ffmpeg (segment file, or the final mp4 when serial).
async function renderRange(a, b, file, withAudio) {
  const { browser, shot } = await openPage();
  lowerPriority(browser.process()?.pid, perf.priority);
  const ff = spawn('ffmpeg', [
    '-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    ...(withAudio ? ['-ss', String(t0), '-t', String(t1 - t0), '-i', audio] : []),
    '-map', '0:v', ...(withAudio ? ['-map', '1:a', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest'] : []),
    ...venc, ...(file === outPath ? ['-movflags', '+faststart'] : ['-video_track_timescale', String(fps * 512)]), file,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });
  procs.push(ff);
  lowerPriority(ff.pid, perf.priority);
  // M365: ffmpeg chết giữa chừng (bị kill, hết đĩa) → ghi stdin báo EOF / EPIPE; không bắt thì Node sập "Unhandled 'error' event",
  // bỏ qua mọi bước dọn và Studio chỉ thấy "node lỗi (mã 1)". Bắt lỗi ghi, chờ `closed` để ném lỗi có mã thoát của ffmpeg.
  let pipeErr = null;
  ff.stdin.on('error', e => { pipeErr = e; });
  const closed = new Promise((ok, bad) => ff.on('close', (c, sig) => c === 0 ? ok() : bad(new Error(`ffmpeg của worker dừng (${sig || 'mã ' + c})`))));
  closed.catch(() => {}); // vòng dưới có thể ném trước khi tới `await closed`
  for (let i = a; i < b; i++) {
    const buf = await shot(t0 + i / fps);
    if (pipeErr) { await closed; throw pipeErr; }
    if (!ff.stdin.write(buf)) await Promise.race([new Promise(r => ff.stdin.once('drain', r)), closed]);
    if (pipeErr) { await closed; throw pipeErr; }
    tick();
  }
  ff.stdin.end();
  await closed;
  await browser.close();
}

// .render_* cũ (tạm còn sót của lượt trước, quá 1 giờ: không phải của lượt đang chạy song song) trong thư mục xuất
const sweepOld = dir => { try { for (const f of fs.readdirSync(dir)) if (f.startsWith('.render_')) { const p = path.join(dir, f); if (Date.now() - fs.statSync(p).mtimeMs > 3600e3) rmSync(p, { recursive: true, force: true }); } } catch {} };
try {
if (workers === 1) {
  await renderRange(0, n, outPath, !!audio);
} else {
  sweepOld(path.dirname(path.resolve(outPath)));
  tmp = fs.mkdtempSync(path.join(path.dirname(path.resolve(outPath)), '.render_'));
  try {
    const segs = segmentRanges(n, workers, fps).map(([a, b], w) => ({ a, b, file: path.join(tmp, `seg${w}.mp4`) })); // M69: µs-exact lengths
    await Promise.all(segs.map(s => renderRange(s.a, s.b, s.file, false))).catch(e => { abort(); throw e; });
    fs.writeFileSync(path.join(tmp, 'list.txt'), segs.map(s => `file '${s.file.replace(/'/g, "'\\''")}'`).join('\n'));
    await ffmpeg([
      '-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'list.txt'),
      ...(audio ? ['-ss', String(t0), '-t', String(t1 - t0), '-i', audio] : []),
      '-map', '0:v', '-c:v', 'copy', ...(audio ? ['-map', '1:a', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest'] : []),
      '-movflags', '+faststart', outPath,
    ]);
  } finally { dropTmp(10); }
}
} catch (e) { // lỗi thật của worker / ffmpeg: in dòng LỖI cho Studio (server.mjs run()) thay vì "node lỗi (mã 1)"
  abort();
  process.stderr.write('LỖI: Xuất video hỏng: ' + String(e?.message || e).replace(/\s+/g, ' ').slice(0, 300) + '\n', () => process.exit(1));
  await new Promise(() => {}); // chờ stderr ghi xong (pipe trên Windows ghi bất đồng bộ) rồi mới thoát
}
process.stdout.write(`\r${t1.toFixed(1)}s / ${t1}s  (${((Date.now() - started) / 1000).toFixed(0)}s elapsed)`);
slot.release();
// M64: một dòng số đo mỗi lượt vào $AVS_HOME/perf_log.jsonl (không chặn lượt render khi ghi lỗi).
const sec = +((Date.now() - started) / 1000).toFixed(1);
try { appendPerfLog({ profile: perf.profile, W, H, frames: n, workers, encoder: encoderLabel(enc.kind, preset), chrome, sec, fps: +(n / Math.max(sec, 0.1)).toFixed(1), waited_s: slot.waited_s }); } catch (e) { console.error('[perf] không ghi được perf_log:', e.message); }
// Explicit exit: a leftover puppeteer handle can otherwise keep node alive ~20 s after the file is written.
process.stdout.write(`\ndone -> ${outPath}  (${n} frames, ${workers} worker${workers > 1 ? 's' : ''}, ${chrome}, ${encoderLabel(enc.kind, preset)}, ${(n / process.uptime()).toFixed(1)} fps, ${process.uptime().toFixed(1)}s)\n`, () => process.exit(0));
