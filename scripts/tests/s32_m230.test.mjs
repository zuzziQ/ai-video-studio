// S32 M230: Thuộc tính chia mục rõ — thứ tự cố định theo nhóm, mục chính + Vị trí mở sẵn, nhóm Nâng cao cuối, Gập hết / Mở hết,
// đầu mục dạng thẻ và ô / thanh trượt đủ lớn (studio/features/68_sections.core.js + studio.js + studio.css).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { readSrc } from './_src.mjs';

const C = createRequire(import.meta.url)('../../studio/features/68_sections.core.js');
const read = f => readSrc(new URL('../../' + f, import.meta.url));
const keys = tabs => C.normalize(tabs.map(([k, l]) => [k, l || k, ''])).map(s => s.key);

test('thứ tự theo nhóm: Núm, mục chính (kể cả mục của tính năng), Vị trí, Hoạt ảnh, Màu, Thời gian, Nâng cao', () => {
  // icon trước M230: mục Icon đứng cuối sau Keyframe / Mặt nạ / Nâng cao
  assert.deepEqual(keys([['time'], ['pos'], ['json'], ['kf'], ['mask'], ['elicon'], ['knobs']]),
    ['knobs', 'elicon', 'pos', 'time', 'kf', 'mask', 'json']);
  // clip: Cơ bản, Hoạt ảnh, Chuyển cảnh, Màu, Hiệu chỉnh, Bám mặt, Tốc độ, Âm thanh, Keyframe, Mặt nạ
  assert.deepEqual(keys([['basic'], ['speed'], ['audio'], ['color'], ['trans'], ['anim'], ['bake'], ['reframe'], ['mask'], ['kfclip']]),
    ['basic', 'anim', 'trans', 'color', 'bake', 'reframe', 'speed', 'audio', 'kfclip', 'mask']);
  // chữ: Cơ bản trước mục Hộp chữ của tính năng; cùng hạng giữ thứ tự đăng ký
  assert.deepEqual(keys([['basic'], ['anim'], ['pos'], ['time'], ['kf'], ['elbox'], ['knobs']]), ['knobs', 'basic', 'elbox', 'pos', 'anim', 'time', 'kf']);
  assert.deepEqual(keys([['zz'], ['aa'], ['basic']]), ['basic', 'zz', 'aa']);
  const s = C.normalize([['kf', 'K', ''], ['basic', 'B', ''], ['json', 'J', '']]);
  assert.deepEqual(s.map(x => x.adv), [false, true, true], 'adv = nhóm Nâng cao (vạch "Nâng cao" trước mục đầu)');
  assert.equal(C.rankOf('pos-2'), C.RANK.pos, 'hậu tố giữ hạng');
  assert.equal(C.rankOf('la'), C.MAIN_RANK);
});

test('mở sẵn khi chưa bấm: mục chính đầu tiên + Vị trí; Núm và mục khác gập', () => {
  const d = tabs => [...C.defaults(C.normalize(tabs.map(k => [k, k, ''])))].sort();
  assert.deepEqual(d(['knobs', 'time', 'pos', 'elicon', 'kf']), ['elicon', 'pos']);
  assert.deepEqual(d(['knobs', 'basic', 'elbox', 'pos', 'anim']), ['basic', 'pos']);
  assert.deepEqual(d(['basic', 'speed', 'color']), ['basic'], 'clip: không có Vị trí');
  assert.deepEqual(d(['speed', 'color']), ['color'], 'không có mục chính: mục đầu');
  assert.deepEqual(d(['knobs']), ['knobs'], 'chỉ có Núm thì Núm mở');
  assert.deepEqual([...C.defaults([])], []);
  // trạng thái đã nhớ thắng mặc định, theo loại element
  const st = C.setOpen({}, 'scene:icon', 'pos', false);
  assert.equal(C.isOpen(st, 'scene:icon', 'pos', true), false);
  assert.equal(C.isOpen(st, 'scene:shape', 'pos', true), true);
});

test('Gập hết / Mở hết ghi mọi khoá của loại, không đụng loại khác, không sửa trạng thái cũ', () => {
  const st0 = { line: { basic: true }, cap: { pos: true } };
  const st = C.setAll(st0, 'line', ['basic', 'pos', 'anim'], false);
  assert.deepEqual(st.line, { basic: false, pos: false, anim: false });
  assert.deepEqual(st.cap, { pos: true });
  assert.deepEqual(st0.line, { basic: true });
  assert.deepEqual(C.setAll(null, 'x', ['a'], true), { x: { a: true } });
});

test('studio.js: mặc định theo SectCore.defaults, vạch Nâng cao, nút Gập hết, Thời gian tách khỏi Vị trí', () => {
  const s = read('studio/studio.js');
  for (const x of ['SC.defaults(secs)', 'class="isec-grp"', 'data-act="secall"', "a === 'secall'", 'SectCore.setAll(', "['time', 'Thời gian', timeBlock(c)]",
    "onlyTime ? ['time', 'Thời gian', basic]", "'Vị trí & cỡ'", 'class="isecnav"'])
    assert.ok(s.includes(x), `studio.js thiếu ${x}`);
  assert.doesNotMatch(s, /SC\.isOpen\(st, kind, s\.key, i === 0\)/, 'không còn "chỉ mục đầu mở"');
  assert.doesNotMatch(s, /\['pos', 'Vị trí', posBlock\(c\) \+ timeBlock\(c\)\]/);
});

test('studio.css: đầu mục là thẻ 40px, tiêu đề con nhỏ hơn, chip một hàng 28px, ô ≥ 32px, núm thanh trượt 16px', () => {
  const css = read('studio/studio.css');
  const rule = sel => { const i = css.indexOf(sel + ' {'); assert.ok(i >= 0, `thiếu ${sel}`); return css.slice(i, css.indexOf('}', i)); };
  assert.match(rule('.isec-h'), /min-height: var\(--h-sm\)/); // S41 M263: đầu mục 28px
  assert.match(rule('.isec-h'), /background: rgb\(var\(--color-surface-muted\)\)/);
  assert.match(rule('.isec'), /border: 1px solid rgb\(var\(--color-line-strong\)\)/);
  assert.match(rule('.isec:focus-within'), /--color-accent-text/);
  assert.match(rule('#insp .isec-b .sh'), /text-transform: uppercase/);
  assert.match(rule('.isecbar'), /flex-wrap: nowrap/);
  assert.match(rule('.isecbar button'), /height: var\(--h-sm\)/);
  assert.match(rule('#insp :is(select, input[type=text], input[type=number], input:not([type]))'), /min-height: var\(--h-md\)/);
  assert.match(rule('#insp input[type=range]::-webkit-slider-thumb'), /width: 16px; height: 16px/);
  assert.match(read('studio/features/85_kfprops.js'), /#insp \.kfdia \{[^}]*width:var\(--space-6\); height:var\(--space-6\)/);
});
