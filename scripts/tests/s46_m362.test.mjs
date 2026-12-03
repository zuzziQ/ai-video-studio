import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { readSrc } from './_src.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const req = createRequire(import.meta.url);
const C = req(path.join(ROOT, 'studio/features/98_newflow.core.js')), J = req(path.join(ROOT, 'studio/features/05_jobs.core.js'));
const read = p => readSrc(path.join(ROOT, p));
const STEPS = [['prep', 'Chuẩn bị'], ['source', 'Nguồn'], ['build', 'Dựng'], ['check', 'Kiểm tra'], ['ship', 'Xuất và đăng']];

test('nextStep: tên bước kế, gợi ý theo việc còn thiếu, hết bước thì không có nút', () => {
  assert.deepEqual(C.nextStep(STEPS, 'prep', 4), { id: 'source', label: 'Tiếp: Nguồn', ready: true, hint: 'Không bắt buộc, có thể bổ sung sau.' });
  assert.equal(C.nextStep(STEPS, 'build', 2).ready, false);
  assert.match(C.nextStep(STEPS, 'build', 2).hint, /Còn 2 việc/);
  assert.equal(C.nextStep(STEPS, 'check', 0).label, 'Tiếp: Xuất và đăng');
  for (const s of ['ship', 'settings', 'queue', '', undefined]) assert.equal(C.nextStep(STEPS, s, 0), null);
  assert.equal(C.nextStep(null, 'prep', 0), null);
});

test('newCard: chỉ việc tạo dự án đang chạy hoặc lỗi', () => {
  const card = (kind, state, o = {}) => ({ id: 'j1', kind, job: { state, progress: .4, step: 'Nhận dạng giọng nói', log: '' }, ...o });
  assert.equal(C.newCard([], J.view), null);
  assert.equal(C.newCard([card('export', 'running')], J.view), null);
  const v = C.newCard([card('new', 'running', { name: 'clip' })], J.view);
  assert.equal(v.name, 'clip'); assert.equal(v.phase, 'run'); assert.equal(v.pct, 40);
  assert.equal(C.newCard([card('new', 'running')], J.view).name, 'Dự án mới');
  assert.equal(C.newCard([card('new', 'error')], J.view).phase, 'err');
  for (const s of ['done', 'cancelled']) assert.equal(C.newCard([card('new', s)], J.view), null);
  // lần tạo sau xong thì không hiện lại lỗi lần trước
  assert.equal(C.newCard([card('new', 'error'), card('new', 'done')], J.view), null);
});

test('nối dây: bấm bước mở ngăn, trang chủ vẽ thẻ, xuất xong tự xổ kết quả', () => {
  const wf = read('studio/features/01_workflow.js');
  assert.match(wf, /function openStep\(st\) \{ goStep\(st\); S\.cols\?\.reveal\(\)/);
  assert.match(wf, /if \(b\) openStep\(b\.dataset\.step\)/);
  assert.match(read('studio/features/78_cols.js'), /reveal: unfoldLib/);
  assert.match(read('studio/features/02_onboarding.js'), /Studio\.newflow\?\.paintHome\(\)/);
  assert.match(read('studio/features/55_exports.js'), /title: 'Video đã xong', open: true/);
  assert.match(read('studio/features/05_jobs.js'), /c\.phase === 'ok' && res\?\.open\) \{ setOpen\(true\)/);
});
