// Bộ chuyển gói neon (engine/packs/neon.js), S31 M222: chữ phát sáng (neon_bigtype), số đếm (neon_counter), chip logo (neon_logochip).
// Chữ phát sáng: ruột chữ là text element; quầng (nhiều lớp bóng màu đậm) là một celem chữ trong suốt đặt dưới, vì text element chỉ có
// bóng theo kiểu dựng sẵn. Không giữ module: mọi phần dựng lại được. neon_frame / flash / emoji / scatter / doodle chưa rã (nền
// video, hoạt ảnh không có chữ cố định).
(function (X) {
  if (!X) return;
  const { base, text, box, delay, rgba, r1, NORMAL, SANS } = X.H;
  const N = { yellow: '#FFFF6B', frame: '#B388FF', chip: '#0E0A18' };
  const HALO = { '#FFFF6B': '#FFE11A', '#FFFB87': '#FFE11A', '#FFBCFF': '#BA50FF', '#FFBDFF': '#BA50FF', '#FFC2EA': '#FF4FB8', '#FFC2FF': '#BA50FF', '#7CF5D0': '#19D9A0' };
  const halo = c => HALO[String(c || '').toUpperCase()] || c;
  const safe = v => String(v ?? '').replace(/["<>;{}\\]/g, '').trim();

  // bề ngang ước của Be Vietnam Pro 700–800 (cùng bảng estW của gói)
  function estW(t, size) {
    let w = 0;
    for (const ch of String(t)) {
      const c = ch.normalize('NFD')[0];
      w += c === ' ' ? .27 : /[iljtfr.,'!:;|1]/.test(c) ? .36 : /[mwMW]/.test(c) ? .9 : /[A-Z0-9]/.test(c) ? .7 : .6;
    }
    return w * size;
  }
  // celem quầng sáng: chữ trong suốt, ba lớp bóng màu glow (10 / 26 / 58 px như glowShadow của gói)
  function haloBox(b, name, t, cx, cy, size, lh, glow, font, weight, ls = 0) {
    const w = estW(t, size) * 1.15 + size, h = size * lh + size * .4;
    const lay = (blur, a) => ({ k: 'text', x: 0, y: 0, w, h, text: '{text}', font, size, weight, color: 'transparent', lh, ls, shadow: { x: 0, y: 0, blur, color: rgba(glow, a) } });
    return box(b, name, cx - w / 2, cy - h / 2, w, h, [lay(10, .95), lay(26, .8), lay(58, .45)], { text: t, anim: 'pop' });
  }

  // Chữ lớn phát sáng: mỗi dòng (\n) một text element ruột nhạt + một celem quầng đậm phía dưới
  function neon_bigtype(s, ctx) {
    const b = base(s, ctx, 'Chữ neon lớn'), x = s.x ?? ctx.W / 2, y = s.y ?? 400, col = safe(s.color) || N.yellow, glow = safe(s.glow) || halo(col);
    const rows = String(s.text || '3 PHÚT').split('\n');
    let size = s.size || 108;
    const wMax = Math.max(...rows.map(l => estW(l, size)));
    if (wMax > ctx.W - 92) size = Math.floor(size * (ctx.W - 92) / wMax);
    const lh = 1.02, top = y - rows.length * size * lh / 2, out = [];
    rows.forEach((l, i) => {
      if (!l.trim()) return;
      const cy = r1(top + (i + .5) * size * lh);
      out.push(delay(haloBox(b, `Quầng dòng ${i + 1}`, l, x, cy, size, lh, glow, 'Be Vietnam Pro', 800), i * .08));
      out.push(text(b, delay({ text: l, x, y: cy, size, lh, weight: 800, style: 'dark', color: col, font: SANS, anim: 'pop' }, i * .08), s.hideCaptions ?? false));
    });
    return { elements: out, missing: ['gõ từng chữ thay bằng pop', 'quầng là bản chép chữ: sửa chữ thì sửa cả celem quầng'] };
  }

  // Số đếm: icon (eye / play / heart / up) dựng bằng lớp celem, số chạy bằng count của text element, nhãn phụ
  const SEG = { // đoạn thẳng trong hộp 100×100 của svg gói
    up: [[14, 74, 38, 46], [38, 46, 58, 62], [58, 62, 88, 24], [66, 24, 88, 24], [88, 24, 88, 46]],
    play: [[30, 20, 80, 50], [80, 50, 30, 80], [30, 80, 30, 20]],
  };
  function neon_counter(s, ctx) {
    const b = base(s, ctx, 'Số đếm neon'), x = s.x ?? 470, y = s.y ?? 250, size0 = s.size || 86, hc = s.hideCaptions ?? false;
    const room = Math.max(160, 2 * Math.min(x, ctx.W - x) - 40), from = s.from ?? 0, to = s.to ?? 100;
    const dec = s.decimals ?? (Number.isInteger(from) && Number.isInteger(to) ? 0 : 1);
    const num = (s.prefix || '') + (+to).toFixed(dec) + (s.unit ? ' ' + s.unit : '');
    // lớp .fit của module co số về bề ngang cột (≈ cỡ icon), sàn 70 % (engine/fit.js)
    const is = Math.round(size0 * 1.2), size = Math.round(size0 * Math.max(.7, Math.min(1, room / Math.max(1, estW(num, size0)), (s.icon === '' ? room : is) / Math.max(1, estW(num, size0)))));
    const lab = s.label ? Math.round(size0 * .36) : 0, ic = s.icon !== '';
    const H = (ic ? is + 2 : 0) + size + (lab ? 2 + lab * NORMAL : 0);
    let yy = y - H / 2; const out = [], missing = ['quầng trắng quanh icon và số', 'phóng nảy vào thay bằng pop'];
    if (ic) {
      const seg = SEG[s.icon] || null, u = is / 100, sw = 9 * u;
      if (seg) out.push(box(b, 'Icon số đếm', x - is / 2, yy, is, is, seg.map(([x1, y1, x2, y2]) => {
        const L = Math.hypot(x2 - x1, y2 - y1) * u, cx = (x1 + x2) / 2 * u, cy = (y1 + y2) / 2 * u;
        return { k: 'line', x: cx - (L + sw) / 2, y: cy - sw / 2, w: L + sw, h: sw, sw, stroke: '#FFFFFF', rot: r1(Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI) };
      }), { anim: 'pop' }));
      else { out.push({ ...b, type: 'sticker', src: { eye: '👁️', heart: '🤍' }[s.icon || 'eye'] || '👁️', t: b.t0, x: r1(x), y: r1(yy + is / 2), size: is, outline: 0, bob: false, from: 'pop' }); missing.push('icon mắt / tim thành emoji'); }
      yy += is + 2;
    }
    out.push(text(b, delay({ text: num, x, y: r1(yy + size / 2), size, lh: 1, weight: 800, style: 'clean', color: '#FFFFFF', font: SANS, anim: 'pop',
      count: Math.min(5, Math.max(.2, s.dur_roll || 1.4)) }, .1), hc));
    yy += size;
    if (lab) out.push(text(b, delay({ text: String(s.label), x, y: r1(yy + 2 + lab * NORMAL / 2), size: lab, weight: 700, style: 'clean', color: '#FFFFFF', font: SANS, anim: 'pop' }, .1), hc));
    if (from !== 0) missing.push('đếm bắt đầu từ 0 thay vì from');
    return { elements: out, missing };
  }

  // Chip logo: thẻ tối viền neon (celem), logo (icon element) hoặc chữ, nhãn dưới chip
  function neon_logochip(s, ctx) {
    const b = base(s, ctx, 'Chip logo'), x = s.x ?? ctx.W / 2, y = s.y ?? 1000, size = s.size || 120, col = safe(s.color) || N.frame, hc = s.hideCaptions ?? false;
    const out = [box(b, 'Chip', x - size / 2, y - size / 2, size, size, [{ k: 'round', x: 0, y: 0, w: size, h: size, r: Math.round(size * .25), fill: safe(s.bg) || N.chip,
      stroke: rgba(col, .5), sw: 1.5, shadow: { x: 0, y: 0, blur: 34, color: rgba(col, .35) } }], { anim: 'pop' })];
    const missing = ['bóng đổ dưới chip (chỉ giữ quầng)'];
    if (s.icon) out.push(delay({ ...b, type: 'icon', icon: s.icon, x: r1(x), y: r1(y), size: Math.round(size * .56), color: '#FFFFFF', anim: 'pop' }, .05));
    else {
      const tx = String(s.text || 'LOGO');
      out.push(text(b, delay({ text: tx, x, y, size: Math.round(size * (tx.length > 5 ? .2 : .26)), weight: 800, style: 'dark', color: '#FFFFFF', font: SANS, anim: 'pop' }, .05), hc));
      if (!s.text) missing.push('logo thương hiệu thành chữ LOGO');
    }
    if (s.label) { const ls = Math.round(size * .26); out.push(text(b, delay({ text: String(s.label), x, y: r1(y + size / 2 + 14 + ls * NORMAL / 2), size: ls, weight: 800, style: 'clean', color: '#FFFFFF', font: SANS, anim: 'pop' }, .1), hc)); }
    return { elements: out, missing };
  }

  X.add({ neon_bigtype, neon_counter, neon_logochip });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
