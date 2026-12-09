// S48 M372 (L5): dự án chưa có clip → timeline mặc định Gọn (120 px) thay vì Đầy đủ (300 px); mức người dùng đã chọn luôn thắng.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readSrc } from './_src.mjs';

const L = createRequire(import.meta.url)('../../studio/features/76_layout.core.js');

test('rỗng + chưa chọn mức → Gọn, có clip → Đầy đủ (Chuyên nghiệp)', () => {
  assert.equal(L.compute({ mode: 'pro', width: 1600, empty: true }).tl, 'compact');
  assert.equal(L.compute({ mode: 'pro', width: 1600, empty: false }).tl, 'full');
  assert.equal(L.compute({ mode: 'pro', width: 1600 }).tl, 'full');
});

test('mức đã chọn thắng; Cơ bản vẫn là dải tua', () => {
  assert.equal(L.compute({ mode: 'pro', width: 1600, empty: true, tl: 'full' }).tl, 'full');
  assert.equal(L.compute({ mode: 'basic', width: 1600, empty: true }).tl, 'strip');
  assert.equal(L.tlHeight('compact', 300, 900), 120);
});

test('76_layout.js truyền empty và tính lại khi clip đầu xuất hiện', () => {
  const s = readSrc('studio/features/76_layout.js');
  assert.match(s, /empty: isEmpty\(\)/);
  assert.match(s, /isEmpty\(\) !== !!cur\?\.empty/);
});
