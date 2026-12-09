// S48 M384 — rê chuột lướt khung trên thẻ video: dải khung của Kho (videoStrip) + vcard.
// run: node --test scripts/tests/s48_hover_scrub.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { stripFilter, videoStrip, STRIP_N } from '../kho_thumb.mjs';
import { readSrc } from './_src.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kho-strip-'));

test('stripFilter: STRIP_N khung đều theo thời lượng, tile một hàng', () => {
  assert.equal(STRIP_N, 8);
  assert.equal(stripFilter(16), 'fps=0.50000,scale=160:-2,tile=8x1');
  assert.equal(stripFilter(0), 'fps=16.00000,scale=160:-2,tile=8x1'); // thời lượng tối thiểu 0,5 s
});

test('videoStrip: ffmpeg một lần rồi cache; lỗi thì ghi .none và không thử lại; không video thì null', async () => {
  const f = path.join(tmp, 'a.mp4'); fs.writeFileSync(f, 'x');
  const dir = path.join(tmp, 'c'); let n = 0, args = null;
  const ok = async a => { n++; args = a; fs.writeFileSync(a[a.length - 1], 'jpgdata'); return true; };
  const p1 = await videoStrip(f, 10, { dir, ffmpeg: ok }), p2 = await videoStrip(f, 10, { dir, ffmpeg: ok });
  assert.ok(p1.endsWith('.strip.jpg') && fs.existsSync(p1)); assert.equal(p2, p1); assert.equal(n, 1);
  assert.ok(args.includes('-an') && args.includes(stripFilter(10)));
  const g = path.join(tmp, 'b.mp4'); fs.writeFileSync(g, 'y'); let m = 0;
  const bad = async () => { m++; return false; };
  assert.equal(await videoStrip(g, 10, { dir, ffmpeg: bad }), null);
  assert.equal(await videoStrip(g, 10, { dir, ffmpeg: bad }), null); assert.equal(m, 1);
  assert.equal(await videoStrip(path.join(tmp, 'x.txt'), 10, { dir, ffmpeg: ok }), null);
  assert.equal(await videoStrip(f, 0, { dir, ffmpeg: ok }), null);
});

test('route /api/kho/strip: chỉ video trong Kho, bỏ đường dẫn ẩn, cần thời lượng', () => {
  const r = readSrc('studio/routes/12_workspace.mjs');
  const b = r.slice(r.indexOf("p === '/api/kho/strip'"), r.indexOf("p === '/api/kho/meta'"));
  assert.match(b, /W\.kindOf\(f\) !== 'video'/);
  assert.match(b, /W\.inWorkspace\(ws, f\)/);
  assert.match(b, /startsWith\('\.'\)/);
  assert.match(b, /videoStrip\(f, m\.dur\)/);
  assert.match(b, /throw fail\('Không có dải khung', 404\)/);
});

test('vcard: data-strip, lướt theo vị trí chuột, ẩn khi rời; Kho truyền strip', () => {
  const v = readSrc('studio/features/01_vcard.js'), k = readSrc('studio/features/12_workspace.js');
  assert.match(v, /\$\{o\.strip \? ` data-strip="\$\{esc\(o\.strip\)\}"` : ''\}/);
  assert.match(v, /const STRIP_N = 8;/);
  assert.match(v, /Math\.floor\(\(e\.clientX - r\.left\) \/ r\.width \* STRIP_N\)/);
  assert.match(v, /background-size: 800% 100%/);
  assert.match(v, /document\.addEventListener\('mouseout'/);
  assert.match(k, /strip: avsUrl\('\/api\/kho\/strip\?'/);
});
