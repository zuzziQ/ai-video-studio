// S42 M272 · Tự tìm chữ bằng videowipe (engine ngoài, tuỳ chọn, GPL-3.0, người dùng tự cài; C54) qua job nền `wipe` của
// scripts/queue.mjs (scripts/wipe_job.mjs, bộ đọc plan scripts/wipe_plan.mjs; feature studio/features/94_wipe.js).
//   GET  /api/wipe/status                         → { ok, cmd, from, version, error }  lệnh theo config.wipe.cmd rồi PATH, chạy --version
//   POST /api/wipe/config { cmd }                 → { ok, cmd, version }  chỉ đường dẫn tuyệt đối tới file chạy được, không kèm tham số;
//                                                   cmd '' = bỏ đường dẫn đã lưu. Lệnh không phải videowipe thì không lưu
//   POST /api/wipe/detect { spec: { seq, fps, n0, n1 }, ok } → { ok, d, ready } | { ok, d, item }   ok: người dùng đã xác nhận quyền
//   POST /api/wipe/trial  { spec: { seq, fps, n0, n1, ops }, from, actions } → { ok, item }
//   POST /api/wipe/full   { spec (spec nướng, ops.wipe.vw = { d, a }), actions } → { ok, ready } | { ok, item }
//   GET  /api/wipe/plan?d=<16 hex>                → { ready: { tracks, src, warnings, n0, n1, fps } | null, error, reviewed, jobs }
// Mọi đường dẫn tính từ dự án đang mở (chuỗi khung kiểm bằng checkRange / checkSpec); lệnh chạy bằng execFile, không qua shell.
// Huỷ: POST /api/autopilot/item { id, action: 'cancel' } như mọi việc của hàng đợi. Không ghi timeline.json.
import fs from 'node:fs';
import path from 'node:path';
import { addItem, loadQueue } from '../../scripts/queue.mjs';
import { checkSpec, readResult, HASH } from '../../scripts/bake_job.mjs';
import { CONFIG, findCmd, isRunnable, probe, checkRange, readDetect, readReviewed, wipeDir } from '../../scripts/wipe_job.mjs';
import { normActions, trackToBox } from '../../scripts/wipe_plan.mjs';
import { retryBusy, withFileLock } from '../../scripts/file_lock.mjs';
import { createRequire } from 'node:module';

const B = createRequire(import.meta.url)('../../engine/bake.js');
const same = (a, b) => path.resolve(String(a || '')).toLowerCase() === path.resolve(String(b || '')).toLowerCase();
const ACTIVE = ['queued', 'running', 'paused'];
export function lastJob(dir, pred) {
  try { return loadQueue().items.filter(x => x.kind === 'wipe' && same(x.input, dir) && pred(x.opts || {})).pop() || null; } catch { return null; }
}
const jobOf = j => j && { id: j.id, mode: j.opts?.mode, state: j.state, step: j.step, progress: j.progress, error: j.error, result: j.state === 'done' ? j.result || null : null };
const jobs = (dir, d) => ({
  detect: jobOf(lastJob(dir, o => o.mode === 'detect' && o.d === d)),
  trial: jobOf(lastJob(dir, o => o.mode === 'trial' && o.from === d)),
  full: jobOf(lastJob(dir, o => o.mode === 'full' && o.d === d)),
});

// --version chạy Python (vài giây): nhớ kết quả theo lệnh + giờ sửa file, 5 phút
let PROBE = null;
async function status() {
  const f = findCmd();
  if (!f) return { ok: false, error: 'Chưa cài videowipe' };
  if (!f.cmd) return { ok: false, from: f.from, error: 'Không thấy file ở đường dẫn đã lưu' };
  let mt = 0; try { mt = fs.statSync(f.cmd).mtimeMs; } catch {}
  const k = `${f.cmd}|${mt}`;
  if (!PROBE || PROBE.k !== k || Date.now() - PROBE.at > 300000) PROBE = { k, at: Date.now(), v: await probe(f.cmd) };
  return { ...PROBE.v, cmd: f.cmd, from: f.from };
}
function saveCmd(cmd) {
  const f = CONFIG(); fs.mkdirSync(path.dirname(f), { recursive: true });
  // khoá như scripts/perf_profile.mjs (đọc–sửa–ghi), ghi nguyên tử: file tạm cùng thư mục rồi rename, giữ các khoá khác
  withFileLock(f + '.lock', () => {
    let c = {}; try { c = JSON.parse(fs.readFileSync(f, 'utf8')) || {}; } catch {}
    if (cmd) c.wipe = { ...(c.wipe || {}), cmd }; else if (c.wipe) { delete c.wipe.cmd; if (!Object.keys(c.wipe).length) delete c.wipe; }
    const t = `${f}.${process.pid}.${Date.now()}.tmp`;
    try { fs.writeFileSync(t, JSON.stringify(c, null, 1), { mode: 0o600 }); retryBusy(() => fs.renameSync(t, f)); } catch (e) { try { fs.unlinkSync(t); } catch {} throw e; }
    try { fs.chmodSync(f, 0o600); } catch {}
  });
  PROBE = null;
}
const need = async () => { const s = await status(); if (!s.ok) throw Object.assign(new Error(s.error || 'Chưa cài videowipe'), { status: 409 }); };

export default ctx => async (req, res, p, u) => {
  if (!p.startsWith('/api/wipe/')) return false;
  const J = (o, c) => (ctx.json(res, o, c), true);
  try {
    if (p === '/api/wipe/status' && req.method === 'GET') return J(await status());
    if (p === '/api/wipe/config' && req.method === 'POST') {
      const b = (await ctx.body(req)) || {}, cmd = typeof b.cmd === 'string' ? b.cmd.trim().replace(/^"(.*)"$/, '$1') : null;
      if (cmd === null) return J({ error: 'Thiếu cmd' }, 400);
      if (cmd === '') { saveCmd(''); return J({ ok: true, cmd: '' }); }
      if (path.isAbsolute(cmd) && !fs.existsSync(cmd)) return J({ error: 'Không thấy file ở đường dẫn này' }, 400);
      if (!isRunnable(cmd)) return J({ error: process.platform === 'win32' ? 'Cần đường dẫn đầy đủ tới videowipe.exe (không kèm tham số)' : 'Cần đường dẫn đầy đủ tới file chạy được videowipe (không kèm tham số)' }, 400);
      const v = await probe(cmd);
      if (!v.ok) return J({ error: v.error }, 400);
      saveCmd(cmd); return J({ ok: true, cmd, version: v.version });
    }
    const dir = ctx.project?.dir; if (!dir) return J({ error: 'Chưa mở dự án' }, 400);
    if (p === '/api/wipe/plan' && req.method === 'GET') {
      const d = u.searchParams.get('d') || '';
      if (!HASH.test(d)) return J({ error: 'd lạ' }, 400);
      const det = readDetect(dir, d), pl = det?.plan, n = det?.ok?.n || 0;
      const ready = pl?.ok ? { tracks: pl.tracks.map(t => ({ ...t, ff: trackToBox(t, n) })), src: pl.src, warnings: pl.warnings, schema: pl.schema,
        seq: det.ok.seq, n0: det.ok.n0, n1: det.ok.n1, fps: det.ok.fps } : null;
      return J({ ready, error: pl && !pl.ok ? pl.error : null, reviewed: readReviewed(dir, d), jobs: jobs(dir, d) });
    }
    if (req.method !== 'POST' || !['/api/wipe/detect', '/api/wipe/trial', '/api/wipe/full'].includes(p)) return false;
    const b = (await ctx.body(req)) || {}, mode = p.slice('/api/wipe/'.length);
    if (mode === 'detect') {
      const r = checkRange(dir, b.spec);
      // xác nhận quyền chỉnh video (C54): lần đầu phải có ok, ghi .studio/wipe/consent.json của dự án
      const cf = path.join(dir, ...B.VW_DIR.split('/'), 'consent.json');
      if (!fs.existsSync(cf)) {
        if (b.ok !== true) return J({ error: 'Cần xác nhận bạn có quyền chỉnh video này' }, 403);
        fs.mkdirSync(path.dirname(cf), { recursive: true }); fs.writeFileSync(cf, JSON.stringify({ ok: true, at: new Date().toISOString() }));
      }
      if (readDetect(dir, r.d)?.plan?.ok) return J({ ok: true, d: r.d, ready: true });
      const j = lastJob(dir, o => o.mode === 'detect' && o.d === r.d); if (j && ACTIVE.includes(j.state)) return J({ ok: true, d: r.d, item: jobOf(j) });
      await need();
      return J({ ok: true, d: r.d, item: jobOf(addItem({ kind: 'wipe', input: dir, opts: { mode, d: r.d, spec: { seq: r.seq, fps: r.fps, n0: r.n0, n1: r.n1 } }, source: 'ui' })) });
    }
    if (mode === 'full') {
      const sp = checkSpec(dir, b.spec, { vwPending: true }), vw = sp.ops.wipe?.vw;
      if (!vw) return J({ error: 'Chưa chọn track nào để xoá bằng videowipe' }, 400);
      const det = readDetect(dir, vw.d);
      if (!det?.plan?.ok) return J({ error: det?.plan?.error || 'Chưa tìm chữ cho đoạn clip này' }, 400);
      if (det.ok.seq !== sp.seq || det.ok.n0 !== sp.n0 || det.ok.n1 !== sp.n1) return J({ error: 'Đoạn clip đã đổi sau khi tìm chữ: bấm Tự tìm chữ lại' }, 409);
      const act = normActions(b.actions, det.plan.tracks.map(t => t.id));
      if (B.vwKey(act) !== vw.a) return J({ error: 'Lựa chọn Xoá / Giữ không khớp' }, 400);
      const ready = readResult(dir, sp.hash); if (ready) return J({ ok: true, ready });
      const j = lastJob(dir, o => o.mode === 'full' && o.d === vw.d && o.spec?.hash === sp.hash); if (j && ACTIVE.includes(j.state)) return J({ ok: true, item: jobOf(j) });
      await need();
      const spec = { seq: sp.seq, fps: sp.fps, n0: sp.n0, n1: sp.n1, ops: sp.ops, hash: sp.hash };
      return J({ ok: true, item: jobOf(addItem({ kind: 'wipe', input: dir, opts: { mode, d: vw.d, spec, actions: act }, source: 'ui' })) });
    }
    // trial
    const r = checkRange(dir, b.spec), from = String(b.from || '');
    const det = readDetect(dir, from); if (!det?.plan?.ok) return J({ error: 'Chưa tìm chữ cho cả clip' }, 400);
    if (!(r.n0 >= det.ok.n0 && r.n1 <= det.ok.n1 && r.seq === det.ok.seq)) return J({ error: 'Đoạn thử nằm ngoài đoạn clip đã tìm chữ' }, 400);
    const act = normActions(b.actions, det.plan.tracks.map(t => t.id));
    if (!Object.values(act).includes('remove')) return J({ error: 'Chưa chọn Xoá track nào' }, 400);
    const ops = B.ops(b.spec?.ops) || null;
    const j = lastJob(dir, o => o.mode === 'trial' && o.from === from); if (j && ACTIVE.includes(j.state)) return J({ ok: true, item: jobOf(j) });
    await need();
    if (!fs.existsSync(wipeDir(dir, from))) return J({ error: 'Chưa tìm chữ cho cả clip' }, 400);
    return J({ ok: true, item: jobOf(addItem({ kind: 'wipe', input: dir, opts: { mode, from, spec: { seq: r.seq, fps: r.fps, n0: r.n0, n1: r.n1, ...(ops ? { ops } : {}) }, actions: act }, source: 'ui' })) });
  } catch (e) { return J({ error: String(e.message || e).slice(0, 300) }, e.status || 400); }
};
