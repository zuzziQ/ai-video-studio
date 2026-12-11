// S48 M385 — bố cục điện thoại cho editor (cửa sổ < 720 px).
// run: node --test scripts/tests/s48_phone_layout.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readSrc } from './_src.mjs';

const LC = createRequire(import.meta.url)('../../studio/features/76_layout.core.js');

test('isPhone: dưới 720 px, giá trị lạ không phải điện thoại', () => {
  assert.equal(LC.PHONE, 720);
  assert.equal(LC.isPhone(360), true); assert.equal(LC.isPhone(719), true);
  assert.equal(LC.isPhone(720), false); assert.equal(LC.isPhone(1024), false);
  assert.equal(LC.isPhone(0), false); assert.equal(LC.isPhone(NaN), false); assert.equal(LC.isPhone(undefined), false);
});

test('compute ở điện thoại: thư viện ngăn trượt (cả hai chế độ), cột phải ẩn tới khi mở, timeline gọn', () => {
  for (const mode of ['basic', 'pro']) {
    const r = LC.compute({ mode, width: 360, ratio: 9 / 16 });
    assert.equal(r.phone, true); assert.equal(r.lib, 'flyout'); assert.equal(r.right, 'none'); assert.equal(r.tl, 'compact'); assert.equal(r.narrow, true);
    assert.equal(LC.compute({ mode, width: 360, phoneRight: 'open' }).right, 'panel');
  }
});

test('compute ở màn rộng không đổi: không phone, Chuyên nghiệp có hai cột, phoneRight bị bỏ qua', () => {
  const r = LC.compute({ mode: 'pro', width: 1600, phoneRight: 'open' });
  assert.equal(r.phone, false); assert.equal(r.lib, 'panel'); assert.equal(r.right, 'panel');
  assert.equal(LC.compute({ mode: 'pro', width: 1600, foldRight: true }).right, 'none');
  assert.equal(LC.compute({ mode: 'basic', width: 1600 }).lib, 'flyout');
});

test('76_layout.js gắn data-phone, ngăn phải điện thoại không ghi vào localStorage', () => {
  const j = readSrc('studio/features/76_layout.js');
  assert.match(j, /body\.toggleAttribute\('data-phone', st\.phone\)/);
  assert.match(j, /phoneRight: phoneRight \? 'open' : null/);
  assert.match(j, /if \(LC\.isPhone\(innerWidth\)\) phoneRight = !v; else store\.set\('col\.right'/);
  assert.match(j, /if \(LC\.isPhone\(innerWidth\)\) \{ const was = /);
});

test('CSS điện thoại: rail + một cột, cột phải phủ lên, thanh trên và nút phát cuộn trong chính nó', () => {
  const c = readSrc('studio/studio.css');
  assert.match(c, /body\[data-phone\] main \{ grid-template-columns: var\(--rail-w\) minmax\(0, 1fr\);/);
  assert.match(c, /body\[data-phone\] #right \{ position: absolute;[^}]*width: min\(340px, calc\(100vw - var\(--rail-w\)\)\)/);
  assert.match(c, /body\[data-phone\] #top \{ overflow-x: auto/);
  assert.match(c, /body\[data-phone\] #controls \{ overflow-x: auto/);
});
