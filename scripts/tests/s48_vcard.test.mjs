// S48 M368 — thẻ video dùng chung: lõi thuần (trạng thái, lọc, sắp xếp, gom "không còn", lựa chọn) + chỗ nối ở trang chủ.
// run: node --test scripts/tests/s48_vcard.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { readSrc } from './_src.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const C = createRequire(import.meta.url)(path.join(ROOT, 'studio/features/01_vcard.core.js'));
const read = p => readSrc(path.join(ROOT, p));

const items = [
  { name: 'Cách ăn rau', edited: '2026-12-08T10:00:00Z', dur: 86, aspect: 'v', current: true, exported: true, brand: 'a', kho: '82x Beauty' },
  { name: 'Đồ chơi trẻ em', edited: '2026-12-01T10:00:00Z', dur: 30, aspect: 'h', exported: true, brand: 'b' },
  { name: 'Bản nháp', edited: '2026-12-05T10:00:00Z', dur: 120, aspect: 's', brand: 'a' },
  { name: 'Mất rồi', gone: true, edited: '2026-11-01T10:00:00Z' },
  { name: 'Chưa có giờ' },
];

test('statusOf: state thắng cờ; gone > current > exported > open > draft', () => {
  assert.equal(C.statusOf({ state: 'review', gone: true }), 'review');
  assert.equal(C.statusOf({ gone: true, current: true }), 'gone');
  assert.equal(C.statusOf({ current: true, exported: true }), 'edit');
  assert.equal(C.statusOf({ exported: true, open: true }), 'done');
  assert.equal(C.statusOf({ open: true }), 'edit');
  assert.equal(C.statusOf({}), 'draft');
  assert.equal(C.statusOf({ state: 'lạ' }), 'draft');
  assert.deepEqual(C.statusInfo({ exported: true }), { id: 'done', label: 'Đã xuất', tone: 'ok' });
});

test('ratioOf: dọc 9/16, vuông 1/1, còn lại ngang', () => {
  assert.equal(C.ratioOf({ aspect: 'v' }), '9 / 16'); assert.equal(C.ratioOf({ aspect: 's' }), '1 / 1');
  assert.equal(C.ratioOf({ aspect: 'h' }), '16 / 9'); assert.equal(C.ratioOf({}), '16 / 9'); assert.equal(C.ratioOf(null), '16 / 9');
});

test('counts: chỉ trạng thái có mục, thứ tự cố định', () => {
  assert.deepEqual(C.counts(items).map(c => [c.id, c.n]), [['edit', 1], ['draft', 2], ['done', 1], ['gone', 1]]);
  assert.deepEqual(C.counts([]), []);
});

test('filter: không dấu, mọi từ, trạng thái, thương hiệu', () => {
  assert.deepEqual(C.filter(items, { q: 'do choi' }).map(i => i.name), ['Đồ chơi trẻ em']);
  assert.deepEqual(C.filter(items, { q: 'tre em choi' }).map(i => i.name), ['Đồ chơi trẻ em']);
  assert.deepEqual(C.filter(items, { q: '82x' }).map(i => i.name), ['Cách ăn rau']);
  assert.deepEqual(C.filter(items, { status: 'done' }).map(i => i.name), ['Đồ chơi trẻ em']);
  assert.deepEqual(C.filter(items, { brand: 'a' }).map(i => i.name), ['Cách ăn rau', 'Bản nháp']);
  assert.equal(C.filter(items, {}).length, items.length);
});

test('sort: mới sửa / cũ nhất / tên / dài nhất, mục không giờ xuống cuối, không đổi mảng gốc', () => {
  const names = k => C.sort(items, k).map(i => i.name);
  assert.deepEqual(names('recent'), ['Cách ăn rau', 'Bản nháp', 'Đồ chơi trẻ em', 'Mất rồi', 'Chưa có giờ']);
  assert.deepEqual(names('oldest'), ['Mất rồi', 'Đồ chơi trẻ em', 'Bản nháp', 'Cách ăn rau', 'Chưa có giờ']);
  assert.deepEqual(names('name'), ['Bản nháp', 'Cách ăn rau', 'Chưa có giờ', 'Đồ chơi trẻ em', 'Mất rồi']);
  assert.deepEqual(names('dur').slice(0, 3), ['Bản nháp', 'Cách ăn rau', 'Đồ chơi trẻ em']);
  assert.deepEqual(names('lạ'), names('recent'));
  assert.equal(items[0].name, 'Cách ăn rau');
});

test('partition: mục không còn tách riêng', () => {
  const { live, gone } = C.partition(items);
  assert.equal(live.length, 4); assert.deepEqual(gone.map(i => i.name), ['Mất rồi']);
});

test('prefs: giá trị lạ về mặc định, JSON hỏng không ném lỗi', () => {
  assert.deepEqual(C.prefs(null), { sort: 'recent', view: 'grid', status: '*' });
  assert.deepEqual(C.prefs('{không phải json'), { sort: 'recent', view: 'grid', status: '*' });
  assert.deepEqual(C.prefs('{"sort":"name","view":"list","status":"done"}'), { sort: 'name', view: 'list', status: 'done' });
  assert.deepEqual(C.prefs({ sort: 'x', view: 'y', status: 'z' }, { view: 'list' }), { sort: 'recent', view: 'list', status: '*' });
});

test('fmtDur', () => {
  assert.equal(C.fmtDur(83), '1:23'); assert.equal(C.fmtDur(3725), '1:02:05'); assert.equal(C.fmtDur(0), ''); assert.equal(C.fmtDur('x'), '');
});

test('trang chủ dùng thẻ chung, không còn bộ lọc / thẻ cũ', () => {
  const o = read('studio/features/02_onboarding.js');
  assert.match(o, /Studio\.vcard\.mount\(HOME\.querySelector\('#onb-rec'\)/);
  assert.match(o, /Studio\.vcard\.card\(/);
  assert.doesNotMatch(o, /function filterRec|#onb-home \.pc /);
  const v = read('studio/features/01_vcard.js');
  for (const cls of ['pcw', 'pc', 'th', 'nm', 'mt', 'pm']) assert.ok(new RegExp(`class="${cls}[" $]`).test(v), cls);
});
