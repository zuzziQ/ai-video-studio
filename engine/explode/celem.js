// S37: rã element riêng (cảnh celem, engine/celem.js) thành nhóm element chuẩn — mỗi lớp của spec thành một element sửa được
// từng phần: hình (rect / round / pill / line / ellipse / tri / poly / star / arrow / arrow2 / bubble / bracket / marker / tag) → shape,
// chữ → text (một dòng hoặc hộp chữ w), ảnh '@ph' → photo chưa có ảnh (người dùng đổi ảnh), '@logo' → photo logo thương hiệu.
// Toạ độ: lớp đặt theo hộp spec w×h, giãn theo s.card (sx, sy); cỡ chữ / nét / bo góc theo min(sx, sy) như engine/celem.js vẽ.
// Màu '@…' giữ dạng thương hiệu, '$tên' thay bằng spec.vars. Hoạt ảnh vào của lớp (hoặc spec.in) + delay → anim / anim_delay.
// Chỉ rã celem từ 2 lớp, chưa thuộc nhóm (explode.js has); explodeAll (mẫu, Claude sửa video) không tự rã celem.
(function (X) {
  if (!X) return;
  const { base, text, delay, r1, clean } = X.H;
  const C = typeof CELEM !== 'undefined' ? CELEM : typeof require === 'function' ? require('../celem.js') : null;
  const SHAPE = { rect: 'rect', round: 'rounded', pill: 'pill', line: 'line', ellipse: 'circle', tri: 'triangle', poly: 'polygon', star: 'star',
    arrow: 'arrow', arrow2: 'arrow2', bubble: 'bubble', bracket: 'corners', marker: 'marker', tag: 'tag' };
  const STROKE_ONLY = new Set(['line', 'arrow', 'arrow2', 'bracket']);
  const TEXT_IN = new Set(['fade', 'pop', 'slide_l', 'slide_r', 'slide_u', 'slide_d', 'drop']);
  const SERIF = /playfair|dm serif|lora|merriweather|georgia|times|garamond|cormorant|bodoni|baskerville|serif/i;

  function celem(s, ctx) {
    const r = C ? C.check(s.spec) : { ok: false };
    if (!r.ok) return { elements: [], missing: ['spec lỗi'] };
    const spec = r.spec, B = ctx.brand || {}, b = base(s, ctx, clean(spec.name).slice(0, 40) || 'Element riêng');
    const card = C.boxOf(s, spec, [ctx.W, ctx.H]), sx = card.w / spec.w, sy = card.h / spec.h, sm = Math.min(sx, sy);
    const v = c => (typeof c === 'string' && c[0] === '$' ? spec.vars?.[c.slice(1)] : c);
    const paint = f => (f && typeof f === 'object' ? { from: v(f.from), to: v(f.to), angle: f.angle ?? 90 } : v(f));
    const font = f => { f = v(f); if (!f) return '@font'; if (f[0] === '@') return f; return `'${f}',${SERIF.test(f) ? 'serif' : 'sans-serif'}`; };
    const sh = L => (L.shadow ? { x: r1((L.shadow.x || 0) * sm), y: r1((L.shadow.y || 0) * sm), blur: r1((L.shadow.blur || 0) * sm), color: v(L.shadow.color) || 'rgba(0,0,0,.4)' } : null);
    const out = [], miss = new Set();
    const txt = typeof s.text === 'string' ? s.text : '';
    for (const L of spec.layers) {
      const x = card.x + (L.x || 0) * sx, y = card.y + (L.y || 0) * sy, w = (L.w ?? spec.w) * sx, h = (L.h ?? spec.h) * sy;
      const an = L.in || spec.in || 'fade', d = L.in && L.in !== 'none' ? L.delay || 0 : 0;
      const common = { ...(L.opacity != null ? { opacity: L.opacity } : {}), ...(L.rot ? { rot: L.rot } : {}) };
      if (L.k === 'text') {
        const al = L.align || 'center', size = (L.size || 40) * sm, lh = L.lh || 1.15, body = L.text.replace(/\{text\}/g, () => txt);
        const lines = Math.max(1, body.split('\n').length), bh = size * lh * lines;
        const cy = L.valign === 'top' ? y + bh / 2 : L.valign === 'bottom' ? y + h - bh / 2 : y + h / 2;
        const tx = al === 'left' ? x : al === 'right' ? x + w : x + w / 2;
        if (L.ls) miss.add('giãn chữ (ls) của lớp chữ');
        if (L.shadow) miss.add('bóng chữ');
        out.push(delay(text(b, { text: body, x: r1(tx), y: r1(cy), w: Math.round(w), align: al, size: r1(size), lh, weight: L.weight || 800,
          color: v(L.color) || '#FFFFFF', font: font(L.font), italic: !!L.italic, upper: !!L.upper, anim: TEXT_IN.has(an) ? an : 'fade', ...common }, s.hideCaptions), d));
        continue;
      }
      const cardOf = { x: r1(x), y: r1(y), w: r1(w), h: r1(h) };
      if (L.k === 'image') {
        if (L.src === '@logo' && !B.logo) { miss.add('logo (thương hiệu chưa có logo)'); continue; }
        out.push(delay({ ...b, type: 'photo', mode: 'card', ...(L.src === '@logo' ? { src: B.logo, fit: L.fit || 'contain' } : { fit: L.fit || 'cover' }),
          card: { ...cardOf, r: r1((L.r || 0) * sm) }, border_w: 0, shadow: false, kb: 0, ...common }, d));
        continue;
      }
      const so = STROKE_ONLY.has(L.k), e = { ...b, type: 'shape', shape: SHAPE[L.k], card: cardOf, anim: ['fade', 'pop', 'wipe'].includes(an) ? an : an === 'grow_x' ? 'wipe' : 'fade', ...common };
      if (L.k === 'line') { e.stroke = v(L.stroke || (typeof L.fill === 'string' ? L.fill : '')) || '#FFFFFF'; e.stroke_w = r1(Math.max(1, (L.sw || 4) * sm)); e.card = { ...cardOf, y: r1(y + h / 2 - e.stroke_w / 2), h: r1(e.stroke_w) }; }
      else {
        if (!so) e.fill = L.fill != null ? paint(L.fill) : L.k === 'marker' ? '@accent' : 'transparent';
        const st = v(L.stroke || (so && typeof L.fill === 'string' ? L.fill : ''));
        if (L.sw || so) { e.stroke = st || (so ? '@accent' : '#FFFFFF'); e.stroke_w = r1((L.sw != null ? L.sw : 6) * sm); }
      }
      if (L.dash) e.dash = 'dash';
      if (['round', 'bubble', 'tag'].includes(L.k)) e.radius = r1((L.r ?? (L.k === 'tag' ? 12 : L.k === 'round' ? 24 : 28)) * sm);
      if (L.k === 'poly') e.sides = L.sides;
      if (L.k === 'star') { if (L.points) e.points = L.points; if (L.inner) e.inner = L.inner; }
      if (L.k === 'bubble' && L.tail) e.tail = L.tail;
      const S = sh(L); if (S) e.shadow = S;
      out.push(delay(e, d));
    }
    if (spec.out && spec.out !== 'none') miss.add('hoạt ảnh ra của cả khối');
    return { elements: out, missing: [...miss] };
  }

  X.add({ celem });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
