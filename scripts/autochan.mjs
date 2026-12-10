// S47 M365 · Kênh tự động: hồ sơ kênh (chủ repo có quyền lấy video), phát hiện video mới, mẫu (vùng xoá, góc logo, vị trí sub),
// trạng thái từng video (mới → chờ → đang làm → chờ duyệt → duyệt / bỏ, hoặc lỗi).
// S49 M389: gộp Kênh tham khảo vào đây (một loại kênh): mỗi hồ sơ có danh sách video kèm số liệu (ch.list, đọc từ yt-dlp), công tắc
// báo video mới (ch.watch) và Tự tải (ch.auto). Kênh đã lưu trong refs.json chuyển sang một lần (migrateRefs), refs.json giữ nguyên.
// Kho: $AVS_HOME/autochan.json (khoá autochan.json.lock). File hỏng thì báo lỗi, không ghi đè (giữ bản .bad-<giờ>).
// Job nền (scripts/autochan_job.mjs, hàng đợi scripts/queue.mjs): `autoscan` (kiểm video mới), `autorun` (tải → dự án → mẫu → xuất).
// Route studio/routes/98_autochan.mjs. Kế hoạch docs/plans/luong-kenh-tu-dong.md.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { retryBusy, withFileLock } from './file_lock.mjs';
import { rmSync } from './fs_rm.mjs';
import { AVS_HOME, REFS_FILE, loadRefs, normChannelUrl, scoreVideos, channelStats, MAX_VIDEOS as MAX_LIST } from './refs.mjs';

export const AUTO_FILE = () => path.join(AVS_HOME(), 'autochan.json');
export const CHECK_HOURS = 6;            // kiểm mọi hồ sơ mỗi bấy nhiêu giờ khi Studio mở (và một lần lúc mở Studio)
export const MAX_PROFILES = 130;         // M389: gồm cả tối đa 100 kênh tham khảo chuyển sang
export const MAX_VIDEOS = 200;           // video đã thấy là mới, giữ trong hồ sơ (cũ nhất bỏ trước, trừ video đang làm / chờ duyệt)
export const MAX_KNOWN = 3000;           // id video đã biết (kể cả video có từ trước khi thêm hồ sơ)
export const AUTO_PER_SCAN = 10;         // Tự tải: tối đa bấy nhiêu video một hồ sơ mỗi lượt kiểm, còn lại để "mới"
export const STATES = ['new', 'queued', 'running', 'downloaded', 'review', 'approved', 'rejected', 'error'];
export const BUSY = ['queued', 'running'];
export const PROCESSABLE = ['new', 'downloaded'];   // mỗi video chỉ xử lý một lần: lỗi / đã duyệt / đã bỏ thì không chạy lại
export const LOGO_CORNERS = ['tl', 'tr', 'bl', 'br'];
export const WIPE_MODES = ['soft', 'delogo', 'blur'];
// M367 (chốt 2026-12-08): videowipe (engine ngoài, người dùng tự cài) được chạy hàng loạt ở đây; mặc định vẫn ffmpeg (nhanh, không cần cài)
export const WIPE_ENGINES = ['ffmpeg', 'videowipe'];
export const LANGS = ['vi', 'auto', 'en', 'zh', 'ja', 'ko', 'th', 'id', 'es', 'fr', 'de'];
export const CAPTION_STYLE = 'glow';     // chữ trắng, tấm tối mờ phía sau: đọc được trên mọi nền (kiểu `review` tô từ bằng màu thương hiệu, nền tối thì không đọc được)

const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });
export const validId = id => typeof id === 'string' && /^[0-9a-f]{8}$/.test(id);
export const validVideoId = v => typeof v === 'string' && /^[\w.-]{1,80}$/.test(v);

// ---------- mẫu ----------
const num = (v, lo, hi, d) => { const n = +v; return Number.isFinite(n) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, n)) : d; };
const r2 = n => Math.round(n * 100) / 100;
/** Mẫu người dùng gửi → mẫu đã kẹp. null / {} → null (chưa đặt mẫu). Vùng xoá theo % khung dự án (khung đã đổi sang 9:16 / 16:9). */
export function cleanTemplate(t) {
  if (!t || typeof t !== 'object' || !['wipe', 'logo', 'sub'].some(k => t[k] != null)) return null;
  const boxes = (Array.isArray(t.wipe?.boxes) ? t.wipe.boxes : []).slice(0, 8).map(b => {
    if (!b || typeof b !== 'object') return null;
    const x = r2(num(b.x, 0, 99, NaN)), y = r2(num(b.y, 0, 99, NaN));
    if (!Number.isFinite(x) || !Number.isFinite(y) || !(+b.w > 0) || !(+b.h > 0)) return null;
    // t0 / t1 (giây nguồn, references/wipe.md): thiếu hoặc sai (t1 không sau t0) thì vùng có hiệu lực cả video
    const t0 = r2(num(b.t0, 0, 86400, 0)), t1 = r2(num(b.t1, 0, 86400, NaN));
    return { x, y, w: r2(num(b.w, 1, 100 - x, 1)), h: r2(num(b.h, 1, 100 - y, 1)), ...(t1 > t0 ? { t0, t1 } : {}) };
  }).filter(Boolean);
  const lg = t.logo && typeof t.logo === 'object' ? t.logo : null, sb = t.sub && typeof t.sub === 'object' ? t.sub : {};
  return {
    wipe: { mode: WIPE_MODES.includes(t.wipe?.mode) ? t.wipe.mode : 'soft', engine: WIPE_ENGINES.includes(t.wipe?.engine) ? t.wipe.engine : 'ffmpeg', boxes },
    logo: lg && lg.on !== false ? { corner: LOGO_CORNERS.includes(lg.corner) ? lg.corner : 'tr', size: r2(num(lg.size, 5, 40, 16)), margin: r2(num(lg.margin, 0, 20, 4)) } : null,
    sub: { x: r2(num(sb.x, 5, 95, 50)), y: r2(num(sb.y, 5, 95, 78)), ...(sb.size != null ? { size: Math.round(num(sb.size, 28, 90, 54)) } : {}) },
    lang: LANGS.includes(t.lang) ? t.lang : 'vi',
  };
}

/**
 * M367 · engine videowipe: vùng có hiệu lực cả video → mặt nạ videowipe; vùng chỉ một đoạn (t0 / t1, vd. "N giây đầu") → vẫn xoá
 * bằng ffmpeg theo chế độ của mẫu, chạy trên MP4 đã sạch (videowipe chỉ nhận một mặt nạ cho cả video, không theo thời gian).
 */
export const splitWipe = boxes => ({ mask: boxes.filter(b => b.t1 == null), timed: boxes.filter(b => b.t1 != null) });

/** Khung thiết kế của engine (engine/engine.js: dọc 720x1280, ngang 1280x720, TL.design ghi đè). */
export const designOf = tl => (Array.isArray(tl.design) && tl.design.length === 2 ? tl.design : (tl.height || 720) > (tl.width || 1280) ? [720, 1280] : [1280, 720]);
/** Logo dùng được cho cảnh photo: file trong dự án (media/…); si:, emoji, http thì không. */
export const logoFile = l => (typeof l === 'string' && /^media\/[^\0]+\.(png|jpe?g|webp|svg|gif)$/i.test(l) && !l.includes('..') ? l : null);

/**
 * Áp mẫu lên dự án khởi đầu của scripts/new_project.mjs. Thuần: trả { tl, caps, notes } mới, không đổi đầu vào.
 *  - track chính một clip (cả video) gắn clip.bake.wipe (job nướng; render.mjs ensureWiped cũng tự nướng khi thiếu);
 *  - bỏ khung lưới, thẻ kết, nhạc nền, _starter (Studio không tự dựng lại theo gói khi mở);
 *  - logo thương hiệu: cảnh photo mode card suốt video ở góc đã chọn;
 *  - phụ đề: caption_style CAPTION_STYLE (khác 'none' kể cả khi video có chữ in sẵn), x / y cho mọi dòng.
 */
export function applyTemplate(tl0, caps0, tpl0, { count, video = null } = {}) {
  const tpl = cleanTemplate(tpl0);
  if (!tpl) throw new Error('Hồ sơ chưa đặt mẫu');
  const tl = structuredClone(tl0), caps = structuredClone(Array.isArray(caps0) ? caps0 : []), notes = [];
  const fps = tl.fps || 30, n = Math.floor(+count || 0);
  if (!(n > 0)) throw new Error('Dự án không có khung hình');
  const seq = tl.aroll?.frames;
  if (typeof seq !== 'string' || !seq) throw new Error('Dự án không có video chính');
  const dur = +(n / fps).toFixed(3);
  const clip = { src: { seq, fps, count: n }, ...(tl.audio?.voice ? { audio: tl.audio.voice } : {}), in: 0, out: dur };
  if (tpl.wipe.boxes.length) clip.bake = { wipe: { mode: tpl.wipe.mode, boxes: tpl.wipe.boxes.map(b => ({ ...b })) } };
  tl.clips = [clip];
  tl.duration = +dur.toFixed(2);
  const [DW, DH] = designOf(tl);
  tl.scenes = (tl.scenes || []).filter(s => s && !['frame_grid', 'title_card'].includes(s.type));
  const logo = logoFile(tl.brand?.logo);
  if (tpl.logo && logo) {
    const w = Math.round(DW * tpl.logo.size / 100), m = Math.round(DW * tpl.logo.margin / 100), c = tpl.logo.corner;
    tl.scenes.push({ type: 'photo', mode: 'card', t0: 0, t1: tl.duration, media: logo, fit: 'contain', kb: 0, fade: 0, keep: true, shadow: false, border_w: 0,
      card: { x: c[1] === 'l' ? m : DW - m - w, y: c[0] === 't' ? m : DH - m - w, w, h: w, r: 0 }, _auto: 'logo' });
  } else if (tpl.logo) notes.push(tl.brand?.logo ? 'Logo thương hiệu không phải file ảnh, không gắn được' : 'Thương hiệu chưa có logo, chưa gắn logo');
  if (tl.speech?.none || !caps.length) notes.push('Video không có lời, không có phụ đề');
  tl.caption_style = CAPTION_STYLE; delete tl.caption_prev;
  const x = Math.round(DW * tpl.sub.x / 100), y = Math.round(DH * tpl.sub.y / 100);
  for (const c of caps) { c.x = x; c.y = y; if (tpl.sub.size) c.size = tpl.sub.size; }
  if (tl.audio) tl.audio = { ...tl.audio, music: [] };
  delete tl._starter;
  tl._autochan = { ...(video || {}), template: tpl };
  return { tl, caps, notes };
}

// ---------- phát hiện video mới ----------
/**
 * Gộp kết quả quét vào hồ sơ. Lần quét đầu chỉ ghi nhận id đã có (không kéo cả kênh). Lần sau: video chưa biết, không cũ hơn ngày thêm
 * hồ sơ → thêm vào ch.videos ở trạng thái 'new'. Trả danh sách video mới. Thuần, không I/O.
 * Mốc ghi nhận `ch.based` chỉ đặt ở lần kiểm thành công đủ mọi tab (`complete`): lần đầu lỗi (cả kênh hay một tab Video / Shorts) thì
 * chưa có mốc, lần kiểm sau vẫn là lần ghi nhận, không coi video cũ của tab hỏng là mới (`scanned` chỉ để hẹn lần kiểm).
 */
export function mergeFound(ch, info, videos, now = new Date().toISOString(), { complete = true } = {}) {
  mergeList(ch, videos);
  if (info.subs != null) ch.subs = info.subs;
  const known = new Set(ch.known || []), first = !ch.based, fresh = [];
  const have = new Set((ch.videos || []).map(v => v.id)); // M389: video đã chọn tay từ danh sách trước khi quét thấy
  if (first && !complete) {
    Object.assign(ch, { title: info.title || ch.title || ch.url, scanned: now, err: 'Lần kiểm đầu chưa đọc đủ kênh (một tab lỗi), sẽ ghi nhận lại ở lần kiểm sau' });
    return fresh;
  }
  const addedDay = String(ch.added || '').slice(0, 10);
  for (const v of videos) {
    if (!v || !validVideoId(v.id) || known.has(v.id)) continue;
    known.add(v.id);
    if (first || have.has(v.id) || (v.date && addedDay && v.date < addedDay)) continue;
    fresh.push({ id: v.id, title: v.title || v.id, url: v.url, date: v.date || '', thumb: v.thumb || '', dur: v.dur ?? null, short: v.short || undefined, found: now, state: 'new' });
  }
  const all = [...fresh, ...(ch.videos || [])];
  if (all.length > MAX_VIDEOS) {
    const keep = all.slice(0, MAX_VIDEOS), stuck = all.slice(MAX_VIDEOS).filter(v => BUSY.includes(v.state) || v.state === 'review');
    ch.videos = [...keep, ...stuck];
    // mỗi video chỉ xử lý một lần: video đã xử lý bị bỏ khỏi hồ sơ vẫn còn trong danh sách kênh, nhớ id để không chọn lại được
    const done = all.slice(MAX_VIDEOS).filter(v => !PROCESSABLE.includes(v.state) && !stuck.includes(v)).map(v => v.id);
    if (done.length) ch.done = [...(ch.done || []), ...done].slice(-MAX_KNOWN);
    // video đã tải bị bỏ khỏi hồ sơ: giữ đường dẫn ở danh sách kênh để không tải lại
    for (const v of all.slice(MAX_VIDEOS)) { const l = v.file && !stuck.includes(v) && (ch.list || []).find(x => x.id === v.id); if (l) l.dl ||= { file: v.file, at: v.at || now }; }
  } else ch.videos = all;
  Object.assign(ch, { known: [...known].slice(-MAX_KNOWN), title: info.title || ch.title || ch.url, handle: info.handle || ch.handle || '', avatar: info.avatar || ch.avatar || '', scanned: now, based: ch.based || now, err: null });
  return fresh;
}
export const counts = ch => {
  const vs = ch.videos || [], by = s => vs.filter(v => v.state === s).length;
  return { fresh: vs.filter(v => v.state === 'new' && !v.seen).length, busy: vs.filter(v => BUSY.includes(v.state)).length, review: by('review'), downloaded: by('downloaded'), error: by('error') };
};
/** Hồ sơ đã tới lượt kiểm (mọi hồ sơ, CHECK_HOURS một lần). */
export const dueProfiles = (s, now = Date.now()) => s.channels.filter(c => watched(c) && (!c.scanned || now - Date.parse(c.scanned) >= CHECK_HOURS * 3600e3));
/** Kênh được kiểm định kỳ: bật báo video mới hoặc Tự tải (hồ sơ trước M389 không có `watch` = đang báo). */
export const watched = c => c.watch !== false || !!c.auto;

// ---------- danh sách video của kênh (số liệu, M389) ----------
/** Gộp kết quả đọc kênh vào ch.list (giữ video cũ không còn trong lần đọc, tối đa MAX_LIST, video đã tải luôn giữ), tính điểm nổi bật. */
export function mergeList(ch, videos) {
  const old = new Map((ch.list || []).map(v => [v.id, v]));
  const next = [];
  for (const v of videos) {
    if (!v || !validVideoId(v.id)) continue;
    const o = old.get(v.id); old.delete(v.id);
    next.push({ ...o, ...v, ...(o?.dl ? { dl: o.dl } : {}) });
  }
  let all = [...next, ...old.values()];
  if (all.length > MAX_LIST) all = [...all.slice(0, MAX_LIST), ...all.slice(MAX_LIST).filter(v => v.dl)];
  scoreVideos(all);
  ch.list = all;
}
/** Danh sách video gửi cho giao diện: số liệu (ch.list) ghép với trạng thái xử lý (ch.videos). */
export function listVideos(ch, exists = f => fs.existsSync(f)) {
  const st = new Map((ch.videos || []).map(v => [v.id, v])), done = new Set(ch.done || []);
  const row = (l, v) => {
    const file = v?.file || l.dl?.file;
    return { id: l.id, title: l.title || l.id, url: l.url, date: l.date || '', thumb: l.thumb || '', dur: l.dur ?? null, short: l.short || undefined, views: l.views ?? null, score: l.score ?? null,
      state: v?.state || (done.has(l.id) ? 'done' : null), dl: !!(file && exists(file)), isNew: v?.state === 'new' && !v.seen, error: v?.error || null, job: v?.job || null };
  };
  const rows = (ch.list || []).map(l => { const v = st.get(l.id); st.delete(l.id); return row(l, v); });
  return [...[...st.values()].map(v => row(v, v)), ...rows]; // video chỉ có trong ch.videos (hồ sơ chưa đọc lại từ M389) xếp trước
}
/** Đã mở danh sách: bỏ dấu "video mới" của kênh (video vẫn ở trạng thái 'new', còn xử lý được). */
export function markSeen(id) {
  return mutateAuto(s => { let n = 0; for (const v of needProfile(s, id).videos || []) if (v.state === 'new' && !v.seen) { v.seen = true; n++; } return n; });
}

// ---------- chuyển kênh đã lưu của Kênh tham khảo (M389) ----------
const pickListed = v => ({ id: v.id, title: v.title || v.id, url: v.url, date: v.date || '', thumb: v.thumb || '', dur: v.dur ?? null, short: v.short || undefined,
  views: v.views ?? null, likes: v.likes ?? null, comments: v.comments ?? null });
/**
 * Kênh trong refs.json → hồ sơ autochan.json, một lần (đánh dấu refsMigrated): Tự tải TẮT, chưa có mẫu, báo video mới theo "Theo dõi" cũ,
 * video đã biết không coi là mới. Kênh đã có hồ sơ (cùng key) thì chỉ thêm danh sách video, giữ nguyên cài đặt. refs.json không bị sửa
 * hay xoá. refs.json / autochan.json hỏng thì ném lỗi, không ghi gì. Trả { moved, merged, skipped }.
 */
export function migrateRefs() {
  const none = { moved: 0, merged: 0, skipped: [] };
  if (!fs.existsSync(REFS_FILE()) || loadAuto().refsMigrated) return none;
  const refs = loadRefs();
  return mutateAuto(s => {
    if (s.refsMigrated) return none;
    const now = new Date().toISOString(), out = { moved: 0, merged: 0, skipped: [] };
    for (const c of refs.channels) {
      let n; try { n = normChannelUrl(c?.url); } catch { out.skipped.push(String(c?.url || c?.title || '?').slice(0, 200)); continue; }
      const vids = (Array.isArray(c.videos) ? c.videos : []).filter(v => v && validVideoId(v.id) && v.url);
      let ch = s.channels.find(x => x.key === n.key);
      if (!ch) {
        ch = { id: validId(c.id) && !findProfile(s, c.id) ? c.id : crypto.randomBytes(4).toString('hex'), key: n.key, url: n.url, tabs: c.tabs?.length ? c.tabs : n.tabs, platform: n.platform,
          title: c.title || '', handle: c.handle || '', avatar: c.avatar || '', brand: String(c.brand || '').slice(0, 80), rights: { at: now, from: 'refs' }, auto: false, watch: !!c.watch,
          template: null, added: c.added || now, scanned: c.scanned || null, based: c.scanned || null, err: null, known: vids.map(v => v.id).slice(-MAX_KNOWN), videos: [] };
        s.channels.push(ch); out.moved++;
        for (const v of vids) if (v.isNew && !v.dl) { const { views, likes, comments, ...base } = pickListed(v); ch.videos.push({ ...base, found: v.first || now, state: 'new' }); }
      } else out.merged++;
      if (c.subs != null) ch.subs ??= c.subs;
      mergeList(ch, vids.map(pickListed));
      const dl = new Map(vids.filter(v => v.dl?.file).map(v => [v.id, v.dl]));
      for (const l of ch.list) if (!l.dl && dl.has(l.id)) l.dl = dl.get(l.id);
    }
    s.refsMigrated = { at: now, ...out };
    return out;
  });
}

/**
 * Video đang chờ / đang làm mà việc của nó không còn trong hàng đợi (bị huỷ, Studio tắt giữa chừng rồi bị xoá) → lỗi, không tự chạy lại.
 * jobState(id) → trạng thái việc trong hàng đợi hoặc null. Video vừa xếp chưa kịp ghi mã việc: chờ 2 phút. Trả số video đã đổi.
 */
export function reconcile(s, jobState, now = Date.now()) {
  let n = 0;
  for (const ch of s.channels) for (const v of ch.videos || []) {
    if (!BUSY.includes(v.state)) continue;
    const st = v.job ? jobState(v.job) : null;
    if (st && ['queued', 'running', 'paused'].includes(st)) continue;
    if (!v.job && now - Date.parse(v.at || 0) < 120e3) continue;
    // M389: việc chỉ tải về Kho bị huỷ / mất thì video về 'new' (chưa xử lý gì, vẫn chọn lại được)
    Object.assign(v, { state: v.only ? 'new' : 'error', only: undefined, error: st === 'cancelled' ? 'Đã huỷ' : st === 'error' ? (v.error || 'Việc lỗi') : 'Việc không còn trong hàng đợi (bị huỷ hoặc xoá)', at: new Date(now).toISOString() });
    n++;
  }
  return n;
}

// ---------- kho autochan.json ----------
const emptyStore = () => ({ version: 1, channels: [] });
function readStore({ forWrite = false } = {}) {
  const f = AUTO_FILE();
  let txt;
  try { txt = retryBusy(() => fs.readFileSync(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return emptyStore(); throw e; }
  let j; try { j = JSON.parse(txt); } catch { j = null; }
  if (!j || !Array.isArray(j.channels)) {
    if (forWrite) { try { fs.copyFileSync(f, `${f}.bad-${Date.now()}`); } catch {} }
    throw bad('File kênh tự động (autochan.json) bị hỏng. Đã giữ nguyên file; sửa tay hoặc đổi tên file rồi mở lại.', 500);
  }
  return j;
}
function writeStore(s) {
  const f = AUTO_FILE(); fs.mkdirSync(path.dirname(f), { recursive: true });
  const t = `${f}.${process.pid}.${crypto.randomBytes(3).toString('hex')}.tmp`;
  fs.writeFileSync(t, JSON.stringify(s, null, 1));
  try { retryBusy(() => fs.renameSync(t, f)); } catch (e) { try { rmSync(t, { force: true }); } catch {} throw e; }
}
export const loadAuto = () => readStore();
export function mutateAuto(fn) {
  return withFileLock(AUTO_FILE() + '.lock', () => { const s = readStore({ forWrite: true }); const r = fn(s); writeStore(s); return r; });
}
export const findProfile = (s, id) => s.channels.find(c => c.id === id) || null;
export const findVideo = (ch, vid) => (ch?.videos || []).find(v => v.id === vid) || null;
const needProfile = (s, id) => { const ch = findProfile(s, id); if (!ch) throw bad('Không thấy hồ sơ kênh', 404); return ch; };

export function addProfile(rawUrl, { brand = '', rights = false, auto = false } = {}) {
  if (rights !== true) throw bad('Xác nhận "Tôi có quyền lấy video của kênh này" trước khi thêm kênh');
  const n = normChannelUrl(rawUrl);
  return mutateAuto(s => {
    const dup = s.channels.find(c => c.key === n.key);
    if (dup) return { channel: dup, existed: true };
    if (s.channels.length >= MAX_PROFILES) throw bad(`Đã có tối đa ${MAX_PROFILES} hồ sơ. Xoá bớt hồ sơ cũ trước.`);
    const now = new Date().toISOString();
    const ch = { id: crypto.randomBytes(4).toString('hex'), key: n.key, url: n.url, tabs: n.tabs, platform: n.platform, title: '', handle: '', avatar: '', brand: String(brand || '').slice(0, 80),
      rights: { at: now }, auto: !!auto, watch: true, template: null, added: now, scanned: null, based: null, err: null, known: [], videos: [] };
    s.channels.unshift(ch);
    return { channel: ch, existed: false };
  });
}
export function removeProfile(id) {
  return mutateAuto(s => {
    const ch = findProfile(s, id); if (!ch) return false;
    if ((ch.videos || []).some(v => BUSY.includes(v.state))) throw bad('Hồ sơ đang có video chờ xử lý hoặc đang làm, đợi xong hoặc huỷ việc trước', 409);
    s.channels = s.channels.filter(c => c.id !== id); return true;
  });
}
/** patch: { auto?, watch?, brand?, template? (null = bỏ mẫu) } */
export function updateProfile(id, patch) {
  return mutateAuto(s => {
    const ch = needProfile(s, id);
    if ('auto' in patch) ch.auto = !!patch.auto;
    if ('watch' in patch) ch.watch = !!patch.watch;
    if ('brand' in patch && typeof patch.brand === 'string') ch.brand = patch.brand.slice(0, 80);
    if ('template' in patch) ch.template = patch.template == null ? null : cleanTemplate(patch.template);
    return ch;
  });
}
/**
 * Giữ chỗ để xếp việc: chỉ video 'new' / 'downloaded', hoặc video trong danh sách kênh chưa từng xử lý (M389: được thêm vào ch.videos).
 * only = chỉ tải về Kho, không xử lý. Trả trạng thái cũ (null = vừa thêm), để unclaim nếu không xếp được.
 */
export function claimVideo(id, vid, { only = false } = {}) {
  return mutateAuto(s => {
    const ch = needProfile(s, id);
    let v = findVideo(ch, vid), added = false;
    if (!v) {
      const l = (ch.list || []).find(x => x.id === vid);
      if (!l) throw bad('Không thấy video trong hồ sơ', 404);
      if ((ch.done || []).includes(vid)) throw bad(`Video "${String(l.title).slice(0, 40)}" đã xử lý (mỗi video chỉ xử lý một lần)`, 409);
      const { views, likes, comments, score, dl, ...base } = l;
      v = { ...base, found: new Date().toISOString(), state: 'new', seen: true };
      ch.videos = [v, ...(ch.videos || [])]; added = true;
    }
    if (!PROCESSABLE.includes(v.state)) throw bad(`Video "${String(v.title).slice(0, 40)}" đã xử lý hoặc đang làm (mỗi video chỉ xử lý một lần)`, 409);
    // file đã có sẵn (kể cả video Kênh tham khảo từng tải, ghi ở danh sách kênh): dùng lại, không tải lần nữa
    const kept = [v.file, (ch.list || []).find(x => x.id === vid)?.dl?.file].find(f => f && fs.existsSync(f));
    if (kept) v.file = kept;
    if (only && kept) throw bad(`Video "${String(v.title).slice(0, 40)}" đã tải về Kho rồi`, 409);
    const prev = added ? null : v.state;
    Object.assign(v, { state: 'queued', job: null, error: null, only: only || undefined, seen: true, at: new Date().toISOString() });
    return prev;
  });
}
/** Không xếp được việc: trả video về trạng thái trước claimVideo. */
export function unclaimVideo(id, vid, prev) {
  return mutateAuto(s => {
    const ch = findProfile(s, id), v = findVideo(ch, vid);
    if (!v) return;
    if (prev === null) ch.videos = ch.videos.filter(x => x !== v);
    else Object.assign(v, { state: prev, only: undefined, at: new Date().toISOString() });
  });
}
export function patchVideo(id, vid, patch) {
  return mutateAuto(s => { const v = findVideo(findProfile(s, id), vid); if (v) Object.assign(v, patch); return v ? { ...v } : null; });
}
/** Duyệt / Bỏ: chỉ video đang chờ duyệt (hoặc đổi ý giữa duyệt và bỏ). */
export function reviewVideo(id, vid, action) {
  if (!['approve', 'reject'].includes(action)) throw bad('Lệnh lạ: approve | reject');
  return mutateAuto(s => {
    const v = findVideo(needProfile(s, id), vid);
    if (!v) throw bad('Không thấy video trong hồ sơ', 404);
    if (!['review', 'approved', 'rejected'].includes(v.state)) throw bad('Video chưa xuất xong, chưa duyệt được', 409);
    Object.assign(v, { state: action === 'approve' ? 'approved' : 'rejected', reviewed: new Date().toISOString() });
    return { ...v };
  });
}
/** Hồ sơ gửi cho giao diện: bỏ known / tabs / key, kèm số đếm. */
// S48 M382: điểm QC của một video đã xuất (autopilot ghi <dự án>/.studio/qc.json): { score 0-100, issues: số lỗi chưa tự sửa } hoặc null.
// Chỉ đọc đúng tên file đó trong thư mục dự án đã ghi ở hồ sơ.
export function qcOf(v, { read = f => JSON.parse(fs.readFileSync(f, 'utf8')) } = {}) {
  if (!v || typeof v.project !== 'string' || !v.project) return null;
  try {
    const q = read(path.join(v.project, '.studio', 'qc.json')), s = Number(q?.score);
    if (!Number.isFinite(s)) return null;
    return { score: Math.max(0, Math.min(100, Math.round(s))), issues: (Array.isArray(q.issues) ? q.issues : []).filter(i => !i?.fixed).length };
  } catch { return null; }
}
/** Tóm tắt QC của một kênh: video đã xuất xong (chờ duyệt / đã duyệt) có điểm → { n, min, avg } hoặc null. */
export function qcSummary(videos, o) {
  const sc = (videos || []).filter(v => v && (v.state === 'review' || v.state === 'approved')).map(v => qcOf(v, o)).filter(Boolean).map(q => q.score);
  return sc.length ? { n: sc.length, min: Math.min(...sc), avg: Math.round(sc.reduce((a, b) => a + b, 0) / sc.length) } : null;
}
export function summary(ch, { videos = false } = {}) {
  const { known, tabs, key, list, done, videos: vs, ...rest } = ch;
  return { ...rest, watch: ch.watch !== false, counts: counts(ch), stats: channelStats({ videos: listVideos(ch) }), ...(videos ? { videos: vs || [] } : {}) };
}
