// S48 M376 — Kho: thời lượng, khổ, nhãn Chưa dùng / Đã dùng, lưới video dùng thẻ chung.
// run: node --test scripts/tests/s48_kho_meta.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { readSrc } from './_src.mjs';
import { aspectOf, usageMap, videoMeta } from '../kho_meta.mjs';

const C = createRequire(import.meta.url)('../../studio/features/01_vcard.core.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kho-meta-'));

test('aspectOf: dọc / vuông / ngang / không rõ', () => {
  assert.equal(aspectOf(1080, 1920), 'v');
  assert.equal(aspectOf(1080, 1080), 's');
  assert.equal(aspectOf(1920, 1080), 'h');
  assert.equal(aspectOf(1080, 1000), 's');
  assert.equal(aspectOf(0, 1080), '');
  assert.equal(aspectOf(null, null), '');
});

test('usageMap: đếm dự án trong Du an/* theo source.json.video, không phân biệt hoa thường', () => {
  const root = path.join(tmp, 'kho'), pj = path.join(root, 'Du an');
  for (const [n, v] of [['a', 'Nguon/Clip1.mp4'], ['b', 'nguon\\clip1.mp4'], ['c', 'Nguon/khac.mp4'], ['d', null]]) {
    fs.mkdirSync(path.join(pj, n), { recursive: true });
    fs.writeFileSync(path.join(pj, n, 'source.json'), JSON.stringify({ version: 1, video: v }));
  }
  fs.mkdirSync(path.join(pj, 'e'), { recursive: true }); // không có source.json
  const m = usageMap({ root, brand: '', exists: true });
  assert.equal(m.get('nguon/clip1.mp4'), 2);
  assert.equal(m.get('nguon/khac.mp4'), 1);
  assert.equal(m.size, 2);
  assert.equal(usageMap({ root: path.join(tmp, 'khong-co'), brand: '', exists: false }).size, 0);
});

test('videoMeta: probe một lần, lưu cache, probe lỗi thì không lưu', async () => {
  const f = path.join(tmp, 'v.mp4'); fs.writeFileSync(f, 'x');
  const dir = path.join(tmp, 'cache'); let n = 0;
  const probeFn = async () => { n++; return { w: 1080, h: 1920, dur: 12.5 }; };
  const a = await videoMeta(f, { dir, probeFn }), b = await videoMeta(f, { dir, probeFn });
  assert.deepEqual(a, { w: 1080, h: 1920, dur: 12.5, aspect: 'v' });
  assert.deepEqual(b, a); assert.equal(n, 1);
  const g = path.join(tmp, 'w.mp4'); fs.writeFileSync(g, 'y');
  assert.equal(await videoMeta(g, { dir, probeFn: async () => null }), null);
  assert.equal(await videoMeta(path.join(tmp, 'a.txt'), { dir, probeFn }), null);
  assert.equal(await videoMeta(path.join(tmp, 'thieu.mp4'), { dir, probeFn }), null);
});

test('VCardCore: trạng thái unused / used có nhãn và chip theo thứ tự', () => {
  assert.equal(C.statusInfo({ state: 'unused' }).label, 'Chưa dùng');
  assert.equal(C.statusInfo({ state: 'used' }).tone, 'ok');
  assert.deepEqual(C.counts([{ state: 'used' }, { state: 'unused' }, { state: 'unused' }]).map(c => [c.id, c.n]), [['unused', 2], ['used', 1]]);
});

test('route /api/kho/meta: chỉ video trong Kho, bỏ đường dẫn ẩn; danh sách gắn used cho video', () => {
  const route = readSrc('studio/routes/12_workspace.mjs');
  const b = route.slice(route.indexOf("p === '/api/kho/meta'"), route.indexOf("if (req.method !== 'POST') return false;"));
  assert.match(b, /W\.kindOf\(f\) !== 'video'/);
  assert.match(b, /W\.inWorkspace\(ws, f\)/);
  assert.match(b, /startsWith\('\.'\)/);
  assert.match(b, /videoMeta\(f\)/);
  assert.match(route, /it\.kind === 'video'\) it\.used = used\.get\(it\.rel\.toLowerCase\(\)\) \|\| 0/);
});

test('lưới Kho: nhóm video dùng Studio.vcard.card, nhãn Chưa dùng / Đã dùng, meta nạp lười', () => {
  const ui = readSrc('studio/features/12_workspace.js'), card = readSrc('studio/features/01_vcard.js');
  assert.match(ui, /S\.vcard\.card\(vitem\(it\), \{ menu: false/);
  assert.match(ui, /state: it\.used \? 'used' : 'unused'/);
  assert.match(ui, /\/api\/kho\/meta\?/);
  assert.match(ui, /const gen = \+\+metaGen/);
  assert.match(card, /const lbl = it\.label \|\|/);
});
