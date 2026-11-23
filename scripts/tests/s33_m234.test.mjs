// S33 M234: Video mới từ thẻ thương hiệu đi lần lượt Chuẩn bị → Nguồn → Dựng, không mở thẳng hộp tạo dự án trên bước Dựng.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSrc } from './_src.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = f => readSrc(path.join(ROOT, f));

// S41 M265: trang chủ không còn thẻ thương hiệu; "Dự án mới" hỏi khổ + thương hiệu rồi mở dự án. S41 M267 (chủ repo 2026-11-23): mở ở bước Chuẩn bị (OPEN_KEY = 'prep'), đi lần lượt từng bước.
// startNew (Chuẩn bị → Nguồn → Dựng) vẫn là lối của bước Chuẩn bị trong màn dựng.
test('trang chủ: Dự án mới mở ở bước Chuẩn bị, không nhảy thẳng tới Dựng (M267)', () => {
  const js = read('studio/features/02_onboarding.js');
  assert.doesNotMatch(js, /a === 'bvid'/);
  assert.match(js, /sessionStorage\.setItem\(Studio\.workflow\?\.OPEN_KEY \|\| 'avs-open-step', 'prep'\)/);
});

test('startNew mở bước Chuẩn bị; Nguồn có thẻ Chọn video cho video mới; rời sang Dựng thì thôi', () => {
  const wf = read('studio/features/01_workflow.js');
  const fn = wf.slice(wf.indexOf('function startNew('), wf.indexOf('function setNewBrand('));
  assert.match(fn, /goStep\('prep'\)/);
  assert.doesNotMatch(fn, /newProject|goStep\('build'\)/);
  assert.match(wf, /function renderSource\(\) \{\n\s*if \(NEW\) return renderNew\(\);/);
  assert.match(wf, /function renderScript\(\) \{\n\s*if \(NEW\) return renderNew\(\);/);
  assert.match(wf, /S\.newProject\(\{ brand: NEW\?\.brand \?\? undefined, openStep: 'source' \}\)/);
  assert.match(wf, /if \(NEW && !\['prep', 'source', 'settings'\]\.includes\(step\)\) NEW = null;/);
  assert.match(wf, /startNew, setNewBrand, cancelNew, get newFlow\(\) \{ return NEW; \}, OPEN_KEY/);
});

test('tạo xong mở bước Nguồn một lần (OPEN_KEY), không mở lại bước lưu lần trước', () => {
  const wf = read('studio/features/01_workflow.js');
  assert.match(wf, /const OPEN_KEY = 'avs-open-step';/);
  assert.match(wf, /sessionStorage\.getItem\(OPEN_KEY\)[^\n]*sessionStorage\.removeItem\(OPEN_KEY\)/);
  assert.match(wf, /const want = stepIds\.includes\(opened\) && opened !== 'queue' \? opened : step;/);
  const s = read('studio/studio.js'), f = s.slice(s.indexOf('async function openNewProject'), s.indexOf('function toast('));
  assert.match(f, /sessionStorage\.setItem\(Studio\.workflow\?\.OPEN_KEY \|\| 'avs-open-step', opt\.openStep \|\| 'source'\)[^\n]*location\.reload\(\)/);
});

test('panel Thương hiệu: thẻ Video mới, chọn thương hiệu cho video mới thay cho Áp dụng', () => {
  const b = read('studio/features/51_brands.js');
  assert.match(b, /\$\{newFlowCard\(\)\}\$\{EDIT \? form\(\) : ''\}/);
  assert.match(b, /data-bkn="next"/); assert.match(b, /data-bkn="cancel"/);
  assert.match(b, /Studio\.workflow\?\.setNewBrand\(b\.dataset\.bkv/);
  assert.match(b, /b\.dataset\.bkn === 'next' \? Studio\.workflow\?\.goStep\('source'\)/);
});
