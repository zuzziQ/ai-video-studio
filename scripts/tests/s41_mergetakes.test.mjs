// S41 M266: lõi thuần của bảng Ghép cảnh quay (studio/features/93_mergetakes.core.js) + phần thuần của job merge_takes
// (scripts/merge_takes.mjs listVideos / wordsFromCaptions) + kind trong scripts/queue.mjs. Dữ liệu giả, không gọi Claude, không ffmpeg.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const C = createRequire(import.meta.url)('../../studio/features/93_mergetakes.core.js');
const W = (text, t0 = 0.5, step = 0.4) => text.split(/\s+/).map((w, i) => ({ w, s: +(t0 + i * step).toFixed(2), e: +(t0 + i * step + 0.3).toFixed(2) }));
const seq = n => ({ seq: `media/${n}_frames/%05d.jpg`, fps: 30, count: 300 });
const V = (id, name, shot, text, extra = {}) => ({ id, name, file: `media/${name}`, seq: seq(name.replace(/\.\w+$/, '')), dur: 10, shot, words: text ? W(text) : [], ...extra });

test('sắp theo giờ quay: thiếu giờ xếp sau theo tên', () => {
  const vs = [V('v1', 'b.mp4', '2026-11-03T06:10:00Z'), V('v2', 'a.mp4', null), V('v3', 'c.mp4', '2026-11-03T06:00:00Z'), V('v4', '0.mp4', null)];
  assert.deepEqual(C.byTime(vs), ['v3', 'v1', 'v4', 'v2']);
});

test('sắp theo tên file: số so như số', () => {
  const vs = [V('v1', 'take 10.mp4'), V('v2', 'take 2.mp4'), V('v3', 'Take 1.mp4')];
  assert.deepEqual(C.byName(vs), ['v3', 'v2', 'v1']);
});

test('sắp theo kịch bản: scriptPos, cùng đoạn thì theo giờ, không khớp xếp cuối', () => {
  const vs = [V('v1', 'a.mp4', '2026-11-03T06:00:00Z', '', { scriptPos: 2 }), V('v2', 'b.mp4', '2026-11-03T06:05:00Z', '', { scriptPos: 0 }),
    V('v3', 'c.mp4', '2026-11-03T06:01:00Z', '', { scriptPos: null }), V('v4', 'd.mp4', '2026-11-03T06:02:00Z', '', { scriptPos: 0 })];
  assert.deepEqual(C.byScript(vs), ['v4', 'v2', 'v1', 'v3']);
  assert.equal(C.autoBy(vs), 'script');
  assert.equal(C.autoBy(vs.map(v => ({ ...v, scriptPos: null }))), 'time');
  assert.equal(C.autoBy([V('v1', 'a.mp4', null), V('v2', 'b.mp4', null)]), 'name');
});

test('gom take nói lại cùng câu, giữ take đủ câu ít vấp, take còn lại tắt', () => {
  const vs = [
    V('v1', 'mo_dau.mp4', '2026-11-03T06:00:00Z', 'xin chào các bạn hôm nay mình giới thiệu căn hộ'),
    V('v2', 'giua_1.mp4', '2026-11-03T06:02:00Z', 'căn hộ có hai ờ ờ hai phòng ngủ view'),
    V('v3', 'giua_2.mp4', '2026-11-03T06:03:00Z', 'căn hộ có hai phòng ngủ view sông rất đẹp'),
    V('v4', 'ket.mp4', '2026-11-03T06:05:00Z', 'cảm ơn các bạn đã xem nhớ bấm theo dõi nhé'),
  ];
  const g = C.groupTakes(vs);
  assert.equal(g.length, 1);
  assert.deepEqual(g[0].ids, ['v2', 'v3']);
  assert.equal(g[0].best, 'v3');
  const h = C.heuristic(vs);
  assert.equal(h.by, 'time');
  assert.deepEqual(h.rows.map(r => r.id), ['v1', 'v2', 'v3', 'v4']);
  assert.deepEqual(h.rows.map(r => r.on), [true, false, true, true]);
  assert.ok(h.rows[2].best && !h.rows[1].best);
  assert.ok(C.slips(vs[1].words) >= 2);
});

test('hoà điểm: take quay sau thắng; video khác lời không gom', () => {
  const a = V('v1', 'a.mp4', '2026-11-03T06:00:00Z', 'một hai ba bốn năm sáu bảy'), b = V('v2', 'b.mp4', '2026-11-03T06:01:00Z', 'một hai ba bốn năm sáu bảy');
  assert.equal(C.groupTakes([a, b])[0].best, 'v2');
  assert.equal(C.groupTakes([a, V('v3', 'c.mp4', null, 'tám chín mười mười một mười hai')]).length, 0);
  assert.equal(C.similarity(W('a b'), W('a b')), 0); // quá ngắn để so
});

test('đề xuất cắt đầu / cuối: lặng dài, quay thử, không cần cắt', () => {
  const lead = { dur: 10, words: W('xin chào các bạn hôm nay', 2.5) };
  assert.deepEqual(C.trimFor(lead).in, 2.35);
  const test1 = { dur: 12, words: [{ w: 'thử', s: 0.2, e: 0.5 }, { w: 'thử', s: 0.6, e: 0.9 }, ...W('xin chào các bạn hôm nay mình nói', 3.5)] };
  const t = C.trimFor(test1); assert.equal(t.in, 3.35); assert.match(t.why, /quay thử/);
  const tail = { dur: 10, words: W('một hai ba bốn', 0.3) }; // lời hết ở 1.8 s
  const tt = C.trimFor(tail); assert.equal(tt.in, 0); assert.equal(tt.out, 2.1); assert.match(tt.why, /cuối/);
  assert.equal(C.trimFor({ dur: 3, words: W('một hai ba bốn năm', 0.3) }), null);
  assert.equal(C.trimFor({ dur: 10, words: [] }), null);
});

test('resort giữ bật / tắt và cắt người dùng đã chỉnh', () => {
  const vs = [V('v1', 'b.mp4', '2026-11-03T06:00:00Z'), V('v2', 'a.mp4', '2026-11-03T06:05:00Z')];
  const p = C.heuristic(vs); p.rows[0].on = false;
  const r = C.resort(p, vs, 'name');
  assert.deepEqual(r.rows.map(x => [x.id, x.on]), [['v2', true], ['v1', false]]);
  assert.equal(r.by, 'name');
});

test('parse JSON lỏng của Claude: rào ```, lời dẫn, phẩy thừa, ngoặc cong, tên trường lệch', () => {
  const vs = [V('v1', 'a.mp4', '2026-11-03T06:00:00Z', 'một hai ba'), V('v2', 'b.mp4', '2026-11-03T06:01:00Z', 'bốn năm sáu'), V('v3', 'c.mp4', '2026-11-03T06:02:00Z', 'bảy tám chín')];
  const raw = 'Đây là đề xuất:\n```json\n{ "thu_tu": [ {"video": "V3", "ly_do": “chào mở đầu”, "cat": {"tu": "0,8", "den": 9.5}}, {"id": 1, "why": "nội dung"}, {"id": "v9"}, {"id": "v3"}, ],\n'
    + ' "nhom": [ {"videos": ["v1", "b.mp4"], "chon": "b.mp4", "ly_do": "v1 vấp"} ], }\n```\nCảm ơn!';
  const p = C.fromClaude(raw, vs);
  assert.equal(p.by, 'claude');
  assert.deepEqual(p.rows.map(r => r.id), ['v3', 'v1', 'v2']); // v9 lạ bỏ, v3 trùng bỏ, v2 bị sót xếp cuối
  assert.equal(p.rows[0].reason, 'chào mở đầu');
  assert.deepEqual([p.rows[0].trim.in, p.rows[0].trim.out], [0.8, 9.5]);
  assert.match(p.rows[2].reason, /bỏ sót/);
  assert.equal(p.groups.length, 1); assert.equal(p.groups[0].best, 'v2');
  assert.equal(p.rows.find(r => r.id === 'v1').on, false); // take nói lại: tắt
  assert.equal(p.rows.find(r => r.id === 'v2').best, true);
  // mảng trơn + cut_head / cut_tail
  const q = C.fromClaude([{ id: 'v2', cut_head: 1, cut_tail: 2 }, 'v1'], vs);
  assert.deepEqual([q.rows[0].trim.in, q.rows[0].trim.out], [1, 8]);
  assert.equal(q.rows[1].id, 'v1');
  assert.throws(() => C.fromClaude('không có JSON', vs), /JSON/);
  assert.throws(() => C.fromClaude('{"order": [{"id": "v7"}]}', vs), /không có id/);
  assert.throws(() => C.fromClaude('{"foo": 1}', vs), /order/);
  assert.throws(() => C.looseJSON('{"order": [1, 2'), /JSON/);
});

test('trim Claude vô lý bị bỏ, giữ đề xuất của luật', () => {
  const vs = [V('v1', 'a.mp4', null, 'xin chào các bạn hôm nay', { words: W('xin chào các bạn hôm nay', 3) }), V('v2', 'b.mp4', null, 'một hai ba')];
  const p = C.fromClaude({ order: [{ id: 'v1', trim: { in: 5, out: 5.2 } }, { id: 'v2', trim: { in: 0, out: 10 } }] }, vs);
  assert.equal(p.rows[0].trim.in, 2.85); // từ luật: lặng đầu 3 s
  assert.equal(p.rows[1].trim, null);
});

test('chèn video mới: Claude trả after, id lạ / cũ bị bỏ', () => {
  const vs = [V('v1', 'a.mp4'), V('v2', 'b.mp4'), V('v3', 'c.mp4')];
  const r = C.insertFromClaude('```{"insert":[{"id":"v3","after":"v1","reason":"nối ý"},{"id":"v2","after":null},{"id":"v9"}]}```', vs, ['v3']);
  assert.deepEqual(r, [{ id: 'v3', after: 'v1', reason: 'nối ý' }]);
  assert.throws(() => C.insertFromClaude('{"insert":[]}', vs, ['v3']), /video mới/);
});

test('dựng: toClips theo thứ tự đã chốt, bỏ hàng tắt, giữ màu clip cũ; lời theo giờ timeline; phụ đề', () => {
  const vs = [V('v1', 'a.mp4', null, 'một hai ba.'), V('v2', 'b.mp4', null, 'bốn năm sáu bảy tám'), V('v3', 'c.mp4', null, 'chín')];
  const plan = { rows: [{ id: 'v2', on: true, trim: { in: 0.5, out: 2.5 } }, { id: 'v3', on: false }, { id: 'v1', on: true, trim: null }] };
  const clips = C.toClips(plan, vs, v => (v.id === 'v1' ? { filter: { preset: 'warm' }, in: 3, out: 4 } : null));
  assert.equal(clips.length, 2);
  assert.deepEqual(clips.map(c => [c._mt, c.in, c.out]), [['media/b.mp4', 0.5, 2.5], ['media/a.mp4', 0, 10]]);
  assert.deepEqual(clips[1].filter, { preset: 'warm' });
  assert.equal(clips[0].audio, 'media/b.mp4'); assert.equal(clips[0].src.seq, 'media/b_frames/%05d.jpg');
  const h = C.heardOf(clips, vs);
  assert.equal(h.duration, 12);
  assert.equal(h.words[0].w, 'bốn'); assert.equal(h.words[0].s, 0); // 0.5 - 0.5
  assert.equal(h.words.find(w => w.w === 'một').s, 2.5); // clip 2 bắt đầu ở 2 s, từ "một" ở 0.5 s nguồn
  const caps = C.capsFrom(h.words);
  assert.ok(caps.every(c => c.words.length <= 4 && c.t0 <= c.t1));
  assert.ok(caps.some(c => c.words[c.words.length - 1].w === 'ba.'));
});

test('thêm video sau khi dựng: chèn theo giờ quay, không chen giữa hai mảnh cùng video, không giờ thì theo tên', () => {
  const vs = [V('v1', 'a.mp4', '2026-11-03T06:00:00Z'), V('v2', 'b.mp4', '2026-11-03T06:10:00Z'), V('v3', 'c.mp4', '2026-11-03T06:05:00Z'), V('v4', 'aa.mp4', null), V('v5', '0.mp4', '2026-11-03T05:00:00Z')];
  const clips = [{ _mt: 'media/a.mp4' }, { _mt: 'media/a.mp4' }, { _mt: 'media/b.mp4' }]; // a đã bị tách đôi bằng tay
  const r = C.insertPlan(clips, vs, ['v3', 'v4', 'v5']);
  assert.deepEqual(r.map(x => [x.id, x.at, x.after]), [['v5', 0, null], ['v3', 2, 'v1'], ['v4', 2, 'v1']]);
  // hai video mới cùng chỗ chèn: theo giờ quay của chính chúng, dù thứ tự truyền vào ngược
  const vs2 = [...vs, V('v6', 'z.mp4', '2026-11-03T06:06:00Z')];
  assert.deepEqual(C.insertPlan(clips, vs2, ['v6', 'v3']).map(x => [x.id, x.at]), [['v3', 2], ['v6', 2]]);
  assert.equal(C.atAfter(clips, vs, 'v1'), 2);
  assert.equal(C.atAfter(clips, vs, null), 0);
  assert.equal(C.atAfter(clips, vs, 'v3'), 3); // chưa có trên track: cuối
});

test('job merge_takes: listVideos gộp track chính + media/, Video mới chưa có TL.clips; phụ đề thay chép lời', async () => {
  const { listVideos, wordsFromCaptions } = await import('../merge_takes.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's41mt-'));
  try {
    for (const d of ['work/frames', 'media/b_frames', 'media/c_frames']) fs.mkdirSync(path.join(dir, d), { recursive: true });
    for (let i = 1; i <= 3; i++) fs.writeFileSync(path.join(dir, 'work/frames', `${String(i).padStart(5, '0')}.jpg`), '');
    fs.writeFileSync(path.join(dir, 'media/b_frames/00001.jpg'), ''); fs.writeFileSync(path.join(dir, 'media/b.mp4'), '');
    fs.writeFileSync(path.join(dir, 'media/c.mp4'), ''); // chưa tách khung: chưa có trong danh sách
    fs.writeFileSync(path.join(dir, 'source.json'), JSON.stringify({ name: 'goc.mov' }));
    const tl = { fps: 30, aroll: { frames: 'work/frames/%05d.jpg' }, audio: { voice: 'work/aroll.mp4' } };
    const L = listVideos(dir, tl);
    assert.deepEqual(L.map(v => [v.id, v.name, v.file, v.onTrack, v.seq.count]), [['v1', 'goc.mov', 'work/aroll.mp4', true, 3], ['v2', 'b.mp4', 'media/b.mp4', false, 1]]);
    assert.equal(L[0].thumbEnd, 'work/frames/00003.jpg');
    const caps = [{ t0: 0, t1: 1, words: [{ w: 'chào', s: 0.1, e: 0.4 }] }];
    assert.deepEqual(wordsFromCaptions(tl, caps, 'work/aroll.mp4'), [{ w: 'chào', s: 0.1, e: 0.4 }]);
    assert.equal(wordsFromCaptions({ clips: [{ audio: 'work/aroll.mp4', in: 2 }] }, caps, 'work/aroll.mp4'), null); // đã cắt: chép lại
    assert.equal(wordsFromCaptions(tl, caps, 'media/b.mp4'), null);
    // đã dựng: video chính vẫn mang tên file gốc (source.json), không phải aroll.mp4
    const L3 = listVideos(dir, { audio: { voice: 'work/aroll.mp4' }, clips: [{ src: { seq: 'work/frames/%05d.jpg', fps: 30, count: 3 }, audio: 'work/aroll.mp4', in: 0, out: 0.1, _mt: 'work/aroll.mp4' }] });
    assert.equal(L3[0].name, 'goc.mov');
    // track đã dựng: clip mang _mt, nguồn trùng media/ không lặp
    const L2 = listVideos(dir, { clips: [{ src: { seq: 'media/b_frames/%05d.jpg', fps: 30, count: 1 }, audio: 'media/b.mp4', in: 0, out: 1, _mt: 'media/b.mp4' }] });
    assert.deepEqual(L2.map(v => [v.file, v.onTrack]), [['media/b.mp4', true]]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('queue: kind merge_takes, --no-ai khi opts.ai false', async () => {
  const { KINDS, argsFor } = await import('../queue.mjs');
  assert.equal(KINDS.merge_takes.script, 'merge_takes.mjs');
  assert.deepEqual(argsFor({ kind: 'merge_takes', input: 'D:/p', opts: { ai: false, model: 'small' } }), ['D:/p', '--no-ai', '--model', 'small']);
  assert.deepEqual(argsFor({ kind: 'merge_takes', input: 'D:/p', opts: { ai: true, model: 'x' } }), ['D:/p']);
});
