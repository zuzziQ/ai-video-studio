// S48 M377 — panel thư viện trống thu nhỏ; chip nhóm không có file thì ẩn.
// run: node --test scripts/tests/s48_lib_empty.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSrc } from './_src.mjs';

const css = readSrc('studio/studio.css'), lib = readSrc('studio/library.js'), kho = readSrc('studio/features/12_workspace.js');

test('khối rỗng trong thư viện: lưới ngang hai cột, không padding 32 px', () => {
  const m = css.match(/#libbody \.empty \{([^}]*)\}/);
  assert.ok(m, 'thiếu luật #libbody .empty');
  assert.match(m[1], /display: grid/);
  assert.match(m[1], /grid-template-columns: auto minmax\(0, 1fr\)/);
  assert.match(m[1], /padding: var\(--space-3\)/);
  assert.match(css, /#libbody \.empty \.ti \{[^}]*grid-row: 1 \/ 3/);
});

test('Media > Kho: chip nhóm có 0 file bị ẩn (trừ Tất cả và nhóm đang chọn)', () => {
  assert.match(lib, /KHO_GROUPS\.filter\(\(\[g\]\) => !g \|\| n\(g\) \|\| khoGroup === g\)/);
});

test('panel Kho: chip nhóm có 0 file bị ẩn (trừ Tất cả và tab đang chọn)', () => {
  assert.match(kho, /\.filter\(\(\[id, , c\]\) => id === 'all' \|\| c \|\| tab === id\)/);
});
