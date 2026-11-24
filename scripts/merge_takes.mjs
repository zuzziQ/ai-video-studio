// S41 M266 · Ghép cảnh quay (docs/plans/S41-gon-ro-de-dung.md mục M266). Job nền `merge_takes` (scripts/queue.mjs) chạy file này
// với thư mục dự án; Studio (studio/routes/93_mergetakes.mjs) ghi danh sách video vào .studio/merge/input.json trước khi xếp việc.
//   Mỗi video: lời đã chép (cache .studio/takes/<hash>.json dùng chung với script_takes; lời của Video mới lấy từ phụ đề khi track
//   chưa cắt; thiếu thì chép bằng transcribe.py), giờ quay (ffprobe creation_time), tên file, khung đầu / cuối (ảnh bìa trên bảng).
//   Có kịch bản: căn lời từng video với các đoạn (alignTakes của script_takes.mjs) → scriptPos. Rồi kế hoạch không AI
//   (studio/features/93_mergetakes.core.js: heuristic) và, trừ khi --no-ai, hỏi Claude thứ tự + lý do, nhóm take nói lại, đoạn cắt;
//   kết quả parse phòng vệ (fromClaude, robust-llm), Claude lỗi thì giữ kế hoạch không AI kèm aiError.
//   Ghi .studio/merge/plan.json { version, at, mode, by, rows, groups, videos (kèm lời), insert?, aiError? }. Studio dựng (một bước hoàn tác).
//   node scripts/merge_takes.mjs <thư mục dự án> [--no-ai] [--model small|medium|large-v3-turbo|large-v3]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readScript } from './script_doc.mjs';
import { workspaceOfProject } from './workspace.mjs';
import { alignTakes, MIN_RATIO, takeHash } from './script_takes.mjs';
import { askJSON } from './llm.mjs';
import { pyBin } from './platform.mjs';
import { rmSync } from './fs_rm.mjs';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const Core = createRequire(import.meta.url)('../studio/features/93_mergetakes.core.js');
export const SC = createRequire(import.meta.url)('../studio/features/93_scriptcut.core.js'); // S41 M274: Dựng theo kịch bản
const r2 = v => Math.round(v * 100) / 100;
const rd = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const wr = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); const t = `${f}.${process.pid}.tmp`; fs.writeFileSync(t, JSON.stringify(o, null, 1)); fs.renameSync(t, f); };
export const mergeDir = dir => path.join(dir, '.studio', 'merge');
export const inputFile = dir => path.join(mergeDir(dir), 'input.json');
export const planFile = dir => path.join(mergeDir(dir), 'plan.json');
export const readPlan = dir => rd(planFile(dir));
const VID = /\.(mp4|mov|m4v|webm|mkv)$/i;
const frameOf = (seq, n) => String(seq).replace(/%0(\d)d/, (_, w) => String(n).padStart(+w, '0'));
/**
 * S41 M279: file do app sinh ra (bản xuất out/, .studio/, work/) không làm nguồn Ghép cảnh quay; riêng work/aroll.mp4 = A-roll của
 * video gốc dự án (audio.voice, có source.json) vẫn là nguồn.
 */
export const appMade = (file, tl, hasSource) => { const f = String(file || '').replace(/\\/g, '/').replace(/^\.\//, ''); if (!f) return false; if (hasSource && f === tl?.audio?.voice) return false; return /^(?:work|out|exports?|renders?|\.studio)\//i.test(f) || /(?:^|\/)\.studio\//.test(f); };

/**
 * Video của dự án cho bảng Ghép cảnh quay: nguồn có tiếng khác nhau trên track chính (theo thứ tự), rồi video trong media/ đã tách
 * khung (Media › Dự án này, /api/upload). Trả [{ id v1…, name, file, seq, dur, thumb, thumbEnd, onTrack }]. Không gồm clip ẩn.
 */
export function listVideos(dir, tl) {
  const out = [], seen = new Set();
  const add = (v) => { if (!v.seq?.seq || seen.has(v.seq.seq)) return; seen.add(v.seq.seq); out.push({ id: 'v' + (out.length + 1), ...v }); };
  const src = rd(path.join(dir, 'source.json')), main = src?.name || null;
  let orig = typeof src?.abs === 'string' ? src.abs : null; // giờ quay của Video mới: đọc ở file gốc (work/aroll.mp4 đã mất metadata)
  if (!orig && src?.video) try { orig = path.resolve(workspaceOfProject(dir, tl).root, ...String(src.video).split('/')); } catch { /* ngoài Kho */ }
  let clips = tl?.clips || [];
  if (!clips.length && tl?.aroll?.frames) { // Video mới chưa mở trong Studio: một đoạn A-roll, chưa đổi sang TL.clips (clips.js migrateClips)
    let n = 0; try { n = fs.readdirSync(path.join(dir, path.dirname(tl.aroll.frames))).filter(x => x.endsWith('.jpg')).length; } catch { /* thiếu khung */ }
    if (n) clips = [{ src: { seq: tl.aroll.frames, fps: +tl.fps || 30, count: n }, audio: tl.audio?.voice || null, in: 0, out: n / (+tl.fps || 30) }];
  }
  for (const c of clips) {
    if (c.hidden || !c.src || typeof c.src !== 'object' || !c.src.seq || c.hold != null) continue;
    const file = typeof c.audio === 'string' ? c.audio : null, n = +c.src.count || 0, fps = +c.src.fps || 30;
    if (appMade(file, tl, !!main)) continue;
    const name = file && file === tl?.audio?.voice && main ? main : c._mt ? path.basename(c._mt) : file && /^media\//.test(file) ? path.basename(file) : main || (file ? path.basename(file) : 'video gốc');
    const probe = file && file === tl?.audio?.voice && orig && fs.existsSync(orig) ? orig : null;
    add({ name, file, seq: { seq: c.src.seq, fps, count: n }, dur: r2(n / fps), thumb: frameOf(c.src.seq, 1), thumbEnd: frameOf(c.src.seq, Math.max(1, n)), onTrack: true, ...(probe ? { probe } : {}) });
  }
  const md = path.join(dir, 'media');
  let files = []; try { files = fs.readdirSync(md).filter(f => !f.startsWith('.') && VID.test(f)).sort((a, b) => Core.natCmp(a, b)); } catch { /* chưa có media */ }
  for (const f of files) {
    const fr = `media/${f.replace(/\.\w+$/, '')}_frames`; let n = 0;
    try { n = fs.readdirSync(path.join(dir, fr)).filter(x => x.endsWith('.jpg')).length; } catch { continue; } // chưa tách khung xong
    if (!n) continue;
    add({ name: f, file: `media/${f}`, seq: { seq: `${fr}/%05d.jpg`, fps: 30, count: n }, dur: r2(n / 30), thumb: `${fr}/00001.jpg`, thumbEnd: frameOf(`${fr}/%05d.jpg`, n), onTrack: false });
  }
  return out;
}

/** S41 M277: đoạn có tiếng của video ([[a, b]] giây): ffmpeg giải mã mono 8 kHz vào bộ nhớ, RMS cửa sổ 10 ms → dB → SC.voicedFromDb. Lỗi → null. */
const voicedOf = abs => new Promise(ok => execFile('ffmpeg', ['-v', 'error', '-i', abs, '-vn', '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], { encoding: 'buffer', maxBuffer: 512 * 1024 * 1024, timeout: 300000, windowsHide: true }, (e, out) => {
  if (e || !out || out.length < 1600) return ok(null);
  const n = Math.floor(out.length / 160), db = new Float64Array(n); // 80 mẫu × 2 byte = 10 ms
  for (let i = 0; i < n; i++) { let sum = 0; for (let k = 0; k < 80; k++) { const x = out.readInt16LE(i * 160 + k * 2) / 32768; sum += x * x; } db[i] = 20 * Math.log10(Math.sqrt(sum / 80) + 1e-9); }
  ok({ voiced: SC.voicedFromDb(db, 0.01), env: SC.envOf(db, 0.01) });
}));
/**
 * S41 M280: chữ ký ảnh của video = 3 khung (đầu sau 0,5 s, giữa, cuối trước 0,5 s) thu 8×8 xám → hex 128 ký tự mỗi khung, đọc từ
 * chuỗi khung seq có sẵn (không giải mã video). Lõi so bằng tương quan (SC.sigSim) để nhận video trùng cảnh. Lỗi → null.
 */
export async function sigOf(dir, seq) {
  const n = +seq?.count || 0; if (!seq?.seq || n < 1) return null;
  const one = k => new Promise(ok => execFile('ffmpeg', ['-v', 'error', '-i', path.resolve(dir, frameOf(seq.seq, k)), '-vf', 'scale=8:8:flags=area,format=gray', '-f', 'rawvideo', '-'], { encoding: 'buffer', timeout: 15000, windowsHide: true }, (e, out) => ok(e || !out || out.length !== 64 ? null : out.toString('hex'))));
  const at = [Math.min(n, 15), Math.max(1, Math.round(n / 2)), Math.max(1, n - 15)], S = await Promise.all(at.map(one));
  return S.every(Boolean) ? S : null;
}
const ffprobe = abs => new Promise(ok => execFile('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:format_tags=creation_time:stream_tags=creation_time', '-of', 'json', abs], { encoding: 'utf8', timeout: 15000, windowsHide: true }, (e, out) => ok(e ? null : out)));
/** ffprobe (bất đồng bộ: route gọi trong request không chặn server): giờ quay (creation_time, ISO) + độ dài; cache .studio/merge/probe.json theo đường dẫn + cỡ + mtime. */
export async function probeAll(dir, videos) {
  const cf = path.join(mergeDir(dir), 'probe.json'), cache = rd(cf, {}) || {}; let dirty = false;
  const res = await Promise.all(videos.map(async v => {
    if (!v.file && !v.probe) return { shot: null };
    const abs = v.probe || path.resolve(dir, v.file); let st; try { st = fs.statSync(abs); } catch { return { shot: null }; }
    const key = `${v.probe || v.file}|${st.size}|${Math.round(st.mtimeMs)}`;
    if (cache[key]) return cache[key];
    let shot = null, dur = null;
    try {
      const j = JSON.parse(await ffprobe(abs));
      const t = j.format?.tags?.creation_time || (j.streams || []).map(s => s.tags?.creation_time).find(Boolean) || null;
      shot = t && Number.isFinite(Date.parse(t)) && !/^1970|^1904/.test(t) ? new Date(Date.parse(t)).toISOString() : null; // 1904/1970 = máy quay chưa đặt giờ
      dur = +j.format?.duration || null;
    } catch { /* không đọc được: không có giờ quay */ }
    const r = { shot, dur: dur && r2(dur) }; cache[key] = r; dirty = true; return r;
  }));
  if (dirty) try { wr(cf, cache); } catch { /* chỉ là cache */ }
  return res;
}

function run(cmd, argv) {
  return new Promise((ok, bad) => {
    const p = spawn(cmd, argv, { cwd: SKILL, env: process.env, windowsHide: true }); let log = '';
    const feed = d => { log = (log + d.toString()).slice(-4000); };
    p.stdout.on('data', feed); p.stderr.on('data', feed);
    p.on('error', bad);
    p.on('close', code => (code === 0 ? ok(log) : bad(new Error(`transcribe.py lỗi (mã ${code}): ${log.trim().split('\n').slice(-2).join(' | ').slice(-300)}`))));
  });
}
/** Lời của video chính lấy từ phụ đề khi track chỉ có đúng một clip của nó từ giây 0 (Video mới chưa cắt): khỏi chép lại. */
export function wordsFromCaptions(tl, captions, file) {
  const C = tl?.clips?.length ? tl.clips.filter(c => !c.hidden) : tl?.aroll?.frames ? [{ audio: tl.audio?.voice, in: 0 }] : [];
  if (C.length !== 1 || C[0].audio !== file || +C[0].in > 0.01 || (C[0].speed && C[0].speed !== 1) || C[0].speedCurve || C[0].reverse) return null;
  const W = (captions || []).flatMap(c => c.words || []).filter(w => Number.isFinite(+w.s) && Number.isFinite(+w.e)).map(w => ({ w: w.w, s: +w.s, e: +w.e }));
  return W.length ? W : null;
}

function prompt(videos, { segments, mode, existing, newIds }) {
  const fmt = v => {
    const text = (v.words || []).map(w => w.w).join(' ');
    return `- ${v.id} · ${v.name} · ${v.dur}s${v.shot ? ` · quay ${v.shot}` : ''}${Number.isFinite(v.scriptPos) ? ` · khớp đoạn kịch bản ${v.scriptPos + 1}` : ''}\n`
      + `  lời đầu ${v.words?.[0] ? `(${v.words[0].s}s)` : ''}, lời cuối ${v.words?.length ? `(${v.words[v.words.length - 1].e}s)` : ''}: ${text ? `"${text.slice(0, 1400)}${text.length > 1400 ? '…' : ''}"` : '(không có lời nói)'}`;
  };
  const sc = segments?.length ? `\nKịch bản (thứ tự đúng):\n${segments.slice(0, 60).map((s, i) => `${i + 1}. ${String(s.say || '').slice(0, 200)}`).join('\n')}\n` : '';
  if (mode === 'insert') {
    return `Bạn là dựng phim. Track chính đã dựng xong theo thứ tự này (người dùng có thể đã chỉnh tay, KHÔNG đổi thứ tự cũ):\n${existing.map((id, i) => `${i + 1}. ${id}`).join('\n')}\n`
      + `\nCác video:\n${videos.map(fmt).join('\n')}\n${sc}\nVideo mới cần chèn: ${newIds.join(', ')}. Với mỗi video mới, chọn chèn ngay sau video nào của track (after = id, null = đầu track) theo mạch lời nói${segments?.length ? ' và kịch bản' : ''}, rồi giờ quay.\n`
      + `Lý do ≤ 15 chữ tiếng Việt, gọi video bằng tên file (không dùng id v1, v2). Chỉ trả JSON: {"insert":[{"id":"v4","after":"v2","reason":"nối tiếp ý của mo_dau.mp4"}]}`;
  }
  return `Bạn là dựng phim. Người dùng quay nhiều video cho một clip, cần ghép thành một mạch đúng thứ tự.\n\nCác video (id · tên file · độ dài · giờ quay):\n${videos.map(fmt).join('\n')}\n${sc}\n`
    + `Việc cần làm:\n1. Thứ tự: ${segments?.length ? 'theo kịch bản' : 'theo mạch lời nói (mở đầu → nội dung → kết)'}; không rõ thì theo giờ quay, rồi tên file. Mỗi video một lý do ngắn (≤ 12 chữ, gọi video khác bằng tên file, không dùng id).\n`
    + `2. Take nói lại: các video nói lại cùng một câu / đoạn gom một nhóm, chọn take tốt nhất (đủ câu, ít vấp, ít "ờ à"). Take còn lại đặt "on": false (không xoá).\n`
    + `3. Đoạn hỏng: đầu / cuối video có quay thử, nói hỏng, im lặng dài thì đề xuất giữ đoạn "trim": {"in": giây, "out": giây, "why": "..."} (giây của video đó). Không cần cắt thì bỏ trim.\n`
    + `Chỉ trả JSON, không giải thích ngoài JSON:\n{"order":[{"id":"v2","on":true,"reason":"chào mở đầu","trim":{"in":0.8,"out":9.6,"why":"bỏ lặng đầu"}}],"groups":[{"ids":["v1","v3"],"best":"v3","why":"v1 vấp"}],"note":"một câu tóm tắt"}\n`
    + `Mọi id (${videos.map(v => v.id).join(', ')}) phải có trong "order" đúng một lần.`;
}

async function main() {
  const A = process.argv.slice(2), dir = path.resolve(A[0] || '.');
  const opt = k => { const i = A.indexOf('--' + k); return i >= 0 ? A[i + 1] : null; };
  const model = ['small', 'medium', 'large-v3-turbo', 'large-v3'].includes(opt('model')) ? opt('model') : 'large-v3-turbo';
  const noAi = A.includes('--no-ai');
  const say = (p, s) => console.log(`@@ ${p.toFixed(3)} ${s}`);
  console.log(`PROJECT ${dir}`);
  const tl = rd(path.join(dir, 'timeline.json')); if (!tl) throw new Error('Không thấy timeline.json trong ' + dir);
  const inp = rd(inputFile(dir)) || {};
  const all = listVideos(dir, tl), want = Array.isArray(inp.files) && inp.files.length ? new Set(inp.files) : null;
  const videos = all.filter(v => !want || want.has(v.file));
  const scriptMode = inp.mode === 'script';
  if (scriptMode && !readScript(dir)?.segments?.length) throw new Error('Chưa có kịch bản: nhập kịch bản (xlsx / docx) cho dự án trước');
  if (!videos.length || (videos.length < 2 && inp.mode !== 'insert' && !scriptMode)) throw new Error('Cần ít nhất 2 video để ghép');
  const probes = await probeAll(dir, videos), captions = Array.isArray(tl.captions) ? tl.captions : rd(path.join(dir, typeof tl.captions === 'string' ? tl.captions : 'captions.json'), []) || [];
  const PY = pyBin(SKILL);
  for (let i = 0; i < videos.length; i++) {
    const v = videos[i]; v.shot = probes[i].shot || null;
    if (probes[i].dur && !(v.dur > 0)) v.dur = probes[i].dur;
    const abs = v.file ? path.resolve(dir, v.file) : null;
    if (!abs || !fs.existsSync(abs)) { v.words = []; continue; }
    const cache = path.join(dir, '.studio', 'takes', `${takeHash(abs, model)}.json`);
    let c = rd(cache);
    if (!c?.words) {
      const fromCap = wordsFromCaptions(tl, captions, v.file);
      if (fromCap) { c = { file: v.name, model, words: fromCap, dur: v.dur, from: 'captions', at: new Date().toISOString() }; say(.05 + .7 * i / videos.length, `Video ${i + 1}/${videos.length}: dùng phụ đề đã có`); }
      else {
        say(.05 + .7 * i / videos.length, `Chép lời video ${i + 1}/${videos.length} (${v.name})`);
        const wf = cache.replace(/\.json$/, '.words.json'); fs.mkdirSync(path.dirname(cache), { recursive: true });
        await run(PY, ['-I', '-X', 'utf8', path.join(SKILL, 'scripts', 'transcribe.py'), abs, wf, '--model', model]);
        let words = rd(wf, []) || [];
        if (!words.length && !rd(`${wf}.meta.json`)?.noAudio) { // S41 M274: nói nhỏ (máy quay để xa) whisper nghe thành câu bịa: chuẩn hoá âm lượng rồi chép lại
          const nw = `${wf}.norm.wav`;
          try {
            await new Promise((ok, bad) => execFile('ffmpeg', ['-v', 'error', '-y', '-i', abs, '-vn', '-af', 'highpass=f=120,loudnorm', '-ar', '16000', '-ac', '1', nw], { timeout: 300000, windowsHide: true }, e => (e ? bad(e) : ok())));
            say(.05 + .7 * i / videos.length, `Video ${i + 1}/${videos.length}: tiếng nhỏ, chép lại sau khi chuẩn hoá âm lượng`);
            await run(PY, ['-I', '-X', 'utf8', path.join(SKILL, 'scripts', 'transcribe.py'), nw, wf, '--model', model]);
            words = rd(wf, []) || [];
          } catch { /* vẫn không lời */ }
          rmSync(nw, { force: true }); rmSync(`${nw}.16k.wav`, { force: true });
        }
        for (const f of [wf, `${wf}.meta.json`, `${wf}.16k.wav`]) rmSync(f, { force: true });
        c = { file: v.name, model, words: words.map(w => ({ w: w.w, s: w.s, e: w.e })), dur: v.dur, face: null, at: new Date().toISOString() };
      }
      wr(cache, c); // cùng dạng cache với script_takes: A-roll theo kịch bản sau đó không chép lại
    } else say(.05 + .7 * i / videos.length, `Video ${i + 1}/${videos.length}: dùng lời đã chép`);
    v.words = (c.words || []).map(w => ({ w: w.w, s: r2(+w.s), e: r2(+w.e) }));
    if (scriptMode) { // S41 M277: đoạn có tiếng để đặt mép khúc cắt (cache cũ thiếu thì tính bù; lỗi ffmpeg → bỏ, dùng mép dự phòng)
      if (!Array.isArray(c.voiced) || !Array.isArray(c.env)) { const vo = await voicedOf(abs); if (vo) { c.voiced = vo.voiced; c.env = vo.env; wr(cache, c); } }
      if (Array.isArray(c.voiced)) { v.voiced = c.voiced; if (Array.isArray(c.env)) v.env = c.env; }
      // S41 M280: chữ ký ảnh để không xếp hai video trùng cảnh liền nhau (cache theo chuỗi khung)
      if (!(c.sig?.seq === v.seq.seq && c.sig?.count === v.seq.count && Array.isArray(c.sig.h))) { const h = await sigOf(dir, v.seq); if (h) { c.sig = { seq: v.seq.seq, count: v.seq.count, h }; try { wr(cache, c); } catch { /* chỉ là cache */ } } }
      if (Array.isArray(c.sig?.h)) v.sig = c.sig.h;
    }
  }
  const sc = readScript(dir), segments = sc?.segments || null;
  if (scriptMode) return scriptPlan({ dir, videos, sc, noAi, model, say });
  if (segments) {
    say(.78, 'Căn lời từng video với kịch bản');
    const rows = alignTakes(segments, videos);
    for (let i = 0; i < videos.length; i++) {
      const k = rows.findIndex(R => R[i]?.hits && R[i].ratio >= MIN_RATIO && (R[i].dense ?? 1) >= .5);
      videos[i].scriptPos = k >= 0 ? k : null;
    }
  }
  const mode = inp.mode === 'insert' ? 'insert' : 'order';
  const base = Core.heuristic(videos);
  let plan = { ...base }, aiError = null, insert = null;
  if (mode === 'insert') {
    const newIds = videos.filter(v => !v.onTrack).map(v => v.id), track = (tl.clips || []).filter(c => !c.hidden);
    const trackClips = track.map(c => ({ ...c, _mt: c._mt || videos.find(v => v.seq.seq === c.src?.seq)?.file || c.audio }));
    insert = Core.insertPlan(trackClips, videos, newIds);
    if (!noAi && newIds.length) {
      say(.85, 'Claude chọn chỗ chèn video mới');
      const existing = []; for (const c of trackClips) { const v = videos.find(x => x.file === c._mt); if (v && existing[existing.length - 1] !== v.id) existing.push(v.id); }
      try {
        const ins = await askJSON(prompt(videos, { segments, mode, existing, newIds }), { shape: 'object', retries: 1, model: 'sonnet', cwd: os.tmpdir(), timeout: 300000, validate: v => Core.insertFromClaude(v, videos, newIds) });
        insert = insert.map(x => { const c = ins.find(y => y.id === x.id); return c ? { ...x, after: c.after, at: Core.atAfter(trackClips, videos, c.after), reason: c.reason || x.reason, by: 'claude' } : x; });
      } catch (e) { aiError = String(e.message || e).slice(0, 300); }
    }
  } else if (!noAi) {
    say(.85, 'Claude đề xuất thứ tự, take tốt nhất, đoạn cắt');
    try {
      plan = await askJSON(prompt(videos, { segments, mode }), { shape: 'any', retries: 1, model: 'sonnet', cwd: os.tmpdir(), timeout: 300000, validate: v => Core.fromClaude(v, videos, base) });
    } catch (e) { aiError = String(e.message || e).slice(0, 300); }
  }
  const out = { version: 1, at: new Date().toISOString(), mode, model, ...plan, ...(insert ? { insert } : {}), ...(aiError ? { aiError } : {}), noAi, script: !!segments,
    videos: videos.map(v => ({ id: v.id, name: v.name, file: v.file, seq: v.seq, dur: v.dur, thumb: v.thumb, thumbEnd: v.thumbEnd, shot: v.shot, onTrack: v.onTrack, scriptPos: v.scriptPos ?? null, words: v.words })) };
  wr(planFile(dir), out);
  say(1, `Ghép cảnh quay: ${videos.length} video${plan.groups?.length ? ` · ${plan.groups.length} nhóm take` : ''}${aiError ? ' · Claude lỗi, dùng thứ tự theo luật' : noAi ? ' · không dùng AI' : ''}`);
  console.log('RESULT ' + JSON.stringify({ project: dir, videos: videos.length, by: out.by, ai: !aiError && !noAi }));
}
/** S41 M274 · mode `script`: frame kịch bản → câu → lần nói chọn (luật, rồi Claude trừ khi --no-ai) → plan.json { mode:'script', frames, voice, warn }. */
async function scriptPlan({ dir, videos, sc, noAi, model, say }) {
  say(.78, 'Đọc kịch bản thành frame, tìm các lần nói từng câu');
  const frames = SC.framesOf(sc.segments, videos);
  if (!frames.length) throw new Error('Kịch bản không có frame nào có lời');
  const hint = /voice ?off\D{0,3}([a-z]*\d+)/i.exec(String(sc.text || ''))?.[1] || null;
  let plan = SC.planScript(frames, videos, { voiceHint: hint }), aiError = null;
  if (!noAi) {
    say(.85, 'Claude chọn lần nói tốt nhất từng câu');
    try { plan = await askJSON(SC.prompt(plan, videos), { shape: 'any', retries: 1, model: 'sonnet', cwd: os.tmpdir(), timeout: 300000, validate: v => SC.fromClaude(v, plan, Core.looseJSON) }); }
    catch (e) { aiError = String(e.message || e).slice(0, 300); }
  }
  const st = SC.stats(plan);
  const out = { version: 1, at: new Date().toISOString(), model, ...plan, mode: 'script', ...(aiError ? { aiError } : {}), noAi, script: true,
    videos: videos.map(v => ({ id: v.id, name: v.name, file: v.file, seq: v.seq, dur: v.dur, thumb: v.thumb, thumbEnd: v.thumbEnd, shot: v.shot, onTrack: v.onTrack, words: v.words, ...(v.voiced ? { voiced: v.voiced } : {}), ...(v.env ? { env: v.env } : {}), ...(v.sig ? { sig: v.sig } : {}) })) };
  wr(planFile(dir), out);
  const vn = plan.voice && videos.find(v => v.id === plan.voice)?.name;
  say(1, `Dựng theo kịch bản: ${frames.length} frame · ${st.on}/${st.sents} câu có lời${vn ? ` · voice off ${vn}` : ''}${aiError ? ' · Claude lỗi, dùng lựa chọn theo luật' : noAi ? ' · không dùng AI' : ''}`);
  console.log('RESULT ' + JSON.stringify({ project: dir, videos: videos.length, mode: 'script', frames: frames.length, ...st, voice: vn || null, ai: !aiError && !noAi }));
}
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(path.resolve(process.argv[1]))).href) main().catch(e => { console.error('LỖI: ' + e.message); process.exit(1); });
