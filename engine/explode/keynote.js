// S31 M222: bộ chuyển gói keynote (engine/packs/keynote.js): keynote_bigtype = nhãn trên vàng, chữ lớn vàng (hoặc lockup big + big2),
// dòng phụ, vạch vàng. Đơn vị của gói: u(v) = v · size / 96 px; khối rộng s.w (584), tâm (x, y), căn giữa.
// Quầng vàng (text-shadow) bỏ; "|từ|" vàng trong dòng phụ thành chữ thường (một dòng chữ chỉ một màu).
(function (X) {
  if (!X) return;
  const { r1, tokC, base, text, box, delay } = X.H;
  const FONT = "'Be Vietnam Pro',sans-serif";
  function keynote_bigtype(s, ctx) {
    const B = ctx.brand || {}, size = s.size || 96, u = v => v * size / 96, lock = s.big2 != null, hc = s.hideCaptions ?? true;
    const goldV = s.color || B.primary || '#F7D33B', gold = s.color ? goldV : tokC(B, 'primary', goldV), white = '#F4F2E5';
    const font = s.font ? String(s.font).replace(/"/g, "'") : B.font && !/var\(/.test(B.font) ? B.font : FONT;
    const big = String(s.big ?? '1 phút'), b = base(s, ctx, `Chữ lớn ${big}`.slice(0, 40));
    const ks = u(lock ? 20 : 19), kH = s.kicker ? ks * 1.2 + u(6) : 0;
    const bH = lock ? u(58) * 1.1 + u(64) * 1.08 : size;
    const subH = s.sub ? u(10) + u(26) * 1.2 : 0, rule = s.rule || lock ? (s.rule || 210) : 0, rH = rule ? u(12) + u(5) : 0;
    const x = s.x ?? ctx.W / 2, y = s.y ?? ctx.H / 2, out = [];
    let yy = y - (kH + bH + subH + rH) / 2;
    if (s.kicker) { out.push(text(b, { text: String(s.kicker).toUpperCase(), x: r1(x), y: r1(yy + ks * 1.2 / 2), size: r1(ks), lh: 1.2, weight: 800, style: 'dark', color: gold, font, anim: 'fade' }, hc)); yy += kH; }
    if (lock) {
      out.push(text(b, delay({ text: big, x: r1(x), y: r1(yy + u(58) * 1.1 / 2), size: r1(u(58)), lh: 1.1, weight: 800, style: 'dark', color: white, font, anim: 'slide_u' }, .1), hc));
      yy += u(58) * 1.1;
      out.push(text(b, delay({ text: String(s.big2), x: r1(x), y: r1(yy + u(64) * 1.08 / 2), size: r1(u(64)), lh: 1.08, weight: 800, style: 'dark', color: gold, font, anim: 'slide_u' }, .3), hc));
      yy += u(64) * 1.08;
    } else {
      const L = { text: big, x: r1(x), y: r1(yy + size / 2), size: r1(size), lh: 1, weight: 800, style: 'dark', color: gold, font, anim: 'pop' };
      if (s.count && /\d/.test(big)) L.count = Math.min(5, Math.max(.2, s.count_dur ?? .9));
      out.push(text(b, delay(L, .08), hc)); yy += size;
    }
    if (s.sub) { yy += u(10); out.push(text(b, delay({ text: String(s.sub).replace(/\|/g, ''), x: r1(x), y: r1(yy + u(26) * 1.2 / 2), size: r1(u(26)), lh: 1.2, weight: 600, style: 'dark', color: white, font, anim: 'slide_u' }, .35), hc)); yy += u(26) * 1.2; }
    if (rule) {
      yy += u(12); const w = u(rule), h = u(5);
      out.push(delay(box(b, 'Vạch vàng', x - w / 2, yy, w, h, [{ k: 'round', x: 0, y: 0, w, h, r: 3, fill: goldV, in: 'grow_x', dur: .45 }]), .45));
    }
    return { elements: out, missing: ['quầng vàng quanh chữ lớn', '|từ| vàng trong dòng phụ thành chữ thường', 'giãn chữ nhãn trên'] };
  }
  X.add({ keynote_bigtype });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
