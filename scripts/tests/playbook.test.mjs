// S50 M395: luật nghề nằm ở playbook, prompt ghép ra phải y như trước khi tách.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prompts } from './fixtures/ai_edit_prompt/cases.mjs';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'ai_edit_prompt');
process.env.AVS_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-pb-')); // phần học của máy này không được lọt vào mẫu so

test('prompt của ai_edit.mjs giống hệt mẫu chụp trước khi tách playbook', async () => {
  const got = await prompts(await import('../ai_edit.mjs'));
  for (const [name, p] of Object.entries(got)) {
    const file = path.join(DIR, name + '.txt');
    if (process.env.UPDATE_GOLDEN) fs.writeFileSync(file, p);
    assert.equal(p, fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'), name);
  }
});

test('phần học ở $AVS_HOME/playbooks được nối sau mục cùng khoá, không đụng mục khác', async () => {
  const { playbook } = await import('../playbook.mjs');
  const base = playbook('ai_edit')('hook');
  const dir = path.join(process.env.AVS_HOME, 'playbooks');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'ai_edit.md'), 'ghi chú đầu file\r\n\r\n## hook\r\n- Hook mở bằng con số {{giữ nguyên}}.\r\n');
  try {
    const rule = playbook('ai_edit');
    assert.equal(rule('hook'), `${base}\n- Hook mở bằng con số {{giữ nguyên}}.`);
    assert.doesNotMatch(rule('phu-de'), /con số|ghi chú/);
    const { co_ban } = await prompts(await import('../ai_edit.mjs'));
    assert.ok(co_ban.includes(`${base}\n- Hook mở bằng con số {{giữ nguyên}}.\n4. Đặt`));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('thiếu mục hoặc thiếu biến thì báo lỗi, không gửi prompt hổng', async () => {
  const { playbook } = await import('../playbook.mjs');
  assert.throws(() => playbook('ai_edit')('khong-co'), /thiếu mục/);
  assert.throws(() => playbook('ai_edit')('dat-canh', { canh_min: 5 }), /thiếu biến \{\{canh_max\}\}/);
});
