// S41 M265: lõi 4 coachmark lần đầu vào màn dựng (studio/features/02_tour.core.js): khi nào tự mở, ghi gì khi kết thúc
// (xem lại từ menu ⋯ không ghi), bỏ bước không có chỗ neo, chỗ đặt bong bóng luôn trong màn.
// Chạy: node --test scripts/tests/onboarding_tour.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const C = createRequire(import.meta.url)('../../studio/features/02_tour.core.js');

test('4 bước neo vào thư viện trái, khung xem trước, cột Thuộc tính, nút Xuất; mỗi bước một câu', () => {
  assert.deepEqual(C.STEPS.map(s => s.sel), ['#lib', '#stagebox', '#right', '#export']);
  for (const s of C.STEPS) { assert.ok(s.text.length < 80, s.id); assert.equal(s.text.split(/[.!?](\s|$)/).filter(x => x && x.trim()).length, 1, `${s.id}: một câu`); }
});

test('shouldStart: lần đầu có dự án và chưa xem; đã xem / chưa mở dự án / chỉ xem thì không; xem lại luôn mở', () => {
  assert.equal(C.shouldStart({ project: true, tour: false }), true);
  assert.equal(C.shouldStart({ project: true, tour: true }), false);
  assert.equal(C.shouldStart({ project: false, tour: false }), false);
  assert.equal(C.shouldStart({ project: true }, { readOnly: true }), false, 'tab chỉ xem không tự mở');
  assert.equal(C.shouldStart(null), false);
  assert.equal(C.shouldStart({ project: true, tour: true }, { replay: true }), true);
});

test('endPatch: lần đầu ghi tour:true một lần; xem lại hoặc đã xem thì không ghi', () => {
  assert.deepEqual(C.endPatch({}), { tour: true });
  assert.equal(C.endPatch({ replay: true }), null, 'xem lại từ menu ⋯ không ghi trạng thái');
  assert.equal(C.endPatch({ replay: true, seen: false }), null);
  assert.equal(C.endPatch({ seen: true }), null, 'đã ghi rồi thì không ghi lại');
});

test('pickSteps bỏ bước không có chỗ neo; advance tới -1 ở bước cuối', () => {
  const vis = new Set(['#stagebox', '#export']);
  assert.deepEqual(C.pickSteps(C.STEPS, s => vis.has(s)).map(s => s.id), ['stage', 'export']);
  assert.deepEqual(C.pickSteps(null, () => true), []);
  assert.equal(C.advance(0, 4), 1); assert.equal(C.advance(3, 4), -1); assert.equal(C.advance(0, 1), -1);
});

test('place: phải → trái → dưới → trên → trong khung; luôn trong màn', () => {
  const W = 1440, H = 900, w = 260, h = 110;
  const lib = C.place({ left: 60, top: 50, right: 340, bottom: 600 }, w, h, W, H);
  assert.equal(lib.side, 'right'); assert.equal(lib.x, 352);
  const right = C.place({ left: 1120, top: 50, right: 1440, bottom: 600 }, w, h, W, H);
  assert.equal(right.side, 'left'); assert.equal(right.x, 1120 - 12 - w);
  const wide = C.place({ left: 0, top: 40, right: 1440, bottom: 300 }, w, h, W, H);
  assert.equal(wide.side, 'below');
  const full = C.place({ left: 0, top: 0, right: 1440, bottom: 900 }, w, h, W, H);
  assert.equal(full.side, 'inside');
  for (const p of [lib, right, wide, full]) { assert.ok(p.x >= 8 && p.x + w <= W - 8, `x ${p.side}`); assert.ok(p.y >= 8 && p.y + h <= H - 8, `y ${p.side}`); }
  const exp = C.place({ left: 1360, top: 8, right: 1432, bottom: 40 }, w, h, W, H);
  assert.equal(exp.side, 'left'); assert.ok(exp.y >= 8);
});
