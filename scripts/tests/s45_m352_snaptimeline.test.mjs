// S45 M352: mọi đường cắt đi qua lõi mép cắt. snapTimeline (scripts/cut_edges.mjs) chạy trimClip thật của studio/clips.js:
// mép sát tiếng được nới, phụ đề phía sau dời theo, voice off lặp tiếng được gỡ. Phân tích tiếng giả, không ffmpeg.
import test from 'node:test';
import assert from 'node:assert/strict';
import { snapTimeline, silencesOf } from '../cut_edges.mjs';

const env = (V, dur) => Array.from({ length: Math.round(dur / 0.02) }, (_, i) => { const t = (i + 0.5) * 0.02; return V.some(([a, b]) => t > a && t < b) ? -20 : -60; });
const an = (V, dur = 20) => ({ voiced: V, env: env(V, dur), dur });

test('cắt lỗi nói để lại mép giữa tiếng: nới tới hết tiếng, phụ đề sau dời theo (ripple)', async () => {
  const seq = { seq: 'media/a_frames/%05d.jpg', fps: 30, count: 600 };
  const tl = { fps: 30, duration: 5, clips: [{ src: seq, audio: 'media/a.mp4', in: 0.5, out: 2.8 }, { src: seq, audio: 'media/b.mp4', in: 1.0, out: 3.7 }] };
  const caps = [{ t0: 3.0, t1: 4.0, text: 'sau', words: [{ w: 'sau', s: 3.0, e: 4.0 }] }];
  const A = new Map([['media/a.mp4', an([[0.6, 3.0]])], ['media/b.mp4', an([[1.0, 3.6]])]]);
  const r = await snapTimeline('.', tl, caps, { an: A, frames: 0 });
  assert.equal(r.tl.clips[0].out, 3.06); // cuối tiếng 3.0 + TAIL 0.06
  assert.ok(r.caps[0].t0 > 3.2, `phụ đề không dời: ${r.caps[0].t0}`);
  assert.ok(r.fixes.some(f => f.fix.includes('out_fwd')));
  assert.match(r.summary, /mép/);
});

test('voice off lặp nguồn với khúc trước bị gỡ (ORDER 3056: 84.86 → 84.58 lặp 0,28 s)', async () => {
  const tl = { fps: 30, duration: 20, clips: [], audio: { tracks: [{ id: 'vo', items: [{ file: 'media/v.mp4', t0: 0, in: 77.92, out: 84.86 }, { file: 'media/v.mp4', t0: 6.94, in: 84.58, out: 93.15 }] }] } };
  const A = new Map([['media/v.mp4', an([[77.9, 84.8], [85.0, 93.1]], 100)]]);
  const r = await snapTimeline('.', tl, [], { an: A });
  const [x, y] = r.tl.audio.tracks[0].items;
  assert.ok(y.in >= x.out - 0.001, `còn lặp: ${x.out} > ${y.in}`);
  assert.ok(y.t0 >= x.t0 + (x.out - x.in) - 0.001);
});

test('khoảng lặng từ tiếng thật cho Cắt clip', () => {
  assert.deepEqual(silencesOf({ voiced: [[1, 2], [2.1, 3], [4, 5]], dur: 6 }), [[0, 1], [3, 4], [5, 6]]);
});
