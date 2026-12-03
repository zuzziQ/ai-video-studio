// S43 M285 / M287 · job nền của Kênh tham khảo (hàng đợi scripts/queue.mjs, loại `refscan` và `refdl`; lõi scripts/refs.mjs).
//   node scripts/refs_job.mjs scan <id kênh|all> [--auto]          quét lại danh sách video (--auto: chỉ kênh đang theo dõi đã tới lượt)
//   node scripts/refs_job.mjs download <id kênh> --videos a,b,c     tải video (≤ 1080p) vào <Kho thương hiệu>/Tham khao/<kênh>/ + .json cạnh file
// Tiến độ: "@@ <0..1> <bước>", lỗi "LỖI: …", kết quả "RESULT {…}" (giao thức của queue.mjs). Có video mới thì báo trên máy (notify.mjs).
// Huỷ: queue.mjs giết cả cây tiến trình; file đang tải nằm trong thư mục tạm .dl-* (dọn ở lần chạy sau, sweepTemp).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { findYtDlp, YTDLP_MISSING, YTDLP_UPDATE } from './style_segment.mjs';
import { workspaceFor, ensureWorkspace, sub, safeName, freeName } from './workspace.mjs';
import { notify } from './notify.mjs';
import { rmSync } from './fs_rm.mjs';
import * as R from './refs.mjs';

// AVS_FAKE_YTDLP = file .mjs giả yt-dlp (chỉ cho test, scripts/tests/refs_store.test.mjs): chạy bằng node, không cần cài yt-dlp
const ytdlp = () => (process.env.AVS_FAKE_YTDLP ? { bin: process.execPath, pre: [process.env.AVS_FAKE_YTDLP], version: 'fake' } : findYtDlp());
const say = (p, step) => console.log(`@@ ${Math.max(0, Math.min(0.999, p)).toFixed(3)} ${step}`);
const label = ch => ch.title || ch.handle || ch.url;

/** Thư mục Tham khao/<kênh>/ trong Kho của thương hiệu của kênh. */
export function refDir(ch, { mkdir = false } = {}) {
  const ws = mkdir ? ensureWorkspace(workspaceFor(ch.brand || '')) : workspaceFor(ch.brand || '');
  const d = path.join(sub(ws, 'ref', { mkdir }), safeName(label(ch)));
  if (mkdir) fs.mkdirSync(d, { recursive: true });
  return d;
}
/** Xoá thư mục tạm .dl-* sót lại (job bị huỷ / chết giữa chừng) cũ hơn `olderMs`. */
export function sweepTemp(dir, olderMs = 60e3) {
  let n = 0;
  let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return 0; }
  for (const e of ents) {
    if (!e.isDirectory() || !e.name.startsWith('.dl-')) continue;
    const abs = path.join(dir, e.name);
    try { if (Date.now() - fs.statSync(abs).mtimeMs < olderMs) continue; rmSync(abs, { recursive: true, force: true }); n++; } catch {}
  }
  return n;
}

async function scan(target, { auto = false } = {}) {
  const y = ytdlp(); if (!y) throw new Error('YTDLP_MISSING: ' + YTDLP_MISSING);
  const s = R.loadRefs();
  const list = target === 'all' ? (auto ? R.dueChannels(s) : s.channels) : [R.findChannel(s, target)].filter(Boolean);
  if (!list.length) { if (target !== 'all') throw new Error('Không thấy kênh'); console.log('RESULT ' + JSON.stringify({ scanned: 0, fresh: {} })); return; }
  const fresh = {}, errs = [];
  for (let i = 0; i < list.length; i++) {
    const ch = list[i];
    say(i / list.length, `Đọc kênh ${label(ch)} (${i + 1}/${list.length})`);
    let info = {}, videos = [], err = null;
    for (const tab of ch.tabs?.length ? ch.tabs : [ch.url]) {
      try {
        const out = await R.runYtDlp(y, R.listArgs(tab), { timeout: 90e3 });
        const r = R.parseListing(JSON.parse(out), { platform: ch.platform, tab });
        info = { ...r.info, ...Object.fromEntries(Object.entries(info).filter(([, v]) => v)) };
        const have = new Set(videos.map(v => v.id));
        videos.push(...r.videos.filter(v => !have.has(v.id)));
      } catch (e) {
        // tab Shorts / Streams có thể không có ở kênh này: chỉ là lỗi khi mọi tab đều hỏng
        err = e.message;
      }
    }
    if (!videos.length && err) {
      errs.push(`${label(ch)}: ${err}`);
      R.mutateRefs(st => { const c = R.findChannel(st, ch.id); if (c) Object.assign(c, { err: `${err}. Thử cập nhật yt-dlp ("${YTDLP_UPDATE}") rồi làm mới.`, tried: new Date().toISOString(), ...(auto ? { scanned: new Date().toISOString() } : {}) }); });
      continue;
    }
    // video mới nhất trước: tab Video và Shorts gộp lại thì xếp theo ngày nếu có, không thì giữ thứ tự đọc
    if (videos.some(v => v.date)) videos.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const got = R.mutateRefs(st => { const c = R.findChannel(st, ch.id); return c ? R.mergeScan(c, info, videos) : []; });
    if (got.length) fresh[ch.id] = got.length;
    if (got.length) await notify(`Kênh ${label({ ...ch, ...info })} có ${got.length} video mới`, got.slice(0, 3).map(v => v.title).join(' · '));
  }
  if (errs.length === list.length) throw new Error(errs[0]);
  console.log('RESULT ' + JSON.stringify({ scanned: list.length - errs.length, fresh, errors: errs }));
}

async function download(id, ids) {
  const y = ytdlp(); if (!y) throw new Error('YTDLP_MISSING: ' + YTDLP_MISSING);
  const s = R.loadRefs(), ch = R.findChannel(s, id);
  if (!ch) throw new Error('Không thấy kênh');
  const want = new Set(ids), vids = (ch.videos || []).filter(v => want.has(v.id));
  if (!vids.length) throw new Error('Chưa chọn video nào của kênh này');
  const dir = refDir(ch, { mkdir: true });
  sweepTemp(dir);
  const tmp = path.join(dir, `.dl-${process.pid}-${Date.now().toString(36)}`);
  const outs = [], errs = [];
  try {
    for (let i = 0; i < vids.length; i++) {
      const v = vids[i], base = i / vids.length, part = 1 / vids.length;
      say(base, `Tải ${i + 1}/${vids.length}: ${v.title.slice(0, 60)}`);
      rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
      let last = 0;
      try {
        await R.runYtDlp(y, R.dlArgs(v.url, tmp), { timeout: 30 * 60e3, onLine: l => { const p = R.dlPct(l); if (p != null && Date.now() - last > 800) { last = Date.now(); say(base + p * part * 0.95, `Tải ${i + 1}/${vids.length}: ${Math.round(p * 100)}%`); } } });
      } catch (e) { errs.push(`${v.title.slice(0, 50)}: ${e.message}`); continue; }
      const f = R.pickDownloaded(tmp);
      if (!f) { errs.push(`${v.title.slice(0, 50)}: yt-dlp không ra file video`); continue; }
      const name = freeName(dir, R.refFileName(v, path.extname(f).toLowerCase() || '.mp4')), dst = path.join(dir, name);
      fs.renameSync(f, dst);
      const meta = { source: v.url, id: v.id, title: v.title, channel: label(ch), channelUrl: ch.url, platform: ch.platform, views: v.views, likes: v.likes, comments: v.comments,
        duration: v.dur, published: v.date || null, downloaded: new Date().toISOString(), note: 'Video của người khác, chỉ để tham khảo (học cấu trúc, nhịp). Không đưa hình / tiếng vào video của bạn.' };
      fs.writeFileSync(dst.replace(/\.[^.]+$/, '.json'), JSON.stringify(meta, null, 1));
      R.mutateRefs(st => { const c = R.findChannel(st, ch.id), x = c?.videos.find(z => z.id === v.id); if (x) { x.dl = { file: dst, at: meta.downloaded }; x.isNew = false; c.newCount = c.videos.filter(z => z.isNew).length; } });
      outs.push(dst);
    }
  } finally { rmSync(tmp, { recursive: true, force: true }); }
  if (!outs.length) throw new Error(`Không tải được video nào. ${errs[0] || ''} Thử cập nhật yt-dlp ("${YTDLP_UPDATE}") rồi thử lại.`);
  await notify('Đã tải video tham khảo', `${outs.length}/${vids.length} video của ${label(ch)} vào Kho`);
  console.log('RESULT ' + JSON.stringify({ outputs: outs, dir, errors: errs }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(path.resolve(process.argv[1]))).href) {
  const [cmd, target] = process.argv.slice(2), arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
  const go = cmd === 'scan' ? scan(target || 'all', { auto: process.argv.includes('--auto') })
    : cmd === 'download' ? download(target, String(arg('--videos') || '').split(',').filter(Boolean))
    : Promise.reject(new Error('Lệnh lạ: dùng scan | download'));
  go.then(() => process.exit(0), e => { console.log('LỖI: ' + String(e.message || e).replace(/^YTDLP_MISSING: /, '')); process.exit(1); });
}
