// S41 M266 · Ghép cảnh quay (scripts/merge_takes.mjs; feature studio/features/93_mergetakes.js, lõi 93_mergetakes.core.js).
//   GET  /api/mergetakes        → { videos: [{ id, name, file, seq, dur, thumb, thumbEnd, shot, onTrack }], built, script, job, plan }
//                                 videos: nguồn trên track chính + video trong media/ đã tách khung (listVideos); shot = giờ quay
//                                 (ffprobe creation_time, cache .studio/merge/probe.json) để sắp theo giờ không cần AI.
//                                 built: track chính đã dựng từ bảng này (clip mang _mt); job: việc `merge_takes` mới nhất của dự án;
//                                 plan: tóm tắt .studio/merge/plan.json (at, mode, by, aiError, files).
//   GET  /api/mergetakes/plan   → { plan }  kế hoạch đầy đủ (rows, groups, videos kèm lời) để Studio dựng một bước hoàn tác
//   POST /api/mergetakes/run {ai, mode: 'order'|'insert'|'script', files?} → { ok, item }  ghi .studio/merge/input.json rồi xếp job nền
//                                 `merge_takes` cho dự án đang mở (chỉ thư mục của dự án, files lọc theo danh sách listVideos).
//                                 S41 M274 mode 'script': Dựng theo kịch bản (cần kịch bản; plan có frames thay rows, đủ 1 video).
// Không chạy trong Tự lái: thứ tự ghép cần người duyệt.
import fs from 'node:fs';
import path from 'node:path';
import { inputFile, listVideos, probeAll, readPlan } from '../../scripts/merge_takes.mjs';
import { addItem, loadQueue } from '../../scripts/queue.mjs';
import { readScript } from '../../scripts/script_doc.mjs';

const wr = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); const t = `${f}.${process.pid}.tmp`; fs.writeFileSync(t, JSON.stringify(o, null, 1)); fs.renameSync(t, f); };
const MODELS = ['small', 'medium', 'large-v3-turbo', 'large-v3'];
const same = (a, b) => path.resolve(String(a || '')).toLowerCase() === path.resolve(String(b || '')).toLowerCase();
export function lastJob(dir) {
  try { return loadQueue().items.filter(x => x.kind === 'merge_takes' && same(x.input, dir)).pop() || null; } catch { return null; }
}
export function planSummary(plan) {
  if (!plan?.rows && !plan?.frames) return null; // S41 M274: kế hoạch theo kịch bản có frames thay rows
  return { at: plan.at, mode: plan.mode, by: plan.by, aiError: plan.aiError || null, noAi: !!plan.noAi, files: (plan.videos || []).map(v => v.file) };
}

export default ctx => async (req, res, p) => {
  if (p !== '/api/mergetakes' && !p.startsWith('/api/mergetakes/')) return false;
  const J = (o, c) => (ctx.json(res, o, c), true);
  try {
    const dir = ctx.project?.dir; if (!dir) return J({ error: 'Chưa mở dự án' }, 400);
    if (p === '/api/mergetakes' && req.method === 'GET') {
      const { timeline: tl } = ctx.readProject(), videos = listVideos(dir, tl), pr = await probeAll(dir, videos), j = lastJob(dir);
      return J({ videos: videos.map((v, i) => { const { probe, ...o } = v; return { ...o, shot: pr[i].shot || null }; }), built: (tl.clips || []).some(c => c._mt), script: !!readScript(dir),
        job: j && { id: j.id, state: j.state, step: j.step, progress: j.progress, error: j.error }, plan: planSummary(readPlan(dir)) });
    }
    if (p === '/api/mergetakes/plan' && req.method === 'GET') return J({ plan: readPlan(dir) });
    if (req.method !== 'POST') return false;
    const b = await ctx.body(req);
    if (p === '/api/mergetakes/run') {
      const { timeline: tl } = ctx.readProject(), all = listVideos(dir, tl);
      const files = Array.isArray(b.files) ? all.filter(v => b.files.includes(v.file)).map(v => v.file) : [];
      if (Array.isArray(b.files) && b.files.length && !files.length) return J({ error: 'Không thấy các video đã chọn trong dự án' }, 400);
      const mode = ['insert', 'script'].includes(b.mode) ? b.mode : 'order';
      if (mode === 'script' && !readScript(dir)?.segments?.length) return J({ error: 'Chưa có kịch bản: nhập kịch bản (xlsx / docx) ở bước Nguồn trước' }, 400);
      if (!(files.length || all.length) || ((files.length || all.length) < 2 && mode !== 'script')) return J({ error: 'Cần ít nhất 2 video trong dự án (thả thêm vào Media › Dự án này)' }, 400);
      if (mode === 'insert' && !all.some(v => !v.onTrack)) return J({ error: 'Không có video mới nào ngoài track chính' }, 400);
      const j = lastJob(dir);
      if (j && ['queued', 'running'].includes(j.state)) return (j.opts?.mode || 'order') === mode ? J({ ok: true, item: j }) : J({ error: 'Đang có một lượt đọc video khác chạy, đợi xong rồi thử lại' }, 409);
      wr(inputFile(dir), { at: new Date().toISOString(), mode, files });
      const opts = { ai: b.ai !== false, mode, ...(MODELS.includes(b.model) ? { model: b.model } : {}) };
      return J({ ok: true, item: addItem({ kind: 'merge_takes', input: dir, opts, source: 'ui' }) });
    }
    return false;
  } catch (e) { return J({ error: String(e.message || e).slice(0, 300) }, e.status || 500); }
};
