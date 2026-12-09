// S29 M212: nướng sẵn bằng ffmpeg (C39, mục 5a của docs/plans/S28-edit-kieu-capcut.md) — phông xanh, LUT .cube, HSL, curves,
// ổn định hình biến chuỗi khung của đoạn in–out thành chuỗi mới; engine chỉ đổi chuỗi ảnh, không thêm mã dựng hình.
// Hàm thuần dùng chung cho engine (engine.js srcFrame), Studio (studio/features/86_bake.js), route (studio/routes/86_bake.mjs),
// job nền `bake` (scripts/bake_job.mjs qua scripts/queue.mjs) và test Node (scripts/tests/s29_bake.test.mjs).
//   clip.bake = { chroma?, lut?, hsl?, curves?, stab?,   ← tham số người dùng (Thuộc tính clip → Hiệu chỉnh)
//                 seq?, hash?, p540? }                    ← kết quả job: chuỗi nướng .studio/bake/<hash>/%05d.jpg|png
// hash = tham số đã chuẩn hoá + chuỗi nguồn + khoảng khung: đổi tham số hay in / out là hash khác → engine bỏ chuỗi cũ,
// đọc chuỗi gốc kèm CSS gần đúng (approxCss) tới khi nướng xong. Số khung của chuỗi nướng trùng số khung gốc (n0…n1);
// ngoài khoảng đó, hay ảnh nướng lỗi, đọc chuỗi gốc (không trắng khung).
(function (root) {
  'use strict';
  const DIR = '.studio/bake', OK = '.ok', V = 3; // V 2: sửa trộn LUT bị đảo + strength của HSL; V 3: phông nền nhạt màu (keyInfo) → hash mới, chuỗi nướng cũ được nướng lại
  const num = (v, a, b, d = 0) => { const x = +v; return Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : d; };
  const r2 = v => Math.round(v * 100) / 100;
  const r3 = v => Math.round(v * 1000) / 1000;
  const HEX = /^#[0-9a-f]{6}$/i;
  const BANDS = ['all', 'r', 'y', 'g', 'c', 'b', 'm'];
  const BAND_VI = { all: 'Mọi màu', r: 'Đỏ', y: 'Vàng', g: 'Xanh lục', c: 'Xanh lơ', b: 'Xanh lam', m: 'Tím' };
  // preset của bộ lọc curves trong ffmpeg
  const CURVES = ['none', 'lighter', 'darker', 'increase_contrast', 'medium_contrast', 'strong_contrast', 'linear_contrast', 'vintage', 'cross_process', 'color_negative', 'negative'];
  const CURVES_VI = { none: 'Không', lighter: 'Sáng hơn', darker: 'Tối hơn', increase_contrast: 'Tăng tương phản', medium_contrast: 'Tương phản vừa', strong_contrast: 'Tương phản mạnh',
    linear_contrast: 'Tương phản đều', vintage: 'Cổ điển', cross_process: 'Cross process', color_negative: 'Âm bản màu', negative: 'Âm bản' };
  const LUT_FILE = /^\.studio\/bake\/luts\/[0-9a-f]{12,40}\.cube$/;

  // S42 M271: xoá chữ / logo cố định chỗ. clip.bake.wipe = { mode: 'delogo' | 'blur', boxes: [{ x, y, w, h, t0?, t1? }] }
  // x, y, w, h = % khung nguồn; t0 / t1 = giây nguồn (vùng chỉ hiện một đoạn), thiếu = cả đoạn clip
  // soft (2026-11-23, đo trên video thật của chủ repo): delogo trên nền có vân (gỗ) để lại sọc dọc; làm mịn nhẹ trong vùng xoá sọc.
  // Chế độ mới thay vì đổi delogo: hash của clip đã nướng delogo / blur không đổi, không phải nâng V
  const WIPE_MODES = ['delogo', 'soft', 'blur'], WIPE_MODES_VI = { delogo: 'Xoá (lấp từ viền)', soft: 'Xoá + làm mịn', blur: 'Làm mờ' }, WIPE_MAX = 8;
  function wipeBox(v) {
    if (!v || typeof v !== 'object' || !(+v.w > 0) || !(+v.h > 0)) return null;
    const x = r2(num(v.x, 0, 99)), y = r2(num(v.y, 0, 99));
    const bx = { x, y, w: r2(num(v.w, 1, 100 - x)), h: r2(num(v.h, 1, 100 - y)) };
    const t0 = +v.t0, t1 = +v.t1;
    if (v.t0 != null && v.t1 != null && Number.isFinite(t0) && Number.isFinite(t1) && t1 > t0 && t1 > 0) { bx.t0 = r2(Math.max(0, t0)); bx.t1 = r2(t1); }
    return bx;
  }
  // S42 M272: kết quả videowipe (engine ngoài, người dùng tự cài) của đoạn clip. vw = { d, a }: d = mã đoạn đã dò
  // (.studio/wipe/<d>/), a = mã bộ lựa chọn Xoá / Giữ đã duyệt. MP4 sạch ở vwClean(vw); job bake tách khung từ đó thay chuỗi gốc
  const VW_DIR = '.studio/wipe', HEX16 = /^[0-9a-f]{16}$/;
  const wipeVw = v => (v && typeof v === 'object' && HEX16.test(v.d || '') && HEX16.test(v.a || '') ? { d: v.d, a: v.a } : null);
  const vwClean = vw => `${VW_DIR}/${vw.d}/full-${vw.a}/clean.mp4`;
  // mã bộ lựa chọn: chỉ id của track chọn Xoá, sắp xếp (Giữ là mặc định) → cùng lựa chọn thì cùng mã
  const vwRange = r => hashOf(JSON.stringify({ vw: 1, seq: r.seq, fps: r.fps, n0: r.n0, n1: r.n1 })); // mã đoạn d
  const vwKey = act => hashOf(JSON.stringify(Object.keys(act || {}).filter(k => act[k] === 'remove').sort()));

  // tham số đã kẹp, chỉ thao tác có tác dụng; không còn gì → null (clip không cần nướng)
  function ops(b) {
    if (!b || typeof b !== 'object') return null;
    const o = {};
    // wipe đứng đầu: vùng tính theo khung gốc nên chạy trước ổn định hình. Clip không có wipe giữ nguyên chuỗi JSON → hash cũ, không nướng lại
    const wp = b.wipe;
    if (wp && typeof wp === 'object') {
      const boxes = (Array.isArray(wp.boxes) ? wp.boxes : []).slice(0, WIPE_MAX).map(wipeBox).filter(Boolean), vw = wipeVw(wp.vw);
      // vw chỉ thêm khoá khi có: clip chỉ có vùng vẽ tay giữ nguyên JSON (hash) của M271
      if (boxes.length || vw) o.wipe = { mode: WIPE_MODES.includes(wp.mode) ? wp.mode : 'delogo', boxes, ...(vw ? { vw } : {}) };
    }
    const k = b.chroma;
    if (k && HEX.test(k.color || '')) o.chroma = { color: k.color.toLowerCase(), strength: Math.round(num(k.strength, 0, 100, 40)), edge: Math.round(num(k.edge, 0, 100, 10)), spill: Math.round(num(k.spill, 0, 100, 50)) };
    const l = b.lut;
    if (l && LUT_FILE.test(l.file || '')) o.lut = { file: l.file, mix: Math.round(num(l.mix, 0, 100, 100)) };
    if (o.lut && !o.lut.mix) delete o.lut;
    const h = b.hsl;
    if (h) {
      const x = { band: BANDS.includes(h.band) ? h.band : 'all', hue: Math.round(num(h.hue, -180, 180)), sat: Math.round(num(h.sat, -100, 100)), light: Math.round(num(h.light, -100, 100)) };
      if (x.hue || x.sat || x.light) o.hsl = x;
    }
    const c = b.curves;
    if (c) {
      const x = { preset: CURVES.includes(c.preset) ? c.preset : 'none', shadows: Math.round(num(c.shadows, -50, 50)), highlights: Math.round(num(c.highlights, -50, 50)) };
      if (x.preset !== 'none' || x.shadows || x.highlights) o.curves = x;
    }
    const s = b.stab;
    if (s && num(s.strength, 0, 100) > 0) o.stab = { strength: Math.round(num(s.strength, 0, 100)) };
    return Object.keys(o).length ? o : null;
  }

  // khoảng khung gốc (đánh số từ 1) của đoạn in–out đang dùng; ảnh tĩnh / không phải chuỗi → null
  function range(c, tlFps = 30) {
    if (!c || !c.src || typeof c.src !== 'object' || typeof c.src.seq !== 'string') return null;
    const fps = c.src.fps || tlFps, a = Math.max(0, +c.in || 0), b = c.out != null ? +c.out : a + 3;
    const n0 = Math.max(1, Math.floor(a * fps + 1e-6) + 1), n1 = Math.min(c.src.count || 1e9, Math.max(n0, Math.floor(b * fps + 1e-6) + 1));
    return { seq: c.src.seq, fps, n0, n1 };
  }

  // FNV-1a 32 bit, hai hạt giống → 16 hex (đồng bộ, chạy được trong engine lẫn Node)
  function fnv(s, h) { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
  const hex8 = h => ('0000000' + h.toString(16)).slice(-8);
  const hashOf = str => hex8(fnv(str, 2166136261)) + hex8(fnv(str, 0x811c9dc5 ^ 0x5bd1e995));
  // tên khoá JSON theo thứ tự cố định (ops() luôn dựng cùng thứ tự) → chuỗi giống nhau thì hash giống nhau
  function spec(c, tlFps = 30, at = null) { // at = { n0, n1 }: tính theo đoạn khác đoạn in–out hiện tại (đoạn đã nướng, xem baseOf)
    let o = ops(c && c.bake), vwStale = false;
    const r0 = range(c, tlFps), r = r0 && at ? { ...r0, n0: at.n0, n1: at.n1 } : r0;
    if (!o || !r) return null;
    // S42 M272: vw dò trên đoạn khác (cắt lại in/out sau khi Áp) → bỏ vw, chỉ giữ vùng vẽ tay; không chặn LUT / phông xanh / ổn định
    if (o.wipe && o.wipe.vw && o.wipe.vw.d !== vwRange(r)) {
      vwStale = true;
      if (o.wipe.boxes.length) o.wipe = { mode: o.wipe.mode, boxes: o.wipe.boxes }; else delete o.wipe;
      if (!Object.keys(o).length) return null;
    }
    const hash = hashOf(JSON.stringify({ v: V, seq: r.seq, n0: r.n0, n1: r.n1, ops: o }));
    const ext = o.chroma ? 'png' : 'jpg';
    return { ...r, ops: o, hash, ext, out: `${DIR}/${hash}/%05d.${ext}`, ...(vwStale ? { vwStale } : {}) };
  }
  // đoạn đã nướng (bake.n0–n1, ghi lúc gắn kết quả) phủ trọn đoạn in–out hiện tại → đoạn đó: tách / cắt ngắn clip không mất kết quả.
  // Hash tính lại theo đoạn đã nướng nên đổi tham số, nguồn hay nới ra ngoài đoạn thì vẫn là 'stale'. Clip nướng trước đây không có n0 / n1 → null
  function baseOf(c, tlFps) {
    const b = c.bake, r = range(c, tlFps);
    return r && Number.isInteger(b.n0) && Number.isInteger(b.n1) && b.n0 >= 1 && b.n0 <= r.n0 && b.n1 >= r.n1 ? { n0: b.n0, n1: b.n1 } : null;
  }
  const cache = typeof WeakMap === 'function' ? new WeakMap() : null;
  // chuỗi engine đọc cho clip c: { seq, n0, n1, p540 } khi chuỗi nướng khớp tham số hiện tại, không thì null
  function active(c, tlFps = 30) {
    const b = c && c.bake;
    if (!b || typeof b.seq !== 'string' || !b.hash) return null;
    let s = cache && cache.get(b);
    const k = JSON.stringify([b, c.in, c.out, c.src && c.src.seq, tlFps]);
    if (!s || s.k !== k) { s = { k, v: spec(c, tlFps, baseOf(c, tlFps)) }; if (cache) cache.set(b, s); }
    const sp = s.v;
    return sp && sp.hash === b.hash && sp.out === b.seq ? { seq: b.seq, n0: sp.n0, n1: sp.n1, p540: !!b.p540 } : null;
  }
  // trạng thái cho Studio: 'none' (không có thao tác) | 'ready' | 'stale' (cần nướng / đang nướng)
  const state = (c, tlFps) => (!ops(c && c.bake) || !range(c, tlFps) ? 'none' : active(c, tlFps) ? 'ready' : 'stale');

  // CSS xem gần đúng khi chưa có chuỗi nướng khớp (lúc kéo thanh, đang nướng): HSL + curves; phông xanh, LUT, ổn định thì không
  // force = bỏ qua kiểm chuỗi nướng (engine: chuỗi nướng có nhưng ảnh lỗi)
  function approxCss(c, tlFps, force = false) {
    const o = ops(c && c.bake);
    if (!o || (!force && active(c, tlFps))) return '';
    const f = [];
    if (o.hsl) {
      const w = o.hsl.band === 'all' ? 1 : 0.35; // một dải màu: CSS chỉ đổi được cả ảnh, nên nhẹ tay
      if (o.hsl.hue) f.push(`hue-rotate(${Math.round(o.hsl.hue * w)}deg)`);
      if (o.hsl.sat) f.push(`saturate(${r2(1 + (o.hsl.sat / 100) * w)})`);
      if (o.hsl.light) f.push(`brightness(${r2(1 + (o.hsl.light / 200) * w)})`);
    }
    if (o.curves) {
      const p = o.curves.preset, CON = { increase_contrast: 1.15, medium_contrast: 1.25, strong_contrast: 1.45, linear_contrast: 1.2 };
      if (CON[p]) f.push(`contrast(${CON[p]})`);
      if (p === 'lighter') f.push('brightness(1.12)');
      if (p === 'darker') f.push('brightness(.88)');
      if (p === 'vintage') f.push('sepia(.35) contrast(.95)');
      if (p === 'negative' || p === 'color_negative') f.push('invert(1)');
      const sh = o.curves.shadows / 100, hi = o.curves.highlights / 100;
      if (sh || hi) f.push(`brightness(${r2(1 + (sh + hi) / 3)}) contrast(${r2(1 + (hi - sh) / 2)})`);
    }
    return f.join(' ');
  }

  // ---------- ffmpeg ----------
  // Màu khoá theo độ đậm màu: r = khoảng cách UV tới xám, cùng thang với similarity của chromakey (UV kiểu CCIR, chia 255·√2).
  // chromakey chỉ so màu sắc, không so độ sáng: mọi điểm gần xám (da, áo trắng, tóc đen) cách màu khoá đúng r. Với nền nhạt
  // (#9bb1ca: r 0,05) similarity cũ ở độ mạnh 40 là 0,17 > r nên xoá cả người (alpha trung bình 0,04/255, đo M212). Vì vậy:
  //  - chroma (r ≥ 0,1, xanh lá / xanh dương thật): giữ ánh xạ cũ 0,02–0,40.
  //  - pale (0,02 ≤ r < 0,1): similarity = r·(0,1 + 0,75·độ mạnh) — luôn < r, 40 → 0,4r (0,02 với #9bb1ca: nền alpha 19, mặt 248,
  //    tóc 254, váy 247). Bỏ despill: khử màu hắt của nền nhạt làm xỉn da.
  //  - gray (r < 0,02, xám / trắng): UV không phân biệt được, dùng colorkey so RGB (có độ sáng), 40 → 0,10.
  // colorkey không dùng cho nền nhạt có màu: da #ac98a2 chỉ cách #9bb1ca 0,11 theo RGB nên mặt bị khoét trước khi nền sạch.
  function keyInfo(color) {
    if (!HEX.test(color || '')) return { r: 0, mode: 'chroma', pale: false };
    const R = parseInt(color.slice(1, 3), 16), G = parseInt(color.slice(3, 5), 16), B = parseInt(color.slice(5, 7), 16);
    const u = (-0.1687 * R - 0.3313 * G + 0.5 * B) * 224 / 255, v = (0.5 * R - 0.4187 * G - 0.0813 * B) * 224 / 255;
    const r = Math.hypot(u, v) / (255 * Math.SQRT2), mode = r < 0.02 ? 'gray' : r < 0.1 ? 'pale' : 'chroma';
    return { r: r3(r), mode, pale: mode !== 'chroma' };
  }
  // -vf của một bộ thao tác. w, h = cỡ khung gốc (ổn định hình phóng nhẹ để giấu mép); lut = đường dẫn tương đối (cwd = thư mục dự án)
  // S42 M271: vùng % → điểm ảnh chẵn nằm hẳn trong khung (delogo lấp từ viền ngoài vùng nên chừa ≥ 2 px mỗi phía);
  // enable theo số khung n của đầu vào (0 = khung n0), không theo giây: image2 không biết fps thật của chuỗi
  const even = v => Math.round(v / 2) * 2;
  function wipePx(bx, W, H) {
    const X = Math.min(W - 6, Math.max(2, even(bx.x / 100 * W))), Y = Math.min(H - 6, Math.max(2, even(bx.y / 100 * H)));
    return { X, Y, w: Math.max(4, Math.min(W - 2 - X, even(bx.w / 100 * W))), h: Math.max(4, Math.min(H - 2 - Y, even(bx.h / 100 * H))) };
  }
  function wipeEnable(bx, fps, n0, n1) {
    if (bx.t0 == null || !(fps > 0)) return '';
    const a = Math.floor(bx.t0 * fps + 1e-6) + 1 - n0, b = Math.floor(bx.t1 * fps + 1e-6) + 1 - n0;
    if (b < 0 || (n1 && a > n1 - n0)) return null; // vùng nằm ngoài đoạn clip: bỏ
    return a <= 0 && (!n1 || b >= n1 - n0) ? '' : `:enable='between(n,${Math.max(0, a)},${b})'`;
  }
  function wipeVf(wp, { w: W = 0, h: H = 0, fps = 0, n0 = 1, n1 = 0 } = {}) {
    if (!wp.boxes.length) return [];
    if (!(W > 16 && H > 16)) throw new Error('Thiếu cỡ khung gốc để xoá vùng');
    const f = [];
    wp.boxes.forEach((bx, i) => {
      const en = wipeEnable(bx, fps, n0, n1); if (en === null) return;
      const p = wipePx(bx, W, H);
      if (wp.mode === 'blur') {
        const lr = Math.max(1, Math.min(24, Math.floor(Math.min(p.w, p.h) / 4))), cr = Math.max(1, Math.floor(lr / 2));
        f.push(`split[wa${i}][wb${i}];[wb${i}]crop=${p.w}:${p.h}:${p.X}:${p.Y},boxblur=luma_radius=${lr}:luma_power=3:chroma_radius=${cr}:chroma_power=3[wc${i}];[wa${i}][wc${i}]overlay=${p.X}:${p.Y}${en}`);
      } else if (wp.mode === 'soft') {
        // bán kính 3 (đo: 3 hết sọc, 6 phẳng hẳn); kẹp ≤ nửa cạnh ngắn của vùng, chroma ≤ nửa luma (yuv420)
        const lr = Math.max(1, Math.min(3, Math.floor(Math.min(p.w, p.h) / 2) - 1)), cr = Math.max(1, Math.min(2, Math.floor(lr / 2) + 1, Math.floor(Math.min(p.w, p.h) / 4) - 1));
        f.push(`delogo=x=${p.X}:y=${p.Y}:w=${p.w}:h=${p.h}${en},split[wa${i}][wb${i}];[wb${i}]crop=${p.w}:${p.h}:${p.X}:${p.Y},boxblur=luma_radius=${lr}:luma_power=2:chroma_radius=${cr}:chroma_power=2[wc${i}];[wa${i}][wc${i}]overlay=${p.X}:${p.Y}${en}`);
      } else f.push(`delogo=x=${p.X}:y=${p.Y}:w=${p.w}:h=${p.h}${en}`);
    });
    return f;
  }
  function vf(o, { w = 0, h = 0, fps = 0, n0 = 1, n1 = 0 } = {}) {
    const f = o.wipe ? wipeVf(o.wipe, { w, h, fps, n0, n1 }) : [];
    if (o.stab) {
      const s = o.stab.strength / 100, r = 16 * (1 + Math.round(s * 3)), z = 1 + s * 0.08;
      f.push(`deshake=rx=${r}:ry=${r}:edge=clamp`);
      if (w && h) f.push(`crop=${Math.round(w / z / 2) * 2}:${Math.round(h / z / 2) * 2}`, `scale=${w}:${h}`);
    }
    if (o.chroma) {
      const k = o.chroma, ki = keyInfo(k.color), s = k.strength / 100, e = k.edge / 100;
      if (ki.mode === 'gray') f.push(`colorkey=color=0x${k.color.slice(1)}:similarity=${r3(0.02 + s * 0.2)}:blend=${r3(e * 0.1)}`);
      else if (ki.mode === 'pale') f.push(`chromakey=color=0x${k.color.slice(1)}:similarity=${r3(ki.r * (0.1 + s * 0.75))}:blend=${r3(ki.r * e * 0.75)}`);
      else f.push(`chromakey=color=0x${k.color.slice(1)}:similarity=${r2(0.02 + s * 0.38)}:blend=${r2(e * 0.25)}`);
      if (k.spill && ki.mode === 'chroma') {
        const R = parseInt(k.color.slice(1, 3), 16), B = parseInt(k.color.slice(5, 7), 16), G = parseInt(k.color.slice(3, 5), 16);
        f.push('format=rgba', `despill=type=${B > G && B > R ? 'blue' : 'green'}:mix=${r2(k.spill / 100)}:expand=0`);
      }
    }
    if (o.lut) {
      const lut = `lut3d=file=${o.lut.file}:interp=tetrahedral`;
      if (o.lut.mix >= 100) f.push(lut);
      // blend: đầu vào thứ nhất là lớp trên, all_opacity là phần của lớp trên → LUT ([bk2]) phải đứng trước, mix 90 = 90% LUT
      else f.push(`split[bk0][bk1];[bk1]${lut}[bk2];[bk2][bk0]blend=all_mode=normal:all_opacity=${r2(o.lut.mix / 100)}`);
    }
    // strength mặc định của huesaturation là 1 (thang 0–100): gần như không đổi ảnh. 10 cho hue / sat / sáng cùng tầm với CSS xem
    // trước của approxCss (hue-rotate, saturate, brightness); đo trên khung thật, cao hơn thì intensity tăng vọt
    if (o.hsl) f.push(`huesaturation=hue=${o.hsl.hue}:saturation=${r2(o.hsl.sat / 100)}:intensity=${r2(o.hsl.light / 100)}:colors=${o.hsl.band === 'all' ? 'a' : o.hsl.band}:strength=10`);
    if (o.curves) {
      const c = o.curves, sh = r2(Math.min(1, Math.max(0, 0.25 + c.shadows / 200))), hi = r2(Math.min(1, Math.max(0, 0.75 + c.highlights / 200)));
      const m = c.shadows || c.highlights ? `master='0/0 0.25/${sh} 0.75/${hi} 1/1'` : '';
      f.push(`curves=${[c.preset !== 'none' ? `preset=${c.preset}` : '', m].filter(Boolean).join(':')}`);
    }
    f.push(o.chroma ? 'format=rgba' : 'format=yuvj420p');
    return f.join(',');
  }
  // lệnh ffmpeg (đường dẫn tương đối theo thư mục dự án): chuỗi gốc n0…n1 → outPat, giữ số khung gốc
  // S42 M272: có ops.wipe.vw thì đầu vào là MP4 sạch của videowipe (khung 0 = n0): tpad nhân khung cuối nếu MP4 hụt vài khung,
  // crop về đúng cỡ khung gốc (MP4 tạm được độn lên cỡ chẵn cho libx264)
  function ffArgs(sp, outPat, dims = {}) {
    const N = String(sp.n1 - sp.n0 + 1), vw = sp.ops.wipe && sp.ops.wipe.vw, f = vf(sp.ops, { ...dims, fps: sp.fps, n0: sp.n0, n1: sp.n1 });
    const input = vw ? ['-i', vwClean(vw)] : ['-start_number', String(sp.n0), '-i', sp.seq];
    // exact=1: MP4 là yuv420p, crop mặc định làm tròn cỡ lẻ xuống chẵn (khung gốc lẻ cỡ mất một hàng / cột, M367)
    const chain = vw ? ['tpad=stop=-1:stop_mode=clone', dims.w && dims.h ? `crop=${dims.w}:${dims.h}:0:0:exact=1` : '', f].filter(Boolean).join(',') : f;
    return ['-v', 'error', '-y', ...input, '-frames:v', N,
      '-vf', chain, ...(sp.ext === 'png' ? ['-compression_level', '3'] : ['-q:v', '3']), '-start_number', String(sp.n0), outPat];
  }
  // tóm tắt cho Claude / thẻ: "Phông xanh, LUT 80%, HSL"
  function label(o) {
    if (!o) return '';
    return [o.wipe && o.wipe.vw && 'Xoá chữ (videowipe)', o.wipe && o.wipe.boxes.length && `Xoá ${o.wipe.boxes.length} vùng${o.wipe.mode === 'blur' ? ' (mờ)' : o.wipe.mode === 'soft' ? ' (mịn)' : ''}`, o.chroma && 'Phông xanh', o.lut && `LUT${o.lut.mix < 100 ? ' ' + o.lut.mix + '%' : ''}`, o.hsl && `HSL ${BAND_VI[o.hsl.band].toLowerCase()}`,
      o.curves && `Đường cong${o.curves.preset !== 'none' ? ' ' + CURVES_VI[o.curves.preset].toLowerCase() : ''}`, o.stab && 'Ổn định hình'].filter(Boolean).join(', ');
  }
  // .cube hợp lệ: có LUT_3D_SIZE 2–65 và đủ dòng số (size³)
  function cubeOk(text) {
    if (typeof text !== 'string' || text.length > 8e6) return false;
    const m = /^\s*LUT_3D_SIZE\s+(\d+)\s*$/m.exec(text), n = m ? +m[1] : 0;
    if (n < 2 || n > 65) return false;
    let rows = 0;
    for (const l of text.split(/\r?\n/)) if (/^\s*-?[\d.]+(e[-+]?\d+)?\s+-?[\d.]+(e[-+]?\d+)?\s+-?[\d.]+(e[-+]?\d+)?\s*$/i.test(l)) rows++;
    return rows === n * n * n;
  }

  // S42 M271: khoảng khung ~sec giây quanh giây nguồn st, nằm trong in–out của clip (Thử 3 giây): clip con để spec() tính hash riêng
  function trialClip(c, st, sec = 3) {
    if (!c || !c.src || typeof c.src !== 'object') return null;
    const a = Math.max(0, +c.in || 0), b = c.out != null ? +c.out : a + 3, len = Math.min(sec, b - a);
    if (!(len > 0)) return null;
    const s = Math.min(b - len, Math.max(a, (+st || a) - len / 2));
    return { src: c.src, in: r2(s), out: r2(s + len), bake: c.bake };
  }

  const api = { VW_DIR, wipeVw, vwClean, vwKey, vwRange, DIR, OK, V, BANDS, BAND_VI, CURVES, CURVES_VI, LUT_FILE, WIPE_MODES, WIPE_MODES_VI, WIPE_MAX, wipeBox, wipePx, trialClip, ops, range, hashOf, spec, active, state, approxCss, keyInfo, vf, ffArgs, label, cubeOk };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.BakeCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
