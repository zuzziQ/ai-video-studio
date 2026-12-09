// S48 M380 — Media trong thư viện đổi được lưới ↔ danh sách, nhớ lựa chọn.
// run: node --test scripts/tests/s48_lib_view.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSrc } from './_src.mjs';

const lib = readSrc('studio/library.js'), css = readSrc('studio/studio.css');

test('kiểu xem lưu ở localStorage avs.lib.view, mặc định lưới, giá trị lạ về lưới', () => {
  assert.match(lib, /const libView = \(\) => \{ try \{ return localStorage\.getItem\('avs\.lib\.view'\) === 'list' \? 'list' : 'grid'/);
  assert.match(lib, /localStorage\.setItem\('avs\.lib\.view', libView\(\) === 'list' \? 'grid' : 'list'\)/);
});

test('class lv-list chỉ gắn khi panel là Media; nút đổi có ở cả tab Kho và Dự án này', () => {
  assert.match(lib, /\$\('#lib'\)\.classList\.toggle\('lv-list', panel === 'media' && libView\(\) === 'list'\)/);
  assert.equal((lib.match(/libViewBtn\(\)/g) || []).length, 2); // tab Kho + tab Dự án này
});

test('CSS danh sách: một cột, ảnh 120 px, tên hai dòng, chỉ trong #lib.lv-list', () => {
  assert.match(css, /#lib\.lv-list \.mgrid \{ grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(css, /#lib\.lv-list \.mcell \{ display: grid; grid-template-columns: 120px minmax\(0, 1fr\)/);
  assert.match(css, /#lib\.lv-list \.mcell \.nm \{[^}]*-webkit-line-clamp: 2/);
});
