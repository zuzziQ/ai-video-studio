// S50 M396 · tín hiệu cắt ghép khi người dùng sửa: take bị đổi, điểm cắt bị dời, thứ tự clip bị xếp lại.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.AVS_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'm396-home-'));
const { cutSignals } = await import('../cut_signals.mjs');
const P = await import('../profile.mjs');
const { editStage } = await import('../scorecard.mjs');

const clip = (file, a, b, x = {}) => ({ audio: file, src: { seq: file + '/%05d.jpg' }, in: a, out: b, ...x });
const tl = (...clips) => ({ clips, scenes: [], audio: {} });
const base = () => tl(clip('a.mp4', 1, 5), clip('b.mp4', 0, 4), clip('c.mp4', 2, 6));

test('không sửa, tách đôi không bỏ gì, xoá cả clip: không có tín hiệu', () => {
  assert.equal(cutSignals(base(), base()), null);
  const [a, b, c] = base().clips;
  assert.equal(cutSignals(base(), tl(clip('a.mp4', 1, 3), clip('a.mp4', 3, 5), b, c)), null);
  assert.equal(cutSignals(base(), tl(a, c)), null);
});

test('điểm cắt bị dời: mép đầu, mép cuối, khoét giữa (giây giữ thêm + / bớt −)', () => {
  const [, , c] = base().clips;
  const s = cutSignals(base(), tl(clip('a.mp4', 1.5, 5.4), clip('b.mp4', 0, 1), clip('b.mp4', 2, 4), c));
  assert.deepEqual(s.trim, { n: 3, list: [['in', -.5], ['out', .4], ['mid', -1]] });
  assert.equal(s.moved, undefined);
});

test('thứ tự clip bị xếp lại: đếm số clip phải dời', () => {
  const [a, b, c] = base().clips;
  assert.deepEqual(cutSignals(base(), tl(c, a, b)), { moved: 1 });
  assert.deepEqual(cutSignals(base(), tl(c, b, a)), { moved: 2 });
});

test('track dựng lại sau bản giao: không tính là người dời điểm cắt', () => {
  const after = tl(clip('c.mp4', 3, 6), clip('a.mp4', 2, 5));
  assert.equal(cutSignals(base(), after, { plans: { merge: { at: '2026-12-11T10:00:00Z' } }, since: '2026-12-11T09:00:00Z' }), null);
});

test('take bị đổi (A-roll theo kịch bản): chỉ khi kế hoạch đã áp', () => {
  const c = (take, seg) => clip(`t${take}.mp4`, 0, 2, { _take: take, _sheet: seg });
  const aroll = { applied: '2026-12-11T08:00:00Z', clips: [c(1, 0), c(2, 1)] };
  assert.deepEqual(cutSignals({}, tl(c(1, 0), c(3, 1)), { plans: { aroll } }), { take: [{ seg: 1, from: 2, to: 3 }] });
  assert.equal(cutSignals({}, tl(c(1, 0), c(3, 1)), { plans: { aroll: { ...aroll, applied: undefined } } }), null);
});

// Dựng theo kịch bản: 2 câu, mỗi câu 2 lần nói ở hai file
const take = (vid, a, b) => ({ vid, s: a, e: b, pieces: [{ in: a, out: b }] });
const merge = { mode: 'script', videos: [{ id: 'v1', file: 'media/a.mp4' }, { id: 'v2', file: 'media/b.mp4' }],
  frames: [{ n: 1, sents: [{ on: true, take: 0, takes: [take('v1', 0, 2), take('v2', 0, 2)] }, { on: true, take: 0, takes: [take('v1', 3, 5), take('v2', 3, 5)] }] }] };

test('take bị đổi (Dựng theo kịch bản): clip trực tiếp và track Voice off; clip tắt tiếng không tính', () => {
  const same = tl(clip('media/a.mp4', 0, 2), clip('media/a.mp4', 3, 5));
  assert.equal(cutSignals({}, same, { plans: { merge } }), null);
  const swapped = tl(clip('media/a.mp4', 0, 2), clip('media/b.mp4', 3, 5), clip('media/a.mp4', 3, 5, { mute: true }));
  assert.deepEqual(cutSignals({}, swapped, { plans: { merge } }), { take: [{ frame: 1, sent: 2, from: 1, to: 2 }] });
  const vo = { clips: [clip('media/a.mp4', 0, 2)], audio: { tracks: [{ id: 'vo', items: [{ file: 'media/b.mp4', in: 3, out: 5 }] }] } };
  assert.deepEqual(cutSignals({}, vo, { plans: { merge } }).take, [{ frame: 1, sent: 2, from: 1, to: 2 }]);
});

test('học từ chỉnh sửa ghi cuts vào quan sát; bảng điểm đếm', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm396-prj-'));
  fs.writeFileSync(path.join(dir, 'timeline.json'), JSON.stringify(base()));
  P.saveDelivered(dir, 'ai');
  const f = path.join(dir, '.studio', 'ai_result.json'), d = JSON.parse(fs.readFileSync(f, 'utf8'));
  d.ms = Date.now() - 60000; fs.writeFileSync(f, JSON.stringify(d));
  const [a, b, c] = base().clips, after = tl(c, { ...a, out: 4 }, b);
  fs.writeFileSync(path.join(dir, 'timeline.json'), JSON.stringify(after));
  const r = P.learnFromProject(dir);
  assert.equal(r.ok, true);
  assert.deepEqual(r.observation.cuts, { trim: { n: 1, list: [['out', -1]] }, moved: 1 });
  assert.equal(r.observation.edited, true, 'chỉ sửa cắt ghép cũng là đã sửa');
  assert.equal(r.rules.items.length, 0, 'mới ghi nhận, chưa áp luật');
  const m = editStage(d, after, []).metrics;
  assert.deepEqual([m.cutsMoved, m.clipsMoved, m.takesChanged, m.total], [1, 1, 0, 2]);
});

test('bản giao "script": chỉ thay phần cắt ghép, giữ graphic AI của bản giao trước', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm396-script-'));
  const put = t => fs.writeFileSync(path.join(dir, 'timeline.json'), JSON.stringify(t));
  const read = () => JSON.parse(fs.readFileSync(path.join(dir, '.studio', 'ai_result.json'), 'utf8')).timeline;
  put({ ...base(), scenes: [{ type: 'text', t0: 0, t1: 1, _ai: true }] });
  P.saveDelivered(dir, 'script');
  assert.equal(read().scenes.length, 1, 'chưa có bản giao: lưu cả timeline');
  put({ ...tl(clip('d.mp4', 0, 3)), duration: 3, audio: { tracks: [{ id: 'vo', items: [] }] } }); // bỏ graphic AI rồi dựng lại theo kịch bản
  P.saveDelivered(dir, 'script');
  const d = read();
  assert.deepEqual([d.clips.length, d.duration, d.audio.tracks[0].id, d.scenes.length], [1, 3, 'vo', 1]);
});
