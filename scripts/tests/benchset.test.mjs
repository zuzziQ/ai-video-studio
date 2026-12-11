// S50 M393 · so bộ mẫu: mất số đo, ca lỗi, ca bị rút đều là kém đi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compareCard, compareSet } from '../benchset.mjs';

const card = (...stages) => ({ stages });
const qc = (status, metrics) => ({ stage: 'qc', status, metrics });

test('điểm QC giảm là kém, số lỗi giảm là tốt hơn', () => {
  const r = compareCard(card(qc('warn', { score: 90, issues: 3, high: 0 })), card(qc('warn', { score: 80, issues: 1, high: 0 })));
  assert.equal(r.worse.length, 1);
  assert.match(r.worse[0], /score 90 → 80/);
  assert.equal(r.better.length, 1);
});

test('mốc có số đo mà lần này cũ hoặc không có là kém; mốc không có số đo thì bỏ qua', () => {
  assert.equal(compareCard(card(qc('ok', {})), card(qc('stale', {}))).worse.length, 1);
  assert.deepEqual(compareCard(card(qc('none', {})), card(qc('fail', { issues: 9 }))), { worse: [], better: [] });
});

test('ca lỗi và ca bị rút khỏi bộ đều kém đi', () => {
  const rows = compareSet({ cases: [{ name: 'a', card: card() }, { name: 'b', card: card() }] }, [{ name: 'a', error: 'mất timeline' }, { name: 'c', card: card() }]);
  assert.deepEqual(rows.map(r => [r.name, r.worse.length, !!r.fresh]), [['a', 1, false], ['c', 0, true], ['b', 1, false]]);
});
