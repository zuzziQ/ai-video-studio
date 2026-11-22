// "Bám lời thoại" (scripts/tpl_fit.mjs, references/tpl-fit.md): run right after a template is applied in the Studio.
//   POST /api/tplfit {claude=true, images=true, model} → job "tplfit": creates captions first when the project has none
//        (whisper large-v3-turbo, same as 25_transcribe), then rewrites the template's scenes from the speech. job.out = summary.
//        S31 M225: timeline chỉ khoá tới khi canh giờ xong (job.unlocked = true); chữ / ảnh trả về job.out.patch, trình duyệt gộp.
//   POST /api/tplfit/claim {id} → trình duyệt nhận bản vá trước khi gộp (tpl_fit.mjs claimPatch). Không ai nhận trong CLAIM_WAIT
//        (tab đã đóng giữa pha 2) thì server tự gộp vào timeline.json (settlePatch) và để ghi chú;
//   GET  /api/tplfit/merged → ghi chú đó (đọc rồi xoá) để Studio báo toast lần mở dự án sau.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { transcribe } from './25_transcribe.mjs';

const CLAIM_WAIT = 10000; // trình duyệt hỏi /api/job mỗi 0,7 s (tab ẩn ≥ 1 s); nhận muộn hơn vẫn đúng (claim trả 'server')
const tf = ctx => import(pathToFileURL(path.join(ctx.SKILL, 'scripts/tpl_fit.mjs')).href);
// bản vá đang chờ theo id (không theo ctx.job: người dùng có thể chạy việc khác ngay sau khi Bám lời thoại xong)
const PENDING = new Map();

export default ctx => async (req, res, p) => {
  if (p === '/api/tplfit/claim' && req.method === 'POST') {
    const b = await ctx.body(req), job = PENDING.get(String(b.id));
    return ctx.json(res, job && ctx.project ? (await tf(ctx)).claimPatch(job, b.id, ctx.project.dir) : { merge: 'stale' }), true;
  }
  if (p === '/api/tplfit/merged') {
    if (!ctx.project) return ctx.json(res, null), true;
    return ctx.json(res, (await tf(ctx)).takeMergeNote(ctx.project.dir)), true;
  }
  if (p !== '/api/tplfit' || req.method !== 'POST') return false;
  if (!ctx.project) return ctx.json(res, { error: 'Chưa mở dự án' }, 404), true;
  const b = await ctx.body(req);
  const ok = ctx.startJob('tplfit', async () => {
    const job = ctx.job;
    const hd = ctx.P('.studio/history'); fs.mkdirSync(hd, { recursive: true });
    const before = ctx.readProject();
    fs.writeFileSync(path.join(hd, `${ctx.stamp()}_tplfit.json`), JSON.stringify({ timeline: before.timeline, captions: before.captions }));
    let made = null;
    if (!before.captions.length) {
      // transcribe() reports 0..1 on its own; squeeze it into the first 60 % of this job
      const pj = new Proxy(job, { set(t, k, v) { t[k] = k === 'progress' ? v * .6 : k === 'step' ? 'Tạo lời thoại: ' + v : v; return true; } });
      await transcribe({ ...ctx, get job() { return pj; }, P: ctx.P, project: ctx.project }, { lang: 'vi', max: 4 });
      made = job.out;
    }
    const { fitProject, settlePatch } = await tf(ctx);
    const { tlFile, dir } = ctx.project; // dự án lúc bấm (người dùng có thể mở dự án khác trong lúc chạy)
    const k0 = made ? .6 : 0;
    const sum = await fitProject(tlFile, { claude: b.claude !== false, model: b.model || 'sonnet', images: b.images !== false,
      say: (pr, s) => { job.progress = k0 + (1 - k0) * pr; job.step = s; }, onProc: p => { job.proc = p; }, cancelled: () => !!job.cancelled,
      // S31 M225: canh giờ đã ghi timeline.json → nhả khoá (05_jobs tải lại dự án rồi mở sửa); chữ Claude / ảnh về sau trong job.out.patch
      onEarly: () => { job.unlocked = true; } });
    job.out = { ...sum, transcribed: made };
    if (sum.patch) {
      // S31 M225: chờ trình duyệt nhận bản vá; tab đã đóng thì server gộp (chỉ scene còn đúng dấu vân tay pha 1)
      const id = randomUUID();
      job.out.patchId = id; job.patch = { id, state: 'wait', tlFile, dir }; PENDING.set(id, job);
      const settle = () => {
        let r = null; try { r = settlePatch(job); } catch (e) { r = { error: e.message }; }
        if (r?.error && job.patch.state === 'wait' && job.patch.tries < 3) return setTimeout(settle, 2000);
        if (r?.error) console.error('tplfit merge:', r.error);
        setTimeout(() => PENDING.delete(id), 30 * 60000).unref?.(); // tab ẩn lâu vẫn nhận muộn được
      };
      setTimeout(settle, CLAIM_WAIT);
    }
    job.step = sum.fit ? `Xong: ${sum.texts} chữ, ${sum.images} ảnh theo lời thoại` : 'Không có cảnh mẫu cần bám lời thoại — áp một mẫu trước';
  }, {});
  ctx.json(res, ok ? { ok: true } : { error: 'Đang có tác vụ khác chạy, đợi xong rồi thử lại.' }, ok ? 200 : 409);
  return true;
};
