// S50 M394: cổng đọc kịch bản, chọn take, AI dựng đúng dấu (scripts/stage_gates.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { parseScript } from '../script_doc.mjs';
import { readGate, takeDoubts, unmetMarks, LOW_RATIO } from '../stage_gates.mjs';

const SC = createRequire(import.meta.url)('../../studio/features/93_scriptcut.core.js');
const sc = (text, extra = {}) => ({ text, segments: parseScript(text), ...extra });
const codes = t => readGate(sc(t)).issues.map(i => i.code);

test('đọc kịch bản: dấu đúng và ngoặc thường không bị báo', () => {
  assert.equal(readGate(sc('[HOOK] Xin chào [cười]\n[MOOD: vui] [CHỮ: Giá] Mua ngay')).ok, true);
});

test('đọc kịch bản: dấu hỏng, dấu ghi đè, đoạn chưa nói', () => {
  assert.deepEqual(codes('Xin chào [chú ý: đây]'), ['mark_spoken']);
  assert.deepEqual(codes('Xin chào [CHỮ: giá rẻ'), ['mark_spoken']);
  assert.deepEqual(codes('Xin chào [B-ROLL xe hơi]'), ['mark_spoken']);
  assert.deepEqual(codes('Xin chào [MOOD: vui] [MOOD: buồn]'), ['mark_lost']);
  assert.deepEqual(codes('Xin chào [SFX: ting | giữa]'), ['mark_unknown']);
  const d = sc('Đoạn một\n\nĐoạn hai', { align: { mode: 'whisper' } });
  d.segments[1].spoken = false;
  assert.deepEqual(readGate(d).issues.map(i => [i.code, i.seg]), [['seg_unspoken', 1]]);
  assert.equal(readGate(null).ok, false);
});

test('chọn take: thiếu và khớp thấp thì hỏi; theo dấu hoặc bỏ đoạn thì không', () => {
  const plan = { segments: [{ say: 'a' }, { say: 'b' }, { say: 'c' }, { say: 'd' }], picks: [
    { seg: 0, missing: true }, { seg: 1, ratio: LOW_RATIO - .1 }, { seg: 2, ratio: .1, by: 'mark' }, { seg: 3, ratio: .9 }, { seg: 3, skip: true, missing: true }] };
  assert.deepEqual(takeDoubts(plan).map(d => [d.seg, d.code]), [[0, 'missing'], [1, 'low']]);
  assert.deepEqual(takeDoubts(null), []);
});

test('dựng theo kịch bản: câu chưa có lời và câu khác kịch bản; tự chọn tay thì thôi hỏi', () => {
  const t = [{}];
  const plan = { frames: [{ n: 2, sents: [
    { text: 'thiếu', takes: [], take: -1, on: false }, { text: 'khác', takes: t, take: 0, on: true, weak: true },
    { text: 'đã nghe', takes: t, take: 0, on: true, weak: true, by: 'tay' }, { text: 'tắt', takes: t, take: 0, on: false, weak: true }, { text: 'khớp', takes: t, take: 0, on: true }] }] };
  const d = SC.doubts(plan);
  assert.equal(d.length, 2);
  assert.match(d[0], /Frame 2: chưa thấy lời “thiếu”/);
  assert.match(d[1], /khác kịch bản “khác”/);
});

test('AI dựng: chỉ liệt kê dấu chưa dựng, kèm lý do', () => {
  assert.deepEqual(unmetMarks({ req: [{ seg: 0, kind: 'CHỮ', text: 'x', ok: true }, { seg: 1, kind: 'B-ROLL', text: 'xe', ok: false, why: 'tải lỗi' }] }), ['Đoạn 2 · B-ROLL “xe”: tải lỗi']);
  assert.deepEqual(unmetMarks({ missing: [{ kind: 'screen', text: 'Giá', t0: 3 }] }), ['@3s · CHỮ “Giá”: chưa có cảnh']);
  assert.deepEqual(unmetMarks(undefined), []);
});
