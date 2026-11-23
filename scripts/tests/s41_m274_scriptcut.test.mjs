// S41 M274: lõi "Dựng theo kịch bản" (studio/features/93_scriptcut.core.js) + dò hàng tiêu đề của bảng kịch bản
// (scripts/script_table.mjs sheetRows). Dữ liệu giả, không gọi Claude, không ffmpeg.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { sheetRows, roleOf } from '../script_table.mjs';

const C = createRequire(import.meta.url)('../../studio/features/93_scriptcut.core.js');
const M = createRequire(import.meta.url)('../../studio/features/93_mergetakes.core.js');
// lời giả: mỗi chữ 0,3 s, cách 0,1 s; `|n` = lặng n giây trước chữ kế
function W(text, t0 = 1) {
  const out = []; let t = t0;
  for (const x of text.split(/\s+/)) { const m = /^\|([\d.]+)$/.exec(x); if (m) { t += +m[1]; continue; } out.push({ w: x, s: +t.toFixed(2), e: +(t + 0.3).toFixed(2) }); t += 0.4; }
  return out;
}
const V = (id, name, text, dur = 30) => ({ id, name, file: `media/${name}`, seq: { seq: `media/${id}_frames/%05d.jpg`, fps: 30, count: dur * 30 }, dur, words: text ? W(text) : [] });

test('bảng kịch bản: hàng tiêu đề nằm dưới các hàng thông tin chung, cột trống bỏ', () => {
  const raw = [['', 'TIKTOK PHỤ 3056'], ['', 'Sản phẩm', '82X Classic Collagen'], ['', 'Nội dung', 'Da đang đẹp'], [],
    ['', 'Frame', 'VOICE OFF: 1263', 'SOURCE', 'TEXT', 'NOTE'], ['', '1', 'Câu một.', '1268', '', 'Dẫn trực tiếp'], ['', '2', 'Câu hai.', '5936\n7258', 'Chữ', 'Voice off']];
  const t = sheetRows(raw);
  assert.deepEqual(t.columns, ['Frame', 'VOICE OFF: 1263', 'SOURCE', 'TEXT', 'NOTE']);
  assert.equal(t.rows.length, 2);
  assert.equal(t.rows[1].SOURCE, '5936\n7258');
  assert.equal(t.meta['Sản phẩm'], '82X Classic Collagen');
  assert.equal(roleOf('Frame'), 'skip');
  assert.equal(roleOf('VOICE OFF: 1263'), 'say');
  // không hàng nào đủ 3 vai trò: hàng đầu như cũ
  assert.deepEqual(sheetRows([['a', 'b'], ['1', '2']]).columns, ['a', 'b']);
});

test('SOURCE → video: số trong tên, dải số, tiền tố chữ, xuống dòng / chấm phẩy', () => {
  const vs = ['Duy1268 - màu.mp4', 'Duy1278 - màu.mp4', 'Duy1280 - màu.mp4', 'Bản sao của C0001 - màu.mp4', 'Bản sao của C0002 - màu.mp4', 'Bản sao của C0003 - màu.mp4', 'Duy1323 - màu.mp4', 'Duy1324 - màu.mp4', 'Duy5936 - màu.mp4', 'Duy7258 - màu.mp4']
    .map((n, i) => V('v' + (i + 1), n, ''));
  const id = s => C.refsOf([s], vs).map(x => vs.find(v => v.id === x).name.match(/[A-Z]?\d{4}/)[0]);
  assert.deepEqual(id('1268'), ['1268']);
  assert.deepEqual(id('1280 - 1278'), ['1280', '1278']); // dải đi lùi, 1279 không có
  assert.deepEqual(id('C0001 - C0003'), ['C0001', 'C0002', 'C0003']);
  assert.deepEqual(id('1323; 1324'), ['1323', '1324']);
  assert.deepEqual(C.refsOf(['5936', '7258'], vs).length, 2);
  assert.deepEqual(id('9999'), []);
});

test('ghi chú → kiểu frame', () => {
  assert.equal(C.modeHint(['Dẫn trực tiếp Mẫu cầm điện thoại']), 'direct');
  assert.equal(C.modeHint(['Voice off Quay cận cảnh']), 'voice');
  assert.equal(C.modeHint(['Voice off ... Dẫn trực tiếp Mẫu chỉ nhẹ']), 'mixed');
  assert.equal(C.modeHint([]), null);
});

test('nói hỏng rồi nói lại: chọn lần cuối nói trọn câu, lần nói dở bỏ', () => {
  const v = V('v1', 'Duy1268.mp4', 'da đang căng mướt thế |2 ờ |1 da đang căng mướt thế này uống collagen làm gì |1.5 da đang căng mướt thế này uống collagen làm gì cho tốn tiền');
  const takes = C.takesOf({ text: 'Da đang căng mướt thế này, uống Collagen làm gì cho tốn tiền?' }, v, null);
  assert.equal(takes.length, 3);
  const k = C.pickTake(takes);
  assert.equal(k, 2);
  assert.equal(takes[k].cov, 1);
  assert.ok(takes[k].s > 9, 'lần cuối');
});

test('vấp giữa câu (≥ 3 chữ chèn) bị cắt, lặng > 0,35 s tách khúc', () => {
  const v = V('v1', 'a.mp4', 'collagen dưới da đã ờ không phải nói lại |0.3 sụt giảm rồi |1 đừng đợi');
  const [t] = C.takesOf({ text: 'collagen dưới da đã sụt giảm rồi' }, v, null);
  assert.equal(t.cov, 1);
  assert.equal(t.pieces.length, 2, 'bỏ "ờ không phải nói lại"');
  const heard = t.pieces.flatMap(p => v.words.filter(w => w.s >= p.in && w.e <= p.out).map(w => w.w));
  assert.deepEqual(heard, ['collagen', 'dưới', 'da', 'đã', 'sụt', 'giảm', 'rồi']);
  assert.ok(t.pieces[0].in < v.words[0].s && t.pieces[0].in >= v.words[0].s - 0.121, 'chừa 0,12 s (M277 PAD_IN)');
});

test('kế hoạch: direct trong file SOURCE, voice off tự nhận, voice off lấy hình SOURCE không lời + tắt tiếng', () => {
  const vs = [
    V('v1', 'Duy1268.mp4', 'xin chào các nàng hôm nay mình nói về da', 20),
    V('v2', 'Duy5936.mp4', '', 12), // quay sản phẩm, không lời
    V('v3', 'Duy1263.mp4', 'sở hữu hàm lượng collagen cao |1 sở hữu hàm lượng collagen cao giúp da căng bóng |1 uống mỗi ngày nhé', 40),
    V('v4', 'Duy9999.mp4', '', 10), // không frame nào dùng: B-roll trám
  ];
  const segs = [{ say: 'Xin chào các nàng, hôm nay mình nói về da.', broll: ['1268'], note: ['Dẫn trực tiếp'] },
    { say: 'Sở hữu hàm lượng collagen cao giúp da căng bóng. Uống mỗi ngày nhé!', broll: ['5936'], note: ['Voice off'] }];
  const frames = C.framesOf(segs, vs);
  assert.equal(frames.length, 2); assert.deepEqual(frames[1].refs, ['v2']);
  const plan = C.planScript(frames, vs);
  assert.equal(plan.voice, 'v3');
  assert.equal(plan.frames[0].sents[0].kind, 'direct');
  assert.deepEqual(plan.frames[1].sents.map(s => s.kind), ['voice', 'voice']);
  assert.ok(plan.frames[1].sents[0].takes[plan.frames[1].sents[0].take].s > 3, 'lần nói lại đủ câu');
  const a = C.assemble(plan, vs);
  const vo = a.voice.reduce((n, p) => n + p.out - p.in, 0), vis = a.clips.filter(c => c.frame === 2);
  assert.ok(vis.length && vis.every(c => c.mute && c.vid === 'v2'), 'hình voice off từ SOURCE, tắt tiếng');
  assert.ok(Math.abs(vis.reduce((n, c) => n + c.out - c.in, 0) - vo) < 0.05, 'hình phủ đủ lời');
  assert.equal(a.voice[0].t0, +a.clips.filter(c => c.frame === 1).reduce((n, c) => n + c.out - c.in, 0).toFixed(2));
  assert.ok(Math.abs(a.duration - (a.voice.at(-1).t0 + a.voice.at(-1).out - a.voice.at(-1).in)) < 0.05);
  assert.ok(a.words.length >= 18 && a.words.every((w, i) => !i || w.s >= a.words[i - 1].s));
  assert.ok(a.fillers.some(f => f.vid === 'v4'), 'video không dùng vào B-roll');
  assert.ok(!a.fillers.some(f => f.vid === 'v3'), 'file voice off không làm cảnh trám');
  // tắt câu → bản dựng ngắn lại; caps dựng được từ lời mới
  plan.frames[1].sents[1].on = false;
  assert.ok(C.assemble(plan, vs).duration < a.duration);
  assert.ok(M.capsFrom(a.words).length >= 4);
});

test('SOURCE thiếu hình: lấy cảnh trám từ video không dùng, báo', () => {
  const vs = [V('v1', 'Duy1263.mp4', 'một hai ba bốn năm sáu bảy tám chín mười |1 một hai ba bốn năm sáu bảy tám chín mười', 30), V('v2', 'Duy5936.mp4', '', 2), V('v3', 'Duy8888.mp4', '', 10)];
  const plan = C.planScript(C.framesOf([{ say: 'Một hai ba bốn năm sáu bảy tám chín mười.', broll: ['5936'], note: ['Voice off'] }, { say: 'Một hai ba bốn năm sáu bảy tám chín mười.', broll: ['5936'] }], vs), vs, { voiceHint: '1263' });
  assert.equal(plan.voice, 'v1');
  const a = C.assemble(plan, vs);
  assert.ok(a.clips.some(c => c.vid === 'v3'), 'cảnh trám');
  assert.ok(a.warn.some(w => /cảnh trám/.test(w)));
});

test('Claude chọn lần nói: kiểm bằng luật, JSON lỏng, lần phủ thấp bị bỏ qua', () => {
  const v = V('v1', 'Duy1268.mp4', 'da đang căng mướt thế này |2 da đang căng mướt thế này uống collagen làm gì cho tốn tiền |2 da đang căng mướt thế này uống collagen làm gì cho tốn tiền');
  const plan = C.planScript(C.framesOf([{ say: 'Da đang căng mướt thế này, uống Collagen làm gì cho tốn tiền?', broll: ['1268'] }], [v]), [v]);
  const s = plan.frames[0].sents[0]; assert.equal(s.take, 2);
  const p = C.fromClaude('```json\n{"picks":[{"frame":"1","sent":1,"take":2,"why":"lần 3 nhanh quá",}]}\n```', plan, M.looseJSON);
  assert.equal(p.by, 'claude'); assert.equal(p.frames[0].sents[0].take, 1); assert.equal(plan.frames[0].sents[0].take, 2, 'không sửa kế hoạch gốc');
  assert.throws(() => C.fromClaude({ picks: [{ frame: 1, sent: 1, take: 1 }] }, plan, M.looseJSON), /không khớp/); // lần 1 nói dở
  assert.equal(C.fromClaude({ picks: [{ frame: 1, sent: 1, take: null }, { frame: 1, sent: 1, take: 2 }] }, plan, M.looseJSON).frames[0].sents[0].on, true);
  assert.match(C.prompt(plan, [v]), /lần 3 \[luật chọn\]/);
});

test('Lời nói khác kịch bản: lấy lần cuối phủ ≥ 0,4, đánh dấu weak + cảnh báo', () => {
  const v = V('v1', 'Duy1271.mp4', 'nhắn tin ngay tám hai để dinh em classic colagen chuẩn nhật |2 nhắn tin ngay tám hai để dinh em classic colagen chuẩn nhật này về');
  const plan = C.planScript(C.framesOf([{ say: 'Nhắn ngay tám hai rinh em Classic Collagen chuẩn Nhật chăm sóc làn da từ sâu bên trong', broll: ['1271'] }], [v]), [v]);
  const s = plan.frames[0].sents[0];
  assert.equal(s.takes.length, 2); assert.equal(s.take, 1, 'lần sau'); assert.equal(s.weak, true); assert.equal(s.on, true);
  assert.ok(plan.warn.some(w => /khác kịch bản/.test(w)));
  assert.equal(C.stats(plan).weak, 1);
  assert.equal(C.pickLoose([{ cov: 0.3 }]), -1);
});
