// Bộ chuyển gói luxury (engine/packs/luxury.js, S31 M222): hộp chú thích có icon, hình thoi viền đỏ.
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

  X.add({ luxury_callout, luxury_diamonds });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
