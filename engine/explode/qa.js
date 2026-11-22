// S31 M222: bộ chuyển gói qa (engine/packs/qa.js): thẻ trắng viền mực + bóng lệch (neo-brutal), chip nhãn, chữ gõ dần (anim 'type').
// "|từ|" (tô vàng / hồng trong module) thành chữ thường (ghi ở missing). Kích thước theo em của module (size = cỡ chữ gốc).
(function (X) {
  if (!X) return;
  const { SANS, r1, len, tokC, tokF, base, text, box, delay } = X.H;
  const pal = (B, s = {}) => ({ y: s.color || tokC(B, 'primary', '#FFD60A'), yV: s.color || B.primary || '#FFD60A', ink: '#111216', pink: '#FF3D7F', blue: '#2F7BFF', grey: '#6B7280',
    font: s.font ? String(s.font).replace(/"/g, "'") : tokF(B, 'font', SANS) });
  const plain = t => String(t ?? '').replace(/\|/g, '');
  const brut = (c, w, h, r, sh = [8, 10]) => ({ k: 'round', x: 0, y: 0, w, h, r, fill: '#FFFFFF', stroke: c.ink, sw: 4, shadow: { x: sh[0], y: sh[1], blur: 0, color: c.ink } });
  // ảnh đại diện tròn: gradient hồng → xanh, viền trắng, chữ cái đầu của tên
  const avatar = (b, c, x0, y0, d, user, av, hc) => {
    if (av && !/\.(png|jpe?g|webp|gif)$/i.test(av)) return [box(b, 'Ảnh đại diện', x0, y0, d, d, [{ k: 'round', x: 0, y: 0, w: d, h: d, r: d / 2, fill: { from: c.pink, to: c.blue, angle: 135 }, stroke: '#FFFFFF', sw: 2 },
      { k: 'text', x: 0, y: 0, w: d, h: d, text: '{text}', font: 'Be Vietnam Pro', size: d * .55, weight: 900, color: '#FFFFFF', lh: 1 }], { text: String(av), anim: 'pop', hideCaptions: hc })];
    if (av) return [{ ...b, type: 'photo', mode: 'card', src: av, card: { x: r1(x0), y: r1(y0), w: r1(d), h: r1(d), r: r1(d / 2) }, border_w: 2, border_color: '#FFFFFF', shadow: false, kb: 0 }];
    const ini = (String(user).replace('@', '')[0] || 'B').toUpperCase();
    return [box(b, 'Ảnh đại diện', x0, y0, d, d, [{ k: 'round', x: 0, y: 0, w: d, h: d, r: d / 2, fill: { from: c.pink, to: c.blue, angle: 135 }, stroke: '#FFFFFF', sw: 2 },
      { k: 'text', x: 0, y: 0, w: d, h: d, text: '{text}', font: 'Be Vietnam Pro', size: d * .48, weight: 900, color: '#FFFFFF', lh: 1 }], { text: ini, anim: 'pop', hideCaptions: hc })];
  };

  // Câu hỏi lớn: thẻ trắng viền mực, huy hiệu "?" vàng ở góc, chip "CÂU HỎI #n", câu hỏi gõ dần. variant 'full' thêm nền tối mờ.
  function qa_question(s, ctx) {
    const B = ctx.brand || {}, c = pal(B, s), v = ctx.H > ctx.W, size = s.size || (v ? 44 : 38), hc = s.hideCaptions ?? false;
    const q = plain(s.text || 'Bạn nghĩ sao?'), chip = `${String(s.label || 'Câu hỏi').toUpperCase()}${s.num != null ? ` #${s.num}` : ''}`, b = base(s, ctx, s.num != null ? `Câu hỏi ${s.num}` : 'Câu hỏi');
    const w = s.w || (v ? 600 : 760), x = s.x ?? ctx.W / 2, y = s.y ?? (v ? (s.variant === 'full' ? 560 : 340) : 240), e = size;
    const tw = w - 1.4 * e - 8 - e, tL = Math.max(1, Math.ceil(len(q) * e * .56 / tw)), cs = .5 * e, chH = cs * 1.3 + .4 * e;
    const h = .55 * e + chH + .35 * e + tL * e * 1.22 + .65 * e + 8, x0 = x - w / 2, y0 = y - h / 2, out = [];
    if (s.variant === 'full') out.push(box(b, 'Nền tối', 0, 0, ctx.W, ctx.H, [{ k: 'rect', x: 0, y: 0, w: ctx.W, h: ctx.H, fill: 'rgba(10,10,14,.55)' }], { anim: 'fade' }));
    out.push(box(b, 'Thẻ câu hỏi', x0, y0, w, h, [brut(c, w, h, .5 * e)], { anim: 'pop' }));
    const bd = Math.round(e * 1.9);
    out.push(delay(box(b, 'Huy hiệu ?', x0 + w + .55 * e - bd, y0 - .85 * e, bd, bd, [{ k: 'round', x: 0, y: 0, w: bd, h: bd, r: bd / 2, fill: c.yV, stroke: c.ink, sw: 3, rot: 6, shadow: { x: 3, y: 4, blur: 0, color: c.ink } },
      { k: 'text', x: 0, y: 0, w: bd, h: bd, text: '{text}', font: 'Be Vietnam Pro', size: bd * .66, weight: 900, color: c.ink, lh: 1, rot: 6 }], { text: '?', anim: 'pop', hideCaptions: hc }), .1));
    const ix = x0 + 4 + .7 * e, iy = y0 + 4 + .55 * e, cw = 1.2 * e + len(chip) * cs * .84;
    out.push(delay(box(b, 'Nhãn câu hỏi', ix, iy, cw, chH, [{ k: 'round', x: 0, y: 0, w: cw, h: chH, r: .4 * cs, fill: c.ink }, { k: 'text', x: 0, y: 0, w: cw, h: chH, text: '{text}', font: 'Be Vietnam Pro', size: cs, weight: 900, color: c.yV, lh: 1.3 }],
      { text: chip, anim: 'fade', hideCaptions: hc }), .1));
    out.push(text(b, delay({ text: q, x: r1(ix), y: r1(iy + chH + .35 * e + tL * e * 1.22 / 2), w: Math.round(tw), align: 'left', size: e, lh: 1.22, weight: 800, italic: false, style: 'dark', color: c.ink, font: c.font, anim: 'type' }, s.type_delay ?? .3), hc));
    return { elements: out, missing: ['|từ| màu hồng thành chữ thường', 'huy hiệu ? lắc nhẹ', 'con trỏ gõ chữ', 'giãn chữ nhãn'] };
  }

  // Bình luận người xem: bong bóng trắng (ảnh đại diện, "Trả lời bình luận của", tên, câu hỏi). variant 'input': ô bình luận
  // bo tròn (ảnh, chữ gõ dần, nút gửi hồng) + dòng kêu gọi vàng viền mực bên dưới.
  function qa_comment_q(s, ctx) {
    const B = ctx.brand || {}, c = pal(B, s), v = ctx.H > ctx.W, e = s.size || (v ? 28 : 24), hc = s.hideCaptions ?? false, user = String(s.user || '@ban.xem.video');
    const inp = s.variant === 'input', x = s.x ?? (v ? 360 : 640), y = s.y ?? (v ? (inp ? 770 : 300) : (inp ? 560 : 200)), out = [];
    if (inp) {
      const t0 = String(s.text || 'Hỏi tiếp ở bình luận nhé 👇'), b = base(s, ctx, 'Ô bình luận'), w = v ? 620 : 640, ad = 2.1 * e, sd = 2.2 * e, h = Math.max(ad, sd) + .8 * e + 6;
      const lab = s.label !== '' ? String(s.label || 'HỎI TIẾP Ở BÌNH LUẬN') : '', ls = 1.1 * e, labH = lab ? .5 * e + ls * 1.2 : 0, top = y - (h + labH) / 2, x0 = x - w / 2, cy = top + h / 2;
      out.push(box(b, 'Ô bình luận', x0, top, w, h, [{ k: 'pill', x: 0, y: 0, w, h, fill: '#FFFFFF', stroke: c.ink, sw: 3, shadow: { x: 6, y: 8, blur: 0, color: c.ink } }], { anim: 'slide_u' }));
      out.push(...avatar(b, c, x0 + 3 + .5 * e, cy - ad / 2, ad, user, s.avatar, hc));
      out.push(delay(box(b, 'Nút gửi', x0 + w - 3 - .45 * e - sd, cy - sd / 2, sd, sd, [{ k: 'round', x: 0, y: 0, w: sd, h: sd, r: sd / 2, fill: c.pink }, { k: 'text', x: 0, y: 0, w: sd, h: sd, text: '{text}', font: 'Be Vietnam Pro', size: sd * .45, weight: 900, color: '#FFFFFF', lh: 1 }],
        { text: '➤', anim: 'pop', hideCaptions: hc }), .1));
      const tx = x0 + 3 + .5 * e + ad + .5 * e;
      out.push(text(b, delay({ text: t0, x: r1(tx), y: r1(cy), w: Math.round(x0 + w - sd - .95 * e - tx), align: 'left', size: e, lh: 1.25, weight: 700, italic: false, style: 'dark', color: c.ink, font: c.font, anim: 'type' }, .45), hc));
      if (lab) out.push(text(b, delay({ text: lab, x: r1(x), y: r1(top + h + .5 * e + ls * 1.2 / 2), size: ls, lh: 1.2, weight: 900, italic: false, style: 'ink', color: c.y, font: c.font, anim: 'pop' }, .3), hc));
      return { elements: out, missing: ['chữ gợi ý "Thêm bình luận…" trước khi gõ', 'con trỏ gõ chữ', 'nút gửi nảy khi gõ xong'] };
    }
    const q = plain(s.text || 'Làm sao để bắt đầu khi chưa biết gì?'), b = base(s, ctx, `Bình luận ${user}`), lab = String(s.label || 'Trả lời bình luận của');
    // khối tuyệt đối neo left = x (rồi dời −50 %): bề rộng co theo chữ, tối đa max-width và phần khung còn lại bên phải x
    const maxW = v ? 620 : 680, padX = .7 * e, ad = 2.1 * e, hdW = ad + .45 * e + Math.max(len(lab) * .62 * e * .52, len(user) * .8 * e * .6);
    const tW0 = len(q) * e * .56, w = Math.min(maxW, Math.max(hdW, tW0) + 2 * padX, Math.max(160, ctx.W - x)), tw = w - 2 * padX, tL = Math.max(1, Math.ceil(tW0 / tw));
    const h = .55 * e + ad + .3 * e + tL * e * 1.26 + .6 * e, x0 = x - w / 2, y0 = y - h / 2, out2 = out;
    out2.push(box(b, 'Bong bóng bình luận', x0, y0, w, h, [{ k: 'round', x: 0, y: 0, w, h, r: .6 * e, fill: '#FFFFFF', shadow: { x: 0, y: 14, blur: 34, color: 'rgba(0,0,0,.35)' } },
      { k: 'rect', x: 1.4 * e, y: h - .55 * e - .1 * e, w: 1.1 * e, h: 1.1 * e, fill: '#FFFFFF', rot: 45 }], { anim: 'slide_r' }));
    const ix = x0 + padX, iy = y0 + .55 * e;
    out2.push(...avatar(b, c, ix, iy, ad, user, s.avatar, hc).map(o => delay(o, .1)));
    const hx = ix + ad + .45 * e;
    out2.push(text(b, delay({ text: lab, x: r1(hx), y: r1(iy + ad / 2 - .8 * e * 1.15 / 2), align: 'left', size: r1(.62 * e), lh: 1.15, weight: 600, italic: false, style: 'dark', color: c.grey, font: c.font, anim: 'fade' }, .1), hc));
    out2.push(text(b, delay({ text: user, x: r1(hx), y: r1(iy + ad / 2 + .62 * e * 1.15 / 2), align: 'left', size: r1(.8 * e), lh: 1.15, weight: 900, italic: false, style: 'dark', color: c.ink, font: c.font, anim: 'fade' }, .1), hc));
    out2.push(text(b, delay({ text: q, x: r1(ix), y: r1(iy + ad + .3 * e + tL * e * 1.26 / 2), w: Math.round(tw), align: 'left', size: e, lh: 1.26, weight: 800, italic: false, style: 'dark', color: c.ink, font: c.font, anim: 'fade' }, .2), hc));
    return { elements: out2, missing: ['|từ| tô vàng thành chữ thường', 'bong bóng nghiêng −1,5°'] };
  }

  X.add({ qa_question, qa_comment_q });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
