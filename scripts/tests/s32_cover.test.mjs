// S32 M231: graphic che mặt / đè phụ đề sau S31. (1) QC xét loại module gốc (xpl) của phần nhóm rã: bố cục toàn khung (slam_bg,
// title_card…) không bị báo che mặt; (2) nhóm có một phần toàn khung / cover là thiết kế toàn khung, cả nhóm không bị báo;
// (3) place_auto --tpl chỉ dời graphic của mẫu chưa bị người dùng sửa; (4) cover_audit đo nhóm như một đơn vị.
import test from 'node:test';
import assert from 'node:assert/strict';
import { domIssues } from '../ai_qc.mjs';
import { placeable } from '../place_auto.mjs';
import { unitCover } from '../cover_audit.mjs';

const FACE = { x: 260, y: 400, w: 200, h: 240 }, CAP = { texts: [{ x: 160, y: 1000, w: 400, h: 60 }] };
const OVER_FACE = { texts: [{ x: 250, y: 420, w: 220, h: 80, s: 'SALE' }], els: [{ x: 240, y: 390, w: 240, h: 260 }], cover: false, words: 'SALE' };
const caps = [{ t0: 0, t1: 6, words: [{ w: 'xin', s: 0, e: 5.8 }] }];
const tlOf = scenes => ({ width: 1080, height: 1920, duration: 30, scenes });
const P = (scenes, extra = {}) => ({ DW: 720, DH: 1280, samples: [1.5, 3].map(t => ({ t, face: FACE, m: { cap: CAP, scenes: { ...scenes } } })), ...extra });
const kinds = (tl, p) => domIssues(tl, caps, p).filter(i => i.kind === 'face_cover' || i.kind === 'caption_overlap').map(i => `${i.kind}:${i.target}`).sort();

test('phần rã của bố cục toàn khung (xpl) không bị báo che mặt; text thường thì có', () => {
  const slam = tlOf([{ type: 'text', t0: 1, t1: 4, grp: 'g1', xpl: 'slam_bg', lines: [{ text: 'SALE' }] }, { type: 'shape', t0: 1, t1: 4, grp: 'g1', xpl: 'slam_bg' }]);
  assert.deepEqual(kinds(slam, P({ 0: OVER_FACE, 1: OVER_FACE })), []);
  const plain = tlOf([{ type: 'text', t0: 1, t1: 4, grp: 'g1', xpl: 'price_tag', lines: [{ text: 'SALE' }] }, { type: 'shape', t0: 1, t1: 4, grp: 'g1', xpl: 'price_tag' }]);
  assert.deepEqual(kinds(plain, P({ 0: OVER_FACE, 1: OVER_FACE })), ['face_cover:s0', 'face_cover:s1']);
});

test('nhóm có một phần toàn khung (full) là thiết kế toàn khung: không báo che mặt / đè phụ đề cho cả nhóm', () => {
  const OVER_CAP = { texts: [{ x: 150, y: 990, w: 420, h: 80, s: 'Phòng khách' }], els: [], cover: false, words: '' };
  const tl = tlOf([{ type: 'photo', t0: 1, t1: 4, grp: 'g2', xpl: 're_slideshow' }, { type: 'text', t0: 1, t1: 4, grp: 'g2', xpl: 're_slideshow' },
    { type: 'text', t0: 1, t1: 4 }]);
  const full = { texts: [], els: [], cover: false, full: true, words: '' };
  assert.deepEqual(kinds(tl, P({ 0: full, 1: { ...OVER_FACE, texts: [...OVER_FACE.texts, ...OVER_CAP.texts] }, 2: OVER_CAP })), ['caption_overlap:s2']);
  // không có phần toàn khung: phần chữ của nhóm bị báo như trước
  assert.deepEqual(kinds(tl, P({ 1: OVER_FACE })), ['face_cover:s1']);
});

test('place_auto --tpl: chỉ graphic của mẫu chưa sửa, không lớp nền; chế độ thường chỉ _auto', () => {
  const t = placeable(true), a = placeable(false);
  assert.equal(t({ _tpl: true }), true);
  assert.equal(t({ _recipe: true, grp: 'g1' }), true);
  assert.equal(t({ _tpl: true, _orig: {} }), false);
  assert.equal(t({ _recipe: true, _base: true }), false);
  assert.equal(t({ _auto: true }), false);
  assert.equal(t({ type: 'text' }), false);
  assert.equal(a({ _auto: true }), true);
  assert.equal(a({ _tpl: true }), false);
});

test('cover_audit: nhóm đo bằng hợp các phần; nhóm có phần toàn khung bỏ qua', () => {
  const half = (x, y) => ({ texts: [], els: [{ x, y, w: 100, h: 240 }], cover: false });
  const tl = tlOf([{ type: 'shape', t0: 1, t1: 4, grp: 'g1' }, { type: 'shape', t0: 1, t1: 4, grp: 'g1' }, { type: 'photo', t0: 1, t1: 4, grp: 'g3' }, { type: 'text', t0: 1, t1: 4, grp: 'g3' }]);
  const samples = [{ t: 2, face: FACE, m: { cap: null, scenes: { 0: half(260, 400), 1: half(360, 400), 2: { texts: [], els: [], full: true }, 3: OVER_FACE } } }];
  const u = unitCover(tl, samples);
  assert.equal(u.length, 1);
  assert.equal(u[0].key, 'g:g1');
  assert.equal(u[0].parts, 2);
  assert.equal(u[0].face, 1); // mỗi phần che một nửa, hợp lại che cả mặt
});
