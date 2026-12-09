// S48 M381 — panel Kho: chip lọc "Chưa dùng" (video chưa có trong dự án nào).
// run: node --test scripts/tests/s48_kho_unused.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSrc } from './_src.mjs';

const ui = readSrc('studio/features/12_workspace.js');

test('Chưa dùng = video có used 0; chip chỉ hiện khi có video như vậy hoặc đang bật', () => {
  assert.match(ui, /const isUnused = it => it\.kind === 'video' && !it\.used;/);
  assert.match(ui, /\$\{unusedN \|\| unusedOnly \? `<button class="chip \$\{unusedOnly \? 'on' : ''\}" data-kun/);
});

test('lọc áp cùng ô tìm; bấm chip đổi cờ và tải thông tin video; đổi thương hiệu thì tắt', () => {
  assert.match(ui, /\(!s \|\| it\.rel\.toLowerCase\(\)\.includes\(s\)\) && \(!unusedOnly \|\| isUnused\(it\)\)/);
  assert.match(ui, /\[data-kun\]'\)\?\.addEventListener\('click', \(\) => \{ unusedOnly = !unusedOnly; render\(\); loadMeta\(\); \}\)/);
  assert.match(ui, /tab = 'all'; unusedOnly = false; DATA = null;/);
});
