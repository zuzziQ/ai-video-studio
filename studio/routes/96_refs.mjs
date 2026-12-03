// S43 M285 / M287 · Kênh tham khảo: lưu kênh, xem danh sách video (điểm nổi bật, video mới), tải video về Kho/<thương hiệu>/Tham khao/,
// theo dõi kênh (tự quét lại theo giờ, báo khi có video mới). Lõi scripts/refs.mjs, job nền scripts/refs_job.mjs (`refscan`, `refdl`).
//   GET  /api/refs                         → { channels:[tóm tắt + stats], newTotal, jobs:{ scan, dl } }
//   GET  /api/refs/channel?id=             → { channel (kèm videos), stats, dir, jobs }
//   POST /api/refs/add { url, brand }      → { channel, existed, item }   lưu kênh rồi xếp job quét
//   POST /api/refs/scan { id | 'all' }     → { item }
//   POST /api/refs/update { id, watch?, watchHours?, brand? } → { channel }
//   POST /api/refs/remove { id }           → { ok }   (file đã tải trong Kho giữ nguyên)
//   POST /api/refs/seen { id, videos? }    → { newCount }
//   POST /api/refs/download { id, videos } → { item }   tối đa 50 video một lần
//   POST /api/refs/reveal { id }           → mở thư mục Tham khao/<kênh>/ trong Explorer / Finder
// Huỷ job: POST /api/autopilot/item { id, action: 'cancel' } như mọi việc của hàng đợi. Không đọc / ghi dự án đang mở.
import fs from 'node:fs';
import { addItem, loadQueue } from '../../scripts/queue.mjs';
import * as R from '../../scripts/refs.mjs';
import { refDir, sweepTemp } from '../../scripts/refs_job.mjs';
import { brandParam } from './26_pick.mjs';
import { openPath } from '../../scripts/platform.mjs';

const ACTIVE = ['queued', 'running', 'paused'];
const jobOf = j => j && { id: j.id, kind: j.kind, input: j.input, state: j.state, step: j.step, progress: j.progress, error: j.error, auto: !!j.opts?.auto, finished: j.finished, result: j.state === 'done' ? j.result || null : null };
const lastJob = (kind, pred = () => true) => { try { return loadQueue().items.filter(x => x.kind === kind && pred(x)).pop() || null; } catch { return null; } };
const activeJob = (kind, pred = () => true) => lastJob(kind, x => ACTIVE.includes(x.state) && pred(x));
const summary = ch => { const { videos, tabs, key, ...rest } = ch; return { ...rest, stats: R.channelStats(ch), top: [...(videos || [])].filter(v => v.thumb).slice(0, 3).map(v => v.thumb) }; };
const bad = (m, s = 400) => Object.assign(new Error(m), { status: s });
const needId = id => { if (!R.validChannelId(id)) throw bad('Mã kênh lạ'); return id; };

function enqueueScan(target, { auto = false, title } = {}) {
  // job tự động (--auto) chỉ quét kênh đang theo dõi đã tới lượt: không thay được lời quét một kênh / mọi kênh do người dùng bấm
  const cur = activeJob('refscan', x => (x.input === target || x.input === 'all') && (auto || !x.opts?.auto));
  if (cur) return cur;
  return addItem({ kind: 'refscan', input: target, opts: auto ? { auto: true } : {}, source: auto ? 'watch' : 'ui', title: title || (target === 'all' ? 'Mọi kênh tham khảo' : target) });
}

// Theo dõi kênh: mỗi 10 phút xem kênh nào đang theo dõi đã tới lượt → một job quét chung (--auto chỉ quét kênh tới lượt).
// Dọn thư mục tạm .dl-* của lần tải bị huỷ khi không có job tải nào chạy.
function watchTick(log = () => {}) {
  try {
    const s = R.loadRefs();
    if (R.dueChannels(s).length && !activeJob('refscan')) enqueueScan('all', { auto: true, title: 'Theo dõi kênh tham khảo' });
    if (!activeJob('refdl')) for (const ch of s.channels) { try { sweepTemp(refDir(ch)); } catch {} }
  } catch (e) { log('refs: ' + e.message); }
}

export default ctx => {
  if (!process.env.AVS_NO_REFS_WATCH) {
    const t1 = setTimeout(() => watchTick(), 60e3), t2 = setInterval(() => watchTick(), 10 * 60e3);
    t1.unref?.(); t2.unref?.();
  }
  return async (req, res, p, u) => {
    if (p !== '/api/refs' && !p.startsWith('/api/refs/')) return false;
    const J = (o, c) => (ctx.json(res, o, c), true);
    try {
      if (p === '/api/refs' && req.method === 'GET') {
        const s = R.loadRefs(), chs = s.channels.map(summary);
        return J({ channels: chs, newTotal: chs.reduce((n, c) => n + (c.newCount || 0), 0), watching: chs.filter(c => c.watch).length,
          jobs: { scan: jobOf(lastJob('refscan')), dl: jobOf(lastJob('refdl')) } });
      }
      if (p === '/api/refs/channel' && req.method === 'GET') {
        const id = needId(u.searchParams.get('id')), ch = R.findChannel(R.loadRefs(), id);
        if (!ch) return J({ error: 'Không thấy kênh' }, 404);
        let dir = null; try { dir = refDir(ch); } catch {}
        const videos = (ch.videos || []).map(v => ({ ...v, dl: v.dl ? { at: v.dl.at, ok: fs.existsSync(v.dl.file) } : null }));
        const { tabs, key, ...rest } = ch;
        return J({ channel: { ...rest, videos }, stats: R.channelStats(ch), dir, jobs: { scan: jobOf(lastJob('refscan', x => x.input === id || x.input === 'all')), dl: jobOf(lastJob('refdl', x => x.input === id)) } });
      }
      if (req.method !== 'POST') return J({ error: 'Không hỗ trợ' }, 405);
      const b = (await ctx.body(req)) || {};
      if (p === '/api/refs/add') {
        const r = R.addChannel(b.url, { brand: brandParam(b.brand) });
        const item = r.existed && r.channel.scanned ? null : enqueueScan(r.channel.id, { title: r.channel.url.replace(/^https:\/\/(www\.)?/, '') });
        return J({ ok: true, channel: summary(r.channel), existed: r.existed, item: jobOf(item) });
      }
      if (p === '/api/refs/scan') {
        const target = b.id === 'all' ? 'all' : needId(b.id);
        const ch = target === 'all' ? null : R.findChannel(R.loadRefs(), target);
        if (target !== 'all' && !ch) return J({ error: 'Không thấy kênh' }, 404);
        return J({ ok: true, item: jobOf(enqueueScan(target, { title: ch ? (ch.title || ch.url) : 'Mọi kênh tham khảo' })) });
      }
      if (p === '/api/refs/update') {
        const patch = {};
        for (const k of ['watch', 'watchHours']) if (k in b) patch[k] = b[k];
        if ('brand' in b) patch.brand = brandParam(b.brand);
        const ch = R.updateChannel(needId(b.id), patch);
        if (patch.watch && !ch.scanned) enqueueScan(ch.id);
        return J({ ok: true, channel: summary(ch) });
      }
      if (p === '/api/refs/remove') {
        const id = needId(b.id);
        if (activeJob('refdl', x => x.input === id)) return J({ error: 'Kênh đang tải video, đợi xong hoặc huỷ việc tải trước' }, 409);
        return J({ ok: R.removeChannel(id) });
      }
      if (p === '/api/refs/seen') return J({ ok: true, newCount: R.markSeen(needId(b.id), Array.isArray(b.videos) ? b.videos.slice(0, 500) : null) });
      if (p === '/api/refs/download') {
        const id = needId(b.id), ch = R.findChannel(R.loadRefs(), id);
        if (!ch) return J({ error: 'Không thấy kênh' }, 404);
        const have = new Set((ch.videos || []).map(v => v.id));
        const vids = [...new Set((Array.isArray(b.videos) ? b.videos : []).map(String))].filter(v => have.has(v));
        if (!vids.length) return J({ error: 'Chọn ít nhất một video' }, 400);
        if (vids.length > 50) return J({ error: 'Tối đa 50 video một lần' }, 400);
        const item = addItem({ kind: 'refdl', input: id, opts: { videos: vids }, title: `${vids.length} video · ${ch.title || ch.url}` });
        return J({ ok: true, item: jobOf(item) });
      }
      if (p === '/api/refs/reveal') {
        const ch = R.findChannel(R.loadRefs(), needId(b.id));
        if (!ch) return J({ error: 'Không thấy kênh' }, 404);
        const d = refDir(ch, { mkdir: true });
        openPath(d);
        return J({ ok: true });
      }
      return J({ error: 'Không có' }, 404);
    } catch (e) { return J({ error: e.message }, e.status || 500); }
  };
};
