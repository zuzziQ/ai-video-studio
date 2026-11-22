// S31 M222: bộ chuyển gói glow (engine/packs/glow.js): glow_title = chữ lớn kem (Be Vietnam Pro 800) + chữ nhỏ trắng nghiêng bên cạnh
// (hoặc bên dưới khi chật / layout below). Cỡ và bề ngang theo estW / fit của gói; tâm khối ở (x, y). Quầng vàng thay bằng bóng tối
// của text element (style dark).
(function (X) {
  if (!X) return;
  const { r1, base, text, delay } = X.H;
  const FONT = "'Be Vietnam Pro',sans-serif";
  // cùng bảng estW / fit của gói glow
  function estW(t, size, weight = 800, italic = false) {
    let w = 0;
    for (const ch of String(t || '')) {
      if (ch === ' ') w += .26;
      else if (/[A-ZĐÂĂÊÔƠƯÁÀẢÃẠ0-9]/.test(ch.normalize('NFC')) && ch === ch.toUpperCase() && ch !== ch.toLowerCase()) w += .7;
      else if (/[0-9]/.test(ch)) w += .62;
      else if (/[il.,:;'!|]/.test(ch)) w += .28;
      else if (/[mwMW]/.test(ch)) w += .86;
      else if (/\p{Extended_Pictographic}/u.test(ch)) w += 1.1;
      else w += .58;
    }
    return w * size * (weight >= 800 ? 1.03 : 1) + (italic ? size * .22 : 0);
  }
  const fit = (t, size, maxW, weight, italic) => { let s = size; while (s > 18 && estW(t, s, weight, italic) > maxW) s -= 2; return s; };

  function glow_title(s, ctx) {
    const B = ctx.brand || {}, W = ctx.W, M = 60, hc = s.hideCaptions ?? false;
    const cream = B.accent || '#F5F2CD', white = B.light || '#FAFAFA', font = B.font && !/var\(/.test(B.font) ? B.font : FONT;
    const bigT = String(s.big || 'AI'), smT = s.small ? String(s.small) : '', b = base(s, ctx, `Tiêu đề ${bigT}`.slice(0, 40));
    const bs0 = s.size || 210, ss0 = s.small_size || Math.round(bs0 * .46);
    const bs = fit(bigT, bs0, W - M * 2, 800), bw = estW(bigT, bs, 800);
    let ss = fit(smT, ss0, W - M * 2 - bw - bs * .06, 700, true);
    const below = s.layout === 'below' || (smT && ss < ss0 * .62);
    if (below) ss = fit(smT, ss0, W - M * 2 - bs * .3, 700, true);
    const sw = smT ? estW(smT, ss, 700) : 0, x = s.x ?? 360, y = s.y ?? 170, out = [];
    // inline: [big][.06em][small] trên cùng đường chân chữ; below: small lùi .42em, kéo lên .1em
    const tw = below ? Math.max(bw, smT ? bs * .42 + sw : 0) : bw + (smT ? bs * .06 + sw : 0);
    const th = below ? bs * .98 + (smT ? ss * 1.12 - bs * .1 : 0) : bs * .98, x0 = x - tw / 2, y0 = y - th / 2;
    const bigY = y0 + bs * .98 / 2;
    out.push(text(b, { text: bigT, x: r1(x0), y: r1(bigY), align: 'left', size: bs, lh: .98, weight: 800, italic: false, style: 'dark', color: cream, font, anim: 'fade' }, hc));
    if (smT) {
      const sy = below ? y0 + bs * .98 - bs * .1 + ss * 1.12 / 2 : bigY + .375 * bs - .375 * ss - bs * .02;
      out.push(text(b, delay({ text: smT, x: r1(below ? x0 + bs * .42 : x0 + bw + bs * .06), y: r1(sy), align: 'left', size: ss, lh: 1.12, weight: 700, italic: true, style: 'dark', color: white, font, anim: 'slide_u' }, s.small_delay ?? .18), hc));
    }
    return { elements: out, missing: ['quầng vàng quanh chữ (thay bằng bóng tối)', 'quầng loé lúc vào', 'nền tối mờ (shade)'] };
  }
  X.add({ glow_title });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
