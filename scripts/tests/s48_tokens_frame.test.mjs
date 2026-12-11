// S48 L1 (M375): ba mức nền, chữ >= 12 px, rail --rail-w.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readSrc } from './_src.mjs';
const read = (p) => readSrc(p);
const css = read('studio/studio.css'), tok = read('studio/theme/tokens.css');

test('cỡ chữ nhỏ nhất của token là 12px', () => {
  assert.match(tok, /--text-2xs: 12px;/);
});
test('không còn font-size 11px trong CSS và feature', () => {
  for (const f of ['studio/studio.css', ...fs.readdirSync(new URL('../../studio/features', import.meta.url)).filter((n) => n.endsWith('.js')).map((n) => 'studio/features/' + n)]) {
    const bad = read(f).match(/font-size:\s*11px/g);
    assert.equal(bad, null, f + ' còn ' + bad);
  }
});
test('mọi lưới lấy bề rộng rail từ --rail-w', () => {
  assert.doesNotMatch(css, /grid-template-columns: 68px/);
  assert.match(css, /grid-template-columns: var\(--rail-w\) var\(--libw\) minmax\(0, 1fr\) 340px/);
});
test('thanh trên và rail dùng nền điều hướng, panel dùng surface', () => {
  assert.match(tok, /--color-zone-nav:/);
  assert.match(css, /#top \{[^}]*background: rgb\(var\(--color-zone-nav\)\)/);
  assert.match(css, /#rail \{ background: rgb\(var\(--color-zone-nav\)\)/);
  assert.match(css, /#lib \{ background: rgb\(var\(--color-surface\)\)/);
});
