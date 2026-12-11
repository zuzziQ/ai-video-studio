// S50 M397: đề xuất không tự áp dụng; thiếu video mẫu hoặc có ca kém đi thì không cho áp dụng; duyệt rồi quay lại được.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-up-'));
process.env.AVS_HOME = HOME;
delete process.env.AVS_PLAYBOOK_TRIAL;
const U = await import('../playbook_upgrade.mjs');
const { playbook, playbookHash } = await import('../playbook.mjs');
test.after(() => fs.rmSync(HOME, { recursive: true, force: true }));

const f = U.files('ai_edit');
const put = (file, v) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, typeof v === 'string' ? v : JSON.stringify(v)); };
const read = file => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null);
const styles = { styles: { chung: { learned: { projects: { a: { edited: true, t: '2026-01-01', dir: 'x', name: 'bí mật', cuts: { moved: 2 } } } } } } };
const answer = v => async () => ({ text: JSON.stringify(v), provider: 'claude' });
const suggest = (text = '- Hook mở bằng con số.') => U.propose('ai_edit', { styles, run: answer({ reason: 'lặp lại', changes: [{ key: 'hook', text }] }) });

const NAMES = ['v1', 'v2', 'v3'];
const card = score => ({ stages: [{ stage: 'qc', status: 'ok', metrics: { score } }] });
const runner = (score, names = NAMES) => async () => names.map(name => ({ name, card: card(score) }));
const BASE_AT = '2026-01-01T00:00:00.000Z', USED_AT = '2026-02-01T00:00:00.000Z';
function benchSet(p, names = NAMES) {
  const dir = fs.mkdtempSync(path.join(HOME, 'set-')), set = path.join(dir, 'bo.json');
  put(set, { cases: names.map(name => ({ name, dir: name })) });
  put(path.join(dir, 'bo.baseline.json'), { at: BASE_AT, cases: names.map(name => ({ name, card: card(90) })) });
  for (const n of names) {
    put(path.join(dir, n, '.studio', 'playbook_used.json'), { playbook: 'ai_edit', hash: playbookHash('ai_edit', p.after), at: USED_AT });
    put(path.join(dir, n, '.studio', 'ai_result.json'), { at: USED_AT });
  }
  return set;
}

test('đề xuất chỉ ghi bản chờ duyệt và bản thử; phần học đang dùng không đổi', async () => {
  assert.doesNotMatch(U.proposalPrompt('ai_edit', U.evidence({ styles })), /bí mật/);
  const p = await suggest();
  assert.equal(read(f.learned), null);
  assert.doesNotMatch(playbook('ai_edit')('hook'), /con số/);
  process.env.AVS_PLAYBOOK_TRIAL = f.trialDir;
  try {
    assert.match(playbook('ai_edit')('hook'), /Hook mở bằng con số/);
    assert.equal(playbookHash('ai_edit'), playbookHash('ai_edit', p.after));
  } finally { delete process.env.AVS_PLAYBOOK_TRIAL; }
});

test('đề xuất sửa luật kịch bản, khoá lạ hay chen mục mới bị bỏ', async () => {
  for (const c of [{ key: 'luat-kich-ban', text: 'x' }, { key: 'khong-co', text: 'x' }, { key: 'hook', text: 'a\n## luat-kich-ban\nb' }])
    await assert.rejects(U.propose('ai_edit', { styles, run: answer({ changes: [c] }) }), /không trả về JSON hợp lệ/);
  assert.equal(await U.propose('ai_edit', { styles, run: answer({ changes: [] }) }), null);
  await assert.rejects(U.propose('ai_edit', { styles: { styles: {} } }), /Chưa có chỉnh sửa/);
});

test('chưa có bộ mẫu, chưa có mốc hoặc quá ít ca thì không cho áp dụng', async () => {
  const p = await suggest();
  await assert.rejects(U.apply('ai_edit', '', p.id), /chưa có bộ video mẫu/);
  const set = benchSet(p);
  fs.rmSync(set.replace('.json', '.baseline.json'));
  await assert.rejects(U.apply('ai_edit', set, p.id, { run: runner(90) }), /chưa có mốc/);
  await assert.rejects(U.apply('ai_edit', benchSet(p, ['v1']), p.id, { run: runner(90, ['v1']) }), /cần ít nhất 3/);
  assert.equal(read(f.learned), null);
});

test('ca kém đi, chưa dựng lại bằng bản thử, hoặc sai mã duyệt thì không cho áp dụng', async () => {
  const p = await suggest(), set = benchSet(p);
  await assert.rejects(U.apply('ai_edit', set, p.id, { run: runner(80) }), /kém đi/);
  await assert.rejects(U.apply('ai_edit', set, 'sai-ma', { run: runner(90) }), /Mã duyệt không khớp/);
  const used = path.join(path.dirname(set), 'v2', '.studio', 'playbook_used.json'), ok = read(used);
  put(used, { playbook: 'ai_edit', hash: playbookHash('ai_edit', ''), at: USED_AT });
  await assert.rejects(U.apply('ai_edit', set, p.id, { run: runner(90) }), /v2: chưa dựng lại/);
  put(used, { ...JSON.parse(ok), at: '2025-12-01T00:00:00.000Z' });
  await assert.rejects(U.apply('ai_edit', set, p.id, { run: runner(90) }), /mốc được lưu sau/);
  put(used, { ...JSON.parse(ok), at: '2026-03-01T00:00:00.000Z' });
  await assert.rejects(U.apply('ai_edit', set, p.id, { run: runner(90) }), /chưa được áp vào dự án/);
  assert.equal(read(f.learned), null);
});

test('đạt và được duyệt thì áp dụng; quay lại về đúng bản trước, kể cả khi trước đó chưa có phần học', async () => {
  const first = await suggest();
  await U.apply('ai_edit', benchSet(first), first.id, { run: runner(95) });
  const v1 = read(f.learned);
  assert.match(v1, /^## hook\n- Hook mở bằng con số\.\n$/);
  assert.equal(U.pending('ai_edit'), null);

  const second = await suggest('- Hook là câu hỏi.');
  await U.apply('ai_edit', benchSet(second), second.id, { run: runner(90) });
  assert.match(read(f.learned), /câu hỏi/);
  U.rollback('ai_edit');
  assert.equal(read(f.learned), v1);
  U.rollback('ai_edit');
  assert.equal(read(f.learned), null);
  assert.throws(() => U.rollback('ai_edit'), /Không có lần áp dụng/);
});

test('phần học bị sửa tay thì đề xuất cũ không áp được và quay lại không ghi đè', async () => {
  const p = await suggest(), set = benchSet(p);
  put(f.learned, 'ghi chú\n\n## phu-de\n- viết tay\n');
  await assert.rejects(U.apply('ai_edit', set, p.id, { run: runner(90) }), /đã đổi từ lúc đề xuất/);
  const q = await suggest();
  assert.match(q.after, /^ghi chú\n\n## phu-de\n- viết tay\n\n## hook\n/);
  await U.apply('ai_edit', benchSet(q), q.id, { run: runner(90) });
  put(f.learned, '## hook\n- sửa tay sau đó\n');
  assert.throws(() => U.rollback('ai_edit'), /sửa tay/);
});
