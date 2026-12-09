// S48 M383 — Chờ duyệt dùng thẻ video chung (danh sách + khung chi tiết video đang chọn).
// run: node --test scripts/tests/s48_review_vcard.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSrc } from './_src.mjs';

const u = readSrc('studio/features/98_autochan.js'), card = readSrc('studio/features/01_vcard.js');

test('Chờ duyệt: danh sách thẻ chung state review + khung chi tiết video đang chọn', () => {
  assert.match(u, /const rvItem = v => \(\{ i: rvKey\(v\), name: v\.title, state: 'review'/);
  assert.match(u, /Studio\.vcard\.mount\(h, \{ key: 'autochan-review'/);
  assert.match(u, /<div class="ac-rvw"><div class="ac-vc ac-rvl"><\/div><div class="ac-rvd">\$\{reviewDetail\(rvSel\(\)\)\}<\/div><\/div>/);
  assert.match(u, /if \(v === 'review'\) mountReview\(\);/);
});

test('khung chi tiết giữ data-id / data-vid cho Duyệt / Bỏ / Mở và vùng xoá vẫn đặt bằng JS', () => {
  const d = u.slice(u.indexOf('function reviewDetail'), u.indexOf('function reviewView'));
  assert.match(d, /<section class="ac-card" data-id="\$\{esc\(c\.id\)\}" data-vid="\$\{esc\(v\.id\)\}">/);
  for (const a of ['approve', 'reject', 'open']) assert.match(d, new RegExp(`data-a="${a}"`));
  assert.match(d, /data-box=/);
  assert.match(u, /const placeBoxes = \(\) => root\.querySelectorAll\('\[data-box\]'\)/);
});

test('bấm thẻ đổi video đang chọn mà không vẽ lại cả màn; thẻ nhận sel', () => {
  assert.match(u, /S\.sel = b\.dataset\.r; vc\.refresh\(\);/);
  assert.match(card, /\|\| !!it\.sel;/);
});

test('không còn video: giữ dòng "Không có video nào chờ duyệt"', () => {
  assert.match(u, /if \(!S\.review\.length\) return[^\n]*Không có video nào chờ duyệt/);
});
