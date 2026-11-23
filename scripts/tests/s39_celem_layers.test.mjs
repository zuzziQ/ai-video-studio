// S39 M259: lớp ngoài kho của element riêng (engine/celem.js): blur, backdrop, blend, nhiều bóng, chuyển màu tròn / 3 màu,
// viền chuyển màu, lớp path (lệnh SVG whitelist); bộ rã (engine/explode/celem.js) mang theo được; prompt elem_make có đủ khoá.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readSrc } from './_src.mjs';

const req = createRequire(import.meta.url);
const C = req('../../engine/celem.js');
const X = req('../../engine/explode.js');
req('../../engine/explode/celem.js');
const BR = { primary: '#FF5A36', accent: '#FFD84A', dark: '#111214', light: '#FFFFFF', muted: '#A7A9B0', font: 'Inter', disp: 'Bungee' };
const html = (spec, s = {}) => C.render({ type: 'celem', spec, card: { x: 0, y: 0, w: spec.w, h: spec.h }, ...s }, 1, 1, { brand: BR }).front;
const one = L => ({ v: 1, w: 400, h: 200, in: 'none', layers: [L] });
const errs = spec => C.check(spec).errors.join(' | ');
// mọi thuộc tính style="…" đóng đúng: không ngoặc kép lạc, thẻ cân
const wellFormed = h => { assert.doesNotMatch(h, /NaN|undefined|\[object/); assert.equal((h.match(/</g) || []).length, (h.match(/>/g) || []).length); };

test('check nhận khoá mới, kẹp số, chặn giá trị lạ', () => {
  const ok = C.check({ v: 1, w: 400, h: 200, layers: [
    { k: 'round', fill: 'rgba(255,255,255,.12)', backdrop: 20, blur: 0, blend: 'screen', stroke: { from: '#f0f', to: '#0ff', angle: 45 }, sw: 4,
      shadow: [{ x: 0, y: 0, blur: 10, color: '#0ff' }, { x: 0, y: 0, blur: 30, color: '#0ff', spread: 4, inset: true }] },
    { k: 'ellipse', fill: { type: 'radial', from: '#fff', via: 'rgba(255,200,80,.6)', to: 'rgba(255,200,80,0)', cx: .4, cy: .5 }, blur: 500 },
    { k: 'path', d: 'M0 0 L100 0  Q120 50 100 100 Z', fill: '#fff' }] });
  assert.ok(ok.ok, ok.errors.join(' | '));
  assert.equal(ok.spec.layers[1].blur, 100, 'kẹp 0–100'); assert.equal(ok.spec.layers[2].d, 'M0 0 L100 0 Q120 50 100 100 Z', 'gộp khoảng trắng');
  const bads = [
    [{ k: 'rect', blend: 'luminosity' }, /giá trị lạ/],
    [{ k: 'rect', shadow: Array.from({ length: 5 }, () => ({ color: '#000' })) }, /1–4 bóng/],
    [{ k: 'rect', shadow: [] }, /1–4 bóng/],
    [{ k: 'rect', shadow: ['#000'] }, /bóng phải là object/],
    [{ k: 'rect', shadow: [{ x: 1 }] }, /color: thiếu/],
    [{ k: 'rect', fill: { type: 'conic', from: '#000', to: '#fff' } }, /giá trị lạ/],
    [{ k: 'path' }, /lớp path cần d/],
    [{ k: 'path', d: 'M0 0 L10 10 url(x)' }, /d chỉ gồm/],
    [{ k: 'path', d: '"/><script>' }, /d chỉ gồm/],
    [{ k: 'path', d: 'M0 0 javascript:1' }, /d chỉ gồm/],
    [{ k: 'path', d: 'M' + ' 1'.repeat(1200) }, /d chỉ gồm/],
    [{ k: 'rect', d: 'M0 0' }, /chỉ dùng cho lớp path/],
    [{ k: 'rect', stroke: { from: '$x', to: '#fff' } }, /chưa khai báo biến \$x/],
    [{ k: 'rect', shadow: [{ color: '#000' }, { color: '$bong' }] }, /shadow\[1\]\.color: chưa khai báo/],
  ];
  for (const [L, re] of bads) assert.match(errs(one(L)), re, JSON.stringify(L).slice(0, 60));
});

test('vẽ: blur, backdrop, blend, nhiều bóng theo loại lớp', () => {
  const t = html(one({ k: 'text', text: 'NEON', color: '#fff', blur: 2, blend: 'screen', shadow: [{ blur: 8, color: '#0ff' }, { blur: 24, color: '#0ff' }] }));
  assert.match(t, /text-shadow:0px 0px 8px #0ff,0px 0px 24px #0ff;/); assert.match(t, /filter:blur\(2px\);/); assert.match(t, /mix-blend-mode:screen;/);
  const r = html(one({ k: 'round', fill: 'rgba(255,255,255,.1)', backdrop: 18, shadow: [{ y: 6, blur: 20, color: '#000' }, { inset: true, spread: 1, color: 'rgba(255,255,255,.5)' }] }));
  assert.match(r, /backdrop-filter:blur\(18px\);-webkit-backdrop-filter:blur\(18px\);/);
  assert.match(r, /box-shadow:0px 6px 20px #000,inset 0px 0px 0px 1px rgba\(255,255,255,.5\);/);
  const sh = html(one({ k: 'star', fill: '#f00', shadow: [{ x: 4, color: '#fff' }, { x: -4, color: '#fff' }, { inset: true, color: '#000' }], blur: 1 }));
  assert.match(sh, /filter:blur\(1px\) drop-shadow\(4px 0px 0px #fff\) drop-shadow\(-4px 0px 0px #fff\);/, 'hình: chuỗi drop-shadow, bỏ inset');
  // bóng đơn (object) vẽ y như trước S39
  assert.match(html(one({ k: 'rect', fill: '#000', shadow: { x: 0, y: 4, blur: 8, color: '#000' } })), /box-shadow:0px 4px 8px #000;/);
  assert.doesNotMatch(html(one({ k: 'rect', fill: '#000', blend: 'normal' })), /mix-blend|filter/);
  for (const h of [t, r, sh]) wellFormed(h);
});

test('chuyển màu tròn, 3 màu, viền chuyển màu (hộp, hình, đường)', () => {
  const rad = html(one({ k: 'round', fill: { type: 'radial', from: '#fff', via: '#ff0', to: 'rgba(255,0,0,0)', cx: .25, cy: .5 } }));
  assert.match(rad, /background:radial-gradient\(50% 50% at 25% 50%,#fff,#ff0,rgba\(255,0,0,0\)\);/);
  assert.match(html(one({ k: 'rect', fill: { from: '#000', to: '#fff', angle: 45 } })), /background:linear-gradient\(45deg,#000,#fff\);/, 'chuyển màu thẳng như cũ');
  const gb = html(one({ k: 'pill', fill: '#111', sw: 4, stroke: { from: '#f0f', to: '#0ff', angle: 90 } }));
  assert.match(gb, /padding:4px;background:linear-gradient\(90deg,#f0f,#0ff\);-webkit-mask:linear-gradient\(#000 0 0\) content-box/);
  assert.doesNotMatch(gb, /border:/, 'viền chuyển màu không vẽ border thường');
  const el = html(one({ k: 'ellipse', fill: { type: 'radial', from: '#fff', to: 'rgba(255,255,255,0)' }, sw: 3, stroke: { from: '#f00', to: '#00f' } }));
  assert.match(el, /<radialGradient id="(cel\d+)" cx="0.5" cy="0.5" r="0.5">/); assert.match(el, /stroke="url\(#cel\d+s\)"/);
  assert.match(el, /<linearGradient id="cel\d+s"/);
  const ln = html(one({ k: 'line', sw: 6, stroke: { from: '#f00', to: '#00f', angle: 90 } }));
  assert.match(ln, /background:linear-gradient\(90deg,#f00,#00f\)/);
  for (const h of [rad, gb, el, ln]) wellFormed(h);
});

test('lớp path: SVG trong hộp lớp, nét không giãn, chuyển màu, nét mặc định khi không fill', () => {
  const p = html({ v: 1, w: 400, h: 200, in: 'none', layers: [{ k: 'path', x: 10, y: 20, w: 100, h: 50, d: 'M0 50 L50 0 L100 50 Z', fill: { from: '#f00', to: '#ff0' } }] });
  assert.match(p, /<svg width="100" height="50" viewBox="0 0 100 50" preserveAspectRatio="none"/);
  assert.match(p, /<path d="M0 50 L50 0 L100 50 Z" fill="url\(#cel\d+\)"\/>/);
  const q = html({ v: 1, w: 400, h: 200, in: 'none', layers: [{ k: 'path', w: 200, h: 100, d: 'M0 0 C50 100 150 0 200 100', stroke: '#fff', dash: true }] });
  assert.match(q, /fill="none" stroke="#fff" stroke-width="4" vector-effect="non-scaling-stroke"/); assert.match(q, /stroke-dasharray="8 8.8"/);
  // card gấp đôi: viewBox giữ toạ độ spec, khung svg giãn
  const big = C.render({ type: 'celem', spec: { v: 1, w: 400, h: 200, in: 'none', layers: [{ k: 'path', w: 100, h: 50, d: 'M0 0 L100 50' }] }, card: { x: 0, y: 0, w: 800, h: 400 } }, 1, 1, { brand: BR }).front;
  assert.match(big, /<svg width="200" height="100" viewBox="0 0 100 50"/);
  wellFormed(p); wellFormed(q);
});

test('rã: lớp mới mang theo nguyên vẹn, màu bóng / viền chuyển màu thành biến, chữ neon thành element riêng', () => {
  const spec = { v: 1, w: 400, h: 200, in: 'fade', layers: [
    { k: 'round', w: 400, h: 200, fill: 'rgba(255,255,255,.1)', backdrop: 16, sw: 3, stroke: { from: '#f0f', via: '#fff', to: '#0ff' } },
    { k: 'text', x: 0, y: 60, w: 400, h: 80, text: 'NEON', color: '#fff', shadow: [{ blur: 8, color: '#0ff' }, { blur: 20, color: '#0ff' }, { blur: 40, color: '#00f' }] },
    { k: 'path', x: 300, y: 0, w: 100, h: 100, d: 'M0 0 L100 100', stroke: '#ff0', sw: 4, blend: 'screen' }] };
  const r = X.explode({ type: 'celem', t0: 0, t1: 3, spec, card: { x: 100, y: 300, w: 400, h: 200 } }, { W: 720, H: 1280, brand: BR, grp: 'g1' });
  assert.deepEqual(r.missing, []);
  const els = r.elements; assert.equal(els.length, 3); assert.ok(els.every(e => e.type === 'celem' && C.check(e.spec).ok));
  const [box, txt, path] = els.map(e => e.spec.layers[0]);
  assert.equal(box.backdrop, 16); assert.ok(box.stroke.from.startsWith('$') && box.stroke.via.startsWith('$') && box.stroke.to.startsWith('$'));
  assert.equal(els[0].spec.vars[box.stroke.via.slice(1)], '#fff');
  assert.equal(txt.shadow.length, 3); assert.ok(txt.shadow.every(x => x.color.startsWith('$')));
  assert.equal(path.d, 'M0 0 L100 100'); assert.equal(path.blend, 'screen');
  // rã xong vẽ ra cùng CSS với khối gốc ở lớp đó
  assert.match(C.render(els[1], 1, 1, { brand: BR }).front, /text-shadow:0px 0px 8px #0ff,0px 0px 20px #0ff,0px 0px 40px #00f;/);
});

test('rã: quá 8 biến thì giữ màu cụ thể, không bỏ lớp', () => {
  const shadow = ['#100', '#200', '#300', '#400'].map(color => ({ blur: 4, color }));
  const spec = { v: 1, w: 300, h: 100, in: 'none', layers: [
    { k: 'rect', fill: { from: '#a00', via: '#b00', to: '#c00' }, sw: 2, stroke: { from: '#d00', via: '#e00', to: '#f00' }, shadow },
    { k: 'rect', fill: '#000' }] };
  const r = X.explode({ type: 'celem', t0: 0, t1: 2, spec, card: { x: 0, y: 0, w: 300, h: 100 } }, { W: 720, H: 1280, brand: BR, grp: 'g1' });
  assert.deepEqual(r.missing, []);
  const L = r.elements[0].spec.layers[0];
  assert.equal(Object.keys(r.elements[0].spec.vars).length, 8);
  assert.equal(L.shadow[2].color, '#300'); assert.equal(L.shadow[3].color, '#400');
});

test('prompt elem_make liệt kê khoá mới', () => {
  const mk = readSrc('scripts/elem_make.mjs');
  for (const k of ['"backdrop"', '"blend"', '"blur"', '"k":"path"', '"type":"radial"', '"via"', 'mảng ≤ 4 bóng', '"inset"']) assert.ok(mk.includes(k), k);
});
