// Bộ chuyển rã module gói in ấn (engine/packs/print.js: print_swiss_*, print_dossier_*, print_paper_*, print_kdoc_*, print_data_*), S31 M222.
// C44: phần lớn module là cả khung trang giấy (nền giấy, hạt, chấm halftone, lưới cột, số khổng lồ, đồ vật, con dấu) nên giữ một scene
// module làm nền với trường chữ rỗng (' ' khi module dùng `||` để khỏi chèn chữ mặc định); tiêu đề / dòng chữ / nhãn rã thành text / celem.
(function (X) {
  if (!X) return;
  const { base, text, box, delay, r1, len, SERIF, MT } = X.H;
  const lines = (t, size, w, em) => Math.max(1, Math.ceil(len(t) * size * em / w));
  const keepBg = (s, b, blank) => { const r = { ...s, grp: b.grp, grp_name: b.grp_name, ...blank }; delete r.cid; return r; };
  const INTER = "'Inter','Be Vietnam Pro',sans-serif";

  // ---- swiss ----
  // Thẻ chương: nền trang + lưới cột + số khổng lồ leo lên giữ module (text ' ', note ''); câu chính, ghi chú (vạch + chữ).
  function print_swiss_numeral(s, ctx) {
    const v = ctx.H > ctx.W, u = v ? 1 : .74, b = base(s, ctx, `Chương ${s.num ?? 1}`), hc = s.hideCaptions ?? true, ink = '#111111';
    const txt = String(s.text || 'Quy tắc số một'), fs = (s.text_size || 66) * u, w = v ? 600 : 620, x = 48 * (v ? 1 : 1.5), top = v ? 140 : 70;
    const m = v ? 48 : 72, tL = lines(txt, fs, w, .56), out = [keepBg(s, b, { text: ' ', note: '' })];
    out.push(text(b, delay({ text: txt, x: m, y: r1(top + tL * fs * 1.04 / 2), w, align: 'left', size: r1(fs), lh: 1.04, weight: 700, italic: false, color: ink, font: INTER, anim: 'fade' }, .1), hc));
    if (v && s.note) {
      const ny = 1072, nw = 648 - m, ns = 32 * u;
      out.push(delay(box(b, 'Ghi chú chương', m, ny, nw, 12 + ns * 1.1, [{ k: 'rect', x: 0, y: 0, w: nw, h: 2, fill: ink, in: 'grow_x', dur: .3 },
        { k: 'text', x: 0, y: 12, w: nw, h: ns * 1.1, text: '{text}', font: 'Inter', size: ns, weight: 500, color: ink, lh: 1.1, align: 'left', in: 'slide_u', delay: .1, dur: .3 }],
      { text: String(s.note), anim: 'none', hideCaptions: hc }), .5));
    }
    return { elements: out, missing: ['từng từ trồi lên khỏi khe thay bằng cả câu mờ dần', 'giãn chữ âm của câu chính', 'trang cuộn lên khi hết cảnh chỉ áp cho nền module'] };
  }

  // ---- dossier ----
  const DOC = { navy: '#1D2340', pink: '#FF5A87', yellow: '#FFC628', cream: '#FFF4E2' };
  // Trang tang vật: giấy in + chấm halftone + số + đồ vật + con dấu giữ module (title ' ', exhibit / label ''); nhãn tang vật (chip),
  // tiêu đề serif đen có bóng hồng lệch (hai text chồng), nhãn ghi chú đánh máy (celem).
  function print_dossier_page(s, ctx) {
    const v = ctx.H > ctx.W, u = v ? 1 : .74, night = !!s.night, b = base(s, ctx, s.title || 'Hồ sơ'), hc = s.hideCaptions ?? false;
    const title = String(s.title || 'Hồ sơ'), fs = (s.title_size || 92) * u, w = v ? 614 : 760, top = v ? 170 : 70, tL = lines(title, fs, w, .48);
    const out = [keepBg(s, b, { title: ' ', exhibit: '', label: '' })];
    if (s.exhibit) {
      const cs = 26 * u, cw = len(s.exhibit) * cs * .64 + 1.1 * cs, ch = cs * 1.1 + .42 * cs, bg = night ? DOC.yellow : DOC.navy, fg = night ? DOC.navy : DOC.cream;
      out.push(delay(box(b, 'Nhãn tang vật', 53, (v ? 120 : 30) + 2, cw, ch, [{ k: 'round', x: 0, y: 0, w: cw, h: ch, r: cs * .25, fill: bg },
        { k: 'text', x: 0, y: 0, w: cw, h: ch, text: '{text}', font: 'JetBrains Mono', size: cs, weight: 800, color: fg, lh: 1.1, ls: r1(cs * .04) }],
      { text: String(s.exhibit), anim: 'pop', hideCaptions: hc }), .05));
    }
    const ty = top + tL * fs * 1.02 / 2, sh = fs * .055;
    const head = (col, dx) => text(b, delay({ text: title, x: r1(53 + dx), y: r1(ty + dx), w, align: 'left', size: r1(fs), lh: 1.02, weight: 900, italic: false, color: col, font: SERIF, anim: 'drop' }, .12), hc);
    out.push(head(night ? DOC.yellow : DOC.pink, r1(sh)), head(night ? DOC.cream : DOC.navy, 0));
    if (s.label) {
      const ls = 30 * u, lw = v ? 614 : 560, pad = .6 * ls, lL = lines(s.label, ls, lw - 2 * pad - 6, .6), lh = lL * ls * 1.3 + .8 * ls + 6, at = s.label_at ?? .8;
      out.push(delay(box(b, 'Nhãn ghi chú', 53, v ? 880 : 500, lw + 7, lh + 7, [{ k: 'rect', x: 7, y: 7, w: lw, h: lh, fill: DOC.navy },
        { k: 'rect', x: 0, y: 0, w: lw, h: lh, fill: DOC.cream, stroke: DOC.navy, sw: 3 },
        { k: 'text', x: pad + 3, y: .4 * ls + 3, w: lw - 2 * pad - 6, h: lL * ls * 1.3, text: '{text}', font: 'JetBrains Mono', size: ls, weight: 800, color: DOC.navy, lh: 1.3, align: 'left',
          in: 'wipe', dur: Math.min(2, Math.max(.1, len(s.label) / (s.cps ?? 26))) }], { text: String(s.label), anim: 'none', hideCaptions: hc }), Math.max(0, at - .05)));
    }
    return { elements: out, missing: ['tiêu đề bật từng ký tự (rơi + nén) thay bằng rơi cả dòng', 'nhãn ghi chú nghiêng −1°', 'chữ đánh máy thay bằng quét trái sang phải',
      'giấy / chấm / số / đồ vật / con dấu giữ khối module (C44)'] };
  }

  // ---- paper ----
  // Tờ giấy mở góc: nền nâu + tờ báo (tít, dòng thân, gạch chân) + mũi tên giữ module (title ' '); tiêu đề trắng rã thành text.
  // Tít trong tờ báo ở lại module: rỗng thì các dòng thân dồn lên. title '' (không tiêu đề) → không rã (elements rỗng).
  // Chữ rã tắt trước lúc trang lật đi (turn_out) để khỏi đè lên mặt người.
  function print_paper_sheet(s, ctx) {
    if (s.title === '') return { elements: [], missing: ['không có tiêu đề để rã (tít / dòng thân là một phần tờ giấy)'] };
    const v = ctx.H > ctx.W, u = v ? 1 : .74, d = b0(s), title = String(s.title || 'Thành phố đông người'), b = base(s, ctx, title), hc = s.hideCaptions ?? false;
    const td = s.turn_dur ?? (s.slow ? .9 : .5), cut = s.turn_out ? Math.max(.3, d - td - .08) : d;
    const bb = { ...b, t1: Math.round((b.t0 + cut) * 100) / 100 }; if (s.turn_out) delete bb.keep;
    // đẩy nhẹ (phóng ≤ 4,5 % quanh 50 % / 60 %) lấy ở giữa cảnh
    const push = 1 + .045 * (.5 - .5 * Math.cos(Math.PI * Math.min(1, d / 2 / Math.max(1, d)))), ox = ctx.W / 2, oy = ctx.H * .6;
    const fs = (s.title_size || 76) * u, w = v ? 560 : 320, tL = lines(title, fs, w, .55), x0 = v ? 56 : 60, y0 = v ? 120 : 40;
    const x = ox + (x0 - ox) * push, y = oy + (y0 + tL * fs * 1.02 / 2 - oy) * push;
    return { elements: [keepBg(s, b, { title: ' ' }),
      text(bb, delay({ text: title, x: r1(x), y: r1(y), w: Math.round(w * push), align: 'left', size: r1(fs * push), lh: 1.02, weight: 700, italic: false,
        color: s.title_color || '#FDFCFB', font: "'Inter Tight','Inter','Be Vietnam Pro',sans-serif", anim: 'fade' }, s.title_at ?? .1), hc)],
    missing: ['tiêu đề trồi từng từ theo nhịp 12 hình/giây thay bằng mờ dần', 'tiêu đề không lật theo tờ giấy (tắt trước lúc lật)', 'tờ giấy / tít / mũi tên / gạch chân giữ khối module (C44)'] };
  }
  const b0 = s => (+s.t1 || (+s.t0 || 0) + 3) - (+s.t0 || 0);

  // ---- kinetic doc ----
  // Trích dẫn đánh máy: giấy ấm giữ module (text ' ', by ''); câu (chữ máy, hoạt ảnh đánh máy theo cps), người nói (serif nghiêng đỏ).
  function print_kdoc_type(s, ctx) {
    const v = ctx.H > ctx.W, u = v ? 1 : .74, b = base(s, ctx, 'Trích dẫn đánh máy'), hc = s.hideCaptions ?? true;
    const txt = String(s.text || 'Chúng ta không thiếu thời gian, chỉ thiếu ưu tiên.'), fs = (s.size || 46) * u, x = v ? 60 : 160, w = ctx.W - 2 * x, top = v ? 380 : 150;
    const tL = lines(txt + ' ', fs, w, .6), at = s.at ?? .2, cps = s.cps ?? 30, out = [keepBg(s, b, { text: ' ', by: '' })];
    out.push(text(b, delay({ text: txt, x, y: r1(top + tL * fs * 1.4 / 2), w, align: 'left', size: r1(fs), lh: 1.4, weight: 600, italic: false, color: '#111111',
      font: "'JetBrains Mono',monospace", anim: 'type', stagger: r1(100 / cps) / 100 }, at), hc));
    if (s.by) {
      const bs = 38 * u;
      out.push(text(b, delay({ text: String(s.by), x, y: r1(top + tL * fs * 1.4 + bs * 1.1 + bs * 1.2 / 2), align: 'left', size: r1(bs), lh: 1.2, weight: 600, italic: true,
        color: '#D63A2F', font: SERIF, anim: 'fade' }, at + len(txt) / cps), hc));
    }
    return { elements: out, missing: ['con trỏ thanh nhấp nháy', 'số dòng câu đo xấp xỉ (chữ máy 0,6 em)'] };
  }

  // ---- data story ----
  // Ghi chú tay: mẩu giấy (celem, nghiêng) + chữ viết tay (text, hiện bằng quét). Bút chì chạy theo chữ không rã (động).
  function print_data_note(s, ctx) {
    const v = ctx.H > ctx.W, u = v ? 1 : .74, txt = String(s.text || 'ghi chú tay'), fs = (s.size || 42) * u, b = base(s, ctx, `Ghi chú ${txt}`), hc = s.hideCaptions ?? false;
    const x = s.x ?? (v ? 50 : 80), y = s.y ?? (v ? 200 : 110), wE = len(txt) * fs * .5 + 60, col = s.red ? '#A8283A' : '#2F5D8A', rot = s.rot ?? -2;
    const dur = Math.max(.5, len(txt) * .045), at = s.write_at ?? .25;
    // xoay quanh mép trái giữa (transform-origin 0 50%) ≈ dời tâm chữ theo góc
    const dy = Math.sin(rot * Math.PI / 180) * (24 + len(txt) * fs * .25);
    return { elements: [
      box(b, 'Mẩu giấy', x, y - fs, wE, fs * 1.6, [{ k: 'rect', x: 0, y: 0, w: wE, h: fs * 1.6, fill: '#F6F3EC', rot, shadow: { x: 0, y: 6, blur: 16, color: 'rgba(0,0,0,.25)' } }], { anim: 'pop' }),
      text(b, delay({ text: txt, x: r1(x + 24), y: r1(y - fs * .15 + dy), align: 'left', size: r1(fs), lh: 1.3, weight: 400, italic: false, color: col, font: MT.hand, anim: 'type', stagger: .045 }, at), hc),
    ], missing: ['bút chì đỏ-xanh chạy theo nét chữ', `chữ viết hiện trong ${r1(dur)} s thay bằng quét`, 'chữ không nghiêng theo mẩu giấy'] };
  }

  X.add({ print_swiss_numeral, print_dossier_page, print_paper_sheet, print_kdoc_type, print_data_note });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
