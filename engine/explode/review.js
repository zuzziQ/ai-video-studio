// Bộ chuyển rã module của gói review còn thiếu (engine/packs/review.js, S31 M222): rv_proscons, rv_unbox dựng lại hết (thẻ, viên,
// dấu ✓ / ✕, icon emoji, chữ) theo kiểu thẻ của rv_rating_bar / rv_price_compare (engine/explode.js); rv_score theo C44 giữ khối
// module (vòng điểm chạy + số đếm + sao là phần động; tiêu đề / nhãn = khoảng trắng không ngắt giữ cỡ), tiêu đề và nhãn rã thành text.
(function (X) {
  if (!X) return;
  const { base, text, box, delay, r1, len, rgba, scaler, rvPal, rvK, rvCard, rvTier } = X.H;
  const NB = ' ';
  // độ rộng chữ xấp xỉ (em), Montserrat / Be Vietnam Pro đậm
  const tw = (t, size, k = 1) => [...String(t ?? '')].reduce((a, c) => a + (c === ' ' ? .28 : /\d/.test(c) ? .62 : /[()·.,:;!?'\-/]/.test(c) ? .3
    : c !== c.toLowerCase() ? .74 : .56), 0) * size * k;
  const itemsOf = l => (l || []).map(x => (typeof x === 'string' ? { text: x } : x || {}));
  // viên tròn có dấu ✓ / ✕ (ký tự thay nét vẽ)
  const mark = (b, name, x, y, d, fill, ch, S, dl, hc) => delay(box(b, name, x, y, S(d), S(d), [{ k: 'round', x: 0, y: 0, w: S(d), h: S(d), r: S(d / 2), fill, shadow: { x: 0, y: 0, blur: S(12), color: 'rgba(0,0,0,.25)' } },
    { k: 'text', x: 0, y: 0, w: S(d), h: S(d), text: '{text}', font: 'Montserrat', size: S(d * .62), weight: 900, color: '#0B0B0C', lh: 1 }], { text: ch, anim: 'pop', hideCaptions: hc }), dl);

  // Ưu / nhược: thẻ, (tiêu đề), mỗi cột một viên tiêu đề có dấu, mỗi dòng một dấu tròn + chữ; cột giữa là vạch mờ.
  function rv_proscons(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, P = rvPal(B, s), b = base(s, ctx, s.title || 'Ưu / Nhược'), hc = s.hideCaptions ?? false, st = s.stagger ?? .3;
    const pros = itemsOf(s.pros), cons = itemsOf(s.cons), w = s.w || 650, isz = s.item_size || 23, ih = isz * 1.36, ph = 22 * 1.3 + 15, hd = s.title ? 21 * 1.3 + 16 : 0;
    const n = Math.max(pros.length, cons.length), h = 3 + 52 + hd + ph + n * (14 + ih), cw = (w - 3 - 52 - 45.5) / 2;
    const k = rvK(s, v), G = scaler(s.x ?? ctx.W / 2, s.y ?? Math.round(ctx.H * .37), w, h, k), S = G.S, out = [];
    out.push(box(b, 'Thẻ ưu nhược', G.X(0), G.Y(0), S(w), S(h), [rvCard(P, S(w), S(h), k),
      { k: 'rect', x: S(27.5 + cw + 22), y: S(27.5 + hd), w: S(1.5), h: S(h - 55 - hd), fill: 'rgba(255,255,255,.12)' }], { anim: 'slide_u' }));
    if (s.title) out.push(text(b, { text: String(s.title).toUpperCase(), x: r1(G.X(47.5)), y: r1(G.Y(27.5 + 13.65)), align: 'left', size: r1(S(21)), lh: 1.3, weight: 900, color: P.hl, font: P.disp }, hc));
    const col = (list, good, off, x0) => {
      const [cc, ccV] = good ? [P.good, P.goodV] : [P.bad, P.badV], lab = String(good ? s.pros_title ?? 'ƯU ĐIỂM' : s.cons_title ?? 'NHƯỢC ĐIỂM'), y0 = 27.5 + hd;
      const pw = 8 + 26 + 8 + tw(lab, 22, 1.04) + 16 + 3;
      out.push(box(b, good ? 'Viên ưu điểm' : 'Viên nhược điểm', G.X(x0), G.Y(y0), S(pw), S(ph), [{ k: 'pill', x: 0, y: 0, w: S(pw), h: S(ph), fill: rgba(ccV, .14), stroke: rgba(ccV, .6), sw: S(1.5) },
        { k: 'round', x: S(9.5), y: S(ph / 2 - 13), w: S(26), h: S(26), r: S(13), fill: cc },
        { k: 'text', x: S(9.5), y: S(ph / 2 - 13), w: S(26), h: S(26), text: good ? '✓' : '✕', font: 'Montserrat', size: S(17), weight: 900, color: '#0B0B0C', lh: 1 },
        { k: 'text', x: S(42), y: 0, w: S(pw - 30), h: S(ph), text: '{text}', font: P.dispC, size: S(22), weight: 900, color: cc, lh: 1.3, ls: S(.88), align: 'left' }], { text: lab, anim: 'fade', hideCaptions: hc }));
      list.forEach((it, i) => {
        const d = Math.max(0, (it.t ?? b.t0 + .35 + (off + i) * st) - b.t0), ry = y0 + ph + 14 + i * (ih + 14);
        out.push(mark(b, `${good ? 'Ưu' : 'Nhược'} ${i + 1}`, G.X(x0), G.Y(ry + 2), 30, cc, good ? '✓' : '✕', S, d + .05, hc));
        out.push(text(b, delay({ text: String(it.text || ''), x: r1(G.X(x0 + 40)), y: r1(G.Y(ry + ih / 2)), align: 'left', size: r1(S(isz)), lh: 1.36, weight: 700, color: P.text, font: P.font,
          anim: good ? 'slide_r' : 'slide_l' }, d), hc));
      });
    };
    col(pros, true, 0, 27.5); col(cons, false, pros.length, 27.5 + cw + 45.5);
    return { elements: out, missing: ['nền mờ kính', 'giãn chữ tiêu đề', 'dấu ✓ / ✕ là ký tự thay nét vẽ', 'chữ dòng dài tự xuống dòng trong module, ở đây một dòng'] };
  }

  // Trong hộp có: thẻ, tiêu đề + icon góc, mỗi dòng ô tick (✓), icon emoji, chữ.
  function rv_unbox(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, P = rvPal(B, s), b = base(s, ctx, s.title ?? 'Trong hộp có'), hc = s.hideCaptions ?? false, st = s.stagger ?? .3;
    const items = itemsOf(s.items), w = s.w || 520, h = 101 + 68 * items.length, k = rvK(s, v);
    const G = scaler(s.x ?? ctx.W / 2, s.y ?? Math.round(ctx.H * .37), w, h, k), S = G.S, out = [], ix = 27.5, iy = 27.5;
    out.push(box(b, 'Thẻ trong hộp', G.X(0), G.Y(0), S(w), S(h), [rvCard(P, S(w), S(h), k), { k: 'round', x: S(ix), y: S(iy + 17), w: S(10), h: S(10), r: S(3), fill: P.hl }], { anim: 'pop' }));
    out.push(text(b, { text: String(s.title ?? 'Trong hộp có').toUpperCase(), x: r1(G.X(ix + 20)), y: r1(G.Y(iy + 22)), align: 'left', size: r1(S(21)), lh: 1.3, weight: 900, color: P.hl, font: P.disp }, hc));
    out.push({ ...b, type: 'icon', icon: String(s.icon || '📦'), x: r1(G.X(w - ix - 22)), y: r1(G.Y(iy + 22)), size: Math.round(S(44)), color: '#FFFFFF', anim: 'pop', hideCaptions: hc });
    items.forEach((it, i) => {
      const d = Math.max(0, (it.t ?? b.t0 + .35 + i * st) - b.t0), cy = iy + 84 + 68 * i;
      out.push(delay(box(b, `Ô ${i + 1}`, G.X(ix + 6), G.Y(cy - 18), S(36), S(36), [{ k: 'round', x: 0, y: 0, w: S(36), h: S(36), r: S(10), fill: P.goodV, stroke: P.good, sw: S(2.5) },
        { k: 'text', x: 0, y: 0, w: S(36), h: S(36), text: '{text}', font: 'Montserrat', size: S(22), weight: 900, color: '#0B0B0C', lh: 1 }], { text: '✓', anim: 'pop', hideCaptions: hc }), d + .18));
      out.push(delay({ ...b, type: 'icon', icon: String(it.icon || '📦'), x: r1(G.X(ix + 80)), y: r1(G.Y(cy)), size: Math.round(S(44)), color: '#FFFFFF', anim: 'pop', hideCaptions: hc }, d));
      out.push(text(b, delay({ text: String(it.text || ''), x: r1(G.X(ix + 118)), y: r1(G.Y(cy)), align: 'left', size: r1(S(25)), lh: 1.32, weight: 700, color: P.text, font: P.font, anim: 'slide_u' }, d), hc));
    });
    return { elements: out, missing: ['nền mờ kính', 'giãn chữ tiêu đề', 'dấu tick vẽ nét thay bằng ký tự ✓', 'thẻ xoay nhẹ khi vào'] };
  }

  // Điểm tổng: vòng điểm + số đếm + sao giữ khối module (tiêu đề / nhãn = khoảng trắng không ngắt cùng độ rộng); tiêu đề, nhãn rã thành text.
  function rv_score(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, P = rvPal(B, s), max = s.max || 10, sc = s.score ?? 8.6, hc = s.hideCaptions ?? false;
    const title = s.title ?? 'Điểm đánh giá', label = s.label ?? (sc / max >= .8 ? 'Rất đáng tiền' : sc / max >= .62 ? 'Ổn trong tầm giá' : 'Chưa thuyết phục');
    const [colT] = s.color ? [s.color] : rvTier(P, sc, max), b = base(s, ctx, `Điểm ${sc}`);
    const w = 480, tH = title ? 27.3 + 14 : 0, lH = label ? 14 + 52.4 : 0, h = 63 + tH + 240 + 14 + 46 + lH, k = rvK(s, v);
    const G = scaler(s.x ?? ctx.W / 2, s.y ?? Math.round(ctx.H * .34), w, h, k), S = G.S, out = [];
    const tW = title ? tw(String(title).toUpperCase(), 21, 1.18) : 0, lW = label ? tw(label, 28) : 0;
    const rest = { ...s, grp: b.grp, grp_name: b.grp_name, title: title ? NB.repeat(Math.max(1, Math.round(tW / (21 * .42)))) : '', label: label ? NB.repeat(Math.max(1, Math.round(lW / (28 * .28)))) : '' };
    delete rest.cid;
    out.push(rest);
    if (title) out.push(text(b, { text: String(title).toUpperCase(), x: r1(G.X(w / 2 - (20 + tW) / 2 + 20)), y: r1(G.Y(31.5 + 13.65)), align: 'left', size: r1(S(21)), lh: 1.3, weight: 900, color: s.color || colT, font: P.disp }, hc));
    if (label) out.push(text(b, delay({ text: String(label), x: r1(G.X(w / 2)), y: r1(G.Y(31.5 + tH + 240 + 14 + 46 + 14 + 26.2)), size: r1(S(28)), lh: 1.3, weight: 900, color: '#0B0B0C', font: P.disp, anim: 'pop' }, 1.15), hc));
    return { elements: out, missing: ['giãn chữ tiêu đề', 'vòng điểm + số đếm + sao + viên nhãn giữ khối module (C44)', 'độ rộng viên nhãn đo xấp xỉ'] };
  }

  X.add({ rv_proscons, rv_unbox, rv_score });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
