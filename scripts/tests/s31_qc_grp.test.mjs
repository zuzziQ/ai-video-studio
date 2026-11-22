// S31 M223: các bước tự dời / cắt scene coi nhóm element (grp, ≥ 2 phần) là một đơn vị. QC né mặt (ai_qc.mjs applyDeterministic,
// cũng là bước đặt chỗ của placePlan / Tự động / qc_quick), cắt chồng lớp, lệnh dời của Claude (applyClaude), báo chồng / dày
// (staticIssues), và GroupCore.explodeAll (recipe, AI dựng giúp rã module thành nhóm element).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { applyDeterministic, applyClaude, staticIssues } from '../ai_qc.mjs';

const req = createRequire(import.meta.url);
const GC = req('../../studio/features/88_group.core.js');
const X = req('../../engine/explode.js');

// thẻ 3 phần (nền, chữ, icon) nằm đè lên mặt người đang nói; phụ đề ở dưới
const FACE = { x: 200, y: 300, w: 320, h: 400 };
const RECTS = [
  { els: [{ x: 100, y: 350, w: 520, h: 200 }], texts: [] },
  { els: [], texts: [{ x: 150, y: 380, w: 400, h: 60, s: 'Thông tin' }] },
  { els: [{ x: 150, y: 480, w: 60, h: 60 }], texts: [] },
];
const card = () => [
  { type: 'shape', grp: 'g1', grp_name: 'Thẻ', t0: 1, t1: 3.5, x: 360, y: 450 },
  { type: 'text', grp: 'g1', t0: 1.2, t1: 3.5, lines: [{ text: 'Thông tin', t: 1.2, x: 350, y: 410, size: 40 }] },
  { type: 'icon', grp: 'g1', t0: 1.3, t1: 3.3, icon: 're:area', x: 180, y: 510, size: 60 },
];
const caps = [{ t0: 0, t1: 5, words: [{ w: 'xin', s: 0.5, e: 4.5 }] }];
const P = idx => ({ samples: [1.5, 2.5].map(t => ({ t, face: FACE, m: { cap: { texts: [{ x: 160, y: 1000, w: 400, h: 60 }] }, scenes: Object.fromEntries(idx.map(i => [i, RECTS[i]])) } })) });
const tlOf = scenes => ({ design: [720, 1280], width: 1080, height: 1920, duration: 30, scenes });
const kf0 = s => s.kf && s.kf[0];

test('QC né mặt: issue một phần dời cả nhóm cùng dx / dy / k quanh tâm hộp bao nhóm', () => {
  const tl = tlOf(card());
  const issues = [{ kind: 'face_cover', target: 's1', t: 1.5 }];
  const fixed = applyDeterministic(tl, caps, issues, P([0, 1, 2]), new Set());
  assert.equal(fixed.size, 1);
  const ks = tl.scenes.map(kf0);
  assert.ok(ks.every(Boolean), 'mọi phần có keyframe dời');
  const [a, b, c] = ks;
  assert.ok(a.x || a.y, 'có dời');
  for (const k of [b, c]) { assert.equal(k.x, a.x); assert.equal(k.y, a.y); assert.equal(k.scale, a.scale); }
  // hộp bao nhóm là của cả thẻ (nền rộng 520), không phải của dòng chữ
  assert.deepEqual(tl.scenes[1].anchor, tl.scenes[0].anchor);
  assert.equal(tl.scenes[0].anchor[0], 360);
  assert.equal(issues[0].fix.grp, 'g1');
});

test('QC né mặt: một phần người dùng đã chỉnh (_orig) giữ cả nhóm đứng yên', () => {
  const sc = card(); sc[2]._orig = { x: 180 };
  const tl = tlOf(sc);
  applyDeterministic(tl, caps, [{ kind: 'face_cover', target: 's1', t: 1.5 }], P([0, 1, 2]), new Set());
  assert.ok(tl.scenes.every(s => !s.kf), 'không phần nào bị dời riêng');
});

test('QC né mặt: scene không nhóm vẫn dời như cũ', () => {
  const sc = card().map(s => { const o = { ...s }; delete o.grp; delete o.grp_name; return o; });
  const tl = tlOf(sc);
  applyDeterministic(tl, caps, [{ kind: 'face_cover', target: 's0', t: 1.5 }], P([0, 1, 2]), new Set());
  assert.ok(kf0(tl.scenes[0]));
  assert.ok(!tl.scenes[1].kf && !tl.scenes[2].kf);
});

test('QC phóng nhóm: phần có anchor riêng được bù để cả nhóm phóng quanh cùng một tâm', () => {
  // khung nhỏ: thẻ 520 rộng không vừa → phải thu nhỏ
  const sc = card(); sc[2].kf = [{ t: 1.3, x: 0, y: 0, scale: 1, ease: 'hold' }]; sc[2]._qc = true; sc[2].anchor = [180, 510];
  const tl = { ...tlOf(sc), design: [440, 1280] };
  const RW = [{ els: [{ x: 0, y: 350, w: 520, h: 200 }], texts: [] }, RECTS[1], RECTS[2]];
  const PP = { samples: [{ t: 1.5, face: null, m: { cap: null, scenes: { 0: RW[0], 1: RW[1], 2: RW[2] } } }] };
  applyDeterministic(tl, caps, [{ kind: 'text_offcanvas', target: 's0', t: 1.5 }], PP, new Set());
  const k0 = kf0(tl.scenes[0]), k2 = kf0(tl.scenes[2]);
  assert.ok(k0.scale < 1, 'thu nhỏ');
  assert.equal(k2.scale, k0.scale);
  // điểm (180, 510) của icon: phóng quanh tâm nhóm C rồi dời = phóng quanh anchor riêng rồi dời có bù
  const C = tl.scenes[0].anchor, A = tl.scenes[2].anchor, p = [180, 510];
  const viaC = [C[0] + k0.scale * (p[0] - C[0]) + k0.x, C[1] + k0.scale * (p[1] - C[1]) + k0.y];
  const viaA = [A[0] + k2.scale * (p[0] - A[0]) + k2.x, A[1] + k2.scale * (p[1] - A[1]) + k2.y];
  assert.ok(Math.abs(viaC[0] - viaA[0]) < 1.5 && Math.abs(viaC[1] - viaA[1]) < 1.5, `${viaC} ≉ ${viaA}`);
});

test('chồng lớp: phần của cùng nhóm không báo chồng; nhóm bật lên tính một lần', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm223-'));
  try {
    const sc = [...card(), { type: 'icon', grp: 'g1', t0: 1.1, t1: 3.4, icon: 're:bed', x: 300, y: 510 }];
    const out = staticIssues(tlOf(sc), caps, dir);
    assert.ok(!out.some(i => i.kind === 'overlap'), 'không báo chồng giữa các phần của nhóm');
    assert.ok(!out.some(i => i.kind === 'dense'), 'nhóm 4 phần không tính là 4 graphic bật lên');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('chồng lớp: cắt cả nhóm ở cùng một mốc, không cắt riêng một phần', () => {
  const sc = [...card(), { type: 'top_item', t0: 2.5, t1: 5, text: 'Khác' }];
  const tl = tlOf(sc);
  const is = { kind: 'overlap', target: 's2', other: 's3', t: 2.5 };
  applyDeterministic(tl, caps, [is], { samples: [] }, new Set());
  assert.equal(is.fix.op, 'shorten');
  for (const s of tl.scenes.slice(0, 3)) assert.ok(s.t1 <= 2.45 + 1e-9, `phần nhóm kết thúc ${s.t1}`);
  assert.equal(tl.scenes[3].t1, 5);
});

test('Claude: dời / đổi giờ / xoá một phần áp cho cả nhóm', () => {
  const tl = tlOf(card());
  applyClaude(tl, caps, [{ op: 'move', target: 's1', dx: 0, dy: 120 }], P([0, 1, 2]));
  assert.ok(tl.scenes.every(s => kf0(s) && kf0(s).y === 120));
  const t2 = tlOf(card());
  applyClaude(t2, caps, [{ op: 'retime', target: 's0', t0: 6, t1: 8.5 }], P([0, 1, 2]));
  assert.deepEqual(t2.scenes.map(s => [s.t0, s.t1]), [[6, 8.5], [6.2, 8.5], [6.3, 8.3]]);
  assert.equal(t2.scenes[1].lines[0].t, 6.2);
  const t3 = tlOf(card());
  applyClaude(t3, caps, [{ op: 'delete', target: 's2' }], P([0, 1, 2]));
  assert.ok(t3.scenes.every(s => s.hidden));
});

test('GroupCore.unitOf: nhóm ≥ 2 phần đang hiện, không thì chính nó', () => {
  const sc = card();
  assert.deepEqual(GC.unitOf(sc, 1), [0, 1, 2]);
  sc[0].hidden = true; sc[2].hidden = true;
  assert.deepEqual(GC.unitOf(sc, 1), [1]);
  assert.deepEqual(GC.unitOf([{ type: 'text' }], 0), [0]);
});

test('GroupCore.explodeAll: rã module có bộ chuyển thành nhóm, giữ cờ máy, id không trùng; loại khác giữ nguyên', () => {
  const scenes = [
    { type: 'kinetic_hook', grp: 'kinetic_hook_1', t0: 0, t1: 1, text: 'CŨ' }, // đã là nhóm: bỏ qua
    { type: 'kinetic_hook', t0: 0.2, t1: 2.4, text: 'XIN CHÀO', _recipe: true },
    { type: 'top_number', t0: 3, t1: 6, n: 3, label: 'Mẹo', _ai: true, _sheet: 2 },
    { type: 'frame_grid', t0: 0, t1: 30, _recipe: true, _base: true },
    { type: 'progress_bar', t0: 0, t1: 30, _recipe: true },
  ];
  const r = GC.explodeAll(scenes, X, { W: 720, H: 1280 }, s => s._recipe || s._ai);
  assert.equal(r.n, 2);
  const hook = r.scenes.filter(s => s.xpl === 'kinetic_hook');
  assert.ok(hook.length >= 1 && hook.every(s => s.grp === 'kinetic_hook_2' && s._recipe && s.grp_name));
  const top = r.scenes.filter(s => s.xpl === 'top_number');
  assert.ok(top.length >= 2 && top.every(s => s.grp === 'top_number_1' && s._ai && s._sheet === 2));
  assert.ok(r.scenes.includes(scenes[0]) && r.scenes.includes(scenes[3]) && r.scenes.includes(scenes[4]));
  // bộ chuyển ném lỗi → giữ module
  const bad = GC.explodeAll([scenes[1]], { has: () => true, explode: () => { throw new Error('x'); } }, {}, null);
  assert.equal(bad.n, 0); assert.equal(bad.scenes[0], scenes[1]);
  // phần ra số hỏng (NaN, thời gian ngược) → giữ module; id đã có ngoài danh sách (timeline giữ lại) không bị dùng lại
  const nan = GC.explodeAll([scenes[1]], { has: () => true, explode: () => ({ ok: true, elements: [{ type: 'text', t0: 0, t1: 1, x: NaN }] }) }, {}, null);
  assert.equal(nan.n, 0);
  const back = GC.explodeAll([scenes[1]], { has: () => true, explode: () => ({ ok: true, elements: [{ type: 'text', t0: 2, t1: 1 }] }) }, {}, null);
  assert.equal(back.n, 0);
  const u = GC.explodeAll([scenes[1]], X, { W: 720, H: 1280, used: ['kinetic_hook_1', 'kinetic_hook_2'] }, null);
  assert.ok(u.scenes.every(s => s.grp === 'kinetic_hook_3'));
});

test('LLM: tham số lạ của AI dựng giúp không làm vỡ bước rã (giữ module hoặc ra nhóm hợp lệ)', () => {
  const odd = [
    { type: 'kinetic_hook', t0: 1, t1: 3, text: 12345, _ai: true },
    { type: 'top_number', t0: 3, t1: 6, n: 'ba', label: null, _ai: true },
    { type: 'kinetic_words', t0: 6, t1: 9, words: 'không phải mảng', _ai: true },
    { type: 're_price', t0: 9, t1: 12, _ai: true },
    { type: 'rv_rating_bar', t0: 12, t1: 14, items: [{}, null], _ai: true },
  ];
  const r = GC.explodeAll(JSON.parse(JSON.stringify(odd)), X, { W: 720, H: 1280 }, s => s._ai);
  for (const s of r.scenes) {
    assert.ok(s.xpl ? s.grp && s.grp_name && s.t1 > s.t0 : odd.some(o => o.type === s.type), JSON.stringify(s).slice(0, 120));
    assert.ok(!JSON.stringify(s).includes('NaN'));
  }
});

test('AI dựng giúp: explodePlan rã graphic _ai có bộ chuyển (cả cảnh kịch bản, M224), giữ nền / loại chưa có, id không trùng timeline', async () => {
  const { explodePlan } = await import('../ai_edit.mjs');
  const tl = { width: 1080, height: 1920, duration: 30, scenes: [{ type: 'text', grp: 'kinetic_hook_1', t0: 0, t1: 1 }, { type: 'text', grp: 'kinetic_hook_1', t0: 0, t1: 1 }] };
  const plan = { scenes: [
    { type: 'frame_grid', t0: 0, t1: 30, _ai: true, _base: true },
    { type: 'kinetic_hook', t0: 0.2, t1: 2.4, text: 'MẸO HAY', _ai: true },
    { type: 'kinetic_cta', t0: 26, t1: 30, text: 'THEO DÕI', _ai: true, _sheet: 3 },
    { type: 'stat_card', t0: 5, t1: 8, value: '50%', _ai: true },
  ] };
  assert.equal(explodePlan(plan, tl), 2);
  const hook = plan.scenes.filter(s => s.xpl === 'kinetic_hook');
  assert.ok(hook.length && hook.every(s => s.grp === 'kinetic_hook_2' && s._ai && s.grp_name));
  assert.ok(plan.scenes.filter(s => s.xpl === 'kinetic_cta').every(s => s._sheet === 3));
  assert.deepEqual(plan.scenes.filter(s => !s.xpl).map(s => s.type), ['frame_grid', 'stat_card']);
  assert.equal(explodePlan({ scenes: null }, tl), 0);
});

test('loadExplode: nạp engine/explode/*.js nếu có, file lỗi bị bỏ qua, thư mục thiếu không sao', async () => {
  const { loadExplode } = await import('../explode_load.mjs');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'm223x-'));
  try {
    fs.writeFileSync(path.join(d, 'a_bad.js'), 'throw new Error("hỏng")');
    fs.writeFileSync(path.join(d, 'b_ok.js'), 'globalThis.__m223_loaded = (globalThis.__m223_loaded || 0) + 1;');
    const warn = console.warn; console.warn = () => {};
    try { const XX = loadExplode(d); assert.equal(typeof XX.has, 'function'); } finally { console.warn = warn; }
    assert.equal(globalThis.__m223_loaded, 1);
    assert.equal(typeof loadExplode(path.join(d, 'không-có')).explode, 'function');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('Bám lời thoại: id nhóm, tên nhóm, loại gốc (grp, grp_name, xpl) không phải chữ để Claude viết lại', async () => {
  const { textSlots } = await import('../tpl_fit.mjs');
  const slots = textSlots({ type: 'text', grp: 're_title_1', grp_name: 'Tên dự án', xpl: 're_title', lines: [{ text: 'Xin chào', t: 1 }] });
  assert.deepEqual(slots.map(s => s.path.join('.')), ['lines.0.text']);
});

test('QC phóng nhóm vòng 2: phần đã có keyframe dời ≠ 0 vẫn phóng đúng quanh tâm nhóm', () => {
  const sc = card();
  for (const s of sc) { s.kf = [{ t: s.t0, x: 30, y: -50, scale: 1, ease: 'hold' }]; s._qc = true; s.anchor = [360, 450]; }
  sc[2].anchor = [180, 510];
  const tl = { ...tlOf(sc), design: [440, 1280] };
  const RW = [{ els: [{ x: 0, y: 300, w: 520, h: 200 }], texts: [] }, RECTS[1], RECTS[2]];
  applyDeterministic(tl, caps, [{ kind: 'text_offcanvas', target: 's0', t: 1.5 }], { samples: [{ t: 1.5, face: null, m: { cap: null, scenes: { 0: RW[0], 1: RW[1], 2: RW[2] } } }] }, new Set());
  // điểm p của mỗi phần: trước = A + (p − A) + t0; sau phải = C + k·(trước − C) + d, giống nhau cho mọi phần (cùng C, k, d)
  const draw = (s, p) => [s.anchor[0] + s.kf[0].scale * (p[0] - s.anchor[0]) + s.kf[0].x, s.anchor[1] + s.kf[0].scale * (p[1] - s.anchor[1]) + s.kf[0].y];
  const p = [200, 520], q0 = draw(tl.scenes[0], p), q2 = draw(tl.scenes[2], p);
  assert.ok(tl.scenes[0].kf[0].scale < 1);
  assert.ok(Math.abs(q0[0] - q2[0]) < 1.5 && Math.abs(q0[1] - q2[1]) < 1.5, `${q0} ≉ ${q2}`);
});

test('chồng lớp: phần bắt đầu sau mốc cắt chỉ bị ẩn, không có thời gian ngược; chồng qua phần không kề vẫn báo', () => {
  const sc = [...card(), { type: 'icon', grp: 'g1', t0: 4, t1: 5, icon: 're:bed', x: 300, y: 510 }, { type: 'top_item', t0: 3.2, t1: 6, text: 'Khác' }];
  const tl = tlOf(sc);
  const is = { kind: 'overlap', target: 's3', other: 's4', t: 3.2 };
  applyDeterministic(tl, caps, [is], { samples: [] }, new Set());
  assert.ok(tl.scenes.every(s => s.t1 > s.t0), 'không có t1 < t0');
  assert.ok(tl.scenes[3].hidden && tl.scenes[3].t1 === 5);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm223o-'));
  try {
    // g1a dài 1–10 s, g1b ngắn, c 3–5 s chồng g1a dù không kề g1b
    const s2 = [{ type: 'shape', grp: 'g1', t0: 1, t1: 10 }, { type: 'icon', grp: 'g1', t0: 1.2, t1: 2, icon: 're:bed' }, { type: 'icon', t0: 3, t1: 5, icon: 're:area' }];
    assert.ok(staticIssues(tlOf(s2), caps, dir).some(i => i.kind === 'overlap'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
