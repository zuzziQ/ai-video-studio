// S31 M222: bộ chuyển gói share (engine/packs/share.js): thẻ giấy kem (celem, bỏ hạt giấy), chữ serif / sans thành text một dòng.
// "*từ khoá*" (nghiêng serif màu nhấn trong module) thành chữ thường: một dòng chữ chỉ có một kiểu (ghi ở missing).
// Thẻ dưới neo mép dưới (y = mép dưới, mặc định 985 dọc / 690 ngang) như rootB của gói. Nghiêng nhẹ của thẻ (tilt ≈ 1°) bỏ.
(function (X) {
  if (!X) return;
  const { SANS, SERIF, NORMAL, r1, len, rgba, mix, tokC, tokF, base, text, box, delay } = X.H;
  const DISP = "'DM Serif Display','Playfair Display',Georgia,serif";
  const pal = (B, s = {}) => {
    const x = s.palette || {};
    const paperV = x.paper || B.paper || '#F4EDE2', inkV = x.ink || B.ink || B.dark || '#1D1B19', accV = x.accent || B.primary || '#D9653B', sageV = x.sage || B.sage || B.accent || '#8FA98F';
    return { paperV, inkV, accV, sageV, paper: paperV, ink: x.ink ? inkV : B.ink ? inkV : tokC(B, 'dark', inkV), acc: x.accent ? accV : tokC(B, 'primary', accV),
      sage: x.sage || B.sage ? sageV : tokC(B, 'accent', sageV), muted: x.muted || B.muted || '#7D7166',
      serif: x.serif || B.serif || SERIF, sans: x.sans || tokF(B, 'font', SANS) };
  };
  const plain = t => String(t ?? '').replace(/\*/g, '');
  // nền giấy: gradient sáng → sẫm nhẹ + bóng (hạt giấy SVG của module không có ở celem)
  const paper = (P, w, h, r) => ({ k: 'round', x: 0, y: 0, w, h, r, fill: { from: mix(P.paperV, '#FFFFFF', .25), to: mix(P.paperV, '#6E461E', .07), angle: 180 },
    shadow: { x: 0, y: 22, blur: 44, color: 'rgba(29,18,8,.34)' } });
  const bot = ctx => (ctx.H > ctx.W ? 985 : 690);
  const lines = (t, size, em, w) => Math.max(1, Math.ceil(len(t) * size * em / Math.max(40, w)));
  // "1.000+" → số "1.000" + đuôi "+" (đuôi nhỏ nghiêng); "80%" giữ % trong số lớn (như parseNum của gói)
  function numParts(v) {
    const str = String(v ?? ''), m = /\d[\d.,]*/.exec(str);
    if (!m) return { num: str, suf: '', pct: false };
    const raw = m[0].replace(/[.,]$/, ''), suf = str.slice(m.index + raw.length).trim(), pct = suf.startsWith('%');
    return { num: str.slice(0, m.index) + raw + (pct ? '%' : ''), suf: pct ? suf.slice(1).trim() : suf, pct };
  }

  // Con số lớn: thẻ giấy, nhãn trên (kicker), số đếm (DM Serif), đuôi nghiêng, vạch xanh chạy dài, dòng nhãn.
  function sh_stat(s, ctx) {
    const B = ctx.brand || {}, P = pal(B, s), b = base(s, ctx, s.kicker || s.label ? `Số ${plain(s.value ?? '90%')}` : 'Con số'), hc = s.hideCaptions ?? true;
    const size = s.size || 124, onCard = s.card !== false, { num, suf, pct } = numParts(s.value ?? '90%');
    const lsz = Math.round(size * .21), lw = s.w || 520, ssz = Math.round(size * (pct ? .4 : .44));
    const numW = len(num) * size * .44 + (suf ? ssz * .22 + len(suf) * ssz * .5 : 0);
    const labL = s.label ? lines(s.label, lsz, .52, lw) : 0, labW = s.label ? Math.min(lw, len(s.label) * lsz * .52) : 0;
    const kH = s.kicker ? 18 * 1.5 : 0, nH = size * 1.12 + size * .04, barH = 19, labH = labL * lsz * 1.4;
    const w = Math.max(numW, labW, s.kicker ? len(s.kicker) * 18 * .82 : 0) + 92, h = 22 + kH + nH + barH + labH + 26;
    const x = s.x ?? ctx.W / 2, y1 = s.y ?? bot(ctx), x0 = x - w / 2, y0 = y1 - h, out = [];
    if (onCard) out.push(box(b, 'Thẻ số', x0, y0, w, h, [paper(P, w, h, 26)], { anim: 'pop' }));
    let yy = y0 + 22;
    if (s.kicker) { out.push(text(b, { text: String(s.kicker).toUpperCase(), x: r1(x), y: r1(yy + kH / 2), size: 18, lh: 1.5, weight: 700, style: 'dark', color: onCard ? P.sage : '#E9DFC9', font: P.sans, anim: 'fade' }, hc)); yy += kH; }
    const ny = yy + size * .04 + size * 1.12 / 2, nx = suf ? x - numW / 2 + len(num) * size * .44 / 2 : x;
    out.push(text(b, delay({ text: num, x: r1(nx), y: r1(ny), size, lh: 1.12, weight: 400, italic: false, style: 'dark', color: s.color || (onCard ? P.acc : '#FBF6EE'), font: DISP, anim: 'pop', count: Math.min(5, Math.max(.2, s.count ?? 1.1)) }, .15), hc));
    if (suf) out.push(text(b, delay({ text: suf, x: r1(x - numW / 2 + len(num) * size * .44 + ssz * .22), y: r1(ny + size * .2), align: 'left', size: ssz, lh: 1.12, weight: 600, italic: !pct, style: 'dark', color: onCard ? P.ink : '#FBF6EE', font: P.serif, anim: 'fade' }, .15), hc));
    yy += nH + 6;
    out.push(delay(box(b, 'Vạch', x - 60, yy, 120, 3, [{ k: 'round', x: 0, y: 0, w: 120, h: 3, r: 2, fill: P.sageV, in: 'grow_x', dur: .6 }]), .7));
    yy += 13;
    if (s.label) out.push(text(b, delay({ text: String(s.label), x: r1(x), y: r1(yy + labH / 2), w: Math.round(Math.min(lw, labW + 4)), size: lsz, lh: 1.4, weight: 600, italic: false, style: 'dark', color: onCard ? P.muted : '#F4EDE2', font: P.sans, anim: 'fade' }, .5), hc));
    return { elements: out, missing: ['hạt giấy', 'thẻ nghiêng 1°', 'giãn chữ nhãn trên', 'độ rộng chữ đo xấp xỉ'] };
  }

  // Thẻ trích dẫn: thẻ giấy, dấu “ lớn màu nhấn, lời trích (serif, xuống dòng trong hộp), vạch + tác giả. full: trang giấy phủ khung.
  function sh_quote(s, ctx) {
    const B = ctx.brand || {}, P = pal(B, s), v = ctx.H > ctx.W, full = !!s.full, b = base(s, ctx, 'Trích dẫn'), hc = s.hideCaptions ?? true;
    const size = s.size || (full ? 52 : 40), q = plain(s.text || 'Đi chậm cũng được.'), w = s.w || (full ? (v ? 580 : 900) : (v ? 600 : 760));
    const tw = full ? w : w - 88, tL = lines(q, size, .5, tw), tH = 6 + tL * size * 1.38, asz = Math.round(size * .5), aH = s.author ? 22 + asz * 1.4 : 0;
    const n = q.split(/\s+/).filter(Boolean).length, done = .3 + n / (s.wps ?? 5), out = [];
    let x0, y0, h;
    if (full) {
      out.push(box(b, 'Trang giấy', 0, 0, ctx.W, ctx.H, [{ k: 'rect', x: 0, y: 0, w: ctx.W, h: ctx.H, fill: { from: mix(P.paperV, '#FFFFFF', .25), to: mix(P.paperV, '#6E461E', .07), angle: 180 } }], { anim: 'wipe' }));
      h = tH + aH; x0 = (s.x ?? ctx.W / 2) - w / 2; y0 = (s.y ?? ctx.H * .5) - h / 2;
      out.push(text(b, delay({ text: '“', x: r1(x0 + w / 2), y: r1(y0 - 170 + 120), size: 240, lh: 1, weight: 400, italic: false, style: 'dark', color: P.acc, font: DISP, anim: 'pop' }, .05), hc));
    } else {
      h = 58 + tH + aH + 38; x0 = (s.x ?? ctx.W / 2) - w / 2; y0 = (s.y ?? bot(ctx)) - h;
      out.push(box(b, 'Thẻ trích dẫn', x0, y0, w, h, [paper(P, w, h, 22)], { anim: 'slide_u' }));
      out.push(text(b, delay({ text: '“', x: r1(x0 + 26), y: r1(y0 - 74 + 100), align: 'left', size: 200, lh: 1, weight: 400, italic: false, style: 'dark', color: P.acc, font: DISP, anim: 'pop' }, .05), hc));
      x0 += 44; y0 += 58;
    }
    out.push(text(b, delay({ text: q, x: r1(full ? x0 + w / 2 : x0), y: r1(y0 + tH / 2 + 3), w: Math.round(tw), align: full ? 'center' : 'left', size, lh: 1.38, weight: 500, italic: false, style: 'dark', color: P.ink, font: P.serif, anim: 'fade' }, .3), hc));
    if (s.author) {
      const ay = y0 + tH + 22 + asz * 1.4 / 2, aw = len(s.author) * asz * .52, ax = full ? x0 + w / 2 - (aw + 52) / 2 : x0;
      out.push(delay(box(b, 'Vạch tác giả', ax, ay - 1, 38, 2, [{ k: 'rect', x: 0, y: 0, w: 38, h: 2, fill: P.sageV, in: 'grow_x', dur: .4 }]), done + .05));
      out.push(text(b, delay({ text: String(s.author), x: r1(ax + 52), y: r1(ay), align: 'left', size: asz, lh: 1.4, weight: 600, italic: false, style: 'dark', color: P.muted, font: P.sans, anim: 'slide_l' }, done + .05), hc));
    }
    return { elements: out, missing: ['từ khoá *…* nghiêng màu nhấn thành chữ thường', 'từng từ hiện dần thay bằng cả đoạn', 'gạch chân vẽ tay', 'hạt giấy', 'thẻ nghiêng'] };
  }

  // ---- S31 M226: sh_chapter, sh_lesson, sh_cta, sh_list, sh_timeline, sh_poll, sh_source ----
  const HAND = "'Pacifico','Be Vietnam Pro',cursive";
  const parts = t => String(t ?? '').split(/<br\s*\/?>|\n/).map(x => plain(x).trim()).filter(Boolean);
  // chữ nhiều hàng (tách <br>, mỗi hàng một text, hàng dài xuống dòng theo ước lượng độ rộng); trả về chiều cao dùng
  function block(out, b, t, o, d, hc) {
    const { x, y0, w, size, lh, em = .5, align = 'left', color, font, weight = 500, italic = false, upper = false } = o;
    let y = y0;
    for (const ln of (parts(t).length ? parts(t) : [''])) {
      const h = lines(ln, size, em, w) * size * lh;
      out.push(text(b, delay({ text: upper ? ln.toUpperCase() : ln, x: r1(x), y: r1(y + h / 2), w: Math.round(w), align, size, lh, weight, italic, style: 'dark', color, font, anim: 'fade' }, d), hc));
      y += h;
    }
    return y - y0;
  }
  const hOf = (t, size, lh, em, w) => parts(t).reduce((a, ln) => a + lines(ln, size, em, w) * size * lh, 0) || size * lh;
  const nIn = (s, t) => Math.max(0, +t - (+s.t0 || 0));

  // Chương: overlay (dải giấy dưới, vạch cam, nhãn + tiêu đề) hoặc full (trang giấy, số lớn mờ, nhãn, vạch, tiêu đề, phụ đề).
  function sh_chapter(s, ctx) {
    const B = ctx.brand || {}, P = pal(B, s), v = ctx.H > ctx.W, hc = s.hideCaptions ?? (s.mode !== 'overlay'), out = [];
    const num = String(s.num ?? 'PHẦN 2'), big = s.big ?? (String(num).match(/\d+/)?.[0]?.padStart(2, '0') || '');
    const b = base(s, ctx, num ? `Chương ${plain(num).slice(0, 20)}` : 'Chương');
    if (s.mode === 'overlay') {
      const size = s.size || 40, w = s.w || 620, tw = w - 96, title = s.title || 'Thất bại đầu tiên', tH = hOf(title, size, 1.3, .46, tw), h = 20 + 27 + tH + 22;
      const x = s.x ?? ctx.W / 2, y = s.y ?? (v ? 800 : 560), x0 = x - w / 2, y0 = y - h / 2, tx = x0 + 62;
      out.push(box(b, 'Dải chương', x0, y0, w, h, [paper(P, w, h, 10), { k: 'round', x: 34, y: 20, w: 6, h: h - 40, r: 3, fill: P.accV }], { anim: 'wipe' }));
      out.push(text(b, delay({ text: plain(num).toUpperCase(), x: r1(tx), y: r1(y0 + 20 + 13.5), align: 'left', size: 18, lh: 1.5, weight: 700, style: 'dark', color: P.acc, font: P.sans, anim: 'fade' }, .25), hc));
      block(out, b, title, { x: tx, y0: y0 + 47, w: tw, size, lh: 1.3, em: .46, color: P.ink, font: P.serif, weight: 600 }, .3, hc);
      return { elements: out, missing: ['từ khoá *…* nghiêng màu nhấn thành chữ thường', 'dải nghiêng 1,5°', 'hạt giấy', 'chữ hiện từng từ'] };
    }
    const size = s.size || 62, w = v ? 620 : 1000, x = s.x ?? ctx.W / 2, y = s.y ?? (v ? 600 : 340), title = s.title || 'Thất bại *đầu tiên*';
    const tH = hOf(title, size, 1.28, .52, w), sz2 = Math.round(size * .38), sH = s.sub ? 20 + hOf(s.sub, sz2, 1.45, .5, w) : 0, H = 36 + 40 + tH + sH, y0 = y - H / 2;
    out.push(box(b, 'Trang giấy', 0, 0, ctx.W, ctx.H, [{ k: 'rect', x: 0, y: 0, w: ctx.W, h: ctx.H, fill: { from: mix(P.paperV, '#FFFFFF', .25), to: mix(P.paperV, '#6E461E', .07), angle: 180 } }], { anim: 'wipe' }));
    if (big) out.push(text(b, delay({ text: big, x: r1(x), y: r1(y - H * .06), size: v ? 380 : 340, lh: 1, weight: 400, style: 'dark', color: rgba(P.accV, .13), font: DISP, anim: 'fade' }, .1), hc));
    out.push(text(b, delay({ text: plain(num).toUpperCase(), x: r1(x), y: r1(y0 + 18), size: 24, lh: 1.5, weight: 700, style: 'dark', color: P.acc, font: P.sans, anim: 'fade' }, .2), hc));
    out.push(delay(box(b, 'Vạch', x - 60, y0 + 36 + 16, 120, 2, [{ k: 'rect', x: 0, y: 0, w: 120, h: 2, fill: P.inkV, opacity: .7, in: 'grow_x', dur: .5 }]), .35));
    block(out, b, title, { x, y0: y0 + 76, w, size, lh: 1.28, em: .52, align: 'center', color: P.ink, font: P.serif, weight: 600 }, .45, hc);
    if (s.sub) block(out, b, s.sub, { x, y0: y0 + 76 + tH + 20, w, size: sz2, lh: 1.45, align: 'center', color: P.muted, font: P.sans, weight: 400 }, .9, hc);
    return { elements: out, missing: ['từ khoá *…* nghiêng màu nhấn thành chữ thường', 'số lớn viền rỗng thành số mờ đặc', 'chữ hiện từng từ', 'hạt giấy'] };
  }

  // Bài học: thẻ giấy, bóng đèn (emoji), nhãn, câu serif, gạch chân (khi không có *từ khoá*), ghi chú tay nghiêng.
  function sh_lesson(s, ctx) {
    const B = ctx.brand || {}, P = pal(B, s), v = ctx.H > ctx.W, hc = s.hideCaptions ?? true, b = base(s, ctx, 'Bài học'), out = [];
    const size = s.size || 40, w = s.w || (v ? 600 : 760), tw = w - 80, tx = s.text || 'Đi chậm cũng được, miễn là *đừng dừng lại*.', hasHl = /\*/.test(tx);
    const tH = hOf(tx, size, 1.4, .5, tw), ulH = hasHl ? 0 : 6 + 18, nsz = Math.round(size * .62), nH = s.note ? 14 + nsz * 1.6 : 0;
    const h = 28 + 58 + 10 + tH + ulH + nH + 34, x = s.x ?? ctx.W / 2, y1 = s.y ?? bot(ctx), x0 = x - w / 2, y0 = y1 - h;
    const doneAt = .45 + Math.min(4, tx.split(/\s+/).length / (s.wps ?? 5));
    out.push(box(b, 'Thẻ bài học', x0, y0, w, h, [paper(P, w, h, 22)], { anim: 'slide_u' }));
    out.push(delay({ ...b, type: 'sticker', src: '💡', t: b.t0, outline: 0, bob: false, from: 'pop', x: r1(x0 + 40 + 29), y: r1(y0 + 28 + 29), size: 50 }, .05));
    out.push(text(b, delay({ text: String(s.kicker || 'Bài học').toUpperCase(), x: r1(x0 + 40 + 58 + 14), y: r1(y0 + 28 + 29), align: 'left', size: 20, lh: 1.5, weight: 700, style: 'dark', color: P.acc, font: P.sans, anim: 'fade' }, .2), hc));
    const ty = y0 + 28 + 58 + 10;
    block(out, b, tx, { x: x0 + 40, y0: ty, w: tw, size, lh: 1.4, em: .5, color: P.ink, font: P.serif, weight: 500 }, .45, hc);
    if (!hasHl) out.push(delay(box(b, 'Gạch chân', x - w * .36, ty + tH + 12, w * .72, 5, [{ k: 'round', x: 0, y: 0, w: w * .72, h: 5, r: 3, fill: P.accV, in: 'grow_x', dur: .5 }]), doneAt));
    if (s.note) out.push(text(b, delay({ text: String(s.note), x: r1(x0 + w - 40), y: r1(ty + tH + ulH + 14 + nsz * .8), align: 'right', size: nsz, lh: 1.6, weight: 400, style: 'dark', color: P.sage, font: HAND, anim: 'fade' }, doneAt + .3), hc));
    return { elements: out, missing: ['bóng đèn vẽ thành emoji', 'gạch chân tay dưới từng *từ khoá* (chỉ có gạch cả câu khi không có từ khoá)', 'từ khoá nghiêng màu nhấn thành chữ thường', 'thẻ nghiêng 1°', 'hạt giấy'] };
  }

  // CTA: thẻ giấy, nhãn, câu serif giữa, hai nút cam (Lưu lại / Chia sẻ) có icon emoji, tên kênh.
  function sh_cta(s, ctx) {
    const B = ctx.brand || {}, P = pal(B, s), v = ctx.H > ctx.W, hc = s.hideCaptions ?? true, b = base(s, ctx, 'Kêu gọi'), out = [];
    const size = s.size || 40, w = s.w || (v ? 600 : 720), tw = w - 72, handle = s.handle ?? B.handle ?? '';
    const title = s.title || '*Lưu lại* & chia sẻ cho người cần nhé', tH = hOf(title, size, 1.3, .52, tw), bh = 59;
    const h = 30 + 27 + 8 + tH + 22 + bh + (handle ? 18 + 21 * 1.4 : 0) + 28, x = s.x ?? ctx.W / 2, y1 = s.y ?? bot(ctx), x0 = x - w / 2, y0 = y1 - h;
    out.push(box(b, 'Thẻ kêu gọi', x0, y0, w, h, [paper(P, w, h, 22)], { anim: 'slide_u' }));
    out.push(text(b, delay({ text: String(s.kicker || 'Nếu video có ích với bạn').toUpperCase(), x: r1(x), y: r1(y0 + 30 + 13.5), size: 18, lh: 1.5, weight: 700, style: 'dark', color: P.sage, font: P.sans, anim: 'fade' }, .15), hc));
    block(out, b, title, { x, y0: y0 + 65, w: tw, size, lh: 1.3, em: .52, align: 'center', color: P.ink, font: P.serif, weight: 600 }, .3, hc);
    const by = y0 + 65 + tH + 22, bw = (tw - 16) / 2;
    [[s.save || 'Lưu lại', '🔖', s.save_at ?? 1.1], [s.share || 'Chia sẻ', '📤', s.share_at ?? 1.5]].forEach(([lab, emo, at], i) => {
      const bx = x0 + 36 + i * (bw + 16), lw = len(lab) * 24 * .55, gx = bx + bw / 2 - (30 + 12 + lw) / 2, d = .35 + i * .12 + Math.max(0, at - 1.1) * .5;
      out.push(delay(box(b, `Nút ${i + 1}`, bx, by, bw, bh, [{ k: 'pill', x: 0, y: 0, w: bw, h: bh, fill: P.accV }], { anim: 'pop' }), d));
      out.push(delay({ ...b, type: 'sticker', src: emo, t: b.t0, outline: 0, bob: false, from: 'pop', x: r1(gx + 15), y: r1(by + bh / 2), size: 28 }, d + .15));
      out.push(text(b, delay({ text: String(lab), x: r1(gx + 42), y: r1(by + bh / 2), align: 'left', size: 24, lh: 1.3, weight: 700, style: 'dark', color: P.paper, font: P.sans, anim: 'fade' }, d + .15), hc));
    });
    if (handle) out.push(text(b, delay({ text: String(handle), x: r1(x), y: r1(by + bh + 18 + 21 * .7), size: 21, lh: 1.4, weight: 600, style: 'dark', color: P.muted, font: P.sans, anim: 'fade' }, .8), hc));
    return { elements: out, missing: ['icon lưu / chia sẻ thành emoji', 'nút đổi từ viền sang cam theo giờ: cam ngay khi hiện', 'nút nhấp nháy', 'từ khoá nghiêng màu nhấn thành chữ thường', 'hạt giấy'] };
  }

  // Danh sách: thẻ giấy, nhãn, tiêu đề, từng mục (ô số cam + chữ) hiện theo giờ it.t.
  function sh_list(s, ctx) {
    const B = ctx.brand || {}, P = pal(B, s), v = ctx.H > ctx.W, hc = s.hideCaptions ?? true, b = base(s, ctx, 'Danh sách'), out = [];
    const size = s.size || 28, w = s.w || (v ? 620 : 760), tw = w - 72 - 72;
    const items = (s.items || []).map(it => (typeof it === 'string' ? { text: it } : it)).map((it, i) => ({ ...it, t: it.t ?? (+s.t0 || 0) + .7 + i * (s.gap ?? 1.3) }));
    const tsz = Math.round(size * 1.35), kH = s.kicker ? 28.5 : 0, tH = s.title ? 2 + hOf(s.title, tsz, 1.3, .52, w - 72) + 14 : 0;
    const rh = items.map(it => 24 + Math.max(52, hOf(it.text, size, 1.38, .5, tw)));
    const h = 30 + kH + tH + rh.reduce((a, c) => a + c, 0) + 22, x = s.x ?? ctx.W / 2, y1 = s.y ?? bot(ctx), x0 = x - w / 2, y0 = y1 - h;
    out.push(box(b, 'Thẻ danh sách', x0, y0, w, h, [paper(P, w, h, 22)], { anim: 'slide_u' }));
    let yy = y0 + 30;
    if (s.kicker) { out.push(text(b, delay({ text: String(s.kicker).toUpperCase(), x: r1(x0 + 36), y: r1(yy + 14), align: 'left', size: 19, lh: 1.5, weight: 700, style: 'dark', color: P.sage, font: P.sans, anim: 'fade' }, .15), hc)); yy += kH; }
    if (s.title) { yy += 2; yy += block(out, b, s.title, { x: x0 + 36, y0: yy, w: w - 72, size: tsz, lh: 1.3, em: .52, color: P.ink, font: P.serif, weight: 600 }, .15, hc) + 14; }
    items.forEach((it, i) => {
      const d = nIn(s, it.t), H = rh[i], cy = yy + H / 2;
      out.push(delay(box(b, `Mục ${i + 1}`, x0 + 36, yy, w - 72, H, [
        ...(i ? [{ k: 'rect', x: 0, y: 0, w: w - 72, h: 1, fill: rgba(P.inkV, .1) }] : []),
        { k: 'pill', x: 0, y: H / 2 - 26, w: 52, h: 52, fill: P.accV },
        { k: 'text', x: 0, y: H / 2 - 26, w: 52, h: 52, text: String(i + 1), font: 'DM Serif Display', size: 30, weight: 400, color: P.paperV, align: 'center', valign: 'middle' }], { anim: 'pop' }), d));
      block(out, b, it.text, { x: x0 + 36 + 72, y0: cy - hOf(it.text, size, 1.38, .5, tw) / 2, w: tw, size, lh: 1.38, em: .5, color: P.ink, font: P.sans, weight: 600 }, d + .1, hc);
      yy += H;
    });
    return { elements: out, missing: ['mục đã qua đổi thành dấu tick xanh và mờ đi (giữ ô số cam)', 'từ khoá nghiêng màu nhấn thành chữ thường', 'thẻ nghiêng .6°', 'hạt giấy'] };
  }

  // Dòng thời gian: thẻ giấy, tiêu đề, mỗi mốc (chấm + vạch nối + năm DM Serif + chữ). orient 'v' (dọc) hoặc 'h' (ngang).
  function sh_timeline(s, ctx) {
    const B = ctx.brand || {}, P = pal(B, s), v = ctx.H > ctx.W, hc = s.hideCaptions ?? true, b = base(s, ctx, 'Dòng thời gian'), out = [];
    const size = s.size || 26, hz = (s.orient || (v ? 'v' : 'h')) === 'h', ysz = Math.round(size * 1.45), tsz = Math.round(size * 1.4);
    const items = (s.items || []).map((it, i) => ({ ...it, t: it.t ?? (+s.t0 || 0) + .5 + i * (s.gap ?? 1) })), n = Math.max(1, items.length);
    const w = s.w || (hz ? (v ? 640 : 980) : 560), iw = w - 68, cw = hz ? iw / n : iw - 46, tw = hz ? cw - 16 : cw;
    const hH = s.title ? hOf(s.title, tsz, 1.3, .52, iw) + 18 : 0, yH = ysz * 1.15;
    const ch = items.map(it => (hz ? 40 : 4) + yH + 2 + hOf(it.text ?? '', size, 1.38, .5, tw) + (hz ? 0 : 24));
    const cH = hz ? Math.max(40, ...ch) : ch.reduce((a, c) => a + c, 0), h = 30 + hH + cH + (hz ? 30 : 8);
    const x = s.x ?? ctx.W / 2, y1 = s.y ?? bot(ctx), x0 = x - w / 2, y0 = y1 - h, ink = s.card === false ? '#FBF6EE' : P.ink;
    if (s.card !== false) out.push(box(b, 'Thẻ dòng thời gian', x0, y0, w, h, [paper(P, w, h, 22)], { anim: 'slide_u' }));
    if (s.title) block(out, b, s.title, { x: x0 + 34, y0: y0 + 30, w: iw, size: tsz, lh: 1.3, em: .52, color: ink, font: P.serif, weight: 600 }, .1, hc);
    let yy = y0 + 30 + hH;
    items.forEach((it, i) => {
      const d = nIn(s, it.t), last = i === n - 1, H = ch[i], cx = hz ? x0 + 34 + i * cw : x0 + 34, tx = hz ? cx + cw / 2 : cx + 46, al = hz ? 'center' : 'left';
      const dot = hz ? { k: 'pill', x: cw / 2 - 11, y: 0, w: 22, h: 22, fill: P.accV, stroke: P.accV, sw: 3 } : { k: 'pill', x: 0, y: 12, w: 22, h: 22, fill: P.accV, stroke: P.accV, sw: 3 };
      const seg = last ? [] : [hz ? { k: 'round', x: cw / 2 + 11, y: 9, w: cw - 22, h: 4, r: 2, fill: P.sageV, in: 'grow_x', dur: .6 } : { k: 'round', x: 9, y: 34, w: 4, h: H - 22, r: 2, fill: P.sageV, in: 'wipe', dur: .6 }];
      out.push(delay(box(b, `Mốc ${i + 1}`, cx, yy, hz ? cw : 26, hz ? 24 : H + 12, [...seg, dot], { anim: 'pop' }), d));
      const y0t = yy + (hz ? 40 : 4);
      out.push(text(b, delay({ text: String(it.year ?? ''), x: r1(tx), y: r1(y0t + yH / 2), align: al, size: ysz, lh: 1.15, weight: 400, style: 'dark', color: P.acc, font: DISP, anim: 'fade' }, d + .08), hc));
      block(out, b, it.text ?? '', { x: tx, y0: y0t + yH + 2, w: tw, size, lh: 1.38, em: .5, align: al, color: ink, font: P.sans, weight: 500 }, d + .08, hc);
      if (!hz) yy += H;
    });
    return { elements: out, missing: ['mốc hiện tại đổi màu (giữ chấm cam đều)', 'vòng sáng lan quanh chấm', 'thẻ nghiêng', 'hạt giấy'] };
  }

  // Bình chọn: thẻ giấy, nhãn, câu hỏi, từng lựa chọn (chữ cái, chữ, % ở trạng thái cuối, thanh phần trăm chạy dài).
  function sh_poll(s, ctx) {
    const B = ctx.brand || {}, P = pal(B, s), v = ctx.H > ctx.W, hc = s.hideCaptions ?? true, b = base(s, ctx, 'Bình chọn'), out = [];
    const size = s.size || 28, w = s.w || (v ? 600 : 760), iw = w - 72, qsz = Math.round(size * 1.35), q = s.question || 'Làm thuê hay *ra riêng*?';
    const opts = (s.options || [{ text: 'Làm thuê ổn định', pct: 38 }, { text: 'Ra riêng khởi nghiệp', pct: 62 }]).map(o => (typeof o === 'string' ? { text: o, pct: 50 } : o));
    const best = opts.reduce((m, o, i) => (o.pct > opts[m].pct ? i : m), 0), rowH = size * 1.4 + 6 + 14, nsz = 18;
    const qH = hOf(q, qsz, 1.32, .52, iw), foot = s.note ? 16 + nsz * 1.4 : 0;
    const h = 28 + 27 + 4 + qH + 12 + opts.reduce((a, _, i) => a + (i ? 18 : 6) + rowH, 0) + foot + 30, x = s.x ?? ctx.W / 2, y1 = s.y ?? bot(ctx), x0 = x - w / 2, y0 = y1 - h;
    out.push(box(b, 'Thẻ bình chọn', x0, y0, w, h, [paper(P, w, h, 22)], { anim: 'slide_u' }));
    out.push(text(b, delay({ text: String(s.kicker || 'Bạn chọn bên nào?').toUpperCase(), x: r1(x0 + 36), y: r1(y0 + 28 + 13.5), align: 'left', size: 18, lh: 1.5, weight: 700, style: 'dark', color: P.sage, font: P.sans, anim: 'fade' }, .15), hc));
    const qy = y0 + 28 + 27 + 4; block(out, b, q, { x: x0 + 36, y0: qy, w: iw, size: qsz, lh: 1.32, em: .52, color: P.ink, font: P.serif, weight: 600 }, .15, hc);
    let yy = qy + qH + 12;
    const cnt = Math.min(3, Math.max(.3, s.count ?? 1.1));
    opts.forEach((o, i) => {
      yy += i ? 18 : 6;
      const win = i === best, col = o.color || (win ? P.accV : P.sageV), pc = Math.max(0, Math.min(100, +o.pct || 0)), d = .3 + i * .12, lw = Math.round(size * .75), ty = yy + size * .7;
      out.push(delay(box(b, `Thanh ${String.fromCharCode(65 + i)}`, x0 + 36, yy, iw, rowH, [
        { k: 'round', x: 0, y: size * 1.4 + 6, w: iw, h: 14, r: 7, fill: rgba(P.inkV, .08) },
        { k: 'round', x: 0, y: size * 1.4 + 6, w: Math.max(14, iw * pc / 100), h: 14, r: 7, fill: col, in: 'grow_x', dur: cnt, delay: .3 }], { anim: 'fade' }), d));
      out.push(text(b, delay({ text: String.fromCharCode(65 + i), x: r1(x0 + 36), y: r1(ty), align: 'left', size, lh: 1.4, weight: 400, style: 'dark', color: col, font: DISP, anim: 'fade' }, d), hc));
      out.push(text(b, delay({ text: plain(o.text), x: r1(x0 + 36 + lw + 12), y: r1(ty), w: Math.round(iw - lw - 12 - 90), align: 'left', size, lh: 1.4, weight: win ? 700 : 500, style: 'dark', color: P.ink, font: P.sans, anim: 'fade' }, d), hc));
      out.push(text(b, delay({ text: `${Math.round(pc)}%`, x: r1(x0 + 36 + iw), y: r1(ty), align: 'right', size: Math.round(size * 1.15), lh: 1.4, weight: 400, style: 'dark', color: win ? P.acc : P.muted, font: DISP, anim: 'fade', count: cnt }, d + .3), hc));
      yy += rowH;
    });
    if (s.note) out.push(text(b, delay({ text: String(s.note), x: r1(x0 + 36), y: r1(yy + 16 + nsz * .7), align: 'left', size: nsz, lh: 1.4, weight: 400, style: 'dark', color: P.muted, font: P.sans, anim: 'fade' }, 1.4), hc));
    return { elements: out, missing: ['từ khoá *…* nghiêng màu nhấn thành chữ thường', 'thẻ nghiêng .6°', 'hạt giấy'] };
  }

  // Nguồn tham khảo: thẻ giấy, bìa sách vẽ (celem + chữ bìa), nhãn, tên, tác giả, ghi chú nghiêng.
  function sh_source(s, ctx) {
    const B = ctx.brand || {}, P = pal(B, s), v = ctx.H > ctx.W, hc = s.hideCaptions ?? true, b = base(s, ctx, 'Nguồn tham khảo'), out = [];
    const size = s.size || 34, w = s.w || (v ? 620 : 760), bw = 150, bh = 222, bc = s.color || P.accV, iw = w - 68 - bw - 30;
    const asz = Math.round(size * .62), nsz = Math.round(size * .6), ttl = s.title || 'Tên sách';
    const tH = hOf(ttl, size, 1.28, .52, iw), aH = s.author ? 8 + hOf(s.author, asz, 1.4, .5, iw) : 0, nH = s.note ? 12 + hOf(s.note, nsz, 1.4, .5, iw) : 0, iH = 25.5 + 6 + tH + aH + nH;
    const h = 60 + Math.max(bh, iH), x = s.x ?? ctx.W / 2, y1 = s.y ?? bot(ctx), x0 = x - w / 2, y0 = y1 - h, bx = x0 + 34, by = y0 + (h - bh) / 2;
    out.push(box(b, 'Thẻ nguồn', x0, y0, w, h, [paper(P, w, h, 22)], { anim: 'slide_u' }));
    out.push(delay(box(b, 'Bìa sách', bx, by, bw, bh, [
      { k: 'round', x: 0, y: 0, w: bw, h: bh, r: 6, fill: { from: mix(bc, '#000000', .3), to: bc, angle: 90 }, shadow: { x: 10, y: 14, blur: 24, color: 'rgba(29,18,8,.35)' } },
      { k: 'rect', x: 24, y: 22, w: bw - 38, h: 2, fill: rgba(P.paperV, .7) }], { anim: 'pop' }), .1));
    block(out, b, s.book_title || ttl, { x: bx + 24, y0: by + 30, w: bw - 38, size: 21, lh: 1.25, em: .52, color: P.paper, font: P.serif, weight: 700 }, .3, hc);
    if (s.author) out.push(text(b, delay({ text: String(s.author).toUpperCase(), x: r1(bx + 24), y: r1(by + bh - 26), w: bw - 38, align: 'left', size: 12, lh: 1.4, weight: 400, style: 'dark', color: rgba(P.paperV, .85), font: P.sans, anim: 'fade' }, .3), hc));
    const ix = bx + bw + 30; let yy = y0 + (h - iH) / 2;
    out.push(text(b, delay({ text: String(s.kicker || 'Nguồn tham khảo').toUpperCase(), x: r1(ix), y: r1(yy + 12.75), align: 'left', size: 17, lh: 1.5, weight: 700, style: 'dark', color: P.sage, font: P.sans, anim: 'fade' }, .35), hc)); yy += 25.5 + 6;
    yy += block(out, b, ttl, { x: ix, y0: yy, w: iw, size, lh: 1.28, em: .52, color: P.ink, font: P.serif, weight: 600 }, .35, hc);
    if (s.author) { yy += 8; yy += block(out, b, s.author, { x: ix, y0: yy, w: iw, size: asz, lh: 1.4, color: P.muted, font: P.sans, weight: 500 }, .4, hc); }
    if (s.note) { yy += 12; block(out, b, s.note, { x: ix, y0: yy, w: iw, size: nsz, lh: 1.4, color: P.acc, font: P.serif, weight: 400, italic: true }, .45, hc); }
    return { elements: out, missing: ['bìa sách nghiêng 3D thành bìa phẳng', 'ảnh bìa s.cover (vẽ bìa tự tạo thay)', 'hạt giấy / gáy sách', 'thẻ nghiêng .8°'] };
  }

  X.add({ sh_stat, sh_quote, sh_chapter, sh_lesson, sh_cta, sh_list, sh_timeline, sh_poll, sh_source });

})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
