// Bộ chuyển rã module gói beatslide (beat_intro, beat_text, beat_outro; S31 M222). Nền ảnh dựng lại bằng photo + lớp tối (celem),
// chữ / nhãn / nút rã thành text + celem, vào lần lượt theo nhịp (lưới bpm hoặc s.beats; timeline.beats của nhạc không có ở đây).
// Không giữ module (C44 không cần): chớp trắng theo nhịp, nút CTA đập theo nhịp và viền tối tròn ghi vào missing.
(function (X) {
  if (!X) return;
  const { base, text, box, delay, r1, len, rgba, mix, tokC, tokF, SANS } = X.H;
  const MONT = "'Montserrat','Be Vietnam Pro',sans-serif";

  // bảng màu theo BR() của engine (timeline.brand đè mặc định)
  const pal = B => ({ aV: B.accent || '#FFD84A', pV: B.primary || '#FF5A36', dV: B.dark || '#111214',
    a: tokC(B, 'accent', '#FFD84A'), l: tokC(B, 'light', '#FFFFFF'), d: tokC(B, 'dark', '#111214'), p: tokC(B, 'primary', '#FF5A36'),
    disp: tokF(B, 'disp', MONT), font: tokF(B, 'font', SANS), dispC: B.disp && B.disp !== 'var(--disp)' ? '@disp' : 'Montserrat',
    fontC: B.font && B.font !== 'var(--sans)' ? '@font' : 'Be Vietnam Pro' });

  // độ rộng xấp xỉ (em) của Montserrat đậm chữ hoa / Be Vietnam Pro
  const NAR = { I: .32, J: .58, L: .6, T: .64, F: .62, E: .64, S: .64, P: .68, M: .93, W: 1.04, O: .8, Q: .8, C: .74, G: .78, D: .78, N: .8, H: .8, U: .78, ' ': .26 };
  const base0 = ch => ch.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/Đ/g, 'D');
  const wM = (t, fs, ls = 0) => [...String(t).toUpperCase()].reduce((a, ch) => a + ((NAR[base0(ch)] ?? (/[0-9]/.test(ch) ? .66 : /[.,:;!'|-]/.test(ch) ? .3 : .72)) + (/[^\x00-\x7f]/.test(ch) ? .1 : 0) + ls) * fs, 0); // chữ có dấu rộng hơn ~.1em (đo khung)
  const wS = (t, fs, em = .55) => len(t) * fs * em;

  // nhịp tuyệt đối: s.beats, không thì lưới bpm từ t0 + offset (như beatsOf khi không có timeline.beats)
  function beats(s) {
    if (Array.isArray(s.beats) && s.beats.length) return s.beats;
    const per = 60 / (s.bpm || 120), out = [];
    for (let t = (+s.t0 || 0) + (s.offset || 0); t < (s.t1 ?? 60) + 2; t += per) out.push(+t.toFixed(4));
    return out;
  }
  const beatsIn = (bs, a, b, n = 1) => bs.filter(x => x >= a - 1e-6 && x < b).filter((_, i) => i % n === 0);

  // '*nhấn*' → đoạn [{t, acc}] theo từ (giữ cờ nhấn từng từ)
  const starWords = t => { const out = []; String(t).split(/(\*[^*]+\*)/).forEach(p => { const acc = /^\*.*\*$/.test(p); for (const w of p.replace(/^\*|\*$/g, '').split(/\s+/).filter(Boolean)) out.push({ w, acc }); }); return out; };
  // một dòng nhiều màu: các đoạn liền màu thành text căn trái, cả dòng căn giữa quanh cx
  function starLine(b, words, cx, cy, fs, mk) {
    const sp = wM(' ', fs), segs = [];
    for (const q of words) { const L = segs[segs.length - 1]; if (L && L.acc === q.acc) L.t += ' ' + q.w; else segs.push({ t: q.w, acc: q.acc }); }
    const ws = segs.map(g => wM(g.t, fs, -.01)), tot = ws.reduce((a, v) => a + v, 0) + sp * (segs.length - 1);
    let xx = cx - tot / 2;
    return segs.map((g, i) => { const e = mk(g, r1(xx), r1(cy)); xx += ws[i] + sp; return e; });
  }
  // gói từ thành dòng theo maxW (ước lượng)
  function wrap(words, fs, maxW) {
    const lines = [[]]; let w = 0;
    for (const q of words) { const ww = wM(q.w, fs, -.01), add = (lines[lines.length - 1].length ? wM(' ', fs) : 0) + ww;
      if (w + add > maxW && lines[lines.length - 1].length) { lines.push([q]); w = ww; } else { lines[lines.length - 1].push(q); w += add; } }
    return lines;
  }

  // nền ảnh tối (brightness → lớp đen) hoặc nền màu thương hiệu
  function backdrop(s, b, ctx, P, dim, cy) {
    const W = ctx.W, H = ctx.H, out = [];
    if (s.image) out.push({ ...b, type: 'photo', mode: 'full', src: String(s.image), kb: .12, fade: .01 });
    const L = s.image ? [{ k: 'rect', x: 0, y: 0, w: W, h: H, fill: `rgba(0,0,0,${r1((1 - dim) * 100) / 100})` }]
      // tâm sáng màu primary ở 35 % chiều cao, tối dần ra màu dark (xấp xỉ radial-gradient bằng dải tuyến tính)
      : [{ k: 'rect', x: 0, y: 0, w: W, h: H * cy + 1, fill: { from: mix(P.pV, P.dV, .62), to: P.pV, angle: 180 } },
        { k: 'rect', x: 0, y: H * cy, w: W, h: H * (1 - cy), fill: { from: P.pV, to: P.dV, angle: 180 } },
        { k: 'rect', x: 0, y: 0, w: W * .5, h: H, fill: { from: rgba(P.dV, .6), to: rgba(P.dV, 0), angle: 90 } },
        { k: 'rect', x: W * .5, y: 0, w: W * .5, h: H, fill: { from: rgba(P.dV, 0), to: rgba(P.dV, .6), angle: 90 } }];
    L.push({ k: 'rect', x: 0, y: 0, w: W, h: H * .28, fill: { from: 'rgba(0,0,0,.35)', to: 'rgba(0,0,0,0)', angle: 180 } },
      { k: 'rect', x: 0, y: H * .72, w: W, h: H * .28, fill: { from: 'rgba(0,0,0,0)', to: 'rgba(0,0,0,.35)', angle: 180 } });
    out.push(box(b, s.image ? 'Lớp tối' : 'Nền', 0, 0, W, H, L, { anim: 'none' }));
    return out;
  }
  // chữ căn trái một đoạn (nhấn = màu accent)
  const seg = (b, P, fs, lh, d, anim, hc) => (g, x, y) => text(b, delay({ text: g.t, x, y, align: 'left', size: r1(fs), lh, weight: 900, upper: true, style: 'dark', color: g.acc ? P.a : P.l, font: P.disp, anim }, d), hc);

  // Mở đầu: nền ảnh tối, nhãn tag (viên thuốc), tiêu đề (nhấn *từ*), dòng phụ, vạch accent — vào ở nhịp 1, 2, 3.
  function beat_intro(s, ctx) {
    const B = ctx.brand || {}, P = pal(B), b = base(s, ctx, 'Mở đầu theo nhịp'), W = ctx.W, V = ctx.H > W, hc = s.hideCaptions ?? true;
    const bs = beatsIn(beats(s), b.t0 - .02, b.t1 + 1), at = k => bs[k] ?? (b.t0 + k * .45), d = k => Math.max(0, at(k) - b.t0);
    const sz = (s.size || 60) / 60, x = s.x ?? W / 2, y = s.y ?? (V ? 600 : ctx.H / 2);
    const title = s.title || 'Bộ sưu tập *mới*', words = starWords(title), tsz = Math.round(Math.min(92 * sz, (W * .88) / Math.max(4, len(title.replace(/\*/g, '')) * .6)));
    const tl = wrap(words, tsz, W - 60), tH = tl.length * tsz;
    const tag = s.tag !== false ? String(s.tag || 'GIỚI THIỆU') : '', gs = 26 * sz, gw = 44 * sz + wM(tag, gs, .14), gh = 16 * sz + gs * 1.22;
    const tagH = tag ? gh + 2 : 0, subH = s.sub ? 16 * sz + 28 * sz * 1.3 : 0, H0 = tagH + 18 * sz + tH + subH + 22 * sz + 5;
    let yy = y - H0 / 2; const out = backdrop(s, b, ctx, P, .5, .35);
    if (tag) { out.push(delay(box(b, 'Nhãn', x - gw / 2, yy, gw, gh, [{ k: 'pill', x: 0, y: 0, w: gw, h: gh, fill: P.a },
      { k: 'text', x: 0, y: 0, w: gw, h: gh, text: '{text}', font: P.dispC, size: gs, weight: 800, color: P.d, ls: gs * .14, lh: 1.22, upper: true }], { text: tag, anim: 'slide_u', hideCaptions: hc }), d(1))); yy += tagH; }
    yy += 18 * sz;
    tl.forEach((ln, i) => out.push(...starLine(b, ln, x, yy + (i + .5) * tsz, tsz, seg(b, P, tsz, 1, d(2), 'blur_zoom', hc)))); yy += tH;
    if (s.sub) { yy += 16 * sz; out.push(text(b, delay({ text: String(s.sub), x, y: r1(yy + 28 * sz * 1.3 / 2), size: r1(28 * sz), lh: 1.3, weight: 600, style: 'dark', color: P.l, font: P.font, anim: 'slide_u' }, d(3)), hc)); yy += 28 * sz * 1.3; }
    yy += 22 * sz;
    out.push(delay(box(b, 'Vạch', x - 80 * sz, yy, 160 * sz, 5, [{ k: 'round', x: 0, y: 0, w: 160 * sz, h: 5, r: 3, fill: P.a, in: 'grow_x', dur: .5 }], { anim: 'none' }), d(2)));
    return { elements: out, missing: ['chớp trắng mỗi nhịp', 'tiêu đề đập nhẹ theo nhịp', 'viền tối tròn thay bằng dải tối trên / dưới', 'Ken Burns lệch nhẹ', 'nhịp theo timeline.beats của nhạc (dùng lưới bpm)'] };
  }

  // Chữ theo nhịp: mỗi từ một chữ hiện từ nhịp của nó tới nhịp kế (single) hoặc tới hết cảnh (stack, xếp dọc).
  function beat_text(s, ctx) {
    const B = ctx.brand || {}, P = pal(B), W = ctx.W, V = ctx.H > W, hc = s.hideCaptions ?? true;
    const words = (s.words || String(s.text || 'BEAT DROP').split(/\s+/)).map(String), b = base(s, ctx, 'Chữ theo nhịp');
    const bs = beatsIn(beats(s), b.t0 + (s.delay || 0) - .02, b.t1, s.every || 1).slice(0, words.length);
    const size = s.size || (V ? 118 : 104), x = s.x ?? W / 2, y = s.y ?? (V ? 560 : ctx.H / 2), cols = s.colors || [P.l, P.a, P.l, P.p];
    const fit = w => Math.min(size, (W * .86) / Math.max(1, w.replace(/\*/g, '').length * .66)), stack = (s.mode || 'single') === 'stack';
    const fss = words.slice(0, bs.length).map(w => fit(w) * (stack ? .72 : 1)), totH = fss.reduce((a, f) => a + f * .95 + 6, -6);
    const out = []; let yy = y - totH / 2;
    bs.forEach((t0, k) => {
      const w = words[k], acc = /^\*.*\*$/.test(w), txt = w.replace(/^\*|\*$/g, ''), fs = fss[k];
      const t1 = stack ? b.t1 : (bs[k + 1] ?? b.t1), bb = { ...b, t0: r1(Math.max(b.t0, t0) * 1000) / 1000, t1: r1(Math.min(b.t1, t1) * 1000) / 1000 };
      if (!stack && k < bs.length - 1) delete bb.keep;
      if (bb.t1 - bb.t0 < .02) return;
      const cy = stack ? yy + fs * .95 / 2 : y, col = acc ? P.a : cols[k % cols.length];
      if (s.box) {
        const tw = wM(txt, fs, -.01), bw = tw + 72, bh = fs * .95 + 48;
        out.push(box(bb, `Chữ ${txt}`, x - bw / 2, cy - bh / 2, bw, bh, [{ k: 'round', x: 0, y: 0, w: bw, h: bh, r: 24, fill: 'rgba(0,0,0,.45)' },
          { k: 'text', x: 0, y: 0, w: bw, h: bh, text: '{text}', font: P.dispC, size: fs, weight: 900, color: col, lh: .95, ls: -fs * .01, upper: s.upper !== false, shadow: { x: 0, y: 6, blur: 30, color: 'rgba(0,0,0,.55)' } }], { text: txt, anim: 'pop', hideCaptions: hc }));
      } else out.push(text(bb, { text: txt, x, y: r1(cy), size: r1(fs), lh: .95, weight: 900, upper: s.upper !== false, style: 'dark', color: col, font: s.font ? String(s.font).replace(/"/g, "'") : P.disp, anim: 'blur_zoom' }, hc));
      yy += fs * .95 + 6;
    });
    if (!out.length) out.push(text(b, { text: words.join(' ').replace(/\*/g, ''), x, y, size: r1(fit(words.join(' '))), lh: .95, weight: 900, upper: true, style: 'dark', color: P.l, font: P.disp, anim: 'blur_zoom' }, hc));
    return { elements: out, missing: ['từ đập nhẹ theo nhịp', 'bóng mờ quanh chữ', stack ? 'cột chữ không căn giữa lại khi thêm từ' : '', 'nhịp theo timeline.beats của nhạc (dùng lưới bpm)'].filter(Boolean) };
  }

  // Kết: nền ảnh tối, tên (nhấn *từ*, xuống dòng), dòng phụ, các dòng liên hệ (viên thuốc), nút CTA — vào ở nhịp 1, 2, 3.
  function beat_outro(s, ctx) {
    const B = ctx.brand || {}, P = pal(B), b = base(s, ctx, 'Kết theo nhịp'), W = ctx.W, V = ctx.H > W, hc = s.hideCaptions ?? true;
    const bs = beatsIn(beats(s), b.t0 - .02, b.t1 + 1), at = k => bs[k] ?? (b.t0 + k * .45), d = k => Math.max(0, at(k) - b.t0);
    const sz = (s.size || 60) / 60, x = s.x ?? W / 2, y = s.y ?? (V ? 620 : ctx.H / 2), cw = W - 80;
    const name = String(s.name ?? (B.name || 'Liên hệ ngay')), nfs = 64 * sz, nl = wrap(starWords(name), nfs, cw), nH = nl.length * nfs * 1.02;
    const rows = [['📞', s.phone ?? B.phone], ['🌐', s.website ?? B.website], ['@', s.handle ?? B.handle]].filter(r => r[1]).map(r => [r[0], String(r[1])]);
    const rf = 30 * sz, rh = 22 + rf * 1.3, gap = 12 * sz, rowsH = rows.length ? rows.length * rh + (rows.length - 1) * gap : 0;
    const cta = s.cta !== false ? String(s.cta || 'Nhắn tin ngay') : '', cf = 32 * sz, ch = 32 + cf * 1.22, cwid = 92 + wM(cta, cf, .04);
    const subH = s.sub ? 10 + 26 * sz * 1.3 : 0, H0 = 22 * sz + nH + subH + 26 * sz + rowsH + (cta ? 30 * sz + ch : 0);
    let yy = y - H0 / 2 + 22 * sz; const out = backdrop(s, b, ctx, P, .42, .4);
    nl.forEach((ln, i) => out.push(...starLine(b, ln, x, yy + (i + .5) * nfs * 1.02, nfs, seg(b, P, nfs, 1.02, d(1), 'pop', hc)))); yy += nH;
    if (s.sub) { yy += 10; out.push(text(b, delay({ text: String(s.sub), x, y: r1(yy + 26 * sz * 1.3 / 2), size: r1(26 * sz), lh: 1.3, weight: 600, style: 'dark', color: P.l, font: P.font, anim: 'fade' }, d(1)), hc)); yy += 26 * sz * 1.3; }
    yy += 26 * sz;
    rows.forEach(([ic, val], k) => {
      const iw = ic === '@' ? rf * .9 : rf * 1.2, tw = wS(val, rf, .57), w = 54 + iw + 14 + tw;
      out.push(delay(box(b, `Liên hệ ${k + 1}`, x - w / 2, yy, w, rh, [{ k: 'pill', x: 0, y: 0, w, h: rh, fill: 'rgba(0,0,0,.35)', stroke: 'rgba(255,255,255,.18)', sw: 1 },
        { k: 'text', x: 27, y: 0, w: iw, h: rh, text: ic, font: P.fontC, size: rf, weight: 900, color: P.a, lh: 1.3 },
        { k: 'text', x: 27 + iw + 14, y: 0, w: tw + 4, h: rh, text: '{text}', font: P.fontC, size: rf, weight: 700, color: P.l, lh: 1.3, align: 'left' }], { text: val, anim: 'pop', hideCaptions: hc }), d(2) + k * .1));
      yy += rh + gap;
    });
    if (rows.length) yy -= gap;
    if (cta) {
      yy += 30 * sz;
      out.push(delay(box(b, 'Nút CTA', x - cwid / 2, yy, cwid, ch, [{ k: 'pill', x: 0, y: 0, w: cwid, h: ch, fill: P.a, shadow: { x: 0, y: 0, blur: 24, color: rgba(P.aV, .6) } },
        { k: 'text', x: 0, y: 0, w: cwid, h: ch, text: '{text}', font: P.dispC, size: cf, weight: 900, color: P.d, ls: cf * .04, lh: 1.22, upper: true }], { text: cta, anim: 'pop', hideCaptions: hc }), d(3)));
    }
    return { elements: out, missing: ['nút CTA đập + sáng theo nhịp', 'nền mờ blur(2px)', 'viền tối thay bằng dải tối trên / dưới', 'số dòng tên đo xấp xỉ', 'nhịp theo timeline.beats của nhạc (dùng lưới bpm)'] };
  }

  X.add({ beat_intro, beat_text, beat_outro });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
