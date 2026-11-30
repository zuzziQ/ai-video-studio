// S43 M285 / M287 · Kênh tham khảo: lưu kênh, danh sách video, điểm nổi bật, video mới, tải video về Kho/<thương hiệu>/Tham khao/.
// Kho dữ liệu: $AVS_HOME/refs.json (ghi dưới khoá refs.json.lock). File hỏng thì báo lỗi, không ghi đè (giữ bản .bad-<giờ>).
// Đọc kênh và tải video bằng yt-dlp (scripts/style_segment.mjs: findYtDlp, YTDLP_MISSING, YTDLP_UPDATE). Job nền: refscan, refdl
// (scripts/refs_job.mjs, hàng đợi scripts/queue.mjs). Route studio/routes/96_refs.mjs, giao diện studio/features/96_refs.js.
// Theo M344: video tải về chỉ để tham khảo (học cấu trúc, nhịp), không đưa hình / tiếng của người khác vào video của mình.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { retryBusy, withFileLock } from './file_lock.mjs';
import { rmSync } from './fs_rm.mjs';

export const AVS_HOME = () => process.env.AVS_HOME || path.join(os.homedir(), '.ai-video-studio');
export const REFS_FILE = () => path.join(AVS_HOME(), 'refs.json');
export const MAX_VIDEOS = 300;          // giữ tối đa bấy nhiêu video mỗi kênh (video đã tải luôn giữ)
export const SCAN_LIMIT = 40;           // mỗi lần quét đọc bấy nhiêu video mới nhất (mỗi tab)
export const MAX_CHANNELS = 100;
export const WATCH_HOURS = [3, 6, 12, 24];
export const DEFAULT_WATCH_HOURS = 6;
export const HOT = 2;                   // điểm nổi bật ≥ 2 = nổi bật (lượt xem / trung vị lượt xem của kênh)

// ---------- link kênh ----------
const HOSTS = [
  [/(^|\.)youtube\.com$/i, 'youtube'], [/^youtu\.be$/i, 'youtube'], [/(^|\.)tiktok\.com$/i, 'tiktok'],
  [/(^|\.)facebook\.com$/i, 'facebook'], [/^fb\.watch$/i, 'facebook'], [/(^|\.)instagram\.com$/i, 'instagram'],
];
export const PLATFORM_NAMES = { youtube: 'YouTube', tiktok: 'TikTok', facebook: 'Facebook', instagram: 'Instagram' };
const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });

/** Link kênh người dùng dán → { platform, url (chuẩn), key (chống trùng), tabs (link để quét) }. Sai thì ném lỗi .status 400. */
export function normChannelUrl(raw) {
  let s = String(raw || '').trim();
  if (!s) throw bad('Dán link kênh (YouTube, TikTok, Facebook, Instagram)');
  if (/^@[\w.-]{2,}$/.test(s)) s = 'https://www.youtube.com/' + s; // "@kenh" = kênh YouTube
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  let u; try { u = new URL(s); } catch { throw bad('Link không hợp lệ'); }
  if (!/^https?:$/.test(u.protocol)) throw bad('Chỉ nhận link http(s)');
  const host = u.hostname.replace(/^(www|m|vm|vt)\./i, '');
  const platform = HOSTS.find(([re]) => re.test(host))?.[1];
  if (!platform) throw bad('Chỉ nhận link kênh YouTube, TikTok, Facebook hoặc Instagram');
  const parts = u.pathname.split('/').filter(Boolean);
  if (platform === 'youtube') {
    // /@handle[/videos|/shorts|/streams], /channel/UC…, /c/name, /user/name
    let base = null;
    if (parts[0]?.startsWith('@')) base = [parts[0]];
    else if (['channel', 'c', 'user'].includes(parts[0]) && parts[1]) base = parts.slice(0, 2);
    if (!base) throw bad('Đây là link video, không phải link kênh. Dán link trang kênh (vd https://www.youtube.com/@tenkenh)');
    const url = 'https://www.youtube.com/' + base.join('/');
    const tab = parts[base.length];
    const tabs = ['videos', 'shorts', 'streams'].includes(tab) ? [`${url}/${tab}`] : [`${url}/videos`, `${url}/shorts`];
    return { platform, url, key: 'youtube:' + base.join('/').toLowerCase(), tabs };
  }
  if (platform === 'tiktok') {
    const h = parts.find(p => p.startsWith('@'));
    if (!h || parts.includes('video')) throw bad('Dán link trang kênh TikTok (vd https://www.tiktok.com/@tenkenh)');
    const url = 'https://www.tiktok.com/' + h;
    return { platform, url, key: 'tiktok:' + h.toLowerCase(), tabs: [url] };
  }
  if (!parts.length) throw bad('Dán link trang kênh, không phải trang chủ');
  if (platform === 'instagram' && ['p', 'reel', 'reels', 'tv'].includes(parts[0])) throw bad('Đây là link một bài, không phải link kênh Instagram');
  const url = `https://www.${platform}.com/${parts[0]}`;
  const tabs = platform === 'facebook' ? [`${url}/videos`] : [url];
  return { platform, url, key: `${platform}:${parts[0].toLowerCase()}`, tabs };
}

// ---------- đọc kết quả yt-dlp ----------
const num = v => (Number.isFinite(+v) && v !== null && v !== '' ? +v : null);
const str = (v, n = 300) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const httpUrl = v => (typeof v === 'string' && /^https:\/\//i.test(v) ? v.slice(0, 1000) : '');
function pickThumb(list) {
  if (!Array.isArray(list)) return '';
  const ok = list.filter(t => httpUrl(t?.url));
  // ảnh ngang khoảng 300–720 px là đủ cho lưới; không có cỡ thì lấy ảnh cuối (yt-dlp xếp nhỏ → lớn)
  const sized = ok.filter(t => num(t.width) && t.width >= 240 && t.width <= 800).sort((a, b) => a.width - b.width);
  return httpUrl((sized[0] || ok[ok.length - 1])?.url);
}
const isoDay = v => { const m = /^(\d{4})(\d{2})(\d{2})$/.exec(String(v || '')); return m ? `${m[1]}-${m[2]}-${m[3]}` : ''; };

/** JSON của `yt-dlp --flat-playlist -J <tab>` → { info, videos }. Đọc phòng vệ: trường thiếu / sai kiểu thì bỏ. */
export function parseListing(j, { platform = 'youtube', tab = '' } = {}) {
  if (!j || typeof j !== 'object') return { info: {}, videos: [] };
  const info = {
    title: str(j.channel || j.uploader || j.title, 120).replace(/ - (Videos|Shorts)$/i, ''),
    handle: str(j.uploader_id, 80), channelId: str(j.channel_id, 80),
    subs: num(j.channel_follower_count), avatar: pickThumb((j.thumbnails || []).filter(t => /avatar|s\d{2,4}-c|=s\d+/.test(String(t?.id || '') + String(t?.url || '')))) || '',
  };
  const shorts = /\/shorts$/.test(tab);
  const seen = new Set(), videos = [];
  for (const e of Array.isArray(j.entries) ? j.entries : []) {
    if (!e || typeof e !== 'object') continue;
    if (e._type === 'playlist' && Array.isArray(e.entries)) { videos.push(...parseListing(e, { platform, tab }).videos.filter(v => !seen.has(v.id) && seen.add(v.id))); continue; }
    const id = str(e.id, 80); if (!id || seen.has(id) || !/^[\w.-]+$/.test(id)) continue;
    if (e.live_status === 'is_upcoming' || e.live_status === 'is_live') continue;
    seen.add(id);
    let url = httpUrl(e.webpage_url) || httpUrl(e.url);
    if (platform === 'youtube') url = shorts ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`;
    if (!url) continue;
    videos.push({ id, title: str(e.title, 200) || id, url, dur: num(e.duration), views: num(e.view_count), likes: num(e.like_count), comments: num(e.comment_count),
      date: isoDay(e.upload_date) || (num(e.timestamp) ? new Date(e.timestamp * 1000).toISOString().slice(0, 10) : ''), thumb: pickThumb(e.thumbnails) || httpUrl(e.thumbnail),
      short: shorts || (num(e.duration) != null && e.duration <= 60 && platform !== 'youtube') || undefined });
  }
  return { info, videos };
}

// ---------- điểm nổi bật, thống kê ----------
export function median(xs) {
  const a = xs.filter(x => Number.isFinite(x)).sort((p, q) => p - q);
  if (!a.length) return null;
  const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
/** Gắn v.score = lượt xem / trung vị lượt xem của kênh (1 chữ số thập phân). Trung vị 0 hoặc không có lượt xem → null. */
export function scoreVideos(videos) {
  const med = median(videos.map(v => v.views));
  for (const v of videos) v.score = med && Number.isFinite(v.views) ? Math.round((v.views / med) * 10) / 10 : null;
  return med;
}
/** Số liệu cho phần "nghiên cứu kênh". */
export function channelStats(ch) {
  const vs = ch.videos || [], views = vs.map(v => v.views).filter(Number.isFinite), durs = vs.map(v => v.dur).filter(Number.isFinite);
  const cut = Date.now() - 90 * 864e5, recent = vs.filter(v => v.date && Date.parse(v.date) >= cut).length;
  return {
    videos: vs.length, medianViews: median(views), maxViews: views.length ? Math.max(...views) : null,
    hot: vs.filter(v => v.score >= HOT).length, shorts: vs.filter(v => v.short).length, downloaded: vs.filter(v => v.dl).length,
    medianDur: median(durs), perWeek: vs.some(v => v.date) ? Math.round((recent / (90 / 7)) * 10) / 10 : null,
    fresh: vs.filter(v => v.isNew).length,
  };
}

/** Gộp kết quả quét vào kênh. Video chưa từng thấy (sau lần quét đầu) → isNew. Trả danh sách video mới. Thuần, không I/O. */
export function mergeScan(ch, info, videos, now = new Date().toISOString()) {
  const old = new Map((ch.videos || []).map(v => [v.id, v]));
  const first = !ch.scanned, fresh = [];
  const next = videos.map(v => {
    const o = old.get(v.id);
    if (o) { old.delete(v.id); return { ...o, ...v, first: o.first, dl: o.dl || null, isNew: o.isNew || false }; }
    const n = { ...v, first: now, dl: null, isNew: !first };
    if (!first) fresh.push(n);
    return n;
  });
  // video không còn trong lần quét (cũ hơn SCAN_LIMIT, hoặc bị xoá): vẫn giữ, xếp sau
  const rest = [...old.values()];
  let all = [...next, ...rest];
  if (all.length > MAX_VIDEOS) { const keep = all.slice(0, MAX_VIDEOS), dl = all.slice(MAX_VIDEOS).filter(v => v.dl); all = [...keep, ...dl]; }
  scoreVideos(all);
  Object.assign(ch, {
    title: info.title || ch.title || ch.url, handle: info.handle || ch.handle || '', channelId: info.channelId || ch.channelId || '',
    subs: info.subs ?? ch.subs ?? null, avatar: info.avatar || ch.avatar || '', videos: all, scanned: now, err: null,
  });
  ch.newCount = all.filter(v => v.isNew).length;
  return fresh;
}

// ---------- kho refs.json ----------
const emptyStore = () => ({ version: 1, channels: [] });
function readStore({ forWrite = false } = {}) {
  const f = REFS_FILE();
  let txt;
  try { txt = retryBusy(() => fs.readFileSync(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return emptyStore(); throw e; }
  let j; try { j = JSON.parse(txt); } catch { j = null; }
  if (!j || !Array.isArray(j.channels)) {
    if (forWrite) { try { fs.copyFileSync(f, `${f}.bad-${Date.now()}`); } catch {} }
    throw bad('File kênh tham khảo (refs.json) bị hỏng. Đã giữ nguyên file; sửa tay hoặc đổi tên file rồi mở lại.', 500);
  }
  return j;
}
function writeStore(s) {
  const f = REFS_FILE(); fs.mkdirSync(path.dirname(f), { recursive: true });
  const t = `${f}.${process.pid}.${crypto.randomBytes(3).toString('hex')}.tmp`;
  fs.writeFileSync(t, JSON.stringify(s, null, 1));
  try { retryBusy(() => fs.renameSync(t, f)); } catch (e) { try { rmSync(t, { force: true }); } catch {} throw e; }
}
export const loadRefs = () => readStore();
/** Đọc – sửa – ghi dưới khoá (Studio, job nền cùng ghi). fn(store) trả về giá trị của mutateRefs. */
export function mutateRefs(fn) {
  return withFileLock(REFS_FILE() + '.lock', () => { const s = readStore({ forWrite: true }); const r = fn(s); writeStore(s); return r; });
}
export const findChannel = (s, id) => s.channels.find(c => c.id === id) || null;
export const validChannelId = id => typeof id === 'string' && /^[0-9a-f]{8}$/.test(id);

export function addChannel(rawUrl, { brand = '' } = {}) {
  const n = normChannelUrl(rawUrl);
  return mutateRefs(s => {
    const dup = s.channels.find(c => c.key === n.key);
    if (dup) { if (typeof brand === 'string') dup.brand = brand; return { channel: dup, existed: true }; }
    if (s.channels.length >= MAX_CHANNELS) throw bad(`Đã lưu tối đa ${MAX_CHANNELS} kênh. Xoá bớt kênh cũ trước.`);
    const ch = { id: crypto.randomBytes(4).toString('hex'), key: n.key, url: n.url, tabs: n.tabs, platform: n.platform, title: '', handle: '', brand: String(brand || ''),
      added: new Date().toISOString(), scanned: null, watch: false, watchHours: DEFAULT_WATCH_HOURS, err: null, videos: [], newCount: 0 };
    s.channels.unshift(ch);
    return { channel: ch, existed: false };
  });
}
export function removeChannel(id) { return mutateRefs(s => { const n = s.channels.length; s.channels = s.channels.filter(c => c.id !== id); return n !== s.channels.length; }); }
export function updateChannel(id, patch) {
  return mutateRefs(s => {
    const ch = findChannel(s, id); if (!ch) throw bad('Không thấy kênh', 404);
    if ('watch' in patch) ch.watch = !!patch.watch;
    if ('watchHours' in patch) ch.watchHours = WATCH_HOURS.includes(+patch.watchHours) ? +patch.watchHours : DEFAULT_WATCH_HOURS;
    if ('brand' in patch && typeof patch.brand === 'string') ch.brand = patch.brand.slice(0, 80);
    return ch;
  });
}
/** Bỏ dấu "mới": cả kênh hoặc một số video. */
export function markSeen(id, videoIds = null) {
  return mutateRefs(s => {
    const ch = findChannel(s, id); if (!ch) throw bad('Không thấy kênh', 404);
    const only = Array.isArray(videoIds) ? new Set(videoIds.map(String)) : null;
    for (const v of ch.videos || []) if (!only || only.has(v.id)) v.isNew = false;
    ch.newCount = ch.videos.filter(v => v.isNew).length;
    return ch.newCount;
  });
}
/** Kênh đang theo dõi đã tới lượt quét lại. */
export function dueChannels(s, now = Date.now()) {
  return s.channels.filter(c => c.watch && (!c.scanned || now - Date.parse(c.scanned) >= (c.watchHours || DEFAULT_WATCH_HOURS) * 3600e3));
}

// ---------- yt-dlp ----------
/** Chạy yt-dlp (không qua shell), trả stdout; `onChild` nhận tiến trình con (để huỷ). */
export function runYtDlp(y, args, { timeout = 120e3, onLine, onChild } = {}) {
  return new Promise((ok, fail) => {
    const p = spawn(y.bin, [...(y.pre || []), ...args], { windowsHide: true });
    onChild?.(p);
    let out = '', err = '', buf = '';
    const t = setTimeout(() => { try { p.kill(); } catch {} fail(new Error('yt-dlp chạy quá lâu, đã dừng')); }, timeout);
    p.stdout.on('data', d => { const s = d.toString(); out += s; if (onLine) { buf += s; const ls = buf.split(/\r?\n/); buf = ls.pop(); ls.forEach(onLine); } });
    p.stderr.on('data', d => { err = (err + d.toString()).slice(-20000); if (onLine) d.toString().split(/[\r\n]+/).filter(Boolean).forEach(onLine); });
    p.on('error', e => { clearTimeout(t); fail(e); });
    p.on('close', code => { clearTimeout(t); if (code === 0) ok(out); else fail(Object.assign(new Error(ytErr(err, code)), { code })); });
  });
}
export function ytErr(stderr, code) {
  const line = String(stderr || '').split(/\r?\n/).filter(l => /ERROR/.test(l)).pop() || `mã ${code}`;
  return line.replace(/^ERROR:\s*/, '').slice(0, 300);
}
export const listArgs = (tab, limit = SCAN_LIMIT) => ['--flat-playlist', '-J', '--no-warnings', '--playlist-end', String(limit), '--', tab];

/** Đường dẫn file mới tải xong trong thư mục tạm: video lớn nhất (bỏ .part, .ytdl). */
export function pickDownloaded(dir) {
  let ents = []; try { ents = fs.readdirSync(dir); } catch { return null; }
  const vids = ents.filter(n => /\.(mp4|mkv|webm|mov)$/i.test(n) && !/\.part$|\.ytdl$/i.test(n)).map(n => path.join(dir, n));
  return vids.sort((a, b) => fs.statSync(b).size - fs.statSync(a).size)[0] || null;
}
/** Tên file an toàn: "<tiêu đề> [<id>].mp4" (giữ dấu tiếng Việt, bỏ ký tự cấm). */
export function refFileName(v, ext = '.mp4') {
  const t = String(v.title || v.id).normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f#%]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).replace(/[. ]+$/, '') || 'video';
  return `${t} [${String(v.id).replace(/[^\w.-]/g, '').slice(0, 40)}]${ext}`;
}
export const dlArgs = (url, dir, node = process.execPath) => ['--no-playlist', '--newline', '--restrict-filenames', '--js-runtimes', `node:${node}`,
  '-f', 'bv*[height<=1080]+ba/b[height<=1080]/b', '--merge-output-format', 'mp4', '-o', path.join(dir, 'video.%(ext)s'), '--', url];
/** Dòng tiến độ "[download]  42.3% of …" → 0.423 */
export const dlPct = l => { const m = /^\[download\]\s+([\d.]+)%/.exec(l); return m ? Math.min(1, +m[1] / 100) : null; };
