// S48 M369 — ảnh nhỏ video trong lưới Kho: route /api/kho/thumb chặn đúng và ô video của 12_workspace dùng nó.
// run: node --test scripts/tests/s48_kho_thumb.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSrc } from './_src.mjs';

const route = readSrc('studio/routes/12_workspace.mjs'), ui = readSrc('studio/features/12_workspace.js');
const block = route.slice(route.indexOf("p === '/api/kho/thumb'"), route.indexOf("if (req.method !== 'POST') return false;"));

test('route /api/kho/thumb: chỉ video, chỉ trong Kho, bỏ đường dẫn ẩn, 404 khi không có', () => {
  assert.match(block, /W\.kindOf\(f\) !== 'video'/);
  assert.match(block, /W\.inWorkspace\(ws, f\)/);
  assert.match(block, /startsWith\('\.'\)/);
  assert.match(block, /videoThumb\(f\)/);
  assert.match(block, /throw fail\('Không có ảnh nhỏ', 404\)/);
  assert.match(route, /import \{ videoThumb(?:, videoStrip)? \} from '\.\.\/\.\.\/scripts\/kho_thumb\.mjs'/);
});

test('lưới Kho: ô video có ảnh nhỏ và rơi về biểu tượng khi ảnh lỗi', () => {
  assert.match(ui, /it\.kind === 'video' \? `<img[^`]*\/api\/kho\/thumb\?/);
  assert.match(ui, /onerror="this\.remove\(\)"/);
  assert.match(ui, /\.kho-t \.pv img \+ \.vplay/);
});
