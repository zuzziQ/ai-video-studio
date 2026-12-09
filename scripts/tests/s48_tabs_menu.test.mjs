// S48 M370 (L1): dự án đang mở gom vào nút "Dự án ▾" trên thanh trên; dải tab 32 px chỉ còn cho bộ clip; tab chết gom một dòng.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSrc } from './_src.mjs';

const src = readSrc('studio/features/58_tabs.js');

test('dải tab chỉ hiện khi dự án nằm trong bộ clip', () => {
  assert.match(src, /const show = inSet;/);
  assert.doesNotMatch(src, /TABS\.length >= 2 \|\| inSet/);
});

test('tab chết không vào dải tab, gom một dòng kèm nút Đóng hết', () => {
  assert.match(src, /const tabs = liveTabs\(\);/);
  assert.match(src, /dự án không còn trên máy<\/span><button data-a="clean">Đóng hết/);
  assert.match(src, /t\.exists !== false/);
});

test('menu có role, phím Esc / mũi tên và đóng khi bấm ra ngoài', () => {
  assert.match(src, /setAttribute\('role', 'menu'\)/);
  assert.match(src, /e\.key === 'Escape'/);
  assert.match(src, /e\.key === 'ArrowDown'/);
  assert.match(src, /mousedown/);
});

test('phím tắt Ctrl+Alt+mũi tên bỏ qua tab chết; CSS dùng token, không màu thô', () => {
  assert.match(src, /liveTabs\(\)\.length < 2/);
  const css = src.slice(src.indexOf('#ptsw {'), src.indexOf('.g0 {'));
  assert.ok(css.length > 200);
  assert.doesNotMatch(css, /#[0-9a-f]{3,6}\b|rgba?\(\s*\d/i);
});
