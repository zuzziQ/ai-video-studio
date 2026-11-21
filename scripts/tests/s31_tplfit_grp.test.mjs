// S31 M216 (sửa chọn trên preview): "Bám lời thoại" canh giờ một nhóm element (grp) như một đơn vị.
// Lỗi cũ: mỗi phần của nhóm canh riêng và bị ép không chồng nhau, nên các phần vốn hiện cùng lúc bị xếp nối tiếp
// (mẫu bản 2 kh-top-5-meo-hoc: bấm số hạng trên preview không ra nhóm vì phần còn lại chưa hiện).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fitTimes } from '../tpl_fit.mjs';

const infoOf = scenes => scenes.map((s, i) => ({ i, s, fixed: false }));

test('các phần của một nhóm vẫn chồng giờ nhau sau khi canh, khoảng lệch giữ nguyên', () => {
  const sc = [
    { type: 'top_number', t0: 2.5, t1: 4.2, grp: 'a' },
    { type: 'celem', t0: 2.5, t1: 5.4, grp: 'a', anim_delay: 1.45 },
    { type: 'celem', t0: 3.7, t1: 5.4, grp: 'b' },
    { type: 'sticker', t0: 3.7, t1: 5.4, t: 3.7, grp: 'b' },
    { type: 'text', t0: 3.7, t1: 5.4, grp: 'b', lines: [{ text: 'A', t: 3.9 }] },
    { type: 'top_number', t0: 5.4, t1: 7.1, grp: 'c' },
    { type: 'celem', t0: 5.4, t1: 8.3, grp: 'c' },
  ];
  fitTimes(sc, infoOf(sc), { starts: [0, 2.6, 3.8, 5.5, 9], dur: 20 });
  const [n, c, b1, b2, b3, n2, c2] = sc;
  // nhóm a: cả hai phần bắt đầu cùng lúc (cùng một ánh xạ), không bị dồn ra sau nhau
  assert.equal(n.t0, c.t0);
  assert.ok(n.t1 > c.t0 && c.t0 < n.t1, 'hai phần của nhóm a chồng giờ nhau');
  assert.equal(c.anim_delay, 1.45, 'anim_delay không đổi');
  // nhóm b: ba phần cùng t0, mốc t bên trong dời theo
  assert.equal(b1.t0, b2.t0); assert.equal(b2.t0, b3.t0);
  assert.equal(b1.t1, b3.t1);
  assert.equal(b2.t, b2.t0);
  assert.ok(Math.abs(b3.lines[0].t - b3.t0 - 0.2) < .011, "mốc chữ giữ độ lệch so với đầu nhóm");
  // nhóm c vẫn sau nhóm b (đơn vị nối nhau không chồng)
  assert.ok(n2.t0 >= b1.t1 - 1e-9 && c2.t0 === n2.t0);
});

test('scene lẻ (không grp, hoặc nhóm chỉ một phần) canh như trước', () => {
  const sc = [
    { type: 'lower_third', t0: 3, t1: 5 },
    { type: 'lower_third', t0: 3.2, t1: 5, grp: 'solo' },
  ];
  fitTimes(sc, infoOf(sc), { starts: [0, 3.1, 6], dur: 20 });
  assert.equal(sc[0].t0, 3.1);
  assert.ok(sc[1].t0 >= sc[0].t1, 'scene lẻ thứ hai bị đẩy ra sau scene đầu như luật cũ');
});
