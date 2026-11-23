// S37: rã element riêng (cảnh celem, engine/celem.js) thành nhóm element — mỗi lớp của spec thành một element sửa được từng phần.
// S39 M256 (C52): rã không mất gì. Lớp nào element chuẩn vẽ ra y hệt thì thành element chuẩn; lớp nào chưa thì thành element riêng
// MỘT lớp (vẽ bằng chính engine/celem.js nên y hệt), không thay bằng khối gần đúng:
//   · chữ → text (ls, bóng chữ qua L.ls / L.shadow của textLine) khi hoạt ảnh diễn tả đúng được: không có, hoặc mờ dần một tầng
//     (khối mờ dần, lớp không có hoạt ảnh riêng — hoặc ngược lại) và ra là mờ đi / không có; không xoay, không độ mờ riêng.
//     Còn lại (bật, trượt, lộ dần, xoay…) → element riêng 1 lớp: chữ gắn '{text}' (sửa ở ô Chữ), màu / font thành biến (sửa ở màu biến).
//   · hình (rect / round / pill / line / ellipse / tri / …) → element riêng 1 lớp, nền / viền thành biến màu.
//   · ảnh '@ph' → photo chưa có ảnh (người dùng đổi ảnh), '@logo' có logo → photo logo; '@logo' khi thương hiệu chưa có logo → element
//     riêng 1 lớp (đang không vẽ gì, có logo thì hiện như cảnh gốc).
// Element riêng 1 lớp mang spec.pivot = hộp khối gốc, nên hoạt ảnh vào / ra của cả khối (spec.in / spec.out, dời %, scale quanh tâm,
// lộ dần) chạy theo đúng hộp gốc. Hoạt ảnh của bộ chung trên cảnh (s.anim, anim_dur, anim_out, anim_loop, anim_delay) chép sang mọi
// element. Hộp spec tối thiểu 40×20 như trước: lớp nhỏ hơn (đường kẻ) nằm giữa hộp nới, toạ độ không đổi.
// Toạ độ: lớp đặt theo hộp spec w×h, giãn theo s.card (sx, sy); cỡ chữ / nét / bo góc theo min(sx, sy) như engine/celem.js vẽ.
// Chỉ rã celem từ 2 lớp, chưa thuộc nhóm (explode.js has); explodeAll (mẫu, Claude sửa video) không tự rã celem.
(function (X) {
  if (!X) return;
  const { base, text, delay, r1, clean } = X.H;
  const C = typeof CELEM !== 'undefined' ? CELEM : typeof require === 'function' ? require('../celem.js') : null;
  const SERIF = /playfair|dm serif|lora|merriweather|georgia|times|garamond|cormorant|bodoni|baskerville|serif/i;
  const FXK = ['anim', 'anim_dur', 'anim_out', 'anim_loop', 'anim_delay'];
  const MIN_W = 40, MIN_H = 20;

  function celem(s, ctx) {
    const r = C ? C.check(s.spec) : { ok: false };
    if (!r.ok) return { elements: [], missing: ['spec lỗi'] };
    const spec = r.spec, B = ctx.brand || {}, b = base(s, ctx, clean(spec.name).slice(0, 40) || 'Element riêng');
    const card = C.boxOf(s, spec, [ctx.W, ctx.H]), sx = card.w / spec.w, sy = card.h / spec.h, sm = Math.min(sx, sy);
    const v = c => (typeof c === 'string' && c[0] === '$' ? spec.vars?.[c.slice(1)] : c);
    const font = f => { f = v(f); if (!f) return '@font'; if (f[0] === '@') return f; return `'${f}',${SERIF.test(f) ? 'serif' : 'sans-serif'}`; };
    const fxOf = {}; for (const k of FXK) if (s[k] != null) fxOf[k] = s[k];
    const hasFx = Object.keys(fxOf).length > 0;
    const blockIn = spec.in || 'fade', blockOut = spec.out || 'none', D = spec.dur || 0.4;
    const out = [], miss = new Set();
    const txt = typeof s.text === 'string' ? s.text : '';

    // element riêng một lớp: hộp = hộp lớp (nới tới tối thiểu), pivot = khối gốc theo toạ độ của spec mới
    function single(L, i) {
      const lw = L.w ?? spec.w, lh = L.h ?? spec.h, W1 = Math.max(MIN_W, lw), H1 = Math.max(MIN_H, lh);
      const ox = (W1 - lw) / 2, oy = (H1 - lh) / 2, x0 = (L.x || 0) - ox, y0 = (L.y || 0) - oy;
      const vars = {}, Lx = { ...L, x: r1(ox), y: r1(oy), w: r1(lw), h: r1(lh) };
      const used = new Set(), name = n => { let k = n, j = 2; while (used.has(k)) k = `${n}${j++}`; used.add(k); return k; };
      // màu / font cụ thể → biến (panel "màu biến" của element riêng đổi được); '$x' lấy giá trị của biến gốc
      // S39 M259: đủ 8 biến thì giữ màu cụ thể (bóng mảng của neon / sticker nhiều màu), không bỏ lớp
      const toVar = (o, f, n) => {
        const real = v(o[f]); if (typeof real !== 'string' || !real) return;
        if (Object.keys(vars).length >= 8) { o[f] = real; return; }
        const k = name(n); vars[k] = real; o[f] = '$' + k;
      };
      const paint = (f, n, a, z) => { // màu hoặc chuyển màu (nền, viền S39 M259)
        if (!L[f] || typeof L[f] !== 'object') return toVar(Lx, f, n);
        Lx[f] = { ...L[f] }; toVar(Lx[f], 'from', a); toVar(Lx[f], 'via', `${a}g`); toVar(Lx[f], 'to', z);
      };
      if (L.k === 'text') { toVar(Lx, 'color', 'chu'); toVar(Lx, 'font', 'font'); }
      else if (L.k !== 'image') {
        paint('fill', 'nen', 'tu', 'den'); paint('stroke', 'vien', 'vtu', 'vden');
      }
      if (Array.isArray(L.shadow)) { Lx.shadow = L.shadow.map(x => ({ ...x })); Lx.shadow.forEach(x => toVar(x, 'color', 'bong')); }
      else if (L.shadow) { Lx.shadow = { ...L.shadow }; toVar(Lx.shadow, 'color', 'bong'); }
      for (const k of Object.keys(vars)) if (/^@(font|disp)$/.test(vars[k]) && L.k !== 'text') delete vars[k];
      if (Object.keys(vars).length > 8) return miss.add(`lớp ${i + 1}: quá 8 biến`);
      // chữ cụ thể → '{text}' + s.text để sửa ở ô Chữ của element riêng
      let body = null;
      if (L.k === 'text') { body = L.text.replace(/\{text\}/g, () => txt); Lx.text = '{text}'; }
      const sp = { v: 1, name: clean(`${spec.name || 'Lớp'} ${i + 1}`).slice(0, 40), w: r1(W1), h: r1(H1), in: blockIn, out: blockOut, dur: D,
        pivot: { x: r1(-x0) || 0, y: r1(-y0) || 0, w: spec.w, h: spec.h }, layers: [Lx] };
      if (Object.keys(vars).length) sp.vars = vars;
      const ok = C.check(sp);
      if (!ok.ok) return miss.add(`lớp ${i + 1}: ${ok.errors[0]}`);
      out.push({ ...b, type: 'celem', card: { x: r1(card.x + x0 * sx), y: r1(card.y + y0 * sy), w: r1(W1 * sx), h: r1(H1 * sy) }, spec: ok.spec,
        ...(body != null ? { text: body } : {}), ...fxOf, ...(s.hideCaptions ? { hideCaptions: true } : {}) });
    }

    // chữ chuẩn chỉ khi hoạt ảnh diễn tả đúng được bằng FX (mờ dần cùng công thức outCubic, anim_dur co thời gian)
    function nativeText(L) {
      if (hasFx || L.rot || L.opacity != null) return null;
      if (L.blur || L.backdrop || (L.blend && L.blend !== 'normal') || Array.isArray(L.shadow)) return null; // S39 M259: chữ chuẩn không có
      if (!['none', 'fade'].includes(blockOut)) return null;
      const li = L.in && L.in !== 'none' ? L.in : null, bi = blockIn !== 'none' ? blockIn : null;
      if (li && bi) return null; // hai tầng hoạt ảnh nhân nhau
      if (li) return li === 'fade' ? { anim: 'fade', dur: L.dur || 0.4, dl: L.delay || 0 } : null;
      if (bi) return bi === 'fade' ? { anim: 'fade', dur: D, dl: 0 } : null;
      return { anim: 'none', dur: 0, dl: 0 };
    }

    spec.layers.forEach((L, i) => {
      const x = card.x + (L.x || 0) * sx, y = card.y + (L.y || 0) * sy, w = (L.w ?? spec.w) * sx, h = (L.h ?? spec.h) * sy;
      if (L.k === 'text') {
        const nt = nativeText(L);
        if (!nt) return single(L, i);
        const al = L.align || 'center', size = (L.size || 40) * sm, lh = L.lh || 1.15, body = L.text.replace(/\{text\}/g, () => txt);
        const lines = Math.max(1, body.split('\n').length), bh = size * lh * lines;
        const cy = L.valign === 'top' ? y + bh / 2 : L.valign === 'bottom' ? y + h - bh / 2 : y + h / 2;
        const tx = al === 'left' ? x : al === 'right' ? x + w : x + w / 2;
        const extra = {};
        extra.ls = r1((L.ls || 0) * sm); // luôn ghi: textLine mặc định -.01em, celem mặc định 0
        if (L.shadow) extra.shadow = { x: r1((L.shadow.x || 0) * sm), y: r1((L.shadow.y || 0) * sm), blur: r1((L.shadow.blur || 0) * sm), color: v(L.shadow.color) || 'rgba(0,0,0,.4)' };
        if (nt.dur) extra.anim_dur = r1(nt.dur * 100) / 100;
        if (blockOut === 'fade') extra.anim_out = { type: 'fade', dur: D };
        out.push(delay(text(b, { text: body, x: r1(tx), y: r1(cy), w: Math.round(w), align: al, size: r1(size), lh, weight: L.weight || 800,
          color: v(L.color) || '#FFFFFF', font: font(L.font), italic: !!L.italic, upper: !!L.upper, anim: nt.anim, ...extra }, s.hideCaptions), nt.dl));
        return;
      }
      if (L.k === 'image' && (L.src === '@ph' || B.logo)) {
        const d = L.in && L.in !== 'none' ? L.delay || 0 : 0;
        out.push(delay({ ...b, type: 'photo', mode: 'card', ...(L.src === '@logo' ? { src: B.logo, fit: L.fit || 'contain' } : { fit: L.fit || 'cover' }),
          card: { x: r1(x), y: r1(y), w: r1(w), h: r1(h), r: r1((L.r || 0) * sm) }, border_w: 0, shadow: false, kb: 0,
          ...(L.opacity != null ? { opacity: L.opacity } : {}), ...(L.rot ? { rot: L.rot } : {}), ...fxOf }, d));
        return;
      }
      single(L, i);
    });
    return { elements: out, missing: [...miss] };
  }

  X.add({ celem });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
