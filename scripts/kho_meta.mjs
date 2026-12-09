// S48 M376: thông tin phụ của video trong Kho cho thẻ video: thời lượng, khổ, số dự án đã dùng.
//   aspectOf(w, h)        → 'v' (dọc) | 's' (vuông) | 'h' (ngang) | ''   (hàm thuần; cùng quy ước với VCardCore.ratioOf)
//   usageMap(ws)          → Map(rel viết thường → số dự án trong <Kho>/Du an/* có source.json trỏ tới file đó)
//   videoMeta(abs, o)     → Promise<{ w, h, dur, aspect } | null>  ffprobe một lần, lưu cache theo thumbKey ($AVS_HOME/cache/kho_meta)
// Không ghi gì vào thư mục Kho. ffprobe lỗi / thiếu → null (không lưu, lần sau thử lại).
import fs from 'node:fs';
import path from 'node:path';
import { AVS_HOME } from './profile.mjs';
import { thumbKey, VIDEO } from './kho_thumb.mjs';
import { probe } from './exports_log.mjs';
import * as W from './workspace.mjs';

export const META_DIR = path.join(AVS_HOME, 'cache', 'kho_meta');

export function aspectOf(w, h) {
  w = +w; h = +h;
  if (!(w > 0 && h > 0)) return '';
  const r = w / h;
  return r < 0.9 ? 'v' : r > 1.1 ? 'h' : 's';
}

export function usageMap(ws) {
  const out = new Map();
  let dir; try { dir = W.sub(ws, 'projects'); } catch { return out; }
  let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    if (!e.isDirectory() || e.name.startsWith('.')) continue;
    const src = W.readSource(path.join(dir, e.name));
    const rel = typeof src?.video === 'string' ? src.video.replace(/[\\]/g, '/').toLowerCase() : '';
    if (rel) out.set(rel, (out.get(rel) || 0) + 1);
  }
  return out;
}

const pending = new Map();
export function videoMeta(abs, { dir = META_DIR, probeFn = probe } = {}) {
  if (!VIDEO.test(abs)) return Promise.resolve(null);
  let st; try { st = fs.statSync(abs); } catch { return Promise.resolve(null); }
  if (!st.isFile()) return Promise.resolve(null);
  const k = thumbKey(abs, st), f = path.join(dir, k + '.json');
  try { return Promise.resolve(JSON.parse(fs.readFileSync(f, 'utf8'))); } catch { /* chưa có cache */ }
  if (pending.has(k)) return pending.get(k);
  const job = Promise.resolve(probeFn(abs)).then(p => {
    if (!p || !p.dur) return null;
    const m = { w: p.w, h: p.h, dur: p.dur, aspect: aspectOf(p.w, p.h) };
    try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f, JSON.stringify(m)); } catch { /* cache không ghi được */ }
    return m;
  }).finally(() => pending.delete(k));
  pending.set(k, job);
  return job;
}
