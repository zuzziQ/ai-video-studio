// S41 M283: phụ đề Dựng theo kịch bản lấy chữ kịch bản khi whisper nghe sai dấu / một chữ cái (studio/features/93_scriptcut.core.js
// scriptText, assemble). Chữ từ ORDER 3056. Dữ liệu giả, không ffmpeg, không Claude.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const C = createRequire(import.meta.url)('../../studio/features/93_scriptcut.core.js');
const mk = s => s.split(' ').map((w, i) => ({ w, s: i * 0.3, e: i * 0.3 + 0.25 }));
const fix = (text, heard) => { const W = mk(heard); return [...C.scriptText(text, W, W.map((_, i) => i)).entries()].map(([i, w]) => `${W[i].w}>${w}`); };

test('whisper nghe sai dấu / một chữ cái giữa hai chữ khớp → chữ kịch bản', () => {
  assert.deepEqual(fix('Da đang căng mướt thế này uống collagen', 'Da đang căng mứt thế này uống collagen'), ['mứt>mướt']);
  assert.deepEqual(fix('bảng thành phần có chiết xuất hoa anh đào', 'bằng thành phần có chiếc xuất hoa anh đào'), ['bằng>bảng', 'chiếc>chiết']);
  assert.deepEqual(fix('tích calo hay nóng trong', 'tích calor hay nóng trong'), ['calor>calo']);
});

test('lời nói khác kịch bản giữ lời thật', () => {
  // "thì" / "thử": hai chữ ngắn đều có thật, diễn viên nói khác
  assert.deepEqual(fix('dưỡng nhan, thử nghía ngay em 82X', 'dưỡng nhan thì nghía thử M82X'), []);
  // diễn giải: "0 đường" nói thành "không đường"
  assert.deepEqual(fix('chuẩn lối sống sạch: 0 đường, 0 bờ eo', 'chuẩn lối sống sạch, không đường, không bờ eo'), []);
  // chữ sai mà hai bên không khớp → không đoán
  assert.deepEqual(fix('Chiều da hết nấc', 'Chiều giá hết nấc'), []);
  // cùng chữ, chỉ khác hoa thường / dấu câu → không đổi
  assert.deepEqual(fix('82X Classic Collagen chuẩn Nhật này nè!', '82X Classic Collagen chuẩn nhật này nè'), []);
});

test('assemble: phụ đề dùng chữ kịch bản, ghi vào Tự sửa', () => {
  const words = mk('Da đang căng mứt thế này uống collagen');
  const v = { id: 'v1', name: 'v1.mp4', dur: 4, words };
  const t = C.takesOf({ text: 'Da đang căng mướt thế này uống collagen' }, v, null)[0];
  assert.ok(t, 'có lần nói');
  const plan = { voice: null, frames: [{ n: 1, refs: [], sents: [{ text: 'Da đang căng mướt thế này uống collagen', on: true, take: 0, takes: [{ ...t, kind: 'direct' }] }] }] };
  const out = C.assemble(plan, [v]);
  assert.equal(out.words.map(w => w.w).join(' '), 'Da đang căng mướt thế này uống collagen');
  assert.match(C.fixSummary(out.fixes), /1 chữ phụ đề theo kịch bản/);
});
