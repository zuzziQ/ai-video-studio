#!/usr/bin/env node
// S40 M262 · Job nền `export_ae` (scripts/queue.mjs): xuất dự án sang After Effects (scripts/export_ae.mjs) và / hoặc Premiere
// (scripts/export_premiere.mjs, XML FCP7), gói chung <dự án>/out/<slug>_ae/. Không ghi .aep/.prproj (C53).
//   node scripts/export_ae_job.mjs <thư mục dự án> [--targets ae,premiere] [--no-bake] [--png]
// Tiến độ: dòng `@@ <0..1> <bước>` theo các dòng log `bake …` (mỗi cảnh baked dựng bằng Chrome headless + ffmpeg). Huỷ: runner
// giết cả cây tiến trình (killTree), Chrome và ffmpeg con chết theo. Kết quả: dòng `RESULT {…}` (outputs = [thư mục gói]).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { slug } from './export_ae.mjs'; // nạp puppeteer chỉ khi bake (import động trong renderBakes)

export const TARGETS = ['ae', 'premiere'];
/** opts của việc trong hàng đợi → { targets, bake } đã lọc; không có đích nào hợp lệ thì ném lỗi */
export function normOpts(o = {}) {
  const raw = Array.isArray(o.targets) ? o.targets : typeof o.targets === 'string' ? o.targets.split(',') : [];
  const targets = TARGETS.filter(t => raw.map(x => String(x).trim()).includes(t));
  if (!targets.length) throw new Error('Chọn After Effects, Premiere hoặc cả hai');
  return { targets, bake: o.bake !== false };
}
export const packDir = dir => path.join(dir, 'out', `${slug(path.basename(path.resolve(dir)))}_ae`);

/** gói đã xuất của dự án → tóm tắt cho Studio, hoặc null khi chưa có */
export function readPack(dir) {
  const d = packDir(dir), has = f => fs.existsSync(path.join(d, f));
  if (!has('build.jsx') && !has('premiere.xml')) return null;
  let m = null; try { m = JSON.parse(fs.readFileSync(path.join(d, 'manifest.json'), 'utf8')); } catch { /* chỉ có Premiere */ }
  const parts = Array.isArray(m?.parts) ? m.parts : [];
  const notes = parts.filter(x => x.mode === 'skip' || x.mode === 'approx').slice(0, 8).map(x => ({ mode: x.mode, name: String(x.name || ''), note: String(x.note || '').slice(0, 160) }));
  const mtime = f => { try { return fs.statSync(path.join(d, f)).mtime.toISOString(); } catch { return null; } };
  return { name: path.basename(d), ae: has('build.jsx'), premiere: has('premiere.xml'), summary: m?.summary || null, codec: m?.bake_codec ?? null,
    fonts: [...new Set((m?.fonts || []).map(f => f.family).filter(Boolean))].slice(0, 12), notes, at: mtime('premiere.xml') && (!mtime('build.jsx') || mtime('premiere.xml') > mtime('build.jsx')) ? mtime('premiere.xml') : mtime('build.jsx') };
}

// thanh tiến độ: mỗi đích một đoạn; trong đoạn, 10% đầu là chép footage, phần còn lại chia đều cho các cảnh baked
export function progressFor(targets, { phase, done, total }) {
  const i = Math.max(0, targets.indexOf(phase)), span = 0.98 / targets.length, p0 = i * span;
  return Math.min(0.98, p0 + span * (0.1 + 0.9 * (total ? Math.min(1, done / total) : 0)));
}

export async function run(dir, { targets, bake, png, say = l => console.log(l) } = {}) {
  const tl = path.join(dir, 'timeline.json');
  if (!fs.existsSync(tl)) throw new Error('Không thấy dự án (thiếu timeline.json)');
  const name = { ae: 'After Effects', premiere: 'Premiere' };
  const res = { pack: packDir(dir), targets };
  for (const phase of targets) {
    let done = 0;
    const log = m => {
      // số cảnh baked chỉ biết sau khi ánh xạ (trong exportAe): thanh tiến tới dần, không bao giờ đầy trước khi xong
      if (/^bake /.test(m)) { done++; say(`@@ ${progressFor(targets, { phase, done: done - 1, total: done + 1 }).toFixed(3)} ${name[phase]}: dựng cảnh ${done} (${m.replace(/^bake \S+ /, '').slice(0, 80)})`); }
      else say(`[${phase}] ${m}`);
    };
    say(`@@ ${progressFor(targets, { phase, done: 0, total: 0 }).toFixed(3)} ${name[phase]}: chép footage`);
    if (phase === 'ae') {
      const { exportAe } = await import('./export_ae.mjs');
      const { outDir, desc } = await exportAe(tl, { bake, png, log });
      res.pack = outDir;
      const c = m => desc.manifest.filter(x => x.mode === m).length;
      res.ae = { native: c('native'), approx: c('approx'), baked: bake ? c('baked') : 0, skip: c('skip') + (bake ? 0 : c('baked')) };
    } else {
      const { exportPremiere } = await import('./export_premiere.mjs');
      const { outDir, seq } = await exportPremiere(tl, { bake, png, log });
      res.pack = outDir;
      res.premiere = { video: seq.video.length, audio: seq.audio.length, clips: seq.video.reduce((a, t) => a + t.length, 0) + seq.audio.reduce((a, t) => a + t.items.length, 0) };
    }
    say(`@@ ${progressFor(targets, { phase, done: 1, total: 1 }).toFixed(3)} ${name[phase]}: xong`);
  }
  return res;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), opt = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  const dir = a[0] && !a[0].startsWith('--') ? path.resolve(a[0]) : null;
  (async () => {
    if (!dir) throw new Error('Không thấy dự án (thiếu thư mục)');
    const o = normOpts({ targets: opt('--targets') || 'ae', bake: !a.includes('--no-bake') });
    const r = await run(dir, { ...o, png: a.includes('--png') });
    console.log('RESULT ' + JSON.stringify({ outputs: [r.pack], ...r }));
  })().catch(e => { console.log('LỖI: ' + String(e?.message || e).split('\n')[0].slice(0, 300)); console.error(e?.stack || e); process.exit(1); });
}
