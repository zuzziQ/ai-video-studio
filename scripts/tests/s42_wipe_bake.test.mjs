// S42 M271: xoá chữ / logo cố định chỗ bằng ffmpeg (thao tác `wipe` của engine/bake.js, job `bake`).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { checkSpec } from '../bake_job.mjs';

const B = createRequire(import.meta.url)('../../engine/bake.js');
const clip = (bake, o = {}) => ({ src: { seq: 'work/frames/%05d.jpg', fps: 30, count: 300 }, in: 1, out: 3, bake, ...o });
const box = (o = {}) => ({ x: 70, y: 5, w: 20, h: 6, ...o });
const vfOf = (bake, o, dims = { w: 1080, h: 1920 }) => { const a = B.ffArgs(B.spec(clip(bake, o)), 'o/%05d.jpg', dims); return a[a.indexOf('-vf') + 1]; };

test('wipe: kẹp vùng, bỏ vùng hỏng, tối đa 8 vùng, chế độ lạ về delogo', () => {
  assert.equal(B.ops({ wipe: { boxes: [] } }), null);
  assert.equal(B.ops({ wipe: { boxes: [{ x: 1, y: 1, w: 0, h: 5 }, null, 'x'] } }), null);
  const o = B.ops({ wipe: { mode: 'zz', boxes: [box({ x: 95, w: 50, h: 500 }), ...Array(10).fill(box())] } });
  assert.equal(o.wipe.mode, 'delogo');
  assert.equal(o.wipe.boxes.length, B.WIPE_MAX);
  assert.deepEqual(o.wipe.boxes[0], { x: 95, y: 5, w: 5, h: 95 }, 'vùng không vượt khung');
  assert.deepEqual(B.wipeBox(box({ t0: 2, t1: 1 })), box(), 't1 ≤ t0: cả đoạn');
  assert.deepEqual(B.wipeBox(box({ t0: -1, t1: 2.555 })), box({ t0: 0, t1: 2.56 }));
});

test('wipe: clip cũ không có wipe giữ hash; thêm / đổi vùng đổi hash', () => {
  const base = { hsl: { hue: 10 } };
  const h0 = B.spec(clip(base)).hash;
  assert.equal(B.spec(clip({ ...base, wipe: { boxes: [] } })).hash, h0, 'wipe rỗng không đổi hash');
  const h1 = B.spec(clip({ ...base, wipe: { boxes: [box()] } })).hash;
  assert.notEqual(h1, h0);
  assert.notEqual(B.spec(clip({ ...base, wipe: { boxes: [box({ x: 71 })] } })).hash, h1);
  assert.notEqual(B.spec(clip({ ...base, wipe: { mode: 'blur', boxes: [box()] } })).hash, h1);
  assert.equal(B.state(clip({ wipe: { boxes: [box()] } })), 'stale');
});

test('wipe: delogo điểm ảnh chẵn trong khung, đứng trước ổn định hình và màu', () => {
  const vf = vfOf({ wipe: { boxes: [box()] }, stab: { strength: 50 }, hsl: { hue: 5 } });
  assert.match(vf, /^delogo=x=756:y=96:w=216:h=116,deshake=/);
  assert.ok(vf.indexOf('delogo') < vf.indexOf('huesaturation'));
  // vùng sát mép: chừa ≥ 2 px để delogo có viền lấp
  const m = /delogo=x=(\d+):y=(\d+):w=(\d+):h=(\d+)/.exec(vfOf({ wipe: { boxes: [{ x: 0, y: 0, w: 100, h: 100 }] } })).slice(1).map(Number);
  assert.deepEqual(m, [2, 2, 1076, 1916]);
  for (const v of m) assert.equal(v % 2, 0);
});

test('wipe: làm mờ = crop + boxblur + overlay, bán kính không vượt nửa vùng', () => {
  const vf = vfOf({ wipe: { mode: 'blur', boxes: [box(), box({ y: 80, h: 2 })] } });
  assert.match(vf, /^split\[wa0\]\[wb0\];\[wb0\]crop=216:116:756:96,boxblur=luma_radius=24:luma_power=3:chroma_radius=12:chroma_power=3\[wc0\];\[wa0\]\[wc0\]overlay=756:96,split\[wa1\]/);
  const lr = +/crop=216:38:756:1536,boxblur=luma_radius=(\d+)/.exec(vf)[1];
  assert.ok(lr * 2 <= 38, 'luma_radius ≤ nửa cạnh ngắn');
  assert.match(vf, /format=yuvj420p$/);
});

test('wipe: t0 / t1 theo giây nguồn → enable theo số khung của đầu vào; ngoài đoạn thì bỏ', () => {
  // clip in 1 → khung n0 = 31; vùng 1.5–2 s → khung nguồn 46–61 → n 15–30
  assert.match(vfOf({ wipe: { boxes: [box({ t0: 1.5, t1: 2 })] } }), /delogo=x=756:y=96:w=216:h=116:enable='between\(n,15,30\)'/);
  assert.doesNotMatch(vfOf({ wipe: { boxes: [box({ t0: 0, t1: 9 })] } }), /enable/, 'phủ cả đoạn: không cần enable');
  assert.equal(vfOf({ wipe: { boxes: [box({ t0: 5, t1: 6 })] } }), 'format=yuvj420p', 'vùng ngoài in–out bị bỏ');
});

test('wipe: thiếu cỡ khung thì báo lỗi thay vì đoán', () => {
  assert.throws(() => vfOf({ wipe: { boxes: [box()] } }, {}, {}), /cỡ khung/);
});

test('trialClip: ~3 s quanh giây nguồn, nằm trong in–out, hash khác clip đầy đủ', () => {
  const c = clip({ wipe: { boxes: [box()] } }, { in: 1, out: 9 });
  assert.deepEqual([B.trialClip(c, 5).in, B.trialClip(c, 5).out], [3.5, 6.5]);
  assert.deepEqual([B.trialClip(c, 1.2).in, B.trialClip(c, 1.2).out], [1, 4]);
  assert.deepEqual([B.trialClip(c, 99).in, B.trialClip(c, 99).out], [6, 9]);
  const short = clip({ wipe: { boxes: [box()] } }, { in: 1, out: 2 });
  assert.deepEqual([B.trialClip(short, 1.5).in, B.trialClip(short, 1.5).out], [1, 2]);
  assert.notEqual(B.spec(B.trialClip(c, 5)).hash, B.spec(c).hash);
  assert.equal(B.trialClip({ src: 'a.jpg' }, 1), null);
});

test('checkSpec của job nhận spec thử 3 giây (đoạn con) và tính lại đúng hash', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-wipe-'));
  try {
    fs.mkdirSync(path.join(dir, 'work/frames'), { recursive: true });
    const sp = B.spec(B.trialClip(clip({ wipe: { boxes: [box()] } }, { in: 1, out: 9 }), 5));
    const got = checkSpec(dir, { seq: sp.seq, fps: sp.fps, n0: sp.n0, n1: sp.n1, ops: sp.ops, hash: sp.hash });
    assert.equal(got.hash, sp.hash);
    assert.deepEqual(got.ops.wipe, sp.ops.wipe);
    assert.equal(B.label(got.ops), 'Xoá 1 vùng');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('Studio: panel nướng gọi mục Xoá chữ / logo; không thêm route, có xác nhận quyền, dùng S.purl', () => {
  const rd = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
  assert.match(rd('../../studio/features/86_bake.js'), /S\.bakeWipe \? S\.bakeWipe\(c\) : ''/);
  const w = rd('../../studio/features/86_wipe.js');
  assert.match(w, /S\.bakeWipe = c =>/);
  assert.match(w, /data-wpok/, 'lần đầu phải tích xác nhận quyền');
  assert.match(w, /S\.api\('\/api\/bake'/, 'thử 3 giây đi qua route nướng có sẵn');
  assert.match(w, /S\.purl/);
  assert.doesNotMatch(w, /watermark/i, 'giao diện không dùng chữ watermark (C54)');
  assert.doesNotMatch(w, /style="/, 'không style="" (token)');
});

test('checkSpec: vw lệch đoạn clip (cắt lại sau khi Áp) không chặn nướng LUT / vùng tay', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-vwstale-'));
  try {
    fs.mkdirSync(path.join(dir, 'work', 'frames'), { recursive: true });
    const old = { seq: 'work/frames/%05d.jpg', fps: 30, n0: 31, n1: 121 }, d = B.vwRange(old), a = B.vwKey({ t1: 'remove' });
    const ops = { wipe: { mode: 'delogo', boxes: [box()], vw: { d, a } } };
    const sp = checkSpec(dir, { seq: old.seq, fps: 30, n0: 61, n1: 121, ops }); // không có .studio/wipe/<d>: vẫn không ném lỗi
    assert.equal(sp.vwStale, true); assert.equal(sp.ops.wipe.vw, undefined); assert.equal(sp.ops.wipe.boxes.length, 1);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('wipe soft: delogo rồi làm mịn nhẹ trong vùng; hash delogo / blur cũ không đổi', () => {
  assert.deepEqual(B.WIPE_MODES, ['delogo', 'soft', 'blur']);
  const vf = vfOf({ wipe: { mode: 'soft', boxes: [box({ t0: 1.5, t1: 2 })] } });
  assert.match(vf, /^delogo=x=756:y=96:w=216:h=116:enable='between\(n,15,30\)',split\[wa0\]\[wb0\];\[wb0\]crop=216:116:756:96,boxblur=luma_radius=3:luma_power=2:chroma_radius=2:chroma_power=2\[wc0\];\[wa0\]\[wc0\]overlay=756:96:enable='between\(n,15,30\)',format=yuvj420p$/);
  // vùng mỏng 4 px: bán kính không vượt nửa cạnh ngắn (boxblur báo lỗi nếu vượt)
  const thin = vfOf({ wipe: { mode: 'soft', boxes: [box({ h: 1 })] } }, undefined, { w: 200, h: 200 }); // 1 % của 200 px → vùng 4 px
  const [lr, cr] = /luma_radius=(\d+):luma_power=2:chroma_radius=(\d+)/.exec(thin).slice(1).map(Number);
  assert.ok(lr * 2 <= 4 && cr * 2 <= 2, `luma ${lr} chroma ${cr}`);
  assert.equal(B.label(B.ops({ wipe: { mode: 'soft', boxes: [box()] } })), 'Xoá 1 vùng (mịn)');
  // chế độ cũ giữ nguyên chuỗi ops → hash cũ (không nướng lại clip đã nướng)
  assert.equal(B.spec(clip({ wipe: { mode: 'delogo', boxes: [box()] } })).hash, B.spec(clip({ wipe: { boxes: [box()] } })).hash);
  assert.notEqual(B.spec(clip({ wipe: { mode: 'soft', boxes: [box()] } })).hash, B.spec(clip({ wipe: { boxes: [box()] } })).hash);
});
