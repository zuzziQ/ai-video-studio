// S41 M270: thả nhiều video → /api/new nhận files[]; newProject không chép lời (transcribe.py), không cắt theo lời, không tạo phụ đề
// (captions.py); video chính giữ nguyên cả clip trên track, các video còn lại vào media/ kèm khung 30 fps cho Ghép cảnh quay.
// Chạy: node --test scripts/tests/s41_m270.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { newProject, moreVideos, mediaName } from '../new_project.mjs';
import { readSrc } from './_src.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'avs-m270-'));
const vid = (d, n) => { const f = path.join(d, n); fs.writeFileSync(f, 'x'); return f; };

test('moreVideos: bỏ video chính và bản trùng, chặn đuôi lạ / thiếu tệp / danh sách sai', () => {
  const d = tmp(), a = vid(d, 'a.mp4'), b = vid(d, 'b.MOV'), c = vid(d, 'c.txt');
  assert.equal(moreVideos(undefined, a), null);
  assert.equal(moreVideos([a], a), null, 'chỉ có video chính: luồng một video như cũ');
  assert.deepEqual(moreVideos([a, b, b], a), [b]);
  assert.throws(() => moreVideos([a, c], a), /Không phải video/);
  assert.throws(() => moreVideos([a, path.join(d, 'x.mp4')], a), /không thấy video/);
  assert.throws(() => moreVideos('a.mp4', a), /không hợp lệ/);
  assert.throws(() => moreVideos([a, 3], a), /không hợp lệ/);
  assert.throws(() => moreVideos(Array(61).fill(b), a), /tối đa 60/);
  const old = process.env.AVS_HOME; process.env.AVS_HOME = d; // thư mục cấu hình (token): không lấy video từ đó
  try { assert.throws(() => moreVideos([a, b], a), /Không lấy video từ/); } finally { if (old == null) delete process.env.AVS_HOME; else process.env.AVS_HOME = old; }
});

test('mediaName: như /api/upload, trùng tên thì thêm (2)', () => {
  const t = new Set();
  assert.equal(mediaName('/x/Duy 1.mp4', t), 'Duy 1.mp4');
  assert.equal(mediaName('/y/Duy 1.mp4', t), 'Duy 1 (2).mp4');
  assert.equal(mediaName('/y/a#b.mp4', t), 'a_b.mp4');
});

test('newProject nhiều video: không transcribe / captions, phụ đề tắt, video còn lại vào media/ có khung', async () => {
  const src = tmp(), d = path.join(tmp(), 'proj');
  const files = [vid(src, 'v1.mp4'), vid(src, 'v2.mp4'), vid(src, 'v3.mov')];
  const calls = [];
  const run = async (cmd, argv) => {
    calls.push([cmd, ...argv].join(' '));
    const out = argv[argv.length - 1];
    if (cmd === 'ffmpeg' && /%05d\.jpg$/.test(out)) for (let i = 1; i <= 30; i++) fs.writeFileSync(out.replace('%05d', String(i).padStart(5, '0')), '');
    if (argv.some(a => /cut\.py$/.test(a))) fs.writeFileSync(path.join(d, 'work/words.json'), '[]');
  };
  const out = await newProject({ video: files[0], files, dir: d, manual: true, kho: false }, { run });
  assert.equal(out, d);
  assert.ok(!calls.some(c => /transcribe\.py|captions\.py/.test(c)), 'không chép lời, không tạo phụ đề lúc tạo');
  const cut = calls.find(c => /cut\.py/.test(c));
  assert.match(cut, /--keep/, 'giữ nguyên cả clip video chính');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(d, 'work/words_raw.json'), 'utf8')), []);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(d, 'work/captions.json'), 'utf8')), []);
  const tl = JSON.parse(fs.readFileSync(path.join(d, 'timeline.json'), 'utf8'));
  assert.equal(tl.caption_style, 'none');
  assert.equal(tl.caption_prev, 'slate');
  assert.equal(tl._starter.manual, true);
  assert.equal(tl._starter.takes, 3);
  assert.deepEqual(tl.audio.music, []);
  for (const n of ['v2', 'v3']) {
    assert.ok(fs.existsSync(path.join(d, 'media', n + (n === 'v3' ? '.mov' : '.mp4'))), `${n} vào media/`);
    assert.equal(fs.readdirSync(path.join(d, `media/${n}_frames`)).filter(f => f.endsWith('.jpg')).length, 30);
  }
  assert.ok(!fs.existsSync(path.join(d, 'media', 'v1.mp4')), 'video chính không lặp trong media/');
});

test('trang chủ: hộp Dự án mới chép đủ N video rồi gửi files[], không còn cất IndexedDB', () => {
  const s = readSrc(new URL('../../studio/features/02_onboarding.js', import.meta.url));
  const cp = s.slice(s.indexOf('async function createProj()'), s.indexOf('// ---------- S41 M265: Thương hiệu mới'));
  assert.match(cp, /files: paths/);
  assert.doesNotMatch(cp, /mergeTakes\.pend/);
  assert.match(s, /const my = NP, all = \[file, \.\.\.more\]/);
  assert.match(s, /my\.paths\.push\(r\.path\); next\(i \+ 1/);
});

test('bước Nguồn: dự án nhiều video chưa ghép không mời chép lời riêng video đầu', () => {
  const s = readSrc(new URL('../../studio/features/01_workflow.js', import.meta.url));
  assert.match(s, /const takes = \(TL\._starter\?\.takes \|\| 0\) > 1 && \(TL\.clips \|\| \[\]\)\.filter\(c => !c\.hidden\)\.length <= 1;/);
  assert.match(s, /\$\{cap \|\| mute \|\| takes \|\| !S\.ctaTranscribe \? '' : S\.ctaTranscribe\(''\)\}/);
});
