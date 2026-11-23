// S42 M276 (C55): Xoá chữ / logo ở bước Dựng — áp một bộ vùng cho mọi clip cùng khổ hình của dự án (studio/features/95_wipeall.core.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
const W = req('../../studio/features/95_wipeall.core.js');
const B = req('../../engine/bake.js');
const T = req('../../studio/features/26_tasks.core.js');

const vid = (seq, o = {}) => ({ src: { seq, fps: 24, count: 1059 }, in: 0, out: 10, ...o });
const clips = () => [
  vid('media/a_frames/%05d.jpg'),
  vid('media/a_frames/%05d.jpg', { in: 12, out: 20 }),
  { src: 'media/logo.png', in: 0, out: 3 },
  vid('media/b_frames/%05d.jpg'),
  vid('media/c_frames/%05d.jpg'),
  vid('media/d_frames/%05d.jpg', { locked: true }),
  vid('media/e_frames/%05d.jpg'),
];
const sizes = { 'media/a_frames/%05d.jpg': { w: 576, h: 1024 }, 'media/b_frames/%05d.jpg': { w: 576, h: 1024 }, 'media/c_frames/%05d.jpg': { w: 1080, h: 1920 }, 'media/d_frames/%05d.jpg': { w: 576, h: 1024 } };
const boxes = [{ x: 10, y: 17, w: 80, h: 4 }, { x: 30, y: 78, w: 40, h: 3.5 }];

test('sources: nguồn video khác nhau theo thứ tự, bỏ ảnh tĩnh', () => {
  assert.deepEqual(W.sources(clips()).map(s => [s.seq.split('/')[1], s.idxs]), [['a_frames', [0, 1]], ['b_frames', [3]], ['c_frames', [4]], ['d_frames', [5]], ['e_frames', [6]]]);
  assert.deepEqual(W.sources(null), []);
});

test('plan: chỉ áp clip cùng khổ; khác khổ, ảnh tĩnh, khoá, chưa đo cỡ thì bỏ qua và báo', () => {
  const p = W.plan(clips(), sizes, { w: 576, h: 1024 });
  assert.deepEqual(p.apply, [0, 1, 3]);
  assert.deepEqual(p.skip.map(s => [s.idx, s.why]), [[2, 'still'], [4, 'size'], [5, 'locked'], [6, 'nosize']]);
  assert.deepEqual(p.skip.find(s => s.why === 'size').size, { w: 1080, h: 1920 });
  assert.equal(W.skipText(p.skip), '1 clip khác khổ (1080×1920), 1 clip đang khoá, 1 clip chưa đọc được cỡ khung, 1 ảnh tĩnh');
  assert.deepEqual(W.plan(clips(), sizes, null).apply, [], 'không có khổ mẫu: không áp mù');
  assert.deepEqual(W.plan(clips(), sizes, { w: 1080, h: 1920 }).apply, [4]);
});

test('wipeOf: làm sạch vùng bằng BakeCore.wipeBox, chế độ lạ về delogo, rỗng → null', () => {
  assert.equal(W.wipeOf('soft', [], B.wipeBox), null);
  assert.equal(W.wipeOf('soft', [{ x: 1, y: 1, w: 0, h: 2 }], B.wipeBox), null);
  const w = W.wipeOf('zz', [{ x: 95, y: 5, w: 50, h: 4 }], B.wipeBox);
  assert.deepEqual(w, { mode: 'delogo', boxes: [{ x: 95, y: 5, w: 5, h: 4 }] });
  assert.equal(W.wipeOf('soft', Array(12).fill(boxes[0]), B.wipeBox, B.WIPE_MAX).boxes.length, B.WIPE_MAX);
});

test('applyTo: gắn bake.wipe cho nhiều clip, giữ thao tác khác + vw, không đổi clip đã đúng', () => {
  const L = clips();
  L[3].bake = { hsl: { hue: 10 }, wipe: { mode: 'delogo', boxes: [{ x: 1, y: 1, w: 5, h: 5 }], vw: { d: 'x', a: 'y' } } };
  const wipe = W.wipeOf('soft', boxes, B.wipeBox);
  const p = W.plan(L, sizes, { w: 576, h: 1024 });
  assert.equal(W.applyTo(L, p.apply, wipe), 3);
  for (const i of p.apply) assert.deepEqual({ mode: L[i].bake.wipe.mode, boxes: L[i].bake.wipe.boxes }, wipe);
  assert.deepEqual(L[3].bake.hsl, { hue: 10 }, 'giữ HSL');
  assert.deepEqual(L[3].bake.wipe.vw, { d: 'x', a: 'y' }, 'giữ kết quả videowipe');
  assert.equal(L[4].bake, undefined, 'clip khác khổ không bị gắn');
  assert.notEqual(L[0].bake.wipe.boxes, L[1].bake.wipe.boxes, 'mỗi clip một bản sao vùng');
  assert.equal(W.applyTo(L, p.apply, wipe), 0, 'áp lại cùng bộ vùng: không đổi');
  // mỗi clip có spec nướng riêng theo đoạn in–out → một job bake mỗi clip
  const hashes = p.apply.map(i => B.spec(L[i], 24)?.hash);
  assert.equal(new Set(hashes).size, 3);
  assert.ok(hashes.every(Boolean));
  assert.equal(B.spec(L[0], 24).ops.wipe.mode, 'soft');
});

test('bước Dựng: việc wipe chạy đầu tiên, cần clip video', () => {
  assert.ok(T.byId('wipe'));
  assert.deepEqual(T.steps(['cut', 'wipe', 'subs']).map(s => s.step), ['wipe', 'cut', 'subs']);
  assert.equal(T.avail('wipe', { video: false }).ok, false);
  assert.equal(T.avail('wipe', { video: true }).ok, true);
});
