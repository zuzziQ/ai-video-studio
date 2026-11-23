// S31 M228: nhóm element (grp) không vỡ ở các thao tác dời / cắt / dựng lại.
// 1. Cắt ripple (cắt lỗi nói, sửa video bằng chữ, ripple delete; studio/clips.js remapAll, scripts/ripple.mjs): nhóm là một đơn vị
//    (GroupCore.remapTimes): cả nhóm trọn trong đoạn cắt → xoá cả nhóm; cắt ngoài hộp nhóm → cả nhóm dời cùng độ lệch; cắt đè một phần
//    hộp → giữ cả nhóm, mọi phần co theo hộp mới của nhóm (không phần nào bị xoá riêng hay kẹp lệch).
// 2. Đổi thứ tự clip (moveClip): LUẬT = cả nhóm đi theo clip chứa phần lớn thời lượng của nhóm (tổng phần chồng của các phần với
//    từng clip; hoà thì clip đứng trước), dời cùng một độ lệch, không ra trước 0. Scene không nhóm: như cũ (chỉ đi khi gọn trong clip).
// 3. AI dựng giúp không kịch bản dựng lại: nhóm _ai có một phần sửa tay giữ cả nhóm, không thêm nhóm mới cùng đoạn cùng loại gốc (xpl);
//    nhóm chưa sửa tay thay cả nhóm. Server (ai_edit.mjs) = client (20_ai.js).
// C45: scene không grp chạy như trước.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { readSrc } from './_src.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '../..');
const req = createRequire(import.meta.url);
const GroupCore = req('../../studio/features/88_group.core.js');
const SpeedMap = req('../../engine/speed.js'), FX = req('../../engine/fx_registry.js');
const { rippleCut } = await import('../ripple.mjs');
const E = await import('../ai_edit.mjs');

const clip = (n, sec) => ({ src: { seq: `clip${n}/%05d.jpg`, fps: 30, count: sec * 30 }, in: 0, out: sec });
const sc = (type, t0, t1, extra = {}) => ({ type, t0, t1, ...extra });
const g = (id, type, t0, t1, extra = {}) => sc(type, t0, t1, { grp: id, grp_name: 'Nhóm', ...extra });
const find = (tl, type) => tl.scenes.find(s => s.type === type);

test('cắt ripple: nhóm trọn trong đoạn cắt xoá cả nhóm, nhóm sau đoạn cắt dời cùng độ lệch, nhóm bị cắt đè một phần giữ đủ phần', () => {
  const tl = { fps: 30, duration: 10, clips: [clip(0, 10)], scenes: [
    g('g1', 'a', 2, 6), g('g1', 'b', 3, 4), // b trọn trong [2.5, 4.5], a vắt qua
    g('g2', 'd', 7, 8), g('g2', 'e', 7, 9), // sau đoạn cắt
    g('g3', 'f', 2.6, 3), g('g3', 'h', 3, 4.4), // trọn trong đoạn cắt
    sc('lone_in', 3, 4), sc('lone_out', 5, 6), // không nhóm: như cũ
  ], audio: {} };
  const r = rippleCut(tl, [], [[2.5, 4.5]], 300);
  assert.equal(r.removed, 2);
  const T = r.tl;
  assert.deepEqual(T.scenes.map(s => s.type), ['a', 'b', 'd', 'e', 'lone_out']);
  // g1: hộp 2–6 → 2–4, mọi phần theo cùng ánh xạ của hộp
  assert.deepEqual([find(T, 'a').t0, find(T, 'a').t1], [2, 4]);
  assert.deepEqual([find(T, 'b').t0, find(T, 'b').t1], [2.5, 3]);
  assert.ok(T.scenes.filter(s => s.grp === 'g1').length === 2);
  // g2: dời -2 cùng lúc, hai phần vẫn bắt đầu cùng giờ
  assert.deepEqual([find(T, 'd').t0, find(T, 'd').t1, find(T, 'e').t0, find(T, 'e').t1], [5, 6, 5, 7]);
  assert.deepEqual([find(T, 'lone_out').t0, find(T, 'lone_out').t1], [3, 4]);
});

test('cắt ripple: hai đoạn cắt trong một nhóm không kẹp các phần về các điểm khác nhau', () => {
  const tl = { fps: 30, duration: 12, clips: [clip(0, 12)], scenes: [g('g1', 'title', 2, 10), g('g1', 'badge', 2, 10), g('g1', 'num', 3, 4)], audio: {} };
  const T = rippleCut(tl, [], [[1, 3], [8, 11]], 360).tl;
  const [a, b, c] = ['title', 'badge', 'num'].map(t => find(T, t));
  assert.ok(a && b && c, 'đủ ba phần');
  assert.deepEqual([a.t0, a.t1], [b.t0, b.t1], 'hai phần cùng giờ vẫn cùng giờ');
  assert.ok(c.t0 >= a.t0 && c.t1 <= a.t1 && c.t1 - c.t0 >= .05);
});

function ctx(tl) {
  const c = vm.createContext({ SpeedMap, FX, GroupCore, TL: structuredClone(tl), CAP: [], META: {}, console });
  vm.runInContext(readSrc(path.join(ROOT, 'studio/clips.js')), c, { filename: 'clips.js' });
  return c;
}

test('moveClip: nhóm vắt qua ranh giới hai clip đi theo clip chứa phần lớn thời lượng nhóm, không tách đôi', () => {
  const tl = { fps: 30, duration: 12, clips: [clip(0, 4), clip(1, 4), clip(2, 4)], scenes: [
    g('g1', 'a', 3, 5), g('g1', 'b', 4.5, 7.5), // 1 s ở clip 0, 4 s ở clip 1 → theo clip 1
    sc('lone_in', 5, 6), sc('lone_cross', 3, 5), // không nhóm: như cũ
  ] };
  const c = ctx(tl);
  vm.runInContext('moveClip(2, 0)', c); // [c2, c0, c1]: clip 0 dời +4, clip 1 dời +4
  const T = JSON.parse(JSON.stringify(c.TL));
  assert.deepEqual([find(T, 'a').t0, find(T, 'a').t1, find(T, 'b').t0, find(T, 'b').t1], [7, 9, 8.5, 11.5]);
  assert.deepEqual([find(T, 'lone_in').t0, find(T, 'lone_cross').t0], [9, 3]);
  // đổi lại: clip 1 lên đầu → nhóm (đa số ở clip 1) dời -4, phần sớm nhất không ra trước 0
  const c2 = ctx(tl);
  vm.runInContext('moveClip(1, 0)', c2); // [c1, c0, c2]: clip 1 dời -4
  const U = JSON.parse(JSON.stringify(c2.TL));
  assert.deepEqual([find(U, 'a').t0, find(U, 'a').t1, find(U, 'b').t0, find(U, 'b').t1], [0, 2, 1.5, 4.5]);
});

// bản client của applyPlan (studio/features/20_ai.js), như s31_sheet_grp.test.mjs
function client(tl, caps, pl) {
  const src = readSrc(path.join(ROOT, 'studio/features/20_ai.js'));
  const a = src.indexOf('  const userM = m =>'), b = src.indexOf('  // S13 · M104: what the placement step did');
  return new Function('S', 'TL', 'CAP', src.slice(a, b) + '\n;applyPlan(JSON.parse(JSON.stringify(arguments[3])), { noUndo: true }); return CAP;')({ pushUndo() {}, changed() {} }, tl, caps, pl);
}
const TL0 = () => ({ width: 1080, height: 1920, duration: 30, pack: 'slate', caption_style: 'slate', title: 'x',
  scenes: [{ type: 'frame_grid', t0: 0, t1: 30, _ai: true, _base: true }], audio: { music: [], sfx: [] } });
const ai = (gid, xpl, type, t0, t1, text) => ({ type, t0, t1, _ai: true, grp: gid, grp_name: 'CTA', xpl, ...(text ? { lines: [{ text }] } : {}) });
const planAi = (text, t0 = 26) => ({ pack: 'slate', caption_style: 'slate', captions: [], sfx: [], music: null, dropped: [], cuts: [], scenes: [
  { type: 'frame_grid', t0: 0, t1: 30, _ai: true, _base: true },
  ai('kinetic_cta_1', 'kinetic_cta', 'text', t0, t0 + 3, text), ai('kinetic_cta_1', 'kinetic_cta', 'shape', t0, t0 + 3),
  ai('stat_card_1', 'stat_card', 'text', 10, 12, '50%'), ai('stat_card_1', 'stat_card', 'shape', 10, 12)] });
const norm = tl => JSON.parse(JSON.stringify(tl.scenes));

test('AI dựng giúp dựng lại: nhóm _ai sửa tay một phần giữ cả nhóm, không thêm nhóm trùng đoạn trùng loại; chưa sửa tay thì thay cả nhóm', () => {
  globalThis.GroupCore = GroupCore;
  try {
    const s = TL0(), c = TL0();
    E.applyPlan(s, [], structuredClone(planAi('MỘT'))); client(c, [], planAi('MỘT'));
    assert.deepEqual(norm(c), norm(s));
    // chưa sửa tay: dựng lại thay cả nhóm (không nhân đôi)
    E.applyPlan(s, [], structuredClone(planAi('HAI'))); client(c, [], planAi('HAI'));
    assert.deepEqual(norm(c), norm(s));
    assert.equal(s.scenes.filter(x => x.xpl === 'kinetic_cta').length, 2);
    assert.ok(JSON.stringify(s.scenes).includes('HAI') && !JSON.stringify(s.scenes).includes('MỘT'));
    // sửa tay chữ của phần text (Studio ghi _orig lên dòng) → dựng lại giữ cả nhóm, phần shape không bị xoá thành nhóm mồ côi
    for (const tl of [s, c]) { const x = tl.scenes.find(y => y.xpl === 'kinetic_cta' && y.type === 'text'); x.lines[0].text = 'SỬA TAY'; x.lines[0]._orig = { text: 'HAI' }; }
    const keep = JSON.stringify(norm(s).filter(x => x.xpl === 'kinetic_cta'));
    E.applyPlan(s, [], structuredClone(planAi('BA', 25))); client(c, [], planAi('BA', 25));
    assert.deepEqual(norm(c), norm(s));
    assert.equal(JSON.stringify(norm(s).filter(x => x.xpl === 'kinetic_cta')), keep, 'giữ nguyên cả nhóm sửa tay, không thêm nhóm cùng đoạn cùng loại');
    // nhóm khác (chưa sửa tay) vẫn được thay
    assert.equal(s.scenes.filter(x => x.xpl === 'stat_card').length, 2);
    // cùng loại gốc nhưng khác đoạn → vẫn thêm
    E.applyPlan(s, [], structuredClone(planAi('BỐN', 5))); client(c, [], planAi('BỐN', 5));
    assert.deepEqual(norm(c), norm(s));
    assert.equal(s.scenes.filter(x => x.xpl === 'kinetic_cta').length, 4);
    const ids = new Set(s.scenes.filter(x => x.xpl === 'kinetic_cta').map(x => x.grp));
    assert.equal(ids.size, 2, 'nhóm mới không trùng id nhóm đã giữ');
  } finally { delete globalThis.GroupCore; }
});

test('C45: scene không grp cắt và đổi thứ tự clip như trước', () => {
  const tl = { fps: 30, duration: 10, clips: [clip(0, 5), clip(1, 5)], scenes: [sc('x', 1, 2), sc('y', 6, 7), sc('z', 4, 6)], audio: {} };
  const T = rippleCut(tl, [], [[0.5, 2.5]], 300).tl;
  assert.deepEqual(T.scenes.map(s => [s.type, s.t0, s.t1]), [['y', 4, 5], ['z', 2, 4]]);
  const c = ctx(tl); vm.runInContext('moveClip(1, 0)', c);
  assert.deepEqual(c.TL.scenes.map(s => [s.type, s.t0, s.t1]), [['x', 6, 7], ['y', 1, 2], ['z', 4, 6]]);
});
