// S41 M275: nói vấp bên trong một lần nói (studio/features/93_scriptcut.core.js): chữ kéo dài (whisper nuốt đoạn vấp), cụm lặp
// nói lại ngay, đầu chữ bỏ dở; Claude ghi "cut" trong lần nói. Dữ liệu giả, không gọi Claude, không ffmpeg.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const C = createRequire(import.meta.url)('../../studio/features/93_scriptcut.core.js');
function W(text, t0 = 1) {
  const out = []; let t = t0;
  for (const x of text.split(/\s+/)) { const m = /^\|([\d.]+)$/.exec(x); if (m) { t += +m[1]; continue; } out.push({ w: x, s: +t.toFixed(2), e: +(t + 0.3).toFixed(2) }); t += 0.4; }
  return out;
}
const V = (id, words, dur = 30) => ({ id, name: id + '.mp4', dur, words });
const heard = (v, t) => v.words.filter(w => t.pieces.some(p => C.ws(w) >= p.in - .01 && +w.e <= p.out + .01)).map(w => w.w).join(' ');

test('chữ kéo dài 3,7 s (ORDER 3056: "làm@8.54-12.24"): chỉ giữ phần cuối của chữ, tách khúc', () => {
  const words = [['Da', 6.64, 7.04], ['đang', 7.04, 7.24], ['căng', 7.24, 7.42], ['mướt', 7.42, 7.6], ['thế', 7.6, 7.7], ['này', 7.7, 7.92],
    ['uống', 7.92, 8.22], ['collagen', 8.22, 8.54], ['làm', 8.54, 12.24], ['gì', 12.24, 12.44], ['cho', 12.44, 12.64], ['tốn', 12.64, 12.84], ['tiền?', 12.84, 13.1]]
    .map(([w, s, e]) => ({ w, s, e }));
  const v = V('v5', words), t = C.takesOf({ text: 'Da đang căng mướt thế này, uống Collagen làm gì cho tốn tiền?' }, v, null)[0];
  assert.ok(t, 'thấy lần nói');
  assert.equal(t.pieces.length, 2, JSON.stringify(t.pieces));
  assert.ok(t.pieces[0].out <= 8.9, 'khúc đầu dừng sau "collagen"');
  assert.ok(t.pieces[1].in >= 11.6 && t.pieces[1].in <= 11.8, 'khúc sau bắt đầu gần cuối chữ "làm"');
  const dur = t.pieces.reduce((n, p) => n + p.out - p.in, 0);
  assert.ok(dur < 4.5, 'không còn 3 s vấp: ' + dur);
  // phụ đề của bản dựng vẫn có chữ "làm", giờ mới liền mạch
  const plan = C.planScript([{ n: 1, refs: ['v5'], sents: [{ text: 'Da đang căng mướt thế này, uống Collagen làm gì cho tốn tiền?' }] }], [v]);
  const a = C.assemble(plan, [v]);
  assert.ok(a.words.some(w => w.w === 'làm'));
  assert.ok(a.duration < 6.5, 'bản dựng ngắn lại: ' + a.duration);
});

test('cụm lặp nói lại ngay giữa câu: bỏ lần trước, giữ lần sau', () => {
  const v = V('v1', W('sau khi dùng mình bị mình bị mụn rất nhiều'));
  const t = C.takesOf({ text: 'Sau khi dùng mình bị mụn rất nhiều.' }, v, null)[0];
  assert.equal(heard(v, t), 'sau khi dùng mình bị mụn rất nhiều');
  // lần sau được giữ: "mình" giữ lại là chữ thứ 2 (giờ 3 s), không phải chữ đầu (2,2 s)
  const keptMinh = v.words.filter(w => w.w === 'mình' && t.pieces.some(p => w.s >= p.in - .01 && w.e <= p.out + .01));
  assert.deepEqual(keptMinh.map(w => w.s), [3]);
});

test('đầu chữ bỏ dở rồi nói lại ("mu… mụn") bị cắt; chữ chèn ngắn khác vẫn giữ', () => {
  const v = V('v1', W('mình bị mu mụn rất nhiều'));
  assert.equal(heard(v, C.takesOf({ text: 'Mình bị mụn rất nhiều.' }, v, null)[0]), 'mình bị mụn rất nhiều');
  const v2 = V('v2', W('mình bị à mụn rất nhiều'));
  assert.equal(heard(v2, C.takesOf({ text: 'Mình bị mụn rất nhiều.' }, v2, null)[0]), 'mình bị à mụn rất nhiều');
});

test('Claude ghi "cut" trong lần nói: áp vào pieces, khoảng sai hoặc bỏ quá nhiều thì giữ nguyên', () => {
  const v = V('v1', W('một hai ba bốn năm sáu bảy tám'));
  const plan = C.planScript([{ n: 1, refs: ['v1'], sents: [{ text: 'một hai ba bốn năm sáu bảy tám' }] }], [v]);
  const t0 = plan.frames[0].sents[0].takes[0];
  const P = C.fromClaude({ picks: [{ frame: 1, sent: 1, take: 1, cut: [[2.15, 2.95]], why: 'vấp giữa câu' }] }, plan, JSON.parse);
  const t = P.frames[0].sents[0].takes[0];
  assert.equal(t.pieces.length, 2);
  assert.equal(heard(v, t), 'một hai ba sáu bảy tám');
  assert.equal(plan.frames[0].sents[0].takes[0].pieces.length, t0.pieces.length, 'kế hoạch gốc không đổi');
  // ngoài lần nói / bỏ quá 60 %: bỏ qua cut, vẫn nhận lần nói
  const Q = C.fromClaude({ picks: [{ frame: 1, sent: 1, take: 1, cut: [[20, 25]] }] }, plan, JSON.parse);
  assert.deepEqual(Q.frames[0].sents[0].takes[0].pieces, t0.pieces);
  assert.equal(C.cutPieces(t0, [[1, 3.8]]), null);
  assert.equal(C.cutPieces(t0, [null, 0, 'x']), null); // phần tử hỏng: không ném lỗi
  assert.equal(C.fromClaude({ picks: [{ frame: 1, sent: 1, take: 1, cut: [null] }] }, plan, JSON.parse).frames[0].sents[0].take, 0);
  // đề bài có giờ từng chữ và hướng dẫn cut
  const p = C.prompt(plan, [v]);
  assert.match(p, /"cut"/);
  assert.match(p, /một@1 hai@1\.4/);
});

test('đầu chữ bỏ dở: chữ một ký tự ("a" trước "anh") không bị coi là nói dở', () => {
  const v = V('v1', W('cảm ơn a anh rất nhiều'));
  assert.equal(heard(v, C.takesOf({ text: 'Cảm ơn anh rất nhiều.' }, v, null)[0]), 'cảm ơn a anh rất nhiều');
});
