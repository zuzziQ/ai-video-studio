// Element riêng (S27 M199, docs/plans/S27-element-claude.md): cảnh `celem` vẽ từ một spec JSON khai báo, không phải JS tự do.
// Spec: { v: 1, name, w, h, vars?: {tên: màu | font}, in?, out?, dur?, layers: [lớp…] } — w×h là hộp gốc của spec; lớp đặt theo
// toạ độ trong hộp đó và giãn theo s.card {x, y, w, h} (px thiết kế, góc trên trái), chữ / bo góc / viền giãn theo chiều cao.
// Lớp: k 'rect'|'round'|'pill'|'line'|'text'|'image' · hình (S35 M243, SVG từ SHAPE.geomSVG của engine/shape.js): 'ellipse'|'tri'|'poly' (sides 3–12)|'star' (points 4–12, inner 0.2–0.9)|'arrow'|'arrow2'|'bubble' (tail left|right|bottom, tail_at 0–1 = mũi đuôi tính từ trái / trên, r)|'bracket' (4 góc khung)|'marker'|'tag' · 'path' (S39 M259: d = lệnh SVG path whitelist, toạ độ trong hộp lớp) · x y w h · fill (màu hoặc {from, to, via?, angle,
//   type linear|radial, cx, cy}) · stroke (màu hoặc chuyển màu = viền gradient) · sw · dash · r (round) · S39 M259: blur · backdrop (kính mờ) · blend (mix-blend-mode) ·
//   opacity · rot · shadow {x, y, blur, color, spread?, inset?} hoặc mảng ≤ 4 · in / delay / dur (hoạt ảnh vào riêng của lớp) · chữ: text ('{text}' = s.text),
//   font, size, weight, color, align, valign, ls, lh, upper, italic · ảnh: src '@logo' (logo thương hiệu) | '@ph' (ảnh giữ chỗ: ảnh người, QR,
//   ảnh sản phẩm — người dùng thay bằng ảnh của mình sau khi rã, S37), fit, r (bo góc). Tối đa 20 lớp (S37, trước 12).
// Màu: #hex, rgb()/hsl(), tên màu, '@primary|@accent|@dark|@light|@muted' (bộ thương hiệu), '$tên' (spec.vars).
// Font: '@font' | '@disp' (bộ thương hiệu), tên họ font chỉ gồm chữ / số / khoảng trắng / '-', hoặc '$tên'.
// check(raw) là cổng duy nhất: whitelist khoá ở mọi tầng, chặn ngoặc kép, '<', '>', url(, javascript:, expression(, @import, '\'.
// Engine gọi lại check lúc vẽ (timeline.json có thể bị sửa tay): spec hỏng thì vẽ khung nét đứt, không chèn gì của spec.
// Chạy trong trình duyệt (MODULES.celem, window.CELEM) và Node (module.exports) cho scripts/elem_make.mjs và s27_m199.test.mjs.
(function (root) {
  const KINDS = ['rect', 'round', 'pill', 'line', 'text', 'image', 'ellipse', 'tri', 'poly', 'star', 'arrow', 'arrow2', 'bubble', 'bracket', 'marker', 'tag', 'path'];
  // S35 M243: lớp hình → loại của SHAPE.geomSVG (không chép công thức hình học). Chỉ nét: arrow, arrow2, bracket.
  const GEOM = { ellipse: 'circle', tri: 'triangle', poly: 'polygon', star: 'star', arrow: 'arrow', arrow2: 'arrow2', bubble: 'bubble', bracket: 'corners', marker: 'marker', tag: 'tag' };
  const STROKE_ONLY = new Set(['arrow', 'arrow2', 'bracket']);
  const ANIMS = ['none', 'fade', 'pop', 'slide_l', 'slide_r', 'slide_u', 'slide_d', 'drop', 'wipe', 'grow_x'];
  const OUTS = ['none', 'fade', 'pop', 'slide_l', 'slide_r', 'slide_u', 'slide_d'];
  const BRAND_COLORS = ['primary', 'accent', 'dark', 'light', 'muted'];
  const MAX_LAYERS = 20, MAX_VARS = 8, MAX_TEXT = 200;
  const BLENDS = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'plus-lighter'];
  // khoá cho phép theo tầng; [kiểu, min, max] cho số
  // S39 M256: pivot {x, y, w, h} = hộp của khối gốc theo toạ độ spec (rã một lớp ra element riêng 1 lớp): hoạt ảnh vào / ra của khối
  // (dời %, scale quanh tâm, lộ dần) tính theo hộp này thay vì hộp spec, nên từng lớp rã ra chạy đúng như khi còn chung khối.
  const TOP = { v: 'v', name: 'str40', w: ['n', 1, 2000], h: ['n', 1, 2000], vars: 'vars', in: 'anim', out: 'out', dur: ['n', 0.1, 2], layers: 'layers', pivot: 'pivot' };
  const PIVOT = { x: ['n', -4000, 4000], y: ['n', -4000, 4000], w: ['n', 1, 4000], h: ['n', 1, 4000] };
  const LAYER = {
    k: 'kind', x: ['n', -4000, 4000], y: ['n', -4000, 4000], w: ['n', 0, 4000], h: ['n', 0, 4000],
    fill: 'paint', stroke: 'paint', sw: ['n', 0, 60], dash: 'bool', r: ['n', 0, 2000], opacity: ['n', 0, 1], rot: ['n', -180, 180],
    shadow: 'shadows', blur: ['n', 0, 100], backdrop: ['n', 0, 60], blend: ['e', ...BLENDS], d: 'pathd', in: 'anim', delay: ['n', 0, 3], dur: ['n', 0.1, 2],
    text: 'text', font: 'font', size: ['n', 6, 600], weight: ['n', 100, 900], color: 'color', align: ['e', 'left', 'center', 'right'],
    valign: ['e', 'top', 'middle', 'bottom'], ls: ['n', -20, 60], lh: ['n', 0.7, 2.5], upper: 'bool', italic: 'bool',
    src: ['e', '@logo', '@ph'], fit: ['e', 'contain', 'cover'],
    sides: ['n', 3, 12], points: ['n', 4, 12], inner: ['n', 0.2, 0.9], tail: ['e', 'left', 'right', 'bottom'], tail_at: ['n', 0, 1],
  };
  const ONLY = { text: ['text', 'font', 'size', 'weight', 'color', 'align', 'valign', 'ls', 'lh', 'upper', 'italic'], image: ['src', 'fit'], poly: ['sides'], star: ['points', 'inner'], bubble: ['tail', 'tail_at'], path: ['d'] };
  // S39 M259: spread / inset chỉ có nghĩa với lớp hộp (rect / round / pill, box-shadow); chữ và hình bỏ qua
  const SHADOW = { x: ['n', -100, 100], y: ['n', -100, 100], blur: ['n', 0, 120], color: 'color', spread: ['n', -60, 60], inset: 'bool' };
  const MAX_SHADOWS = 4;
  // S39 M259: type radial (elip chạm 4 cạnh hộp, tâm cx / cy 0–1), via = màu giữa
  const GRAD = { from: 'color', to: 'color', via: 'color', angle: ['n', 0, 360], type: ['e', 'linear', 'radial'], cx: ['n', 0, 1], cy: ['n', 0, 1] };
  // lớp path: chỉ lệnh và số của SVG path (không chữ cái nào khác, nên không chèn được mã); toạ độ trong hộp lớp w×h
  const PATHD = /^[MLHVCSQTAZmlhvcsqtaz][MLHVCSQTAZmlhvcsqtaz0-9 .,eE+-]{0,1999}$/;
  // Chuỗi nào cũng không được mang mã: ngoặc kép (đóng style="…" của engine, dev-memory ai-video-studio-053), thẻ, url ngoài, JS.
  const BAD = /["<>\\]|url\s*\(|javascript:|expression\s*\(|@import|data:|https?:/i;
  const BAD_TEXT = /[<>]|javascript:|url\s*\(|expression\s*\(/i; // chữ hiển thị được có ngoặc kép (thoát &quot;) nhưng không thẻ
  const COLOR = /^(#[0-9a-f]{3,8}|(rgba?|hsla?)\(\s*[\d.]+%?(\s*[,\s/]\s*[\d.]+%?){2,3}\s*\)|[a-z]{3,20})$/i;
  const FAMILY = /^[A-Za-z0-9][A-Za-z0-9 -]{0,39}$/;
  const VAR = /^[a-z][a-z0-9_]{0,15}$/;
  const isObj = v => v != null && typeof v === 'object' && !Array.isArray(v);
  const cl = (v, a, b) => Math.min(b, Math.max(a, v));
  const f1 = v => Math.round(v * 10) / 10;
  // S28 M205: bộ anim chung (engine/fx_registry.js) cho s.anim / s.anim_out / s.anim_loop của cảnh (không đụng spec)
  const SHP = typeof SHAPE !== 'undefined' ? SHAPE : typeof require === 'function' ? require('./shape.js') : null; // S35 M243: hình học dùng chung
  const FXR = typeof FX !== 'undefined' ? FX : typeof require === 'function' ? require('./fx_registry.js') : null;
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const colorOk = v => typeof v === 'string' && !BAD.test(v) && (COLOR.test(v.trim()) || v === 'transparent' ||
    /^@(primary|accent|dark|light|muted)$/.test(v) || /^\$[a-z][a-z0-9_]{0,15}$/.test(v));
  const fontOk = v => typeof v === 'string' && !BAD.test(v) && (/^@(font|disp)$/.test(v) || FAMILY.test(v) || /^\$[a-z][a-z0-9_]{0,15}$/.test(v));

  // Kiểm một giá trị theo kiểu; trả [giá trị, lỗi]
  function val(type, v, at, errs) {
    if (Array.isArray(type)) {
      if (type[0] === 'n') { if (typeof v !== 'number' || !Number.isFinite(v)) { errs.push(`${at}: phải là số`); return undefined; } return cl(v, type[1], type[2]); }
      if (type[0] === 'e') { if (!type.slice(1).includes(v)) { errs.push(`${at}: giá trị lạ`); return undefined; } return v; }
    }
    switch (type) {
      case 'v': if (v !== 1) errs.push(`${at}: chỉ có bản 1`); return 1;
      case 'str40': if (typeof v !== 'string' || BAD.test(v)) { errs.push(`${at}: tên chỉ là chữ thường`); return undefined; } return v.trim().slice(0, 40);
      case 'bool': if (typeof v !== 'boolean') { errs.push(`${at}: phải là true/false`); return undefined; } return v;
      case 'kind': if (!KINDS.includes(v)) { errs.push(`${at}: loại lớp lạ`); return undefined; } return v;
      case 'anim': if (!ANIMS.includes(v)) { errs.push(`${at}: hoạt ảnh vào lạ`); return undefined; } return v;
      case 'out': if (!OUTS.includes(v)) { errs.push(`${at}: hoạt ảnh ra lạ`); return undefined; } return v;
      case 'color': if (!colorOk(v)) { errs.push(`${at}: màu không hợp lệ`); return undefined; } return v.trim();
      case 'font': if (!fontOk(v)) { errs.push(`${at}: font không hợp lệ`); return undefined; } return v.trim();
      case 'text': if (typeof v !== 'string' || BAD_TEXT.test(v)) { errs.push(`${at}: chữ có thẻ / mã`); return undefined; } return v.slice(0, MAX_TEXT);
      case 'paint': if (isObj(v)) return obj(GRAD, v, at, errs, ['from', 'to']); return val('color', v, at, errs);
      case 'shadows': // một bóng (object) hoặc mảng ≤ 4 bóng chồng nhau (neon, sticker viền trắng)
        if (Array.isArray(v)) {
          if (!v.length || v.length > MAX_SHADOWS) { errs.push(`${at}: 1–${MAX_SHADOWS} bóng`); return undefined; }
          return v.map((x, i) => (isObj(x) ? obj(SHADOW, x, `${at}[${i}]`, errs, ['color']) : (errs.push(`${at}[${i}]: bóng phải là object`), {})));
        }
        if (!isObj(v)) { errs.push(`${at}: bóng phải là object hoặc mảng`); return undefined; } return obj(SHADOW, v, at, errs, ['color']);
      case 'pathd': if (typeof v !== 'string' || !PATHD.test(v.trim())) { errs.push(`${at}: d chỉ gồm lệnh M L H V C S Q T A Z và số`); return undefined; } return v.trim().replace(/\s+/g, ' ');
      case 'pivot': if (!isObj(v)) { errs.push(`${at}: phải là object`); return undefined; } return obj(PIVOT, v, at, errs, ['x', 'y', 'w', 'h']);
    }
    errs.push(`${at}: kiểu lạ`); return undefined;
  }
  function obj(schema, raw, at, errs, need = []) {
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
      if (!Object.prototype.hasOwnProperty.call(schema, k)) { errs.push(`${at}.${k}: thuộc tính lạ`); continue; }
      if (v == null) continue;
      const r = val(schema[k], v, `${at}.${k}`, errs); if (r !== undefined) out[k] = r;
    }
    for (const k of need) if (out[k] == null) errs.push(`${at}.${k}: thiếu`);
    return out;
  }

  // Cổng kiểm spec: { ok, spec (đã chuẩn hoá), errors }. Mọi khoá lạ, chuỗi mang mã, url → lỗi (không lặng lẽ bỏ).
  function check(raw) {
    const errors = [];
    if (!isObj(raw)) return { ok: false, spec: null, errors: ['spec phải là object'] };
    const spec = {};
    for (const [k, v] of Object.entries(raw)) {
      if (!Object.prototype.hasOwnProperty.call(TOP, k)) { errors.push(`${k}: thuộc tính lạ`); continue; }
      if (v == null) continue;
      if (k === 'vars') {
        if (!isObj(v)) { errors.push('vars phải là object'); continue; }
        const ks = Object.keys(v); if (ks.length > MAX_VARS) errors.push(`vars: tối đa ${MAX_VARS}`);
        spec.vars = {};
        for (const n of ks.slice(0, MAX_VARS)) {
          const x = v[n];
          if (!VAR.test(n)) { errors.push(`vars.${String(n).slice(0, 20)}: tên biến chỉ gồm a-z, 0-9, _`); continue; }
          if (typeof x === 'string' && x.startsWith('$')) { errors.push(`vars.${n}: biến không trỏ sang biến khác`); continue; }
          if (colorOk(x)) spec.vars[n] = x.trim(); else if (fontOk(x)) spec.vars[n] = x.trim(); else errors.push(`vars.${n}: chỉ nhận màu hoặc font`);
        }
        continue;
      }
      if (k === 'layers') {
        if (!Array.isArray(v) || !v.length) { errors.push('layers: cần ít nhất một lớp'); continue; }
        if (v.length > MAX_LAYERS) errors.push(`layers: tối đa ${MAX_LAYERS} lớp`);
        spec.layers = v.slice(0, MAX_LAYERS).map((L, i) => {
          if (!isObj(L)) { errors.push(`layers[${i}]: phải là object`); return null; }
          const o = obj(LAYER, L, `layers[${i}]`, errors, ['k']);
          for (const [kind, ks] of Object.entries(ONLY)) if (o.k !== kind) for (const f of ks) if (f in o) errors.push(`layers[${i}].${f}: chỉ dùng cho lớp ${kind}`);
          if (o.k === 'text' && !o.text) errors.push(`layers[${i}].text: lớp chữ cần chữ`);
          if (o.k === 'image' && !o.src) errors.push(`layers[${i}].src: lớp ảnh chỉ nhận '@logo'`);
          if (o.k === 'path' && !o.d) errors.push(`layers[${i}].d: lớp path cần d`);
          return o;
        }).filter(Boolean);
        continue;
      }
      const r = val(TOP[k], v, k, errors); if (r !== undefined) spec[k] = r;
    }
    if (!spec.w || !spec.h) errors.push('w, h: cần kích thước hộp');
    if (!spec.layers?.length) errors.push('layers: cần ít nhất một lớp');
    // biến được dùng phải có, và đúng loại (màu ở chỗ màu, font ở chỗ font)
    const vars = spec.vars || {};
    const use = (v, kind, at) => {
      if (typeof v !== 'string' || !v.startsWith('$')) return;
      const x = vars[v.slice(1)];
      if (x == null) errors.push(`${at}: chưa khai báo biến ${v}`);
      else if (kind === 'color' ? !colorOk(x) || /^@(font|disp)$/.test(x) : !fontOk(x) || COLOR.test(x) && !FAMILY.test(x)) errors.push(`${at}: biến ${v} sai loại`);
    };
    (spec.layers || []).forEach((L, i) => {
      use(L.color, 'color', `layers[${i}].color`);
      for (const f of ['fill', 'stroke']) {
        if (isObj(L[f])) for (const c of ['from', 'via', 'to']) use(L[f][c], 'color', `layers[${i}].${f}.${c}`); else use(L[f], 'color', `layers[${i}].${f}`);
      }
      shadowsOf(L).forEach((x, j) => use(x.color, 'color', `layers[${i}].shadow[${j}].color`));
      use(L.font, 'font', `layers[${i}].font`);
    });
    if (!spec.v) spec.v = 1;
    return { ok: !errors.length, spec: errors.length ? null : spec, errors };
  }
  // spec có lớp chữ gắn '{text}' (chữ sửa được ở Thuộc tính, mặc định lấy từ s.text)
  // thời gian tới lúc mọi lớp đã vào xong (giây): ảnh xem trước chụp sau mốc này, cảnh chèn mới dài hơn mốc này
  const shadowsOf = L => (Array.isArray(L.shadow) ? L.shadow : L.shadow ? [L.shadow] : []);
  const settle = spec => Math.max(spec?.dur || 0.4, ...(spec?.layers || []).map(L => (L.in && L.in !== 'none' ? (L.delay || 0) + (L.dur || 0.4) : 0)));
  const hasText = spec => !!spec?.layers?.some(L => L.k === 'text' && L.text.includes('{text}'));

  // ---------- vẽ ----------
  const brandOf = o => {
    const B = o?.brand || (typeof BR === 'function' ? BR() : {}) || {};
    // giá trị thương hiệu có thể mang ngoặc kép ('"Bungee", sans-serif'): đổi sang ngoặc đơn trước khi vào style="…"
    const q = v => (typeof v === 'string' ? v.replace(/"/g, "'").replace(/[<>\\;{}]/g, '') : '');
    return { primary: q(B.primary) || '#FF5A36', accent: q(B.accent) || '#FFD84A', dark: q(B.dark) || '#111214', light: q(B.light) || '#FFFFFF',
      muted: q(B.muted) || '#A7A9B0', font: q(B.font) || 'var(--sans)', disp: q(B.disp) || 'var(--disp)', logo: typeof B.logo === 'string' ? B.logo : '' };
  };
  function colorOf(v, spec, B, d = 'transparent') {
    if (typeof v !== 'string') return d;
    if (v.startsWith('$')) v = spec.vars?.[v.slice(1)] ?? '';
    if (v.startsWith('@')) { const k = v.slice(1); return BRAND_COLORS.includes(k) && COLOR.test(B[k]) ? B[k] : d; }
    return colorOk(v) ? v : d;
  }
  function fontOf(v, spec, B) {
    if (typeof v !== 'string') return B.font;
    if (v.startsWith('$')) v = spec.vars?.[v.slice(1)] ?? '';
    if (v === '@font') return B.font;
    if (v === '@disp') return B.disp;
    return FAMILY.test(v) ? `'${v}',sans-serif` : B.font;
  }
  const stopsOf = (v, spec, B) => [v.from, ...(v.via ? [v.via] : []), v.to].map(c => colorOf(c, spec, B)).join(',');
  const paintOf = (v, spec, B) => (!isObj(v) ? colorOf(v, spec, B) : v.type === 'radial'
    ? `radial-gradient(50% 50% at ${f1((v.cx ?? .5) * 100)}% ${f1((v.cy ?? .5) * 100)}%,${stopsOf(v, spec, B)})`
    : `linear-gradient(${f1(v.angle ?? 90)}deg,${stopsOf(v, spec, B)})`);
  // chuyển màu cho SVG (SHAPE.gradDef): màu đã chuẩn hoá
  const gradOf = (v, spec, B) => (isObj(v) ? { from: colorOf(v.from, spec, B), to: colorOf(v.to, spec, B), ...(v.via ? { via: colorOf(v.via, spec, B) } : {}),
    angle: v.angle ?? 90, type: v.type || 'linear', cx: v.cx, cy: v.cy } : null);

  const backOut = k => 1 + 2.70158 * Math.pow(k - 1, 3) + 1.70158 * Math.pow(k - 1, 2);
  // trạng thái hoạt ảnh ở tiến độ k (0 = chưa vào, 1 = đã vào): độ mờ, dời (% hộp), scale, scaleX, phần lộ (wipe)
  function animAt(id, k) {
    k = cl(k, 0, 1); const e = 1 - Math.pow(1 - k, 3), r = { o: 1, tx: 0, ty: 0, s: 1, sx: 1, rev: 1 };
    switch (id) {
      case 'fade': r.o = e; break;
      case 'pop': r.o = cl(k * 2, 0, 1); r.s = 0.4 + 0.6 * backOut(k); break;
      case 'slide_l': r.o = e; r.tx = -(1 - e) * 30; break;
      case 'slide_r': r.o = e; r.tx = (1 - e) * 30; break;
      case 'slide_u': r.o = e; r.ty = (1 - e) * 30; break;
      case 'slide_d': r.o = e; r.ty = -(1 - e) * 30; break;
      case 'drop': r.o = cl(k * 3, 0, 1); r.ty = -(1 - backOut(k)) * 60; break;
      case 'wipe': r.rev = e; break;
      case 'grow_x': r.sx = e; break;
    }
    return r;
  }
  function animCss(a, origin = 'center') {
    const tr = [];
    if (a.tx || a.ty) tr.push(`translate(${f1(a.tx)}%,${f1(a.ty)}%)`);
    if (a.s !== 1) tr.push(`scale(${a.s.toFixed(3)})`);
    if (a.sx !== 1) tr.push(`scaleX(${a.sx.toFixed(3)})`);
    return (tr.length ? `transform:${tr.join(' ')};transform-origin:${a.sx !== 1 ? 'left center' : origin};` : '') +
      (a.rev < 1 ? `clip-path:inset(0 ${f1((1 - a.rev) * 100)}% 0 0);` : '');
  }

  // như animCss nhưng theo hộp khối gốc P (toạ độ spec): dời % của P, scale quanh tâm P, lộ dần tới mép phải của P
  const pivotOrigin = (P, sx, sy) => `${f1((P.x + P.w / 2) * sx)}px ${f1((P.y + P.h / 2) * sy)}px`;
  function pivotCss(a, P, sx, sy, b) {
    const tr = [];
    if (a.tx || a.ty) tr.push(`translate(${f1(a.tx / 100 * P.w * sx)}px,${f1(a.ty / 100 * P.h * sy)}px)`);
    if (a.s !== 1) tr.push(`scale(${a.s.toFixed(3)})`);
    if (a.sx !== 1) tr.push(`scaleX(${a.sx.toFixed(3)})`);
    const right = a.rev < 1 ? Math.max(0, b.w - (P.x + P.w * a.rev) * sx) : 0;
    return (tr.length ? `transform:${tr.join(' ')};transform-origin:${a.sx !== 1 ? `${f1(P.x * sx)}px 50%` : pivotOrigin(P, sx, sy)};` : '') +
      (a.rev < 1 ? `clip-path:inset(0 ${f1(right)}px 0 0);` : '');
  }
  let GC = 0; // bộ đếm id chuyển màu SVG: duy nhất giữa các lớp / các cảnh trong cùng trang
  function layerHTML(L, spec, B, sx, sy, lt, text) {
    const sm = Math.min(sx, sy), x = f1((L.x || 0) * sx), y = f1((L.y || 0) * sy), w = f1((L.w ?? spec.w) * sx), h = f1((L.h ?? spec.h) * sy);
    let st = `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;box-sizing:border-box;`;
    if (L.opacity != null) st += `opacity:${L.opacity};`;
    const a = animAt(L.in || 'none', L.in && L.in !== 'none' ? (lt - (L.delay || 0)) / (L.dur || 0.4) : 1);
    const rot = L.rot ? `rotate(${f1(L.rot)}deg)` : '';
    let anim = animCss(a); if (rot) anim = anim.includes('transform:') ? anim.replace('transform:', `transform:${rot} `) : `transform:${rot};` + anim;
    st += anim + (a.o < 1 ? `opacity:${((L.opacity ?? 1) * a.o).toFixed(3)};` : '');
    // S39 M259: nhiều bóng; chữ → text-shadow, hộp → box-shadow (spread, inset), hình / path / đường → chuỗi drop-shadow
    const SH = shadowsOf(L), shOne = (x, box) => `${box && x.inset ? 'inset ' : ''}${f1((x.x || 0) * sm)}px ${f1((x.y || 0) * sm)}px ${f1((x.blur || 0) * sm)}px ${box && x.spread ? `${f1(x.spread * sm)}px ` : ''}${colorOf(x.color, spec, B, 'rgba(0,0,0,.4)')}`;
    const sh = SH.map(x => shOne(x, false)).join(','), shBox = SH.map(x => shOne(x, true)).join(',');
    const blur = L.blur ? `blur(${f1(L.blur * sm)}px)` : '', drops = SH.filter(x => !x.inset).map(x => `drop-shadow(${shOne(x, false)})`).join(' ');
    const filt = (...a) => { const f = a.filter(Boolean).join(' '); return f ? `filter:${f};` : ''; };
    if (L.blend && L.blend !== 'normal') st += `mix-blend-mode:${L.blend};`;
    if (L.backdrop) st += `backdrop-filter:blur(${f1(L.backdrop * sm)}px);-webkit-backdrop-filter:blur(${f1(L.backdrop * sm)}px);`;
    if (L.k === 'text') {
      const al = L.align || 'center', va = { top: 'flex-start', middle: 'center', bottom: 'flex-end' }[L.valign || 'middle'];
      const body = esc(L.text).replace(/\{text\}/g, () => esc(text)); // hàm thay: '$&' trong chữ giá giữ nguyên
      st += `display:flex;align-items:${va};justify-content:${al === 'left' ? 'flex-start' : al === 'right' ? 'flex-end' : 'center'};text-align:${al};` +
        `font-family:${fontOf(L.font, spec, B)};font-size:${f1((L.size || 40) * sm)}px;font-weight:${L.weight || 800};color:${colorOf(L.color, spec, B, '#FFFFFF')};` +
        `line-height:${L.lh || 1.15};white-space:pre-wrap;overflow-wrap:anywhere;` + (L.ls ? `letter-spacing:${f1(L.ls * sm)}px;` : '') +
        (L.upper ? 'text-transform:uppercase;' : '') + (L.italic ? 'font-style:italic;' : '') + (sh ? `text-shadow:${sh};` : '') + filt(blur);
      return `<div style="${st}"><span>${body}</span></div>`;
    }
    if (L.k === 'image') {
      const rr = (L.r ? `border-radius:${f1(L.r * sm)}px;overflow:hidden;` : '') + filt(blur);
      // S37: ảnh giữ chỗ — khung xám có biểu tượng ảnh (như cảnh photo chưa có ảnh), rã ra thành element photo để thay ảnh
      if (L.src === '@ph') return `<div style="${st}${rr}background:linear-gradient(135deg,#2b2f3a,#555b6e);display:flex;align-items:center;justify-content:center;font-size:${f1(Math.min(w, h) * 0.4)}px">🖼️</div>`;
      if (!B.logo || /^(javascript|vbscript):/i.test(B.logo)) return '';
      return `<div style="${st}${rr}"><img src="${esc(B.logo)}" style="width:100%;height:100%;object-fit:${L.fit || 'contain'};display:block" alt=""></div>`;
    }
    if (L.k === 'line') {
      const t = f1(Math.max(1, (L.sw || 4) * sm)), gs = isObj(L.stroke), c = gs ? paintOf(L.stroke, spec, B) : colorOf(L.stroke || (typeof L.fill === 'string' ? L.fill : ''), spec, B, '#FFFFFF');
      return `<div style="${st}${filt(blur, drops)}"><div style="position:absolute;left:0;right:0;top:50%;height:${t}px;margin-top:-${f1(t / 2)}px;${L.dash && !gs ? `border-top:${t}px dashed ${c}` : `background:${c}`};border-radius:${t}px"></div></div>`;
    }
    if (L.k === 'path') { // S39 M259: path SVG trong hộp lớp (viewBox = w×h của lớp theo toạ độ spec, giãn không giữ tỉ lệ), nét không giãn theo
      if (!SHP) return '';
      const lw = L.w ?? spec.w, lh = L.h ?? spec.h, id = `cel${++GC}`, gf = gradOf(L.fill, spec, B), gs = gradOf(L.stroke, spec, B);
      const fill = gf ? `url(#${id})` : L.fill != null ? colorOf(L.fill, spec, B) : 'none';
      const sw = L.sw != null ? L.sw : L.fill == null ? 4 : 0, stroke = gs ? `url(#${id}s)` : colorOf(L.stroke, spec, B, '#FFFFFF');
      const defs = gf || gs ? `<defs>${gf ? SHP.gradDef(id, gf) : ''}${gs ? SHP.gradDef(`${id}s`, gs) : ''}</defs>` : '';
      const stw = sw > 0 ? ` stroke="${stroke}" stroke-width="${f1(sw * sm)}" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"${L.dash ? ` stroke-dasharray="${f1(sw * sm * 2)} ${f1(sw * sm * 2.2)}"` : ''}` : '';
      return `<div style="${st}${filt(blur, drops)}"><svg width="${w}" height="${h}" viewBox="0 0 ${f1(lw)} ${f1(lh)}" preserveAspectRatio="none" style="display:block;overflow:visible">${defs}<path d="${L.d}" fill="${fill}"${stw}/></svg></div>`;
    }
    if (GEOM[L.k]) { // S35 M243: lớp hình — SVG từ SHAPE.geomSVG, bóng bằng drop-shadow (không box-shadow vì hình không phải hộp)
      if (!SHP) return '';
      const so = STROKE_ONLY.has(L.k), sw = L.sw != null ? L.sw : so ? 6 : 0, grad = gradOf(L.fill, spec, B), sgrad = gradOf(L.stroke, spec, B);
      const fill = so ? 'none' : grad ? grad.from : L.fill != null ? colorOf(L.fill, spec, B) : L.k === 'marker' ? B.accent : 'transparent';
      const stroke = sgrad ? sgrad.from : colorOf(L.stroke || (so && typeof L.fill === 'string' ? L.fill : ''), spec, B, so ? B.accent : '#FFFFFF');
      const g = { fill, stroke, sw: sw * sm, dash: L.dash ? 'dash' : 'solid', radius: (L.r ?? (L.k === 'tag' ? 12 : 28)) * sm, sides: L.sides, points: L.points, inner: L.inner, tail: L.tail, tail_at: L.tail_at, grad: !so && grad ? grad : null, sgrad, gid: `cel${++GC}` };
      return `<div style="${st}${filt(blur, drops)}">${SHP.geomSVG(GEOM[L.k], w, h, g)}</div>`;
    }
    const rad = L.k === 'pill' ? '9999px' : L.k === 'round' ? `${f1((L.r ?? 24) * sm)}px` : '0';
    st += `background:${L.fill != null ? paintOf(L.fill, spec, B) : 'transparent'};border-radius:${rad};`;
    // S39 M259: viền chuyển màu = lớp con đệm sw, nền chuyển màu, mask khoét phần nội dung (giữ bo góc của hộp)
    const gb = L.sw && isObj(L.stroke) ? `<div style="position:absolute;inset:0;border-radius:inherit;padding:${f1(L.sw * sm)}px;background:${paintOf(L.stroke, spec, B)};` +
      '-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;pointer-events:none"></div>' : '';
    if (L.sw && !gb) st += `border:${f1(L.sw * sm)}px ${L.dash ? 'dashed' : 'solid'} ${colorOf(L.stroke, spec, B, '#FFFFFF')};`;
    if (shBox) st += `box-shadow:${shBox};`;
    return `<div style="${st}${filt(blur)}">${gb}</div>`;
  }

  // Hộp mặc định khi cảnh chưa có card: giữa khung, theo tỉ lệ spec (tối đa 70% bề ngang)
  function boxOf(s, spec, W = [720, 1280]) {
    const c = isObj(s.card) ? s.card : {}, num = (v, d) => (Number.isFinite(+v) && v !== '' && v != null ? +v : d);
    const w0 = spec ? Math.min(spec.w, W[0] * 0.7) : 300, h0 = spec ? w0 * spec.h / spec.w : 160;
    return { x: num(c.x, (W[0] - w0) / 2), y: num(c.y, (W[1] - h0) / 2), w: Math.max(1, num(c.w, w0)), h: Math.max(1, num(c.h, h0)) };
  }

  // html của cảnh tại thời điểm t (lt = t − t0). o.brand / o.stage cho Node; trong trình duyệt lấy BR() và STAGE_WH.
  function render(s, t, lt, o = {}) {
    const W = o.stage || (typeof STAGE_WH !== 'undefined' && STAGE_WH) || [720, 1280];
    const r = check(s.spec), spec = r.spec, b = boxOf(s, spec, W), cid = s.cid ? ` data-cid="${esc(s.cid)}"` : '';
    const box = `left:${f1(b.x)}px;top:${f1(b.y)}px;width:${f1(b.w)}px;height:${f1(b.h)}px;`;
    if (!r.ok) return { front: `<div class="abs"${cid} title="Element riêng lỗi" style="${box}border:2px dashed rgba(255,90,54,.8);box-sizing:border-box"></div>`, errors: r.errors };
    const B = brandOf(o), sx = b.w / spec.w, sy = b.h / spec.h, d = spec.dur || 0.4;
    // s.anim (vào) / s.anim_out (ra) của bộ chung thay spec.in / spec.out khi có; s.anim_loop cộng thêm
    const an = FXR && (typeof s.anim === 'string' || s.anim_out || s.anim_loop) ? FXR.animOf(s) : null;
    const regIn = !!(an?.in && FXR.get('anim_in', an.in.type));
    const aIn = animAt(regIn ? 'none' : spec.in || 'fade', regIn || spec.in === 'none' ? 1 : lt / d);
    const end = Number.isFinite(+s.t1) ? +s.t1 : Infinity, ko = !an?.out && spec.out && spec.out !== 'none' ? cl((end - t) / d, 0, 1) : 1;
    const aOut = animAt(an?.out ? 'none' : spec.out || 'none', ko);
    const a = { o: aIn.o * aOut.o, tx: aIn.tx + aOut.tx, ty: aIn.ty + aOut.ty, s: aIn.s * aOut.s, sx: aIn.sx * aOut.sx, rev: Math.min(aIn.rev, aOut.rev) };
    const rf = an ? FXR.animAt({ in: regIn ? an.in : null, out: an.out, loop: an.loop }, lt, end - t, {}) : null;
    if (rf) { a.o *= rf.o; a.rev = Math.min(a.rev, rf.clip); }
    let css = spec.pivot ? pivotCss(a, spec.pivot, sx, sy, b) : animCss(a);
    if (rf?.tr) css = css.includes('transform:') ? css.replace('transform:', `transform:${rf.tr} `) : `transform:${rf.tr};` + css + (spec.pivot ? `transform-origin:${pivotOrigin(spec.pivot, sx, sy)};` : '');
    if (rf?.fl) css += `filter:${rf.fl};`;
    const text = typeof s.text === 'string' ? s.text : '';
    const inner = spec.layers.map(L => layerHTML(L, spec, B, sx, sy, lt, text)).join('');
    return { front: `<div class="abs"${cid} style="${box}opacity:${a.o.toFixed(3)};${css}">${inner}</div>` };
  }
  // S31 M217: s.anim_delay (giây, FX.delayOf) dời cả element: ẩn tới t0 + trễ, rồi spec.in / s.anim chạy như cảnh bắt đầu lúc đó
  const celem = (s, t, lt) => { const dl = FXR ? FXR.delayOf(s) : 0; return lt < dl ? { front: '' } : render(s, t, lt - dl); };

  const api = { KINDS, ANIMS, OUTS, BLENDS, MAX_LAYERS, MAX_VARS, MAX_SHADOWS, check, hasText, settle, render, boxOf, animAt, colorOk, fontOk };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof MODULES !== 'undefined') MODULES.celem = celem;
  if (root) root.CELEM = api;
})(typeof window !== 'undefined' ? window : null);
