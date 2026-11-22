// S31 M223: nạp bộ chuyển module → nhóm element cho Node (AI dựng giúp scripts/ai_edit.mjs, Tự động scripts/autopilot.mjs):
// engine/explode.js cùng mọi bộ chuyển thêm ở engine/explode/*.js (mỗi file tự X.add vào cùng module đã nạp). Thư mục chưa có
// hay một file lỗi thì bỏ qua file đó (giữ module như cũ cho loại của nó). Trình duyệt nạp bằng thẻ <script> ở studio/index.html.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ENGINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'engine');
const req = createRequire(import.meta.url);

export function loadExplode(dir = path.join(ENGINE, 'explode')) {
  const X = req(path.join(ENGINE, 'explode.js'));
  let files = [];
  try { files = fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort(); } catch { /* chưa có bộ chuyển thêm */ }
  for (const f of files) try { req(path.join(dir, f)); } catch (e) { console.warn(`[explode] bỏ qua ${f}: ${e.message.slice(0, 120)}`); }
  return X;
}
export const EXPLODE = loadExplode();
