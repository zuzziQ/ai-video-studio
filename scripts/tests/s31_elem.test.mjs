// S31 M217: element đủ để dựng lại thẻ mẫu — chữ có hộp rộng / căn / xuống dòng, màu và font thương hiệu '@…', ảnh dạng thẻ có
// tay nắm Rộng / Cao + bo góc / viền / khung cắt, icon đơn từ bộ icon của các gói, trễ vào (anim_delay) và đếm số qua bộ chung FX.
// So HTML đầu ra của từng element; dữ liệu cũ (không có trường mới) vẫn ra đúng chuỗi cũ (s28_anim.test.mjs giữ textLine cũ).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import vm from 'node:vm';
import { readSrc } from './_src.mjs';

const req = createRequire(import.meta.url);
const FX = req('../../engine/fx_registry.js');
const SH = req('../../engine/shape.js');
const CE = req('../../engine/celem.js');
const IC = req('../../engine/icon.js');
const SC = req('../../studio/features/09_stage.core.js');
const CC = req('../../studio/features/66_canvas_cmds.core.js');
const read = p => readSrc(new URL('../../' + p, import.meta.url));

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const E = {
  outCubic: k => 1 - Math.pow(1 - k, 3), inCubic: k => k * k * k,
  outExpo: k => (k >= 1 ? 1 : 1 - Math.pow(2, -10 * k)), inOutSine: k => -(Math.cos(Math.PI * k) - 1) / 2,
  outBack: (k, s = 1.70158) => 1 + (s + 1) * Math.pow(k - 1, 3) + s * Math.pow(k - 1, 2),
};
const prog = (t, t0, dur) => clamp((t - t0) / dur);
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const ctx = vm.createContext({ clamp, lerp, E, prog, esc, FX, CDN: '', MODULES: {}, url: p => p, emoji: ch => `<e>${ch}</e>`, rnd: () => .5 });
vm.runInContext(read('engine/vertical.js') + '\n;globalThis.__v = { textLine, stickerHTML, lines };', ctx);
const V = ctx.__v;

// ---- đếm số ----
test('countText: đếm từ 0, giữ đơn vị, dấu thập phân / nghìn kiểu Việt và kiểu Anh', () => {
  assert.equal(FX.countText('75 m²', 0, 1), '0 m²');
  assert.equal(FX.countText('75 m²', 1, 1), '75 m²');
  assert.equal(FX.countText('75 m²', 5, 1), '75 m²');
  const mid = FX.countText('75 m²', .5, 1); // nhịp chậm dần: nửa thời gian đã qua 7/8 giá trị
  assert.equal(mid, '66 m²');
  assert.equal(FX.countText('2,5 tỷ', 0, 1), '0,0 tỷ');
  assert.equal(FX.countText('Giá 2,5 tỷ', .5, 1), 'Giá 2,2 tỷ');
  assert.equal(FX.countText('1.200 khách', .5, 1), '1.050 khách');
  assert.equal(FX.countText('12,000 views', 0, 1), '0 views');
  assert.equal(FX.countText('1.234.567đ', .5, 1), '1.080.246đ');
  assert.equal(FX.countText('1.200,5', 0, 1), '0,0');
  assert.equal(FX.countText('Tầng 12', 0, 1), 'Tầng 0');
  assert.equal(FX.countText('Sổ hồng', 0, 1), 'Sổ hồng');
  assert.deepEqual(FX.countParse('2.5k'), { at: 0, raw: '2.5', v: 2.5, dec: '.', th: '', nd: 1 });
  assert.equal(FX.countDur({ count: true }), 1);
  assert.equal(FX.countDur({ count: 9 }), 5);
  assert.equal(FX.countDur({ count: 0 }), 0);
  assert.equal(FX.countDur({}), 0);
});

test('delayOf / brandTok / cssVal', () => {
  assert.equal(FX.delayOf({}), 0);
  assert.equal(FX.delayOf({ anim_delay: .4 }), .4);
  assert.equal(FX.delayOf({ anim_delay: -2 }), 0);
  assert.equal(FX.delayOf({ anim_delay: 99 }), 10);
  assert.equal(FX.brandTok('@primary'), '#FF5A36');
  assert.equal(FX.brandTok('@disp', 'font'), 'var(--disp)');
  assert.equal(FX.brandTok('@hack'), '');
  assert.equal(FX.brandTok('#123456'), '#123456');
  assert.equal(FX.cssVal('red" onload="x'), "red' onload='x");
  assert.equal(FX.cssVal('a;b<c>{d}\\'), 'abcd');
});

// ---- chữ ----
test('textLine: hộp rộng, căn, giãn dòng, xuống dòng', () => {
  const L = { text: 'Thông tin\ncăn hộ', t: 0, y: 600, x: 100, w: 400, align: 'left', lh: 1.3, anim: 'fade' };
  const h = V.textLine(L, 2, null);
  assert.match(h, /width:400px;white-space:pre-line;overflow-wrap:break-word;text-align:left;/);
  assert.match(h, /line-height:1.3;/);
  assert.match(h, /transform:translate\(0,-50%\)/);
  assert.match(h, /Thông tin\ncăn hộ/);
  const r = V.textLine({ ...L, align: 'right' }, 2, null);
  assert.match(r, /translate\(-100%,-50%\)/);
  // không hộp, căn trái: vẫn một dòng
  const n = V.textLine({ text: 'A', t: 0, y: 1, align: 'left' }, 2, null);
  assert.match(n, /white-space:nowrap;text-align:left;/);
  // cũ: không trường mới thì vẫn căn giữa một dòng
  const o = V.textLine({ text: 'A', t: 0, y: 1 }, 2, null);
  assert.match(o, /line-height:1.05;white-space:nowrap;letter-spacing/);
  assert.match(o, /translate\(-50%,-50%\)/);
});

test('textLine: chữ từng ký tự trong hộp gói theo từ để không ngắt giữa từ', () => {
  const h = V.textLine({ text: 'ab cd', t: 0, y: 1, w: 200, anim: 'type' }, .05, null);
  assert.match(h, /<span style="white-space:nowrap">(<span[^>]*>[a-z]<\/span>|[a-z]){2}<\/span> <span style="white-space:nowrap">/);
});

test('textLine: màu / font thương hiệu, chặn ngoặc kép', () => {
  const h = V.textLine({ text: 'A', t: 0, y: 1, color: '@primary', font: '@font' }, 2, null);
  assert.match(h, /color:#FF5A36;/);
  assert.match(h, /font-family:var\(--sans\);/);
  globalThis.BR = () => ({ primary: '#00AA00', disp: '"Bungee", sans-serif' }); // FX (require) đọc BR toàn cục như trong trình duyệt
  try {
    const b = V.textLine({ text: 'A', t: 0, y: 1, color: '@primary', font: '@disp' }, 2, null);
    assert.match(b, /color:#00AA00;/);
    assert.match(b, /font-family:'Bungee', sans-serif;/);
  } finally { delete globalThis.BR; }
  const q = V.textLine({ text: 'A', t: 0, y: 1, color: 'red" x="1' }, 2, null);
  assert.ok(!/x="1/.test(q));
});

test('textLine: anim_delay của dòng và của cảnh, đếm số', () => {
  const L = { text: '75 m²', t: 1, y: 1, anim: 'fade', anim_delay: .5, count: 1 };
  assert.equal(V.textLine(L, 1.4, null), '');
  assert.match(V.textLine(L, 1.5, null), />0 m²</);
  assert.match(V.textLine(L, 1.5, null), /tabular-nums/);
  assert.match(V.textLine(L, 3, null), />75 m²</);
  // trễ của cảnh text cộng vào mọi dòng
  const s = { type: 'text', t0: 0, t1: 5, anim_delay: .3, lines: [{ text: 'A', t: 0, y: 1 }] };
  assert.equal(V.lines(s, .2), '');
  assert.notEqual(V.lines(s, .4), '');
});

test('sticker: anim_delay', () => {
  const st = { src: '🔥', t: 1, anim_delay: .5 };
  assert.equal(V.stickerHTML(st, 1.3, null), '');
  assert.notEqual(V.stickerHTML(st, 1.6, null), '');
});

// ---- hình khối / element riêng ----
test('shape: màu thương hiệu, trễ vào', () => {
  const p = SH.shapeProps({ fill: '@accent', stroke: '@dark', stroke_w: 2 });
  assert.equal(p.fill, '#FFD84A');
  assert.equal(p.stroke, '#111214');
  assert.equal(SH.shapeProps({ fill: '@nope' }).fill, '#FFD84A');
  const s = { type: 'shape', card: { x: 0, y: 0, w: 100, h: 50 }, anim: 'fade', anim_delay: .4, t1: 5 };
  assert.equal(SH.shape(s, .3, .3).front, '');
  // sau trễ, cảnh vẽ như cảnh bắt đầu lúc trễ xong
  assert.equal(SH.shape(s, .6, .6).front, SH.shape({ ...s, anim_delay: 0 }, .2, .2).front);
});

test('celem: trễ vào cả element', () => {
  const spec = { v: 1, w: 200, h: 100, layers: [{ k: 'rect', x: 0, y: 0, w: 200, h: 100, fill: '@primary' }] };
  const s = { type: 'celem', spec, card: { x: 0, y: 0, w: 200, h: 100 }, anim_delay: .5, t1: 9 };
  const m = {}; vm.runInNewContext(read('engine/celem.js'), { MODULES: m, FX });
  assert.equal(m.celem(s, .4, .4).front, '');
  assert.match(m.celem(s, .9, .9).front, /^<div class="abs"/);
});

// ---- icon đơn ----
test('icon: bộ icon của gói, tên trần / có tiền tố, màu, trễ, chặn chuỗi lạ', () => {
  const ICONS = { area: '<path d="M3 9V3h6"/>', bed: '<path d="M3 18"/>' };
  IC.add('re', 'Bất động sản', Object.keys(ICONS), (n, sz, c, sw = 1.6) => `<svg width="${sz}" stroke="${c}" stroke-width="${sw}">${ICONS[n]}</svg>`);
  IC.add('pod', 'Podcast', ['mic', 'bed'], (n, sz, c) => `<svg data-set="pod" width="${sz}" stroke="${c}"></svg>`);
  assert.equal(IC.find('bed').set.id, 're');
  assert.equal(IC.find('pod:bed').set.id, 'pod');
  assert.equal(IC.find('pod:area'), null);
  assert.deepEqual(IC.list().map(s => s.id), ['re', 'pod']);
  const s = { type: 'icon', icon: 'area', x: 100, y: 200, size: 60, color: '@accent', anim: 'fade', t0: 0, t1: 3, cid: 's1' };
  const h = IC.icon(s, 2, 2).front;
  assert.match(h, /data-cid="s1"/);
  assert.match(h, /left:70px;top:170px;width:60px;height:60px;/);
  assert.match(h, /stroke="#FFD84A"/);
  assert.match(h, /stroke-width="1.6"/);
  assert.match(IC.icon({ ...s, sw: 3 }, 2, 2).front, /stroke-width="3"/);
  assert.match(IC.icon({ ...s, color: 'red" onload="x' }, 2, 2).front, /stroke="#FFFFFF"/);
  assert.equal(IC.icon({ ...s, anim_delay: 1 }, .5, .5).front, '');
  assert.match(IC.icon({ ...s, icon: 'zzz' }, 2, 2).front, /<circle/);
  // mọi bộ icon đăng ký là bộ đang có trong gói (không vẽ bộ mới)
  for (const [f, id] of [['realestate', 're'], ['podcast', 'pod'], ['broadcast', 'bc']]) assert.match(read(`engine/packs/${f}.js`), new RegExp(`ICONSET\\.add\\('${id}'`), f);
  assert.match(read('engine/index.html'), /<script src="celem.js"><\/script>\n<script src="icon.js"><\/script>/);
});

// ---- ảnh dạng thẻ ----
test('photo (thẻ): bo góc, viền, bóng, khung cắt, trễ', () => {
  const env = { TL: { width: 720, height: 1280 }, MODULES: {}, PACKS: [], CAPTION_STYLES: {}, FX, E, lerp, prog, clamp, esc,
    media: p => p, lines: () => '', cidOf: o => (o?.cid ? ` data-cid="${o.cid}"` : ''),
    fadeIO: (t, t0, t1, din = .3, dout = .25) => clamp(prog(t, t0, din)) * (t1 == null ? 1 : 1 - clamp(prog(t, t1 - dout, dout))), emoji: () => '', bob: () => '' };
  env.window = env; const c = vm.createContext(env);
  vm.runInContext(read('engine/packs/core.js'), c);
  const photo = env.MODULES.photo;
  const s = { type: 'photo', mode: 'card', src: 'a.jpg', t0: 0, t1: 4, cid: 's2', card: { x: 10, y: 20, w: 300, h: 200, r: 40 },
    border_w: 4, border_color: '@primary', shadow: false, fit: 'contain', ox: 20, oy: 80 };
  const h = photo(s, 2, 2).front;
  assert.match(h, /left:10px;top:20px;width:300px;height:200px;border-radius:40px;/);
  assert.match(h, /box-shadow:none;border:4px solid #FF5A36/);
  assert.match(h, /object-fit:contain;/);
  assert.match(h, /transform-origin:20% 80%/);
  assert.match(photo({ ...s, border_w: 0 }, 2, 2).front, /border:none/);
  assert.match(photo({ ...s, border_w: undefined, border_color: undefined, border: '2px solid red" x="' }, 2, 2).front, /border:2px solid red' x='/);
  // cũ: không trường mới → viền, bóng, khung cắt như trước
  const o = photo({ type: 'photo', mode: 'card', src: 'a.jpg', t0: 0, t1: 4 }, 2, 2).front;
  assert.match(o, /box-shadow:0 18px 44px rgba\(0,0,0,.45\);border:3px solid #fff/);
  assert.match(o, /object-fit:cover;.*transform-origin:50% 45%/);
  assert.equal(photo({ ...s, anim_delay: 1 }, .5, .5).front, '');
});

test('StageCore: ảnh dạng thẻ có tay nắm Rộng / Cao, toàn màn thì không', () => {
  assert.equal(SC.geoOf({ type: 'photo', mode: 'card' }), 'card');
  assert.equal(SC.geoOf({ type: 'photo' }), null);
  assert.equal(SC.geoOf('photo'), null);
  assert.equal(SC.geoOf('shape'), 'card');
  assert.ok(SC.canResize('scene', { type: 'photo', mode: 'card' }));
  assert.equal(SC.canResize('scene', { type: 'photo', mode: 'full' }), false);
  const s = { type: 'photo', mode: 'card', card: { x: 10, y: 20, w: 300, h: 200, r: 40 } };
  assert.deepEqual(SC.boxOf(s), { x: 10, y: 20, w: 300, h: 200 });
  SC.setBox(s, { x: 12, y: 22, w: 420, h: 180 });
  assert.deepEqual(s.card, { x: 12, y: 22, w: 420, h: 180, r: 40 });
  assert.deepEqual(SC.boxOf({ type: 'photo', mode: 'card' }), { x: 72, y: 281.6, w: 576, h: 357.1 });
});

test('animSet: Trễ vào, icon có khối Hoạt ảnh', () => {
  const o = {};
  CC.animSet(o, 'delay', .35); assert.equal(o.anim_delay, .35);
  CC.animSet(o, 'delay', 20); assert.equal(o.anim_delay, 10);
  CC.animSet(o, 'delay', 0); assert.equal('anim_delay' in o, false);
  assert.ok(CC.animCan({ kind: 'scene', obj: { type: 'icon' } }));
});
