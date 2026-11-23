// Đo "Claude copy element" bằng số (S37): mỗi ảnh mẫu HTML ở scripts/tests/fixtures/elem_refs/*.html (khung 720×1280, nền chung,
// element có [data-elem], từng phần có [data-part=<loại>] và data-font=serif|sans với chữ) được chụp thành ảnh ví dụ, gửi Claude
// đúng như route POST /api/elem/make, rồi từng phương án được dựng bằng engine headless (cùng openEngine / engineShot của
// POST /api/elem/shots) với card = hộp element mẫu, và so với ảnh mẫu (scripts/elem_metrics.mjs):
//   IoU phần (hộp bao từng phần ↔ lớp cùng lớp chữ / hình) · đúng loại (phần có lớp cùng họ IoU ≥ 0,5) · kiểu chữ (serif / sans)
//   · ΔE76 trung bình trong vùng element · SSIM độ sáng trong vùng element · số lớp.
// Chạy trên máy (gọi Claude thật, không chạy trong CI):
//   node scripts/elem_bench.mjs --out <thư mục> [--only vote_now,bong_bong] [--brand-first on|off] [--specs <variants.json>]
//   --specs: đo lại phương án đã lưu (không gọi Claude). Kết quả: <out>/results.json, <out>/summary.md, ảnh <tên>_ref.png / _v<N>.png
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { openEngine, engineInit, engineShot } from './ai_qc.mjs';
import * as M from './elem_make.mjs';
import * as X from './elem_metrics.mjs';
import { renderSpecs } from './elem_render.mjs';
import { rmSync } from './fs_rm.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = path.resolve(arg('--out', path.join(os.tmpdir(), 'avs-elem-bench')));
const REFS = path.resolve(arg('--refs', path.join(ROOT, 'scripts/tests/fixtures/elem_refs')));
const ONLY = (arg('--only', '') || '').split(',').filter(Boolean);
const BRAND_FIRST = arg('--brand-first', 'on') !== 'off';
const SPECS = arg('--specs', '');
const REFINE = arg('--refine', 'on') !== 'off'; // S37: vòng tự sửa như route (dựng thử → Claude sửa)
// thương hiệu giống dự án mẫu đã thử tay (đỏ / navy): màu thương hiệu khác hẳn màu ảnh mẫu, lộ ngay khi bị ép theo thương hiệu
export const BRAND = { name: 'Mẫu', primary: '#E53935', accent: '#FFC107', dark: '#1A2340', light: '#FFFFFF', font: "'Be Vietnam Pro',sans-serif", disp: "'Bungee',sans-serif" };
const LOGO = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="#9AA4AE"/></svg>');
const DW = 720, DH = 1280, BG = { from: '#3b4a5a', to: '#8a6f5a', angle: 160 };

async function refOf(page, file) {
  await page.bringToFront();
  await page.setViewport({ width: DW, height: DH, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(file).href, { waitUntil: 'networkidle0', timeout: 30000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  const m = await page.evaluate(() => {
    const st = document.getElementById('stage').getBoundingClientRect(), el = document.querySelector('[data-elem]');
    const rel = r => ({ x: r.left - st.left, y: r.top - st.top, w: r.width, h: r.height });
    const tight = n => { const rg = document.createRange(); rg.selectNodeContents(n); const rs = [...rg.getClientRects()].filter(r => r.width > 0);
      const x0 = Math.min(...rs.map(r => r.left)), y0 = Math.min(...rs.map(r => r.top)), x1 = Math.max(...rs.map(r => r.right)), y1 = Math.max(...rs.map(r => r.bottom));
      return { left: x0, top: y0, width: x1 - x0, height: y1 - y0 }; };
    return { name: el.dataset.name, box: rel(el.getBoundingClientRect()),
      parts: [...el.querySelectorAll('[data-part]')].map(p => ({ kind: p.dataset.part, font: p.dataset.font || undefined, box: rel(p.dataset.part === 'text' ? tight(p) : p.getBoundingClientRect()) })) };
  });
  const png = Buffer.from(await page.screenshot({ type: 'png' }));
  // ảnh ví dụ gửi Claude: vùng element + lề 24 px, nét gấp đôi (như ảnh chụp màn hình người dùng dán)
  const b = m.box, pad = 24;
  await page.setViewport({ width: DW, height: DH, deviceScaleFactor: 2 });
  const crop = Buffer.from(await page.screenshot({ type: 'png', clip: { x: Math.max(0, b.x - pad), y: Math.max(0, b.y - pad), width: Math.min(DW, b.w + 2 * pad), height: Math.min(DH, b.h + 2 * pad) } }));
  return { ...m, png, crop };
}

// RGBA vùng box của một ảnh PNG (giải mã bằng canvas của trình duyệt)
async function pixels(page, png, b) {
  const s = await page.evaluate(async (u, b) => {
    const im = new Image(); im.src = u; await im.decode();
    const c = document.createElement('canvas'); c.width = Math.round(b.w); c.height = Math.round(b.h);
    const g = c.getContext('2d'); g.drawImage(im, -Math.round(b.x), -Math.round(b.y));
    const d = g.getImageData(0, 0, c.width, c.height).data; let bin = '';
    for (let i = 0; i < d.length; i += 0x8000) bin += String.fromCharCode.apply(null, d.subarray(i, i + 0x8000));
    return btoa(bin);
  }, 'data:image/png;base64,' + png.toString('base64'), b);
  return new Uint8Array(Buffer.from(s, 'base64'));
}

async function askClaude(ref, brandFirst, E) {
  const L = await import('./llm.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-bench-'));
  try {
    const input = M.checkMakeInput({ ask: 'Dựng lại element giống ảnh ví dụ', brand: BRAND, frame: { w: 1080, h: 1920 }, brand_first: brandFirst,
      refine: REFINE, refs: ['data:image/png;base64,' + ref.crop.toString('base64')] });
    input.files = M.writeRefs(dir, input.refs);
    const t0 = Date.now();
    const opts = { shape: 'object', retries: 1, model: 'sonnet', task: 'vision', cwd: dir, args: ['--allowedTools', 'Read'], timeout: 240000, validate: v => M.normMake(v, input) };
    let out = await L.askJSON(M.makePrompt(input), opts);
    out = await M.refineRound(input, out, { dir, shoot: v => renderSpecs(v, { brand: input.brand, frame: input.frame }, E), ask: p => L.askJSON(p, opts) });
    return { ...out, ms: Date.now() - t0 };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

async function shoot(E, ref, v) {
  const card = { x: ref.box.x, y: ref.box.y, w: ref.box.w, h: ref.box.h };
  const tl = { width: 1080, height: 1920, duration: 6, fps: 30, caption_style: 'none', brand: { ...BRAND, logo: LOGO }, scenes: [
    { type: 'celem', t0: 0, t1: 6, card: { x: 0, y: 0, w: DW, h: DH }, spec: { v: 1, name: 'nền', w: DW, h: DH, in: 'none', layers: [{ k: 'rect', x: 0, y: 0, w: DW, h: DH, fill: BG }] } },
    { type: 'celem', t0: 0, t1: 6, card, spec: v.spec, text: v.text || '' }] };
  await E.page.bringToFront();
  await engineInit(E, tl, []);
  await engineShot(E, Math.min(5, M.CELEM.settle(v.spec) + 0.3), null, false);
  const layers = await E.page.evaluate(kinds => {
    const stage = document.getElementById('stage'), sr = stage.getBoundingClientRect(), k = sr.width / stage.offsetWidth;
    const root = document.querySelector('[data-qs="1"] > .abs'); if (!root) return [];
    return [...root.children].map((c, i) => {
      const sp = c.querySelector(':scope > span'); let r = c.getBoundingClientRect();
      if (sp) { const rg = document.createRange(); rg.selectNodeContents(sp); const rs = [...rg.getClientRects()].filter(q => q.width > 0);
        if (rs.length) { const x0 = Math.min(...rs.map(q => q.left)), y0 = Math.min(...rs.map(q => q.top)); r = { left: x0, top: y0, width: Math.max(...rs.map(q => q.right)) - x0, height: Math.max(...rs.map(q => q.bottom)) - y0 }; } }
      return { kind: kinds[i], font: sp ? getComputedStyle(c).fontFamily : '', box: { x: (r.left - sr.left) / k, y: (r.top - sr.top) / k, w: r.width / k, h: r.height / k } };
    });
  }, v.spec.layers.map(L => L.k));
  return { layers, png: Buffer.from(await E.page.screenshot({ type: 'png' })) };
}

const r2 = v => (v == null ? null : Math.round(v * 100) / 100);
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const files = fs.readdirSync(REFS).filter(f => f.endsWith('.html') && (!ONLY.length || ONLY.includes(f.replace(/\.html$/, '')))).sort();
  const saved = SPECS ? JSON.parse(fs.readFileSync(SPECS, 'utf8')) : {};
  const E = await openEngine(fs.mkdtempSync(path.join(os.tmpdir(), 'avs-bench-p-')), { scale: 2 / 3 });
  const refPage = await E.browser.newPage(), results = {}, variantsOut = {};
  try {
    for (const f of files) {
      const id = f.replace(/\.html$/, ''), ref = await refOf(refPage, path.join(REFS, f));
      fs.writeFileSync(path.join(OUT, `${id}_ref.png`), ref.crop);
      let res;
      try { res = saved[id] ? { variants: saved[id].variants, first: saved[id].first, ms: saved[id].ms } : await askClaude(ref, BRAND_FIRST, E); }
      catch (e) { results[id] = { error: e.message }; console.log(id, 'LỖI', e.message); continue; }
      variantsOut[id] = { variants: res.variants, first: res.first, ms: res.ms };
      const A = await pixels(refPage, ref.png, ref.box), W = Math.round(ref.box.w), H = Math.round(ref.box.h);
      const measure = async (list, tag) => { const rows = [];
      for (const [i, v] of list.entries()) {
        const s = await shoot(E, ref, v), B = await pixels(refPage, s.png, ref.box), mp = X.matchParts(ref.parts, s.layers);
        const b = ref.box, pad = 24;
        await E.page.screenshot({ path: path.join(OUT, `${id}_${tag}${i + 1}.png`), clip: { x: Math.max(0, b.x - pad), y: Math.max(0, b.y - pad), width: Math.min(DW, b.w + 2 * pad), height: Math.min(DH, b.h + 2 * pad) } });
        rows.push({ name: v.name, layers: v.spec.layers.length, iou: r2(mp.iou), kind: r2(mp.kind), font: r2(mp.font), dE: r2(X.deltaE(A, B)), ssim: r2(X.ssim(A, B, W, H)), parts: mp.rows.map(r => ({ ...r, iou: r2(r.iou) })) });
      }
      return rows; };
      const rows = await measure(res.variants, 'v'), first = res.first ? await measure(res.first, 'dau') : null;
      results[id] = { name: ref.name, parts: ref.parts.length, ms: res.ms, variants: rows, ...(first ? { first } : {}) };
      console.log(id, rows.map(r => `iou ${r.iou} loại ${r.kind} chữ ${r.font} ΔE ${r.dE} SSIM ${r.ssim} (${r.layers} lớp)`).join(' | '));
    }
  } finally { await E.browser.close().catch(() => {}); }
  fs.writeFileSync(path.join(OUT, 'variants.json'), JSON.stringify(variantsOut, null, 1));
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ brandFirst: BRAND_FIRST, results }, null, 1));
  // bảng: phương án 1 và phương án tốt nhất (theo SSIM) của mỗi ảnh mẫu, kèm trung bình
  const pick = (vs, best) => (best ? [...vs].sort((a, b) => b.ssim - a.ssim)[0] : vs[0]);
  const lines = ['| Ảnh mẫu | Phần | PA | IoU phần | Đúng loại | Kiểu chữ | ΔE ↓ | SSIM | Lớp | Giây |', '|---|---|---|---|---|---|---|---|---|---|'];
  const agg = { 1: [], best: [] };
  for (const [id, r] of Object.entries(results)) {
    if (r.error) { lines.push(`| ${id} | lỗi: ${r.error.slice(0, 60)} |`); continue; }
    for (const best of [false, true]) {
      const v = pick(r.variants, best); agg[best ? 'best' : 1].push(v);
      lines.push(`| ${r.name} | ${r.parts} | ${best ? 'tốt nhất' : '1'} | ${v.iou} | ${v.kind} | ${v.font ?? '–'} | ${v.dE} | ${v.ssim} | ${v.layers} | ${Math.round(r.ms / 1000)} |`);
    }
  }
  const avg = (a, k) => r2(a.filter(v => v[k] != null).reduce((s, v) => s + v[k], 0) / Math.max(1, a.filter(v => v[k] != null).length));
  const f1 = Object.values(results).filter(r => r.first).map(r => r.first[0]);
  if (f1.length) lines.push(`| *Lượt đầu (trước tự sửa)* | | 1 | ${avg(f1, 'iou')} | ${avg(f1, 'kind')} | ${avg(f1, 'font')} | ${avg(f1, 'dE')} | ${avg(f1, 'ssim')} | | |`);
  for (const k of [1, 'best']) lines.push(`| **Trung bình** | | ${k === 1 ? '1' : 'tốt nhất'} | ${avg(agg[k], 'iou')} | ${avg(agg[k], 'kind')} | ${avg(agg[k], 'font')} | ${avg(agg[k], 'dE')} | ${avg(agg[k], 'ssim')} | | |`);
  fs.writeFileSync(path.join(OUT, 'summary.md'), lines.join('\n') + '\n');
  console.log(lines.join('\n'));
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(e => { console.error(e); process.exit(1); });
