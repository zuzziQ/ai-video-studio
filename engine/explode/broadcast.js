// Bộ chuyển rã module gói broadcast (engine/packs/broadcast.js, S31 M222): bc_holo_card dựng lại cả thẻ; bc_tele_rows,
// bc_pkg_rundown, bc_capnews_list giữ khối module (C44: nền bảng / sheet / số thứ tự / thanh chạy, chữ đã bỏ) và rã chữ thành text.
// Không rã bc_tele_stamp / bc_capnews_sting: vị trí mặc định đo từ TL.face lúc render (mặt mỗi video khác nhau).
(function (X) {
  if (!X) return;
  const { base, text, box, delay, r1, len, tokC, NORMAL } = X.H;
  const fit = (t, maxW, size, min, k = .56) => Math.max(min, Math.min(size, maxW / (Math.max(1, len(t)) * k)));
  const itT = (s, it, d) => (it && it.t != null ? it.t : (+s.t0 || 0) + (it && it.at != null ? it.at : d));
  const LABEL = "'Inter Tight','Be Vietnam Pro',sans-serif";
  const EXO = "'Exo 2','Be Vietnam Pro',sans-serif";
  const items = s => (s.items || []).slice(0, 4).map(it => (typeof it === 'string' ? { text: it } : it));
  // nhãn giãn chữ: celem chỉ một lớp chữ '{text}' (text element không có letter-spacing)
  const lab = (b, name, x, yc, txt, o) => {
    const w = len(txt) * o.size * (o.em ?? .55) + len(txt) * (o.ls || 0) + 8, h = o.size * (o.lh || 1.3);
    const x0 = o.align === 'center' ? x - w / 2 : x;
    return box(b, name, x0, yc - h / 2, w, h, [{ k: 'text', x: 0, y: 0, w, h, text: '{text}', font: o.font, size: o.size, weight: o.weight || 600, color: o.color,
      ls: o.ls || 0, lh: o.lh || 1.3, upper: !!o.upper, align: o.align || 'left' }], { text: String(txt), anim: o.anim || 'fade', hideCaptions: o.hc ?? false });
  };

  // Hologram: thẻ giá trị (nền tấm HUD + 4 góc + thanh tiến độ) dựng lại bằng celem; nhãn giãn chữ, giá trị (màu hổ phách) là chữ.
  function bc_holo_card(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, h0 = s.hue ?? B.hue ?? 188, a = s.accent_hue ?? 38, b = base(s, ctx, `Thẻ ${s.label || 'giá trị'}`);
    const line = k => `hsla(${h0},100%,72%,${k})`, amber = `hsl(${a},100%,64%)`, hc = s.hideCaptions ?? false;
    const x = s.x ?? (v ? 87 : 440), y = s.y ?? (v ? 800 : 440), w = s.w ?? (v ? 547 : 400), val = String(s.value || ''), label = String(s.label || 'TRẠNG THÁI');
    const vs = fit(val, w - 40, 58, 32, .62), H = 1 + 14 + 26 * 1.2 + vs * 1.2 + 10 + 6 + 16 + 1, T = (s.card_t ?? (+s.t0 || 0) + (s.card_at ?? .1)) - b.t0;
    const pr = Math.max(0, Math.min(1, s.progress ?? 1)), tk = 12, bw = w - 42;
    const tick = (lx, ly, hz) => ({ k: 'rect', x: lx, y: ly, w: hz ? tk : 3, h: hz ? 3 : tk, fill: line(.95) });
    const out = [delay(box(b, 'Thẻ HUD', x, y, w, H, [
      { k: 'rect', x: 0, y: 0, w, h: H, fill: 'rgba(1,8,12,.76)', stroke: line(.28), sw: 1, shadow: { x: 0, y: 0, blur: 0, color: 'rgba(0,0,0,.3)' } },
      tick(-2, -2, 1), tick(-2, -2, 0), tick(w + 2 - tk, -2, 1), tick(w - 1, -2, 0), tick(-2, H - 1, 1), tick(-2, H + 2 - tk, 0), tick(w + 2 - tk, H - 1, 1), tick(w - 1, H + 2 - tk, 0),
      { k: 'rect', x: 21, y: H - 23, w: bw, h: 6, fill: line(.15) },
      { k: 'rect', x: 21, y: H - 23, w: Math.max(1, bw * pr), h: 6, fill: amber, in: 'grow_x', delay: .15, dur: .5 }], { anim: 'slide_u' }), T)];
    out.push(delay(lab(b, 'Nhãn', x + 21, y + 15 + 13 * 1.2, label, { font: 'Exo 2', size: 26, weight: 700, color: line(.95), ls: 26 * .14, lh: 1.2, upper: true, em: .6, hc }), T));
    if (val) out.push(text(b, delay({ text: val, x: r1(x + 21), y: r1(y + 15 + 26 * 1.2 + vs * .6), align: 'left', size: r1(vs), lh: 1.2, weight: 500, italic: false, upper: true,
      style: 'dark', color: amber, font: EXO, anim: 'fade' }, T + .15), hc));
    return { elements: out, missing: ['chữ cuộn từ ký tự rác rồi chuyển hổ phách (chớp trắng)', 'giãn chữ giá trị .04em', 'bóng chữ hổ phách'] };
  }

  // Phân tích: bảng tóm tắt. Nền bảng phấn + số nghiêng + icon giữ khối module (C44); dòng nhãn, tiêu đề, chữ từng hàng rã; gạch chân vàng là celem.
  function bc_tele_rows(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, b = base(s, ctx, s.title ? `Bảng ${s.title}` : 'Bảng tóm tắt'), hc = s.hideCaptions ?? false;
    const yellow = s.color || tokC(B, 'primary', '#FFD400'), chalk = '#F4F1E8', its = items(s), n = its.length || 1;
    const top = v ? 330 : 170, step = v ? (n <= 3 ? 180 : 150) : 120, hy = v ? 170 : 40;
    const rest = { ...s, grp: b.grp, grp_name: b.grp_name, title: '', eyebrow: ' ', items: its.map(it => ({ ...it, text: '' })) }; delete rest.cid;
    const out = [rest];
    out.push(delay(lab(b, 'Dòng nhãn', 40, hy + 19, s.eyebrow || 'TÓM LẠI', { font: 'Oswald', size: 26, weight: 600, color: yellow, ls: 3, lh: 1.45, upper: true, em: .5, hc }), .2));
    if (s.title) { const ts = fit(s.title, ctx.W - 80, v ? 52 : 46, 30, .6);
      out.push(text(b, delay({ text: String(s.title), x: 40, y: r1(hy + 26 * 1.45 + ts * .6), align: 'left', size: r1(ts), lh: 1.2, weight: 900, italic: false, upper: true, style: 'dark', color: chalk, font: LABEL, anim: 'fade' }, .2), hc)); }
    its.forEach((it, i) => {
      const d = itT(s, it, .6 + i * .7) - b.t0, y = top + i * step, fs = fit(it.text, v ? 400 : 760, 44, 28, .6), tw = Math.min(v ? 420 : 780, len(it.text) * fs * .58);
      out.push(text(b, delay({ text: String(it.text || ''), x: 220, y: r1(y + 55), align: 'left', size: r1(fs), lh: 1.15, weight: 900, italic: false, style: 'dark', color: chalk, font: LABEL, anim: 'slide_r' }, d), hc));
      if (tw > 4) out.push(delay(box(b, 'Gạch chân', 230, y + 88, tw, 10, [{ k: 'line', x: 0, y: 0, w: tw, h: 10, sw: 6, stroke: yellow, in: 'grow_x', dur: .35 }]), d + .25));
    });
    return { elements: out, missing: ['gạch chân bút dạ thành vạch thẳng', 'nền bảng / số / icon / vạch quét vàng giữ khối module (C44)'] };
  }

  // Phóng sự: rundown. Nền studio + tab + số lượng + khung hàng giữ khối module (C44); dòng mono, tiêu đề, chữ từng hàng rã.
  function bc_pkg_rundown(s, ctx) {
    const v = ctx.H > ctx.W, b = base(s, ctx, s.recap ? 'Tóm tắt' : 'Rundown'), hc = s.hideCaptions ?? false, its = items(s);
    const x = v ? 40 : 300, w = v ? 640 : 680, ty = v ? 190 : 70, ry = v ? 560 : 330, rh = v ? 72 : 62, gap = 12, paper = '#F4F1E8';
    const rest = { ...s, grp: b.grp, grp_name: b.grp_name, title: '', mono: '', items: its.map(it => ({ ...it, text: '' })) }; delete rest.cid;
    const out = [rest];
    let yy = ty + 48 + 10 + (v ? 110 : 90) * 1.1;
    if (s.mono) { out.push(delay(lab(b, 'Dòng mono', x, yy + 4 + 14.5, s.mono, { font: 'JetBrains Mono', size: 22, weight: 600, color: '#8A909A', ls: 3, lh: 1.32, upper: true, em: .6, hc }), .5)); yy += 4 + 29; }
    if (s.title) { const ts = fit(s.title, w, v ? 42 : 36, 28, .58);
      out.push(text(b, delay({ text: String(s.title), x, y: r1(yy + 10 + ts * .6), align: 'left', size: r1(ts), lh: 1.2, weight: 800, italic: false, style: 'dark', color: paper, font: LABEL, anim: 'slide_up' }, .5), hc)); }
    its.forEach((it, i) => {
      const fs = fit(it.text, w - 260, 34, 24, .58);
      out.push(text(b, delay({ text: String(it.text || ''), x: x + 102, y: r1(ry + i * (rh + gap) + 2 + rh / 2), align: 'left', size: r1(fs), lh: 1.25, weight: 800, italic: false,
        style: 'dark', color: paper, font: LABEL, anim: 'fade' }, .7 + i * .22), hc));
    });
    return { elements: out, missing: ['chữ đẩy lên khỏi mặt nạ thay bằng trượt', 'chữ hàng không cắt "…" khi quá dài', 'nền / tab / số / khung hàng / dấu tích giữ khối module (C44)'] };
  }

  // Bản tin: danh sách kẻ dòng. Sheet + số + thanh mật ong giữ khối module (C44); tiêu đề và chữ trên thanh rã.
  function bc_capnews_list(s, ctx) {
    const v = ctx.H > ctx.W, b = base(s, ctx, s.title ? `Danh sách ${s.title}` : 'Danh sách'), hc = s.hideCaptions ?? false, its = items(s), n = its.length || 1;
    const top = s.top ?? (v ? 300 : 150), step = v ? (n <= 3 ? 172 : 140) : 120, bx = v ? 140 : 220, bw = v ? 520 : 820, bh = v ? 100 : 84, ink = '#0E0E0C';
    const rest = { ...s, grp: b.grp, grp_name: b.grp_name, title: '', items: its.map(it => ({ ...it, text: '' })) }; delete rest.cid;
    const out = [rest];
    if (s.title) {
      const ts = fit(s.title, v ? 1268 : 1900, v ? 48 : 44, 32, .56), tw = ctx.W - 2 * (v ? 43 : 120), nl = Math.max(1, Math.ceil(len(s.title) * ts * .52 / tw));
      out.push(text(b, delay({ text: String(s.title), x: v ? 43 : 120, y: r1(top + nl * ts * 1.18 / 2), w: Math.round(tw), align: 'left', size: r1(ts), lh: 1.18, weight: 900, italic: false,
        style: 'dark', color: '#F7F5EF', font: LABEL, anim: 'fade' }, .3), hc));
    }
    its.forEach((it, i) => {
      const d = itT(s, it, .6 + i * .8) - b.t0, fs = fit(it.text, bw - 48, v ? 40 : 36, 26, .57);
      out.push(text(b, delay({ text: String(it.text || ''), x: bx + 24, y: r1(top + 130 + i * step + bh / 2), align: 'left', size: r1(fs), lh: 1.2, weight: 900, italic: false,
        style: 'dark', color: ink, font: LABEL, anim: 'fade' }, d + .12), hc));
    });
    return { elements: out, missing: ['chữ không bị thanh mật ong lộ dần (hiện mờ dần)', 'cả sheet phóng nhẹ 1 → 1,03 (chữ đứng yên)', 'sheet / số / thanh giữ khối module (C44)'] };
  }

  X.add({ bc_holo_card, bc_tele_rows, bc_pkg_rundown, bc_capnews_list });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
