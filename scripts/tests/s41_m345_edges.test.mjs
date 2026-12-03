// S41 M345: Dựng theo kịch bản không cụt đầu / đuôi câu, không lặp tiếng giữa hai khúc liền nhau, có bước tự kiểm
// (studio/features/93_scriptcut.core.js extendEdges / piecesOf / trimOverlap / audit). Số liệu trích từ ORDER 3056
// (whisper + voiced thật, rút gọn). Dữ liệu giả, không ffmpeg, không Claude.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const C = createRequire(import.meta.url)('../../studio/features/93_scriptcut.core.js');
// "chữ@s-e ..." → words
const W = str => str.trim().split(/\s+/).map(x => { const m = /^(.+)@([\d.]+)-([\d.]+)$/.exec(x); return { w: m[1], s: +m[2], e: +m[3] }; });
const frame = (n, refs, texts) => ({ n, refs, sents: texts.map(text => ({ text })), hint: 'direct' });
const take = (pl, f, s) => { const x = pl.frames[f].sents[s]; return x.takes[x.take]; };

// F10 v14: "Nhớ nha là" (5,28–6,5) là lời nói thêm giữa hai câu, phải bỏ; "các nàng sẽ thấy … liền luôn" nói khác kịch bản ở đuôi câu 2, phải giữ
const V14 = { id: 'v14', dur: 20, words: W(`Yêu@2.76-3.2 bản@3.2-3.4 thân@3.4-3.58 là@3.58-3.72 khoản@3.72-3.94 đầu@3.94-4.06 tư@4.06-4.28 đáng@4.28-4.56 giá@4.56-4.86 nhất@4.86-5.08 luôn@5.08-5.28
  Nhớ@5.28-5.94 nha@5.94-6.24 là@6.24-6.5 mỗi@6.5-6.72 ngày@6.72-6.94 25ml@6.94-7.62 Và@7.62-8 uống@8-8.22 duy@8.22-8.46 trì@8.46-8.76 đều@8.76-9 đặn@9-9.18 liệu@9.18-9.34 trình@9.34-9.54
  3@9.54-9.8 tháng@9.8-10.1 Nghỉ@10.1-10.36 1@10.36-10.54 tháng@10.54-10.82 là@10.82-10.98 các@10.98-11.12 nàng@11.12-11.24 sẽ@11.24-11.44 thấy@11.44-11.66 Gia@11.66-11.86 rể@11.86-12.02
  khác@12.02-12.24 biệt@12.24-12.48 liền@12.48-12.76 luôn@12.76-12.98 Nhắn@12.98-13.6 tin@13.6-13.74 ngay@13.74-14.04 82X@14.04-14.62`),
voiced: [[1.58, 2.19], [2.79, 2.9], [3.07, 5.42], [5.69, 7.73], [7.93, 10.58], [10.66, 12.08], [12.16, 13.15], [13.42, 15.7]] };
const F10 = [frame(10, ['v14'], ['Yêu bản thân là khoản đầu tư hời nhất luôn ấy!', 'Mỗi ngày cứ duy trì 25ml, uống đúng liệu trình 3 tháng nghỉ 1 tháng là thấy da dẻ khác hẳn liền.', 'Nhắn ngay 82X'])];

test('nới đuôi qua chữ nói liền tới hết câu, dừng ở lặng thật trước lời nói thêm (Nhớ nha là)', () => {
  const pl = C.planScript(F10, [V14], {});
  const a = take(pl, 0, 0), b = take(pl, 0, 1);
  assert.ok(a.e <= 5.6, `câu 1 không ăn "Nhớ nha là": ${a.e}`);
  assert.ok(b.s >= 6.4 && b.s <= 6.6, `câu 2 vào ở "mỗi": ${b.s}`);
  assert.ok(b.e >= 12.98 && b.e <= 13.3, `câu 2 giữ "các nàng sẽ thấy … liền luôn", không lấn "Nhắn tin": ${b.e}`);
  assert.match(b.text, /liền luôn$/);
});

test('nới đầu theo số token kịch bản chưa khớp; đầu đã khớp thì không nới', () => {
  const v = { id: 'v6', dur: 20, words: W('Ồ@0.2-0.5 Đừng@0.6-0.85 để@0.85-1.1 đến@1.1-1.3 lúc@1.3-1.5 nếp@1.5-1.75 nhăn@1.75-2.0 xuất@2.0-2.3 hiện@2.3-2.6 rõ@2.6-2.8 trên@2.8-3.0 mặt@3.0-3.3') };
  const pl = C.planScript([frame(2, ['v6'], ['Đừng đợi tới lúc nếp nhăn hiện rõ trên mặt'])], [v], {});
  const t = take(pl, 0, 0);
  assert.ok(t.text.startsWith('Đừng để đến lúc'), t.text);
  const pl2 = C.planScript([frame(2, ['v6'], ['lúc nếp nhăn hiện rõ trên mặt'])], [v], {});
  assert.ok(take(pl2, 0, 0).text.startsWith('lúc nếp'), take(pl2, 0, 0).text); // đầu đã khớp: "Đừng để đến" không vào
});

test('không nới đuôi qua dấu kết câu hay đầu câu kế', () => {
  const v = { id: 'v1', dur: 20, words: W('Mình@0.2-0.4 rất@0.4-0.6 thích@0.6-0.9 nó.@0.9-1.1 Cảm@1.15-1.3 ơn@1.3-1.5 nhé@1.5-1.7 Nhắn@1.75-2.0 tin@2.0-2.2 ngay@2.2-2.4 bây@2.4-2.6 giờ@2.6-2.8') };
  const pl = C.planScript([frame(1, ['v1'], ['Mình rất thích nó cực kỳ', 'Nhắn tin ngay bây giờ'])], [v], {});
  assert.ok(take(pl, 0, 0).text.endsWith('nó.'), take(pl, 0, 0).text);
  const v2 = { id: 'v2', dur: 20, words: W('Mình@0.2-0.4 rất@0.4-0.6 thích@0.6-0.9 nó@0.9-1.1 Nhắn@1.15-1.3 tin@1.3-1.5 ngay@1.5-1.7 bây@1.7-1.9 giờ@1.9-2.1') };
  const p2 = C.planScript([frame(1, ['v2'], ['Mình rất thích nó cực kỳ', 'Nhắn tin ngay bây giờ'])], [v2], {});
  assert.ok(take(p2, 0, 0).text.endsWith('nó'), take(p2, 0, 0).text); // câu kế bắt đầu ngay đây
});

// F7 v16: whisper ghi "Nguồn" lúc 84,7 nhưng tiếng thật của chữ bắt đầu ở 85,11 (đoạn tiếng trước [83,84.8] là đuôi "trong")
const V16 = { id: 'v16', dur: 30, words: W(`Sức@83.0-83.3 khỏe@83.3-83.6 toàn@83.6-83.9 diện@83.9-84.2 từ@84.2-84.4 bên@84.4-84.55 trong@84.55-84.7 Nguồn@84.7-85.3 dưỡng@85.3-85.7 chất@85.7-86.0 từ@86.0-86.2 sụn@86.2-86.6 mũi@86.6-86.9 cá@86.9-87.1 hồi@87.1-87.4`),
  voiced: [[82.9, 84.8], [85.11, 88]] };
const F7 = [frame(7, ['v16'], ['Sức khỏe toàn diện từ bên trong', 'Nguồn dưỡng chất từ sụn mũi cá hồi'])];

test('khúc sau vào ở đầu tiếng thật của chữ, không ăn đuôi khúc trước (hết lặp tiếng)', () => {
  const pl = C.planScript(F7, [V16], {});
  const a = take(pl, 0, 0), b = take(pl, 0, 1);
  assert.ok(b.s >= a.e - 0.001, `không chồng: ${a.e} / ${b.s}`);
  assert.ok(b.s >= 85.0 && b.s <= 85.12, `vào ở đầu tiếng thật: ${b.s}`);
  const out = C.assemble(pl, [V16]);
  assert.ok(out.words.some(w => w.w === 'Nguồn'), 'phụ đề không mất chữ Nguồn (đầu whisper trước mép vào)');
  assert.equal(C.audit(pl, [V16]).filter(x => x.kind === 'overlap').length, 0);
});

test('lưới an toàn: hai khúc cùng video chồng giờ → assemble cắt đầu khúc sau; audit báo overlap trên kế hoạch thô', () => {
  const pl = C.planScript(F7, [V16], {});
  const raw = JSON.parse(JSON.stringify(pl));
  raw.frames[0].sents[1].takes[raw.frames[0].sents[1].take].pieces[0].in = 84.58; // kế hoạch cũ (trước M345)
  assert.deepEqual(C.audit(raw, [V16]).filter(x => x.kind === 'overlap').map(x => x.frame), [7]);
  const out = C.assemble(raw, [V16]);
  const [c0, c1] = out.clips.filter(c => !c.mute);
  assert.ok(c1.in >= c0.out - 0.001, `${c0.out} / ${c1.in}`);
  assert.ok(out.fixes.some(f => f.kind === 'overlap'));
  assert.equal(raw.frames[0].sents[1].takes[raw.frames[0].sents[1].take].pieces[0].in, 84.58, 'không sửa kế hoạch gốc');
});

test('audit: đuôi cụt giữa câu, câu thiếu; kế hoạch tốt thì rỗng; planScript đưa "Kiểm lại" vào warn', () => {
  const v = { id: 'v9', dur: 20, words: W('Có@0.2-0.4 ba@0.4-0.6 nỗi@0.6-0.9 sợ@0.9-1.1 tăng@1.1-1.5 kỳ@1.5-1.7 phải@1.7-1.9 không@1.9-2.1') };
  const pl = C.planScript([frame(9, ['v9'], ['Có ba nỗi sợ tăng kỳ phải không', 'Câu này không ai nói'])], [v], {});
  assert.deepEqual(C.audit(pl, [v]).map(x => x.kind), ['missing']); // đuôi đã nới tới hết câu
  const cut = JSON.parse(JSON.stringify(pl)); const t = cut.frames[0].sents[0].takes[0]; t.pieces = [{ in: 0.2, out: 1.5 }];
  const kinds = C.audit(cut, [v]).map(x => x.kind);
  assert.ok(kinds.includes('tail') && kinds.includes('missing'), kinds.join());
  const pl2 = C.planScript(F10, [V14], {}), pl3 = C.planScript(F7, [V16], {});
  assert.equal(C.audit(pl2, [V14]).length, 0); assert.equal(C.audit(pl3, [V16]).length, 0);
  assert.ok(!pl2.warn.some(w => /Kiểm lại/.test(w)));
});
