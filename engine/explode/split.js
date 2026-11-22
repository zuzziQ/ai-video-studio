// S31 M222: bộ chuyển gói split (engine/packs/split.js): split_label = chip bo tròn (nền tối mờ, viền màu, chấm / icon) + chữ.
// So khung: s31_explode_teach (k ≤ 0,24).
(function (X) {
  if (!X) return;
  const { r1, len, rgba, tokC, base, text, box, delay } = X.H;
  const lum = c => { const A = X.H.hex(c); return A ? (A[0] * .299 + A[1] * .587 + A[2] * .114) / 255 : 1; };
  // Nhãn chip: x, y = tâm (align left / right: mép); size = % cỡ cả chip.
  function split_label(s, ctx) {
    const B = ctx.brand || {}, colV = s.color || B.accent || '#FFD84A', solid = !!s.solid, hc = s.hideCaptions ?? false;
    const fs = s.font_size || 27, sc = (s.size ?? 100) / 100, S = q => q * sc, up = s.upper !== false, raw = String(s.text ?? 'ĐANG XEM'), txt = up ? raw.toUpperCase() : raw;
    const b = base(s, ctx, `Nhãn ${raw}`.slice(0, 40)), dot = s.dot ?? !s.icon, ic = s.icon ? fs * 1.2 : 0, fg = solid ? (lum(colV) > .55 ? '#0B0B0C' : '#FFFFFF') : (B.light || '#FFFFFF');
    const lead = dot ? 12 + 10 : ic ? ic + 10 : 5 + 10, tw = len(txt) * fs * (up ? .65 : .56), w = 18 + lead + tw + 24 + 3, h = fs * 1.3 + 22 + 3;
    const ax = s.align === 'left' ? 0 : s.align === 'right' ? -1 : -.5, x0 = (s.x ?? ctx.W / 2) + ax * S(w), y0 = (s.y ?? 170) - S(h) / 2, out = [];
    const L = [{ k: 'pill', x: 0, y: 0, w: S(w), h: S(h), fill: solid ? colV : 'rgba(12,14,19,.78)', stroke: solid ? 'rgba(255,255,255,.25)' : rgba(colV, .55), sw: S(1.5), shadow: { x: 0, y: S(8), blur: S(22), color: 'rgba(0,0,0,.4)' } }];
    if (dot) L.push({ k: 'round', x: S(19.5), y: S(h / 2 - 6), w: S(12), h: S(12), r: S(6), fill: solid ? fg : colV, shadow: { x: 0, y: 0, blur: S(8), color: solid ? fg : colV } });
    else if (!ic) L.push({ k: 'round', x: S(19.5), y: S(h / 2 - fs * .525), w: S(5), h: S(fs * 1.05), r: S(3), fill: colV });
    out.push(box(b, 'Chip nhãn', x0, y0, S(w), S(h), L, { anim: 'pop' }));
    if (ic) out.push({ ...b, type: 'sticker', src: String(s.icon), t: b.t0, x: r1(x0 + S(19.5 + ic / 2)), y: r1(y0 + S(h) / 2), size: Math.round(S(ic)), outline: 0, bob: false, from: 'pop' });
    out.push(text(b, delay({ text: txt, x: r1(x0 + S(19.5 + lead)), y: r1(y0 + S(h) / 2), align: 'left', size: r1(S(fs)), lh: 1.3, weight: 800, italic: false, style: 'dark', color: solid ? fg : tokC(B, 'light', fg), font: "'Montserrat','Be Vietnam Pro',sans-serif", anim: 'fade' }, .05), hc));
    return { elements: out, missing: ['giãn chữ .06em', 'chấm nhấp nháy', 'nền mờ kính'] };
  }
  X.add({ split_label });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
