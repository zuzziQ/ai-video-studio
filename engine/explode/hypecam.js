// Bộ chuyển gói Hype Cam (engine/modules.js + engine/style.css, khung ngang 1280×720, S31 M222): chữ kinetic, chữ khổng lồ, con dấu,
// bảng checklist, thẻ kết. C44: bảng checklist (cửa sổ minh hoạ, mục sáng dần) và nền thẻ kết (vignette, tắt về đen) giữ khối
// module với chữ đã bỏ; chữ lớn / nhãn rã thành text đặt đúng toạ độ (module đặt theo mép trên-trái, text theo tâm dọc).
(function (X) {
  if (!X) return;
  const { base, text, box, delay, r1, len, SANS } = X.H;
  const ACC = '#F0543A';
  const acc = (s, B) => s.color || (B && B.primary) || ACC;
  const strip = v => String(v ?? '').replace(/<[^>]*>/g, '');
  // bề rộng xấp xỉ (em) của Be Vietnam Pro 900 nghiêng in hoa, giãn −0,02em
  const capW = t => [...String(t)].reduce((a, ch) => a + (ch === ' ' ? .26 : /[0-9]/.test(ch) ? .64 : /[?!.,:%]/.test(ch) ? (ch === '%' ? .9 : .5) : /[MWĐ]/.test(ch) ? .86 : /[IÍÌ]/.test(ch) ? .34 : .74), 0);
  const lab = (b, L, d, hc) => text(b, delay({ align: 'left', style: 'dark', color: '#FFFFFF', font: SANS, italic: false, anim: 'fade', ...L }, d), hc);

  // Chữ kinetic: emoji, nhãn (32/700), chữ nghiêng màu nhấn (hero, xuống dòng bằng \n), dòng phụ (21/600), dòng phụ 2.
  function kinetic(s, ctx) {
    const B = ctx.brand || {}, b = base(s, ctx, s.hero ? `Kinetic ${strip(s.hero).split('\n')[0]}` : 'Kinetic'), hc = s.hideCaptions ?? false, out = [];
    const x = s.x ?? 75, d = k => Math.max(0, (s[k] ?? b.t0) - b.t0); let y = s.y ?? 205;
    if (s.emoji) s.emoji.forEach((e, i) => out.push(delay({ ...b, type: 'sticker', src: String(e), t: b.t0, x: x + i * 70 + 28, y: y - 78 + 28, size: 56, outline: 0, bob: false, from: 'pop' }, d('emoji_t') + i * .08)));
    if (s.label) { out.push(lab(b, { text: strip(s.label), x, y: r1(y + 32 * 1.15 / 2), size: 32, lh: 1.15, weight: 700 }, d('label_t'), hc)); y += 44; }
    if (s.hero) {
      const fs = s.hero_size ?? 60, rows = strip(s.hero).split('\n');
      rows.forEach((t, i) => out.push(lab(b, { text: t, x: x - 2, y: r1(y + fs * .98 * (i + .5)), size: fs, lh: .98, weight: 900, italic: true, upper: true, color: acc(s, B), anim: 'pop' }, d('hero_t'), hc)));
      y += fs * .98 * rows.length + 10;
    }
    if (s.sub) { out.push(lab(b, { text: strip(s.sub), x, y: r1(y + 21 * 1.25 / 2), size: 21, lh: 1.25, weight: 600 }, d('sub_t'), hc)); y += 30; }
    if (s.sub2) { const f2 = s.sub2_size ?? 30; out.push(lab(b, { text: strip(s.sub2), x, y: r1(y + f2 * .98 / 2), size: f2, lh: .98, weight: 900, italic: true, upper: true, anim: 'pop' }, d('sub2_t'), hc)); }
    return { elements: out, missing: ['nhãn hiện từng từ (label_words) thay bằng cả dòng', 'bóng mờ quanh chữ'] };
  }

  // Chữ khổng lồ: "THẬT <em>KHÔNG?</em>" → phần thường (trắng / màu nhấn) + phần <em> (màu nhấn) đặt nối nhau.
  function mega(s, ctx) {
    const B = ctx.brand || {}, b = base(s, ctx, `Chữ lớn ${strip(s.text).slice(0, 24)}`), hc = s.hideCaptions ?? true, out = [];
    const fs = s.size ?? 130, cy = (s.y ?? 40) + fs * .9 / 2, glow = s.style === 'glow', col = glow ? acc(s, B) : '#FFFFFF';
    // mỗi <br> một hàng (cao .9em); trong hàng, phần <em> màu nhấn nối tiếp
    const rows = String(s.text ?? '').split(/<br\s*\/?>/i).map(r => r.split(/(<em>[\s\S]*?<\/em>)/i).filter(Boolean)
      .map(p => ({ t: strip(p).toUpperCase(), em: /^<em>/i.test(p) })).filter(p => p.t));
    let xx = s.x ?? 75;
    rows.forEach((parts, ri) => {
      const ws = parts.map(p => capW(p.t) * fs), Wt = ws.reduce((a, v) => a + v, 0);
      xx = s.align === 'center' ? ctx.W / 2 - Wt / 2 : s.x ?? 75;
      parts.forEach((p, i) => {
        out.push(lab(b, { text: p.t, x: r1(xx), y: r1(cy + ri * fs * .9), size: fs, lh: .9, weight: 900, italic: true, color: p.em ? acc(s, B) : col, anim: 'pop' }, 0, hc));
        xx += ws[i];
      });
    });
    if (!out.length) out.push(lab(b, { text: ' ', x: r1(xx), y: r1(cy), size: fs, lh: .9 }, 0, hc));
    return { elements: out, missing: ['bóng / quầng sáng quanh chữ', 'bề rộng phần chữ đo xấp xỉ (nối em)', ...(s.dim_t ? ['mờ dần ở dim_t'] : []), ...(s.behind ? ['chữ sau người (behind)'] : [])] };
  }

  // Con dấu: khung viền màu nhấn bo 8 + nền tối mờ + chữ nghiêng in hoa, xoay rot (celem: hai lớp cùng xoay quanh tâm).
  function stamp(s, ctx) {
    const B = ctx.brand || {}, b = base(s, ctx, 'Con dấu'), hc = s.hideCaptions ?? false, fs = s.size ?? 30, txt = strip(s.text || 'TỰ ĐỘNG 100%').toUpperCase(), c = acc(s, B);
    const w = capW(txt) * fs + 32 + 6, h = fs * 1.3 + 8 + 6, rot = Math.max(-180, Math.min(180, s.rot ?? -8));
    const x0 = s.x ?? 235, y0 = s.y ?? 470;
    // hai celem chồng nhau (khung, chữ) cùng xoay quanh tâm hộp: khung đổi màu / chữ sửa riêng được
    return { elements: [box(b, 'Khung dấu', x0, y0, w, h, [{ k: 'round', x: 0, y: 0, w, h, r: 8, fill: 'rgba(20,10,8,.55)', stroke: c, sw: 3, rot }], { anim: 'pop', hideCaptions: hc }),
      box(b, 'Chữ dấu', x0, y0, w, h, [{ k: 'text', x: 0, y: 0, w, h, text: '{text}', font: 'Be Vietnam Pro', size: fs, weight: 900, italic: true, upper: true, color: c, lh: 1.3, rot }], { text: txt, anim: 'pop', hideCaptions: hc })],
    missing: ['rung ngang lúc đóng dấu'] };
  }

  // Bảng checklist: nền bảng, cửa sổ minh hoạ, mục (số + chữ sáng dần) và mặt tròn giữ khối module (label, hero rỗng); nhãn + hero rã.
  function checklist_panel(s, ctx) {
    const B = ctx.brand || {}, b = base(s, ctx, s.hero ? `Checklist ${strip(s.hero)}` : 'Checklist'), hc = s.hideCaptions ?? false;
    const rest = { ...s, grp: b.grp, grp_name: b.grp_name, label: '', hero: '' }; delete rest.cid;
    const out = [rest];
    if (s.label) out.push(lab(b, { text: strip(s.label), x: 60, y: r1(56 + 32 * 1.15 / 2), size: 32, lh: 1.15, weight: 700 }, 0, hc));
    if (s.hero) out.push(lab(b, { text: strip(s.hero), x: 60, y: r1(96 + 52 * .98 / 2), size: 52, lh: .98, weight: 900, italic: true, upper: true, color: acc(s, B), anim: 'pop' }, 0, hc));
    return { elements: out, missing: ['mục checklist, cửa sổ minh hoạ, nền bảng giữ khối module (C44)'] };
  }

  // Sticker emoji (khung 1280×720, khung dọc ép x vào khung như module): mỗi emoji một sticker nảy nhẹ, vào ở items[i].t.
  function stickers(s, ctx) {
    const items = (s.items || []).filter(it => it && it.e), b = base(s, ctx, `Sticker ${items.map(it => it.e).join('')}`.slice(0, 40));
    const maxX = Math.max(0, ...items.map(it => it.x + (it.size ?? 70))), fx = maxX > ctx.W ? (ctx.W - 20) / maxX : 1;
    const out = items.map(it => { const z = it.size ?? 70; return delay({ ...b, type: 'sticker', src: String(it.e), t: b.t0, x: r1(it.x * fx + z / 2), y: r1(it.y + z / 2), size: z, outline: 0, bob: true, from: 'pop' }, Math.max(0, (it.t ?? b.t0) - b.t0)); });
    return { elements: out, missing: ['nhịp nảy (bob) của sticker khác module'] };
  }

  // Thẻ kết: nền vignette + tắt dần về đen giữ khối module (label, text ' '); nhãn + chữ lớn (gradient → màu giữa) rã thành chữ.
  function end_card(s, ctx) {
    const b = base(s, ctx, 'Thẻ kết'), hc = s.hideCaptions ?? true;
    const rest = { ...s, grp: b.grp, grp_name: b.grp_name, label: ' ', text: ' ' }; delete rest.cid;
    const top = 296, lh = 21 * 1.3;
    return { elements: [rest,
      lab(b, { text: strip(s.label || 'Video này được edit'), x: ctx.W / 2, y: r1(top + lh / 2), align: 'center', size: 21, lh: 1.3, weight: 600, anim: 'slide_u' }, .1, hc),
      lab(b, { text: strip(s.text || '100% BỞI AI'), x: ctx.W / 2, y: r1(top + lh + 6 + 66 * 1.1 / 2), align: 'center', size: 66, lh: 1.1, weight: 700, color: '#F68A6E', anim: 'slide_u' }, .1, hc)],
    missing: ['chữ gradient cam → đỏ thay bằng một màu', 'chữ không tắt cùng nền đen cuối (fade_out)', 'nền giữ khối module (C44)'] };
  }

  X.add({ kinetic, mega, stamp, checklist_panel, end_card, stickers });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
