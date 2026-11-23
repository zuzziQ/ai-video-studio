// S42 M272 · Đọc / ghi lại `wipe_plan.json` của videowipe (engine ngoài, GPL-3.0, người dùng tự cài; C54: không chép mã của họ,
// chỉ đọc file JSON nó ghi ra). Hàm thuần, dùng chung cho job `wipe` (scripts/wipe_job.mjs), route studio/routes/94_wipe.mjs và test.
// Định dạng đã đối chiếu: videowipe 0.11.1 (schema_version 1–3): { kind: 'wipe_plan', schema_version, source: { width, height, fps,
// frame_count, … }, tracks: [{ id, type, label, action: remove|keep|protect, bbox: [x1, y1, x2, y2] (điểm ảnh, gồm cả mép),
// segments: [[khung đầu, khung cuối) …], … }], … }. Đọc phòng vệ (skill robust-llm): tên trường lỏng, thiếu trường, giá trị ngoài
// khung bị kẹp hoặc bỏ kèm cảnh báo. Plan không nhận ra được (kind khác, schema lạ, thiếu tracks / cỡ khung) → lỗi "chưa hỗ trợ", không đoán.
//   track chung với M271: { id, kind: subtitle|logo|timestamp|other, label, box: { x, y, w, h } (% khung), f: [[s, e)] (khung của
//   MP4 đoạn clip, 0 = khung n0), t: [[giây nguồn, giây nguồn]], action: remove|keep, protect?, conf }
export const KINDS = ['subtitle', 'logo', 'timestamp', 'other'];
export const KIND_VI = { subtitle: 'Phụ đề', logo: 'Logo', timestamp: 'Giờ quay', other: 'Chữ khác' };
export const UNSUPPORTED = 'Bản videowipe này chưa được hỗ trợ';
const MAX_TRACKS = 64;
const r2 = v => Math.round(v * 100) / 100;
const num = v => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? +v : NaN);
const pick = (o, ...ks) => { for (const k of ks) if (o && o[k] != null) return o[k]; return undefined; };
const int = v => { const x = num(v); return Number.isFinite(x) ? Math.round(x) : NaN; };

/** chuỗi / Buffer / object → object; JSON hỏng → null (BOM, dấu phẩy thừa cuối mảng / object được bỏ qua) */
export function looseJson(raw) {
  if (raw && typeof raw === 'object' && !Buffer.isBuffer(raw)) return raw;
  const s = String(raw ?? '').replace(/^﻿/, '').trim();
  try { return JSON.parse(s); } catch {}
  try { return JSON.parse(s.replace(/,\s*([\]}])/g, '$1')); } catch { return null; }
}
export function kindOf(v) {
  const s = String(v ?? '').toLowerCase();
  if (/sub|caption|phụ đề/.test(s)) return 'subtitle';
  if (/logo|water|brand|mark/.test(s)) return 'logo';
  if (/time|date|clock|stamp/.test(s)) return 'timestamp';
  return 'other';
}
export const idOf = t => { const v = pick(t, 'id', 'track_id', 'trackId'); return v == null ? '' : String(v).slice(0, 80); };

// bbox [x1, y1, x2, y2] (gồm mép), { x1, y1, x2, y2 } hoặc { x, y, w, h } → điểm ảnh đã kẹp trong khung W×H, hoặc null
function bboxPx(b, W, H) {
  let x1, y1, x2, y2;
  if (Array.isArray(b) && b.length === 4) [x1, y1, x2, y2] = b.map(num);
  else if (b && typeof b === 'object') {
    if (b.x1 != null) ({ x1, y1, x2, y2 } = { x1: num(b.x1), y1: num(b.y1), x2: num(b.x2), y2: num(b.y2) });
    else { x1 = num(b.x); y1 = num(b.y); x2 = x1 + num(pick(b, 'w', 'width')) - 1; y2 = y1 + num(pick(b, 'h', 'height')) - 1; }
  } else return null;
  if (![x1, y1, x2, y2].every(Number.isFinite)) return null;
  x1 = Math.max(0, Math.min(W - 1, x1)); x2 = Math.max(0, Math.min(W - 1, x2));
  y1 = Math.max(0, Math.min(H - 1, y1)); y2 = Math.max(0, Math.min(H - 1, y2));
  return x2 >= x1 && y2 >= y1 ? { x1, y1, x2, y2 } : null;
}
// đoạn [s, e) theo khung: [s, e] hoặc { start, end } / { s, e }; kẹp trong 0…F, bỏ đoạn rỗng, gộp đoạn chồng nhau
function segs(v, F) {
  if (v == null) return F > 0 ? [[0, F]] : [];
  if (!Array.isArray(v)) return null;
  const out = [];
  for (const x of v) {
    const s = int(Array.isArray(x) ? x[0] : pick(x, 'start', 's', 'from')), e = int(Array.isArray(x) ? x[1] : pick(x, 'end', 'e', 'to'));
    if (!Number.isFinite(s) || !Number.isFinite(e)) continue;
    const a = Math.max(0, s), b = F > 0 ? Math.min(F, e) : e;
    if (b > a) out.push([a, b]);
  }
  out.sort((p, q) => p[0] - q[0]);
  const m = [];
  for (const p of out) { const l = m[m.length - 1]; if (l && p[0] <= l[1]) l[1] = Math.max(l[1], p[1]); else m.push([...p]); }
  return m;
}

/**
 * plan videowipe → { ok: true, schema, src: { w, h, fps, frames }, tracks, warnings } | { ok: false, error }
 * opt.t0 = giây nguồn của khung 0 (đầu đoạn clip); opt.fps = fps của chuỗi khung (thiếu thì lấy của plan)
 */
export function parsePlan(raw, opt = {}) {
  const p = looseJson(raw);
  if (!p || typeof p !== 'object' || Array.isArray(p)) return { ok: false, error: 'wipe_plan.json hỏng hoặc rỗng' };
  const kind = pick(p, 'kind', 'type');
  if (kind != null && kind !== 'wipe_plan') return { ok: false, error: `${UNSUPPORTED} (kind "${String(kind).slice(0, 30)}")` };
  const schema = pick(p, 'schema_version', 'schemaVersion', 'version');
  if (!Number.isInteger(schema) || schema < 1 || schema > 3) return { ok: false, error: `${UNSUPPORTED} (schema_version ${JSON.stringify(schema ?? null).slice(0, 20)})` };
  const tracks = pick(p, 'tracks', 'track');
  if (!Array.isArray(tracks)) return { ok: false, error: `${UNSUPPORTED} (không có danh sách tracks)` };
  const so = pick(p, 'source', 'video') || {};
  const W = int(pick(so, 'width', 'w')), H = int(pick(so, 'height', 'h')), F = int(pick(so, 'frame_count', 'frames', 'nb_frames'));
  if (!(W > 0 && H > 0)) return { ok: false, error: `${UNSUPPORTED} (thiếu cỡ khung của video nguồn)` };
  const pfps = num(pick(so, 'fps', 'frame_rate')), fps = num(opt.fps) > 0 ? +opt.fps : pfps > 0 ? pfps : 30, t0 = num(opt.t0) || 0;
  const frames = F > 0 ? F : 0, warnings = [], out = [], seen = new Set();
  for (const t of tracks.slice(0, MAX_TRACKS)) {
    if (!t || typeof t !== 'object') { warnings.push('Bỏ một track không phải object'); continue; }
    const id = idOf(t);
    if (!id || seen.has(id)) { warnings.push(`Bỏ track thiếu id hoặc trùng id (${id || '?'})`); continue; }
    const bb = bboxPx(pick(t, 'bbox', 'box', 'rect'), W, H);
    if (!bb) { warnings.push(`Bỏ track ${id}: vùng không hợp lệ`); continue; }
    const f = segs(pick(t, 'segments', 'ranges', 'spans'), frames);
    if (!f) { warnings.push(`Bỏ track ${id}: khoảng thời gian không hợp lệ`); continue; }
    if (!f.length) { warnings.push(`Bỏ track ${id}: không có khung nào`); continue; }
    seen.add(id);
    const a = String(pick(t, 'action') ?? '').toLowerCase();
    if (a && !['remove', 'keep', 'protect'].includes(a)) warnings.push(`Track ${id}: hành động "${a.slice(0, 20)}" lạ, để Giữ`);
    const conf = num(pick(t, 'confidence', 'score'));
    out.push({
      id, kind: kindOf(pick(t, 'type', 'kind', 'category') ?? pick(t, 'label')), label: String(pick(t, 'label') ?? '').slice(0, 60),
      box: { x: r2(bb.x1 / W * 100), y: r2(bb.y1 / H * 100), w: r2((bb.x2 - bb.x1 + 1) / W * 100), h: r2((bb.y2 - bb.y1 + 1) / H * 100) },
      f, t: f.map(([s, e]) => [r2(t0 + s / fps), r2(t0 + e / fps)]),
      action: a === 'remove' ? 'remove' : 'keep', ...(a === 'protect' ? { protect: true } : {}),
      conf: Number.isFinite(conf) ? Math.max(0, Math.min(1, r2(conf))) : null,
    });
  }
  if (tracks.length > MAX_TRACKS) warnings.push(`Chỉ đọc ${MAX_TRACKS}/${tracks.length} track đầu`);
  return { ok: true, schema, src: { w: W, h: H, fps: pfps > 0 ? pfps : null, frames }, tracks: out, warnings };
}

/** lựa chọn từ Studio → { id: 'remove' | 'keep' } chỉ gồm id có trong danh sách track (ids) */
export function normActions(raw, ids) {
  const ok = new Set(ids), out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw)) if (ok.has(k)) out[k] = v === 'remove' ? 'remove' : 'keep';
  return out;
}

/**
 * plan gốc + lựa chọn đã duyệt → plan mới để chạy `--plan` (chỉ đổi `action` của từng track, mọi trường khác giữ nguyên).
 * Track không có trong lựa chọn là Giữ (chỉ xoá cái người dùng đã duyệt); track `protect` chọn Giữ thì vẫn là `protect`.
 * → { plan, removed } ; plan không đọc được thì ném lỗi
 */
export function reviewPlan(raw, actions) {
  const p = looseJson(raw), chk = parsePlan(p);
  if (!chk.ok) throw new Error(chk.error);
  const plan = JSON.parse(JSON.stringify(p)), key = Array.isArray(plan.tracks) ? 'tracks' : 'track';
  let removed = 0;
  for (const t of plan[key]) {
    if (!t || typeof t !== 'object') continue;
    const id = idOf(t), was = String(t.action ?? '').toLowerCase();
    const want = actions && actions[id] === 'remove' ? 'remove' : was === 'protect' ? 'protect' : 'keep';
    t.action = want; if (want === 'remove') removed++;
  }
  return { plan, removed };
}

const iou = (a, b) => {
  const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)), y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const i = x * y, u = a.w * a.h + b.w * b.h - i;
  return u > 0 ? i / u : 0;
};
/**
 * Thử 3 giây: videowipe dò lại trên đoạn ngắn nên id track khác plan của cả clip. Ghép theo vùng (IoU ≥ 0,3, chọn cặp khớp nhất):
 * track của đoạn thử chỉ là Xoá khi khớp một track của cả clip đã chọn Xoá; không khớp → Giữ.
 */
export function mapActions(main, actions, trial) {
  const out = {};
  for (const t of trial || []) {
    let best = null, bi = 0.3;
    for (const m of main || []) { const v = iou(t.box, m.box); if (v >= bi) { bi = v; best = m; } }
    out[t.id] = best && actions?.[best.id] === 'remove' ? 'remove' : 'keep';
  }
  return out;
}

/** track → vùng của tầng ffmpeg (M271 clip.bake.wipe.boxes): nới 0,5% mỗi phía (delogo cần viền); suốt đoạn clip thì không ghi t0 / t1 */
export function trackToBox(t, frames = 0) {
  const b = t.box, x = Math.max(0, b.x - 0.5), y = Math.max(0, b.y - 0.5);
  const bx = { x: r2(x), y: r2(y), w: r2(Math.min(100 - x, b.w + 1)), h: r2(Math.min(100 - y, b.h + 1)) };
  const f = t.f || [], whole = f.length === 1 && f[0][0] === 0 && (!frames || f[0][1] >= frames);
  if (!whole && t.t?.length) { bx.t0 = t.t[0][0]; bx.t1 = t.t[t.t.length - 1][1]; }
  return bx;
}
