// Đo graphic che mặt / đè phụ đề của mẫu và element trên một dự án thật (S32 M231). Mỗi mẫu áp như nút "Dùng mẫu" của Studio
// (engine applyTemplate rồi rã recipe thành nhóm element, explodeAll), mỗi element của panel Hiệu ứng (PACKS[].items[].make)
// đặt lên dự án; render qua engine thật bằng đúng lượt đo của QC (ai_qc.mjs domPass: hộp chữ/phần tử từ DOM, hộp phụ đề thật
// theo caption_style, hộp mặt YuNet trên lớp nền khi đang nói). Hộp của một nhóm grp là hợp các phần của nó (một đơn vị, như
// GroupCore.unitOf). Báo cho từng mẫu/element ở 9:16 và 16:9: tỉ lệ hộp mặt bị che, tỉ lệ hộp phụ đề bị đè (lớn nhất theo thời gian).
// --fix: chạy thêm bước đặt chỗ của QC (applyDeterministic, như placePlan) rồi đo lại → phần còn đè sau khi né.
//   node scripts/cover_audit.mjs <project_dir> [--only id1,id2] [--elements] [--no-templates] [--aspects 9:16,16:9] [--fix] [--json out.json]
// Chỉ đọc dự án, không ghi gì vào đó.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { rmSync } from './fs_rm.mjs';
import { openEngine, domPass, domIssues, sampleTimes, isBase, designOf, loadProject, applyDeterministic } from './ai_qc.mjs';
import { EXPLODE } from './explode_load.mjs';

const GC = createRequire(import.meta.url)('../studio/features/88_group.core.js');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
const SKILL = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const LAYOUT = new Set(['frame_grid', 'title_card', 'spotlight', 'bubble_screen', 'hook_card', 'grid_bg', 'end_card', 'slam_bg', 'split', 'mega']); // = ai_qc

// fraction of box b covered by the union of rects (12×12 grid, như ai_qc covered)
export function covered(rects, b) {
  if (!b || !rects.length) return 0; let n = 0;
  for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { const x = b.x + (i + .5) * b.w / 12, y = b.y + (j + .5) * b.h / 12; if (rects.some(r => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h)) n++; }
  return n / 144;
}
const bbox = rs => { const x = Math.min(...rs.map(r => r.x)), y = Math.min(...rs.map(r => r.y)); return { x, y, w: Math.max(...rs.map(r => r.x + r.w)) - x, h: Math.max(...rs.map(r => r.y + r.h)) - y }; };
const r2 = v => Math.round(v * 100) / 100;

// Per unit (một scene, hoặc cả nhóm grp ≥ 2 phần) → che mặt / đè phụ đề lớn nhất theo thời gian.
export function unitCover(tl, samples) {
  const U = {};
  for (const s of samples) {
    const capR = s.m.cap ? bbox(s.m.cap.texts) : null, by = {};
    for (const [i, o] of Object.entries(s.m.scenes)) {
      const sc = tl.scenes[+i]; if (!sc || isBase(sc, tl)) continue;
      const u = GC.unitOf(tl.scenes, +i), key = u.length > 1 ? 'g:' + sc.grp : 's' + i;
      const b = by[key] || (by[key] = { key, i: u[0], n: u.length, rects: [], face: !LAYOUT.has(sc.xpl || sc.type) });
      if (o.cover || o.full) b.cover = true; // như domIssues: phần toàn khung / cover → cả đơn vị là thiết kế toàn khung
      b.rects.push(...o.els, ...o.texts);
    }
    for (const b of Object.values(by)) {
      if (b.cover) continue;
      const x = U[b.key] || (U[b.key] = { key: b.key, i: b.i, parts: b.n, face: 0, faceT: null, cap: 0, capT: null });
      if (s.face && b.face) { const f = covered(b.rects, s.face); if (f > x.face) { x.face = r2(f); x.faceT = s.t; } }
      if (capR) { const f = covered(b.rects.filter(r => r.h > 14), capR); if (f > x.cap) { x.cap = r2(f); x.capT = s.t; } }
    }
  }
  return Object.values(U);
}
const label = (tl, u) => { const s = tl.scenes[u.i] || {}; return u.parts > 1 ? `nhóm “${s.grp_name || s.grp}” (${u.parts} phần)` : s.type + (s.hf ? ':' + s.hf : ''); };

async function measure(E, tl, caps, dir, tag) {
  const P = await domPass(E, tl, caps, sampleTimes(tl, caps), dir, tag);
  return { P, units: unitCover(tl, P.samples), qc: domIssues(tl, caps, P).filter(i => i.kind === 'face_cover' || i.kind === 'caption_overlap') };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(SKILL, 'scripts', 'cover_audit.mjs')) {
  const { dir, tl: base, caps } = loadProject(path.resolve(a[0] || '.'));
  const ONLY = opt('--only', '') ? new Set(opt('--only').split(',')) : null;
  const ASPECTS = opt('--aspects', '9:16,16:9').split(',');
  const FIX = a.includes('--fix');
  const tdirs = [path.join(SKILL, 'templates'), path.join(SKILL, 'templates/user')].filter(d => fs.existsSync(d));
  const TPLS = a.includes('--no-templates') ? [] : tdirs.flatMap(d => fs.readdirSync(d).filter(f => f.endsWith('.json') && f !== 'index.json').map(f => JSON.parse(fs.readFileSync(path.join(d, f), 'utf8'))))
    .filter(t => t.id && (!ONLY || ONLY.has(t.id)));
  const still = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-cover-'));
  const E = await openEngine(dir);
  const report = [];
  const frame = (asp) => { const t = JSON.parse(JSON.stringify(base)); const v = asp === '9:16'; t.width = v ? 1080 : 1920; t.height = v ? 1920 : 1080; delete t.design; t.scenes = []; t.fx = []; return t; };
  const out = (kind, id, asp, tl, m, fixed) => {
    const units = m.units.filter(u => u.face > .15 || u.cap > .25);
    const row = { kind, id, aspect: asp, caption_style: tl.caption_style || '', units: m.units.length, faceSamples: m.P.samples.filter(s => s.face).length,
      hits: units.map(u => ({ what: label(tl, u), parts: u.parts, face: u.face, faceT: u.faceT, cap: u.cap, capT: u.capT })),
      qc: m.qc.map(i => ({ kind: i.kind, target: i.target, msg: i.msg })), after: fixed };
    report.push(row);
    console.log(`${kind} ${id} @${asp} [${row.caption_style}] mặt:${row.faceSamples} · ${units.length ? units.map(u => `${label(tl, u)} mặt ${Math.round(u.face * 100)}% phụ đề ${Math.round(u.cap * 100)}%`).join(' | ') : 'không đè'}${fixed ? ` → sau né: ${fixed.length ? fixed.map(u => `${u.what} mặt ${Math.round(u.face * 100)}% phụ đề ${Math.round(u.cap * 100)}%`).join(' | ') : 'hết'}` : ''}`);
  };
  async function fixAndMeasure(tl, m, tag) {
    const issues = domIssues(tl, caps, m.P).filter(i => ['text_offcanvas', 'face_cover', 'caption_overlap', 'text_unsafe'].includes(i.kind) && /^s\d+$/.test(i.target || '') && !tl.scenes[+i.target.slice(1)]?._base);
    if (!issues.length) return null;
    for (let round = 0; round < 2; round++) {
      const P = round ? (await measure(E, tl, caps, still, tag + 'r' + round)).P : m.P;
      const left = domIssues(tl, caps, P).filter(i => issues.some(j => j.kind === i.kind) || i.kind === 'face_cover' || i.kind === 'caption_overlap').filter(i => /^s\d+$/.test(i.target || ''));
      if (!left.length || !applyDeterministic(tl, caps, left, P, new Set()).size) break;
    }
    const m2 = await measure(E, tl, caps, still, tag + 'z');
    return m2.units.filter(u => u.face > .15 || u.cap > .25).map(u => ({ what: label(tl, u), parts: u.parts, face: u.face, cap: u.cap }));
  }
  try {
    for (const tpl of TPLS) for (const asp of ASPECTS) {
      const tl = frame(asp);
      const applied = await E.page.evaluate((t, p, c) => { window.applyTemplate(t, p, c, t.title || ''); return { tl: t, brand: { ...(window.BR ? window.BR() : {}), ...(t.brand || {}) } }; }, tl, tpl, caps);
      const t2 = applied.tl;
      // như Studio explodeRecipe (studio/library.js): scene của recipe → nhóm element
      if (tpl.use_recipe !== false) { const [W, H] = designOf(t2); const r = GC.explodeAll(t2.scenes, EXPLODE, { W, H, brand: applied.brand }, s => s._recipe && !s._tpl); if (r.n) t2.scenes = r.scenes; }
      const m = await measure(E, t2, caps, still, 't');
      out('mẫu', tpl.id + (tpl.v === 2 ? ' (v2)' : ''), asp, t2, m, FIX ? await fixAndMeasure(t2, m, 'f') : undefined);
      rmSync(still, { recursive: true, force: true }); fs.mkdirSync(still, { recursive: true });
    }
    if (a.includes('--elements')) {
      const packs = await E.page.evaluate(() => PACKS.map(p => ({ id: p.id, n: (p.items || []).length })));
      for (const asp of ASPECTS) for (const p of packs) {
        // mỗi element một khung 3 s trên lời thoại của dự án (≤ 9 element một lượt render, đủ trong 33 s video)
        for (let j0 = 0; j0 < p.n; j0 += 9) {
          const tl = frame(asp), D = tl.duration;
          const items = await E.page.evaluate((pid, j0, D) => {
            const P = PACKS.find(x => x.id === pid), out = [];
            for (let j = j0; j < Math.min(P.items.length, j0 + 9); j++) {
              try { const T = 1 + (j - j0) * 3.5; const s = JSON.parse(JSON.stringify(P.items[j].make(T))); s.t0 = T; s.t1 = Math.min(D, T + 3); out.push({ s, label: P.items[j].label || P.items[j].type }); } catch (e) { /* item cần dữ liệu riêng */ }
            }
            return out;
          }, p.id, j0, D);
          tl.pack = p.id; tl.scenes = items.map(x => x.s);
          const m = await measure(E, tl, caps, still, 'e');
          for (const [k, it] of items.entries()) {
            const u = m.units.filter(u => u.i === k);
            out('element', `${p.id}/${it.label}`, asp, tl, { P: m.P, units: u, qc: m.qc.filter(q => q.target === 's' + k) });
          }
          rmSync(still, { recursive: true, force: true }); fs.mkdirSync(still, { recursive: true });
        }
      }
    }
  } finally {
    await E.browser.close().catch(() => {});
    rmSync(still, { recursive: true, force: true });
  }
  if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify(report, null, 1));
  const bad = report.filter(r => r.hits.length);
  console.log(`\nTỔNG: ${report.length} lượt đo, ${bad.length} có đè (mặt > 15% hoặc phụ đề > 25%)`);
}
