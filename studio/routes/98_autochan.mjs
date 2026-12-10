// S47 M365 · Kênh tự động: hồ sơ kênh người dùng có quyền lấy video, kiểm video mới (lúc mở Studio rồi mỗi 6 giờ), tải → tạo dự án →
// áp mẫu (xoá vùng, logo, sub) → xuất → chờ duyệt. Không tự đăng. Lõi scripts/autochan.mjs, job scripts/autochan_job.mjs (`autoscan`, `autorun`).
// S49 M389: một loại kênh (gộp Kênh tham khảo): kênh trong refs.json chuyển sang khi mở danh sách lần đầu, refs.json giữ nguyên.
//   GET  /api/autochan                         → { channels:[hồ sơ + counts + stats], totals, checkHours, jobs:{ scan }, migrateError }
//   GET  /api/autochan/channel?id=             → { channel (kèm videos; list = mọi video đã đọc kèm số liệu + trạng thái), dir }
//   GET  /api/autochan/review                  → { videos:[video 'review' của mọi hồ sơ + channel { id, title, brand }] }
//   GET  /api/autochan/file?id=&video=&kind=output|frame   → file xuất (mp4) / khung kiểm vùng xoá (jpg) của video đó
//   GET  /api/autochan/file?id=&kind=sample    → khung để đặt mẫu (M366); /channel trả sample (đã có chưa) và jobs.frame
//   POST /api/autochan/frame { id }            → { item }  job autoscan opts.frame: lấy khung của video mới nhất
//   POST /api/autochan/add { url, rights:true, brand?, auto? } → { channel, existed, item }  thêm hồ sơ rồi kiểm lần đầu (chỉ ghi nhận video đã có)
//   POST /api/autochan/update { id, auto?, watch?, brand?, template? }  → { channel }   template null = bỏ mẫu; watch = báo video mới
//   POST /api/autochan/seen { id }             → { ok }   đã mở danh sách: bỏ dấu video mới
//   POST /api/autochan/remove { id }           → { ok }   (file đã tải, dự án, video xuất giữ nguyên)
//   POST /api/autochan/scan { id | 'all' }     → { item }  Kiểm ngay
//   POST /api/autochan/process { id, videos, only? }  → { items, errors }  Tải và xử lý (tối đa 10 một lần); only: true = chỉ tải về
//                                                Kho (tối đa 50). Video chưa xử lý trong danh sách kênh, kể cả video cũ
//   POST /api/autochan/review { id, video, action: 'approve'|'reject' } → { video }
//   POST /api/autochan/reveal { id, video? }   → mở thư mục tải của kênh, hoặc thư mục chứa video xuất
// Mở dự án để sửa tay: POST /api/open { path: video.project }. Huỷ việc: POST /api/autopilot/item { id: video.job, action: 'cancel' }.
import fs from 'node:fs';
import path from 'node:path';
import { addItem, loadQueue } from '../../scripts/queue.mjs';
import * as A from '../../scripts/autochan.mjs';
import { autoDir, enqueueRun, sampleFile } from '../../scripts/autochan_job.mjs';
import { brandParam } from './26_pick.mjs';
import { openPath } from '../../scripts/platform.mjs';
import { rmSync } from '../../scripts/fs_rm.mjs';

const ACTIVE = ['queued', 'running', 'paused'];
const jobOf = j => j && { id: j.id, kind: j.kind, input: j.input, state: j.state, step: j.step, progress: j.progress, error: j.error, finished: j.finished };
const items = () => { try { return loadQueue().items; } catch { return []; } };
const lastJob = (kind, pred = () => true) => items().filter(x => x.kind === kind && pred(x)).pop() || null;
const activeJob = (kind, pred = () => true) => lastJob(kind, x => ACTIVE.includes(x.state) && pred(x));
const bad = (m, s = 400) => Object.assign(new Error(m), { status: s });
const needId = id => { if (!A.validId(id)) throw bad('Mã hồ sơ lạ'); return id; };
const needVid = v => { if (!A.validVideoId(v)) throw bad('Mã video lạ'); return v; };

function enqueueScan(target, { auto = false, title, source = 'ui' } = {}) {
  const cur = activeJob('autoscan', x => !x.opts?.frame && (x.input === target || x.input === 'all') && (auto || !x.opts?.auto));
  if (cur) return cur;
  return addItem({ kind: 'autoscan', input: target, opts: auto ? { auto: true } : {}, source, title: title || (target === 'all' ? 'Mọi kênh tự động' : target) });
}
/** Video chờ / đang làm mà việc đã mất khỏi hàng đợi → lỗi (ghi khi có thay đổi). */
// Xem nhanh ngoài khoá; có video cần đổi thì đọc lại hàng đợi BÊN TRONG khoá autochan.json: enqueueRun ghi mã việc dưới cùng khoá
// sau khi addItem xong, nên bản hàng đợi đọc trong khoá luôn có việc của video vừa xếp (không đánh lỗi nhầm).
function reconcileNow() {
  const peek = new Map(items().map(x => [x.id, x.state]));
  if (!A.reconcile(structuredClone(A.loadAuto()), id => peek.get(id) || null)) return;
  A.mutateAuto(st => { const q = new Map(items().map(x => [x.id, x.state])); return A.reconcile(st, id => q.get(id) || null); });
}
// M389: chuyển kênh đã lưu của Kênh tham khảo (một lần, xem migrateRefs). Lỗi thì giữ nguyên hai file và thử lại lần sau.
function migrate() {
  try { A.migrateRefs(); return null; } catch (e) { return `Chưa chuyển được kênh đã lưu trước đây: ${e.message}`; }
}
// Mở Studio: kiểm mọi hồ sơ một lần (sau 30 s, để Studio lên xong). Rồi mỗi 10 phút: hồ sơ nào quá 6 giờ chưa kiểm → một việc kiểm chung.
function tick({ open = false, log = () => {} } = {}) {
  try {
    const err = migrate(); if (err) log('autochan: ' + err);
    reconcileNow();
    const s = A.loadAuto();
    if (!s.channels.some(A.watched) || activeJob('autoscan', x => !x.opts?.frame)) return;
    if (open) enqueueScan('all', { source: 'watch', title: 'Kiểm kênh tự động (mở Studio)' });
    else if (A.dueProfiles(s).length) enqueueScan('all', { auto: true, source: 'watch', title: 'Kiểm kênh tự động' });
  } catch (e) { log('autochan: ' + e.message); }
}

export default ctx => {
  if (!process.env.AVS_NO_AUTOCHAN_WATCH) {
    const t1 = setTimeout(() => tick({ open: true }), 30e3), t2 = setInterval(() => tick(), 10 * 60e3);
    t1.unref?.(); t2.unref?.();
  }
  return async (req, res, p, u) => {
    if (p !== '/api/autochan' && !p.startsWith('/api/autochan/')) return false;
    const J = (o, c) => (ctx.json(res, o, c), true);
    try {
      if (req.method === 'GET') {
        if (p === '/api/autochan') {
          const migrateError = migrate();
          reconcileNow();
          const chs = A.loadAuto().channels.map(c => ({ ...A.summary(c), qc: A.qcSummary(c.videos) })); // qc: điểm QC các video đã xuất (S48 M382)
          const totals = chs.reduce((t, c) => ({ fresh: t.fresh + (c.watch ? c.counts.fresh : 0), review: t.review + c.counts.review, busy: t.busy + c.counts.busy }), { fresh: 0, review: 0, busy: 0 });
          return J({ migrateError, channels: chs, totals, checkHours: A.CHECK_HOURS, jobs: { scan: jobOf(lastJob('autoscan', x => !x.opts?.frame)) } });
        }
        if (p === '/api/autochan/channel') {
          reconcileNow();
          const ch = A.findProfile(A.loadAuto(), needId(u.searchParams.get('id')));
          if (!ch) return J({ error: 'Không thấy hồ sơ kênh' }, 404);
          const q = new Map(items().map(x => [x.id, x]));
          const out = A.summary(ch, { videos: true });
          const withJob = v => (v.job ? jobOf(q.get(v.job)) || { id: v.job, state: 'gone' } : null);
          out.videos = out.videos.map(v => ({ ...v, qc: A.qcOf(v), job: withJob(v) }));
          out.list = A.listVideos(ch).map(v => ({ ...v, job: withJob(v) }));
          let dir = null; try { dir = autoDir(ch); } catch {}
          return J({ channel: out, dir, sample: fs.existsSync(sampleFile(ch.id)), jobs: { scan: jobOf(lastJob('autoscan', x => !x.opts?.frame && (x.input === ch.id || x.input === 'all'))), frame: jobOf(lastJob('autoscan', x => x.opts?.frame && x.input === ch.id)) } });
        }
        if (p === '/api/autochan/review') {
          const videos = A.loadAuto().channels.flatMap(c => (c.videos || []).filter(v => v.state === 'review').map(v => ({ ...v, qc: A.qcOf(v), channel: { id: c.id, title: c.title || c.url, brand: c.brand } })));
          return J({ videos });
        }
        if (p === '/api/autochan/file') {
          const ch = A.findProfile(A.loadAuto(), needId(u.searchParams.get('id'))), kind = u.searchParams.get('kind');
          const v = kind === 'sample' ? null : A.findVideo(ch, needVid(u.searchParams.get('video')));
          // chỉ đúng file job đã ghi vào hồ sơ (không nhận đường dẫn từ bên gọi)
          const f = kind === 'sample' ? ch && sampleFile(ch.id) : !v ? null : kind === 'output' ? v.output : kind === 'frame' ? v.check?.frame : null;
          if (!f || !/\.(mp4|jpe?g)$/i.test(f) || !fs.existsSync(f)) return J({ error: 'Không thấy file' }, 404);
          return ctx.sendFile(req, res, f), true;
        }
        return J({ error: 'Không có' }, 404);
      }
      if (req.method !== 'POST') return J({ error: 'Không hỗ trợ' }, 405);
      const b = (await ctx.body(req)) || {};
      if (p === '/api/autochan/add') {
        const r = A.addProfile(b.url, { brand: brandParam(b.brand), rights: b.rights === true, auto: b.auto === true });
        const item = r.existed && r.channel.scanned ? null : enqueueScan(r.channel.id, { title: r.channel.url.replace(/^https:\/\/(www\.)?/, '') });
        return J({ ok: true, channel: A.summary(r.channel), existed: r.existed, item: jobOf(item) });
      }
      if (p === '/api/autochan/update') {
        const patch = {};
        if ('auto' in b) patch.auto = b.auto === true;
        if ('watch' in b) patch.watch = b.watch === true;
        if ('brand' in b) patch.brand = brandParam(b.brand);
        if ('template' in b) patch.template = b.template && typeof b.template === 'object' ? b.template : null;
        return J({ ok: true, channel: A.summary(A.updateProfile(needId(b.id), patch)) });
      }
      if (p === '/api/autochan/remove') {
        const id = needId(b.id), ok = A.removeProfile(id);
        if (ok) rmSync(sampleFile(id), { force: true });
        return J({ ok });
      }
      if (p === '/api/autochan/frame') {
        const id = needId(b.id), ch = A.findProfile(A.loadAuto(), id);
        if (!ch) return J({ error: 'Không thấy hồ sơ kênh' }, 404);
        const cur = activeJob('autoscan', x => x.opts?.frame && x.input === id);
        return J({ ok: true, item: jobOf(cur || addItem({ kind: 'autoscan', input: id, opts: { frame: true }, source: 'ui', title: `Lấy khung đặt mẫu · ${ch.title || ch.url}` })) });
      }
      if (p === '/api/autochan/scan') {
        const target = b.id === 'all' ? 'all' : needId(b.id);
        const ch = target === 'all' ? null : A.findProfile(A.loadAuto(), target);
        if (target !== 'all' && !ch) return J({ error: 'Không thấy hồ sơ kênh' }, 404);
        return J({ ok: true, item: jobOf(enqueueScan(target, { title: ch ? (ch.title || ch.url) : 'Mọi kênh tự động' })) });
      }
      if (p === '/api/autochan/seen') { A.markSeen(needId(b.id)); return J({ ok: true }); }
      if (p === '/api/autochan/process') {
        const id = needId(b.id), ch = A.findProfile(A.loadAuto(), id);
        if (!ch) return J({ error: 'Không thấy hồ sơ kênh' }, 404);
        const vids = [...new Set((Array.isArray(b.videos) ? b.videos : []).map(String))].filter(A.validVideoId);
        if (!vids.length) return J({ error: 'Chọn ít nhất một video' }, 400);
        const only = b.only === true, max = only ? 50 : 10;
        if (vids.length > max) return J({ error: `Tối đa ${max} video một lần` }, 400);
        const out = [], errors = [];
        for (const vid of vids) {
          const v = A.findVideo(ch, vid) || (ch.list || []).find(x => x.id === vid);
          try { out.push(jobOf(enqueueRun(id, vid, { only, title: `${String(v?.title || vid).slice(0, 50)} · ${ch.title || ch.url}` }))); }
          catch (e) { if (e.status === 409 && /Studio bản cũ/.test(e.message)) throw e; errors.push({ video: vid, error: e.message }); }
        }
        if (!out.length) return J({ error: errors[0]?.error || 'Không xếp được video nào', errors }, 409);
        return J({ ok: true, items: out, errors });
      }
      if (p === '/api/autochan/review') return J({ ok: true, video: A.reviewVideo(needId(b.id), needVid(b.video), b.action) });
      if (p === '/api/autochan/reveal') {
        const ch = A.findProfile(A.loadAuto(), needId(b.id));
        if (!ch) return J({ error: 'Không thấy hồ sơ kênh' }, 404);
        const v = b.video != null ? A.findVideo(ch, needVid(b.video)) : null;
        const d = v?.output && fs.existsSync(v.output) ? path.dirname(v.output) : autoDir(ch, { mkdir: true });
        openPath(d);
        return J({ ok: true });
      }
      return J({ error: 'Không có' }, 404);
    } catch (e) { return J({ error: e.message }, e.status || 500); }
  };
};
