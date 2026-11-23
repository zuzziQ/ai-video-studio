// S40 M262 · Xuất gói After Effects / Premiere qua job nền `export_ae` của scripts/queue.mjs (scripts/export_ae_job.mjs;
// feature studio/features/87_export_ae.js trong hộp Xuất). Gói ở <dự án>/out/<slug>_ae/; không ghi .aep/.prproj (C53).
//   GET  /api/export-ae                       → { job, pack }  job: việc `export_ae` mới nhất của dự án; pack: readPack() hoặc null
//   POST /api/export-ae { ae, premiere, bake } → { ok, item }  (việc của dự án đang chờ / chạy thì trả việc đó, không xếp thêm)
//   POST /api/export-ae/open                  → { ok }        mở thư mục gói trong Explorer / Finder
// Huỷ: POST /api/autopilot/item { id, action: 'cancel' } như mọi việc của hàng đợi (runner giết cả cây: Chrome, ffmpeg).
// Không nhận đường dẫn từ client: dự án là dự án đang mở, thư mục gói tính từ đó.
import fs from 'node:fs';
import path from 'node:path';
import { addItem, loadQueue } from '../../scripts/queue.mjs';
import { normOpts, packDir, readPack } from '../../scripts/export_ae_job.mjs';
import { openPath } from '../../scripts/platform.mjs';

const same = (a, b) => path.resolve(String(a || '')).toLowerCase() === path.resolve(String(b || '')).toLowerCase();
export function lastJob(dir) {
  try { return loadQueue().items.filter(x => x.kind === 'export_ae' && same(x.input, dir)).pop() || null; } catch { return null; }
}
export const jobOf = j => j && { id: j.id, state: j.state, step: j.step, progress: j.progress, error: j.error, targets: j.opts?.targets || [], bake: j.opts?.bake !== false,
  result: j.state === 'done' && j.result ? { ae: j.result.ae || null, premiere: j.result.premiere || null } : null, finished: j.finished || null };

export default ctx => async (req, res, p) => {
  if (p !== '/api/export-ae' && p !== '/api/export-ae/open') return false;
  const J = (o, c) => (ctx.json(res, o, c), true);
  try {
    const dir = ctx.project?.dir; if (!dir) return J({ error: 'Chưa mở dự án' }, 400);
    if (p === '/api/export-ae/open') {
      if (req.method !== 'POST') return false;
      const d = packDir(dir); if (!fs.existsSync(d)) return J({ error: 'Chưa có gói, bấm Xuất gói trước' }, 404);
      openPath(d); return J({ ok: true });
    }
    if (req.method === 'GET') return J({ job: jobOf(lastJob(dir)), pack: readPack(dir) });
    if (req.method !== 'POST') return false;
    const b = (await ctx.body(req)) || {};
    const o = normOpts({ targets: [b.ae && 'ae', b.premiere && 'premiere'].filter(Boolean), bake: b.bake });
    const j = lastJob(dir); if (j && ['queued', 'running', 'paused'].includes(j.state)) return J({ ok: true, item: jobOf(j), already: true });
    return J({ ok: true, item: jobOf(addItem({ kind: 'export_ae', input: dir, opts: o, source: 'ui' })) });
  } catch (e) { return J({ error: String(e.message || e).slice(0, 300) }, e.status || 400); }
};
