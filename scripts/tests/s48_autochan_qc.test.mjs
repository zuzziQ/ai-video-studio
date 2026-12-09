// S48 M382 — Kênh tự động: điểm QC của video đã xuất hiện trên thẻ kênh và màn Chờ duyệt.
// run: node --test scripts/tests/s48_autochan_qc.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { qcOf, qcSummary } from '../autochan.mjs';
import { readSrc } from './_src.mjs';

const rd = map => ({ read: f => { const k = f.replaceAll(String.fromCharCode(92), '/'); if (!(k in map)) throw new Error('ENOENT'); return map[k]; } });

test('qcOf: đọc score và số lỗi chưa sửa, kẹp 0-100, thiếu thì null', () => {
  const o = rd({ 'p/.studio/qc.json': { score: 87.4, issues: [{ fixed: true }, {}, { fixed: false }] }, 'big/.studio/qc.json': { score: 140 }, 'bad/.studio/qc.json': { score: 'x' } });
  assert.deepEqual(qcOf({ project: 'p' }, o), { score: 87, issues: 2 });
  assert.deepEqual(qcOf({ project: 'big' }, o), { score: 100, issues: 0 });
  assert.equal(qcOf({ project: 'bad' }, o), null);
  assert.equal(qcOf({ project: 'khong-co' }, o), null);
  assert.equal(qcOf({}, o), null);
  assert.equal(qcOf(null, o), null);
});

test('qcSummary: chỉ video chờ duyệt / đã duyệt có điểm; min, avg, n', () => {
  const o = rd({ 'a/.studio/qc.json': { score: 90 }, 'b/.studio/qc.json': { score: 70 }, 'c/.studio/qc.json': { score: 10 } });
  const vs = [{ state: 'review', project: 'a' }, { state: 'approved', project: 'b' }, { state: 'error', project: 'c' }, { state: 'review', project: 'z' }];
  assert.deepEqual(qcSummary(vs, o), { n: 2, min: 70, avg: 80 });
  assert.equal(qcSummary([], o), null);
  assert.equal(qcSummary(undefined, o), null);
});

test('route và UI nối điểm QC', () => {
  const r = readSrc('studio/routes/98_autochan.mjs'), u = readSrc('studio/features/98_autochan.js');
  assert.match(r, /qc: A\.qcSummary\(c\.videos\)/);
  assert.match(r, /qc: A\.qcOf\(v\), job:/);
  assert.match(r, /filter\(v => v\.state === 'review'\)\.map\(v => \(\{ \.\.\.v, qc: A\.qcOf\(v\)/);
  assert.match(u, /c\.qc \? ` · QC /);
  assert.match(u, /QC \$\{v\.qc\.score\}\/100/);
});
