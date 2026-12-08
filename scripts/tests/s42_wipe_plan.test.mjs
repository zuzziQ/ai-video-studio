// S42 M272: đọc / ghi lại wipe_plan.json của videowipe (scripts/wipe_plan.mjs) và phần `wipe.vw` của engine/bake.js.
// Plan mẫu tự viết theo hình dạng JSON đã ghi ở references/wipe.md (không lấy file mẫu của videowipe). Chạy: node --test scripts/tests/s42_wipe_plan.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { parsePlan, reviewPlan, normActions, mapActions, trackToBox, looseJson, UNSUPPORTED } from '../wipe_plan.mjs';

const B = createRequire(import.meta.url)('../../engine/bake.js');
const PLAN = {
  kind: 'wipe_plan', schema_version: 2,
  source: { basename: 'src.mp4', sha256: 'abc', width: 1080, height: 1920, fps: 30, frame_count: 90 },
  request: { targets: ['subtitle'] }, temporal_resolution: { sample_count: 9 }, mask_asset: { filename: 'wipe_plan_masks.npz', sha256: 'def' },
  tracks: [
    { id: 't1', type: 'subtitle', label: 'bottom', action: 'remove', bbox: [108, 1536, 971, 1727], confidence: 0.912, segments: [[0, 30], [45, 90]], mask_key: 'k1' },
    { id: 't2', type: 'watermark', label: 'corner', action: 'keep', bbox: [756, 96, 1025, 191], confidence: 0.7, segments: [[0, 90]], mask_key: 'k2' },
    { id: 't3', type: 'timestamp', label: '', action: 'protect', bbox: [10, 10, 209, 59], confidence: 0.5, segments: [[60, 90]], mask_key: 'k3' },
  ],
  warnings: [],
};

test('plan chuẩn → track chung: loại, vùng %, khoảng giây nguồn, protect = Giữ', () => {
  const r = parsePlan(JSON.stringify(PLAN), { fps: 30, t0: 2 });
  assert.equal(r.ok, true); assert.equal(r.schema, 2); assert.deepEqual(r.src, { w: 1080, h: 1920, fps: 30, frames: 90 });
  const [a, b, c] = r.tracks;
  assert.equal(a.kind, 'subtitle'); assert.equal(a.action, 'remove'); assert.equal(a.conf, 0.91);
  assert.deepEqual(a.box, { x: 10, y: 80, w: 80, h: 10 });
  assert.deepEqual(a.f, [[0, 30], [45, 90]]); assert.deepEqual(a.t, [[2, 3], [3.5, 5]]);
  assert.equal(b.kind, 'logo', 'watermark của videowipe hiện là Logo (giao diện không dùng chữ watermark)');
  assert.equal(c.kind, 'timestamp'); assert.equal(c.action, 'keep'); assert.equal(c.protect, true);
  assert.deepEqual(r.warnings, []);
});

test('plan hỏng / lạ → lỗi "chưa hỗ trợ", không đoán', () => {
  assert.equal(parsePlan('{oops').ok, false);
  assert.equal(parsePlan('').ok, false);
  assert.equal(parsePlan('[1,2]').ok, false);
  for (const bad of [{ ...PLAN, kind: 'other_plan' }, { ...PLAN, schema_version: 7 }, { ...PLAN, schema_version: '2' }, { ...PLAN, tracks: undefined },
    { ...PLAN, source: { fps: 30 } }]) {
    const r = parsePlan(bad); assert.equal(r.ok, false); assert.match(r.error, new RegExp(UNSUPPORTED));
  }
});

test('đọc lỏng: BOM, dấu phẩy thừa, tên trường khác, số dạng chuỗi, vùng tràn khung bị kẹp, track hỏng bị bỏ có cảnh báo', () => {
  const txt = '﻿' + JSON.stringify({ schemaVersion: 1, video: { w: '100', h: 100, frames: 10 }, tracks: [
    { id: 'a', kind: 'Subtitles', box: { x: 10, y: 80, w: 80, h: 10 }, ranges: [{ start: 2, end: 5 }, { start: 4, end: 8 }], action: 'REMOVE' },
    { id: 'b', type: 'logo', bbox: ['90', '-5', '150', '9'], segments: [[0, 99]], action: 'erase' },
    { id: 'b', type: 'logo', bbox: [0, 0, 1, 1] },
    { id: 'c', bbox: [50, 50, 10, 10] },
    { type: 'logo', bbox: [0, 0, 1, 1] },
    { id: 'd', bbox: [0, 0, 1, 1], segments: 'all' },
    'x',
  ] }).replace(/]}$/, ',]}');
  assert.ok(looseJson(txt));
  const r = parsePlan(txt, { fps: 10 });
  assert.equal(r.ok, true);
  assert.deepEqual(r.tracks.map(t => t.id), ['a', 'b']);
  const [a, b] = r.tracks;
  assert.equal(a.kind, 'subtitle'); assert.equal(a.action, 'remove'); assert.deepEqual(a.f, [[2, 8]], 'đoạn chồng nhau được gộp');
  assert.deepEqual(b.box, { x: 90, y: 0, w: 10, h: 10 }, 'vùng tràn khung bị kẹp');
  assert.deepEqual(b.f, [[0, 10]], 'khoảng tràn số khung bị kẹp');
  assert.equal(b.action, 'keep', 'hành động lạ → Giữ');
  assert.equal(r.warnings.length, 6);
});

test('ghi lại plan đã duyệt: chỉ đổi action, mọi trường khác giữ nguyên; protect chọn Giữ vẫn là protect', () => {
  const { plan, removed } = reviewPlan(JSON.stringify(PLAN), { t1: 'keep', t2: 'remove', t3: 'keep', zz: 'remove' });
  assert.equal(removed, 1);
  assert.deepEqual(plan.tracks.map(t => t.action), ['keep', 'remove', 'protect']);
  const strip = p => ({ ...p, tracks: p.tracks.map(({ action, ...t }) => t) });
  assert.deepEqual(strip(plan), strip(PLAN));
  assert.equal(PLAN.tracks[0].action, 'remove', 'không sửa plan gốc');
  // track không có trong lựa chọn là Giữ (chỉ xoá cái đã duyệt)
  assert.deepEqual(reviewPlan(PLAN, {}).plan.tracks.map(t => t.action), ['keep', 'keep', 'protect']);
  assert.throws(() => reviewPlan({ ...PLAN, schema_version: 9 }, {}), new RegExp(UNSUPPORTED));
});

test('lựa chọn từ Studio chỉ giữ id có thật; thử 3 giây ghép track theo vùng', () => {
  assert.deepEqual(normActions({ t1: 'remove', t2: 'x', nope: 'remove', __proto__: { t3: 'remove' } }, ['t1', 't2', 't3']), { t1: 'remove', t2: 'keep' });
  assert.deepEqual(normActions(null, ['t1']), {});
  const main = parsePlan(PLAN).tracks;
  const trial = [{ id: 'n1', box: { x: 11, y: 80.5, w: 78, h: 9 } }, { id: 'n2', box: { x: 70, y: 5, w: 25, h: 5 } }, { id: 'n3', box: { x: 40, y: 40, w: 5, h: 5 } }];
  assert.deepEqual(mapActions(main, { t1: 'remove', t2: 'keep' }, trial), { n1: 'remove', n2: 'keep', n3: 'keep' });
});

test('chuyển track sang vùng ffmpeg (M271): nới 0,5%, khoảng thời gian từ đoạn đầu tới đoạn cuối', () => {
  const [a, b] = parsePlan(PLAN, { fps: 30, t0: 2 }).tracks;
  assert.deepEqual(trackToBox(a, 90), { x: 9.5, y: 79.5, w: 81, h: 11, t0: 2, t1: 5 });
  const bx = trackToBox(b, 90); assert.equal(bx.t0, undefined, 'suốt đoạn clip: không ghi t0 / t1');
  assert.ok(B.wipeBox(bx));
});

test('engine: wipe.vw vào hash nướng; clip chỉ có vùng vẽ tay giữ hash cũ; ffmpeg đọc MP4 sạch, giữ số khung gốc', () => {
  const src = { seq: 'work/frames/%05d.jpg', fps: 30, count: 300 }, a = B.vwKey({ t1: 'remove', t2: 'keep' });
  const hand = { src, in: 1, out: 4, bake: { wipe: { mode: 'delogo', boxes: [{ x: 1, y: 1, w: 10, h: 5 }] } } };
  const d = B.vwRange(B.range(hand, 30)); // vw chỉ có tác dụng khi d trùng đoạn in–out hiện tại
  assert.equal(JSON.stringify(B.ops(hand.bake)), '{"wipe":{"mode":"delogo","boxes":[{"x":1,"y":1,"w":10,"h":5}]}}', 'không có khoá vw: JSON (hash) như M271');
  const vw = { ...hand, bake: { wipe: { mode: 'delogo', boxes: [], vw: { d, a }, auto: { d, act: {} } } } };
  const sp = B.spec(vw, 30); assert.ok(sp); assert.notEqual(sp.hash, B.spec(hand, 30).hash);
  assert.deepEqual(sp.ops.wipe, { mode: 'delogo', boxes: [], vw: { d, a } }, 'auto (lựa chọn chưa áp) không vào hash');
  assert.equal(B.ops({ wipe: { boxes: [], vw: { d: 'xyz', a } } }), null, 'vw sai dạng bị bỏ');
  const args = B.ffArgs(sp, 'out/%05d.jpg', { w: 1081, h: 1919 });
  assert.equal(args[args.indexOf('-i') + 1], B.vwClean({ d, a }));
  assert.ok(!args.includes('-start_number') || args.indexOf('-start_number') > args.indexOf('-i'), 'MP4 không cần -start_number đầu vào');
  assert.equal(args[args.indexOf('-frames:v') + 1], String(sp.n1 - sp.n0 + 1));
  assert.match(args[args.indexOf('-vf') + 1], /^tpad=stop=-1:stop_mode=clone,crop=1081:1919:0:0:exact=1,format=yuvj420p$/);
  assert.equal(B.vwKey({ x: 'remove', y: 'keep' }), B.vwKey({ x: 'remove' }), 'Giữ là mặc định');
  assert.equal(B.vwKey({ x: 'remove', z: 'remove' }), B.vwKey({ z: 'remove', x: 'remove' }));
  assert.match(B.label(sp.ops), /videowipe/);
  assert.equal(B.vwRange({ seq: src.seq, fps: 30, n0: 31, n1: 121 }), B.vwRange({ n1: 121, n0: 31, fps: 30, seq: src.seq }));
});

test('engine: cắt lại in/out sau khi Áp thì bỏ vw (vwStale), giữ vùng vẽ tay và LUT; spec không vw thì như M271', () => {
  const src = { seq: 'work/frames/%05d.jpg', fps: 30, count: 300 }, a = B.vwKey({ t1: 'remove' });
  const base = { src, in: 1, out: 4 }, d = B.vwRange(B.range(base, 30));
  const hand = { mode: 'delogo', boxes: [{ x: 1, y: 1, w: 10, h: 5 }] };
  const ok = B.spec({ ...base, bake: { wipe: { ...hand, vw: { d, a } } } }, 30);
  assert.deepEqual(ok.ops.wipe.vw, { d, a }); assert.equal(ok.vwStale, undefined);
  const cut = { ...base, in: 2, bake: { wipe: { ...hand, vw: { d, a } }, lut: { file: '.studio/bake/luts/abcdef012345.cube', mix: 80 } } };
  const sp = B.spec(cut, 30);
  assert.equal(sp.vwStale, true); assert.equal(sp.ops.wipe.vw, undefined);
  assert.deepEqual(sp.ops.wipe, hand); assert.deepEqual(sp.ops.lut, { file: '.studio/bake/luts/abcdef012345.cube', mix: 80 });
  assert.equal(sp.hash, B.spec({ ...cut, bake: { wipe: hand, lut: cut.bake.lut } }, 30).hash, 'hash như clip chưa từng Áp');
  assert.equal(B.spec({ ...base, in: 2, bake: { wipe: { mode: 'delogo', boxes: [], vw: { d, a } } } }, 30), null, 'chỉ có vw lệch: không còn gì để nướng');
});
