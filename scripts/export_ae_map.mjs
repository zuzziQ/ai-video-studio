// S40 M260: timeline.json → mô tả layer cho gói After Effects (thuần, không đọc đĩa: mọi việc với file qua env).
// Toạ độ engine là px thiết kế (720×1280 dọc / 1280×720 ngang, TL.design ghi đè); comp AE theo khung ra W×H, k = W / DW.
// Mỗi layer có: khung giờ (inPoint/outPoint), anchor ở tâm hộp của nó, và kênh hoạt ảnh lấy mẫu mỗi khung hình từ chính
// hàm của engine (FX.animAt, CELEM.animAt, SHAPE.shapeAnim, phong bì cảnh ENV) rồi bỏ các điểm thẳng hàng.
// Phần không dịch được sang layer thật (icon, sticker, module gói, hf, broll, cảnh có keyframe / mặt nạ / bộ lọc) vào `bakes`:
// CLI (scripts/export_ae.mjs) dựng riêng cảnh đó bằng engine ra video alpha. Spec: references/export-ae.md.
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const FX = require('../engine/fx_registry.js');
const SHAPE = require('../engine/shape.js');
const CELEM = require('../engine/celem.js');
const SpeedMap = require('../engine/speed.js');

// ---------- toán nhỏ ----------
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const prog = (t, t0, d) => (d > 0 ? clamp((t - t0) / d) : t >= t0 ? 1 : 0);
const lerp = (a, b, k) => a + (b - a) * k;
const E = {
  outCubic: k => 1 - Math.pow(1 - k, 3),
  inCubic: k => k * k * k,
  inOutSine: k => -(Math.cos(Math.PI * k) - 1) / 2,
  outBack: (k, s = 1.70158) => 1 + (s + 1) * Math.pow(k - 1, 3) + s * Math.pow(k - 1, 2),
};
const num = (v, d) => (v != null && v !== '' && Number.isFinite(+v) ? +v : d);
const r3 = v => Math.round(v * 1000) / 1000;

// ma trận 2D [a, b, c, d, e, f] kiểu CSS: x' = a x + c y + e, y' = b x + d y + f
const I = [1, 0, 0, 1, 0, 0];
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const T = (x, y) => [1, 0, 0, 1, x, y];
const S = (x, y = x) => [x, 0, 0, y, 0, 0];
const R = deg => { const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return [c, s, -s, c, 0, 0]; };
const chain = (...ms) => ms.reduce((a, b) => mul(a, b), I);

// transform CSS (chuỗi do engine sinh) → ma trận; % tính theo hộp bw×bh. Chỉ các hàm engine dùng: translate*, scale*, rotate.
export function cssMatrix(tr, bw = 0, bh = 0) {
  let m = I;
  const len = (v, ref) => (String(v).trim().endsWith('%') ? (parseFloat(v) / 100) * ref : parseFloat(v) || 0);
  for (const [, fn, arg] of String(tr || '').matchAll(/([a-zA-Z0-9]+)\(([^)]*)\)/g)) {
    const a = arg.split(/[\s,]+/).filter(Boolean);
    if (fn === 'translate') m = mul(m, T(len(a[0] ?? 0, bw), len(a[1] ?? 0, bh)));
    else if (fn === 'translateX') m = mul(m, T(len(a[0], bw), 0));
    else if (fn === 'translateY') m = mul(m, T(0, len(a[0], bh)));
    else if (fn === 'translate3d') m = mul(m, T(len(a[0], bw), len(a[1], bh)));
    else if (fn === 'scale') m = mul(m, S(+a[0], a[1] != null ? +a[1] : +a[0]));
    else if (fn === 'scaleX') m = mul(m, S(+a[0], 1));
    else if (fn === 'scaleY') m = mul(m, S(1, +a[0]));
    else if (fn === 'rotate' || fn === 'rotateZ') m = mul(m, R(/rad$/.test(a[0]) ? (parseFloat(a[0]) * 180) / Math.PI : /turn$/.test(a[0]) ? parseFloat(a[0]) * 360 : parseFloat(a[0]) || 0));
  }
  return m;
}
// ma trận (đơn vị px thiết kế) → kênh AE (px comp): vị trí của gốc cục bộ, scale %, xoay độ
function decompose(m, k) {
  const sx = Math.hypot(m[0], m[1]), det = m[0] * m[3] - m[1] * m[2];
  return { p: [m[4] * k, m[5] * k], s: [sx * 100, sx ? (det / sx) * 100 : 0], r: (Math.atan2(m[1], m[0]) * 180) / Math.PI };
}

// ---------- màu ----------
const NAMED = { white: '#ffffff', black: '#000000', red: '#ff0000', yellow: '#ffff00', blue: '#0000ff', green: '#008000', gray: '#808080', grey: '#808080', orange: '#ffa500', transparent: '#00000000' };
// → { c: [r, g, b] 0–1, a: 0–1 } hoặc null khi không đọc được (var(--x), gradient…)
export function parseColor(v) {
  if (typeof v !== 'string') return null;
  let s = v.trim().toLowerCase();
  if (NAMED[s]) s = NAMED[s];
  let m = /^#([0-9a-f]{3,8})$/.exec(s);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map(x => x + x).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const n = i => parseInt(h.slice(i, i + 2), 16) / 255;
    return { c: [n(0), n(2), n(4)].map(r3), a: h.length === 8 ? r3(n(6)) : 1 };
  }
  m = /^rgba?\(([^)]*)\)$/.exec(s);
  if (m) {
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(x => (x.endsWith('%') ? (parseFloat(x) / 100) * 255 : parseFloat(x)));
    if (p.length < 3 || p.slice(0, 3).some(x => !Number.isFinite(x))) return null;
    const a = p[3] == null ? 1 : m[1].split(/[\s,/]+/).filter(Boolean)[3].endsWith('%') ? p[3] / 255 : p[3];
    return { c: p.slice(0, 3).map(x => r3(clamp(x / 255))), a: r3(clamp(a)) };
  }
  return null;
}
const BRAND_DEF = { primary: '#FF5A36', accent: '#FFD84A', dark: '#111214', light: '#FFFFFF', muted: '#A7A9B0', font: 'var(--sans)', disp: 'var(--disp)' };
export function brandOf(tl) {
  const b = tl && typeof tl.brand === 'object' && tl.brand ? tl.brand : {};
  const o = {};
  for (const k of Object.keys(BRAND_DEF)) o[k] = typeof b[k] === 'string' && b[k] ? b[k] : BRAND_DEF[k];
  o.logo = typeof b.logo === 'string' ? b.logo : '';
  return o;
}
const tok = (v, B) => (typeof v === 'string' && v[0] === '@' && B[v.slice(1)] != null ? B[v.slice(1)] : v);
const colorOr = (v, B, d) => parseColor(tok(v, B)) || parseColor(d);

// ---------- font ----------
const CSS_VARS = { '--disp': 'Montserrat', '--sans': 'Be Vietnam Pro', '--serif': 'Playfair Display', '--mono': 'JetBrains Mono' };
const WEIGHT = { 100: 'Thin', 200: 'ExtraLight', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold', 800: 'ExtraBold', 900: 'Black' };
// danh sách font CSS → họ đầu tiên + tên PostScript kiểu Google Fonts ("Montserrat-BlackItalic")
export function fontOf(css, weight = 400, italic = false, B = BRAND_DEF) {
  let s = String(tok(css, B) || 'var(--sans)');
  s = s.replace(/var\((--[\w-]+)\)/g, (_, v) => CSS_VARS[v] || 'Be Vietnam Pro');
  const fam = (s.split(',')[0] || '').replace(/["']/g, '').trim() || 'Be Vietnam Pro';
  const w = WEIGHT[Math.round(clamp(num(weight, 400), 100, 900) / 100) * 100];
  const st = italic ? (w === 'Regular' ? 'Italic' : `${w}Italic`) : w;
  return { family: fam, ps: `${fam.replace(/\s+/g, '')}-${st}`, weight: num(weight, 400), italic: !!italic };
}

// ---------- SVG đơn giản (SHAPE.geomSVG) → đường AE ----------
const attrs = s => Object.fromEntries([...s.matchAll(/([\w:-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));
// d (M/L/Q/A/Z tuyệt đối như shape.js sinh) → [{ v, i, o, closed }] (tiếp tuyến tương đối kiểu AE)
export function pathToShapes(d) {
  const out = [];
  let cur = null, px = 0, py = 0;
  const start = (x, y) => { cur = { v: [[x, y]], i: [[0, 0]], o: [[0, 0]], closed: false }; out.push(cur); px = x; py = y; };
  const lineTo = (x, y) => { if (!cur) start(px, py); cur.v.push([x, y]); cur.i.push([0, 0]); cur.o.push([0, 0]); px = x; py = y; };
  const cubicTo = (c1x, c1y, c2x, c2y, x, y) => {
    if (!cur) start(px, py);
    cur.o[cur.o.length - 1] = [c1x - px, c1y - py];
    cur.v.push([x, y]); cur.i.push([c2x - x, c2y - y]); cur.o.push([0, 0]); px = x; py = y;
  };
  const toks = String(d).match(/[MLQAZmlqaz]|-?\d*\.?\d+(?:e-?\d+)?/g) || [];
  let i = 0;
  const n = () => +toks[i++];
  while (i < toks.length) {
    const c = toks[i++];
    if (c === 'M') start(n(), n());
    else if (c === 'L') lineTo(n(), n());
    else if (c === 'Q') { const qx = n(), qy = n(), x = n(), y = n(); cubicTo(px + (2 / 3) * (qx - px), py + (2 / 3) * (qy - py), x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y), x, y); }
    else if (c === 'A') { // cung: lấy mẫu 12 đoạn thẳng (chỉ lỗ tròn của nhãn tag dùng)
      const rx = n(), ry = n(); n(); const large = n(), sweep = n(), x = n(), y = n();
      for (const q of arcPoints(px, py, rx, ry, large, sweep, x, y, 12)) lineTo(q[0], q[1]);
    } else if (c === 'Z' || c === 'z') {
      if (cur) {
        const a = cur.v[0], b = cur.v[cur.v.length - 1];
        if (cur.v.length > 1 && Math.abs(a[0] - b[0]) < .01 && Math.abs(a[1] - b[1]) < .01) { cur.i[0] = cur.i.pop(); cur.v.pop(); cur.o.pop(); }
        cur.closed = true; px = cur.v[0][0]; py = cur.v[0][1]; cur = null;
      }
    } else if (/[mlqa]/.test(c)) break; // tương đối: shape.js không sinh
  }
  return out;
}
function arcPoints(x1, y1, rx, ry, large, sweep, x2, y2, N) { // SVG arc → điểm (bỏ xoay trục)
  if (!rx || !ry) return [[x2, y2]];
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  let lam = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
  if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); lam = 1; }
  const sg = large === sweep ? -1 : 1, q = Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * dy * dy - ry * ry * dx * dx) / (rx * rx * dy * dy + ry * ry * dx * dx)));
  const cx = sg * q * ((rx * dy) / ry) + (x1 + x2) / 2, cy = sg * q * (-(ry * dx) / rx) + (y1 + y2) / 2;
  const a1 = Math.atan2((y1 - cy) / ry, (x1 - cx) / rx);
  let da = Math.atan2((y2 - cy) / ry, (x2 - cx) / rx) - a1;
  if (sweep && da < 0) da += 2 * Math.PI; if (!sweep && da > 0) da -= 2 * Math.PI;
  return Array.from({ length: N }, (_, j) => { const a = a1 + (da * (j + 1)) / N; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
}
// <svg> của geomSVG → nhóm AE [{ prim: rect|ellipse|path, …, fill, stroke, sw, dash, cap, evenodd }]; toạ độ nhân k, gốc ở tâm hộp
export function svgToGroups(svg, w, h, k = 1) {
  const groups = [], ox = w / 2, oy = h / 2, X = v => r3((+v - ox) * k), Y = v => r3((+v - oy) * k);
  const grad = /<linearGradient[^>]*>/.test(svg);
  for (const [, tag, body] of svg.matchAll(/<(rect|ellipse|line|polygon|polyline|path)\b([^>]*)\/?>/g)) {
    const a = attrs(body), g = { fill: a.fill && a.fill !== 'none' && !a.fill.startsWith('url(') ? a.fill : a.fill?.startsWith('url(') ? 'grad' : null,
      stroke: a.stroke && a.stroke !== 'none' ? a.stroke : null, sw: r3(num(a['stroke-width'], 0) * k), dash: a['stroke-dasharray'] ? a['stroke-dasharray'].split(/\s+/).map(v => r3(+v * k)) : null,
      cap: a['stroke-linecap'] || null, evenodd: a['fill-rule'] === 'evenodd' };
    if (g.fill === 'grad' && !grad) g.fill = null;
    if (tag === 'rect') Object.assign(g, { prim: 'rect', c: [X(+a.x + a.width / 2), Y(+a.y + a.height / 2)], size: [r3(a.width * k), r3(a.height * k)], r: r3(num(a.rx, 0) * k) });
    else if (tag === 'ellipse') Object.assign(g, { prim: 'ellipse', c: [X(a.cx), Y(a.cy)], size: [r3(a.rx * 2 * k), r3(a.ry * 2 * k)] });
    else if (tag === 'line') Object.assign(g, { prim: 'path', paths: [{ v: [[X(a.x1), Y(a.y1)], [X(a.x2), Y(a.y2)]], i: [[0, 0], [0, 0]], o: [[0, 0], [0, 0]], closed: false }] });
    else if (tag === 'polygon' || tag === 'polyline') {
      const p = a.points.trim().split(/\s+/).map(q => q.split(',').map(Number));
      Object.assign(g, { prim: 'path', paths: [{ v: p.map(q => [X(q[0]), Y(q[1])]), i: p.map(() => [0, 0]), o: p.map(() => [0, 0]), closed: tag === 'polygon' }] });
    } else {
      const ps = pathToShapes(a.d).map(s => ({ ...s, v: s.v.map(q => [X(q[0]), Y(q[1])]), i: s.i.map(q => [r3(q[0] * k), r3(q[1] * k)]), o: s.o.map(q => [r3(q[0] * k), r3(q[1] * k)]) }));
      Object.assign(g, { prim: 'path', paths: ps });
    }
    groups.push(g);
  }
  return groups;
}

// ---------- kênh hoạt ảnh ----------
// lấy mẫu fn(t) → { m, o, rev? } mỗi khung trong [t0, t1); gom thành kênh: hằng số hoặc { t: [], v: [] } (bỏ điểm thẳng hàng)
const EPS = { p: .05, s: .05, r: .01, o: .1, rev: .1 };
function compress(ts, vs, eps) {
  const d = (a, b) => (Array.isArray(a) ? Math.max(...a.map((x, i) => Math.abs(x - b[i]))) : Math.abs(a - b));
  if (vs.every(v => d(v, vs[0]) <= eps)) return vs[0];
  const keep = [0];
  for (let i = 1; i < vs.length - 1; i++) {
    const a = vs[keep[keep.length - 1]], b = vs[i + 1], ta = ts[keep[keep.length - 1]], tb = ts[i + 1], f = (ts[i] - ta) / (tb - ta);
    const mid = Array.isArray(a) ? a.map((x, j) => x + (b[j] - x) * f) : a + (b - a) * f;
    if (d(vs[i], mid) > eps) keep.push(i);
  }
  keep.push(vs.length - 1);
  return { t: keep.map(i => r3(ts[i])), v: keep.map(i => vs[i]) };
}
const rv = v => (Array.isArray(v) ? v.map(r3) : r3(v));
export function sampleAnim(t0, t1, fps, k, fn) {
  const ts = [], ch = { p: [], s: [], r: [], o: [], rev: [] };
  const n = Math.max(1, Math.ceil((t1 - t0) * fps - 1e-6));
  for (let i = 0; i <= n; i++) {
    const t = Math.min(t1, t0 + i / fps), st = fn(t), dc = decompose(st.m, k);
    ts.push(t); ch.p.push(rv(dc.p)); ch.s.push(rv(dc.s)); ch.r.push(r3(dc.r)); ch.o.push(r3(clamp(st.o) * 100)); ch.rev.push(r3(clamp(st.rev ?? 1) * 100));
  }
  // xoay liền mạch (không nhảy 359 → -1)
  for (let i = 1; i < ch.r.length; i++) while (ch.r[i] - ch.r[i - 1] > 180) ch.r[i] -= 360;
  const a = {};
  for (const c of Object.keys(ch)) a[c] = compress(ts, ch[c], EPS[c]);
  if (a.rev === 100) delete a.rev;
  return a;
}

// ---------- phong bì cảnh (engine/engine.js ENV) ----------
const ENV = { in: .2, out: .26 }, OWN_FADE = new Set(['broll', 'photo']);
const enveloped = s => !s.cut && !OWN_FADE.has(s.type);
// cảnh lớp phủ (không phủ kín khung): vào 0.2 s, ra 0.26 s quanh t1, scale .97 ↔ 1 quanh tâm khung
function envAt(s, t, D, C) {
  if (!enveloped(s)) return { m: I, o: 1 };
  const ki = s.t0 > .05 ? clamp((t - s.t0) / ENV.in) : 1;
  const ko = s.keep || FX.hasOut(s) ? 0 : s.t1 < D - .05 ? clamp((t - (s.t1 - ENV.out / 2)) / ENV.out) : 0;
  if (ki >= 1 && ko <= 0) return { m: I, o: 1 };
  const sc = lerp(.97, 1, E.outCubic(ki)) * lerp(1, .97, ko);
  return { m: chain(T(C[0], C[1]), S(sc), T(-C[0], -C[1])), o: E.outCubic(ki) * (1 - E.inOutSine(ko)) };
}
const sceneEnd = (s, D) => (enveloped(s) && !s.keep && s.t1 < D - .05 ? s.t1 + ENV.out / 2 : s.t1);

// ---------- chữ ----------
const V = { hero: '#FCDB36', ink: '#FFE53B', fire: '#E8432A', glow: '#FFFF22', neon: '#9CFF4A' };
const TEXT_STYLE = { // engine/vertical.js TEXT_STYLE → màu, viền (strokeShadow), bóng cuối
  white: { color: '#fff', shadow: [3, 4, 0, '#000'] }, yellow: { color: V.hero, shadow: [3, 4, 0, '#000'] },
  ink: { color: V.ink, stroke: [3, '#000'], shadow: [5, 6, 0, '#000'] }, fire: { color: V.fire, stroke: [2.5, '#fff'], shadow: [4, 5, 0, '#3a0a05'] },
  glow: { color: V.glow, stroke: [1.5, '#B33A00'], shadow: [0, 0, 22, '#ff5a00'], approx: 'phát sáng nhiều lớp → một bóng mờ' },
  neon: { color: '#fff', shadow: [0, 0, 36, '#7dff2a'], approx: 'neon nhiều lớp → một bóng mờ' }, dark: { color: '#111' },
};
const shadowFx = (sh, B, k) => { // [dx, dy, blur, màu] px thiết kế → hiệu ứng Drop Shadow
  if (!sh) return null;
  const c = colorOr(sh[3], B, '#000');
  return { type: 'shadow', color: c.c, opacity: r3(c.a * 255), dir: r3(((Math.atan2(sh[0], -sh[1]) * 180) / Math.PI + 360) % 360), dist: r3(Math.hypot(sh[0], sh[1]) * k), soft: r3(sh[2] * k) };
};
const ALIGN_OFF = { left: .5, center: 0, right: -.5 };
// một dòng chữ (engine/vertical.js textLine) → layer text
function textLayer(L, s, ctx, idx) {
  const { k, fps, D, C, B } = ctx, d0 = FX.delayOf(s), dl = d0 + FX.delayOf(L);
  const tIn = num(L.t, s.t0) + dl, tEnd = sceneEnd(s, D), sceneOut = s.keep ? null : s.t1, tout = L.out ?? sceneOut;
  if (L.hidden || !(tEnd > tIn)) return null;
  const st = TEXT_STYLE[L.style || 'white'] || TEXT_STYLE.white, an = FX.animOf(L, 'pop'), size = num(L.size, 48);
  const txt0 = L.upper === false ? L.text : L.upper ? String(L.text).toUpperCase() : L.text, x = num(L.x, ctx.DW / 2), y = num(L.y, 0);
  const al = ALIGN_OFF[L.align] != null ? L.align : 'center', lh = +L.lh >= .7 && +L.lh <= 2.5 ? +L.lh : 1.05;
  const chars = [...String(txt0 ?? '')];
  const fn = t => {
    const lt = t - num(L.t, s.t0) - dl, e = envAt(s, t, D, C);
    const r = FX.animAt(an, lt, tout != null ? tout - t : Infinity, { x, y, from_x: L.from_x, from_y: L.from_y, from_scale: L.from_scale, hold: L.hold, stagger: L.stagger, n: chars.length, text: true });
    let o = r.o;
    if (tout != null && !an.out) o *= 1 - E.inCubic(prog(t, tout - .12, .12));
    return { m: chain(e.m, T(x, y), R(num(L.rot, 0)), cssMatrix(r.tr)), o: o * e.o * num(L.opacity, 1), rev: r.clip };
  };
  const font = fontOf(L.font ? tok(L.font, B) : 'var(--disp)', L.weight || 900, L.italic !== false, B);
  const col = L.color ? colorOr(L.color, B, st.color) : parseColor(st.color);
  const approx = [];
  if (st.approx) approx.push(st.approx);
  if (FX.countDur(L)) approx.push('đếm số → hiện số cuối');
  if (an.in && /type|stagger/.test(an.in.type)) approx.push(`vào "${an.in.type}" từng ký tự → cả dòng`);
  if (an.loop?.type === 'wave') approx.push('sóng chữ từng ký tự → cả dòng');
  return {
    type: 'text', name: `${idx} ${String(txt0).slice(0, 24)}`, text: String(txt0 ?? ''), font, size: r3(size * k), color: col.c,
    just: al, alignOff: ALIGN_OFF[al], tracking: -10, leading: r3(size * lh * k), box: +L.w > 0 ? r3(+L.w * k) : 0,
    stroke: st.stroke ? { w: r3(st.stroke[0] * 2 * k), color: colorOr(st.stroke[1], B, '#000').c } : null,
    fx: [shadowFx(L.style ? st.shadow : st.shadow, B, k)].filter(Boolean),
    in: r3(tIn), out: r3(tEnd), anim: sampleAnim(tIn, tEnd, fps, k, fn), approx,
  };
}

// ---------- hình khối (engine/shape.js) ----------
const resolveColors = (o, B, keys) => { const c = { ...o }; for (const f of keys) if (typeof c[f] === 'string') c[f] = tok(c[f], B); if (c.fill && typeof c.fill === 'object') c.fill = { ...c.fill, from: tok(c.fill.from, B), to: tok(c.fill.to, B) }; if (c.shadow && typeof c.shadow === 'object') c.shadow = { ...c.shadow, color: tok(c.shadow.color, B) }; return c; };
// nhóm hình + chuyển màu (Gradient Ramp, điểm theo toạ độ layer; alpha hai đầu khác nhau → Linear Wipe có feather, gần đúng)
function gradFx(g, w, h, k) {
  const a = parseColor(g.from) || parseColor('#FFD84A'), b = parseColor(g.to) || a, rad = (num(g.angle, 90) * Math.PI) / 180;
  const dx = (Math.sin(rad) * w) / 2, dy = (-Math.cos(rad) * h) / 2, fx = [{ type: 'ramp', start: [r3(-dx * k), r3(-dy * k)], end: [r3(dx * k), r3(dy * k)], from: a.c, to: b.c }];
  let op = 1;
  if (Math.abs(a.a - b.a) > .02) {
    op = Math.max(a.a, b.a);
    const deg = num(g.angle, 90) + (a.a < b.a ? 0 : 180); // phần trong suốt ở đầu alpha thấp
    fx.push({ type: 'wipe', completion: 50 * (1 - Math.min(a.a, b.a) / op), angle: r3(((deg % 360) + 360) % 360), feather: r3(Math.hypot(w, h) * k) });
  } else op = a.a;
  return { fx, op, approx: Math.abs(a.a - b.a) > .02 ? 'chuyển màu có alpha → Gradient Ramp + Linear Wipe' : null };
}
function shapeLayer(s0, ctx, idx) {
  const { k, fps, D, C, B, landscape } = ctx, s = resolveColors(s0, B, ['fill', 'stroke']);
  const dl = FX.delayOf(s), tIn = s.t0 + dl, tEnd = sceneEnd(s, D);
  const b = SHAPE.shapeBox(s, landscape), p = SHAPE.shapeProps(s), legacy = ['fade', 'pop', 'wipe'].includes(p.anim);
  const an = FX.animOf(s, 'fade'), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  const fn = t => {
    const lt = t - s.t0 - dl, e = envAt(s, t, D, C), a = legacy ? SHAPE.shapeAnim(p.anim, lt) : { o: 1, s: 1, reveal: 1 };
    const r = !legacy || an.out || an.loop ? FX.animAt(legacy ? { in: null, out: an.out, loop: an.loop } : an, lt, s.t1 - t, {}) : null;
    return { m: chain(e.m, T(cx, cy), R(num(s.rot, 0)), S(a.s), cssMatrix(r?.tr, b.w, b.h)), o: p.opacity * a.o * (r ? r.o : 1) * e.o, rev: Math.min(a.reveal, r ? r.clip : 1) };
  };
  const svg = SHAPE.geomSVG(p.kind, b.w, b.h, { ...p, gid: 'g' });
  const fx = [], approx = [];
  let op = 1;
  if (p.grad) { const g = gradFx(p.grad, b.w, b.h, k); fx.push(...g.fx); op = g.op; if (g.approx) approx.push(g.approx); }
  if (p.shadow) fx.push(shadowFx([p.shadow.x, p.shadow.y, p.shadow.blur, p.shadow.color], B, k));
  const groups = svgToGroups(svg, b.w, b.h, k).map(g => ({ ...g, fill: g.fill === 'grad' ? p.grad.from : g.fill }));
  return { type: 'shape', name: `${idx} Hình ${p.kind}`, groups: groups.map(g => colorize(g, B)), fx, opacity: op, in: r3(tIn), out: r3(tEnd), anim: sampleAnim(tIn, tEnd, fps, k, fn), approx };
}
function colorize(g, B) { // màu chuỗi → { c, a } cho JSX
  const f = g.fill ? colorOr(g.fill, B, '#FFFFFF') : null, st = g.stroke ? colorOr(g.stroke, B, '#FFFFFF') : null;
  return { ...g, fill: f && f.a > 0 ? f : null, stroke: st && st.a > 0 && g.sw > 0 ? st : null };
}

// ---------- element riêng (engine/celem.js) → pre-comp cỡ hộp ----------
const CELEM_GEOM = { ellipse: 'circle', tri: 'triangle', poly: 'polygon', star: 'star', arrow: 'arrow', arrow2: 'arrow2', bubble: 'bubble', bracket: 'corners', marker: 'marker', tag: 'tag' };
const CELEM_STROKE = new Set(['arrow', 'arrow2', 'bracket']);
function celemComp(s0, ctx, idx, addComp, addFootage) {
  const { k, fps, D, C, B, DW, DH } = ctx, chk = CELEM.check(s0.spec);
  if (!chk.ok) return null;
  const spec = chk.spec, s = s0, b = CELEM.boxOf(s, spec, [DW, DH]), sx = b.w / spec.w, sy = b.h / spec.h, sm = Math.min(sx, sy), d = spec.dur || .4;
  const dl = FX.delayOf(s), tIn = s.t0 + dl, tEnd = sceneEnd(s, D), an = typeof s.anim === 'string' || s.anim_out || s.anim_loop ? FX.animOf(s) : null;
  const regIn = !!(an?.in && FX.get('anim_in', an.in.type)), approx = [];
  const CB = { ...B, primary: B.primary, logo: B.logo };
  const colorOfL = (v, dflt) => { if (typeof v === 'string' && v.startsWith('$')) v = spec.vars?.[v.slice(1)] ?? ''; return colorOr(v, CB, dflt); };
  const varTok = v => tok(typeof v === 'string' && v.startsWith('$') ? spec.vars?.[v.slice(1)] ?? '' : v, B);
  const fontOfL = v => { if (typeof v === 'string' && v.startsWith('$')) v = spec.vars?.[v.slice(1)] ?? ''; return v === '@disp' ? B.disp : v === '@font' || typeof v !== 'string' ? B.font : v; };
  const layers = [], W = b.w * k, H = b.h * k, dur = tEnd - s.t0;
  spec.layers.forEach((L, j) => {
    const lx = (L.x || 0) * sx, ly = (L.y || 0) * sy, lw = (L.w ?? spec.w) * sx, lh = (L.h ?? spec.h) * sy, lc = [lx + lw / 2, ly + lh / 2];
    const leftO = L.in === 'grow_x';
    const fn = t => { // t: giây trong pre-comp (0 = s.t0)
      const lt = t - dl, a = CELEM.animAt(L.in || 'none', L.in && L.in !== 'none' ? (lt - (L.delay || 0)) / (L.dur || .4) : 1);
      const o0 = leftO ? [-lw / 2, 0] : [0, 0];
      const am = chain(T(o0[0], o0[1]), T((a.tx / 100) * lw, (a.ty / 100) * lh), S(a.s), S(a.sx, 1), T(-o0[0], -o0[1]));
      return { m: chain(T(lc[0], lc[1]), R(num(L.rot, 0)), am), o: num(L.opacity, 1) * a.o, rev: a.rev };
    };
    const base = { in: r3(Math.max(0, dl)), out: r3(dur), anim: sampleAnim(Math.max(0, dl), dur, fps, k, fn) };
    const sh = L.shadow ? [(L.shadow.x || 0) * sm / 1, (L.shadow.y || 0) * sm, (L.shadow.blur || 0) * sm, colorOfL(L.shadow.color, 'rgba(0,0,0,.4)') ? L.shadow.color : 'rgba(0,0,0,.4)'] : null;
    const shFx = sh ? [shadowFx([sh[0], sh[1], sh[2], tok(typeof sh[3] === 'string' && sh[3].startsWith('$') ? spec.vars?.[sh[3].slice(1)] : sh[3], B) || 'rgba(0,0,0,.4)'], B, k)] : [];
    const nm = `${j + 1} ${L.k}`;
    if (L.k === 'text') {
      const al = L.align || 'center', txt = String(L.text).replace(/\{text\}/g, () => (typeof s.text === 'string' ? s.text : ''));
      const col = colorOfL(L.color, '#FFFFFF');
      layers.push({ type: 'text', name: `${nm} ${txt.slice(0, 20)}`, text: L.upper ? txt.toUpperCase() : txt, font: fontOf(fontOfL(L.font), L.weight || 800, !!L.italic, B),
        size: r3((L.size || 40) * sm * k), color: col.c, just: al, alignOff: 0, tracking: L.ls ? r3((L.ls / (L.size || 40)) * 1000) : 0, leading: r3((L.size || 40) * sm * (L.lh || 1.15) * k),
        box: r3(lw * k), boxH: r3(lh * k), boxOff: r3((al === 'left' ? -lw / 2 : al === 'right' ? lw / 2 : 0) * k), valign: L.valign || 'middle', stroke: null, fx: shFx, ...base, approx: [] });
    } else if (L.k === 'image') {
      if (L.src === '@ph' || !B.logo) {
        layers.push({ type: 'shape', name: `${nm} ảnh giữ chỗ`, groups: [colorize({ prim: 'rect', c: [0, 0], size: [r3(lw * k), r3(lh * k)], r: r3((L.r || 0) * sm * k), fill: '#3d4250' }, B)], fx: [], opacity: 1, ...base, approx: [] });
      } else {
        const id = addFootage(B.logo, 'image');
        layers.push({ type: 'footage', name: `${nm} logo`, src: id, fit: { mode: L.fit || 'contain', box: [r3(lw * k), r3(lh * k)] }, mask: L.r ? { w: r3(lw * k), h: r3(lh * k), r: r3(L.r * sm * k) } : null, fx: shFx, ...base, approx: [] });
      }
    } else if (L.k === 'line') {
      const t = Math.max(1, (L.sw || 4) * sm), c = colorOfL(L.stroke || (typeof L.fill === 'string' ? L.fill : ''), '#FFFFFF');
      const g = L.dash ? { prim: 'path', paths: [{ v: [[r3((-lw / 2) * k), 0], [r3((lw / 2) * k), 0]], i: [[0, 0], [0, 0]], o: [[0, 0], [0, 0]], closed: false }], fill: null, stroke: c, sw: r3(t * k), dash: [r3(t * k), r3(t * k)] }
        : { prim: 'rect', c: [0, 0], size: [r3(lw * k), r3(t * k)], r: r3(t * k), fill: c, stroke: null, sw: 0 };
      layers.push({ type: 'shape', name: nm, groups: [g], fx: shFx, opacity: 1, ...base, approx: L.dash ? ['đường đứt CSS → nét đứt AE'] : [] });
    } else if (CELEM_GEOM[L.k]) { // engine/celem.js GEOM: hình qua SHAPE.geomSVG
      const kind = CELEM_GEOM[L.k], so = CELEM_STROKE.has(L.k), sw = L.sw != null ? L.sw : so ? 6 : 0, isG = !so && L.fill && typeof L.fill === 'object';
      const fc = so ? null : isG ? { c: [1, 1, 1], a: 1 } : L.fill != null ? colorOfL(L.fill, 'transparent') : kind === 'marker' ? parseColor(B.accent) : null;
      const stc = colorOfL(L.stroke || (so && typeof L.fill === 'string' ? L.fill : ''), so ? B.accent : '#FFFFFF');
      const svg = SHAPE.geomSVG(kind, lw, lh, { fill: fc && fc.a > 0 ? '#000' : 'none', stroke: '#fff', sw: sw * sm, dash: L.dash ? 'dash' : 'solid', radius: (L.r ?? (kind === 'tag' ? 12 : 28)) * sm, sides: L.sides, points: L.points, inner: L.inner, tail: L.tail });
      const fx = [...shFx];
      let op = 1;
      if (isG) { const g = gradFx({ from: varTok(L.fill.from), to: varTok(L.fill.to), angle: L.fill.angle ?? 90 }, lw, lh, k); fx.unshift(...g.fx); op = g.op; }
      else if (fc && fc.a > 0 && fc.a < 1) { op = fc.a; }
      const groups = svgToGroups(svg, lw, lh, k).map(g => ({ ...g, fill: g.fill && fc && fc.a > 0 ? { c: fc.c, a: 1 } : null, stroke: g.stroke && g.sw > 0 ? stc : null }));
      layers.push({ type: 'shape', name: `${nm} ${kind}`, groups, fx, opacity: op, ...base, approx: [] });    } else { // rect / round / pill
      const rad = L.k === 'pill' ? Math.min(lw, lh) / 2 : L.k === 'round' ? (L.r ?? 24) * sm : 0, bw = L.sw ? L.sw * sm : 0;
      const isG = L.fill && typeof L.fill === 'object', fx = [...shFx], ap = [];
      let op = 1, fc = null;
      if (isG) {
        const g = gradFx({ from: varTok(L.fill.from), to: varTok(L.fill.to), angle: L.fill.angle ?? 90 }, lw, lh, k);
        fx.unshift(...g.fx); op = g.op; fc = { c: [1, 1, 1], a: 1 }; if (g.approx) ap.push(g.approx);
      } else if (L.fill != null) fc = colorOfL(L.fill, 'transparent');
      const groups = [];
      if (fc && fc.a > 0) groups.push({ prim: 'rect', c: [0, 0], size: [r3(lw * k), r3(lh * k)], r: r3(rad * k), fill: fc, stroke: null, sw: 0 });
      if (bw) groups.push({ prim: 'rect', c: [0, 0], size: [r3((lw - bw) * k), r3((lh - bw) * k)], r: r3(Math.max(0, rad - bw / 2) * k), fill: null, stroke: colorOfL(L.stroke, '#FFFFFF'), sw: r3(bw * k), dash: L.dash ? [r3(bw * 2 * k), r3(bw * 2.2 * k)] : null });
      if (!isG && fc && fc.a < 1 && fc.a > 0) { op = fc.a; groups[0].fill = { c: fc.c, a: 1 }; }
      layers.push({ type: 'shape', name: nm, groups, fx: isG && bw ? shFx : fx, opacity: op, ...base, approx: ap });
    }
  });
  const id = addComp({ name: `${idx} ${spec.name || 'Element riêng'}`, w: r3(W), h: r3(H), dur: r3(dur), layers: layers.reverse() });
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  const fn = t => {
    const lt = t - s.t0 - dl, e = envAt(s, t, D, C);
    const aIn = CELEM.animAt(regIn ? 'none' : spec.in || 'fade', regIn || spec.in === 'none' ? 1 : lt / d);
    const ko = !an?.out && spec.out && spec.out !== 'none' ? clamp((s.t1 - t) / d) : 1, aOut = CELEM.animAt(an?.out ? 'none' : spec.out || 'none', ko);
    const a = { o: aIn.o * aOut.o, tx: aIn.tx + aOut.tx, ty: aIn.ty + aOut.ty, s: aIn.s * aOut.s, sx: aIn.sx * aOut.sx, rev: Math.min(aIn.rev, aOut.rev) };
    const rf = an ? FX.animAt({ in: regIn ? an.in : null, out: an.out, loop: an.loop }, lt, s.t1 - t, {}) : null;
    if (rf) { a.o *= rf.o; a.rev = Math.min(a.rev, rf.clip); }
    const am = a.sx !== 1 ? chain(T(-b.w / 2, 0), S(a.sx, 1), T(b.w / 2, 0)) : I;
    return { m: chain(e.m, T(cx, cy), R(num(s.rot, 0)), cssMatrix(rf?.tr, b.w, b.h), T((a.tx / 100) * b.w, (a.ty / 100) * b.h), S(a.s), am), o: a.o * e.o, rev: a.rev };
  };
  return { type: 'comp', name: `${idx} ${spec.name || 'Element riêng'}`, comp: id, start: r3(s.t0), in: r3(tIn), out: r3(tEnd), anim: sampleAnim(tIn, tEnd, fps, k, fn), fx: [], approx };
}

// ---------- ảnh (engine/packs/core.js photo) ----------
const fadeIO = (t, t0, t1, din = .3, dout = .25) => clamp(prog(t, t0, din)) * (t1 == null ? 1 : 1 - clamp(prog(t, t1 - dout, dout)));
function photoLayers(s, ctx, idx, addComp, addFootage) {
  const { k, fps, DW, DH, B } = ctx, src = s.media || s.src;
  if (typeof src !== 'string' || !src) return null;
  const id = addFootage(src, 'image'), dl = FX.delayOf(s), tIn = s.t0 + dl, tEnd = s.t1;
  const kb = s.kb ?? .08, dir = s.kb_dir ?? 1, ox = (s.ox != null ? clamp(+s.ox, 0, 100) : 50) / 100, oy = (s.oy != null ? clamp(+s.oy, 0, 100) : 45) / 100;
  const fit = s.fit === 'contain' ? 'contain' : 'cover';
  const kbAt = t => { const kk = prog(t - s.t0 - dl, 0, Math.max(.5, s.t1 - s.t0 - dl)); return 1 + kb * (dir > 0 ? kk : 1 - kk); };
  const o = t => fadeIO(t, s.t0 + dl, s.keep ? null : s.t1, s.fade ?? .25, .25);
  if ((s.mode || 'full') === 'full') {
    const fn = t => { const sc = kbAt(t); return { m: chain(T(ox * DW, oy * DH), S(sc), T(-ox * DW, -oy * DH), T(DW / 2, DH / 2)), o: o(t) }; };
    return [{ type: 'footage', name: `${idx} Ảnh`, src: id, fit: { mode: fit, box: [r3(DW * k), r3(DH * k)] }, in: r3(tIn), out: r3(tEnd), anim: sampleAnim(tIn, tEnd, fps, k, fn), fx: [], approx: [] }];
  }
  const c = { x: DW * .1, y: DH * .22, w: DW * .8, h: DW * .8 * .62, r: 22, ...(s.card || {}) };
  const dur = tEnd - s.t0, inner = [{ type: 'footage', name: 'ảnh', src: id, fit: { mode: fit, box: [r3(c.w * k), r3(c.h * k)] }, in: r3(dl), out: r3(dur),
    anim: sampleAnim(dl, dur, fps, k, t => { const sc = kbAt(t + s.t0); return { m: chain(T(ox * c.w, oy * c.h), S(sc), T(-ox * c.w, -oy * c.h), T(c.w / 2, c.h / 2)), o: 1 }; }), fx: [], approx: [] }];
  const bw = s.border_w != null || s.border_color ? clamp(+(s.border_w ?? 3) || 0, 0, 40) : 3;
  if (bw) inner.unshift({ type: 'shape', name: 'viền', groups: [colorize({ prim: 'rect', c: [0, 0], size: [r3((c.w - bw) * k), r3((c.h - bw) * k)], r: r3(Math.max(0, (+c.r || 0) - bw / 2) * k), stroke: tok(s.border_color || '#fff', B), sw: r3(bw * k) }, B)],
    fx: [], opacity: 1, in: r3(dl), out: r3(dur), anim: sampleAnim(dl, dur, fps, k, () => ({ m: T(c.w / 2, c.h / 2), o: 1 })), approx: [] });
  const cid = addComp({ name: `${idx} Thẻ ảnh`, w: r3(c.w * k), h: r3(c.h * k), dur: r3(dur), layers: inner });
  const fn = t => { const pk = E.outBack(prog(t - s.t0 - dl, 0, .4), 1.4); return { m: chain(T(c.x + c.w / 2, c.y + c.h / 2), S(lerp(.85, 1, pk))), o: o(t) }; };
  const fx = s.shadow === false ? [] : [shadowFx([0, 18, 44, 'rgba(0,0,0,.45)'], B, k)];
  return [{ type: 'comp', name: `${idx} Thẻ ảnh`, comp: cid, start: r3(s.t0), in: r3(tIn), out: r3(tEnd), mask: { w: r3(c.w * k), h: r3(c.h * k), r: r3((+c.r || 0) * k) }, anim: sampleAnim(tIn, tEnd, fps, k, fn), fx, approx: s.label ? ['nhãn thẻ ảnh bỏ qua'] : [] }];
}

// ---------- phụ đề ----------
const DEFAULT_HIDE = new Set(['text', 'slam_bg', 'mega', 'orbit', 'mosaic', 'mosaic_wall', 'end_card', 'flash_ring', 'iris', 'black']);
// kiểu phụ đề có CSS (#cap.<style>) → top / cỡ / đậm / font; kiểu vẽ bằng hàm (CAPTION_STYLES) dùng bảng dưới
const CAP_FN = { realestate: v => ({ top: v ? 925 : 585, size: v ? 30 : 32, weight: 600, family: 'var(--sans)' }) };
export function capStyle(css, style, vert) {
  const rule = sel => { const m = new RegExp(`(?:^|\\n)\\s*${sel.replace(/[.#]/g, x => `\\${x}`)}\\s*\\{([^}]*)\\}`).exec(css || ''); return m ? m[1] : ''; };
  const pick = (body, p) => { const m = new RegExp(`(?:^|[;\\s])${p}\\s*:\\s*([^;]+)`).exec(body); return m ? m[1].trim() : null; };
  const base = rule('#cap'), own = style ? rule(`#cap.${style}`) : '', g = p => pick(own, p) ?? pick(base, p);
  const fnS = CAP_FN[style]?.(vert);
  return { top: fnS?.top ?? parseFloat(g('top')) ?? 636, size: fnS?.size ?? (parseFloat(g('font-size')) || 30), weight: fnS?.weight ?? (+g('font-weight') || 600),
    family: fnS?.family ?? (g('font-family') || 'var(--sans)'), color: (g('color') || '#fff').replace(/var\(--[\w-]+\)/, '#fff'), upper: g('text-transform') === 'uppercase',
    side: [parseFloat(g('left')) || 0, parseFloat(g('right')) || 0] };
}
// khoảng giờ phụ đề bị ẩn (cảnh hideCaptions, captionsHide)
function hiddenSpans(tl) {
  const out = [];
  for (const s of tl.scenes || []) if (!s.hidden && (s.hideCaptions ?? DEFAULT_HIDE.has(s.type))) out.push([s.t0, s.t1]);
  for (const h of tl.captionsHide || []) if (h && Number.isFinite(+h.t0)) out.push([+h.t0, +h.t1]);
  return out.sort((a, b) => a[0] - b[0]);
}
function visibleParts(t0, t1, spans) {
  let parts = [[t0, t1]];
  for (const [a, b] of spans) parts = parts.flatMap(([x, y]) => (b <= x || a >= y ? [[x, y]] : [[x, Math.min(y, a)], [Math.max(x, b), y]].filter(p => p[1] - p[0] > .04)));
  return parts;
}
export const capText = c => (c.words || []).map(w => w.w).join(' ').replace(/\s+/g, ' ').trim() || String(c.text || '');
function captionLayers(tl, caps, ctx) {
  if (!Array.isArray(caps) || !caps.length || tl.caption_style === 'none' || tl.burnin?.mode === 'off') return [];
  const { k, fps, DW, B } = ctx, st = capStyle(ctx.css, tl.caption_style, ctx.vert), spans = hiddenSpans(tl), out = [];
  const col = parseColor(st.color) || parseColor('#fff'), font = fontOf(st.family, st.weight, false, B);
  caps.filter(c => !c.hidden).forEach((c, i) => {
    for (const [a, b] of visibleParts(c.t0, c.t1, spans)) {
      const txt = st.upper ? capText(c).toUpperCase() : capText(c), size = num(c.size, st.size), y = num(c.y, st.top) + size * .6, x = num(c.x, DW / 2);
      const boxW = DW - st.side[0] - st.side[1] - 40;
      out.push({ type: 'text', name: `Phụ đề ${i + 1}`, text: txt, font, size: r3(size * k), color: col.c, just: 'center', alignOff: 0, tracking: 0, leading: r3(size * 1.2 * k),
        box: r3(boxW * k), stroke: null, fx: [shadowFx([0, 2, 6, 'rgba(0,0,0,.65)'], B, k)], in: r3(a), out: r3(b),
        anim: sampleAnim(a, b, fps, k, t => ({ m: T(x, y), o: 1 })), approx: [], caption: true });
    }
  });
  return out;
}
const srtTime = t => { const ms = Math.max(0, Math.round(t * 1000)), h = Math.floor(ms / 36e5), m = Math.floor(ms / 6e4) % 60, s = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
export const toSrt = caps => (caps || []).filter(c => !c.hidden && capText(c)).map((c, i) => `${i + 1}\n${srtTime(c.t0)} --> ${srtTime(c.t1)}\n${capText(c)}\n`).join('\n');

// ---------- clip chính + âm thanh ----------
const VIDEO_EXT = /\.(mp4|mov|m4v|webm|mkv|avi)$/i;
function clipLayers(tl, ctx, addFootage, env) {
  const { k, DW, DH, fps } = ctx, out = [], manifest = [];
  let t = 0;
  (tl.clips || []).forEach((c, i) => {
    if (c.hidden) return;
    const d = SpeedMap.dur(c, tl.fps || 30), sp = num(c.speed, 1) || 1, t0 = t, t1 = t + d;
    t = t1;
    let id = null, why = '';
    const seq = c.src && typeof c.src === 'object' ? c.src : null;
    if (typeof c.src === 'string') id = addFootage(c.src, VIDEO_EXT.test(c.src) ? 'video' : 'image');
    else if (seq?.seq && env.seqExists(seq.seq)) { id = addFootage(seq.seq, 'seq', { fps: seq.fps || fps }); why = 'chuỗi ảnh → mp4 H.264'; }
    else if (typeof c.audio === 'string' && env.hasVideo(c.audio)) { id = addFootage(c.audio, 'video'); why = 'chuỗi ảnh không có trên đĩa → dùng video gốc ở clip.audio'; }
    if (!id) { manifest.push({ name: `Clip ${i + 1}`, mode: 'skip', note: 'không tìm thấy nguồn hình' }); return; }
    const info = env.probe(ctx.footage[id].src) || {};
    const fw = info.w || DW * k, fh = info.h || DH * k, cover = (c.fit || 'cover') !== 'contain';
    const base = (cover ? Math.max((DW * k) / fw, (DH * k) / fh) : Math.min((DW * k) / fw, (DH * k) / fh)) * num(c.zoom, 1) * 100;
    const ap = [];
    if (c.kf?.length) ap.push('keyframe clip bỏ qua');
    if (c.mask) ap.push('mặt nạ clip bỏ qua');
    if (c.filter) ap.push('bộ lọc màu bỏ qua');
    if (SpeedMap.isHold?.(c) || c.speed_curve || c.curve) ap.push('giữ khung / đường cong tốc độ → tốc độ đều');
    if (c.fit === 'blurfill') ap.push('nền mờ blurfill bỏ qua');
    const x = (DW / 2) * k;
    out.push({ type: 'footage', name: `Clip ${i + 1}`, src: id, start: r3(t0 - num(c.in, 0) / sp), stretch: r3(100 / sp), in: r3(t0), out: r3(t1),
      anim: { p: [r3(x), r3((DH / 2) * k)], s: [r3(c.flip ? -base : base), r3(base)], r: 0, o: 100 }, fx: [], approx: ap,
      audio: { db: c.mute ? null : r3(20 * Math.log10(Math.max(1e-4, num(c.volume, 1)))) }, videoOnly: id !== null && ctx.footage[id].kind === 'seq' });
    manifest.push({ name: `Clip ${i + 1}`, mode: ap.length ? 'approx' : 'native', note: [why, ...ap].filter(Boolean).join('; ') });
    // chuỗi ảnh không mang tiếng: thêm layer âm thanh từ clip.audio
    if (ctx.footage[id].kind === 'seq' && typeof c.audio === 'string' && env.exists(c.audio) && !c.mute) {
      const aid = addFootage(c.audio, 'audio');
      out.push({ type: 'audio', name: `Giọng clip ${i + 1}`, src: aid, start: r3(t0 - num(c.in, 0) / sp), stretch: r3(100 / sp), in: r3(t0), out: r3(t1), db: r3(20 * Math.log10(Math.max(1e-4, num(c.volume, 1)))) });
    }
  });
  return { layers: out, manifest };
}
function audioLayers(tl, ctx, addFootage, env) {
  const A = tl.audio || {}, out = [], manifest = [], D = ctx.D;
  const fadeKeys = (t0, t1, db, fi, fo) => { const keys = [[t0, fi > 0 ? -60 : db], [t0 + fi, db], [t1 - fo, db], [t1, fo > 0 ? -60 : db]]; const k = keys.filter((x, i) => i === 0 || x[0] > keys[i - 1][0] + 1e-3); return { t: k.map(x => r3(x[0])), v: k.map(x => r3(x[1])) }; };
  (A.music || []).forEach((m, i) => {
    if (m.hidden) return;
    const f = m.file || env.findLib('music', m.mood);
    if (!f || !env.exists(f)) { manifest.push({ name: `Nhạc ${i + 1}`, mode: 'skip', note: `thiếu file nhạc ${m.file || m.mood}` }); return; }
    const id = addFootage(f, 'audio'), len = env.probe(ctx.footage[id].src)?.dur || 0, t0 = num(m.t0, 0), t1 = num(m.t1, D), off = num(m.offset, 0), db = num(m.gain, -20);
    const fi = Math.max(.12, m.fade_in || 0), fo = Math.max(.12, m.fade_out || 0);
    // nhạc lặp: mỗi vòng một layer (AE không lặp audio), vòng đầu bắt đầu từ offset
    let at = t0, src0 = off, n = 0;
    while (at < t1 - .01 && n < 50) {
      const seg = len > 0 ? Math.min(t1 - at, len - src0) : t1 - at;
      if (seg <= .01) { src0 = 0; n++; continue; }
      out.push({ type: 'audio', name: `Nhạc ${i + 1}${n ? ` (lặp ${n})` : ''}`, src: id, start: r3(at - src0), stretch: 100, in: r3(at), out: r3(at + seg), db: fadeKeys(at, at + seg, db, at === t0 ? fi : 0, at + seg >= t1 - .01 ? fo : 0) });
      at += seg; src0 = 0; n++;
    }
    manifest.push({ name: `Nhạc ${i + 1}`, mode: A.duck?.on ? 'approx' : 'native', note: `${db} dB${n > 1 ? `, lặp ${n} vòng` : ''}${A.duck?.on ? '; tự hạ nhạc (duck) không dịch được, xem lớp tham chiếu mix' : ''}` });
  });
  (A.sfx || []).forEach((s, i) => {
    if (s.hidden) return;
    const f = env.findLib('sfx', s.name);
    if (!f) { manifest.push({ name: `SFX ${s.name}`, mode: 'skip', note: 'thiếu file' }); return; }
    const id = addFootage(f, 'audio'), len = env.probe(ctx.footage[id].src)?.dur || 1, t0 = Math.max(0, num(s.t, 0));
    out.push({ type: 'audio', name: `SFX ${s.name}`, src: id, start: r3(t0), stretch: 100, in: r3(t0), out: r3(Math.min(D, t0 + len)), db: num(s.gain, -14) });
  });
  const tracks = A.tracks || [], solo = tracks.some(t => t.solo);
  tracks.forEach((tr, ti) => {
    if (tr.mute || (solo && !tr.solo)) { manifest.push({ name: `Track ${tr.name || ti + 1}`, mode: 'skip', note: 'tắt tiếng / không solo' }); return; }
    (tr.items || []).forEach((it, j) => {
      if (!it.file || !env.exists(it.file)) return;
      const id = addFootage(it.file, 'audio'), t0 = num(it.t0, 0), a = num(it.in, 0), len = env.probe(ctx.footage[id].src)?.dur || 0, b = num(it.out, len || a + 1);
      const db = num(it.gain, 0) + num(tr.gain, 0);
      out.push({ type: 'audio', name: `${tr.name || `Track ${ti + 1}`} ${j + 1}`, src: id, start: r3(t0 - a), stretch: 100, in: r3(t0), out: r3(t0 + b - a), db: fadeKeys(t0, t0 + b - a, db, num(it.fade_in, 0), num(it.fade_out, 0)) });
    });
    manifest.push({ name: `Track ${tr.name || ti + 1}`, mode: tr.duck || (tr.items || []).some(x => x.eq) ? 'approx' : 'native', note: `${(tr.items || []).length} đoạn, gain track ${num(tr.gain, 0)} dB${tr.duck ? '; duck bỏ qua' : ''}` });
  });
  // không có clip: giọng là audio.voice đặt ở 0
  if (!(tl.clips || []).length && typeof A.voice === 'string' && env.exists(A.voice)) {
    const id = addFootage(A.voice, 'audio');
    out.push({ type: 'audio', name: 'Giọng', src: id, start: 0, stretch: 100, in: 0, out: r3(D), db: 0 });
  }
  if (typeof A.mix === 'string' && env.exists(A.mix)) {
    const id = addFootage(A.mix, 'audio');
    out.push({ type: 'audio', name: 'Bản mix engine (tham chiếu, tắt)', src: id, start: 0, stretch: 100, in: 0, out: r3(D), db: 0, enabled: false });
    manifest.push({ name: 'Bản mix engine', mode: 'native', note: 'lớp tham chiếu đã tắt: giọng đã lọc, duck, EQ như bản xuất MP4' });
  }
  return { layers: out, manifest };
}

// ---------- cảnh nào dịch được ----------
const NATIVE = new Set(['text', 'shape', 'celem', 'photo']);
// lý do phải dựng bằng engine (bake), hoặc '' khi dịch được sang layer thật
export function bakeReason(s) {
  if (!NATIVE.has(s.type)) return `module "${s.type}" vẽ bằng HTML/CSS riêng`;
  if (s.kf?.length) return 'keyframe cảnh';
  if (s.mask) return 'mặt nạ cảnh';
  if (s.filter) return 'bộ lọc màu cảnh';
  if (s.type === 'photo' && (s.anim || typeof (s.media || s.src) !== 'string')) return s.anim ? 'hoạt ảnh cảnh ảnh' : 'ảnh là chuỗi khung';
  if (s.type === 'photo' && /\.(mp4|mov|webm|m4v)$/i.test(s.media || s.src || '')) return 'ảnh là video';
  if ((s.lines || []).some(L => L.kf?.length)) return 'keyframe dòng chữ';
  if (s.type === 'celem' && !CELEM.check(s.spec).ok) return 'element riêng lỗi spec';
  if (s.type === 'text' && !(s.lines || []).length) return 'cảnh chữ rỗng';
  return '';
}

// timeline → mô tả. o: { captions, css (engine/style.css), env: { exists, seqExists, hasVideo, probe, findLib } }
export function mapTimeline(tl, o = {}) {
  const env = { exists: () => false, seqExists: () => false, hasVideo: () => false, probe: () => null, findLib: () => null, ...(o.env || {}) };
  const W = tl.width || 1280, H = tl.height || 720, fps = tl.fps || 30, vert = H > W;
  const [DW, DH] = tl.design || (vert ? [720, 1280] : [1280, 720]);
  const D = num(tl.duration, 0) || 0, k = W / DW, B = brandOf(tl);
  const ctx = { k, fps, D, DW, DH, C: [DW / 2, DH / 2], B, landscape: !vert, vert, css: o.css || '', footage: {} };
  const comps = [], bakes = [], manifest = [];
  const addComp = c => { const id = `c${comps.length + 1}`; comps.push({ id, ...c }); return id; };
  const addFootage = (src, kind, extra = {}) => {
    const key = `${kind}:${src}`, hit = Object.values(ctx.footage).find(f => f.key === key);
    if (hit) return hit.id;
    const id = `f${Object.keys(ctx.footage).length + 1}`, base = path.basename(String(src)).replace(/%0?\d*d/, 'seq').replace(/[^\w.-]+/g, '_');
    const file = kind === 'seq' ? `assets/${id}_${base.replace(/\.\w+$/, '')}.mp4` : `assets/${id}_${base}`;
    ctx.footage[id] = { id, key, kind, src, file, ...extra };
    return id;
  };
  // z-order từ dưới lên: clip → cảnh theo thứ tự (nhóm grp = một pre-comp ở chỗ phần đầu tiên) → phụ đề; âm thanh riêng
  const cl = clipLayers(tl, ctx, addFootage, env);
  manifest.push(...cl.manifest);
  const main = cl.layers.filter(L => L.type !== 'audio');
  const scenes = (tl.scenes || []).map((s, i) => ({ s, i })).filter(x => !x.s.hidden);
  const groups = new Map();
  for (const x of scenes) if (x.s.grp) { if (!groups.has(x.s.grp)) groups.set(x.s.grp, []); groups.get(x.s.grp).push(x); }
  const sceneLayers = ({ s, i }) => {
    const idx = `#${i + 1}`, why = bakeReason(s);
    if (why) {
      const t1 = Math.min(D || s.t1 + .32, s.t1 + .32);
      const id = `b${bakes.length + 1}`;
      bakes.push({ id, scene: i, t0: r3(s.t0), t1: r3(t1), reason: why, file: `assets/${id}_${s.type}.mov` });
      manifest.push({ name: `${idx} ${s.type}`, mode: 'baked', note: why });
      return [{ type: 'baked', name: `${idx} ${s.type} (baked)`, bake: id, start: r3(s.t0), in: r3(s.t0), out: r3(t1), anim: { p: [r3((DW / 2) * k), r3((DH / 2) * k)], s: [100, 100], r: 0, o: 100 }, fx: [], approx: [] }];
    }
    let ls = [];
    if (s.type === 'text') ls = (s.lines || []).map((L, j) => textLayer(L, s, ctx, `${idx}.${j + 1}`)).filter(Boolean).reverse();
    else if (s.type === 'shape') ls = [shapeLayer(s, ctx, idx)];
    else if (s.type === 'celem') ls = [celemComp(s, ctx, idx, addComp, addFootage)].filter(Boolean);
    else if (s.type === 'photo') ls = [...(s.lines || []).map((L, j) => textLayer(L, s, ctx, `${idx}.${j + 1}`)).filter(Boolean).reverse(), ...(photoLayers(s, ctx, idx, addComp, addFootage) || [])];
    const ap = [...new Set(ls.flatMap(L => L.approx || []))];
    manifest.push({ name: `${idx} ${s.type}`, mode: ap.length ? 'approx' : 'native', note: ap.join('; ') || `${ls.length} layer` });
    return ls; // đầu mảng = trên cùng
  };
  const done = new Set();
  for (const x of scenes) {
    if (done.has(x)) continue;
    if (x.s.grp) {
      const mem = groups.get(x.s.grp);
      mem.forEach(m => done.add(m));
      const g0 = Math.min(...mem.map(m => m.s.t0)), g1 = Math.max(...mem.map(m => (bakeReason(m.s) ? Math.min(D || m.s.t1 + .32, m.s.t1 + .32) : sceneEnd(m.s, D))));
      const inner = mem.flatMap(m => sceneLayers(m).reverse()).reverse().map(L => shift(L, -g0)); // phần sau nằm trên
      const id = addComp({ name: `Nhóm ${x.s.grp_name || x.s.grp}`, w: W, h: H, dur: r3(g1 - g0), layers: inner });
      main.push({ type: 'comp', name: `Nhóm ${x.s.grp_name || x.s.grp}`, comp: id, start: r3(g0), in: r3(g0), out: r3(g1), anim: { p: [W / 2, H / 2], s: [100, 100], r: 0, o: 100 }, fx: [], approx: [], group: x.s.grp });
    } else main.push(...sceneLayers(x).reverse());
    done.add(x);
  }
  const caps = captionLayers(tl, o.captions, ctx);
  if (caps.length) {
    const id = addComp({ name: 'Phụ đề', w: W, h: H, dur: r3(D), layers: caps.slice().reverse() });
    main.push({ type: 'comp', name: 'Phụ đề', comp: id, start: 0, in: 0, out: r3(D), anim: { p: [W / 2, H / 2], s: [100, 100], r: 0, o: 100 }, fx: [], approx: [] });
    manifest.push({ name: 'Phụ đề', mode: 'approx', note: `${caps.length} text layer kiểu "${tl.caption_style || 'mặc định'}" (chữ đều, không nhấn từng từ); SRT kèm theo` });
  }
  const au = audioLayers(tl, ctx, addFootage, env);
  manifest.push(...au.manifest);
  for (const x of ['fx', 'efx']) if ((tl[x] || []).length) manifest.push({ name: x === 'fx' ? 'Hiệu ứng khung (fx)' : 'Khối Hiệu ứng (efx)', mode: 'skip', note: `${tl[x].length} khối hiệu ứng toàn khung chưa xuất` });
  if (tl.face_track || (tl.clips || []).some(c => c.reframe)) manifest.push({ name: 'Bám mặt đổi khung', mode: 'skip', note: 'clip đặt giữa khung, không bám mặt' });
  const mainId = 'main';
  comps.unshift({ id: mainId, name: o.name || tl.title || 'Studio', w: W, h: H, dur: r3(D), layers: [...main].reverse().concat(), audio: au.layers.concat(cl.layers.filter(L => L.type === 'audio')) });
  // layers của comp: đầu mảng = trên cùng (thứ tự AE: index 1 = trên cùng)
  return { w: W, h: H, fps, dur: r3(D), k: r3(k), design: [DW, DH], footage: Object.values(ctx.footage).map(({ key, ...f }) => f), comps, bakes, manifest };
}
// dời mọi giờ của layer (đưa vào pre-comp nhóm)
function shift(L, dt) {
  const sh = v => (v == null ? v : r3(v + dt)), ch = c => (c && typeof c === 'object' && !Array.isArray(c) && c.t ? { ...c, t: c.t.map(sh) } : c);
  const o = { ...L, in: sh(L.in), out: sh(L.out) };
  if (L.start != null) o.start = sh(L.start);
  if (L.anim) o.anim = Object.fromEntries(Object.entries(L.anim).map(([kk, v]) => [kk, ch(v)]));
  return o;
}
