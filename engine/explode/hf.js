// Bộ chuyển khối HyperFrames (scene 'hf', khoá 'hf:<block>', S31 M222): headline-slam, titlecard-lockup, count-up, success-check,
// social-proof-card, lower-third-bild, typed-prompt, store-badge-lockup, cta-close, logo-brand-close. Toạ độ theo khung khối 1920×1080
// (engine/hf.js place(): 'full' vừa khung, 'over' theo box); chữ (vars) rã thành text element, nền / thẻ / nút dựng lại bằng celem.
// C44 không dùng được cho khối HF: iframe của khối nằm ở lớp #hfl TRÊN #stage nên mọi element cùng nhóm bị khối che → dựng lại hết,
// không giữ khối; phần không dựng được (gradient tròn, glyph icon, hoạt ảnh từng ký tự) ghi vào missing.
(function (X) {
  if (!X) return;
  const { base, text, box, delay, r1, len, mix } = X.H;
  const INTER = 'Inter,system-ui,sans-serif', MONO = "ui-monospace,'SF Mono',Menlo,Consolas,monospace";
  const GEO = "Georgia,'Times New Roman',serif", IOWAN = "'Iowan Old Style','Palatino Linotype',Palatino,Georgia,serif";
  // chữ mặc định tiếng Việt của khối (engine/hf/vi.js), vars của scene thắng
  const VI = {
    'headline-slam': { text: 'Giảm giá sốc hôm nay', accent_word_index: 2 },
    'titlecard-lockup': { wordmark: 'THƯƠNG HIỆU', label: 'GIẢI PHÁP CHO DOANH NGHIỆP', kicker: 'GIỚI THIỆU' },
    'count-up': { start: 0, end: 120, suffix: '%', prefix: '+' },
    'social-proof-card': { brand: 'Thương hiệu', proof: '12.000+ khách hàng', cta: 'Dùng thử miễn phí', f1: 'Nhanh|giao trong 2h', f2: 'Chuẩn|chính hãng', f3: 'Yên tâm|đổi trả 30 ngày' },
    'typed-prompt': { text: 'Viết kịch bản video bán hàng 30 giây' },
    'store-badge-lockup': { headline: 'Tải ứng dụng ngay' },
    'cta-close': { action_line: 'Đặt hàng ngay', button_label: 'Mua ngay' },
    'logo-brand-close': { wordmark: 'THƯƠNG HIỆU', tagline: 'Chất lượng tạo niềm tin', url: 'thuonghieu.vn' },
    'lower-third-bild': { TXT_MAIN_1_Line: 'TIN NÓNG', TXT_SUB: 'Khai trương chi nhánh mới' },
  };
  const varsOf = s => ({ ...(VI[s.block] || {}), ...(s.vars || {}) });
  const str = (v, d) => (v == null ? d : String(v).trim().replace(/\s+/g, ' '));
  // màu nhấn của bản demo (data-variable-values: violet); vars.accent đổi theo bảng của khối
  const ACC = { green: '#71F5A7', blue: '#61A8FF', violet: '#B895FF' };

  // đặt khối như engine/hf.js place(): G.X / G.Y đổi px khối → px thiết kế, G.S đổi cỡ
  function place(s, ctx, bx = [0, 0, 1920, 1080], layer = 'full') {
    const W = ctx.W, H = ctx.H, nat = Math.min(W / 1920, H / 1080);
    let k, x, y;
    if (layer === 'full') {
      k = (s.fit === 'cover' ? Math.max(W / 1920, H / 1080) : nat) * (s.size ?? 100) / 100; x = s.x ?? W / 2; y = s.y ?? H / 2;
      bx = [0, 0, 1920, 1080];
    } else {
      const boost = Math.min(2.2, Math.max(1, (1920 / 1080) / (W / H) * .7));
      k = Math.min(nat * boost, W * .94 / bx[2], H * .9 / bx[3]) * (s.size ?? 100) / 100;
      const cx = boost > 1 ? W / 2 : (bx[0] + bx[2] / 2) * nat + (W - 1920 * nat) / 2, cy = (bx[1] + bx[3] / 2) / 1080 * H, half = bx[3] * k / 2;
      x = s.x ?? cx; y = s.y ?? Math.min(Math.max(cy, half + 20), H - half - 20);
    }
    const L = x - bx[2] * k / 2, T = y - bx[3] * k / 2;
    return { k, S: v => v * k, X: v => L + (v - bx[0]) * k, Y: v => T + (v - bx[1]) * k };
  }
  // độ rộng xấp xỉ (em) theo loại ký tự
  const ew = (t, up = .72, lo = .56, nar = .3, sp = .28) => [...String(t)].reduce((a, c) => a + (/\s/.test(c) ? sp : /[.,:;!'|ijlI]/.test(c) ? nar
    : /[ftr]/.test(c) ? nar + .08 : /[mwMW@]/.test(c) ? .92 : /\d/.test(c) ? .6 : c !== c.toLowerCase() ? up : lo), 0);
  const T = (b, o, d, hc) => text(b, delay({ lh: 1.2, weight: 600, font: INTER, anim: 'fade', ...o }, d), hc);
  // nền phủ cả khung khối: màu phẳng (màu trung bình của gradient tròn; hình tròn mờ làm vầng sáng lộ mép nên bỏ)
  const bgBox = (b, G, name, fill) => box(b, name, G.X(0), G.Y(0), G.S(1920), G.S(1080), [{ k: 'rect', x: 0, y: 0, w: G.S(1920), h: G.S(1080), fill }], { anim: 'fade' });

  // Tiêu đề đập: nền tối (celem); chữ rã thành đoạn trước / từ nhấn / đoạn sau, cỡ theo công thức đếm ký tự của khối.
  function hf_headline_slam(s, ctx) {
    const V = varsOf(s), G = place(s, ctx), b = base(s, ctx, 'Tiêu đề đập'), hc = s.hideCaptions ?? false;
    const t = String(V.text ?? 'Ship it today'), words = t.trim() ? t.trim().split(/\s+/) : [], ai = Math.trunc(+V.accent_word_index);
    const cq = t.length * 10.5 * .62 > 56 ? Math.max(3.5, 56 / (t.length * .62)) : 10.5, fs = cq * 19.2, gap = 38.4;
    // vị trí đoạn tính theo độ rộng text element (giãn chữ -.01em, khoảng trắng ~.26em) để các đoạn không chồng nhau
    const sW = q => ew(q, .72, .6, .3, .26) * fs - .01 * fs * len(q), segOf = ([a, z]) => words.slice(a, z).join(' ');
    const out = [bgBox(b, G, 'Nền tiêu đề', '#101216')], acc = ACC[V.accent] || ACC.violet;
    const segs = ai >= 0 && ai < words.length ? [[0, ai], [ai, ai + 1], [ai + 1, words.length]].filter(([a, z]) => z > a) : [[0, words.length]];
    const tot = segs.reduce((q, g) => q + sW(segOf(g)), 0) + gap * (segs.length - 1);
    let x0 = 960 - tot / 2;
    for (const g of segs) {
      const w = sW(segOf(g));
      out.push(T(b, { text: segOf(g), x: r1(G.X(x0 + w / 2)), y: r1(G.Y(540)), size: r1(G.S(fs)), lh: .88, weight: 900, color: g[0] === ai ? acc : '#F7F8FA', anim: 'pop' }, .05, hc));
      x0 += w + gap;
    }
    return { elements: out, missing: ['nền gradient tròn thành nền phẳng', 'rung khung khi đập', 'bóng chữ và giãn chữ âm của tiêu đề'] };
  }

  // Thẻ tiêu đề: nền sáng + vạch kẻ (celem); kicker, wordmark, nhãn rã thành chữ theo cột căn giữa của khối.
  function hf_titlecard_lockup(s, ctx) {
    const V = varsOf(s), G = place(s, ctx), b = base(s, ctx, 'Thẻ tiêu đề'), hc = s.hideCaptions ?? false;
    const wm = str(V.wordmark, 'HYPERFRAMES'), lab = str(V.label, 'WRITE HTML. RENDER VIDEO.'), kick = str(V.kicker, 'INTRODUCING');
    const fs = Math.min(Math.min(12, 84 / (Math.max(1, len(wm)) * .78)) * 19.2, 22 * 10.8), rule = V.rule !== 'hide';
    const tot = 28.08 + 37 + fs + (rule ? 80 : 37) + 33.26; let y = 540 - tot / 2;
    const out = [bgBox(b, G, 'Nền thẻ tiêu đề', '#F6F7FA')], ink = '#696B6F';
    if (kick) out.push(T(b, { text: kick, x: r1(G.X(960)), y: r1(G.Y(y + 14)), size: r1(G.S(28.08)), lh: 1, upper: true, color: ink, font: MONO }, .1, hc));
    y += 28.08 + 37;
    if (wm) out.push(T(b, { text: wm, x: r1(G.X(960)), y: r1(G.Y(y + fs / 2)), size: r1(G.S(fs)), lh: 1, color: '#14161B', anim: 'slide_u' }, .3, hc));
    if (rule) out.push(delay(box(b, 'Vạch kẻ', G.X(960 - 326.4), G.Y(y + fs + 43), G.S(652.8), Math.max(1, G.S(2)), [{ k: 'rect', x: 0, y: 0, w: G.S(652.8), h: Math.max(1, G.S(2)),
      fill: mix(ACC[V.accent] || ACC.violet, '#14161B', .4), opacity: .62 }], { anim: 'wipe' }), .5));
    y += fs + (rule ? 80 : 37);
    if (lab) out.push(T(b, { text: lab, x: r1(G.X(960)), y: r1(G.Y(y + 16.6)), size: r1(G.S(23.76)), lh: 1.4, upper: true, color: ink, font: MONO }, .7, hc));
    return { elements: out, missing: ['nền gradient sáng thành nền phẳng', 'giãn chữ rộng (letter-spacing) của kicker / nhãn'] };
  }

  // Đếm số: nền tối dựng bằng celem; tiền tố, số (đếm lên), hậu tố rã thành chữ.
  function hf_count_up(s, ctx) {
    const V = varsOf(s), G = place(s, ctx), b = base(s, ctx, 'Đếm số'), hc = s.hideCaptions ?? false;
    const pre = String(V.prefix ?? ''), suf = String(V.suffix ?? '%'), end = String(V.end ?? 100);
    const fs = Math.min(Math.min(20, 150 / Math.max(1, len(pre + end + suf))) * 19.2, 34 * 10.8), afs = fs * .55, g = .076 * fs;
    const aw = t => [...t].reduce((a, c) => a + (/[%@#&]/.test(c) ? .82 : /[+\-−$€]/.test(c) ? .67 : ew(c, .7, .55)), 0) * afs;
    const pw = pre ? aw(pre) : 0, sw = suf ? aw(suf) : 0, vw = len(end) * .51 * fs, tot = pw + vw + sw + (pre ? g : 0) + (suf ? g : 0);
    const acc = { green: '#71F5A7', blue: '#61A8FF', violet: '#C5A3FF' }[V.accent] || '#C5A3FF', af = mix(acc, '#FFFFFF', .2);
    const out = [bgBox(b, G, 'Nền đếm số', '#0B0C0E')];
    let x = 960 - tot / 2;
    if (pre) { out.push(T(b, { text: pre, x: r1(G.X(x + pw / 2)), y: r1(G.Y(531)), size: r1(G.S(afs)), lh: 1, color: af }, .15, hc)); x += pw + g; }
    out.push(T(b, { text: end, x: r1(G.X(x + vw / 2)), y: r1(G.Y(535.5)), size: r1(G.S(fs)), lh: 1, color: acc, count: 1.2 }, .15, hc));
    x += vw + g;
    if (suf) out.push(T(b, { text: suf, x: r1(G.X(x + sw / 2)), y: r1(G.Y(604)), size: r1(G.S(afs)), lh: 1, color: af }, .15, hc));
    return { elements: out, missing: ['nền gradient tím mờ thành nền phẳng', 'định dạng số của khối (formatValue) và giãn chữ âm', 'ánh sáng (glow) của số'] };
  }

  // Dấu tích thành công (không có chữ): nền sáng, đĩa màu, vòng mờ dựng bằng celem; dấu tích là icon 'check'.
  function hf_success_check(s, ctx) {
    const V = varsOf(s), G = place(s, ctx), b = base(s, ctx, 'Dấu tích');
    const [ink, disc] = { blue: ['#2563EB', '#DBEAFE'], violet: ['#7C3AED', '#EDE9FE'], amber: ['#D97706', '#FEF3C7'] }[V.tint] || ['#16A34A', '#DCFCE7'];
    const m = { small: .75, large: 1.3 }[V.size] || 1, d = 82 * m, r = 54 * m;
    const out = [bgBox(b, G, 'Nền dấu tích', '#F7F7F8')];
    out.push(delay(box(b, 'Đĩa dấu tích', G.X(960 - d / 2), G.Y(540 - d / 2), G.S(d), G.S(d), [
      { k: 'round', x: 0, y: 0, w: G.S(d), h: G.S(d), r: G.S(d / 2), fill: disc, shadow: { x: 0, y: G.S(24), blur: G.S(80), color: 'rgba(22,163,74,.18)' } },
      { k: 'round', x: G.S((d - r) / 2), y: G.S((d - r) / 2), w: G.S(r), h: G.S(r), r: G.S(r / 2), fill: 'rgba(0,0,0,0)', stroke: ink, sw: G.S(5), opacity: .28 }], { anim: 'pop' }), .1));
    out.push(delay({ ...b, type: 'icon', icon: 'check', x: r1(G.X(960.5)), y: r1(G.Y(540.5)), size: Math.max(8, Math.round(G.S(37.5 * m))), color: ink, sw: 3.2, anim: 'pop' }, .35));
    return { elements: out, missing: ['vòng xoay / gợn của dấu tích', 'cỡ small / large xấp xỉ'] };
  }

  // Thẻ chứng thực: nền, khung điện thoại, màn kem, ba đĩa icon dựng bằng celem; thương hiệu, sao, số khách, nhãn tính năng (f1–f3,
  // 'đầu|phụ' hai dòng), CTA rã thành chữ. Toạ độ đo từ khối ở khung 1920×1080 (điện thoại cố định bên trái).
  function hf_social_proof_card(s, ctx) {
    const V = varsOf(s), G = place(s, ctx), b = base(s, ctx, 'Thẻ chứng thực'), hc = s.hideCaptions ?? false;
    const cut = (v, d, n) => { const t = typeof v === 'string' ? v.trim() : ''; return (t || d).slice(0, n); };
    const out = [bgBox(b, G, 'Nền thẻ chứng thực', '#111614')];
    out.push(delay(box(b, 'Điện thoại', G.X(430), G.Y(158), G.S(438), G.S(764), [
      { k: 'round', x: 0, y: 0, w: G.S(438), h: G.S(764), r: G.S(64), fill: '#3A3D42', shadow: { x: 0, y: G.S(34), blur: G.S(80), color: 'rgba(0,0,0,.55)' } },
      { k: 'round', x: G.S(14), y: G.S(14), w: G.S(410), h: G.S(736), r: G.S(52), fill: '#F9F2E7' },
      ...[536.5, 644.5, 756.5].map(cx => ({ k: 'round', x: G.S(cx - 430 - 24.5), y: G.S(530 - 158), w: G.S(49), h: G.S(49), r: G.S(24.5), fill: '#185450' }))], { anim: 'slide_u' }), 0));
    const t = (o, d) => out.push(T(b, { lh: 1.15, font: GEO, ...o, x: r1(G.X(o.x)), y: r1(G.Y(o.y)), size: r1(G.S(o.size)) }, d, hc));
    t({ text: cut(V.brand, 'HyperFrames', 26), x: 649, y: 367.5, size: 36.9, weight: 700, color: '#17332E' }, .2);
    t({ text: '★★★★★', x: 649, y: 430, size: 27, lh: 1, color: '#F5B942', font: 'system-ui,sans-serif' }, .35);
    t({ text: cut(V.proof, '12,000+ creators', 34), x: 648.5, y: 482, size: 17.22, weight: 700, color: '#185450' }, .5);
    [[V.f1, 'Write|plain HTML', 536.5], [V.f2, 'Render|pixel-perfect', 644.5], [V.f3, 'Own|every line', 756.5]].forEach(([v, d, cx], i) => {
      const [h1, h2] = cut(v, d, 30).split('|');
      t({ text: h1, x: cx, y: 600.4, size: 13.94, weight: 400, lh: 1.35, color: '#205048' }, .65 + i * .1);
      if (h2) t({ text: h2, x: cx, y: 619.2, size: 13.94, weight: 400, lh: 1.35, color: '#205048' }, .65 + i * .1);
    });
    t({ text: cut(V.cta, 'Start rendering free', 30), x: 648.5, y: 706, size: 18.86, weight: 700, color: '#0D3B2B', anim: 'pop' }, 1);
    return { elements: out, missing: ['glyph trong ba đĩa icon (bút, tim, bảng màu)', 'chữ giới thiệu tiếng Anh của bản demo bên phải bỏ', 'nền gradient xanh thành nền phẳng'] };
  }

  // Lower third BILD: hai hộp (trắng / đỏ) có bóng lệch cứng dựng bằng celem; dòng chính và dòng phụ rã thành chữ.
  function hf_lower_third_bild(s, ctx) {
    const V = varsOf(s), G = place(s, ctx, [42, 722, 628, 244], 'over'), b = base(s, ctx, 'Lower third'), hc = s.hideCaptions ?? false;
    const main = String(V.TXT_MAIN_1_Line || 'BILD EXKLUSIV').trim().toUpperCase(), sub = String(V.TXT_SUB || 'Sonderbericht').trim().toUpperCase();
    const FONT = "'Barlow Condensed','Oswald','Be Vietnam Pro',sans-serif", out = [];
    const row = (t, fs, lh, padX, padY, top, sh, fill, ink, name, d) => {
      const w = len(t) * .45 * fs + 2 * padX, h = fs * lh + padY;
      out.push(delay(box(b, name, G.X(80), G.Y(top), G.S(w + sh), G.S(h + sh), [{ k: 'rect', x: G.S(sh), y: G.S(sh), w: G.S(w), h: G.S(h), fill: sh === 12 ? '#DD0000' : '#FFFFFF' },
        { k: 'rect', x: 0, y: 0, w: G.S(w), h: G.S(h), fill }], { anim: 'wipe' }), d));
      out.push(T(b, { text: t, x: r1(G.X(80 + padX)), y: r1(G.Y(top + h / 2 + 1)), align: 'left', size: r1(G.S(fs)), lh, weight: fs > 60 ? 800 : 700, upper: true, color: ink, font: FONT }, d + .15, hc));
    };
    if (main) row(main, 88, 1.05, 22, 18, 851 - (88 * 1.05 + 18), 12, '#FFFFFF', '#212529', 'Hộp dòng chính', 0);
    if (sub) row(sub, 48, 1.1, 18, 11, 935 - (48 * 1.1 + 11), 8, '#DD0000', '#FFFFFF', 'Hộp dòng phụ', .25);
    return { elements: out, missing: ['hoạt ảnh trượt vào / ra của hộp xấp xỉ bằng wipe', 'giãn chữ .02em và font Barlow Condensed (thiếu thì Oswald)'] };
  }

  // Gõ lệnh: nền sáng, ô nhập (celem), dấu nhắc; câu lệnh rã thành chữ gõ dần (anim type), cỡ theo công thức của khối.
  function hf_typed_prompt(s, ctx) {
    const V = varsOf(s), G = place(s, ctx), b = base(s, ctx, 'Gõ lệnh'), hc = s.hideCaptions ?? false;
    const t = V.text == null ? 'Generate a product launch video' : String(V.text), fs = Math.min(Math.max(2.2, Math.min(4.2, 118 / (len(t) + 2))) * 19.2, 9 * 10.8);
    const acc = { green: '#71F5A7', blue: '#61A8FF', violet: '#C5A3FF' }[V.accent] || '#C5A3FF', glyph = V.prompt_glyph == null ? '>' : String(V.prompt_glyph);
    const out = [bgBox(b, G, 'Nền gõ lệnh', '#F6F7FA')];
    out.push(delay(box(b, 'Ô nhập', G.X(173), G.Y(443), G.S(1574), G.S(194), [{ k: 'round', x: 0, y: 0, w: G.S(1574), h: G.S(194), r: G.S(25.92), fill: '#FBF9FF',
      stroke: 'rgba(223,228,236,.72)', sw: 1, shadow: { x: 0, y: G.S(32.4), blur: G.S(97.2), color: 'rgba(20,22,27,.06)' } }], { anim: 'pop' }), .05));
    if (glyph.trim()) out.push(T(b, { text: glyph, x: r1(G.X(249.5)), y: r1(G.Y(529.5)), size: r1(G.S(fs)), lh: 1.45, color: acc, font: MONO }, .15, hc));
    out.push(T(b, { text: t, x: r1(G.X(299)), y: r1(G.Y(529.5)), align: 'left', size: r1(G.S(fs)), lh: 1.17, weight: 500, color: '#14161B', font: MONO, anim: 'type' }, .3, hc));
    return { elements: out, missing: ['con trỏ nhấp nháy', 'nhịp gõ kiểu người / sửa chữ (correction, cues)', 'câu dài nhiều dòng: ô nhập giữ một dòng'] };
  }

  // Huy hiệu tải app: nền tối, hai huy hiệu (App Store / Google Play) dựng bằng celem; tiêu đề và chữ huy hiệu (texts 0–3) rã thành chữ.
  function hf_store_badge_lockup(s, ctx) {
    const V = varsOf(s), G = place(s, ctx), b = base(s, ctx, 'Tải app'), hc = s.hideCaptions ?? false, TX = s.texts || {};
    const t = V.headline == null ? 'Get the app' : String(V.headline), out = [bgBox(b, G, 'Nền tải app', '#0B0F19')];
    if (t.trim()) out.push(T(b, { text: t.trim(), x: r1(G.X(960)), y: r1(G.Y(386.5)), size: r1(G.S(135)), lh: 1, weight: 750, color: '#F7F9FC', anim: 'slide_u' }, .1, hc));
    const show = [V.showApple !== 'no', V.showGoogle !== 'no'], n = show.filter(Boolean).length;
    let i = 0;
    [['App Store', 'Download on the', 'A', 0], ['Google Play', 'GET IT ON', '▶', 2]].forEach(([lab, mic, mark, ti], j) => {
      if (!show[j]) return;
      const x0 = n === 2 ? (i ? 973 : 223) : 598, d = .45 + i++ * .15;
      out.push(delay(box(b, `Huy hiệu ${lab}`, G.X(x0), G.Y(529), G.S(724), G.S(232), [
        { k: 'round', x: 0, y: 0, w: G.S(724), h: G.S(232), r: G.S(103.68), fill: '#151C29', stroke: '#3B4659', sw: 1, shadow: { x: 0, y: G.S(16.2), blur: G.S(41), color: 'rgba(8,11,19,.7)' } },
        { k: 'round', x: G.S(53), y: G.S(60), w: G.S(113), h: G.S(113), r: G.S(18.66), fill: '#2A2C54', stroke: 'rgba(247,249,252,.28)', sw: 1 },
        { k: 'text', x: G.S(53), y: G.S(60), w: G.S(113), h: G.S(113), text: mark, font: 'Inter', size: G.S(mark === 'A' ? 56 : 46), weight: 800, color: '#F7F9FC', lh: 1 }], { anim: 'pop' }), d));
      out.push(T(b, { text: String(TX[ti] ?? mic), x: r1(G.X(x0 + 180)), y: r1(G.Y(610.5)), align: 'left', size: r1(G.S(28.62)), lh: 1, color: '#AAB4C5' }, d + .1, hc));
      out.push(T(b, { text: String(TX[ti + 1] ?? lab), x: r1(G.X(x0 + 180)), y: r1(G.Y(663.5)), align: 'left', size: r1(G.S(62.64)), lh: 1, weight: 720, color: '#F7F9FC' }, d + .1, hc));
    });
    return { elements: out, missing: ['logo Apple / Google Play vẽ bằng ký tự A / ▶', 'nền gradient thành nền phẳng', 'giãn chữ âm của tiêu đề'] };
  }

  // CTA kết: nền kem dựng bằng celem; dòng hành động rã thành chữ, nút là celem viên + chữ; cỡ theo công thức đếm ký tự của khối.
  function hf_cta_close(s, ctx) {
    const V = varsOf(s), G = place(s, ctx), b = base(s, ctx, 'CTA kết'), hc = s.hideCaptions ?? false;
    const act = str(V.action_line, 'Make it happen'), btn = str(V.button_label, 'Start now');
    const fs = Math.min(Math.min(24, 76 / (Math.max(1, len(act)) * .47)) * 19.2, 30 * 10.8), bf = Math.min(Math.min(3.5, 50 / (Math.max(1, len(btn)) * .5)) * 19.2, 6 * 10.8);
    const bH = bf + 2 * 31.32, bW = len(btn) * bf * .56 + 192, aH = act ? fs * 1.02 : 0, tot = aH + (act && btn ? 75.6 : 0) + (btn ? bH : 0);
    const acc = { green: '#1F9D63', blue: '#2F6FDF', violet: '#6D3AE0' }[V.accent] || '#6D3AE0';
    const out = [box(b, 'Nền CTA', G.X(0), G.Y(0), G.S(1920), G.S(1080), [{ k: 'rect', x: 0, y: 0, w: G.S(1920), h: G.S(1080), fill: '#FAF8F3', stroke: '#E2DCCD', sw: 1 }], { anim: 'fade' })];
    let y = 540 - tot / 2;
    if (act) { out.push(T(b, { text: act, x: r1(G.X(960)), y: r1(G.Y(y + aH / 2)), size: r1(G.S(fs)), lh: 1.02, color: '#191713', font: GEO, anim: 'slide_u' }, .1, hc)); y += aH + 75.6; }
    if (btn) out.push(delay(box(b, 'Nút CTA', G.X(960 - bW / 2), G.Y(y), G.S(bW), G.S(bH), [{ k: 'pill', x: 0, y: 0, w: G.S(bW), h: G.S(bH), fill: acc },
      { k: 'text', x: 0, y: 0, w: G.S(bW), h: G.S(bH), text: '{text}', font: 'Georgia', size: G.S(bf), weight: 600, color: '#FAF8F3', lh: 1 }], { text: btn, anim: 'pop', hideCaptions: hc }), .7));
    return { elements: out, missing: ['chữ vào từng từ của dòng hành động', 'màu nhấn green / blue của nút xấp xỉ', 'giãn chữ âm của dòng hành động'] };
  }

  // Logo kết: nền kem dựng bằng celem; wordmark (+ dấu chấm màu nhấn), tagline, url rã thành chữ; cỡ wordmark ~76cqw như khối.
  function hf_logo_brand_close(s, ctx) {
    const V = varsOf(s), G = place(s, ctx), b = base(s, ctx, 'Logo kết'), hc = s.hideCaptions ?? false;
    const wm = str(V.wordmark, 'HYPERFRAMES') || 'HYPERFRAMES', tag = str(V.tagline, 'Write HTML. Render video.'), url = V.url == null ? 'hyperframes.heygen.com' : String(V.url).trim();
    const full = wm.endsWith('.') ? wm : wm + '.', em = ew(full, .78, .55, .3, .3) - len(full) * .035, fs = Math.min(1459 / Math.max(.3, em), 432);
    const tot = fs * 1.04 + (tag ? 24 + 75.8 : 0) + (url ? (tag ? 40 : 24) + 34.56 : 0);
    const out = [bgBox(b, G, 'Nền logo', '#EEE6D9')];
    let y = 540 - tot / 2;
    const body = full.slice(0, -1), bw = (ew(body, .78, .55, .3, .3) - len(body) * .035) * fs, pw = .3 * fs;
    out.push(T(b, { text: body, x: r1(G.X(960 - pw / 2)), y: r1(G.Y(y + fs * .52)), size: r1(G.S(fs)), lh: 1.04, color: '#202725', font: GEO, anim: 'slide_u' }, .1, hc));
    out.push(T(b, { text: '.', x: r1(G.X(960 + bw / 2)), y: r1(G.Y(y + fs * .52)), size: r1(G.S(fs)), lh: 1.04, color: '#8A6549', font: GEO, anim: 'pop' }, .9, hc));
    y += fs * 1.04;
    if (tag) { y += 24; out.push(T(b, { text: tag, x: r1(G.X(960)), y: r1(G.Y(y + 37.9)), size: r1(G.S(58.32)), lh: 1.3, weight: 500, color: '#202725', font: IOWAN }, 1.2, hc)); y += 75.8; }
    if (url) { y += tag ? 40 : 24; out.push(T(b, { text: url, x: r1(G.X(960)), y: r1(G.Y(y + 17.3)), size: r1(G.S(34.56)), lh: 1, weight: 500, color: '#6C746F', font: MONO }, 1.6, hc)); }
    return { elements: out, missing: ['nền gradient tròn thành nền phẳng', 'chữ wordmark rơi từng ký tự', 'giãn chữ rộng của url'] };
  }

  X.add({
    'hf:headline-slam': hf_headline_slam, 'hf:titlecard-lockup': hf_titlecard_lockup, 'hf:count-up': hf_count_up, 'hf:success-check': hf_success_check,
    'hf:social-proof-card': hf_social_proof_card, 'hf:lower-third-bild': hf_lower_third_bild, 'hf:typed-prompt': hf_typed_prompt,
    'hf:store-badge-lockup': hf_store_badge_lockup, 'hf:cta-close': hf_cta_close, 'hf:logo-brand-close': hf_logo_brand_close,
  });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
