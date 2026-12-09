// S48 M373 (L6): Kênh tự động hai cột (thêm kênh | lưới kênh), màn Chờ duyệt thành lưới, màn trống có thẻ "Thêm kênh đầu tiên".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSrc } from './_src.mjs';

const s = readSrc('studio/features/98_autochan.js');

test('khung rộng 1200 px, hai cột và một cột khi hẹp hơn 900 px', () => {
  assert.match(s, /#ac-root \.ac-in \{ max-width: 1200px;/);
  assert.match(s, /\.ac-lst \{ display: grid; grid-template-columns: minmax\(300px, 360px\) minmax\(0, 1fr\)/);
  assert.match(s, /@media \(max-width: 900px\) \{ \.ac-lst \{ grid-template-columns: minmax\(0, 1fr\)/);
});

test('danh sách kênh và Chờ duyệt dùng lưới; màn trống có hướng dẫn kèm ví dụ link', () => {
  assert.match(s, /<div class="ac-vc"><\/div>/); // M378: kênh dùng thẻ video chung
  assert.match(s, /<div class="ac-grid"><div class="ac-mt ac-empty">Không có video nào chờ duyệt/); // M383: Chờ duyệt có danh sách thẻ chung + khung chi tiết
  assert.match(s, /Thêm kênh đầu tiên/);
  assert.doesNotMatch(s, /Chưa có kênh nào\. Dán link kênh ở trên/);
});

test('không dùng màu thô trong CSS mới', () => {
  const css = s.slice(s.indexOf('.ac-lst {'), s.indexOf('@media (max-width: 900px)'));
  assert.ok(css.length > 300);
  assert.doesNotMatch(css, /#[0-9a-f]{3,6}\b|rgba?\(\s*\d/i);
});
