// S31 M216: nhóm element lưu bằng trường grp / grp_name trên scene (studio/features/88_group.core.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readSrc } from './_src.mjs';

const G = createRequire(import.meta.url)('../../studio/features/88_group.core.js');

// Mô phỏng build() của studio.js: shape (kind scene) + 2 chữ thêm (kind line) cùng nhóm g1, một sticker lẻ.
function fixture() {
  const box = { type: 'shape', t0: 1, t1: 4, grp: 'g1', grp_name: 'Thẻ giá' };
  const t1 = { type: 'text', t0: 1, t1: 4, grp: 'g1', lines: [{ text: 'Giá', x: 300, y: 600 }] };
  const t2 = { type: 'text', t0: 1.5, t1: 4, grp: 'g1', lines: [{ text: '5 tỷ', x: 420, y: 700 }] };
  const lone = { type: 'sticker', t0: 0, t1: 2 };
  const scenes = [box, t1, t2, lone];
  const comps = [
    { obj: { src: 'a.mp4' }, kind: 'clip', t0: 0, t1: 10 },
    { obj: box, kind: 'scene', scene: box, t0: 1, t1: 4 },
    { obj: t1.lines[0], kind: 'line', scene: t1, t0: 1, t1: 4 },
    { obj: t2.lines[0], kind: 'line', scene: t2, t0: 1.5, t1: 4 },
    { obj: lone, kind: 'scene', scene: lone, t0: 0, t1: 2 },
  ];
  return { scenes, comps, box, t1, t2, lone };
}

test('gidOf / members: phần tử của nhóm đọc từ scene, clip không có nhóm', () => {
  const f = fixture();
  assert.equal(G.gidOf(f.comps[1]), 'g1');
  assert.equal(G.gidOf(f.comps[2]), 'g1');
  assert.equal(G.gidOf(f.comps[0]), null);
  assert.equal(G.gidOf(f.comps[4]), null);
  assert.deepEqual(G.members(f.comps, 'g1').map(c => c.kind), ['scene', 'line', 'line']);
  assert.deepEqual(G.members(f.comps, null), []);
  assert.equal(G.nameOf(f.scenes, 'g1'), 'Thẻ giá');
});

test('selectionOf: bấm một phần = cả nhóm; đang ở trong nhóm = chỉ phần đó', () => {
  const f = fixture();
  const s = G.selectionOf(f.comps[2], f.comps, null);
  assert.equal(s.sel, f.comps[2]);
  assert.deepEqual(s.multi, [f.comps[1], f.comps[3]]);
  assert.equal(s.grp, 'g1');
  const inside = G.selectionOf(f.comps[2], f.comps, 'g1');
  assert.deepEqual(inside.multi, []);
  assert.equal(inside.grp, null);
  const lone = G.selectionOf(f.comps[4], f.comps, null);
  assert.deepEqual(lone.multi, []);
});

test('bbox: hộp bao của các hộp con', () => {
  assert.deepEqual(G.bbox([{ x: 10, y: 20, w: 100, h: 50 }, { x: 60, y: 0, w: 100, h: 30 }, null]), { x: 10, y: 0, w: 150, h: 70 });
  assert.equal(G.bbox([]), null);
});

test('scaleAbout: phóng quanh tâm hộp bao, vị trí và cỡ cùng đổi', () => {
  const c = { x: 100, y: 100 };
  assert.deepEqual(G.scaleAbout({ x: 150, y: 80, size: 40 }, c, 2), { x: 200, y: 60, size: 80 });
  assert.deepEqual(G.scaleAbout({ x: 100, y: 100, size: 10 }, c, 0.5), { x: 100, y: 100, size: 5 });
  // hệ số kẹp dưới (không lật / không về 0)
  assert.ok(G.scaleAbout({ x: 150, y: 100, size: 40 }, c, -3).size > 0);
});

test('shiftTimes: dời cả nhóm, không cho phần tử sớm nhất ra trước 0 s', () => {
  const it = [{ t0: 1, t1: 4 }, { t0: 1.5, t1: 4 }];
  assert.deepEqual(G.shiftTimes(it, 2), [{ t0: 3, t1: 6 }, { t0: 3.5, t1: 6 }]);
  assert.deepEqual(G.shiftTimes(it, -5), [{ t0: 0, t1: 3 }, { t0: 0.5, t1: 3 }]);
});

test('trimTimes: kéo mép trái / phải áp cho mọi phần tử, giữ độ dài tối thiểu', () => {
  const it = [{ t0: 1, t1: 4 }, { t0: 1.5, t1: 4 }];
  assert.deepEqual(G.trimTimes(it, 'r', -1), [{ t0: 1, t1: 3 }, { t0: 1.5, t1: 3 }]);
  assert.deepEqual(G.trimTimes(it, 'l', 0.5), [{ t0: 1.5, t1: 4 }, { t0: 2, t1: 4 }]);
  const tight = G.trimTimes(it, 'r', -10);
  assert.ok(tight.every(x => x.t1 - x.t0 >= 0.05 - 1e-9));
  assert.ok(G.trimTimes(it, 'l', -5).every(x => x.t0 >= 0));
  assert.deepEqual(G.span(it), { t0: 1, t1: 4 });
});

test('newId / make / unmake: nhóm mới có id không trùng, bỏ nhóm xoá trường', () => {
  const f = fixture();
  const id = G.newId(f.scenes);
  assert.notEqual(id, 'g1');
  const n = G.make([f.lone, f.box], id, f.scenes);
  assert.equal(n.count, 2);
  assert.equal(f.lone.grp, id);
  assert.equal(f.box.grp, id); // chuyển sang nhóm mới
  assert.match(f.lone.grp_name, /^Nhóm \d+$/);
  assert.equal(G.make([f.lone], 'x', f.scenes).count, 0); // một scene: không nhóm
  assert.equal(G.unmake(f.scenes, id), 2);
  assert.equal('grp' in f.box, false);
  assert.equal('grp_name' in f.lone, false);
});

test('cloneGroup: nhân bản đổi id nhóm, giữ tên, bỏ cid / _orig / locked', () => {
  const f = fixture();
  f.box.cid = 's0'; f.box._orig = { a: 1 }; f.box.locked = true;
  const cp = G.cloneGroup([f.box, f.t1, f.t2], 'g9');
  assert.equal(cp.length, 3);
  assert.ok(cp.every(s => s.grp === 'g9'));
  assert.equal(cp[0].grp_name, 'Thẻ giá');
  assert.equal(cp[0].cid, undefined); assert.equal(cp[0]._orig, undefined); assert.equal(cp[0].locked, undefined);
  assert.notEqual(cp[1].lines, f.t1.lines); // bản độc lập
  assert.equal(f.box.grp, 'g1'); // bản gốc không đổi
});

test('remapGroups: dán / ⌥ kéo cho id nhóm mới; chỉ còn một phần thì bỏ nhóm', () => {
  const f = fixture();
  const a = { type: 'shape', grp: 'g1', grp_name: 'Thẻ giá' }, b = { type: 'text', grp: 'g1' }, c = { type: 'text', grp: 'g7' };
  G.remapGroups([a, b, c], f.scenes);
  assert.equal(a.grp, b.grp);
  assert.notEqual(a.grp, 'g1');
  assert.ok(!f.scenes.some(s => s.grp === a.grp));
  assert.equal('grp' in c, false);
  assert.equal('grp_name' in c, false);
});

test('layerTree: bảng Lớp gom phần tử cùng nhóm dưới một dòng nhóm, ở chỗ phần trên cùng', () => {
  const f = fixture();
  const list = [f.comps[3], f.comps[4], f.comps[2], f.comps[1]]; // trên cùng ở đầu, sticker chen giữa
  const tree = G.layerTree(list);
  assert.equal(tree.length, 2);
  assert.equal(tree[0].grp, 'g1');
  assert.deepEqual(tree[0].items, [f.comps[3], f.comps[2], f.comps[1]]);
  assert.equal(tree[1].c, f.comps[4]);
});

test('cycleStack: bấm lặp trong nhóm chỉ đi qua phần của nhóm, không rơi xuống letterbox phủ khung (cs-dien-anh)', () => {
  const L = createRequire(import.meta.url)('../../studio/features/67_layers.core.js');
  const lb = { kind: 'scene', scene: { type: 'cine_letterbox' } };
  const txt = { kind: 'line', scene: { type: 'text', grp: 'g1' } }, rule = { kind: 'scene', scene: { type: 'celem', grp: 'g1' } };
  const other = { kind: 'scene', scene: { type: 'celem', grp: 'g2' } };
  // chỉ một phần của nhóm dưới con trỏ: bấm lại giữ nguyên chữ
  assert.equal(L.nextBelow(G.cycleStack([txt, lb], 'g1'), txt), txt);
  // hai phần: đi vòng trong nhóm, bỏ nhóm khác và letterbox
  assert.deepEqual(G.cycleStack([txt, other, rule, lb], 'g1'), [txt, rule]);
  assert.equal(L.nextBelow(G.cycleStack([txt, other, rule, lb], 'g1'), txt), rule);
  // ngoài nhóm: cả chồng như cũ (M142)
  assert.deepEqual(G.cycleStack([txt, lb], null), [txt, lb]);
  assert.deepEqual(G.cycleStack(undefined, 'g1'), []);
});

test('studio.js: bấm lặp dùng cycleStack theo nhóm đang ở trong, bấm đúp hoàn lại lượt bấm lặp của cú bấm đầu', async () => {
  const fs = await import('node:fs');
  const src = readSrc(new URL('../../studio/studio.js', import.meta.url));
  assert.match(src, /cycleStack\(pickAll\(d\.cyc\.px, d\.cyc\.py\), ingrp\)/);
  const dbl = src.slice(src.indexOf("$('#overlay').addEventListener('dblclick'"));
  assert.match(dbl.slice(0, 400), /cycUndo && sel === cycUndo\.to[^\n]*ingrp = cycUndo\.grp; select\(cycUndo\.from\)/);
});
