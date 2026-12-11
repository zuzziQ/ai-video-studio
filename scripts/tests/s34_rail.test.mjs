// S34 M235: thanh trái vừa chiều cao màn hình (LevelCore.railFit, studio/features/01_level.core.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const L = createRequire(import.meta.url)('../../studio/features/01_level.core.js');

// chiều cao dùng được của #rail đo trên Studio thật (bước Dựng, đã trừ padding 8px trên dưới), 2026-11-23
const H = { '1366x768': 370, '1600x900': 502, '1920x1080': 682, '2560x1440': 1042 };

test('đủ chỗ thì hiện hết ở cỡ lớn, không có Thêm…', () => {
  assert.deepEqual(L.railFit(9, H['1920x1080']), { dense: 0, shown: 9, cap: 12 });
  assert.equal(L.railFit(15, H['2560x1440']).shown, 15);
  assert.equal(L.railFit(15, H['2560x1440']).dense, 0);
});

test('thiếu chỗ thì thu nút trước khi gom', () => {
  const f = L.railFit(9, H['1366x768']); // 54px chỉ vừa 6, 38px vừa 9
  assert.equal(f.shown, 9); assert.ok(f.dense > 0);
  assert.equal(L.railFit(9, H['1600x900']).dense, 0);
});

test('cỡ nhỏ nhất vẫn không vừa: chừa một ô cho Thêm…', () => {
  const f = L.railFit(20, H['1366x768']);
  assert.equal(f.dense, L.RAIL_SIZES.length - 1);
  assert.equal(f.shown, f.cap - 1);
  assert.ok(f.shown >= 1);
});

test('chưa đo được chiều cao: giữ 8 mục như trước', () => {
  assert.deepEqual(L.railFit(12, 0), { dense: 0, shown: 8, cap: 8 });
  assert.equal(L.railFit(3, 0).shown, 3);
});

// M398: min-height 48px không giới hạn [data-dense] từng đè cỡ 44/38 → nút không co, rail tràn ở màn thấp
test('CSS rail: min-height 48 chỉ áp khi rail chưa ở cỡ dày', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../../studio/features/01_workflow.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /#rail button \{[^}]*min-height: 48px/);
  for (const [d, h] of [[1, 44], [2, 38]]) assert.match(src, new RegExp(`#rail\\[data-dense="${d}"\\] > button \\{[^}]*min-height: ${h}px`));
});
