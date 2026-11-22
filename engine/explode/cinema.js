// Bộ chuyển rã module gói điện ảnh (engine/packs/cinema.js, cine_*), S31 M222. Toạ độ theo cửa sổ hình giữa hai thanh letterbox:
// lấy cine_letterbox từ ctx.scenes (hoặc TL.scenes trong trình duyệt); không có thì cả khung như module.
// C44: lớp tối phủ khung (tiêu đề chương, trích dẫn) giữ một scene module "phần còn lại" với trường chữ rỗng; chữ rã thành text / celem.
// Chữ giãn ký tự (letter-spacing) đi qua lớp chữ celem (ls), chữ thường đi qua text element.
(function (X) {
  if (!X) return;
  const { base, text, box, delay, r1, len, tokC, tokF, SANS, NORMAL } = X.H;
  const SERIF = "'Playfair Display','DM Serif Display',Georgia,serif";
  const MONO = "'Space Mono','Courier New',monospace";
  const INK = '#F2EEE6';
  // bảng màu như pal() của gói: vàng ấm theo accent (trừ vàng mặc định của engine), chữ ngà
  const pal = B => ({ warm: B.accent && B.accent !== '#FFD84A' ? tokC(B, 'accent', B.accent) : '#E9C77B', ink: INK,
    sans: tokF(B, 'font', SANS), sansL: B.font && B.font !== 'var(--sans)' ? '@font' : 'Be Vietnam Pro' });
  // cửa sổ hình [trên, dưới] theo cine_letterbox đang chạy lúc scene bắt đầu (bars() của gói, kích thước đầy đủ)
  function win(s, ctx) {
    const sc = ctx.scenes || (typeof TL !== 'undefined' && TL && TL.scenes) || [], t = +s.t0 || 0, v = ctx.H > ctx.W;
    const L = sc.find(x => x && x.type === 'cine_letterbox' && !x.hidden && t >= x.t0 && t < x.t1);
    if (!L) return [0, ctx.H];
    const ratio = L.ratio || 2.35;
    let top, bot;
    if (v) { top = L.top ?? (ratio >= 2.2 ? 150 : 120); bot = L.bottom ?? (ratio >= 2.2 ? 290 : 250); }
    else { top = bot = L.top ?? Math.max(0, (ctx.H - ctx.W / ratio) / 2); if (L.bottom != null) bot = L.bottom; }
    return [top, ctx.H - bot];
  }
  const lines = (t, size, w, em) => Math.max(1, Math.ceil(len(t) * size * em / w));
  const shadow = (y, blur, a) => ({ x: 0, y, blur, color: `rgba(0,0,0,${a})` });
  // một dòng chữ giãn ký tự (celem một lớp chữ, s.text = chữ): hộp tâm (cx, cy) rộng w
  const tracked = (b, name, txt, cx, cy, w, size, o = {}) => {
    const h = size * (o.lh || NORMAL), al = o.align || 'center', x0 = al === 'left' ? cx : al === 'right' ? cx - w : cx - w / 2;
    return box(b, name, x0, cy - h / 2, w, h, [{ k: 'text', x: 0, y: 0, w, h, text: '{text}', font: o.font || 'Be Vietnam Pro', size, weight: o.weight || 500,
      color: o.color || INK, ls: r1(size * (o.ls || 0)), lh: o.lh || NORMAL, align: al, upper: !!o.upper, italic: !!o.italic, ...(o.shadow ? { shadow: o.shadow } : {}) }],
    { text: String(txt), anim: o.anim || 'fade', hideCaptions: o.hc });
  };

  // Tiêu đề chương: lớp tối toả tròn giữ module (kicker / title / sub rỗng); kicker giữa hai vạch, tên chương nghiêng, dòng phụ.
  function cine_title(s, ctx) {
    const B = ctx.brand || {}, p = pal(B), v = ctx.H > ctx.W, [wt, wb] = win(s, ctx), b = base(s, ctx, s.title || 'Tiêu đề chương'), hc = s.hideCaptions ?? true;
    const cx = s.x ?? ctx.W / 2, cy = s.y ?? (v ? (wt + wb) / 2 - 20 : ctx.H / 2), size = s.size || (v ? 70 : 78), w = s.w || (v ? 620 : 980);
    const kick = s.kicker !== '' ? String(s.kicker || 'CHƯƠNG I') : '', title = String(s.title || 'Những ngày cũ'), tL = lines(title, size, w, .45);
    const kH = kick ? 18 * NORMAL : 0, tH = 22 + tL * size * 1.15, sH = s.sub ? 18 + 22 * NORMAL : 0, top = cy - (kH + tH + sH) / 2, out = [];
    const rest = { ...s, grp: b.grp, grp_name: b.grp_name, kicker: '', title: ' ', sub: '' }; delete rest.cid;
    out.push(rest);
    if (kick) {
      const rw = v ? 70 : 110, tw = len(kick) * 18 * (.62 + .5) + 9, W0 = rw * 2 + 36 + tw, x0 = cx - W0 / 2, ky = top + kH / 2;
      out.push(delay(box(b, 'Vạch chương', x0, ky - 1, W0, 2, [{ k: 'rect', x: 0, y: 0, w: rw, h: 1, fill: p.warm, opacity: .85, in: 'grow_x', dur: .9 },
        { k: 'rect', x: W0 - rw, y: 0, w: rw, h: 1, fill: p.warm, opacity: .85, in: 'grow_x', dur: .9 }], { anim: 'fade' }), .1));
      out.push(tracked(b, 'Chương', kick, x0 + rw + 18 + 9 + (tw - 9) / 2, ky, tw + 40, 18, { ls: .5, color: p.warm, font: p.sansL, anim: 'fade', hc }));
    }
    out.push(text(b, delay({ text: title, x: r1(cx), y: r1(top + kH + 22 + tL * size * 1.15 / 2), w: Math.round(w), size, lh: 1.15, weight: 500, italic: true,
      color: p.ink, font: SERIF, anim: 'fade' }, .35), hc));
    if (s.sub) out.push(tracked(b, 'Dòng phụ', s.sub, cx, top + kH + tH + 18 + 22 * NORMAL / 2, w, 22, { ls: .12, weight: 400, color: 'rgba(242,238,230,.75)', font: p.sansL, hc }));
    return { elements: out, missing: ['chữ tên chương co giãn ký tự + nhoè khi vào thay bằng mờ dần', 'bóng chữ tên chương', 'lớp tối giữ khối module (C44)'] };
  }

  // Địa danh + giờ: vạch dọc vàng mọc lên, tên địa danh chữ in giãn rộng (celem), giờ chữ máy đánh (text, hoạt ảnh đánh máy).
  function cine_location(s, ctx) {
    const B = ctx.brand || {}, p = pal(B), v = ctx.H > ctx.W, [, wb] = win(s, ctx), b = base(s, ctx, s.place || 'Địa danh'), hc = s.hideCaptions ?? false;
    const x = s.x ?? (v ? 40 : 64), yb = s.y ?? wb - (v ? 34 : 26), place = String(s.place || 'Hà Nội, Việt Nam'), time = String(s.time || '06:42 · 12.10.2019');
    const pH = 24 * 1.3, tH = 18 * 1.3, h = pH + 6 + tH, top = yb - h, maxW = ctx.W - x - 60, sh = shadow(2, 12, .75), out = [];
    const pw = Math.min(maxW, len(place) * 24 * (.66 + .32) + 20);
    out.push(box(b, 'Vạch địa danh', x, top, 2, h, [{ k: 'rect', x: 0, y: 0, w: 2, h, fill: p.warm, in: 'slide_u', dur: .6 }], { anim: 'fade' }));
    out.push(delay(tracked(b, 'Địa danh', place, x + 18, top + pH / 2, pw, 24, { align: 'left', lh: 1.3, weight: 600, ls: .32, upper: true, color: p.ink, font: p.sansL, anim: 'wipe', shadow: sh, hc }), .25));
    out.push(text(b, delay({ text: time, x: r1(x + 18), y: r1(top + pH + 6 + tH / 2), align: 'left', size: 18, lh: 1.3, weight: 400, italic: false,
      color: 'rgba(242,238,230,.8)', font: MONO, anim: 'type', stagger: r1(100 / (s.cps ?? 16)) / 100 }, .8), hc));
    return { elements: out, missing: ['con trỏ nhấp nháy sau giờ', 'bóng chữ giờ', 'cửa sổ hình theo cine_letterbox lúc rã (đổi thanh sau thì không theo)'] };
  }

  // Trích dẫn: nền tối mờ + dấu ngoặc giữ module (text / author rỗng, y dời để dấu ngoặc đứng đúng chỗ); lời trích, tác giả.
  function cine_quote(s, ctx) {
    const B = ctx.brand || {}, p = pal(B), v = ctx.H > ctx.W, [wt, wb] = win(s, ctx), b = base(s, ctx, 'Trích dẫn'), hc = s.hideCaptions ?? true;
    const cx = s.x ?? ctx.W / 2, cy = s.y ?? (wt + wb) / 2, size = s.size || (v ? 44 : 46), w = s.w || (v ? 600 : 960), txt = String(s.text || '');
    const qh = Math.round(size * .9), tL = txt ? lines(txt, size, w, .43) : 0, bH = tL * size * 1.4, aH = s.author ? 26 + 19 * NORMAL : 0;
    const top = cy - (qh + bH + aH) / 2, wps = s.wps ?? 4, nW = txt.split(/\s+/).filter(Boolean).length, out = [];
    const rest = { ...s, grp: b.grp, grp_name: b.grp_name, text: '', author: '', y: r1(top + qh / 2) }; delete rest.cid;
    out.push(rest);
    if (txt) out.push(text(b, delay({ text: txt, x: r1(cx), y: r1(top + qh + bH / 2), w: Math.round(w), size, lh: 1.4, weight: 500, italic: true, color: p.ink, font: SERIF, anim: 'fade' }, .45), hc));
    if (s.author) out.push(delay(tracked(b, 'Tác giả', `— ${s.author}`, cx, top + qh + bH + 26 + 19 * NORMAL / 2, w, 19, { ls: .3, upper: true, color: p.warm, font: p.sansL, hc }), .45 + nW / wps + .2));
    return { elements: out, missing: ['từng từ hiện dần theo wps thay bằng cả câu', 'bóng chữ lời trích', 'nền tối + dấu ngoặc giữ khối module (C44)'] };
  }

  // Chữ đánh máy: một dòng chữ máy (text, hoạt ảnh đánh máy theo cps).
  function cine_type(s, ctx) {
    const B = ctx.brand || {}, p = pal(B), v = ctx.H > ctx.W, [wt] = win(s, ctx), size = s.size || (v ? 36 : 34), txt = String(s.text || 'Hà Nội, 2019');
    const al = s.align || (v ? 'center' : 'left'), x = s.x ?? (al === 'center' ? ctx.W / 2 : (v ? 48 : 110)), y = s.y ?? (v ? wt + 70 : wt + 80), b = base(s, ctx, txt);
    // chữ + con trỏ canh giữa chung như module: chữ dời trái nửa bề rộng con trỏ
    const cw = size * .63, xt = al === 'center' ? x - cw / 2 : al === 'right' ? x - cw : x;
    const el = text(b, delay({ text: txt, x: r1(xt), y: r1(y), align: al, size, lh: 1.2, weight: s.bold ? 700 : 400, italic: false, color: s.color || p.ink, font: MONO,
      anim: 'type', stagger: r1(100 / (s.cps ?? 12)) / 100 }, s.delay ?? .2), s.hideCaptions ?? false);
    // con trỏ khối: hộp nhỏ ngay sau chữ (đứng yên, không nhấp nháy)
    const tw = len(txt) * size * .6, cxr = al === 'center' ? xt + tw / 2 : al === 'right' ? xt : xt + tw;
    const cur = delay(box(b, 'Con trỏ', cxr + size * .08, y - size * .55, size * .55, size * 1.05, [{ k: 'rect', x: 0, y: 0, w: size * .55, h: size * 1.05, fill: s.color || p.ink, opacity: .9 }], { anim: 'fade' }),
      (s.delay ?? .2) + len(txt) / (s.cps ?? 12));
    return { elements: [el, cur], missing: ['con trỏ không nhấp nháy, không chạy theo chữ khi đang gõ', 'bóng chữ'] };
  }

  // Credits cuối phim (kiểu thẻ): nền đen, tiêu đề + vạch, mỗi dòng vai trò (giãn chữ) / tên, lời cảm ơn. Kiểu cuộn chỉ lấy vị trí tĩnh.
  function cine_credits(s, ctx) {
    const B = ctx.brand || {}, p = pal(B), v = ctx.H > ctx.W, [wt, wb] = win(s, ctx), b = base(s, ctx, s.title || 'Credits'), hc = s.hideCaptions ?? false;
    const rows = s.lines || [{ role: 'Đạo diễn', name: B.name || 'Bạn' }], dur = b.t1 - b.t0, mode = s.mode || (dur >= 5 ? 'roll' : 'card'), rowH = 74;
    const titleH = s.title ? 130 : 0, footH = s.thanks || s.logo ? 120 : 0, H0 = titleH + rows.length * rowH + footH;
    const y = mode === 'roll' ? wt + (wb - wt) * .5 - H0 : wt + (wb - wt - H0) / 2, cw = (ctx.W - 26) / 2, out = [];
    out.push(box(b, 'Nền credits', 0, 0, ctx.W, ctx.H, [{ k: 'rect', x: 0, y: 0, w: ctx.W, h: ctx.H, fill: '#050505' }], { anim: 'fade' }));
    if (s.title) {
      const ts = v ? 52 : 56;
      out.push(text(b, delay({ text: String(s.title), x: r1(ctx.W / 2), y: r1(y + ts * 1.2 / 2), size: ts, lh: 1.2, weight: 500, italic: true, color: p.ink, font: SERIF, anim: 'fade' }, .15), hc));
      out.push(delay(box(b, 'Vạch credits', ctx.W / 2 - 30, y + ts * 1.2 + 18, 60, 1, [{ k: 'rect', x: 0, y: 0, w: 60, h: 1, fill: p.warm }], { anim: 'fade' }), .15));
    }
    rows.forEach((r, i) => {
      const ry = y + titleH + i * rowH, d = mode === 'card' ? .5 + i * .28 : 0;
      out.push(delay(tracked(b, `Vai ${i + 1}`, r.role || '', cw, ry + 22, cw - 20, 17, { align: 'right', ls: .26, upper: true, color: 'rgba(242,238,230,.62)', font: p.sansL, hc }), d));
      out.push(text(b, delay({ text: String(r.name || ''), x: r1(cw + 26), y: r1(ry + 20), align: 'left', size: 30, lh: NORMAL, weight: 500, italic: false, color: p.ink, font: SERIF, anim: 'fade' }, d), hc));
    });
    if (s.thanks) out.push(text(b, delay({ text: String(s.thanks), x: r1(ctx.W / 2), y: r1(y + titleH + rows.length * rowH + footH - 24 * NORMAL / 2), size: 24, lh: NORMAL,
      weight: 400, italic: true, color: p.warm, font: SERIF, anim: 'fade' }, mode === 'card' ? .6 + rows.length * .28 : 0), hc));
    const miss = ['logo cuối credits', 'dòng trượt nhẹ lên khi hiện'];
    if (mode === 'roll') miss.unshift('credits cuộn thay bằng vị trí đứng yên giữa cửa sổ');
    return { elements: out, missing: miss };
  }

  X.add({ cine_title, cine_location, cine_quote, cine_type, cine_credits });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
