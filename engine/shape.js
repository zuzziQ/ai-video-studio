// Hình khối (S20 M144, mở rộng S35 M242): cảnh `shape` vẽ bằng SVG đúng hộp s.card. Loại (s.shape):
//   cơ bản: rect · rounded · pill (viên thuốc) · circle (tròn / elip theo hộp) · triangle · polygon (s.sides 3–12) · star (s.points 4–12, s.inner 0.2–0.9)
//   đường: line · arrow · arrow2 (2 đầu) · divider (vạch chia) · khung & nhấn: frame (viền rỗng) · corners (4 góc khung, s.corner = độ dài góc) · marker (dải bút dạ) · circle_mark (vòng khoanh vẽ tay, xác định)
//   nhãn: bubble (bong bóng thoại, s.tail 'left'|'right'|'bottom') · tag (nhãn vát góc + lỗ tròn).
// Trường: card {x, y, w, h} (px thiết kế, góc trên trái) · fill (màu hoặc {from, to, angle} = chuyển màu) · stroke · stroke_w · radius (rounded/pill/frame/bubble/tag) ·
//   dash 'solid'|'dash'|'dot' · shadow {x, y, blur, color} (CSS drop-shadow trên div, không url()) · opacity 0..1 (marker mặc định .85) ·
//   anim 'fade'|'pop'|'wipe' (mặc định fade) hoặc id vào của bộ chung FX (M205), anim_dur / anim_out / anim_loop (FX.animOf). Không có anim_out thì Ra là phong bì chung
//   của engine.js (mọi cảnh overlay mờ dần quanh t1); xoay: s.rot qua applyRot (data-cid). Nét nằm trong hộp (thụt nửa độ dày).
// geomSVG(kind, w, h, opts) là hàm thuần dùng chung với engine/celem.js (lớp ellipse/tri/poly/star/arrow/bubble/bracket/marker/tag): màu đã chuẩn hoá do bên gọi.
// Studio: features/64_shapes.js, tay nắm cạnh nhờ StageCore.GEO.shape = 'card' (features/09_stage.core.js). Chạy trong trình duyệt (MODULES.shape) và trong Node
// (module.exports) cho scripts/tests/s20_shape.test.mjs, s35_shapes.test.mjs. Spec: references/modules.md mục "shape".
(function (root) {
  const KINDS = ['rect', 'rounded', 'circle', 'line', 'arrow', 'pill', 'triangle', 'polygon', 'star', 'arrow2', 'divider', 'frame', 'corners', 'marker', 'circle_mark', 'bubble', 'tag'];
  const LINEY = new Set(['line', 'arrow', 'arrow2', 'divider']); // đường mỏng: không nền, hộp thấp
  const OUTLINE = new Set([...LINEY, 'frame', 'corners', 'circle_mark']); // chỉ có nét (không nền): màu chính là màu nét
  const DSW = { line: 8, arrow: 8, arrow2: 8, divider: 4, frame: 6, corners: 6, circle_mark: 8 }; // độ dày nét mặc định theo loại (hình kín: 0)
  const DRAD = { frame: 0, tag: 12, bubble: 28 }; // bo góc mặc định (loại khác 32 như trước)
  const DASHES = ['solid', 'dash', 'dot'], TAILS = ['left', 'right', 'bottom'];
  // Hộp mặc định khi cảnh chưa có card: [dọc 720×1280, ngang 1280×720] — giữ khớp CARD_DEF.shape của StageCore.
  const DEF = [{ x: 210, y: 490, w: 300, h: 300 }, { x: 490, y: 210, w: 300, h: 300 }];
  const DUR = { fade: .25, pop: .32, wipe: .4 };
  const num = (v, d) => (v != null && v !== '' && Number.isFinite(+v) ? +v : d);
  const cl = (v, a, b) => Math.min(b, Math.max(a, v));
  // Màu đi thẳng vào thuộc tính SVG: chỉ nhận dạng màu CSS (#hex, rgb()/hsl(), tên, var(--x)), còn lại dùng mặc định.
  // S31 M217: '@primary|@accent|@dark|@light|@muted' = màu của bộ thương hiệu (FX.brandTok), đổi lúc vẽ nên theo brand đang dùng.
  const color = (v, d) => (v = typeof v === 'string' && v[0] === '@' && FXR ? FXR.brandTok(v, 'color') : v, typeof v === 'string' && /^(#[0-9a-f]{3,8}|(rgba?|hsla?)\([\d\s.,%/]+\)|[a-z]{3,20}|var\(--[\w-]+\))$/i.test(v.trim()) ? v.trim() : d);
  const f1 = v => Math.round(v * 10) / 10;
  // S28 M205: bộ anim chung (engine/fx_registry.js). Trong trình duyệt là window.FX, trong Node require.
  const FXR = typeof FX !== 'undefined' ? FX : typeof require === 'function' ? require('./fx_registry.js') : null;

  function shapeBox(s, landscape = false) {
    const c = { ...DEF[landscape ? 1 : 0], ...(s.card || {}) };
    return { x: num(c.x, 0), y: num(c.y, 0), w: Math.max(1, num(c.w, 300)), h: Math.max(1, num(c.h, 300)) };
  }
  // Trường đã chuẩn hoá (mặc định theo loại hình): đường / mũi tên chỉ có nét, hình kín có nền và nét tuỳ chọn.
  function shapeProps(s) {
    const kind = KINDS.includes(s.shape) ? s.shape : 'rect', outl = OUTLINE.has(kind);
    const stroke = color(s.stroke, outl ? color(s.fill, '#FFFFFF') : '#FFFFFF');
    const p = {
      kind,
      fill: outl ? 'none' : s.fill === 'none' ? 'none' : color(s.fill, kind === 'marker' ? '#FFE94A' : '#FFD84A'), // design-token-ok: màu mặc định của hình trong video
      stroke,
      sw: cl(num(s.stroke_w, DSW[kind] ?? 0), 0, 200),
      radius: cl(num(s.radius, DRAD[kind] ?? 32), 0, 2000),
      opacity: cl(num(s.opacity, kind === 'marker' ? .85 : 1), 0, 1),
      anim: DUR[s.anim] || FXR?.get('anim_in', s.anim) ? s.anim : 'fade',
    };
    // Trường mới (S35 M242) chỉ thêm khi có / thuộc loại đó, để cảnh cũ ra đúng bộ khoá như trước.
    if (!outl && s.fill && typeof s.fill === 'object') { // chuyển màu {from, to, angle}
      const from = color(s.fill.from, p.fill === 'none' ? '#FFD84A' : p.fill), to = color(s.fill.to, from);
      p.grad = { from, to, angle: cl(num(s.fill.angle, 90), 0, 360) };
    }
    if (DASHES.includes(s.dash) && s.dash !== 'solid') p.dash = s.dash;
    if (s.shadow && typeof s.shadow === 'object') p.shadow = { x: cl(num(s.shadow.x, 0), -200, 200), y: cl(num(s.shadow.y, 8), -200, 200), blur: cl(num(s.shadow.blur, 16), 0, 200), color: color(s.shadow.color, 'rgba(0,0,0,.45)') };
    if (kind === 'polygon') p.sides = Math.round(cl(num(s.sides, 6), 3, 12));
    if (kind === 'star') { p.points = Math.round(cl(num(s.points, 5), 4, 12)); p.inner = cl(num(s.inner, .5), .2, .9); }
    if (kind === 'corners' && s.corner != null) p.corner = cl(num(s.corner, 0), 0, 2000);
    if (kind === 'bubble') { p.tail = TAILS.includes(s.tail) ? s.tail : 'bottom'; if (Number.isFinite(+s.tail_at) && s.tail_at !== '' && s.tail_at != null) p.tail_at = cl(+s.tail_at, 0, 1); }
    return p;
  }
  // ---- hình học thuần (S35 M242): dùng chung cho cảnh shape và lớp của celem; màu do bên gọi chuẩn hoá ----
  // nét đứt / chấm: chấm dùng dasharray 0 + đầu tròn
  const dashOf = (dash, lw) => (dash === 'dash' ? ` stroke-dasharray="${f1(lw * 2)} ${f1(lw * 2.2)}"` : dash === 'dot' ? ` stroke-dasharray="0 ${f1(Math.max(lw, 2) * 2)}"` : '');
  // lệnh đường: [['M', x, y], ['L', x, y], ['Q', cx, cy, x, y], ['Z']] → chuỗi d, có biến đổi điểm tuỳ chọn
  const pathD = (cmds, map) => cmds.map(([c, ...n]) => {
    n = n.slice();
    if (map) for (let i = 0; i < n.length; i += 2) { const q = map(n[i], n[i + 1]); n[i] = q[0]; n[i + 1] = q[1]; }
    return c + n.map(f1).join(' ');
  }).join('');
  // Bong bóng: thân bo góc + đuôi tam giác dưới đáy trong hệ cục bộ A×B (A dọc cạnh, B vuông góc); map đổi về toạ độ thật.
  // S39: độ sâu đuôi theo cạnh ngắn của hộp (đuôi trái / phải của bong bóng ngang không còn sâu theo bề ngang).
  // at (0–1, tuỳ chọn) = vị trí mũi đuôi dọc cạnh tính theo u của hệ cục bộ; không có = sát góc như trước.
  function bubbleCmds(A, B, radius, at) {
    const th = Math.min(B * .3, Math.max(10, Math.min(A, B) * .22)), bw = A, bh = B - th, r = Math.max(0, Math.min(radius, bw / 2, bh / 2));
    const tb = Math.min(bw * .22, Math.max(12, th * 1.1)), lo = r, hi = Math.max(r, bw - r - tb);
    const xl = Number.isFinite(at) ? Math.max(lo, Math.min(at * bw, hi)) : Math.max(r, Math.min(r + bw * .06, bw - r - tb));
    return [['M', r, 0], ['L', bw - r, 0], ['Q', bw, 0, bw, r], ['L', bw, bh - r], ['Q', bw, bh, bw - r, bh], ['L', xl + tb, bh], ['L', xl, bh + th], ['L', xl, bh],
      ['L', r, bh], ['Q', 0, bh, 0, bh - r], ['L', 0, r], ['Q', 0, 0, r, 0], ['Z']];
  }
  // Chuyển màu SVG theo hộp (objectBoundingBox). linear: góc kiểu CSS (0 = lên, 90 = sang phải). S39 M259: type 'radial' (elip chạm
  // 4 cạnh như CSS radial-gradient(50% 50% at cx cy)), tâm cx / cy 0–1, via = màu giữa (điểm dừng 0 / .5 / 1). Màu do bên gọi chuẩn hoá.
  function gradDef(id, g) {
    const st = [g.from, ...(g.via ? [g.via] : []), g.to].map((c, i, a) => `<stop offset="${f1(i / (a.length - 1))}" stop-color="${c}"/>`).join('');
    if (g.type === 'radial') return `<radialGradient id="${id}" cx="${f1(num(g.cx, .5))}" cy="${f1(num(g.cy, .5))}" r="0.5">${st}</radialGradient>`;
    const r = (num(g.angle, 90) * Math.PI) / 180, dx = Math.sin(r) / 2, dy = -Math.cos(r) / 2;
    return `<linearGradient id="${id}" x1="${f1(.5 - dx)}" y1="${f1(.5 - dy)}" x2="${f1(.5 + dx)}" y2="${f1(.5 + dy)}">${st}</linearGradient>`;
  }
  function geomSVG(kind, w, h, o = {}) {
    w = Math.max(1, num(w, 1)); h = Math.max(1, num(h, 1));
    const sgid = o.sgrad ? `${o.gid || 'shg0'}s` : ''; // S39 M259: nét chuyển màu (lớp celem có stroke {from, to})
    const sw = Math.max(0, num(o.sw, 0)), hs = sw / 2, stroke = sgid ? `url(#${sgid})` : o.stroke || '#FFFFFF', fillc = o.fill || 'none';
    const iw = Math.max(0, w - sw), ih = Math.max(0, h - sw), ix = hs, iy = hs, cx = w / 2, cy = h / 2, mn = Math.min(iw, ih);
    const gid = o.grad ? (o.gid || 'shg0') : '', fill = o.grad ? `url(#${gid})` : fillc;
    const dot = o.dash === 'dot', da = sw > 0 ? dashOf(o.dash, sw) : '', cap = dot ? ' stroke-linecap="round"' : '';
    const st = sw > 0 ? ` stroke="${stroke}" stroke-width="${f1(sw)}"${da}${cap}` : '';
    const stj = sw > 0 ? ` stroke="${stroke}" stroke-width="${f1(sw)}" stroke-linejoin="round"${da}${cap}` : '';
    const lw = Math.max(1, sw), dl = dashOf(o.dash, lw); // nét cho loại đường (độ dày tối thiểu 1)
    const pts = a => a.map(q => `${f1(q[0])},${f1(q[1])}`).join(' ');
    const defs = o.grad || sgid ? `<defs>${o.grad ? gradDef(gid, o.grad) : ''}${sgid ? gradDef(sgid, o.sgrad) : ''}</defs>` : '';
    const rr = (rx, fl) => `<rect x="${f1(ix)}" y="${f1(iy)}" width="${f1(iw)}" height="${f1(ih)}"${rx ? ` rx="${f1(Math.max(0, rx - hs))}"` : ''} fill="${fl}"${st}/>`;
    let body;
    if (kind === 'circle') body = `<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(Math.max(0, w / 2 - hs))}" ry="${f1(Math.max(0, h / 2 - hs))}" fill="${fill}"${st}/>`;
    else if (kind === 'line') body = `<line x1="${f1(hs)}" y1="${f1(cy)}" x2="${f1(w - hs)}" y2="${f1(cy)}" stroke="${stroke}" stroke-width="${f1(lw)}"${dl} stroke-linecap="round"/>`;
    else if (kind === 'divider') body = `<line x1="0" y1="${f1(cy)}" x2="${f1(w)}" y2="${f1(cy)}" stroke="${stroke}" stroke-width="${f1(lw)}"${dl} stroke-linecap="${dot ? 'round' : 'butt'}"/>`;
    else if (kind === 'arrow' || kind === 'arrow2') {
      const two = kind === 'arrow2', hl = Math.min(w * (two ? .35 : .5), Math.max(lw * 3, 24)), hh = Math.min(h / 2, hl * .6), my = h / 2;
      const head = (x0, x1) => `<polygon points="${f1(x0)},${f1(my)} ${f1(x1)},${f1(my - hh)} ${f1(x1)},${f1(my + hh)}" fill="${stroke}" stroke="${stroke}" stroke-width="${f1(Math.min(lw, 4))}" stroke-linejoin="round"/>`;
      body = `<line x1="${f1(two ? hl - 1 : lw / 2)}" y1="${f1(my)}" x2="${f1(w - hl + 1)}" y2="${f1(my)}" stroke="${stroke}" stroke-width="${f1(lw)}"${dl} stroke-linecap="round"/>` + head(w, w - hl) + (two ? head(0, hl) : '');
    } else if (kind === 'pill') body = rr(mn / 2 + hs, fill);
    else if (kind === 'rounded') body = rr(Math.min(num(o.radius, 32), Math.min(w, h) / 2), fill);
    else if (kind === 'frame') body = rr(Math.min(num(o.radius, 0), Math.min(w, h) / 2), 'none');
    else if (kind === 'triangle') body = `<polygon points="${pts([[ix + iw / 2, iy], [ix + iw, iy + ih], [ix, iy + ih]])}" fill="${fill}"${stj}/>`;
    else if (kind === 'polygon' || kind === 'star') {
      const star = kind === 'star', n = Math.round(cl(num(star ? o.points : o.sides, star ? 5 : 6), star ? 4 : 3, 12)), k = cl(num(o.inner, .5), .2, .9), a = [];
      for (let i = 0; i < (star ? n * 2 : n); i++) { // đỉnh đầu hướng lên; sao xen bán kính ngoài / trong
        const th = star ? (Math.PI * i) / n : (2 * Math.PI * i) / n, f = star && i % 2 ? k : 1;
        a.push([cx + (iw / 2) * f * Math.sin(th), cy - (ih / 2) * f * Math.cos(th)]);
      }
      body = `<polygon points="${pts(a)}" fill="${fill}"${stj}/>`;
    } else if (kind === 'corners') { // 4 góc khung hình chữ L
      const L = cl(num(o.corner, 0) || mn * .22, Math.min(4, mn / 2), Math.max(1, mn / 2)), x1 = ix + iw, y1 = iy + ih;
      const d = `M${f1(ix)} ${f1(iy + L)}L${f1(ix)} ${f1(iy)}L${f1(ix + L)} ${f1(iy)}M${f1(x1 - L)} ${f1(iy)}L${f1(x1)} ${f1(iy)}L${f1(x1)} ${f1(iy + L)}` +
        `M${f1(x1)} ${f1(y1 - L)}L${f1(x1)} ${f1(y1)}L${f1(x1 - L)} ${f1(y1)}M${f1(ix + L)} ${f1(y1)}L${f1(ix)} ${f1(y1)}L${f1(ix)} ${f1(y1 - L)}`;
      body = `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${f1(lw)}"${dl} stroke-linecap="round" stroke-linejoin="round"/>`;
    } else if (kind === 'marker') { // dải bút dạ: hình bình hành lệch nhẹ
      body = `<polygon points="${pts([[ix + iw * .02, iy + ih * .05], [ix + iw, iy], [ix + iw * .985, iy + ih], [ix, iy + ih * .95]])}" fill="${fill}"${stj}/>`;
    } else if (kind === 'circle_mark') { // vòng khoanh vẽ tay: xoắn ốc nhẹ ~1.08 vòng, lệch nhịp xác định, không random
      const a = [], N = 56, rx = Math.max(0, iw / 2 / 1.03), ry = Math.max(0, ih / 2 / 1.03);
      for (let i = 0; i <= N; i++) {
        const u = (i / N) * 1.08, th = -Math.PI * .6 + u * 2 * Math.PI, f = (1 - .07 * u) * (1 + .018 * Math.sin(3 * th));
        a.push([cx + rx * f * Math.cos(th), cy + ry * f * Math.sin(th)]);
      }
      body = `<polyline points="${pts(a)}" fill="none" stroke="${stroke}" stroke-width="${f1(lw)}"${dl} stroke-linecap="round" stroke-linejoin="round"/>`;
    } else if (kind === 'bubble') { // đuôi dưới dựng trực tiếp; đuôi trái / phải là bản chuyển vị (đổi x↔y) của đuôi dưới
      const tail = TAILS.includes(o.tail) ? o.tail : 'bottom', rad = num(o.radius, 28);
      const A = tail === 'bottom' ? iw : ih, B = tail === 'bottom' ? ih : iw;
      // tail_at: mũi đuôi tính từ trái (đuôi dưới) / từ trên (đuôi trái, phải); hệ cục bộ của đuôi trái / phải chạy từ dưới lên
      const ta = Number.isFinite(+o.tail_at) && o.tail_at !== '' && o.tail_at != null ? cl(+o.tail_at, 0, 1) : NaN;
      const cmds = bubbleCmds(A, B, rad, Number.isNaN(ta) ? undefined : tail === 'bottom' ? ta : 1 - ta);
      const map = tail === 'bottom' ? (u, v) => [ix + u, iy + v] : tail === 'right' ? (u, v) => [ix + v, iy + A - u] : (u, v) => [ix + B - v, iy + A - u];
      body = `<path d="${pathD(cmds, map)}" fill="${fill}"${stj}/>`;
    } else if (kind === 'tag') { // nhãn vát góc trái + lỗ tròn (fill-rule evenodd)
      const cut = Math.min(ih * .5, iw * .3), r = Math.max(0, Math.min(num(o.radius, 12), ih / 2, (iw - cut) / 2)), hr = Math.max(1, Math.min(ih * .11, 14)), hx = ix + cut + hr * .6 + Math.min(ih * .08, 10);
      const d = pathD([['M', ix + cut, iy], ['L', ix + iw - r, iy], ['Q', ix + iw, iy, ix + iw, iy + r], ['L', ix + iw, iy + ih - r], ['Q', ix + iw, iy + ih, ix + iw - r, iy + ih], ['L', ix + cut, iy + ih], ['L', ix, cy], ['Z']]) +
        `M${f1(hx + hr)} ${f1(cy)}A${f1(hr)} ${f1(hr)} 0 1 0 ${f1(hx - hr)} ${f1(cy)}A${f1(hr)} ${f1(hr)} 0 1 0 ${f1(hx + hr)} ${f1(cy)}Z`;
      body = `<path d="${d}" fill-rule="evenodd" fill="${fill}"${stj}/>`;
    } else body = rr(0, fill); // rect (và loại lạ)
    return `<svg width="${f1(w)}" height="${f1(h)}" viewBox="0 0 ${f1(w)} ${f1(h)}" style="display:block;overflow:visible" xmlns="http://www.w3.org/2000/svg">${defs}${body}</svg>`;
  }
  // SVG của hình trong hộp w×h theo trường đã chuẩn hoá của shapeProps; nét nằm trong hộp (thụt nửa độ dày) để khung chọn của Studio khớp hình nhìn thấy.
  // gid = id duy nhất cho chuyển màu (chỉ dùng khi p.grad).
  function shapeSVG(p, w, h, gid) { return geomSVG(p.kind, w, h, { ...p, gid }); }
  // Hoạt ảnh vào theo thời gian trong cảnh lt (giây): độ mờ, scale, phần lộ ra từ trái (wipe). Ra do phong bì chung lo.
  function shapeAnim(anim, lt) {
    const d = DUR[anim] || DUR.fade, k = cl(lt / d, 0, 1);
    if (anim === 'pop') { const b = 1 + 2.70158 * Math.pow(k - 1, 3) + 1.70158 * Math.pow(k - 1, 2); return { o: cl(k * 2, 0, 1), s: .4 + .6 * b, reveal: 1 }; }
    const e = 1 - Math.pow(1 - k, 3);
    if (anim === 'wipe') return { o: 1, s: 1, reveal: e };
    return { o: e, s: 1, reveal: 1 };
  }
  // id chuyển màu duy nhất: băm (cid + loại + màu) + bộ đếm, nhiều hình cùng khung / cùng cid không đè nhau
  let GC = 0;
  function gradId(s, p) {
    let h = 0; const k = `${s.cid || ''}|${p.kind}|${p.grad.from}|${p.grad.to}|${p.grad.angle}`;
    for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) | 0;
    return `shg${(h >>> 0).toString(36)}_${GC++}`;
  }
  function shape(s, t, lt) {
    const dl = FXR ? FXR.delayOf(s) : 0; // S31 M217: trễ vào (ẩn tới t0 + anim_delay, rồi mới Vào)
    if (lt < dl) return { front: '' };
    lt -= dl;
    const W = typeof STAGE_WH !== 'undefined' && STAGE_WH ? STAGE_WH : null;
    const b = shapeBox(s, W ? W[0] > W[1] : false), p = shapeProps(s), legacy = !!DUR[p.anim];
    const a = legacy ? shapeAnim(p.anim, lt) : { o: 1, s: 1, reveal: 1 };
    // Vào kiểu cũ (fade / pop / wipe) vẽ như trước; vào loại khác, Ra (tắt ở t1) và Lặp lấy từ bộ chung
    const an = FXR ? FXR.animOf(s, 'fade') : { in: null, out: null, loop: null };
    const r = FXR && (!legacy || an.out || an.loop)
      ? FXR.animAt(legacy ? { in: null, out: an.out, loop: an.loop } : an, lt, s.t1 != null && Number.isFinite(+s.t1) ? s.t1 - t : Infinity, {}) : null;
    const cid = s.cid ? ` data-cid="${s.cid}"` : '';
    const rev = Math.min(a.reveal, r ? r.clip : 1);
    const clip = rev < 1 ? `clip-path:inset(-50% ${f1((1 - rev) * 100)}% -50% -50%);` : '';
    const trs = [a.s !== 1 ? `scale(${a.s.toFixed(3)})` : '', r?.tr || ''].filter(Boolean).join(' ');
    const tr = trs ? `transform:${trs};` : '';
    const sh = p.shadow ? `drop-shadow(${f1(p.shadow.x)}px ${f1(p.shadow.y)}px ${f1(p.shadow.blur)}px ${p.shadow.color})` : '';
    const fls = [sh, r?.fl].filter(Boolean).join(' '), fl = fls ? `filter:${fls};` : '';
    return { front: `<div class="abs"${cid} style="left:${f1(b.x)}px;top:${f1(b.y)}px;width:${f1(b.w)}px;height:${f1(b.h)}px;opacity:${(p.opacity * a.o * (r ? r.o : 1)).toFixed(3)};${tr}${fl}${clip}">${shapeSVG(p, b.w, b.h, p.grad ? gradId(s, p) : '')}</div>` };
  }
  const api = { KINDS, LINEY, OUTLINE, DEF, shapeBox, shapeProps, shapeSVG, geomSVG, gradDef, gradId, shapeAnim, shape };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof MODULES !== 'undefined') MODULES.shape = shape;
  if (root) root.SHAPE = api;
})(typeof window !== 'undefined' ? window : null);
