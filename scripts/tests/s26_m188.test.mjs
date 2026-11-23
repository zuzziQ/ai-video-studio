// S26 M188: trang chủ cho chọn thương hiệu cũ hay tạo mới; hướng dẫn chỉ tự mở khi chưa có thương hiệu.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSrc } from './_src.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = f => readSrc(path.join(ROOT, f));

// S41 M265: hộp hướng dẫn không tự mở nữa (cả khi chưa có thương hiệu); thẻ thương hiệu lớn thành bộ chọn ở đầu trang chủ.
test('hướng dẫn không tự mở (S41 M265 thay luật "chỉ khi chưa có thương hiệu")', () => {
  const js = read('studio/features/02_onboarding.js');
  const boot = js.slice(js.indexOf('// ---------- start ----------'));
  assert.doesNotMatch(boot, /openWizard\(\)/);
});

test('trang chủ: bộ chọn thương hiệu, Sửa, Thương hiệu mới (hộp nhỏ); tạo / sửa từ trang chủ chỉ 2 bước, không ghi bước hướng dẫn', () => {
  const js = read('studio/features/02_onboarding.js');
  for (const h of ['bedit', 'bnew']) assert.match(js, new RegExp(`data-h="${h}"`), h);
  assert.match(js, /id="onb-br"/);
  assert.match(js, /if \(a === 'bnew'\) return openNewBrand\(\);/);
  assert.match(js, /if \(a === 'bedit'\) return SEL && openWizard\(0, \{ brand: SEL \}\);/);
  assert.match(js, /last: mode \? 1 : 2/);
  assert.match(js, /saveState\(W\.mode \|\| W\.replay \? \{ brand: b\.id \} : \{ brand: b\.id, step: 1 \}\)/);
  assert.match(js, /if \(!W\.mode && !W\.replay\) await saveState\(\{ step: 2 \}\)/);
});

test('hộp Video mới nhận thương hiệu chọn sẵn', () => {
  const js = read('studio/studio.js');
  assert.match(js, /async function openNewProject\(opt = \{\}\)/);
  assert.match(js, /typeof opt\.brand === 'string'/);
  assert.match(js, /saveNow, newProject,/);
});
