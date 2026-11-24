// S41 M280: video trùng cảnh trong "Dựng theo kịch bản" (studio/features/93_scriptcut.core.js sigSim / dupGroups / spread / assemble)
// và chữ ký ảnh (scripts/merge_takes.mjs sigOf). Lỗi gốc đo trên ORDER 3056 frame 8 (SOURCE "C0001 - C0003"): ba khúc 0,5–2,94 s
// của C0001, C0002, C0003 xếp liền nhau, C0002 và C0003 gần như cùng một cảnh. Dữ liệu giả, không Claude.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const C = createRequire(import.meta.url)('../../studio/features/93_scriptcut.core.js');
const mk = rows => rows.map(([w, s, e]) => ({ w, s, e }));
const talkWords = (t0, n, step = 0.4) => mk(Array.from({ length: n }, (_, i) => ['x' + i, t0 + i * step, t0 + i * step + 0.3]));
// khung 8×8 xám giả (hex 128 ký tự) theo hạt giống; noise = lệch nhỏ từng điểm ảnh (cùng cảnh, khác chút)
const frame = (seed, noise = 0) => { let x = seed * 9301 + 49297, h = ''; for (let i = 0; i < 64; i++) { x = (x * 9301 + 49297) % 233280; const n = noise ? ((i * 7 + seed) % 5 - 2) * noise : 0; h += Math.max(0, Math.min(255, Math.floor(x / 233280 * 255) + n)).toString(16).padStart(2, '0'); } return h; };
const sig = (seed, noise = 0) => [frame(seed, noise), frame(seed + 1, noise), frame(seed + 2, noise)];
const V = (id, s, words = [], dur = 12) => ({ id, name: id + '.mp4', dur, words, ...(s ? { sig: s } : {}) });
const voiceTake = (a, b) => ({ vid: 'vo', kind: 'voice', s: a, e: b, pieces: [{ in: a, out: b }] });
const sent = t => ({ text: '', takes: [t], take: 0, on: true, kind: t.kind });
const overlap = (x, y) => Math.min(x.out, y.out) - Math.max(x.in, y.in) > 0.01;

test('sigSim: cùng cảnh lệch nhẹ ≥ DUP, cảnh khác thấp; thiếu chữ ký → 0', () => {
  assert.ok(C.sigSim(sig(10), sig(10, 6)) >= C.K.DUP);
  assert.ok(C.sigSim(sig(10), sig(40)) < C.K.DUP);
  assert.equal(C.sigSim(null, sig(1)), 0);
  assert.equal(C.sigSim(sig(1), []), 0);
});

test('dupGroups: bắc cầu, video không có chữ ký là nhóm riêng', () => {
  const G = C.dupGroups([V('a', sig(10)), V('b', sig(10, 5)), V('c', sig(10, 9)), V('d', sig(40)), V('e', null)]);
  assert.equal(G.get('a'), G.get('b')); assert.equal(G.get('b'), G.get('c'));
  assert.notEqual(G.get('d'), G.get('a')); assert.equal(G.get('e'), 'e');
});

test('spread: không để hai khúc cùng nhóm liền nhau, kể cả khúc trước / sau', () => {
  const g = id => ({ b: 'B', c: 'B' }[id] || id);
  const vis = [{ vid: 'b', in: 0, out: 1 }, { vid: 'c', in: 1, out: 2 }, { vid: 'a', in: 0, out: 1 }];
  assert.deepEqual(C.spread(vis, g, null, null).map(x => x.vid), ['b', 'a', 'c']);
  assert.deepEqual(C.spread([{ vid: 'a' }, { vid: 'b' }], g, 'a', null).map(x => x.vid), ['b', 'a']);
  assert.deepEqual(C.spread([{ vid: 'b' }, { vid: 'a' }], g, null, 'a').map(x => x.vid), ['a', 'b']);
  assert.deepEqual(C.spread([{ vid: 'b' }, { vid: 'c' }], g, null, null).map(x => x.vid), ['b', 'c']); // không tránh được: giữ thứ tự
});

test('assemble ORDER 3056 frame 8: SOURCE C0001 + hai bản trùng cảnh C0002 / C0003 → hai khúc khác cảnh, không lấy lại cùng đoạn', () => {
  const videos = [V('vo', null, talkWords(1, 40), 30), V('c1', sig(70)), V('c2', sig(10)), V('c3', sig(10, 6))];
  const plan = { voice: 'vo', frames: [{ n: 8, refs: ['c1', 'c2', 'c3'], sents: [sent(voiceTake(1, 8.3))] }] };
  const a = C.assemble(plan, videos), G = C.dupGroups(videos), vis = a.clips.filter(c => c.mute);
  assert.ok(Math.abs(vis.reduce((n, c) => n + c.out - c.in, 0) - 7.3) < 0.05, 'đủ hình cho voice off');
  for (let i = 1; i < vis.length; i++) assert.notEqual(G.get(vis[i].vid), G.get(vis[i - 1].vid), `khúc ${i}: cùng nhóm cảnh với khúc trước`);
  const dup = vis.filter(c => c.vid !== 'c1');
  for (let i = 0; i < dup.length; i++) for (let j = i + 1; j < dup.length; j++) assert.ok(!overlap(dup[i], dup[j]), 'hai bản trùng cảnh lấy cùng đoạn giờ');
  assert.ok(vis.some(c => c.vid === 'c1'));
});

test('assemble: frame chỉ có hai bản trùng cảnh → một khúc liền, không cắt nhảy sang bản kia', () => {
  const videos = [V('vo', null, talkWords(1, 40), 30), V('a', sig(10), [], 14), V('b', sig(10, 6), [], 14)];
  const plan = { voice: 'vo', frames: [{ n: 6, refs: ['a', 'b'], sents: [sent(voiceTake(1, 9))] }] };
  const vis = C.assemble(plan, videos).clips.filter(c => c.mute);
  assert.equal(vis.length, 1); assert.equal(vis[0].vid, 'a'); assert.ok(Math.abs(vis[0].out - vis[0].in - 8) < 0.05);
});

test('assemble: không chữ ký → hành vi cũ (chia đều SOURCE)', () => {
  const videos = [V('vo', null, talkWords(1, 40), 30), V('a', null), V('b', null)];
  const plan = { voice: 'vo', frames: [{ n: 1, refs: ['a', 'b'], sents: [sent(voiceTake(1, 7))] }] };
  const vis = C.assemble(plan, videos).clips.filter(c => c.mute);
  assert.deepEqual(vis.map(c => [c.vid, c.in, c.out]), [['a', 0.5, 3.5], ['b', 0.5, 3.5]]);
});

test('assemble: cảnh trám mượn nhóm cảnh chưa có trong khúc trước', () => {
  // SOURCE x chỉ có 2 s; pool: y (trùng cảnh x) và z (cảnh khác) đều là B-roll không frame nào dùng → mượn z trước
  const videos = [V('vo', null, talkWords(1, 40), 30), V('x', sig(10), [], 2.9), V('y', sig(10, 6)), V('z', sig(40))];
  const plan = { voice: 'vo', frames: [{ n: 3, refs: ['x'], sents: [sent(voiceTake(1, 5))] }] };
  const vis = C.assemble(plan, videos).clips.filter(c => c.mute);
  assert.deepEqual(vis.map(c => c.vid).slice(0, 2), ['x', 'z']);
});

test('merge_takes.sigOf: thiếu chuỗi khung → null', async () => {
  const { sigOf } = await import('../merge_takes.mjs');
  assert.equal(await sigOf('.', null), null);
  assert.equal(await sigOf('.', { seq: 'khong_co/%05d.jpg', count: 0 }), null);
});
