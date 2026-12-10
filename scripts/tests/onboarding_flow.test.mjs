// S41 M265: luồng bắt đầu và hướng dẫn không chặn (studio/features/02_onboarding.js): trang chủ kiểu CapCut, Dự án mới vào thẳng
// màn dựng, nhiều video chuyển cho bảng Ghép cảnh quay (M266) nếu có, Thương hiệu mới chỉ ghi khi bấm Tạo, hộp hướng dẫn không tự
// mở / có X / mở lại không ghi skipped / "Tiếp" không lưu khi không đổi gì, coachmark và "Xem lại hướng dẫn" ở menu ⋯.
// Chạy: node --test scripts/tests/onboarding_flow.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readSrc } from './_src.mjs';

const js = readSrc('studio/features/02_onboarding.js');
const fn = (start, end) => { const a = js.indexOf(start), b = js.indexOf(end, a + 1); assert.ok(a > -1 && b > a, `thiếu ${start}`); return js.slice(a, b); };

test('nhãn nút chính: chỉ "Lưu và tiếp" khi có gì để lưu, không thì "Tiếp" (không lưu)', () => {
  const a = js.indexOf('// <pure:onbdirty>'), b = js.indexOf('// </pure:onbdirty>');
  const ctx = {}; vm.runInNewContext(`${js.slice(a, b)};this.nextLabel = nextLabel;`, ctx);
  assert.equal(ctx.nextLabel(0, 2, false, false), 'Tiếp');
  assert.equal(ctx.nextLabel(0, 2, true, false), 'Lưu và tiếp');
  assert.equal(ctx.nextLabel(1, 2, true, false), 'Tiếp', 'bước Kho: không có sản phẩm thì không lưu gì');
  assert.equal(ctx.nextLabel(1, 2, false, true), 'Lưu và tiếp');
  assert.equal(ctx.nextLabel(2, 2, false, false), 'Xong');
  assert.equal(ctx.nextLabel(1, 1, true, true), 'Xong');
});

test('hộp hướng dẫn: không tự mở, có X, mở lại thì Đóng và không ghi skipped / bước; bước 1 chỉ lưu khi có thay đổi', () => {
  const boot = js.slice(js.indexOf('// ---------- start ----------'));
  assert.doesNotMatch(boot, /afterSetup\(\(\) => openWizard/, 'không tự mở hộp toàn màn');
  assert.match(fn('function render()', 'function renderDone('), /\$\{xBtn\}/);
  assert.match(js, /replay: !mode && !!\(opt\.replay \|\| ST\?\.done \|\| ST\?\.skipped\)/);
  assert.match(js, /\$\{W\.mode \|\| W\.replay \? 'Đóng' : 'Bỏ qua hướng dẫn'\}/);
  const skip = fn('async function skip()', '// ---------- home');
  assert.ok(skip.indexOf('if (W?.mode || W?.replay) return closeOnly();') < skip.indexOf('skipped: true'), 'mở lại: đóng trước khi ghi skipped');
  assert.match(js, /if \(s === 0\) \{ if \(wantSave\(0\)\) await saveBrand\(\); \}/);
  assert.match(js, /await saveState\(W\.mode \|\| W\.replay \? \{ brand: b\.id \} : \{ brand: b\.id, step: 1 \}\)/);
  assert.match(js, /if \(!W\.mode && !W\.replay\) await saveState\(\{ step: 2 \}\)/);
  assert.match(js, /data-h="wiz"[^\n]*/); assert.match(js, /if \(a === 'wiz'\) return openWizard\(0, \{ replay: true \}\)/);
});

test('trang chủ: thanh bên (thương hiệu, menu cách bắt đầu), phần chính: Mở thư mục, Dự án mới, Dự án gần đây (khung New LC)', () => {
  const home = fn('async function openHome()', '// S41 M265: ô Dự án mới');
  const at = s => { const i = home.indexOf(s); assert.ok(i > -1, s); return i; };
  assert.ok(at('id="onb-br"') < at('id="onb-new"'));
  assert.ok(at('id="onb-br"') < at('class="strip"') && at('class="strip"') < at('data-h="opendir"'), 'thanh bên đứng trước phần chính');
  assert.ok(at('data-h="opendir"') < at('id="onb-new"') && at('id="onb-new"') < at('<h3>Dự án gần đây</h3>'));
  assert.doesNotMatch(home, /chip\('auto'/, 'M388: không còn mục Tự lái ở thanh bên');
  for (const c of ['tpl', 'draft', 'long', 'batch']) assert.match(home, new RegExp(`chip\\('${c}'`), c);
  assert.match(home, /id="onb-new"[\s\S]{0,700}multiple hidden/, 'ô Dự án mới nhận nhiều video');
  assert.doesNotMatch(home, /class="bc"|brandCard/, 'thẻ thương hiệu lớn thành bộ chọn');
});

test('Dự án mới: nhiều video → một hộp liệt kê đủ, chép đủ N video vào Kho, /api/new kèm files[] (M270); hộp khổ + thương hiệu; tạo xong mở bước Chuẩn bị', () => {
  const w = fn('function wireNew()', 'async function openDir(');
  assert.match(w, /openNewProj\(\{ file: vids\[0\], more \}\)/);
  assert.doesNotMatch(w, /mergeTakes\.open/, 'không mở bảng Ghép / không dựng từ trang chủ');
  const np = fn('async function openNewProj(', '// ---------- S41 M265: Thương hiệu mới');
  assert.match(np, /data-or=/); assert.match(np, /id="onb-np-br"/); assert.match(np, /\$\{xBtn\}/);
  assert.match(np, /\/api\/pick\/upload\?brand=/);
  assert.match(np, /api\('\/api\/new', \{ video, \.\.\.\(paths \? \{ files: paths \} : \{\}\), pack: packFor\(brand\), title, orient,/);
  assert.match(np, /sessionStorage\.setItem\(Studio\.workflow\?\.OPEN_KEY \|\| 'avs-open-step', 'prep'\)/);
  assert.match(np, /\+ \$\{more\.length\} video nữa/, 'hộp liệt kê các video còn lại');
  assert.doesNotMatch(np, /mergeTakes\.pend/, 'M270: không cất IndexedDB chờ dự án mở; cả N video đã chép vào Kho');
  assert.match(np, /lock: open/, 'còn dự án cũ mở: khoá tự lưu trong lúc tạo');
});

test('Thương hiệu mới: hộp nhỏ có X, chỉ gọi /api/brands/save trong createBrand (bấm Tạo)', () => {
  const nb = fn('// ---------- S41 M265: Thương hiệu mới', '// ---------- S41 M265: 4 coachmark');
  for (const id of ['onb-nb-name', 'onb-nb-logo', 'onb-nb-c1', 'onb-nb-c2', 'onb-nb-font']) assert.match(nb, new RegExp(`(id="|')${id}["']`), id);
  assert.match(nb, /\$\{xBtn\}/);
  const create = nb.slice(nb.indexOf('async function createBrand()'));
  assert.equal((nb.match(/\/api\/brands\/save/g) || []).length, 1); assert.match(create, /\/api\/brands\/save/);
  assert.match(js, /if \(a === 'bnew'\) return openNewBrand\(\);/);
});

test('Dựng theo mẫu: chọn mẫu trước trong thư viện nổi, không bắt chọn video trước', () => {
  const home = fn('async function onHome(', '// ---------- S41 M265: hộp nhỏ dùng chung');
  assert.match(home, /if \(Studio\.openTemplates\) return Studio\.openTemplates\(\{ brand: SEL \}\);/);
  assert.doesNotMatch(js, /Chọn video của bạn để tạo dự án, sau đó chọn mẫu/);
});

test('Dự án gần đây: ⋯ có Mở thư mục và Gỡ khỏi danh sách (cả thẻ thư mục đã mất)', () => {
  const m = fn('function openMenu(', '// ảnh bìa đang tạo nền');
  assert.match(m, /r\.gone \? '' :[^\n]*data-mm="reveal"/); assert.match(m, /data-mm="forget"[^\n]*Gỡ khỏi danh sách/);
  assert.match(m, /\/api\/onboarding\/forget/); assert.match(m, /\/api\/onboarding\/reveal/);
});

test('coachmark: tự mở khi không có trang chủ / hộp / modal; bấm ra ngoài tắt mà không chặn; "Xem lại hướng dẫn" ở menu ⋯', () => {
  const t = fn('// ---------- S41 M265: 4 coachmark', '// ---------- start ----------');
  assert.match(t, /document\.addEventListener\('pointerdown', tourOut, true\)/);
  assert.doesNotMatch(t.slice(t.indexOf('function tourOut'), t.indexOf('function tourKey')), /preventDefault|stopPropagation/, 'không nuốt cú bấm');
  assert.match(t, /window\.TourCore\.endPatch\(\{ replay: t\.replay, seen: ST\?\.tour \}\)/);
  assert.match(js, /addTopButton\?\.\('<button id="tour-btn"[^']*Xem lại hướng dẫn<\/button>', \(\) => setTimeout\(\(\) => startTour\(\{ replay: true \}\), 0\)\)/);
  assert.match(js, /function hideHome\(\) \{[^\n]*maybeTour\(\); \}/, 'đóng trang chủ thì coachmark chờ được mở');
});

test('Cơ bản / Chuyên nghiệp: tip một câu cạnh công tắc', () => {
  const wf = readSrc('studio/features/01_workflow.js');
  assert.match(wf, /const LV_DIFF = `Cơ bản: [^`]+Chuyên nghiệp: [^`]+`/);
  assert.match(wf, /S\.tip \? S\.tip\(LV_DIFF/);
});
