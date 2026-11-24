// S41 M281: phụ đề lần nói lại của "Dựng theo kịch bản" (studio/features/93_scriptcut.core.js piecesOf / rewordRestart / assemble).
// Lỗi gốc ORDER 3056 clip 1 (Duy1268 10,18–15,53): whisper chỉ chép chữ lần nói đầu (6,64–8,54, đã bỏ theo luật nói lại M277),
// lần nói lại 10,25–11,8 bị nuốt vào chữ "làm" 8,54–12,24 → 0–1,61 s của bản dựng không có phụ đề. Dữ liệu giả, không whisper.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const C = createRequire(import.meta.url)('../../studio/features/93_scriptcut.core.js');
const SAY = 'Da đang căng mướt thế này uống collagen làm gì cho tốn tiền?';
const first = ['Da', 'đang', 'căng', 'mướt', 'thế', 'này', 'uống', 'collagen'];
const W = [...first.map((w, i) => ({ w, s: +(6.64 + i * 0.2375).toFixed(2), e: +(6.64 + (i + 1) * 0.2375 - 0.02).toFixed(2) })),
  { w: 'làm', s: 8.54, e: 12.24 }, { w: 'gì', s: 12.3, e: 12.5 }, { w: 'cho', s: 12.5, e: 12.7 }, { w: 'tốn', s: 12.7, e: 12.9 }, { w: 'tiền?', s: 12.9, e: 13.2 }];
const vid = () => ({ id: 'v1', name: 'Duy1268.mp4', dur: 20.5, words: W, voiced: [[6.6, 8.6], [10.25, 11.8], [11.85, 12.28], [12.3, 13.3]] });

test('takesOf: lần nói lại trong chữ dài mang chữ lần đầu chia lại theo tiếng thật', () => {
  const v = vid(), [s] = C.sentences(SAY), t = C.takesOf(s, v, null)[0];
  assert.ok(t && t.restart != null && Math.abs(t.restart - 10.21) < 0.1, `restart ${t && t.restart}`);
  assert.ok(Array.isArray(t.rw) && t.rw.length === 9, 'đủ 8 chữ lần đầu + chữ dài');
  assert.deepEqual(t.rw.map(x => x[0]), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.ok(Math.abs(t.rw[0][1] - 10.25) < 0.02, 'chữ đầu bắt đầu ở đầu tiếng lần nói lại');
  for (let k = 1; k < t.rw.length; k++) assert.ok(t.rw[k][1] >= t.rw[k - 1][2] - 1e-9 && t.rw[k][2] > t.rw[k][1], `chữ ${k} tăng dần`);
  assert.ok(t.rw[7][2] <= 11.8 + 0.01, 'chữ lần đầu nằm trong đoạn có tiếng trước chữ dài');
  assert.equal(t.rw[8][2], 12.24); assert.equal(t.rw[8][1], t.rw[7][2]); // "làm" lấy phần còn lại
});

test('assemble: phụ đề phủ từ đầu clip tới chữ kế, không khoảng trống đầu', () => {
  const v = vid(), [s] = C.sentences(SAY), t = C.takesOf(s, v, null)[0];
  const plan = { voice: null, frames: [{ n: 1, refs: ['v1'], sents: [{ text: SAY, takes: [{ ...t, kind: 'direct' }], take: 0, on: true, kind: 'direct' }] }] };
  const a = C.assemble(plan, [v]), ws = a.words;
  assert.deepEqual(ws.map(w => w.w), [...first, 'làm', 'gì', 'cho', 'tốn', 'tiền?']);
  assert.ok(ws[0].s < 0.15, `chữ đầu ở ${ws[0].s}`);
  for (let k = 1; k < 9; k++) assert.ok(ws[k].s - ws[k - 1].e < 0.06, `khe trước chữ ${ws[k].w}`);
});

test('rewordRestart: không có tiếng trong khoảng → chia đều theo giờ; đầu vào sai → rỗng', () => {
  const w = [{ w: 'a', s: 1, e: 1.2 }, { w: 'b', s: 1.2, e: 1.6 }, { w: 'dai', s: 1.6, e: 5 }];
  const rw = C.rewordRestart(w, 0, 2, 3, []);
  assert.deepEqual(rw.map(x => x[0]), [0, 1, 2]);
  assert.equal(rw[0][1], 3); assert.ok(Math.abs(rw[1][2] - 4.55) < 0.02); assert.equal(rw[2][2], 5);
  assert.ok(rw[1][2] - rw[1][1] > rw[0][2] - rw[0][1], 'tỉ lệ theo độ dài gốc');
  assert.deepEqual(C.rewordRestart(w, 2, 2, 3, []), []);
  assert.deepEqual(C.rewordRestart(w, 0, 2, null, []), []);
});

test('lần nói không có nói lại: không gắn rw, phụ đề như cũ', () => {
  const v = { ...vid(), words: W.map((w, i) => (i === 8 ? { ...w, s: 8.54, e: 8.8 } : w)), voiced: [[6.6, 9.0], [12.3, 13.3]] };
  const [s] = C.sentences(SAY), t = C.takesOf(s, v, null)[0];
  assert.ok(t && t.restart == null && !t.rw);
});
