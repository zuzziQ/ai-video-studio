// S31 M222: bộ chuyển gói course (engine/packs/course.js): thẻ trắng bo góc + vạch màu, chip nhãn, chữ Lexend / Be Vietnam Pro.
// "*từ khoá*" (tô dạ quang trong module) thành chữ thường (ghi ở missing). Trang bìa chương (course_chapter cover) dựng lại bằng
// celem phủ khung (gradient, bỏ lưới chấm) + chữ số mờ + chip + tiêu đề + vạch + dòng phụ.
(function (X) {
  if (!X) return;
  const { SANS, r1, len, rgba, mix, tokC, tokF, base, text, box, delay } = X.H;
  const LEX = "'Lexend','Be Vietnam Pro',sans-serif";
  const pal = B => ({ pV: B.primary || '#2B59FF', aV: B.accent || '#FFC83D', inkV: B.dark || '#0E1A3A', p: tokC(B, 'primary', '#2B59FF'), a: tokC(B, 'accent', '#FFC83D'),
    ink: tokC(B, 'dark', '#0E1A3A'), muted: '#5B6785', ok: '#12B76A', bad: '#F04438', font: tokF(B, 'font', SANS), disp: tokF(B, 'disp', LEX),
    dispC: B.disp && B.disp !== 'var(--disp)' ? '@disp' : 'Lexend' });
  const plain = t => String(t ?? '').replace(/\*/g, '');
  const fitSize = (t, b0, maxW, maxL, cw = .56) => Math.round(Math.min(b0, (maxL * maxW) / (cw * Math.max(1, len(plain(t))))));
  const SHADOW = { x: 0, y: 18, blur: 44, color: 'rgba(14,26,58,.22)' };
  const isEmoji = v => typeof v === 'string' && v && !/^[\w-]+$/.test(v);

  // Ý chính: thẻ trắng (vạch màu trái), ô icon, chip nhãn (GHI NHỚ / MẸO…), dòng chữ đậm. Hiện ở key_t (bật nảy).
  function course_keypoint(s, ctx) {
    const B = ctx.brand || {}, C = pal(B), v = ctx.H > ctx.W, hc = s.hideCaptions ?? false;
    const K = { remember: ['GHI NHỚ', '📌', C.pV, '#FFFFFF'], note: ['LƯU Ý', '💡', C.aV, C.inkV], warn: ['CHÚ Ý', '⚠️', C.bad, '#FFFFFF'], tip: ['MẸO', '✨', C.ok, '#FFFFFF'] }[s.kind || 'remember'] || ['GHI NHỚ', '📌', C.pV, '#FFFFFF'];
    const label = s.label || K[0], ic = s.icon || K[1], col = s.color || K[2], fg = K[3], b = base(s, ctx, `${label[0]}${label.slice(1).toLowerCase()}`);
    const w = s.w || (v ? 640 : 720), x = s.x ?? ctx.W / 2, y = s.y ?? (v ? 770 : 560), size = s.size || 32, txt = plain(s.text || 'Nội dung cần ghi nhớ');
    const tw = w - 30 - 26 - 84 - 20, tL = Math.max(1, Math.ceil(len(txt) * size * .53 / tw)), chipH = 17 * 1.5 + 4;
    const colH = chipH + 8 + tL * size * 1.38, inner = Math.max(84, colH), h = 22 + 24 + inner, x0 = x - w / 2, y0 = y - h / 2, cy = y0 + 22 + inner / 2;
    const d = Math.max(0, (s.key_t ?? b.t0) - b.t0), out = [];
    out.push(delay(box(b, 'Thẻ ý chính', x0, y0, w, h, [{ k: 'round', x: 0, y: 0, w, h, r: 22, fill: '#FFFFFF', shadow: SHADOW }, { k: 'rect', x: 0, y: 0, w: 9, h, fill: col }], { anim: 'pop' }), d));
    const ix = x0 + 30;
    out.push(delay(box(b, 'Ô icon', ix, cy - 42, 84, 84, [{ k: 'round', x: 0, y: 0, w: 84, h: 84, r: 22, fill: rgba(col, .16) }], { anim: 'pop' }), d));
    if (isEmoji(ic)) out.push(delay({ ...b, type: 'sticker', src: ic, t: b.t0, x: r1(ix + 42), y: r1(cy), size: 54, outline: 0, bob: false, from: 'pop' }, d));
    else out.push(delay({ ...b, type: 'icon', icon: String(ic), x: r1(ix + 42), y: r1(cy), size: 54, color: col, anim: 'pop' }, d));
    const tx = ix + 84 + 20, ty = cy - colH / 2, cw = 24 + len(label) * 17 * .78;
    out.push(delay(box(b, 'Nhãn', tx, ty, cw, chipH, [{ k: 'pill', x: 0, y: 0, w: cw, h: chipH, fill: col }, { k: 'text', x: 0, y: 0, w: cw, h: chipH, text: '{text}', font: C.dispC, size: 17, weight: 800, color: fg, lh: 1.5 }],
      { text: String(label), anim: 'pop', hideCaptions: hc }), d + .05));
    out.push(text(b, delay({ text: txt, x: r1(tx), y: r1(ty + chipH + 8 + tL * size * 1.38 / 2), w: Math.round(tw), align: 'left', size, lh: 1.38, weight: 700, italic: false, style: 'dark', color: C.ink, font: C.font, anim: 'fade' }, d + .1), hc));
    return { elements: out, missing: ['từ khoá *…* tô dạ quang thành chữ thường', 'vòng sáng quanh ô icon', 'giãn chữ nhãn'] };
  }

  // Mở chương: trang bìa phủ khung (cover, mặc định) hoặc thẻ trắng ở trên (cover: false). Chip "BÀI n", tiêu đề, vạch vàng, dòng phụ.
  function course_chapter(s, ctx) {
    const B = ctx.brand || {}, C = pal(B), v = ctx.H > ctx.W, num = String(s.num || 'BÀI 1'), title = plain(s.title || 'Tên bài học'), sub = s.subtitle ?? '';
    const b = base(s, ctx, num), hc = s.hideCaptions ?? true, out = [];
    if (s.cover !== false) {
      const maxW = ctx.W - 120, size = fitSize(title, s.size || (v ? 66 : 72), maxW, 3), x = s.x ?? 60, y = s.y ?? ctx.H * .47;
      const tL = Math.max(1, Math.ceil(len(title) * size * .56 / maxW)), chipH = 26 * 1.5 + 4, subS = v ? 30 : 32;
      const hB = chipH + 22 + tL * size * 1.28 + 20 + 8 + (sub ? 22 + subS * 1.45 : 0);
      let yy = y - hB / 2;
      const digits = ((num.match(/\d+/) || ['1'])[0]).padStart(2, '0'), dsz = v ? 360 : 420;
      out.push(box(b, 'Trang bìa', 0, 0, ctx.W, ctx.H, [{ k: 'rect', x: 0, y: 0, w: ctx.W, h: ctx.H, fill: { from: C.pV, to: mix(C.pV, '#050A24', .28), angle: 155 } }], { anim: 'wipe' }));
      out.push(text(b, delay({ text: digits, x: r1(ctx.W + 30), y: r1((v ? 120 : 40) + dsz * 1.1 / 2), align: 'right', size: dsz, lh: 1.1, weight: 900, italic: false, style: 'dark', color: 'rgba(255,255,255,.07)', font: C.disp, anim: 'slide_l' }, .32), hc));
      const cw = 24 + len(num) * 26 * .78;
      out.push(delay(box(b, 'Chip bài', x, yy, cw, chipH, [{ k: 'pill', x: 0, y: 0, w: cw, h: chipH, fill: C.aV }, { k: 'text', x: 0, y: 0, w: cw, h: chipH, text: '{text}', font: C.dispC, size: 26, weight: 800, color: C.inkV, lh: 1.5 }],
        { text: num, anim: 'pop', hideCaptions: hc }), .2));
      yy += chipH + 22;
      out.push(text(b, delay({ text: title, x: r1(x), y: r1(yy + tL * size * 1.28 / 2), w: Math.round(maxW), align: 'left', size, lh: 1.28, weight: 800, italic: false, style: 'dark', color: '#FFFFFF', font: C.disp, anim: 'slide_u' }, .32), hc));
      yy += tL * size * 1.28 + 20;
      out.push(delay(box(b, 'Vạch', x, yy, 120, 8, [{ k: 'round', x: 0, y: 0, w: 120, h: 8, r: 4, fill: C.aV, in: 'grow_x', dur: .5 }]), .6));
      yy += 8 + 22;
      if (sub) out.push(text(b, delay({ text: String(sub), x: r1(x), y: r1(yy + subS * 1.45 / 2), w: Math.round(maxW), align: 'left', size: subS, lh: 1.45, weight: 500, italic: false, style: 'dark', color: 'rgba(255,255,255,.86)', font: C.font, anim: 'slide_u' }, .55), hc));
      return { elements: out, missing: ['lưới chấm trên nền', 'từ khoá *…* màu vàng thành chữ trắng', 'trang cuộn lên khi tắt'] };
    }
    const w = s.w || (v ? 640 : 760), x = s.x ?? ctx.W / 2, y0 = s.y ?? (v ? 200 : 96), size = fitSize(title, s.size || 46, w - 90, 2);
    const tL = Math.max(1, Math.ceil(len(title) * size * .56 / (w - 70))), chipH = 20 * 1.5 + 4, h = 24 + chipH + 12 + tL * size * 1.3 + (sub ? 8 + 24 * 1.45 : 0) + 26, x0 = x - w / 2;
    out.push(box(b, 'Thẻ chương', x0, y0, w, h, [{ k: 'round', x: 0, y: 0, w, h, r: 22, fill: '#FFFFFF', shadow: SHADOW }, { k: 'rect', x: 0, y: 0, w: 10, h, fill: { from: C.pV, to: mix(C.pV, C.aV, .4), angle: 180 } }], { anim: 'slide_r' }));
    const cw = 24 + len(num) * 20 * .78;
    out.push(delay(box(b, 'Chip bài', x0 + 40, y0 + 24, cw, chipH, [{ k: 'pill', x: 0, y: 0, w: cw, h: chipH, fill: C.pV }, { k: 'text', x: 0, y: 0, w: cw, h: chipH, text: '{text}', font: C.dispC, size: 20, weight: 800, color: '#FFFFFF', lh: 1.5 }],
      { text: num, anim: 'pop', hideCaptions: hc }), .2));
    let yy = y0 + 24 + chipH + 12;
    out.push(text(b, delay({ text: title, x: r1(x0 + 40), y: r1(yy + tL * size * 1.3 / 2), w: Math.round(w - 70), align: 'left', size, lh: 1.3, weight: 800, italic: false, style: 'dark', color: C.ink, font: C.disp, anim: 'fade' }, .32), hc));
    yy += tL * size * 1.3 + 8;
    if (sub) out.push(text(b, delay({ text: String(sub), x: r1(x0 + 40), y: r1(yy + 24 * 1.45 / 2), w: Math.round(w - 70), align: 'left', size: 24, lh: 1.45, weight: 500, italic: false, style: 'dark', color: C.muted, font: C.font, anim: 'fade' }, .55), hc));
    return { elements: out, missing: ['từ khoá *…* tô dạ quang thành chữ thường'] };
  }

  X.add({ course_keypoint, course_chapter });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
