// S50 M392 · bảng điểm: chưa chạy / kết quả cũ không được tính là đạt.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { HISTORY, cutStage, fullStage, saveScorecard, scorecard, takeStage } from '../scorecard.mjs';
import { qcHash } from '../export_gate.mjs';
import { rmSync } from '../fs_rm.mjs';

function project(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-score-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [name, v] of Object.entries(files)) {
    const f = path.join(dir, name); fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v));
  }
  return dir;
}
const caps = [{ t0: 0, t1: 1, words: [{ w: 'xin' }, { w: 'chào' }] }];
const tl = { scenes: [{ type: 'title_card', _ai: true, t0: 0, t1: 1 }], captions: 'work/captions.json', audio: { sfx: [] } };
const by = card => Object.fromEntries(card.stages.map(s => [s.stage, s]));

test('dự án chưa kiểm gì: không khâu nào đạt', async t => {
  const card = await scorecard(project(t, { 'timeline.json': tl, 'work/captions.json': caps }), { cut: false });
  assert.deepEqual(card.counts, { none: 5 });
});

test('QC đúng bản thì chấm, bản cũ thì stale', async t => {
  const hash = qcHash(tl, caps);
  const dir = project(t, {
    'timeline.json': tl, 'work/captions.json': caps,
    '.studio/qc_quick.json': { hash, fixed: 1, issues: [{ severity: 'high', msg: 'che mặt' }] },
    '.studio/qc.json': { hash: 'cu', score: 100, issues: [], claude: { used: true } },
  });
  const s = by(await scorecard(dir, { cut: false }));
  assert.equal(s.dung.status, 'fail');
  assert.equal(s.qc.status, 'stale');
});

test('đếm chỗ sửa tay so với bản AI giao', async t => {
  const dir = project(t, {
    'timeline.json': { ...tl, scenes: [] }, 'work/captions.json': [{ t0: 0, t1: 1, words: [{ w: 'xin' }, { w: 'chao' }] }],
    '.studio/ai_result.json': { timeline: tl, captions: caps },
  });
  const m = by(await scorecard(dir, { cut: false })).sua_tay.metrics;
  assert.equal(m.blocksRemoved, 1);
  assert.equal(m.wordsFixed, 1);
  assert.equal(m.total, 2);
});

test('take thiếu thì cần xem; cắt ghép không đo được thì không đạt', () => {
  assert.equal(takeStage({ picks: [{ ratio: .9 }, { missing: true }, { skip: true }] }).status, 'warn');
  assert.equal(cutStage({ before: [] }, { files: 2, unread: 1 }).status, 'none');
  assert.equal(cutStage({ before: [] }, { files: 2 }).status, 'ok');
  assert.equal(fullStage({ hash: 'h', score: 90, issues: [], claude: { used: false } }, 'h').status, 'warn');
});

test('--write giữ lịch sử có hạn và không ghi đè file hỏng', t => {
  const dir = project(t, { 'timeline.json': tl });
  for (let k = 0; k <= HISTORY; k++) saveScorecard(dir, { at: String(k) });
  const f = path.join(dir, '.studio/scorecard.json'), h = JSON.parse(fs.readFileSync(f, 'utf8')).history;
  assert.equal(h.length, HISTORY);
  assert.equal(h.at(-1).at, String(HISTORY));
  fs.writeFileSync(f, '{hỏng');
  assert.throws(() => saveScorecard(dir, {}), /hỏng/);
});

test('Dựng theo kịch bản: chấm theo câu, câu khớp yếu hoặc thiếu lời thì cần xem', async t => {
  const sent = o => ({ text: 'a', takes: [{ kind: 'voice' }], take: 0, on: true, ...o });
  const run = async sents => by(await scorecard(project(t, {
    'timeline.json': tl, 'work/captions.json': caps, '.studio/merge/plan.json': { mode: 'script', frames: [{ n: 1, sents }] },
  }), { cut: false })).take;
  assert.equal((await run([sent()])).status, 'ok');
  const bad = await run([sent({ weak: true }), sent({ takes: [], take: -1, on: false })]);
  assert.equal(bad.status, 'warn');
  assert.deepEqual(bad.metrics, { segments: 2, missing: 1, weak: 1 });
});
