// S48 M371 (L3): trang chủ dùng hết bề ngang cho danh sách video (hết lề trống 400 px mỗi bên ở 1920), hàng nút giữ 1120 px.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSrc } from './_src.mjs';

const src = readSrc('studio/features/02_onboarding.js');

test('khung trang chủ rộng tới 1680 px, hero và dải nút giữ 1120 px', () => {
  assert.match(src, /#onb-home \.in \{ max-width: 1680px;/);
  assert.match(src, /#onb-home \.hero, #onb-home \.strip \{ max-width: 1120px; \}/);
  assert.doesNotMatch(src, /#onb-home \.in \{ max-width: 1120px/);
});
