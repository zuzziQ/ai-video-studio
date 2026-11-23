// S41 M267: thả nhiều video ở trang chủ → một dự án có đủ video, đi lần lượt Chuẩn bị → Nguồn (Kịch bản, Ghép cảnh quay) → Dựng;
// không tự hỏi / mở bảng Ghép / dựng ngay khi mở; phụ đề là việc "Thêm phụ đề lên video" ở bước Dựng (caption_style 'none' lúc tạo).
// Chạy: node --test scripts/tests/s41_m267.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readSrc } from './_src.mjs';

const C = createRequire(import.meta.url)('../../studio/features/26_tasks.core.js');
const read = f => readSrc(new URL('../../' + f, import.meta.url));
const full = { captions: true, script: true, video: true, claude: true };

test('việc Thêm phụ đề: cần lời thoại, tắt khi phụ đề đang hiện, chạy sau cắt và trước lượt Claude', () => {
  assert.equal(C.avail('subs', { ...full, subsOn: false }).ok, true);
  assert.match(C.avail('subs', { ...full, subsOn: true }).why, /đang hiện/);
  assert.match(C.avail('subs', { ...full, captions: false }).why, /lời thoại/);
  assert.deepEqual(C.steps(['caption', 'subs', 'cut', 'face']).map(s => s.step), ['cut', 'face', 'subs', 'claude']);
  for (const id of ['cut', 'graphic', 'caption']) assert.equal(C.avail(id, { ...full, subsOn: true }).ok, true, `${id} không phụ thuộc phụ đề đang hiện`);
});

test('26_tasks: subsOn theo caption_style, bước subs bật kiểu caption_prev một bước hoàn tác', () => {
  const s = read('studio/features/26_tasks.js');
  assert.match(s, /subsOn: !!S\.TL && S\.TL\.caption_style !== 'none'/);
  const step = s.slice(s.indexOf("if (s.step === 'subs')"), s.indexOf("if (s.step === 'claude')"));
  assert.match(step, /S\.pushUndo\?\.\(\)/);
  assert.match(step, /TL\.caption_style = TL\.caption_prev && TL\.caption_prev !== 'none' \? TL\.caption_prev : 'slate'/);
});

test('mergeTakes: không còn hộp hỏi / nhánh trang chủ; video chờ tự thêm, không mở bảng, không dựng', () => {
  const s = read('studio/features/93_mergetakes.js');
  assert.doesNotMatch(s, /fromHome|data-mtp|Thêm và ghép/);
  const tp = s.slice(s.indexOf('async function takePending()'), s.indexOf('async function open('));
  assert.match(tp, /await upload\(files\)/);
  assert.doesNotMatch(tp, /S\.modal|open\(|build\(/);
  assert.match(s, /S\.mergeTakes = \{ open, card, refresh, pend: stash,/);
});
