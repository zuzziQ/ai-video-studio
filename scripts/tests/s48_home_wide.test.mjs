// S48 M371 (L3): trang chủ dùng hết bề ngang tới 1680 px; khung New LC: thanh bên 248 px + phần chính.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSrc } from './_src.mjs';

const src = readSrc('studio/features/02_onboarding.js');

test('khung trang chủ rộng tới 1680 px, hai cột thanh bên + phần chính', () => {
  assert.match(src, /#onb-home \.in \{ max-width: 1680px;/);
  assert.match(src, /#onb-home \.in \{[^}]*grid-template-columns: 248px minmax\(0, 1fr\)/);
  assert.doesNotMatch(src, /#onb-home \.in \{ max-width: 1120px/);
});
