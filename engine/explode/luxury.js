// Bộ chuyển gói luxury (engine/packs/luxury.js, S31 M222 / M226): hộp chú thích, hình thoi viền đỏ, thẻ kết, nhãn hai bên (giữ b-roll), chân dung vòng đỏ (giữ nền + người).
// Dựng lại hết bằng element (không giữ khối module): hộp viền / nền mực / hình thoi là celem, chữ là text, icon SVG vàng của gói
// thành emoji gần nghĩa (sticker). C44 không cần ở đây: phần động chỉ là nổi nhẹ ±4 px và từng từ mờ vào.
(function (X) {
  if (!X) return;
  const { base, text, box, delay, r1, len, rgba, tokC, tokF } = X.H;
  const LUX_FONT = "'Inter','Be Vietnam Pro',sans-serif";
  const EMO = { chest: '🧰', bolt: '⚡', star: '⭐', key: '🔑', eye: '👁️', check: '✅', money: '💵', brain: '🧠', clock: '⏰', warn: '⚠️' };
  const pal = (B, s = {}) => ({ redV: s.color || B.primary || '#A8203A', font: s.font ? String(s.font) : tokF(B, 'font', LUX_FONT) });
  const isFirst = (s, k, d) => (s[k] ?? d);

  // Hộp chú thích: viền trắng bo góc + nền tối mờ (celem), icon (emoji), dòng 1 đậm, dòng 2 mảnh; mỗi dòng vào ở l1_at / l2_at.
  function luxury_callout(s, ctx) {
    const B = ctx.brand || {}, P = pal(B, s), b = base(s, ctx, 'Hộp chú thích'), hc = s.hideCaptions ?? true;
    const size = s.size || 38, k = size / 38, x = s.x ?? ctx.W / 2;
    const y = s.y ?? (ctx.caption_y || Math.min(1000, Math.max(650, (ctx.face && ctx.face.y || 400) + 340)));
    const l1 = String(isFirst(s, 'l1', 'bí mật')), l2 = s.l2 === '' ? '' : String(s.l2 ?? 'đằng sau thành công');
    const s2 = 24 * k, w1 = len(l1) * size * .56, w2 = l2 ? len(l2) * s2 * .5 : 0, colH = l2 ? size + 5 * k + s2 : size;
    const W = 4 + 16 * k + 64 * k + 16 * k + Math.max(w1, w2) + 24 * k, H = 4 + 28 * k + Math.max(64 * k, colH);
    const x0 = x - W / 2, y0 = y - H / 2, tx = x0 + 2 + 16 * k + 64 * k + 16 * k, top = y - colH / 2, out = [];
    out.push(box(b, 'Hộp chú thích', x0, y0, W, H, [{ k: 'round', x: 0, y: 0, w: W, h: H, r: 18 * k, fill: 'rgba(0,0,0,.22)', stroke: s.line ? String(s.line) : 'rgba(255,255,255,.78)', sw: 2 }], { anim: 'pop', hideCaptions: hc }));
    out.push({ ...b, type: 'sticker', src: EMO[s.icon] || (s.icon && !/^si:/.test(s.icon) ? String(s.icon) : '⭐'), t: b.t0, x: r1(x0 + 2 + 16 * k + 32 * k), y: r1(y), size: Math.round(52 * k), outline: 0, bob: false, from: 'pop' });
    out.push(text(b, delay({ text: l1, x: r1(tx), y: r1(top + size / 2), align: 'left', size, lh: 1, weight: 800, style: 'dark', color: '#F5F5F5', font: P.font, anim: 'fade' }, s.l1_at ?? .4), hc));
    if (l2) out.push(text(b, delay({ text: l2, x: r1(tx), y: r1(top + size + 5 * k + s2 / 2), align: 'left', size: r1(s2), lh: 1, weight: 500, style: 'dark', color: 'rgba(245,245,245,.9)', font: P.font, anim: 'fade' }, s.l2_at ?? 1), hc));
    return { elements: out, missing: ['icon SVG vàng của gói thay bằng emoji', 'nền mờ kính (backdrop-filter)', 'hộp nổi nhẹ ±4 px', 'từng từ mờ vào thay bằng cả dòng'] };
  }

  // Hình thoi: nền mực phủ khung (celem), mỗi hình thoi viền đỏ (celem lớp xoay 45°) + chữ giữa, vào lần lượt theo items[i].t / stagger.
  function luxury_diamonds(s, ctx) {
    const B = ctx.brand || {}, P = pal(B, s), b = base(s, ctx, 'Hình thoi'), hc = s.hideCaptions ?? false;
    const items = (s.items || ['sang trọng', 'tối giản']).slice(0, 3).map(it => (typeof it === 'object' ? it : { text: it }));
    const size = s.size || 190, k = size / 150, gap = s.gap ?? 215 * k, y = s.y ?? 560, x = s.x ?? ctx.W / 2, red = P.redV;
    const x0 = x - (items.length - 1) * gap / 2, out = [];
    out.push(box(b, 'Nền mực', 0, 0, ctx.W, ctx.H, [{ k: 'rect', x: 0, y: 0, w: ctx.W, h: ctx.H, fill: s.bg ? String(s.bg) : '#0C0B0B' }], { anim: 'none', hideCaptions: hc }));
    items.forEach((it, i) => {
      const d = Math.max(0, (it.t ?? b.t0 + .1 + i * (s.stagger ?? .6)) - b.t0), cx = x0 + i * gap, q = size - 36 * k;
      // hình vuông cạnh q xoay 45° quanh tâm ô (đúng inset 18k của module)
      out.push(delay(box(b, `Hình thoi ${i + 1}`, cx - q / 2, y - q / 2, q, q, [{ k: 'rect', x: 0, y: 0, w: q, h: q, rot: 45, fill: rgba(red, .22), stroke: red, sw: 2, shadow: { x: 0, y: 0, blur: 22, color: rgba(red, .45) } }], { anim: 'pop', hideCaptions: hc }), d));
      out.push(text(b, delay({ text: String(it.text ?? ''), x: r1(cx), y: r1(y), w: Math.round(118 * k), size: r1(22 * k), lh: 1.05, weight: 600, style: 'dark', color: '#FFFFFF', font: P.font, anim: 'pop' }, d), hc));
    });
    return { elements: out, missing: ['ánh đỏ trong hình thoi (inset shadow)', 'mờ dần ra (fade_out) của nền'] };
  }

  // Thẻ kết: nền tối (celem), chữ logo, thanh handle viền trắng có hai mép cyan / hồng (celem nhiều lớp) + kính lúp, dòng CTA.
  // Logo ảnh của thương hiệu (B.logo) không dựng lại: chỉ giữ chữ logo.
  function luxury_outro(s, ctx) {
    const B = ctx.brand || {}, P = pal(B, s), b = base(s, ctx, 'Thẻ kết'), k = (s.size || 64) / 64, W = ctx.W, cy = s.y ?? ctx.H / 2;
    const bg = s.bg ? X.H.clean(s.bg) : '#0E0E1A', logo = String(s.logo ?? (B.name || 'TAKI')), handle = String(s.handle ?? (B.handle || '@yourhandle')), cta = String(s.cta ?? 'Theo dõi để xem phần tiếp');
    const logoH = 64 * k, hH = 60 * k + 6, ctaH = 26 * k * 1.2, tot = logoH + 28 * k + hH + 28 * k + ctaH, top = cy - tot / 2, out = [];
    const hw = Math.max(260 * k, len(handle) * 30 * k * .56), hW = 6 + 36 * k + 30 * k + 14 * k + hw, hy = top + logoH + 28 * k, x0 = W / 2 - hW / 2, ctaY = hy + hH + 28 * k;
    const ix = 3 + 18 * k, ic = 30 * k, rr = 10 * k, lw = Math.max(1.5, 3.2 * k);
    out.push(box(b, 'Nền thẻ kết', 0, 0, ctx.W, ctx.H, [{ k: 'rect', x: 0, y: 0, w: ctx.W, h: ctx.H, fill: bg }], { anim: 'none', hideCaptions: true }));
    if (logo) out.push(text(b, { text: logo, x: r1(W / 2), y: r1(top + logoH / 2), size: r1(64 * k), lh: 1, weight: 900, style: 'dark', color: '#FFFFFF', font: P.font, anim: 'pop' }, true));
    // thanh handle: hai lớp lệch ∓4 px (cyan trái, hồng phải) sau lớp viền chính, như box-shadow của module
    out.push(delay(box(b, 'Thanh handle', x0 - 4, hy, hW + 8, hH, [
      { k: 'round', x: 0, y: 0, w: hW, h: hH, r: rr, fill: '#25F4EE' }, { k: 'round', x: 8, y: 0, w: hW, h: hH, r: rr, fill: '#FE2C55' },
      { k: 'round', x: 4, y: 0, w: hW, h: hH, r: rr, fill: bg, stroke: '#FFFFFF', sw: 3 },
      { k: 'round', x: 4 + ix + 2 * k, y: hH / 2 - 8.75 * k - 2 * k, w: 17.5 * k, h: 17.5 * k, r: 8.75 * k, stroke: '#FFFFFF', sw: lw },
      { k: 'line', x: 4 + ix + 19 * k, y: hH / 2 + 5 * k, w: 7 * k, h: 4, rot: 45, stroke: '#FFFFFF', sw: lw }], { anim: 'grow_x', hideCaptions: true }), .35));
    out.push(text(b, delay({ text: handle, x: r1(x0 + 3 + 18 * k + ic + 14 * k + hw / 2), y: r1(hy + hH / 2), size: r1(30 * k), lh: 1, weight: 600, style: 'dark', color: '#FFFFFF', font: P.font, anim: 'fade' }, .6), true));
    out.push(text(b, delay({ text: cta, x: r1(W / 2), y: r1(ctaY + ctaH / 2), size: r1(26 * k), lh: 1, weight: 500, style: 'dark', color: 'rgba(255,255,255,.85)', font: P.font, anim: 'fade' }, .9), true));
    return { elements: out, missing: ['logo ảnh của thương hiệu (chỉ giữ chữ logo)', 'kính lúp vẽ gần đúng', 'thanh handle nở theo chiều ngang thay cho co giãn scaleX'] };
  }

  // Nhãn hai bên trên b-roll viền đỏ: GIỮ module (b-roll đen trắng + viền đỏ phát sáng, bỏ items), mỗi nhãn thành hai dòng text (l1 đậm, l2 mảnh).
  function luxury_labels(s, ctx) {
    const B = ctx.brand || {}, P = pal(B, s), b = base(s, ctx, 'Nhãn hai bên'), keep = { ...s, grp: b.grp, grp_name: b.grp_name, items: [] }, out = [keep];
    delete keep.cid;
    (s.items || []).forEach(it => {
      const sz = it.size || 40, al = it.align || (it.x > ctx.W / 2 ? 'r' : 'l'), x = it.x ?? 70, y = it.y ?? 700, d = Math.max(0, (it.t ?? (b.t0 + (it.at ?? .5))) - b.t0);
      const pos = { x: r1(x), align: al === 'r' ? 'right' : al === 'c' ? 'center' : 'left' };
      if (it.l1) out.push(text(b, delay({ text: String(it.l1), ...pos, y: r1(y + sz * .49), size: sz, lh: .98, weight: 800, style: 'dark', color: '#F5F5F5', font: P.font, anim: 'slide_u' }, d), false));
      if (it.l2) out.push(text(b, delay({ text: String(it.l2), ...pos, y: r1(y + sz * .98 + 2 + sz * .343), size: r1(sz * .7), lh: .98, weight: 500, style: 'dark', color: 'rgba(245,245,245,.9)', font: P.font, anim: 'slide_u' }, d + .05), false));
    });
    return { elements: out, missing: ['b-roll đen trắng + viền đỏ phát sáng giữ ở khối module', 'bóng chữ nhãn mềm'] };
  }

  // Chân dung cắt nền + vòng đỏ: GIỮ module (nền giấy, đĩa đỏ, người; bỏ bullets / title / subtitle, x đặt cứng vì có bullets thì đĩa lệch trái),
  // chữ rã thành text + hình thoi đỏ (celem). Vị trí chữ tính ở trạng thái đã thu nhỏ (shrink_to quanh 50% / 42% khung) vì element đứng yên.
  function luxury_cutout(s, ctx) {
    const B = ctx.brand || {}, P = pal(B, s), b = base(s, ctx, 'Chân dung vòng đỏ'), W = ctx.W, H = ctx.H, red = s.color || B.primary || '#A8203A';
    const bl = (s.bullets || []).map(q => (typeof q === 'object' ? q : { text: q })), k = s.size ? s.size / 64 : 1, cx = s.x ?? (bl.length ? W / 2 - 95 : W / 2), cy = s.y ?? 520, r = s.r ?? 185;
    const sc = s.shrink_at === false ? 1 : (s.shrink_to ?? .8), tf = (px, py) => [W / 2 + sc * (px - W / 2), H * .42 + sc * (py - H * .42)];
    const bAt = s.bullets_at ?? 1, tAt = s.title_at ?? 2.6, sAt = s.subtitle_at ?? 3.3, dOff = s.img ? 0 : (s.disc_offset ?? 26);
    const keep = { ...s, grp: b.grp, grp_name: b.grp_name, x: cx, title: '', subtitle: '', bullets: [] }, out = [keep];
    delete keep.cid;
    const bx = (s.bullets_pos && s.bullets_pos.x) ?? cx + r + dOff + 22, by = (s.bullets_pos && s.bullets_pos.y) ?? cy - 40;
    bl.forEach((it, i) => {
      const d = bAt + i * .5, top = by + i * 52 * k, [dx, dy] = tf(bx + 6 * k, top + 19.2 * k), [tx, ty] = tf(bx + 22 * k, top + 19.2 * k), q = 12 * k * sc, cw = Math.max(40, q * 2);
      out.push(delay(box(b, `Hình thoi ${i + 1}`, dx - cw / 2, dy - cw / 2, cw, cw, [{ k: 'rect', x: (cw - q) / 2, y: (cw - q) / 2, w: q, h: q, rot: 45, fill: red }], { anim: 'slide_l', hideCaptions: true }), d));
      out.push(text(b, delay({ text: String(it.text ?? ''), x: r1(tx), y: r1(ty), align: 'left', size: r1(32 * k * sc), lh: 1, weight: 600, style: 'dark', color: '#1A1A1A', font: P.font, anim: 'slide_l' }, d), true));
    });
    const ty0 = s.title_y ?? cy + r + 210, fit = (t, sz, em) => Math.max(8, Math.min(r1(sz), X.H.fitPx(t, sz, W * .96, em)));
    if (s.title) { const [x, y] = tf(W / 2, ty0 + 36 * k); out.push(text(b, delay({ text: String(s.title), x: r1(x), y: r1(y), size: fit(s.title, 72 * k * sc, .55), lh: 1, weight: 800, style: 'dark', color: '#111111', font: P.font, anim: 'fade' }, tAt), true)); }
    if (s.subtitle) { const [x, y] = tf(W / 2, ty0 + 86 * k + 19.2 * k); out.push(text(b, delay({ text: String(s.subtitle), x: r1(x), y: r1(y), size: fit(s.subtitle, 32 * k * sc, .5), lh: 1, weight: 500, style: 'dark', color: '#333333', font: P.font, anim: 'fade' }, sAt), true)); }
    return { elements: out, missing: ['nền giấy, đĩa đỏ, chân dung giữ ở khối module', 'chữ đặt ở vị trí sau khi thu nhỏ (bỏ chuyển động thu nhỏ của nhóm chữ)', 'tiêu đề hiện từng từ mờ dần thay bằng cả dòng', 'đĩa lệch 26 px chỉ đúng khi không có ảnh tách nền'] };
  }

  // Bỏ (không dựng lại được bằng element): luxury_zoomblur (zoom-blur khung A-roll, không chữ), luxury_dip (mờ đen chuyển cảnh, không chữ).
  X.add({ luxury_callout, luxury_diamonds, luxury_outro, luxury_labels, luxury_cutout });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
