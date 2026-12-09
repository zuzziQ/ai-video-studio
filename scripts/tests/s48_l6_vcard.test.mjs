// S48 M378 (L6): Kênh tự động, Tự lái, Xuất / Đăng dùng thẻ video chung Studio.vcard; trạng thái mới ở lõi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readSrc } from './_src.mjs';

const C = createRequire(import.meta.url)('../../studio/features/01_vcard.core.js');
const chan = readSrc('studio/features/98_autochan.js'), ap = readSrc('studio/features/15_autopilot.js'), ex = readSrc('studio/features/55_exports.js'), vc = readSrc('studio/features/01_vcard.js');

test('lõi có trạng thái giao Thành phẩm, kênh và hàng đợi, thứ tự chip cố định', () => {
  for (const s of ['given', 'ungiven', 'wait', 'fresh', 'idle']) assert.ok(C.STATUS?.[s] || C.statusInfo({ state: s }).label, s);
  const cs = C.counts([{ state: 'idle' }, { state: 'err' }, { state: 'fresh' }, { state: 'given' }]);
  assert.deepEqual(cs.map(c => c.id), ['err', 'given', 'fresh', 'idle']);
  assert.equal(C.statusInfo({ state: 'fresh' }).label, 'Có video mới');
});

test('thẻ chung nhận extra, view mặc định, compact, bỏ ô tìm', () => {
  assert.match(vc, /o\.extra \? `<div class="pcx">/);
  assert.match(vc, /o\.view \? \{ view: o\.view \}/);
  assert.match(vc, /o\.compact/);
  assert.match(vc, /o\.search === false/);
});

test('ba màn gọi Studio.vcard.mount', () => {
  assert.match(chan, /Studio\.vcard\.mount\(h, \{ key: 'autochan'/);
  assert.match(ap, /Studio\.vcard\.mount\(qh, \{ key: 'autopilot'/);
  assert.match(ex, /Studio\.vcard\.mount\(vc, \{ key: 'exports'/);
});

test('Tự lái vẫn giữ nút thao tác hàng đợi và đường giao Thành phẩm không đổi', () => {
  for (const a of ['up', 'down', 'open', 'reveal', 'retry', 'cancel', 'remove']) assert.match(ap, new RegExp(`data-act="${a}"`));
  assert.doesNotMatch(ap, /deliverProject/);
});

test('Xuất / Đăng giữ nút xem, thư mục, chép, mở Thành phẩm ở bản trước', () => {
  assert.match(ex, /const vcardHtml = it =>/);
  assert.match(ex, /data-xp="kho"/);
});
