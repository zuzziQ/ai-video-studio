// S36 M244–M246: timeline gọn — nhóm element thu thành một khối, co giãn / cắt cả nhóm, lọc theo loại (studio/features/92_tlgroup.core.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const C = createRequire(import.meta.url)('../../studio/features/92_tlgroup.core.js');

// Mô phỏng build() của studio.js: nhóm g1 (shape + 2 chữ, cùng giờ), nhóm g2 (ảnh có giờ riêng), một sticker lẻ.
function fixture() {
  const a = { type: 'shape', t0: 1, t1: 4, grp: 'g1', grp_name: 'Thẻ giá' };
  const b = { type: 'text', t0: 1, t1: 4, grp: 'g1', lines: [{ text: 'Giá' }] };
  const c = { type: 'text', t0: 1, t1: 4, grp: 'g1', lines: [{ text: '5 tỷ' }] };
  const p1 = { type: 'photo', t0: 6, t1: 8, grp: 'g2', grp_name: 'Ảnh' }, p2 = { type: 'photo', t0: 8, t1: 10, grp: 'g2' }, cap = { type: 'text', t0: 6, t1: 10, grp: 'g2', lines: [{ text: 'Căn hộ' }] };
  const st = { type: 'sticker', t0: 2, t1: 3 };
  const scenes = [a, b, c, p1, p2, cap, st];
  const comps = [
    { kind: 'scene', track: 'gfx', obj: a, scene: a, t0: 1, t1: 4 },
    { kind: 'line', track: 'add', obj: b.lines[0], scene: b, t0: 1, t1: 4 },
    { kind: 'line', track: 'add', obj: c.lines[0], scene: c, t0: 1, t1: 4 },
    { kind: 'scene', track: 'broll', obj: p1, scene: p1, t0: 6, t1: 8 },
    { kind: 'scene', track: 'broll', obj: p2, scene: p2, t0: 8, t1: 10 },
    { kind: 'line', track: 'add', obj: cap.lines[0], scene: cap, t0: 6, t1: 10 },
    { kind: 'scene', track: 'gfx', obj: st, scene: st, t0: 2, t1: 3 },
  ];
  return { scenes, comps, a, b, c, p1, p2, cap, st };
}

test('groupsOf: mỗi nhóm ≥ 2 phần thành một khối có tên, số phần, hộp thời gian; nhóm không chồng giờ chung một hàng', () => {
  const { comps } = fixture();
  const gs = C.groupsOf(comps);
  assert.deepEqual(gs.map(g => [g.gid, g.name, g.n, g.t0, g.t1]), [['g1', 'Thẻ giá', 3, 1, 4], ['g2', 'Ảnh', 3, 6, 10]]);
  assert.deepEqual(gs[0].tracks, { gfx: 1, add: 2 });
  assert.equal(C.lanes(gs), 1);
});

test('groupsOf: nhóm chỉ còn một scene hoặc phần không nằm trên track thì không thu', () => {
  const s = { type: 'shape', t0: 0, t1: 1, grp: 'g9' };
  assert.equal(C.groupsOf([{ kind: 'scene', track: 'gfx', obj: s, scene: s, t0: 0, t1: 1 }, { kind: 'badge', track: null, obj: {}, scene: s, t0: 0, t1: 1 }]).length, 0);
});

test('ownParts: chỉ phần không chạy trọn hộp nhóm', () => {
  const { comps } = fixture(); const [g1, g2] = C.groupsOf(comps);
  assert.equal(C.ownParts(g1.items, g1).length, 0);
  assert.deepEqual(C.ownParts(g2.items, g2).map(c => c.obj.type), ['photo', 'photo']);
});

test('subParts (M247): mở nhóm mặc định hiện mọi phần theo giờ, xếp hàng tham lam; ≡ bật chỉ phần có giờ riêng', () => {
  const { comps } = fixture(); const [g1, g2] = C.groupsOf(comps);
  const all = C.subParts(g1, false);
  assert.equal(all.length, 3); // nhóm mọi phần cùng giờ vẫn thấy đủ, không còn hàng con rỗng
  assert.equal(C.lanes(all), 3);
  const l2 = C.subParts(g2, false);
  assert.deepEqual(l2.map(c => c.t0), [6, 6, 8]);
  assert.equal(C.lanes(l2), 2); // 2 ảnh nối tiếp chung một hàng, chữ chạy suốt một hàng
  assert.equal(C.subParts(g1, true).length, 0);
  assert.deepEqual(C.subParts(g2, true).map(c => c.obj.type), ['photo', 'photo']);
  assert.notEqual(C.subParts(g2, false), g2.items); // không sắp lại mảng gốc của nhóm
});

test('blkFit (M247): khối nhóm hẹp bỏ icon / số phần trước tên; < 40 px chỉ còn nút mở', () => {
  assert.equal(C.blkFit(30), 'w-xs');
  assert.equal(C.blkFit(39.9), 'w-xs');
  assert.equal(C.blkFit(40), 'w-s');
  assert.equal(C.blkFit(159), 'w-s');
  assert.equal(C.blkFit(160), '');
});

test('scaleTimes / trimSpan: kéo mép khối nhóm co giãn mọi phần theo cùng tỉ lệ, không ra trước 0', () => {
  const items = [{ t0: 6, t1: 8 }, { t0: 8, t1: 10 }, { t0: 6, t1: 10 }], sp = C.span(items);
  const nb = C.trimSpan(sp, 'r', -2); // 6–10 → 6–8
  assert.deepEqual(nb, { t0: 6, t1: 8 });
  assert.deepEqual(C.scaleTimes(items, sp, nb), [{ t0: 6, t1: 7 }, { t0: 7, t1: 8 }, { t0: 6, t1: 8 }]);
  assert.deepEqual(C.trimSpan({ t0: 1, t1: 4 }, 'l', -5), { t0: 0, t1: 4 });
  assert.deepEqual(C.trimSpan({ t0: 1, t1: 4 }, 'l', 9), { t0: 3.95, t1: 4 });
});

test('splitGroup: phần đi qua điểm cắt tách đôi, nửa phải sang nhóm mới "(2)"; giờ dòng lồng bên trong cắt theo', () => {
  const { scenes, p1, p2, cap } = fixture();
  cap.lines.push({ text: 'Sau', t: 9 });
  const r = C.splitGroup(scenes, 'g2', 8.5, 'g3');
  assert.equal(r.id, 'g3');
  assert.deepEqual([p1.grp, p2.grp, cap.grp], ['g2', 'g2', 'g2']);
  assert.deepEqual([p2.t0, p2.t1, cap.t1], [8, 8.5, 8.5]);
  assert.deepEqual(cap.lines.map(l => l.text), ['Căn hộ']); // dòng bắt đầu sau điểm cắt chỉ ở nửa phải
  const right = scenes.filter(s => s.grp === 'g3');
  assert.equal(right.length, 2);
  assert.ok(right.every(s => s.t0 === 8.5 && s.grp_name === 'Ảnh (2)'));
  assert.equal(scenes.indexOf(right[0]), scenes.indexOf(p2) + 1); // bản sao nằm ngay sau scene gốc (giữ thứ tự lớp)
  assert.deepEqual(right.find(s => s.type === 'text').lines.map(l => [l.text, l.t]), [['Căn hộ', undefined], ['Sau', 9]]);
  assert.ok(right.every(s => !('cid' in s)));
});

test('splitGroup: điểm cắt sát mép hoặc ngoài hộp thì không cắt; bên còn 1 phần thì bỏ nhóm bên đó', () => {
  const f = fixture();
  assert.equal(C.splitGroup(f.scenes, 'g2', 6.02, 'g3'), null);
  assert.equal(C.splitGroup(f.scenes, 'g2', 12, 'g3'), null);
  const r = C.splitGroup(f.scenes, 'g2', 7, 'g3'); // p1 + cap qua điểm cắt; p2 sang phải → trái còn p1, cap (2) / phải 3
  assert.equal(r.left.length, 2); assert.equal(r.right.length, 3);
  const g = fixture(); g.p1.t1 = 9; g.p2.t0 = 9.5; g.cap.t1 = 9; // cắt 9.2: chỉ p2 bên phải → bỏ nhóm bên phải
  const r2 = C.splitGroup(g.scenes, 'g2', 9.2, 'g3');
  assert.equal(r2.id, null); assert.equal(g.p2.grp, undefined);
});

test('splitGroup: phần khoá không cắt, giữ bên trái', () => {
  const f = fixture(); f.cap.locked = true;
  C.splitGroup(f.scenes, 'g2', 9, 'g3');
  assert.equal(f.cap.grp, 'g2'); assert.equal(f.cap.t1, 10);
});

test('showTrack: lọc theo loại, video chính luôn hiện, hàng con của nhóm theo bộ lọc Mẫu', () => {
  assert.ok(C.showTrack('all', 'add'));
  assert.ok(C.showTrack('text', 'video'));
  assert.ok(C.showTrack('text', 'cap')); assert.ok(!C.showTrack('text', 'gfx'));
  assert.ok(C.showTrack('grp', 'g:g1')); assert.ok(!C.showTrack('audio', 'grp'));
  assert.ok(C.showTrack('audio', 'xa:2'));
});

test('metrics / infoText', () => {
  assert.equal(C.metrics(true).lane, 18); assert.equal(C.metrics(false).video, 64);
  assert.equal(C.infoText(1, 5, 111, '0:33'), '1 clip · 5 nhóm · 111 thành phần · 0:33');
  assert.equal(C.infoText(2, 0, 3, '0:10'), '2 clip · 3 thành phần · 0:10');
});
