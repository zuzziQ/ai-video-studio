// S38 M255: Style Lab clone nhận khoảng giây, link video, ảnh sản phẩm (scripts/style_segment.mjs, references/style-lab.md mục 1)
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseTime, parseRange, isUrl, segmentArgs, ytdlpArgs, ytdlpStale, productList, prepareSource } from '../style_segment.mjs';
import { productPrompt } from '../style_lab.mjs';

test('parseTime: giây, mm:ss, h:mm:ss, dấu phẩy, hậu tố s', () => {
  assert.equal(parseTime('13'), 13); assert.equal(parseTime('13.5'), 13.5); assert.equal(parseTime('13,5'), 13.5);
  assert.equal(parseTime('0:13'), 13); assert.equal(parseTime('1:02:03'), 3723); assert.equal(parseTime('25s'), 25);
  assert.equal(parseTime(''), null); assert.equal(parseTime(undefined), null); assert.equal(parseTime(7), 7);
  for (const bad of ['abc', '-3', '1:2:3:4', '13..5']) assert.ok(Number.isNaN(parseTime(bad)), bad);
});

test('parseRange: hợp lệ, thiếu một đầu, lỗi rõ ràng, kẹp theo độ dài', () => {
  assert.equal(parseRange('', ''), null);
  assert.deepEqual(parseRange('13', '25'), { from: 13, to: 25 });
  assert.deepEqual(parseRange('0:13', '0:25'), { from: 13, to: 25 });
  assert.deepEqual(parseRange(null, '10'), { from: 0, to: 10 });
  assert.deepEqual(parseRange('5', ''), { from: 5, to: null });
  assert.deepEqual(parseRange('13', '99', 30), { from: 13, to: 30 });
  assert.throws(() => parseRange('25', '13'), /phải lớn hơn/);
  assert.throws(() => parseRange('13', '13.5'), /ít nhất 1 giây/);
  assert.throws(() => parseRange('x', '5'), /Từ giây/);
  assert.throws(() => parseRange('40', '50', 30), /vượt độ dài/);
});

test('isUrl chỉ nhận http(s)', () => {
  assert.ok(isUrl('https://www.youtube.com/watch?v=079lIjh2YjY'));
  assert.ok(isUrl('http://youtu.be/079lIjh2YjY'));
  for (const s of ['C:/video.mp4', '~/Downloads/a.mp4', 'ftp://x.y/a', 'https://', '--exec=x']) assert.ok(!isUrl(s), s);
});

test('segmentArgs: seek trước -i, -t = độ dài đoạn, mã hoá lại, âm thanh tuỳ chọn', () => {
  const a = segmentArgs('in.mp4', { from: 13, to: 25 }, 'out.mp4');
  assert.ok(a.indexOf('-ss') < a.indexOf('-i'));
  assert.equal(a[a.indexOf('-ss') + 1], '13'); assert.equal(a[a.indexOf('-t') + 1], '12');
  assert.ok(a.includes('0:a:0?')); assert.equal(a.at(-1), 'out.mp4');
  const b = segmentArgs('in.mp4', { from: 0, to: null }, 'o.mp4');
  assert.ok(!b.includes('-ss') && !b.includes('-t'));
});

test('ytdlpArgs: link đứng sau "--" (không bị hiểu là tuỳ chọn), không tải cả playlist', () => {
  const a = ytdlpArgs('https://youtu.be/x', '/w/source');
  assert.equal(a.at(-2), '--'); assert.equal(a.at(-1), 'https://youtu.be/x'); assert.ok(a.includes('--no-playlist'));
  const j = a.indexOf('--js-runtimes'); assert.ok(j > 0 && a[j + 1].startsWith('node:'), 'chỉ rõ node để giải challenge của YouTube');
});

test('ytdlpStale: bản quá 90 ngày là cũ, chuỗi lạ thì không báo', () => {
  const now = Date.UTC(2026, 10, 23);
  assert.equal(ytdlpStale('2026.03.17', now), true);
  assert.equal(ytdlpStale('2026.10.26', now), false);
  assert.equal(ytdlpStale('nightly', now), false);
});

test('productList tối đa 3 ảnh; productPrompt dặn tham số image + ctx.opts.products', () => {
  assert.deepEqual(productList('a.png, b.png,,c.png,d.png'), ['a.png', 'b.png', 'c.png']);
  assert.equal(productPrompt([], 'clone'), '');
  const p = productPrompt(['product_1.png'], 'clone');
  assert.match(p, /product_1\.png/); assert.match(p, /media\(s\.image, t\)/); assert.match(p, /ctx\.opts && ctx\.opts\.products/);
});

let ffmpeg = true; try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { ffmpeg = false; }
test('prepareSource cắt đúng độ dài đoạn (ffmpeg thật)', { skip: !ffmpeg && 'không có ffmpeg' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-seg-'));
  try {
    const src = path.join(dir, 'src.mp4');
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=160x90:rate=10:duration=8', '-pix_fmt', 'yuv420p', src]);
    const r = prepareSource(src, dir, { from: '2', to: '5' });
    assert.deepEqual(r.segment, { from: 2, to: 5, dur: 3 });
    const d = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', r.file], { encoding: 'utf8' });
    assert.ok(Math.abs(d - 3) < 0.25, 'độ dài ' + d);
    assert.throws(() => prepareSource(src, dir, { from: '9', to: '12' }), /vượt độ dài/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
