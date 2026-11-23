// Thước đo "Claude copy element" (scripts/elem_bench.mjs): so element dựng lại (spec celem vẽ bằng engine) với ảnh mẫu.
// Hàm thuần, không phụ thuộc trình duyệt: ảnh là RGBA Uint8 (cùng kích thước, cùng vùng element), hộp là {x, y, w, h} px thiết kế.
//   iou(a, b)                 → 0–1 giao / hợp của hai hộp
//   deltaE(A, B)              → ΔE76 trung bình (CIE Lab, D65) theo điểm ảnh
//   ssim(A, B, w, h)          → SSIM độ sáng, cửa sổ 8×8 không chồng
//   matchParts(parts, layers) → { iou, kind, font, rows }: mỗi phần mẫu ghép lớp cùng lớp (chữ / hình) có IoU cao nhất
// Họ phần: rect/round/pill = hộp; ảnh người tròn (ellipse) nhận cả lớp image; hình khác phải đúng loại.
export function iou(a, b) {
  const x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y), x1 = Math.min(a.x + a.w, b.x + b.w), y1 = Math.min(a.y + a.h, b.y + b.h);
  const i = Math.max(0, x1 - x0) * Math.max(0, y1 - y0), u = a.w * a.h + b.w * b.h - i;
  return u > 0 ? i / u : 0;
}

const lin = c => (c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const fl = t => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
export function lab(r, g, b) {
  const R = lin(r), G = lin(g), B = lin(b);
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, Y = 0.2126 * R + 0.7152 * G + 0.0722 * B, Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const fx = fl(X), fy = fl(Y), fz = fl(Z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
export function deltaE(A, B) {
  let s = 0; const n = Math.min(A.length, B.length) >> 2;
  for (let i = 0; i < n; i++) {
    const p = i * 4, a = lab(A[p], A[p + 1], A[p + 2]), b = lab(B[p], B[p + 1], B[p + 2]);
    s += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  }
  return n ? s / n : 0;
}
const luma = (P, i) => 0.299 * P[i * 4] + 0.587 * P[i * 4 + 1] + 0.114 * P[i * 4 + 2];
export function ssim(A, B, w, h, win = 8) {
  const C1 = (0.01 * 255) ** 2, C2 = (0.03 * 255) ** 2; let sum = 0, cnt = 0;
  for (let y0 = 0; y0 + win <= h; y0 += win) for (let x0 = 0; x0 + win <= w; x0 += win) {
    let ma = 0, mb = 0; const N = win * win;
    for (let y = y0; y < y0 + win; y++) for (let x = x0; x < x0 + win; x++) { const i = y * w + x; ma += luma(A, i); mb += luma(B, i); }
    ma /= N; mb /= N; let va = 0, vb = 0, cv = 0;
    for (let y = y0; y < y0 + win; y++) for (let x = x0; x < x0 + win; x++) { const i = y * w + x, da = luma(A, i) - ma, db = luma(B, i) - mb; va += da * da; vb += db * db; cv += da * db; }
    va /= N - 1; vb /= N - 1; cv /= N - 1;
    sum += ((2 * ma * mb + C1) * (2 * cv + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2)); cnt++;
  }
  return cnt ? sum / cnt : 1;
}

const FAMILY = { rect: 'box', round: 'box', pill: 'box' };
const fam = k => FAMILY[k] || k;
const kindOk = (gt, k) => fam(gt) === fam(k) || (gt === 'ellipse' && k === 'image') || (gt === 'rect' && k === 'image');
// họ font có chân (serif) hay gặp; tên khác coi là không chân
const SERIF = /playfair|dm serif|lora|merriweather|georgia|times|garamond|cormorant|bodoni|baskerville|noto serif|pt serif|libre caslon|abril|prata|cinzel|crimson|^serif$/i;
export const isSerif = fam => SERIF.test(String(fam || '').split(',')[0].replace(/['"]/g, '').trim());

// parts: [{kind, box, font?: 'serif'|'sans'}] · layers: [{kind, box, font?: tên họ font đã tính}] (cùng hệ toạ độ)
export function matchParts(parts, layers) {
  const rows = parts.map(p => {
    const text = p.kind === 'text', same = layers.filter(L => (L.kind === 'text') === text);
    let best = null, bi = 0;
    for (const L of same) { const v = iou(p.box, L.box); if (v > bi) { bi = v; best = L; } }
    const kind = layers.some(L => kindOk(p.kind, L.kind) && iou(p.box, L.box) >= 0.5);
    const font = text && p.font ? !!best && (isSerif(best.font) === (p.font === 'serif')) : null;
    return { kind: p.kind, iou: bi, kindOk: kind, font, got: best?.kind || '' };
  });
  const mean = a => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
  const fonts = rows.filter(r => r.font != null);
  return { iou: mean(rows.map(r => r.iou)), kind: mean(rows.map(r => (r.kindOk ? 1 : 0))), font: fonts.length ? mean(fonts.map(r => (r.font ? 1 : 0))) : null, rows };
}

// S39: hoạt ảnh. frames = [RGBA vùng element] theo lưới giây (khung cuối = đã đứng yên).
// progress → tiến độ 0–1 mỗi khung: 1 − ΔE(khung, khung cuối) / ΔE(khung đầu, khung cuối); không có chuyển động thì toàn 1.
export function progress(frames) {
  if (!frames.length) return [];
  const last = frames[frames.length - 1], d = frames.map(f => deltaE(f, last)), d0 = d[0];
  if (d0 < 1) return d.map(() => 1);
  return d.map(v => Math.min(1, Math.max(0, 1 - v / d0)));
}
// lệch tiến độ trung bình giữa hai đường (cùng lưới giây)
export const curveGap = (a, b) => { const n = Math.min(a.length, b.length); let s = 0; for (let i = 0; i < n; i++) s += Math.abs(a[i] - b[i]); return n ? s / n : 0; };
// giây đầu tiên tiến độ đạt ≥ 0,95 và giữ tới cuối (element "đứng yên")
export function settleAt(p, grid) {
  let k = p.length - 1;
  while (k > 0 && p[k - 1] >= 0.95) k--;
  return grid[k] ?? 0;
}
