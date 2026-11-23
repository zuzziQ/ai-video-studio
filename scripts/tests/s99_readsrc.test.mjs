// Test đọc file của repo phải qua readSrc (_src.mjs) để không đỏ khi bản làm việc trên Windows thành CRLF
// (bài học dev-memory ai-video-studio-068 / 081: script Python, subagent ghi lại file nguồn bằng CRLF).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readSrc, ROOT } from './_src.mjs';

const HERE = path.join(ROOT, 'scripts', 'tests');
// đối số trỏ vào repo: path.join/resolve từ hằng gốc, hoặc new URL('../...', import.meta.url)
const ROOTED = /readFileSync\(\s*(?:path\.(?:join|resolve)\(\s*(?:ROOT|SKILL|root|REPO|TPL_DIR|ENGINE|STUDIO|SCRIPTS|HERE|import\.meta\.dirname)\b|new URL\(\s*['"`]\.\.\/)/;
const UTF8 = /['"]utf-?8['"]/;

test('readSrc trả LF dù file là CRLF; nhận đường dẫn tương đối gốc repo, tuyệt đối và URL', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'readsrc-'));
  try {
    const f = path.join(d, 'a.js');
    fs.writeFileSync(f, 'function a() {\r\n  return 1;\r\n}\r\n');
    assert.equal(readSrc(f), 'function a() {\n  return 1;\n}\n');
    assert.equal(readSrc(new URL('file:///' + f.replace(/\\/g, '/'))), 'function a() {\n  return 1;\n}\n');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
  assert.ok(readSrc('scripts/tests/_src.mjs').includes('export function readSrc'));
  assert.ok(!readSrc('scripts/tests/_src.mjs').includes('\r'));
});

test('không test nào đọc file của repo bằng fs.readFileSync(..., "utf8") trực tiếp: dùng readSrc', () => {
  const bad = [];
  for (const f of fs.readdirSync(HERE).filter(n => n.endsWith('.mjs') && n !== '_src.mjs' && n !== 's99_readsrc.test.mjs')) {
    fs.readFileSync(path.join(HERE, f), 'utf8').split('\n').forEach((l, i) => {
      if (ROOTED.test(l) && UTF8.test(l)) bad.push(`${f}:${i + 1}`);
    });
  }
  assert.deepEqual(bad, [], 'đổi sang readSrc(<đường dẫn>) từ ./_src.mjs');
});
