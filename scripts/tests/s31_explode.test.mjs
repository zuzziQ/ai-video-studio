// S31 M218: rã module thành nhóm element (engine/explode.js).
// CI: test cấu trúc (đủ loại element, cùng grp / grp_name, thời gian trong scene, celem qua CELEM.check, không ngoặc kép trong giá
// trị đi vào style, phủ được ≥ 40 / 505 scene của 88 mẫu). So khung (chạy tay, cần Chrome): S31_FRAMES=1 node --test
// scripts/tests/s31_explode.test.mjs — render khung đã ổn định của scene module và của nhóm rã trên engine headless (khung nhỏ),
// đỏ khi bản rã lệch module quá ngưỡng (so với độ lệch module ↔ khung trống).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readSrc } from './_src.mjs';

const req = createRequire(import.meta.url);
const X = req('../../engine/explode.js');
const CE = req('../../engine/celem.js');
const GC = req('../../studio/features/88_group.core.js');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const V = { W: 720, H: 1280 }, L = { W: 1280, H: 720 };
const ELEM = new Set(['text', 'shape', 'photo', 'icon', 'celem', 'sticker']);

// Ca mẫu: tham số giống mẫu thật (templates/*.json) cho mỗi loại có bộ chuyển
const CASES = [
  ['top_item', V, { type: 'top_item', t0: 1, t1: 5, rank: 5, name: 'Học 25 phút', reason: 'Nghỉ 5 phút giữa các phiên', emoji: '⏱️' }],
  ['top_item giá', V, { type: 'top_item', t0: 1, t1: 5, rank: 1, name: 'Phở Hà Nội', reason: 'Nước dùng ninh 12 tiếng', emoji: '🍜', price: '45.000đ', score: 9 }],
  ['top_number', V, { type: 'top_number', t0: 1, t1: 5, rank: 3, name: 'Hội An' }],
  ['kinetic_hook', V, { type: 'kinetic_hook', t0: 1, t1: 5, text: 'Bạn đang gặp', text2: 'vấn đề này?', upper: true }],
  ['kinetic_cta', V, { type: 'kinetic_cta', t0: 1, t1: 5, text: 'Bấm mua ngay', tap_t: 4.6, handle: '@shop.cua.ban' }],
  ['kinetic_slam', V, { type: 'kinetic_slam', t0: 1, t1: 5, count: { to: 70, suffix: '%' }, top: 'tiết kiệm', bottom: 'thời gian' }],
  ['kinetic_words', V, { type: 'kinetic_words', t0: 1, t1: 5, bg: 'arc', words: [{ text: 'mất', t: 1.02, tier: 's', align: 'left' }, { text: 'hàng giờ', t: 1.3, tier: 'l', hl: true }, { text: 'mỗi ngày', t: 1.5, tier: 's', align: 'right' }] }],
  ['re_specs', V, { type: 're_specs', t0: 1, t1: 5, x: 360, y: 650, size: 60, title: 'Thông tin căn hộ' }],
  ['re_specs ngang', L, { type: 're_specs', t0: 1, t1: 5, x: 1000, y: 330, size: 52, title: 'Thông tin căn hộ', items: [{ icon: 'area', value: '98 m²', label: 'Diện tích' }, { icon: 'bed', value: '3', label: 'Phòng ngủ' }, { icon: 'bath', value: '2', label: 'WC' }] }],
  ['re_price', V, { type: 're_price', t0: 1, t1: 5, x: 360, y: 700, size: 60, value: '3,25', unit: 'tỷ', old: '3,6 tỷ', per_m2: '~ 43 triệu/m²', ribbon: 'GIÁ TỐT' }],
  // S31 M220
  ['re_title', V, { type: 're_title', t0: 1, t1: 5, x: 360, y: 800, size: 60, tag: 'NHÀ PHỐ 1 TRỆT 2 LẦU', name: 'Nhà phố mặt tiền', sub: 'Khu dân cư hiện hữu (ví dụ)', address: 'Đường số 1, Phường, Thành phố' }],
  ['re_agent', V, { type: 're_agent', t0: 1, t1: 5, x: 360, y: 680, size: 60, cta: 'Gọi xem nhà' }],
  ['re_agent dải', V, { type: 're_agent', t0: 1, t1: 5, mode: 'lower', x: 30, y: 800, size: 60 }],
  ['re_gallery', V, { type: 're_gallery', t0: 1, t1: 4, mode: 'full', per: .75, images: ['media/living.jpg', 'media/bedroom.jpg', 'media/kitchen.jpg', 'media/facade.jpg'], labels: ['Phòng khách', 'Phòng ngủ', 'Bếp', 'Mặt tiền'] }],
  ['re_gallery thẻ', V, { type: 're_gallery', t0: 1, t1: 3.6, mode: 'card', x: 360, y: 560, size: 60, images: ['media/facade.jpg', 'media/living.jpg', 'media/kitchen.jpg'], labels: ['Mặt tiền', 'Phòng khách', 'Bếp'] }],
  ['rv_product', V, { type: 'rv_product', t0: 1, t1: 5, x: 360, y: 500, size: 100, image: 'media/serum.png', name: 'Tên sản phẩm', brand: 'Thương hiệu của bạn', price: '299.000đ', old_price: '450.000đ', badge: 'SALE' }],
  ['rv_verdict', V, { type: 'rv_verdict', t0: 1, t1: 5, x: 360, y: 640, size: 100, verdict: 'buy', sub: 'Số lượng có hạn' }],
  ['rv_callout', V, { type: 'rv_callout', t0: 1, t1: 5, px: 360, py: 300, x: 170, y: 180, size: 100, text: 'Giảm 33%', sub: 'chỉ hôm nay (ví dụ)', w: 240 }],
  ['rv_coupon', V, { type: 'rv_coupon', t0: 1, t1: 5, x: 360, y: 520, size: 100, discount: '50K', sub: 'cho đơn từ 299K', code: 'MAVIDU50', expiry: 'HSD: ngày/tháng', logo: '🎁', shop: 'Shop của bạn' }],
  ['rv_price_compare', V, { type: 'rv_price_compare', t0: 1, t1: 5, x: 360, y: 470, size: 100, stagger: .2, shops: [{ shop: 'Giá niêm yết', icon: '🏷️', price: '450.000đ', note: '' }, { shop: 'Giá thường', icon: '🛒', price: '350.000đ', note: '' }, { shop: 'Hôm nay', icon: '🔥', price: '299.000đ', note: 'Kèm quà' }] }],
  ['rv_rating_bar', V, { type: 'rv_rating_bar', t0: 1, t1: 5, x: 360, y: 470, size: 100, stagger: .15, items: [{ label: 'Thiết kế', score: 9, icon: '🎨' }, { label: 'Pin', score: 8.5, icon: '🔋' }, { label: 'Camera', score: 7.5, icon: '📷' }, { label: 'Hiệu năng', score: 8.5, icon: '⚡' }, { label: 'Giá', score: 7, icon: '💰' }] }],
  ['hf:cta-lockup', V, { type: 'hf', block: 'cta-lockup', t0: 1, t1: 5, y: 640, hideCaptions: true, vars: { action_line: 'Đặt lịch hôm nay', button_label: 'Nhận tư vấn miễn phí', microcopy: 'Ưu đãi cho 20 khách đầu' } }],
  // S31 M221
  ['kinetic_zoomcut', V, { type: 'kinetic_zoomcut', t0: 1, t1: 4, word: 'ĐÁNG MUA', word_t: 1.2, scale: 1.5, grade: 'bw' }],
  ['kinetic_broll', V, { type: 'kinetic_broll', t0: 1, t1: 4, layout: 'split', broll: { id: 'ai--neural--ember' }, keyword: 'MỚI', sub: 'ra mắt' }],
  ['kinetic_broll ngang', L, { type: 'kinetic_broll', t0: 1, t1: 4, layout: 'split', broll: { id: 'ai--neural--ember' }, keyword: 'điểm cộng', kw_t: 1.4 }],
  ['kinetic_emoji', V, { type: 'kinetic_emoji', t0: 1, t1: 3.5, emojis: ['😱', '🤯', '⚡'], x: 540, y: 330, keep: false }],
  ['news_lowerthird', V, { type: 'news_lowerthird', t0: 1, t1: 5, name: 'Tên của bạn', title: 'Chuyên viên tư vấn BĐS', tag: 'Phân tích' }],
  ['news_lowerthird ngang', L, { type: 'news_lowerthird', t0: 1, t1: 5, name: 'Nguyễn Văn A', title: 'Phóng viên', size: 90 }],
  ['news_headline', V, { type: 'news_headline', t0: 1, t1: 5, tag: 'Thị trường', text: 'Tiêu đề tin: khu vực nào đang được quan tâm? (mẫu)', sub: 'Số liệu cần dẫn nguồn' }],
  ['mt_seoul_word', V, { type: 'mt_seoul_word', t0: 1, t1: 4, text: 'sương mù', family: 'serif', sub: 'mỗi sáng sớm', y: 600 }],
  ['mt_seoul_word sans', V, { type: 'mt_seoul_word', t0: 1, t1: 4, text: 'không', family: 'sans', caps: true, sub: 'kẹt xe', sub_pos: 'above-left', y: 600 }],
  ['mt_result_card', V, { type: 'mt_result_card', t0: 1, t1: 4, surface: 'navy', kicker: 'hôm nay mình kể về', big: 'TẤM VÉ CŨ' }],
  ['mt_result_card viết tay', V, { type: 'mt_result_card', t0: 1, t1: 4, surface: 'kraft', kicker: 'mỗi chuyến đi giữ lại', script: 'một tờ giấy', note: 'và một nụ cười', stamp: { text: 'NGÀY 1', at: 1.4 } }],
  ['hf:cta-lockup ngang', L, { type: 'hf', block: 'cta-lockup', t0: 1, t1: 5, hideCaptions: true, vars: { action_line: 'Chốt đơn ngay', button_label: 'Đặt hàng', microcopy: 'Freeship hôm nay' } }],
];

// mọi chuỗi đi vào style="…" (màu, font, nền) không được có ngoặc kép (dev-memory ai-video-studio-053)
function styleStrings(o, out = []) {
  for (const [k, v] of Object.entries(o || {})) {
    if (/^(color|font|fill|stroke|from|to|border_color)$/.test(k) && typeof v === 'string') out.push(v);
    else if (v && typeof v === 'object') styleStrings(v, out);
  }
  return out;
}

test('mỗi bộ chuyển ra một nhóm element hợp lệ', () => {
  for (const [name, dim, s] of CASES) {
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
    // phần module giữ lại (C44) không còn chữ đã rã
    const rest = r.elements.filter(e => e.type === s.type);
    assert.ok(rest.length <= 1, name);
  }
});

test('chữ rã giữ nội dung, thời gian vào lần lượt và đếm số', () => {
  const txt = s => X.explode(s, V).elements.filter(e => e.type === 'text').map(e => e.lines[0]);
  const it = txt(CASES[0][2]);
  assert.deepEqual(it.map(l => l.text), ['Hạng 5', 'Học 25 phút', 'Nghỉ 5 phút giữa các phiên']);
  assert.ok(it[1].anim_delay > it[0].anim_delay && it[2].anim_delay > it[1].anim_delay);
  assert.ok(it.every(l => l.align === 'left' && l.x === it[0].x));
  const slam = txt(CASES[5][2]);
  assert.equal(slam.find(l => l.text === '70%').count, .8);
  const pr = txt(CASES[9][2]);
  assert.equal(pr.find(l => l.text === '3,25').count, 1.4);
  const w = txt(CASES[6][2]);
  assert.deepEqual(w.map(l => l.text), ['mất', 'hàng giờ', 'mỗi ngày']);
  assert.ok(Math.abs(w[1].anim_delay - .3) < 1e-9 && w[0].x < w[1].x && w[2].x > w[0].x);
});

test('màu / font thương hiệu giữ dạng @… khi brand có khoá đó', () => {
  const s = CASES[7][2];
  const plain = JSON.stringify(X.explode(s, V).elements), br = JSON.stringify(X.explode(s, { ...V, brand: { accent: '#00AAFF', light: '#EEEEEE', disp: 'Lora' } }).elements);
  assert.ok(!plain.includes('"@accent"') && plain.includes('#C9A35B'));
  assert.ok(br.includes('"@accent"') && br.includes('"@light"') && br.includes('"@disp"'));
  assert.ok(br.includes('rgba(0,170,255,'), 'màu pha độ mờ tính từ brand');
  const k = JSON.stringify(X.explode(CASES[3][2], { ...V, brand: { accent: '#123456' } }).elements);
  assert.ok(k.includes('"@accent"'));
});

test('scene không có bộ chuyển: ok false; ẩn / khoá đi theo; keep giữ', () => {
  assert.equal(X.explode({ type: 'sc_callout', t0: 0, t1: 2 }, V).ok, false);
  assert.equal(X.explode({ type: 'hf', block: 'glass-hero', t0: 0, t1: 2 }, V).ok, false);
  assert.equal(X.has({ type: 'hf', block: 'cta-lockup' }), true);
  assert.equal(X.has({ type: 'rv_verdict', hf: 'x' }), false, 'scene thường mang hf lạ: không rã');
  assert.equal(X.has({ type: 'top_item' }), true);
  const r = X.explode({ ...CASES[0][2], hidden: true, keep: true }, V);
  assert.ok(r.elements.every(e => e.hidden && e.keep));
});

test('nhóm rã đi qua GroupCore.remapGroups thành id mới không trùng', () => {
  const scenes = [{ type: 'text', grp: 'g1' }, { type: 'text', grp: 'g1' }];
  const els = X.explode(CASES[0][2], { ...V, grp: 'g1' }).elements;
  GC.remapGroups(els, scenes);
  const ids = new Set(els.map(e => e.grp));
  assert.equal(ids.size, 1);
  assert.ok(!ids.has('g1'));
});

test('phủ được ≥ 40 / 505 scene của 88 mẫu', () => {
  let n = 0, ok = 0;
  for (const f of fs.readdirSync(path.join(ROOT, 'templates')).filter(f => f.endsWith('.json'))) {
    const j = JSON.parse(readSrc(path.join(ROOT, 'templates', f)));
    // mẫu bản 2 (M219): các phần đã rã (xpl) của một nhóm tính là một scene module gốc đã phủ
    const done = new Set();
    for (const s of j.scenes || []) {
      if (s.xpl) { if (!done.has(s.grp)) { done.add(s.grp); n++; ok++; } continue; }
      n++; if (X.explode(s, V).ok) ok++;
    }
  }
  console.log(`explode phủ ${ok}/${n} scene mẫu`);
  assert.ok(n >= 500 && ok >= 40, `${ok}/${n}`);
});

// ---------------------------------------------------------------- so khung (chạy tay)
const FRAMES = process.env.S31_FRAMES === '1';
test('so khung module ↔ nhóm rã (S31_FRAMES=1)', { skip: !FRAMES && 'chạy tay: S31_FRAMES=1' }, async () => {
  const { default: puppeteer } = await import('puppeteer-core');
  const { findChrome } = await import('../platform.mjs');
  const { launchChrome } = await import('../render_hw.mjs');
  const { browser } = await launchChrome(puppeteer, { executablePath: findChrome(), quiet: true });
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
    const rows = [];
    for (const [name, dim, s] of CASES) {
      const vert = dim.H > dim.W, w = vert ? 270 : 480, h = vert ? 480 : 270;
      const tl = scenes => ({ width: w, height: h, duration: 6, fps: 30, scenes, clips: [], captions: [], fx: [], brand: {}, design: [dim.W, dim.H] });
      const t = s.t0 + 2.3;
      const els = X.explode(s, { ...dim, grp: 'g1' }).elements;
      const [m, e, z] = [await shot(tl([s]), t, w, h), await shot(tl(els), t, w, h), await shot(tl([]), t, w, h)];
      const dME = await page.evaluate((p, q) => __diff(p, q), m, e), dMZ = await page.evaluate((p, q) => __diff(p, q), m, z);
      rows.push({ name, dME: +dME.toFixed(2), dMZ: +dMZ.toFixed(2), k: +(dME / Math.max(.01, dMZ)).toFixed(2) });
      if (process.env.S31_FRAMES_OUT) for (const [k, u] of [['m', m], ['e', e]]) fs.writeFileSync(path.join(process.env.S31_FRAMES_OUT, `${name.replace(/[\s:]/g, '_')}_${k}.png`), Buffer.from(u.split(',')[1], 'base64'));
    }
    console.table(rows);
    // ngưỡng: bản rã phải gần module hơn hẳn khung trống (k = Δ(module, rã) / Δ(module, trống))
    for (const r of rows) assert.ok(r.dMZ > .5 && r.k <= .45, `${r.name}: lệch ${r.dME} / ${r.dMZ} (k ${r.k})`);
  } finally { await browser.close(); }
});
