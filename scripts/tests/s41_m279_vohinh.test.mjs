// S41 M279: hình dưới voice off của "Dựng theo kịch bản" (studio/features/93_scriptcut.core.js assemble / freeSpans) và danh sách
// nguồn của merge_takes (scripts/merge_takes.mjs listVideos / appMade). Lỗi gốc đo trên ORDER 3056 frame 9: voice off nằm trên hình
// diễn viên đang nói (Duy1268, tắt tiếng). Dữ liệu giả, không ffmpeg, không Claude.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const C = createRequire(import.meta.url)('../../studio/features/93_scriptcut.core.js');
const mk = rows => rows.map(([w, s, e]) => ({ w, s, e }));
const V = (id, words, dur = 30) => ({ id, name: id + '.mp4', dur, words });
const talkWords = (t0, n, step = 0.4) => mk(Array.from({ length: n }, (_, i) => ['x' + i, t0 + i * step, t0 + i * step + 0.3]));
const near = (a, b, d = 0.011) => assert.ok(Math.abs(a - b) <= d, `${a} ≉ ${b}`);
const voiceVid = () => V('vo', talkWords(1, 20), 20);
const voiceTake = (a, b) => ({ vid: 'vo', kind: 'voice', s: a, e: b, pieces: [{ in: a, out: b }] });
const directTake = (vid, a, b) => ({ vid, kind: 'direct', s: a, e: b, pieces: [{ in: a, out: b }] });
const sent = t => ({ text: '', takes: [t], take: 0, on: true, kind: t.kind });
const overlap = (x, y) => x.vid === y.vid && Math.min(x.out, y.out) - Math.max(x.in, y.in) > 0.01;

test('freeSpans video có lời: bỏ phần trước lời đầu và lời ± 0,5 s; video không lời giữ như cũ', () => {
  const v = V('t', mk([['a', 3, 3.5], ['b', 3.6, 4], ['c', 6, 6.5], ['d', 9, 9.4]]), 20);
  assert.deepEqual(C.freeSpans(v, []), [[4.5, 5.5], [7, 8.5]]); // trước 3 s: chưa nói, không lấy; sau 9,4 + 0,5: hết vùng dùng được
  const b = V('b', [], 10);
  assert.deepEqual(C.freeSpans(b, []), [[0.5, 9.6]]);
  const few = V('f', mk([['ừ', 2, 2.2]]), 10); // < 3 chữ: không coi là video có lời
  assert.deepEqual(C.freeSpans(few, []), [[0.5, 1.7], [2.5, 9.6]]);
});

test('frame 9 ORDER 3056: SOURCE có lời thiếu hình → mượn B-roll thuần trước, không lấy hình người đang nói ở frame khác', () => {
  const talker = V('d1268', [...talkWords(1, 5), ...talkWords(10, 5)], 20); // frame 1 nói trực tiếp, khe 3–9,5 s không lời
  const src = V('d1275', talkWords(1, 25, 0.4), 12); // SOURCE frame 9: nói liền, không có khe ≥ 1 s
  const broll = V('c0001', [], 11); // SOURCE frame 2 (B-roll thuần), còn dư sau frame 2
  const plan = { voice: 'vo', frames: [
    { n: 1, refs: ['d1268'], sents: [sent(directTake('d1268', 1, 3)), sent(directTake('d1268', 10, 12))] },
    { n: 2, refs: ['c0001'], sents: [sent(voiceTake(1, 3))] },
    { n: 9, refs: ['d1275'], sents: [sent(voiceTake(4, 10))] },
  ] };
  const a = C.assemble(plan, [voiceVid(), talker, src, broll]);
  const f9 = a.clips.filter(c => c.frame === 9);
  assert.ok(f9.length && f9.every(c => c.mute), JSON.stringify(f9));
  assert.ok(f9.every(c => c.vid !== 'd1268'), 'không mượn hình người đang nói khi còn B-roll: ' + JSON.stringify(f9));
  assert.ok(f9.some(c => c.vid === 'c0001'));
  near(f9.reduce((n, c) => n + c.out - c.in, 0), 6, 0.05);
  assert.ok(a.warn.some(w => /Frame 9: hình SOURCE thiếu/.test(w)));
});

test('hết B-roll thuần: mượn phần không lời của video có lời ở frame khác, bỏ ± 0,5 s quanh lời', () => {
  const talker = V('d1268', [...talkWords(1, 5), ...talkWords(10, 5)], 20); // lời 1–2,9 và 10–11,9
  const src = V('s', talkWords(1, 25, 0.4), 12);
  const plan = { voice: 'vo', frames: [
    { n: 1, refs: ['d1268'], sents: [sent(directTake('d1268', 1, 3)), sent(directTake('d1268', 10, 12))] },
    { n: 2, refs: ['s'], sents: [sent(voiceTake(4, 8))] },
  ] };
  const a = C.assemble(plan, [voiceVid(), talker, src]);
  const f2 = a.clips.filter(c => c.frame === 2 && c.vid === 'd1268');
  assert.ok(f2.length, JSON.stringify(a.clips));
  for (const c of f2) assert.ok(c.in >= 3.4 - 0.001 && c.out <= 9.5 + 0.001, `khúc ${c.in}–${c.out} chạm lời ± 0,5 s`);
});

test('B-roll là SOURCE của frame sau không bị frame trước lấy mất phần frame sau cần', () => {
  const b5936 = V('b5936', [], 10), b1280 = V('b1280', [], 6);
  const plan = { voice: 'vo', frames: [
    { n: 2, refs: ['x'], sents: [sent(voiceTake(1, 5))] }, // SOURCE không có (x không tồn tại) → mượn
    { n: 5, refs: ['b5936'], sents: [sent(voiceTake(5, 13))] }, // cần 8 s của 9,1 s không lời
  ] };
  const a = C.assemble(plan, [voiceVid(), b5936, b1280]);
  const f5 = a.clips.filter(c => c.frame === 5);
  assert.ok(f5.every(c => c.vid === 'b5936'), 'frame 5 dùng đủ SOURCE của mình: ' + JSON.stringify(f5));
  near(f5.reduce((n, c) => n + c.out - c.in, 0), 8, 0.05);
});

test('không dùng lại một khúc hình; hết hình thì cảnh báo, khúc lặp đánh dấu stretch', () => {
  const b = V('b', [], 4), t = V('t', [...talkWords(1, 4), ...talkWords(6, 4)], 10);
  const plan = { voice: 'vo', frames: [
    { n: 1, refs: ['b'], sents: [sent(voiceTake(1, 3))] },
    { n: 2, refs: ['t'], sents: [sent(voiceTake(3, 9))] },
  ] };
  const a = C.assemble(plan, [voiceVid(), b, t]);
  const fresh = a.clips.filter(c => !c.stretch);
  for (let i = 0; i < fresh.length; i++) for (let j = i + 1; j < fresh.length; j++) assert.ok(!overlap(fresh[i], fresh[j]), `dùng lại ${JSON.stringify([fresh[i], fresh[j]])}`);
  assert.ok(a.warn.some(w => /Frame 2: thiếu .* s hình cho voice off/.test(w)), a.warn.join(' | '));
  assert.ok(a.clips.some(c => c.stretch && c.frame === 2), 'khúc lặp được đánh dấu');
  const f2 = a.clips.filter(c => c.frame === 2);
  near(f2.reduce((n, c) => n + c.out - c.in, 0), 6, 0.05); // hình vẫn phủ đủ lời: không lệch giờ frame sau
});

test('merge_takes: file do app sinh ra (work/, out/, .studio/) không làm nguồn; A-roll của video gốc vẫn giữ', async () => {
  const { listVideos, appMade } = await import('../merge_takes.mjs');
  const tl = { audio: { voice: 'work/aroll.mp4' } };
  assert.equal(appMade('work/aroll.mp4', tl, true), false);
  assert.equal(appMade('work/aroll.mp4', tl, false), true);
  for (const f of ['work/old_cut.mp4', 'out/ban_xuat.mp4', '.studio/merge/x.mp4', 'exports/a.mp4']) assert.equal(appMade(f, tl, true), true, f);
  assert.equal(appMade('media/Duy1268 - màu.mp4', tl, true), false);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm279-'));
  try {
    fs.writeFileSync(path.join(dir, 'source.json'), JSON.stringify({ name: 'C0001.mp4' }));
    const clip = (audio, seq) => ({ audio, src: { seq, fps: 30, count: 300 }, in: 0, out: 10 });
    const t2 = { ...tl, clips: [clip('work/aroll.mp4', 'work/frames/%05d.jpg'), clip('out/ban_dung_cu.mp4', 'out/f/%05d.jpg'), clip('media/a.mp4', 'media/a_frames/%05d.jpg')] };
    const vs = listVideos(dir, t2);
    assert.deepEqual(vs.map(v => v.file), ['work/aroll.mp4', 'media/a.mp4']);
    assert.equal(vs[0].name, 'C0001.mp4');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
