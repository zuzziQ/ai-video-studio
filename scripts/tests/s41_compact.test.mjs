// S41 M263: control gọn — ô màu 22px + popover (colorCell), thanh trượt dùng chung (slider / pair), bỏ tiêu đề trùng tên mục.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readSrc } from './_src.mjs';

const req = createRequire(import.meta.url);
const C = req('../../studio/features/00_compact.core.js');
const SC = req('../../studio/features/68_sections.core.js');
const read = f => readSrc(new URL('../../' + f, import.meta.url));

test('hex chuẩn hoá #abc / aabbcc, bỏ giá trị không phải màu', () => {
  assert.equal(C.hex('#abc'), '#AABBCC');
  assert.equal(C.hex('ff5a36'), '#FF5A36');
  for (const v of ['', null, '@primary', 'none', '$bg', '#12345']) assert.equal(C.hex(v), '');
});

test('colorCell: một ô vuông + ô ẩn mang đúng thuộc tính cũ của tính năng', () => {
  const h = C.colorCell('data-shc="fill"', '#ff0000', 'Màu nền');
  assert.match(h, /<button type="button" class="swatch" data-ccell data-dfill="#FF0000"/);
  assert.match(h, /<input type="hidden" data-shc="fill" value="#ff0000" data-clabel="Màu nền">/);
  assert.doesNotMatch(h, /type="color"/);
  assert.doesNotMatch(h, /style=/); // màu đi qua data-dfill (applyDyn), không style nội tuyến
  assert.doesNotMatch(h, /data-corig/); // không có orig thì popover không có nút Gốc
  const none = C.colorCell('data-f="color"', '', 'Màu chữ', { orig: '' });
  assert.match(none, /swatch swatch--none/); assert.match(none, /data-corig=""/); assert.match(none, /aria-label="Màu chữ: gốc"/);
  assert.match(C.colorCell('data-x', '#fff', 'A', { disabled: true }), / disabled><\/button>/);
  assert.match(C.colorCell('data-x', '#fff', '"><b>'), /title="&quot;&gt;&lt;b&gt; #FFFFFF"/);
});

test('popover: thương hiệu, bảng màu, picker, hex, Gốc; màu đang dùng được đánh dấu', () => {
  const h = C.popoverHtml({ label: 'Màu chữ', cur: '#fcdb36', brand: [{ v: '#ff5a36', label: 'Màu chính' }, { v: 'oops' }], swatch: ['#FFFFFF', '#FCDB36'], orig: '' });
  assert.match(h, /Thương hiệu<\/small><div class="ccp-sw"><button type="button" data-ccv="#FF5A36"/);
  assert.equal((h.match(/data-ccv="#/g) || []).length, 3); // màu hỏng bị bỏ
  assert.match(h, /data-ccv="#FCDB36" data-dfill="#FCDB36" class="on"/);
  assert.match(h, /<input type="color" data-ccpick value="#FCDB36"/);
  assert.match(h, /data-cchex value="#FCDB36"/);
  assert.match(h, /data-ccv="" data-ccorig class="" title="Về màu gốc">Gốc/);
  const bare = C.popoverHtml({ swatch: ['#000000'] });
  assert.doesNotMatch(bare, /Thương hiệu/); assert.doesNotMatch(bare, /Gốc/);
});

test('slider: một hàng .slrow giữ thuộc tính, ô giá trị và cấu trúc span/input/b mà handler cũ đọc', () => {
  const h = C.slider('data-cf="zoom"', 1.2, 1, 3, .05, 'Phóng to', '1.2×', { vattr: 'data-v="zoom"' });
  assert.equal(h, '<div class="slrow"><span>Phóng to</span><input type="range" data-cf="zoom" min="1" max="3" step="0.05" value="1.2"><b data-v="zoom">1.2×</b></div>');
  assert.match(C.slider('data-a', 3, 0, 5, 1, 'A'), /<b>3<\/b>/);
  assert.match(C.slider('data-a', 3, 0, 5, 1, 'Trễ', '3s', { aria: true, half: true }), /^<div class="slrow slrow--half">.*aria-label="Trễ"/);
  assert.equal(C.pair('<a>', '<b>'), '<div class="slpair"><a><b></div>');
  assert.match(C.pair('1', '2', '3'), /slpair slpair--3/);
  assert.equal(C.iconBtn('data-act="dup"', 'ti-copy', 'Nhân bản'), '<button type="button" class="ib" data-act="dup" title="Nhân bản" aria-label="Nhân bản"><i class="ti ti-copy"></i></button>');
});

test('SectCore.dedupe: bỏ tiêu đề khối trùng tên mục hoặc khi mục chỉ có một khối, giữ (i)', () => {
  const one = '<section><div class="sh"><i class="ti ti-arrows-move"></i>Vị trí và cỡ</div><div class="row"></div></section>';
  assert.equal(SC.dedupe('Vị trí & cỡ', one), '<section><div class="row"></div></section>');
  const two = '<section><div class="sh">Khung hình</div>a</section><section><div class="sh">Cắt nguồn</div>b</section>';
  assert.equal(SC.dedupe('Cơ bản', two), two);
  const same = '<section><div class="sh">Chuyển cảnh</div>a</section><section><div class="sh">Khác</div>b</section>';
  assert.equal(SC.dedupe('Chuyển cảnh', same), '<section>a</section><section><div class="sh">Khác</div>b</section>');
  const tipd = '<section><div class="sh">Thời gian (giây) <span class="tip" tabindex="0"><i></i><span class="tip-pop">x</span></span></div>b</section>';
  assert.match(SC.dedupe('Thời gian', tipd), /^<section><div class="sh sh--bare"><span class="tip"/);
  assert.equal(SC.dedupe('X', '<div>không có section</div>'), '<div>không có section</div>');
});

test('nối vào Studio: không còn input type=color thô ở các chỗ M263, slider dùng chung, cột phải gọn', () => {
  const js = read('studio/studio.js');
  for (const x of ["colorCell('data-f=\"color\"'", "colorCell('data-f=\"bg\"'", 'colorCell(`data-brand=', 'slPair(rng(\'ox\'', 'acts acts--icons', 'seg3 seg--icon', 'SC.dedupe(s.label, s.html)', "window.CompactCore?.close?.()"]) assert.ok(js.includes(x), x);
  assert.doesNotMatch(js, /data-f="pct" min="20" max="300"/); // bỏ slider Cỡ lặp ô Cỡ %
  assert.doesNotMatch(js, /Trong vùng an toàn, không che mặt/); // QC chỉ hiện khi có cảnh báo
  const inspector = js.slice(js.indexOf('// ---------- inspector ----------'), js.indexOf('function renderInspector()'));
  assert.doesNotMatch(inspector, /<input type="color" data-/); // chỉ còn nhánh dự phòng khi CompactCore chưa nạp
  for (const f of ['64_shapes', '72_celem', '51_brands', '61_mask', '89_elem']) assert.doesNotMatch(read(`studio/features/${f}.js`), /<input type="color"/, f);
  for (const f of ['60_keyframes', '61_mask', '64_shapes', '72_celem', '81_clipanim', '82_color', '83_anim', '85_kfprops', '86_bake', '89_elem']) {
    const t = read(`studio/features/${f}.js`);
    assert.ok(/\b(S|Studio)\.slider\(/.test(t), f + ' dùng Studio.slider');
    assert.doesNotMatch(t, /<div class="slrow"><span>\$\{/, f + ' còn bản dựng slider riêng');
  }
  const css = read('studio/studio.css'), tok = read('studio/theme/tokens.css');
  assert.match(tok, /--swatch: 22px/);
  assert.match(css, /\.ccell \.swatch \{ width: var\(--swatch\); height: var\(--swatch\)/);
  assert.match(css, /\.isec-h \{ width: 100%; min-height: var\(--h-sm\)/);
  assert.match(css, /\.slrow\.slrow--half/);
});
