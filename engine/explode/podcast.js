// Bộ chuyển gói podcast (engine/packs/podcast.js, S31 M222): nhãn, lockup chương trình, chữ lớn, hiểu lầm, nút CTA.
// Dựng lại hết bằng element: viên / thẻ / gạch vàng là celem, chữ là text (chữ giãn rộng kiểu nhãn đặt trong lớp chữ celem có ls).
// Màu theo bảng của gói (s.theme → TL.podcast_theme → gold; brand.primary / s.color thay màu vàng). Không cần khối module (C44).
(function (X) {
  if (!X) return;
  const { base, text, box, delay, r1, len, rgba, mix } = X.H;
  const THEMES = {
    gold: { gold: '#F7D33B', bright: '#FFF160', card: '#1F1C13', white: '#F4F2E5', on: '#0B0A08', line: 'rgba(255,241,150,.14)' },
    blue: { gold: '#4DA3FF', bright: '#8FC7FF', card: '#121A26', white: '#EEF3FA', on: '#060A12', line: 'rgba(143,199,255,.16)' },
    red: { gold: '#FF6B35', bright: '#FFA173', card: '#231411', white: '#F7EEE8', on: '#140804', line: 'rgba(255,161,115,.16)' },
    green: { gold: '#4ADE80', bright: '#8FF0B4', card: '#101C15', white: '#EEF6F0', on: '#06110A', line: 'rgba(143,240,180,.15)' },
    cinematic: { gold: '#E7B66B', bright: '#F6D7A4', card: '#191714', white: '#F3EEE6', on: '#0B0906', line: 'rgba(246,215,164,.14)' },
    white: { gold: '#2457FF', bright: '#2457FF', card: '#FFFFFF', white: '#101522', on: '#FFFFFF', line: 'rgba(16,21,34,.10)' },
  };
  const pal = (s, ctx) => {
    const B = ctx.brand || {}, tl = typeof TL !== 'undefined' && TL ? TL.podcast_theme : null;
    const th = THEMES[s.theme || ctx.podcast_theme || tl] || THEMES.gold, over = s.color || B.primary, gold = over || th.gold;
    return { ...th, gold, bright: over ? mix(gold, '#ffffff', .4) : th.bright, a: p => rgba(gold, p / 100), danger: '#FF4D3D',
      font: s.font ? String(s.font) : B.font && B.font !== 'var(--sans)' ? '@font' : "'Be Vietnam Pro',sans-serif", fontC: B.font && B.font !== 'var(--sans)' ? '@font' : 'Be Vietnam Pro' };
  };
  // tâm khối (root của gói): dọc x 360 / y mặc định; ngang x 940, y quy từ khung 1280
  const XY = (s, ctx, y, yh) => { const v = ctx.H > ctx.W; return { x: s.x ?? (v ? ctx.W / 2 : 940), y: s.y ?? (v ? y : yh ?? Math.round(y * 600 / 1280 + 20)) }; };
  const EM = .6; // bề rộng ký tự trung bình (em) của Be Vietnam Pro 800

  // Nhãn: viên viền vàng + chấm sáng + chữ in hoa giãn (variant tag), hoặc viên đặc / viền (solid / ghost) có dòng phụ.
  function podcast_tag(s, ctx) {
    const c = pal(s, ctx), v = s.variant || 'tag', b = base(s, ctx, 'Nhãn'), hc = s.hideCaptions ?? false, out = [];
    const fs = s.size || (v === 'tag' ? 18 : 22), P = XY(s, ctx, v === 'tag' ? 70 : 900, v === 'tag' ? 90 : 480), txt = String(s.text ?? '');
    if (v === 'tag') {
      const tw = len(txt) * fs * (EM + .13) + 4, w = fs * (1.1 + .45 + .5 + 1.1) + tw, h = fs * (1 + 1.3);
      out.push(box(b, 'Nhãn', P.x - w / 2, P.y - h / 2, w, h, [
        { k: 'pill', x: 0, y: 0, w, h, fill: c.a(7), stroke: c.gold, sw: 1.5, shadow: { x: 0, y: 0, blur: 26, color: c.a(16) } },
        { k: 'round', x: fs * 1.1, y: h / 2 - fs * .225, w: fs * .45, h: fs * .45, r: fs * .225, fill: c.gold, shadow: { x: 0, y: 0, blur: 10, color: c.gold } }], { anim: 'slide_u', hideCaptions: hc }));
      // chữ giãn rộng (letter-spacing .13em) ở celem riêng phủ đúng viên: sửa chữ không đụng viên
      out.push(box(b, 'Chữ nhãn', P.x - w / 2, P.y - h / 2, w, h, [
        { k: 'text', x: fs * 2.05, y: 0, w: tw + fs * .2, h, text: '{text}', font: c.fontC, size: fs, weight: 800, color: c.bright, ls: fs * .13, upper: true, align: 'left', lh: 1.3 }],
      { text: txt, anim: 'slide_u', hideCaptions: hc }));
      return { elements: out, missing: ['bề rộng viên đo xấp xỉ'] };
    }
    const solid = v === 'solid', subS = fs * .6, w = Math.max(len(txt) * fs * EM, s.sub ? len(s.sub) * subS * .55 : 0) + fs * 2, h = fs * 1.3 + (s.sub ? subS * 1.3 : 0) + fs;
    out.push(box(b, 'Nhãn', P.x - w / 2, P.y - h / 2, w, h, [solid ? { k: 'pill', x: 0, y: 0, w, h, fill: c.gold, shadow: { x: 0, y: 0, blur: 34, color: c.a(34) } }
      : { k: 'pill', x: 0, y: 0, w, h, fill: c.a(10), stroke: c.gold, sw: 1.5 }], { anim: 'slide_u', hideCaptions: hc }));
    const top = P.y - h / 2 + fs / 2;
    out.push(text(b, { text: txt, x: r1(P.x), y: r1(top + fs * .65), size: fs, lh: 1.3, weight: 800, style: 'dark', color: solid ? c.on : c.bright, font: c.font, anim: 'fade' }, hc));
    if (s.sub) out.push(text(b, { text: String(s.sub), x: r1(P.x), y: r1(top + fs * 1.3 + subS * .65), size: r1(subS), lh: 1.3, weight: 500, style: 'dark', color: rgba(solid ? c.on : c.bright, .72), font: c.font, anim: 'fade' }, hc));
    return { elements: out, missing: ['bề rộng viên đo xấp xỉ'] };
  }

  // Chip ngang vào lần lượt (stagger): flow (viên viền vàng nối mũi tên), plain / q (thẻ tối, q thêm '?' vàng), icon (ô icon).
  // Mỗi chip một celem (chữ ở lớp '{text}'), mũi tên là celem (vạch + đầu xoay 45°), icon của chip là icon element.
  function podcast_chips(s, ctx) {
    const c = pal(s, ctx), mode = s.mode || 'plain', b = base(s, ctx, 'Chip'), hc = s.hideCaptions ?? false, out = [];
    const fs = s.size || 20, P = XY(s, ctx, 760, 400), gap = fs * .5, items = (s.items || []).map(it => (typeof it === 'string' ? { text: it } : it || {}));
    const at = i => Math.max(0, (s.delay ?? 0) + i * (s.stagger ?? .55));
    const chips = items.map(o => {
      if (mode === 'icon') { const z = Math.round(fs * 1.5); return { o, w: z + fs * .9, h: z + fs * .9, icon: o.icon || o.text, z }; }
      const txt = String(o.text ?? '') + (mode === 'q' ? '?' : ''), iz = o.icon ? Math.round(fs * 1.1) : 0, padX = mode === 'flow' ? fs : fs * .8;
      return { o, txt, iz, w: padX * 2 + len(txt) * fs * (mode === 'flow' ? EM : .56) + (iz ? iz + fs * .4 : 0), h: fs * 1.3 + fs, padX };
    });
    const aw = fs * 1.1, Wt = chips.reduce((a, q) => a + q.w, 0) + gap * Math.max(0, chips.length - 1) + (mode === 'flow' ? (aw + gap) * Math.max(0, chips.length - 1) : 0);
    let xx = P.x - Wt / 2;
    chips.forEach((q, i) => {
      if (mode === 'flow' && i) {
        const ad = Math.max(0, at(i) - (s.stagger ?? .55) * .4);
        out.push(delay(box(b, 'Mũi tên', xx, P.y - 6, aw, 12, [{ k: 'rect', x: 0, y: 5, w: aw - 3, h: 2, fill: c.a(55) },
          { k: 'rect', x: aw - 9, y: 2.5, w: 7, h: 7, rot: 45, fill: 'transparent', stroke: c.a(80), sw: 2 }], { anim: 'fade', hideCaptions: hc }), ad));
        xx += aw + gap;
      }
      const y0 = P.y - q.h / 2;
      if (mode === 'icon') {
        out.push(delay(box(b, `Ô ${i + 1}`, xx, y0, q.w, q.h, [{ k: 'round', x: 0, y: 0, w: q.w, h: q.h, r: fs * .7, fill: c.card, stroke: c.line, sw: 1 }], { anim: 'pop', hideCaptions: hc }), at(i)));
        out.push(delay({ ...b, type: 'icon', icon: String(q.icon || 'doc'), x: r1(xx + q.w / 2), y: r1(P.y), size: q.z, color: c.gold, anim: 'pop', hideCaptions: hc }, at(i)));
      } else {
        const flow = mode === 'flow', tx = q.padX + (q.iz ? q.iz + fs * .4 : 0);
        out.push(delay(box(b, String(q.o.text ?? `Chip ${i + 1}`), xx, y0, q.w, q.h, [
          flow ? { k: 'pill', x: 0, y: 0, w: q.w, h: q.h, fill: c.a(10), stroke: c.gold, sw: 1.5 } : { k: 'round', x: 0, y: 0, w: q.w, h: q.h, r: fs * .7, fill: c.card, stroke: c.line, sw: 1 },
          { k: 'text', x: tx, y: 0, w: q.w - tx - q.padX * .5, h: q.h, text: '{text}', font: c.fontC, size: fs, weight: flow ? 800 : 600, color: flow ? c.bright : c.white, align: 'left', lh: 1.3 }],
        { text: q.txt, anim: 'pop', hideCaptions: hc }), at(i)));
        if (q.iz) out.push(delay({ ...b, type: 'icon', icon: String(q.o.icon), x: r1(xx + q.padX + q.iz / 2), y: r1(P.y), size: q.iz, color: c.gold, anim: 'pop', hideCaptions: hc }, at(i)));
      }
      xx += q.w + gap;
    });
    return { elements: out, missing: ['bề rộng chip đo xấp xỉ', ...(mode === 'q' ? ["'?' cùng màu chữ, không vàng"] : [])] };
  }

  // Lockup: dòng 1 vàng in hoa giãn, dòng 2 trắng, dòng 3 vàng lớn phát sáng, gạch vàng kéo dài (grow_x); vào lần lượt theo stagger.
  function podcast_lockup(s, ctx) {
    const c = pal(s, ctx), b = base(s, ctx, 'Lockup chương trình'), hc = s.hideCaptions ?? true, d = s.stagger ?? .25, out = [];
    const fs = s.size || 56, P = XY(s, ctx, 210, 270), s1 = fs * .357, s3 = fs * 1.107, rule = s.rule || 210;
    const h1 = s.l1 ? s1 * 1.3 : 0, h2 = fs * 1.1, h3 = s3 * 1.05, H = h1 + fs * .1 + h2 + h3 + fs * .18 + 5;
    let y = P.y - H / 2;
    if (s.l1) {
      const l1 = String(s.l1).toUpperCase(), w = len(l1) * s1 * (EM + .3) + 8;
      out.push(box(b, 'Dòng 1', P.x - w / 2, y, w, h1, [{ k: 'text', x: 0, y: 0, w, h: h1, text: '{text}', font: c.fontC, size: r1(s1), weight: 800, color: c.gold, ls: r1(s1 * .3), lh: 1.3 }],
        { text: l1, anim: 'slide_u', hideCaptions: hc }));
    }
    y += h1 + fs * .1;
    if (s.l2) out.push(text(b, delay({ text: String(s.l2), x: r1(P.x), y: r1(y + h2 / 2), size: fs, lh: 1.1, weight: 800, style: 'dark', color: c.white, font: c.font, anim: 'slide_u' }, d), hc));
    y += h2;
    if (s.l3) out.push(text(b, delay({ text: String(s.l3), x: r1(P.x), y: r1(y + h3 / 2), size: r1(s3), lh: 1.05, weight: 800, style: 'dark', color: c.gold, font: c.font, anim: 'slide_u' }, 2 * d), hc));
    y += h3 + fs * .18;
    out.push(delay(box(b, 'Gạch vàng', P.x - rule / 2, y, rule, 5, [{ k: 'round', x: 0, y: 0, w: rule, h: 5, r: 3, fill: c.gold, shadow: { x: 0, y: 0, blur: 26, color: c.a(60) }, in: 'grow_x', dur: .45 }], { anim: 'fade', hideCaptions: hc }), 3 * d));
    return { elements: out, missing: ['quầng vàng quanh dòng 3', 'gạch vàng mọc từ giữa thay bằng từ trái', 'giãn chữ dòng 2'] };
  }

  // Chữ lớn: dòng dẫn vàng in hoa giãn, chữ vàng rất lớn phát sáng (nảy), dòng phụ trắng (|…| vàng → cả dòng trắng).
  function podcast_bigtype(s, ctx) {
    const c = pal(s, ctx), b = base(s, ctx, s.big ? `Chữ lớn ${s.big}` : 'Chữ lớn'), hc = s.hideCaptions ?? true, out = [];
    const fs = s.size || 96, P = XY(s, ctx, 210, 270), sk = fs * 19 / 96, ss = fs * 26 / 96;
    const hk = s.kicker ? sk * 1.3 : 0, mk = s.kicker ? sk * .2 : 0, hs = s.sub ? ss * 1.3 + ss * .3 : 0, H = hk + mk + fs + hs;
    let y = P.y - H / 2;
    if (s.kicker) {
      const kt = String(s.kicker).toUpperCase(), w = len(kt) * sk * (EM + .24) + 8;
      out.push(box(b, 'Dòng dẫn', P.x - w / 2, y, w, sk * 1.3, [{ k: 'text', x: 0, y: 0, w, h: sk * 1.3, text: '{text}', font: c.fontC, size: r1(sk), weight: 800, color: c.gold, ls: r1(sk * .24), lh: 1.3 }],
        { text: kt, anim: 'slide_u', hideCaptions: hc }));
    }
    y += hk + mk;
    out.push(text(b, delay({ text: String(s.big ?? ''), x: r1(P.x), y: r1(y + fs / 2), size: fs, lh: 1, weight: 800, style: 'dark', color: c.gold, font: c.font, anim: 'pop' }, .08), hc));
    y += fs;
    const sub = String(s.sub || '').replace(/\|/g, '');
    if (sub) out.push(text(b, { text: sub, x: r1(P.x), y: r1(y + ss * .3 + ss * .65), size: r1(ss), lh: 1.3, weight: 600, style: 'dark', color: rgba(c.white, .92), font: c.font, anim: 'slide_u' }, hc));
    return { elements: out, missing: ['quầng vàng quanh chữ lớn', 'từ |nhấn| trong dòng phụ không đổi màu vàng'] };
  }

  // Hiểu lầm: thẻ tối viền mảnh + ✕ đỏ + chữ; gạch đỏ chạy qua lúc strike (celem lớp grow_x có delay).
  function podcast_myth(s, ctx) {
    const c = pal(s, ctx), b = base(s, ctx, 'Hiểu lầm'), hc = s.hideCaptions ?? false, out = [];
    const fs = s.size || 24, P = XY(s, ctx, 740, 360), txt = String(s.text ?? ''), st = Math.min(3, s.strike ?? 1.2);
    const tw = len(txt) * fs * .5, w = fs * .85 * 2 + fs * .9 + fs * .5 + tw, h = fs * 1.3 + fs;
    const x0 = P.x - w / 2, y0 = P.y - h / 2;
    out.push(box(b, 'Thẻ hiểu lầm', x0, y0, w, h, [{ k: 'round', x: 0, y: 0, w, h, r: fs * .67, fill: c.card, stroke: c.line, sw: 1 },
      { k: 'text', x: fs * .85, y: 0, w: fs * .9, h, text: '✕', font: c.fontC, size: fs, weight: 800, color: c.danger, in: 'fade', delay: st, dur: .45, align: 'left' },
    ], { anim: 'slide_u', hideCaptions: hc }));
    out.push(text(b, { text: txt, x: r1(x0 + fs * .85 + fs * .9 + fs * .5), y: r1(P.y), align: 'left', size: fs, lh: 1.3, weight: 600, style: 'dark', color: c.white, font: c.font, anim: 'fade' }, hc));
    // gạch đỏ đè lên chữ (celem riêng, sau chữ), chạy ra lúc strike
    out.push(delay(box(b, 'Gạch đỏ', x0 + fs * .65, P.y - 3, w - fs * 1.3, 6, [{ k: 'round', x: 0, y: 1.5, w: w - fs * 1.3, h: 3, r: 2, fill: c.danger,
      shadow: { x: 0, y: 0, blur: 14, color: 'rgba(255,77,61,.8)' }, in: 'grow_x', dur: .45 }], { anim: 'none', hideCaptions: hc }), st));
    return { elements: out, missing: ['chữ mờ đi sau khi gạch', '✕ không đẩy chữ sang phải lúc hiện'] };
  }

  // Nút CTA: viên vàng (icon + chữ) + dòng phụ; nhịp đập của nút bỏ.
  function podcast_cta(s, ctx) {
    const c = pal(s, ctx), b = base(s, ctx, 'Nút CTA'), hc = s.hideCaptions ?? false, out = [];
    const fs = s.size || 31, P = XY(s, ctx, 880, 470), txt = String(s.text || 'ĐĂNG KÝ NGAY'), ic = fs * .78;
    const bh = fs * 1.3 + fs * 1.04, tw = len(txt) * fs * EM, bw = fs * 2.6 + ic + fs * .4 + tw, ss = fs * .58, sh = s.sub ? ss * 1.3 + fs * .26 : 0, H = bh + sh;
    const top = P.y - H / 2, x0 = P.x - bw / 2;
    out.push(box(b, 'Nút CTA', x0, top, bw, bh, [{ k: 'pill', x: 0, y: 0, w: bw, h: bh, fill: c.gold, shadow: { x: 0, y: 0, blur: 48, color: c.a(42) } },
      { k: 'text', x: fs * 1.3 + ic + fs * .4, y: 0, w: tw + fs * .3, h: bh, text: '{text}', font: c.fontC, size: fs, weight: 800, color: c.on, ls: r1(fs * .02), align: 'left', lh: 1.3 }],
    { text: txt, anim: 'slide_u', hideCaptions: hc }));
    out.push(delay({ ...b, type: 'icon', icon: 'pod:' + (/^[a-z]+$/.test(s.icon || '') ? s.icon : 'link'), x: r1(x0 + fs * 1.3 + ic / 2), y: r1(top + bh / 2), size: Math.round(ic), color: c.on, sw: 2.2, anim: 'fade', hideCaptions: hc }, .05));
    if (s.sub) out.push(text(b, delay({ text: String(s.sub), x: r1(P.x), y: r1(top + bh + fs * .26 + ss * .65), size: r1(ss), lh: 1.3, weight: 500, style: 'dark', color: rgba(c.bright, .85), font: c.font, anim: 'fade' }, .1), hc));
    return { elements: out, missing: ['nút đập nhẹ (pulse) khi giữ', 'icon lạ (si:, emoji) thay bằng link'] };
  }

  X.add({ podcast_tag, podcast_chips, podcast_lockup, podcast_bigtype, podcast_myth, podcast_cta });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
