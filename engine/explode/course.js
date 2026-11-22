// S31 M222: bộ chuyển gói course (engine/packs/course.js): thẻ trắng bo góc + vạch màu, chip nhãn, chữ Lexend / Be Vietnam Pro.
// "*từ khoá*" (tô dạ quang trong module) thành chữ thường (ghi ở missing). Trang bìa chương (course_chapter cover) dựng lại bằng
// celem phủ khung (gradient, bỏ lưới chấm) + chữ số mờ + chip + tiêu đề + vạch + dòng phụ.
(function (X) {
  if (!X) return;
  const { SANS, r1, len, rgba, mix, tokC, tokF, base, text, box, delay, fitPx, isImg } = X.H;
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

  // Thanh tiến độ bài (trên cùng): thẻ trắng bo góc + rãnh + vạch chạy, chip "BÀI x/y", tên bài, phần trăm. Thanh chạy theo thời gian
  // dựng một mức cố định (lúc giữa cảnh, tối đa 3 s) vì celem không có hoạt ảnh dài hơn 2 s.
  function course_progress(s, ctx) {
    const B = ctx.brand || {}, C = pal(B), v = ctx.H > ctx.W, hc = s.hideCaptions ?? false, w = s.w || (v ? 640 : 900), x = s.x ?? ctx.W / 2, y = s.y ?? (v ? 152 : 44);
    const lab = `BÀI ${s.idx ?? 1}${s.total ? `/${s.total}` : ''}`, b = base(s, ctx, lab), x0 = x - w / 2, y0 = y - 26, dur = b.t1 - b.t0;
    const f0 = +(s.from ?? 0), f1 = +(s.to ?? 1), p = Math.max(0, Math.min(1, f0 + (f1 - f0) * Math.min(1, Math.min(dur / 2, 3) / Math.max(.1, dur))));
    const chipW = 24 + len(lab) * 17 * .78, chipH = 17 * 1.5 + 4, pct = `${Math.round(p * 100)}%`, pW = len(pct) * 18 * .62 + 4, tx = x0 + 8 + chipW + 12, tw = w - 8 - chipW - 12 - 16 - pW - 12;
    const title = plain(s.title || 'Tên bài học');
    const out = [box(b, 'Thanh tiến độ', x0, y0, w, 52, [{ k: 'round', x: 0, y: 0, w, h: 52, r: 16, fill: 'rgba(255,255,255,.94)', shadow: { x: 0, y: 10, blur: 26, color: 'rgba(14,26,58,.22)' } },
      { k: 'rect', x: 0, y: 46, w, h: 6, fill: rgba(C.pV, .14) }, { k: 'rect', x: 0, y: 46, w: Math.max(1, w * p), h: 6, fill: { from: C.pV, to: C.aV, angle: 90 }, in: 'grow_x', dur: .9, delay: .3 }], { anim: 'slide_d', hideCaptions: hc })];
    out.push(delay(box(b, 'Chip bài', x0 + 8, y - 2 - chipH / 2, chipW, chipH, [{ k: 'pill', x: 0, y: 0, w: chipW, h: chipH, fill: C.pV }, { k: 'text', x: 0, y: 0, w: chipW, h: chipH, text: '{text}', font: C.dispC, size: 17, weight: 800, color: '#FFFFFF', lh: 1.5 }],
      { text: lab, anim: 'pop', hideCaptions: hc }), .1));
    out.push(text(b, delay({ text: title, x: r1(tx), y: r1(y - 2), w: Math.round(tw), align: 'left', size: Math.round(fitPx(title, 20, tw, .56)), lh: 1.6, weight: 700, italic: false, style: 'dark', color: C.ink, font: C.font, anim: 'fade' }, .2), hc));
    out.push(text(b, delay({ text: pct, x: r1(x0 + w - 16), y: r1(y - 2), align: 'right', size: 18, lh: 1.5, weight: 800, italic: false, style: 'dark', color: C.p, font: C.disp, anim: 'fade' }, .3), hc));
    return { elements: out, missing: ['thanh và số % chạy theo thời gian (đứng ở một mức)', 'thẻ trượt xuống kèm nảy'] };
  }

  // Giảng viên (lower third): ô avatar tròn viền màu, thẻ trắng (tên, chức danh có dấu tích, logo nhỏ), vạch gradient dưới thẻ.
  function course_instructor(s, ctx) {
    const B = ctx.brand || {}, C = pal(B), v = ctx.H > ctx.W, hc = s.hideCaptions ?? false, x = s.x ?? (v ? 40 : 60), y = s.y ?? (v ? 790 : 540), sz = s.size || 96;
    const name = String(s.name || B.name || 'Giảng viên'), role = String(s.role || 'Chuyên gia đào tạo'), av = s.avatar || B.logo || '👨‍🏫', logo = s.logo ?? '', b = base(s, ctx, name);
    const nfs = Math.round(sz * .31), rfs = Math.round(sz * .21), nameH = nfs * 1.3, roleH = Math.max(rfs * 1.45, 22), colH = nameH + 2 + roleH;
    const colW = Math.max(len(name) * nfs * .58, 30 + len(role) * rfs * .52), padL = sz / 2 + 20, cardW = padL + colW + (logo ? 18 + 56 : 0) + 26, cardH = 28 + colH, cH = Math.max(sz, cardH);
    const cx = x + sz / 2, out = [];
    const pic = (src, px, py, size, d) => (isImg(src) ? delay({ ...b, type: 'icon', icon: String(src), x: r1(px), y: r1(py), size, color: C.pV, anim: 'pop', hideCaptions: hc }, d)
      : delay({ ...b, type: 'sticker', src: String(src), t: b.t0, x: r1(px), y: r1(py), size, outline: 0, bob: false, from: 'pop', hideCaptions: hc }, d));
    out.push(delay(box(b, 'Thẻ giảng viên', cx, y - cardH / 2, cardW, cardH, [{ k: 'round', x: 0, y: 0, w: cardW, h: cardH, r: 22, fill: '#FFFFFF', shadow: SHADOW }], { anim: 'wipe', hideCaptions: hc }), .15));
    out.push(delay(box(b, 'Vạch dưới thẻ', cx, y + cH / 2 + 2, cardW, 6, [{ k: 'round', x: 0, y: 0, w: cardW, h: 6, r: 3, fill: { from: C.pV, to: C.aV, angle: 90 } }], { anim: 'wipe', hideCaptions: hc }), .3));
    out.push(box(b, 'Avatar', x, y - sz / 2, sz, sz, [{ k: 'round', x: 0, y: 0, w: sz, h: sz, r: sz / 2, fill: '#FFFFFF', stroke: C.pV, sw: 5, shadow: { x: 0, y: 10, blur: 26, color: 'rgba(14,26,58,.3)' } }], { anim: 'pop', hideCaptions: hc }));
    out.push(pic(av, cx, y, Math.round(sz * .62), 0));
    const tx = x + sz + 20, top = y - colH / 2;
    out.push(text(b, delay({ text: name, x: r1(tx), y: r1(top + nameH / 2), w: Math.round(colW + 10), align: 'left', size: nfs, lh: 1.3, weight: 800, italic: false, style: 'dark', color: C.ink, font: C.disp, anim: 'slide_r' }, .35), hc));
    const ry = top + nameH + 2 + roleH / 2;
    out.push(delay(box(b, 'Dấu tích', tx, ry - 11, 22, 22, [{ k: 'round', x: 0, y: 0, w: 22, h: 22, r: 11, fill: C.pV }, { k: 'text', x: 0, y: 0, w: 22, h: 22, text: 'v', font: C.dispC, size: 14, weight: 800, color: '#FFFFFF', lh: 1.5 }], { anim: 'pop', hideCaptions: hc }), .45));
    out.push(text(b, delay({ text: role, x: r1(tx + 30), y: r1(ry), w: Math.round(colW), align: 'left', size: rfs, lh: 1.45, weight: 600, italic: false, style: 'dark', color: C.muted, font: C.font, anim: 'slide_r' }, .4), hc));
    if (logo) {
      const lx = cx + cardW - 26 - 56, ly = y - 28;
      out.push(delay(box(b, 'Ô logo', lx, ly, 56, 56, [{ k: 'round', x: 0, y: 0, w: 56, h: 56, r: 14, fill: rgba(C.pV, .08) }], { anim: 'pop', hideCaptions: hc }), .4));
      out.push(pic(logo, lx + 28, ly + 28, 38, .4));
    }
    return { elements: out, missing: ['dấu tích vẽ bằng chữ v (không có ✓ vector)', 'avatar nảy, chữ trượt thay cho thẻ mở dần', 'độ rộng thẻ đo xấp xỉ'] };
  }

  // CTA đăng ký: nền tối phủ khung (thay nền video mờ), thẻ trắng: chip, tên khoá, giá cũ gạch + % giảm, giá mới, đồng hồ, nút, liên hệ.
  // Đồng hồ đếm ngược đứng ở giá trị lúc 1,5 s.
  function course_cta(s, ctx) {
    const B = ctx.brand || {}, C = pal(B), v = ctx.H > ctx.W, hc = true, w = s.w || (v ? 620 : 640), x = s.x ?? ctx.W / 2, y = s.y ?? (v ? 600 : ctx.H / 2), b = base(s, ctx, 'CTA khoá học');
    const num = q => +String(q || '').replace(/[^\d]/g, '') || 0, oldP = String(s.old_price ?? '2.990.000đ'), newP = String(s.price ?? '1.490.000đ');
    const pct = num(oldP) && num(newP) ? Math.round((1 - num(newP) / num(oldP)) * 100) : 0;
    const course = String(s.course || 'Làm chủ AI trong 30 ngày'), cs = fitSize(course, 42, w - 70, 2), cL = Math.max(1, Math.ceil(len(course) * cs * .56 / (w - 70)));
    const ps = s.price_size || 66, contact = [s.phone ?? B.phone, s.website ?? B.website].filter(Boolean).join('  ·  '), cd = s.countdown !== false;
    const rem = Math.max(0, Math.floor((typeof s.countdown === 'number' ? s.countdown : 86352) - 1.5)), pad2 = q => String(q).padStart(2, '0');
    const clock = `${pad2(Math.floor(rem / 3600))}:${pad2(Math.floor(rem / 60) % 60)}:${pad2(rem % 60)}`;
    const chipH = 18 * 1.5 + 4, oH = 28 * 1.4, h = 34 + chipH + 14 + cL * cs * 1.3 + 18 + oH + ps * 1.25 + (cd ? 10 + 23 * 1.5 + 12 : 0) + 22 + 84 + (contact ? 16 + 22 * 1.45 : 0) + 30;
    const x0 = x - w / 2, out = [];
    out.push(box(b, 'Nền CTA', 0, 0, ctx.W, ctx.H, [{ k: 'rect', x: 0, y: 0, w: ctx.W, h: ctx.H, fill: { from: mix(C.pV, '#050A24', .62), to: '#050A24', angle: 180 } }], { anim: 'fade', hideCaptions: hc }));
    out.push(delay(box(b, 'Thẻ CTA', x0, y - h / 2, w, h, [{ k: 'round', x: 0, y: 0, w, h, r: 28, fill: '#FFFFFF', shadow: { x: 0, y: 30, blur: 70, color: 'rgba(0,0,0,.4)' } }], { anim: 'pop', hideCaptions: hc }), .1));
    let yy = y - h / 2 + 34;
    const tag = '🎓 ' + String(s.tag || 'KHOÁ HỌC ONLINE'), tW = 24 + len(tag) * 18 * .8;
    out.push(delay(box(b, 'Chip khoá học', x - tW / 2, yy, tW, chipH, [{ k: 'pill', x: 0, y: 0, w: tW, h: chipH, fill: rgba(C.pV, .12) }, { k: 'text', x: 0, y: 0, w: tW, h: chipH, text: '{text}', font: C.dispC, size: 18, weight: 800, color: C.pV, lh: 1.5 }],
      { text: tag, anim: 'pop', hideCaptions: hc }), .2));
    yy += chipH + 14;
    out.push(text(b, delay({ text: course, x: r1(x), y: r1(yy + cL * cs * 1.3 / 2), w: Math.round(w - 70), size: cs, lh: 1.3, weight: 800, italic: false, style: 'dark', color: C.ink, font: C.disp, anim: 'fade' }, .25), hc));
    yy += cL * cs * 1.3 + 18;
    const oW = len(oldP) * 28 * .6 + 16, pW = pct > 0 ? 24 + len(`-${pct}%`) * 20 * .8 : 0, rowW = oW + (pct > 0 ? 18 + pW : 0), rx = x - rowW / 2;
    out.push(delay(box(b, 'Giá cũ', rx, yy, oW, oH, [{ k: 'text', x: 0, y: 0, w: oW, h: oH, text: '{text}', font: C.font === SANS ? 'Be Vietnam Pro' : '@font', size: 28, weight: 600, color: C.muted, lh: 1.4 },
      { k: 'rect', x: -4, y: oH * .52, w: oW + 8, h: 3, fill: C.bad, rot: -8, in: 'grow_x', dur: .4, delay: .35 }], { text: oldP, anim: 'fade', hideCaptions: hc }), .45));
    if (pct > 0) out.push(delay(box(b, 'Chip giảm giá', rx + oW + 18, yy + (oH - 34) / 2, pW, 34, [{ k: 'pill', x: 0, y: 0, w: pW, h: 34, fill: C.bad }, { k: 'text', x: 0, y: 0, w: pW, h: 34, text: '{text}', font: C.dispC, size: 20, weight: 800, color: '#FFFFFF', lh: 1.5 }],
      { text: `-${pct}%`, anim: 'pop', hideCaptions: hc }), .5));
    yy += oH;
    out.push(text(b, delay({ text: newP, x: r1(x), y: r1(yy + ps * 1.25 / 2), w: Math.round(w - 40), size: ps, lh: 1.25, weight: 900, italic: false, style: 'dark', color: C.p, font: C.disp, anim: 'pop' }, .5), hc));
    yy += ps * 1.25;
    if (cd) {
      const txt = `⏰ Còn ${clock}`, kW = 36 + len(txt) * 23 * .6, kH = 23 * 1.5 + 12;
      out.push(delay(box(b, 'Đồng hồ', x - kW / 2, yy + 10, kW, kH, [{ k: 'pill', x: 0, y: 0, w: kW, h: kH, fill: rgba(C.aV, .3) }, { k: 'text', x: 0, y: 0, w: kW, h: kH, text: '{text}', font: C.dispC, size: 23, weight: 700, color: C.inkV, lh: 1.5 }],
        { text: txt, anim: 'fade', hideCaptions: hc }), .75));
      yy += 10 + kH;
    }
    yy += 22;
    out.push(delay(box(b, 'Nút đăng ký', x0 + 34, yy, w - 68, 84, [{ k: 'round', x: 0, y: 0, w: w - 68, h: 84, r: 20, fill: C.aV, shadow: { x: 0, y: 12, blur: 26, color: rgba(C.aV, .55) } },
      { k: 'text', x: 0, y: 0, w: w - 68, h: 84, text: '{text}', font: C.dispC, size: 32, weight: 900, color: C.inkV, lh: 1.2, ls: 1.2 }], { text: `${s.button || 'ĐĂNG KÝ NGAY'} →`, anim: 'pop', hideCaptions: hc }), .9));
    yy += 84;
    if (contact) out.push(text(b, delay({ text: contact, x: r1(x), y: r1(yy + 16 + 22 * 1.45 / 2), w: Math.round(w - 60), size: 22, lh: 1.45, weight: 600, italic: false, style: 'dark', color: C.muted, font: C.font, anim: 'fade' }, .85), hc));
    return { elements: out, missing: ['nền video mờ thay bằng gradient tối', 'đồng hồ đếm ngược đứng yên', 'nút nhấp nháy, vệt sáng, nảy theo nhịp'] };
  }

  X.add({ course_keypoint, course_chapter, course_progress, course_instructor, course_cta });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
