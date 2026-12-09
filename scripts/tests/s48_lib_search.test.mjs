// S48 M379 — ô tìm cho Nhãn dán / Chữ / Bộ lọc trong thư viện (studio/library.js).
// run: node --test scripts/tests/s48_lib_search.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSrc } from './_src.mjs';

const lib = readSrc('studio/library.js');
const fn = name => { const i = lib.indexOf(`function ${name}(`); return lib.slice(i, lib.indexOf('\nfunction ', i + 10)); };

test('SEARCH_PH có chữ gợi ý cho sticker / text / filter (ô tìm hiện ở ba panel)', () => {
  const m = lib.match(/const SEARCH_PH = \{([^}]*)\}/);
  for (const k of ['sticker', 'text', 'filter']) assert.match(m[1], new RegExp(`${k}: 'Tìm[^']+'`), k);
});

test('panelText: lọc mẫu chữ giữ chỉ số gốc, lọc kiểu phụ đề, báo không thấy', () => {
  const t = fn('panelText');
  assert.match(t, /tq = normQ\(query\)\.trim\(\)/);
  assert.match(t, /TEXT_PRESETS\.map\(\(p, i\) => \[p, i\]\)\.filter\(\(\[p\]\) => !tq \|\| normQ\(p\.name \+ ' ' \+ p\.text\)\.includes\(tq\)\)\.map\(\(\[p, i\]\)/);
  assert.match(t, /capStyles\.filter\(c => c !== useCs && FC\.capGroup\(c\) === g\.id && hitCap\(c\)\)/);
  assert.match(t, /Không thấy mẫu chữ/);
});

test('panelSticker: khớp tên nhóm hoặc đúng emoji; chip Tất cả đếm theo kết quả', () => {
  const t = fn('panelSticker');
  assert.match(t, /stHit = \(c, ch\) => !sq \|\| normQ\(c\.name\)\.includes\(sq\) \|\| ch\.includes\(query\.trim\(\)\)/);
  assert.match(t, /chip\('', 'Tất cả', stTotal\)/);
  assert.match(t, /Không thấy nhãn dán/);
});

test('panelFilter: lọc theo tên bộ lọc, báo không thấy', () => {
  const t = fn('panelFilter');
  assert.match(t, /FILTERS\.filter\(\(\[, l\]\) => !fq \|\| normQ\(l\)\.includes\(fq\)\)/);
  assert.match(t, /Không thấy bộ lọc/);
});
