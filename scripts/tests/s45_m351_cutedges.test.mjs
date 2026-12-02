// S45 M351: lõi mép cắt theo tiếng thật (studio/features/97_cutedges.core.js). Dữ liệu giả, không ffmpeg.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
const C = req('../../studio/features/97_cutedges.core.js');
const SC = req('../../studio/features/93_scriptcut.core.js');
const near = (a, b, d = 0.011) => assert.ok(Math.abs(a - b) <= d, `${a} ≉ ${b}`);
// env 20 ms: -60 dB ở chỗ lặng, -20 dB trong tiếng, dip -45 tại các giờ trong `dips`
const envFor = (V, dur, dips = []) => Array.from({ length: Math.round(dur / 0.02) }, (_, i) => { const t = (i + 0.5) * 0.02; if (dips.some(d => Math.abs(d - t) < 0.02)) return -45; return V.some(([a, b]) => t > a && t < b) ? -20 : -60; });
const AN = (V, dur = 10, dips = [], words) => ({ voiced: V, env: envFor(V, dur, dips), dur, ...(words ? { words } : {}) });

test('voicedFromDb / envOf giống hệt lõi Dựng theo kịch bản', () => {
  const db = Array.from({ length: 600 }, (_, i) => (i > 100 && i < 250) || (i > 300 && i < 520) ? -18 + (i % 7) : -70 + (i % 5));
  assert.deepEqual(C.voicedFromDb(db), SC.voicedFromDb(db));
  assert.deepEqual(C.envOf(db), SC.envOf(db));
});

test('cut_tight: mép ra cắt giữa tiếng → tiến tới cuối tiếng + TAIL; mép vào giữa tiếng gần đầu → lùi về đầu tiếng − LEAD', () => {
  const an = AN([[1.0, 3.2]]);
  assert.deepEqual(C.edgeIssues({ in: 1.1, out: 3.0 }, an).map(x => x.kind + x.side), ['cut_tightin', 'cut_tightout']);
  const r = C.snapSpan({ in: 1.1, out: 3.0 }, an);
  near(r.in, 0.96); near(r.out, 3.26);
  assert.deepEqual(C.edgeIssues(r, an), []);
});

test('tail_extra: đuôi không lời > 0,6 s bị cắt còn 0,3 s; khúc không lời (b-roll) không đụng', () => {
  const an = AN([[1.0, 2.0]]);
  assert.deepEqual(C.edgeIssues({ in: 0.9, out: 3.5 }, an).map(x => x.kind), ['tail_extra']);
  const r = C.snapSpan({ in: 0.9, out: 3.5 }, an);
  near(r.out, 2.3); near(r.in, 0.9);
  assert.ok(r.fix.includes('tail_trim'));
  const b = C.snapSpan({ in: 4, out: 8 }, an); // không có tiếng trong khúc
  assert.equal(b.out, 8);
});

test('cắt giữa câu dài (cố ý) → dời tới điểm trũng gần nhất, không nới cả câu', () => {
  const an = AN([[1.0, 6.0]], 10, [3.53]);
  const r = C.snapSpan({ in: 1.0, out: 3.45 }, an);
  near(r.out, 3.52, 0.02);
  assert.ok(r.fix.includes('out_valley'));
});

test('khe cố ý cắt bỏ giữa hai khúc cùng file: không nới vào phần đã bỏ quá INTO', () => {
  const an = AN([[1.0, 4.0]], 10, [2.0]);
  const r = C.snapSpan({ in: 2.2, out: 3.0 }, an, { lo: 1.8, gapIn: true });
  assert.ok(r.in >= 2.2 - C.K.INTO - 1e-9, `lấn khe: ${r.in}`);
});

test('chữ liền sau mép là chữ bị bỏ (nói liền): cắt ở điểm trũng giữa hai chữ, không nới hết tiếng', () => {
  const words = [{ w: 'xin', s: 1.0, e: 1.3 }, { w: 'chào', s: 1.35, e: 1.7 }, { w: 'ờ', s: 1.75, e: 2.3 }];
  const an = AN([[0.95, 2.35]], 10, [1.78], words);
  const r = C.snapSpan({ in: 0.9, out: 1.72 }, an);
  assert.ok(r.out < 1.9, `nới sang chữ bỏ: ${r.out}`);
  near(r.out, 1.78, 0.03);
});

test('snapClips: nối liền nguồn không đụng; lặp tiếng với khúc trước bị gỡ; khúc tắt tiếng bỏ qua; trim nhận giây đầu ra theo tốc độ', () => {
  const an = AN([[0.5, 2.0], [2.6, 4.0], [5.0, 7.0]], 10);
  const clips = [
    { audio: 'a.mp4', in: 0.4, out: 2.0 }, // mép ra giữa... đúng cuối tiếng 2.0: không sát
    { audio: 'a.mp4', in: 2.0, out: 3.5 }, // nối liền nguồn với khúc trước
    { audio: 'a.mp4', in: 3.2, out: 4.1 }, // chồng 0,3 s với khúc trước = lặp tiếng
    { audio: 'b.mp4', in: 1, out: 2, mute: true },
    { audio: 'a.mp4', in: 5.2, out: 6.9, speed: 2 },
  ];
  const calls = [];
  const trim = (i, e, d) => { calls.push([i, e, Math.round(d * 100) / 100]); const c = clips[i], sp = c.speed || 1; if (e === 'l') c.in = Math.round((c.in + d * sp) * 100) / 100; else c.out = Math.round((c.out + d * sp) * 100) / 100; };
  const done = C.snapClips(clips, k => (k === 'a.mp4' ? an : null), trim);
  assert.equal(clips[1].in, 2.0); // mép nối không đổi
  assert.equal(clips[2].in, 3.5); // vào ở mép ra của khúc trước
  assert.ok(done.find(d => d.i === 2).fix.includes('dup_trim'));
  assert.ok(!calls.some(c => c[0] === 3));
  near(clips[4].in, 4.96); // lùi về đầu tiếng 5.0 − 0.04
  assert.deepEqual(calls.find(c => c[0] === 4 && c[1] === 'l'), [4, 'l', -0.12]); // (4.96 − 5.2) / 2
  assert.match(C.fixSummary(done), /lặp tiếng/);
});

test('snapVo: gỡ chồng nguồn giữa hai khúc voice off, t0 giữ không chồng timeline', () => {
  const an = AN([[1.0, 5.0], [5.3, 9.0]], 10);
  const items = [{ file: 'v.mp4', t0: 0, in: 1.0, out: 5.06 }, { file: 'v.mp4', t0: 4.06, in: 4.8, out: 9.06 }];
  const done = C.snapVo(items, () => an);
  assert.equal(items[1].in, 5.06);
  assert.ok(items[1].t0 >= 4.06);
  assert.ok(done.some(d => d.fix.includes('dup_trim')));
});

test('review S45: khúc cùng file đảo thứ tự (s.in ≤ p.in) không bị coi là lặp tiếng, không mất phần đầu', () => {
  const an = AN([[0.5, 9.5], [10.5, 29]], 30);
  const clips = [{ audio: 'a.mp4', in: 10.4, out: 20 }, { audio: 'a.mp4', in: 0.4, out: 25 }];
  const done = C.snapClips(clips, () => an, (i, e, d) => { const c = clips[i]; if (e === 'l') c.in += d; else c.out += d; });
  assert.ok(!done.some(d => d.fix.includes('dup_trim')));
  assert.ok(clips[1].in < 1, `khúc sau giữ phần đầu, in = ${clips[1].in}`);
  assert.equal(C.dupOf({ key: 'a', in: 10, out: 20 }, { key: 'a', in: 0, out: 25 }), false);
  assert.equal(C.dupOf({ key: 'a', in: 10, out: 20 }, { key: 'a', in: 18, out: 25 }), true);
});

test('review S45: snapVo nới mép ra không đè khúc voice off kế tiếp trên timeline', () => {
  const an = AN([[1.0, 5.5]], 10), bn = AN([[0.5, 3]], 5);
  // khúc 1 cắt ở 5.0 (giữa tiếng, tiếng tới 5.5) nhưng khúc 2 (file khác) bắt đầu ngay ở 4.1 trên timeline
  const items = [{ file: 'v.mp4', t0: 0, in: 1.0, out: 5.0 }, { file: 'w.mp4', t0: 4.1, in: 0.4, out: 3 }];
  C.snapVo(items, k => (k === 'v.mp4' ? an : bn));
  const end = items[0].t0 + items[0].out - items[0].in;
  assert.ok(end <= 4.1 + 1e-6, `khúc 1 kết thúc ${end} > 4.1`);
});

test('S45: snap lại lần hai không xê dịch mép (dấu _ce), mép người dùng kéo lại thì lõi xử lý lại', () => {
  const env = Array.from({ length: 500 }, (_, i) => -20 - (Math.abs(i * 0.02 - 2.3) < 0.2 ? 30 * (1 - Math.abs(i * 0.02 - 2.3) / 0.2) : 0) + (i % 3)); // trũng dần quanh 2,3 s
  const an = { voiced: [[0.5, 9]], env, dur: 10 };
  const clips = [{ audio: 'a.mp4', in: 0.4, out: 2.0 }, { audio: 'a.mp4', in: 2.4, out: 8 }];
  const trim = (i, e, d) => { const c = clips[i]; if (e === 'l') c.in = Math.round((c.in + d) * 100) / 100; else c.out = Math.round((c.out + d) * 100) / 100; };
  C.snapClips(clips, () => an, trim);
  const once = JSON.stringify(clips.map(c => [c.in, c.out]));
  assert.ok(Array.isArray(clips[1]._ce));
  for (let k = 0; k < 4; k++) C.snapClips(clips, () => an, trim);
  assert.equal(JSON.stringify(clips.map(c => [c.in, c.out])), once);
  clips[1].in = 2.45; // người dùng kéo mép vào sườn chỗ trũng
  C.snapClips(clips, () => an, trim);
  assert.ok(clips[1].in < 2.45, String(clips[1].in));
});
