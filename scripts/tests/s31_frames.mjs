// S31: dùng chung cho các test rã module (s31_explode*.test.mjs): kiểm cấu trúc nhóm rã và so khung module ↔ nhóm rã.
// structTest(name, X, CASES): mỗi ca ra một nhóm element hợp lệ (cùng grp / grp_name, thời gian trong scene, celem qua CELEM.check,
// không ngoặc kép trong giá trị đi vào style (dev-memory ai-video-studio-053), số không hỏng, chữ một dòng).
// framesTest(name, X, CASES): chạy tay S31_FRAMES=1 (cần Chrome). Render khung đã ổn định (t0 + 2,3 s, hoặc ca[3].at) của scene
// module, của nhóm rã và khung trống ở khung nhỏ; k = Δ(module, rã) / Δ(module, trống) ≤ 0,45 (ngưỡng S31). S31_ONLY=<regex>
// lọc ca theo tên; S31_FRAMES_OUT=<thư mục> ghi ảnh <ca>_m.png / <ca>_e.png để xem.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const req = createRequire(import.meta.url);
const CE = req('../../engine/celem.js');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const V = { W: 720, H: 1280 }, L = { W: 1280, H: 720 };
const ELEM = new Set(['text', 'shape', 'photo', 'icon', 'celem', 'sticker']);
const only = () => (process.env.S31_ONLY ? new RegExp(process.env.S31_ONLY) : null);

export function styleStrings(o, out = []) {
  for (const [k, v] of Object.entries(o || {})) {
    if (/^(color|font|fill|stroke|from|to|border_color)$/.test(k) && typeof v === 'string') out.push(v);
    else if (v && typeof v === 'object') styleStrings(v, out);
  }
  return out;
}

export function checkGroup(X, name, dim, s) {
  const r = X.explode(s, { ...dim, grp: 'g7', brand: {} });
  assert.ok(r.ok, name);
  assert.ok(r.elements.length >= 2, `${name}: ít element`);
  assert.ok(Array.isArray(r.missing), name);
  for (const e of r.elements) {
    assert.equal(e.grp, 'g7', `${name}: grp`);
    assert.ok(e.grp_name, `${name}: grp_name`);
    assert.ok(e.t0 >= s.t0 - 1e-9 && e.t1 <= s.t1 + 1e-9 && e.t1 > e.t0, `${name}: thời gian ${e.type} ${e.t0}-${e.t1}`);
    assert.ok(ELEM.has(e.type) || e.type === s.type, `${name}: loại ${e.type}`);
    assert.ok(!/NaN|Infinity|undefined/.test(JSON.stringify(e)), `${name}: số hỏng ở ${e.type}`);
    for (const v of styleStrings(e)) assert.ok(!v.includes('"'), `${name}: ngoặc kép trong ${v}`);
    if (e.type === 'celem') { const c = CE.check(e.spec); assert.ok(c.ok, `${name}: celem ${e.spec.name} ${c.errors}`); }
    if (e.type === 'text') { assert.equal(e.lines.length, 1); assert.equal(typeof e.lines[0].text, 'string'); assert.equal(e.lines[0].t, e.t0); }
    if (e.anim_delay != null) assert.ok(e.anim_delay >= 0 && e.anim_delay <= 10);
  }
  assert.ok(r.elements.filter(e => e.type === s.type).length <= 1, `${name}: tối đa một phần module giữ lại (C44)`);
  return r;
}

export function structTest(title, X, CASES) {
  test(title, () => { for (const [name, dim, s] of CASES) checkGroup(X, name, dim, s); });
}

export async function frameRows(X, CASES) {
  const { default: puppeteer } = await import('puppeteer-core');
  const { findChrome } = await import('../platform.mjs');
  const { launchChrome } = await import('../render_hw.mjs');
  const { browser } = await launchChrome(puppeteer, { executablePath: findChrome(), quiet: true });
  const rows = [], re = only();
  try {
    const page = (await browser.pages())[0] || await browser.newPage();
    const shot = async (tl, t, w, h) => {
      await page.setViewport({ width: w, height: h });
      await page.evaluate(tl => window.init(tl), tl);
      await page.evaluate(async t => { await window.renderFrame(t); if (document.fonts) await document.fonts.ready; await window.renderFrame(t); }, t);
      return 'data:image/png;base64,' + await page.screenshot({ type: 'png', encoding: 'base64' });
    };
    await page.goto(pathToFileURL(path.join(ROOT, 'engine', 'index.html')).href, { waitUntil: 'networkidle0' });
    await page.evaluate(() => {
      window.__img = u => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = u; });
      // trung bình |Δ| mỗi kênh (0–255) sau khi thu nhỏ 1/2 và làm mờ nhẹ (bớt lệch răng cưa chữ)
      window.__diff = async (u1, u2) => {
        const [a, b] = await Promise.all([__img(u1), __img(u2)]), c = document.createElement('canvas'); c.width = a.width / 2; c.height = a.height / 2;
        const g = c.getContext('2d'); g.filter = 'blur(2px)';
        g.drawImage(a, 0, 0, c.width, c.height); const d1 = g.getImageData(0, 0, c.width, c.height).data;
        g.clearRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); const d2 = g.getImageData(0, 0, c.width, c.height).data;
        let s = 0; for (let i = 0; i < d1.length; i += 4) s += Math.abs(d1[i] - d2[i]) + Math.abs(d1[i + 1] - d2[i + 1]) + Math.abs(d1[i + 2] - d2[i + 2]);
        return s / (d1.length / 4 * 3);
      };
    });
    for (const [name, dim, s, at] of CASES) {
      if (re && !re.test(name)) continue;
      const vert = dim.H > dim.W, w = vert ? 270 : 480, h = vert ? 480 : 270;
      const tl = scenes => ({ width: w, height: h, duration: Math.max(6, (s.t1 || 5) + 1), fps: 30, scenes, clips: [], captions: [], fx: [], brand: {}, design: [dim.W, dim.H] });
      const t = s.t0 + (at ?? 2.3);
      const els = X.explode(s, { ...dim, grp: 'g1' }).elements;
      const [m, e, z] = [await shot(tl([s]), t, w, h), await shot(tl(els), t, w, h), await shot(tl([]), t, w, h)];
      const dME = await page.evaluate((p, q) => __diff(p, q), m, e), dMZ = await page.evaluate((p, q) => __diff(p, q), m, z);
      rows.push({ name, dME: +dME.toFixed(2), dMZ: +dMZ.toFixed(2), k: +(dME / Math.max(.01, dMZ)).toFixed(2) });
      if (process.env.S31_FRAMES_OUT) for (const [k, u] of [['m', m], ['e', e]]) fs.writeFileSync(path.join(process.env.S31_FRAMES_OUT, `${name.replace(/[\s:/]/g, '_')}_${k}.png`), Buffer.from(u.split(',')[1], 'base64'));
    }
  } finally { await browser.close(); }
  return rows;
}

export function framesTest(title, X, CASES) {
  test(title, { skip: process.env.S31_FRAMES !== '1' && 'chạy tay: S31_FRAMES=1' }, async () => {
    const rows = await frameRows(X, CASES);
    console.table(rows);
    // ngưỡng: bản rã phải gần module hơn hẳn khung trống (k = Δ(module, rã) / Δ(module, trống))
    for (const r of rows) assert.ok(r.dMZ > .5 && r.k <= .45, `${r.name}: lệch ${r.dME} / ${r.dMZ} (k ${r.k})`);
  });
}
