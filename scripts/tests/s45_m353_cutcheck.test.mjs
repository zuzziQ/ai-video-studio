// S45 M353–M354 · Kiểm cắt ghép và tiếng (scripts/cut_check.mjs): một test hồi quy cho mỗi loại lỗi + trường hợp không được báo nhầm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cutIssues, countKinds, cutLine, CUT_KINDS } from '../cut_check.mjs';

// env 20 ms: -60 dB chỗ lặng, -20 dB trong tiếng (giống s45_m351_cutedges)
const envFor = (V, dur) => Array.from({ length: Math.round(dur / 0.02) }, (_, i) => { const t = (i + 0.5) * 0.02; return V.some(([a, b]) => t > a && t < b) ? -20 : -60; });
const AN = (V, dur = 30) => ({ voiced: V, env: envFor(V, dur), dur });
const kinds = L => L.map(i => i.kind);
const tl = (clips, tracks = []) => ({ fps: 30, clips, audio: { tracks } });

test('cut_tight: mép ra rơi giữa tiếng thì báo; mép ở chỗ lặng thì không', () => {
  const an = AN([[0.5, 4], [5, 9]]);
  const bad = cutIssues(tl([{ audio: 'a.mp4', in: 0.4, out: 3.6 }, { audio: 'b.mp4', in: 0, out: 2 }]), k => (k === 'a.mp4' ? an : null));
  assert.deepEqual(kinds(bad), ['cut_tight']);
  assert.equal(bad[0].t, 3.2); assert.equal(bad[0].fixable, true);
  // mép lõi đã đặt (_ce) thì không báo nữa: kiểm lại sau khi sửa về 0
  assert.deepEqual(kinds(cutIssues(tl([{ audio: 'a.mp4', in: 0.4, out: 3.6, _ce: [0.4, 3.6] }]), () => an)), []);
  const ok = cutIssues(tl([{ audio: 'a.mp4', in: 0.4, out: 4.1 }]), () => an);
  assert.deepEqual(kinds(ok), []);
});

test('tail_extra: đuôi không lời > 0,6 s trong khúc có lời; khúc không lời (b-roll) không báo', () => {
  const an = AN([[0.5, 4]]);
  const L = cutIssues(tl([{ audio: 'a.mp4', in: 0.4, out: 5.5 }]), () => an);
  assert.deepEqual(kinds(L), ['tail_extra']);
  assert.equal(L[0].t, 3.6);
  assert.deepEqual(kinds(cutIssues(tl([{ audio: 'a.mp4', in: 10, out: 14 }]), () => an)), []);
});

test('dup_speech: khúc sau cùng file bắt đầu lại phần lời khúc trước đã phát; khúc đảo thứ tự không tính', () => {
  const an = AN([[0.5, 9.5], [10.5, 29]]);
  const dup = cutIssues(tl([{ audio: 'a.mp4', in: 0.4, out: 6 }, { audio: 'a.mp4', in: 5.5, out: 9.6 }]), () => an);
  assert.ok(dup.some(i => i.kind === 'dup_speech' && i.fixable && i.t === 5.6), JSON.stringify(dup));
  const re = cutIssues(tl([{ audio: 'a.mp4', in: 10.4, out: 20 }, { audio: 'a.mp4', in: 0.4, out: 9.6 }]), () => an);
  assert.ok(!re.some(i => i.kind === 'dup_speech'));
});

test('dup_speech: chuỗi ≥ 4 chữ phụ đề lặp lại trong 6 s (nói lại cả câu) thì báo, câu nhắc lại xa hơn thì không', () => {
  const W = (s, ws) => ws.split(' ').map((w, k) => ({ w, s: s + k * 0.3, e: s + k * 0.3 + 0.25 }));
  const caps = [{ t0: 0, t1: 2, words: W(0, 'em này là sẽ,') }, { t0: 2, t1: 4, words: W(1.4, 'Em này là sẽ giải quyết') }];
  const L = cutIssues(tl([]), () => null, { caps });
  assert.deepEqual(kinds(L), ['dup_speech']); assert.equal(L[0].fixable, undefined); assert.equal(L[0].t, 1.4);
  const far = [{ words: W(0, 'em này là sẽ') }, { words: W(20, 'em này là sẽ') }];
  assert.deepEqual(kinds(cutIssues(tl([]), () => null, { caps: far })), []);
});

test('voice_lost: câu kịch bản đã chọn lần nói không còn trên timeline', () => {
  const an = AN([[0.5, 4], [5, 9]]), plan = { mode: 'script', videos: [{ id: 'v1', file: 'a.mp4' }],
    frames: [{ say: 'Câu một', sents: [{ text: 'Câu một', take: 0, takes: [{ vid: 'v1', s: 0.4, e: 4.1 }] }, { text: 'Câu hai bị mất', take: 0, takes: [{ vid: 'v1', pieces: [{ in: 4.9, out: 9.1 }] }] }] }] };
  const T = tl([{ audio: 'a.mp4', in: 0.4, out: 4.1, _mt: 'a.mp4' }]);
  const L = cutIssues(T, () => an, { plan });
  assert.deepEqual(kinds(L), ['voice_lost']); assert.match(L[0].msg, /Câu hai bị mất/); assert.equal(L[0].severity, 'high');
  T.clips.push({ audio: 'a.mp4', in: 4.9, out: 9.1, _mt: 'a.mp4' });
  assert.deepEqual(kinds(cutIssues(T, () => an, { plan })), []);
});

test('voice_lost: lỗ không lời > 1,2 s ở chỗ nối thì báo; nghỉ tự nhiên trong một khúc liền thì không', () => {
  const a = AN([[0.5, 3.9]]), b = AN([[2, 5]], 6);
  const L = cutIssues(tl([{ audio: 'a.mp4', in: 0.4, out: 4 }, { audio: 'b.mp4', in: 0, out: 5.1 }]), k => (k === 'a.mp4' ? a : b));
  assert.ok(L.some(i => i.kind === 'voice_lost' && i.t === 3.5), JSON.stringify(L));
  const pause = AN([[0.5, 3], [4.5, 8]]);
  assert.ok(!cutIssues(tl([{ audio: 'p.mp4', in: 0.4, out: 8.1 }]), () => pause).some(i => i.kind === 'voice_lost'));
});

test('vo_overlap: voice off đè tiếng nói của track chính > 0,2 s; clip dưới đã tắt tiếng thì không', () => {
  const main = AN([[0, 10]], 10), vo = AN([[0.5, 3]], 4);
  const T = tl([{ audio: 'm.mp4', in: 0, out: 10 }], [{ id: 'vo', items: [{ file: 'v.mp4', t0: 2, in: 0.4, out: 3.1 }] }]);
  const L = cutIssues(T, k => (k === 'm.mp4' ? main : vo));
  assert.deepEqual(kinds(L), ['vo_overlap']); assert.equal(L[0].t, 2.1);
  T.clips[0].mute = true;
  assert.deepEqual(kinds(cutIssues(T, k => (k === 'm.mp4' ? main : vo))), []);
});

test('countKinds / cutLine: đủ 5 loại, một dòng gọn', () => {
  assert.deepEqual(Object.keys(CUT_KINDS), ['cut_tight', 'tail_extra', 'dup_speech', 'voice_lost', 'vo_overlap']);
  const L = [{ kind: 'cut_tight' }, { kind: 'cut_tight' }, { kind: 'dup_speech' }];
  assert.deepEqual(countKinds(L), { cut_tight: 2, tail_extra: 0, dup_speech: 1, voice_lost: 0, vo_overlap: 0 });
  assert.equal(cutLine(L), '2 chỗ cắt sát tiếng · 1 chỗ lời lặp');
  assert.equal(cutLine([]), '');
});
