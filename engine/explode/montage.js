// Bộ chuyển rã module gói montage (engine/packs/montage.js, S31 M222): mt_vec_headline, mt_vec_label dựng lại hết (celem + chữ);
// mt_pov_kinetic giữ khối module (C44: trang tối, lưới, cửa sổ tròn chiếu video, lines rỗng) và rã thẻ kicker + từng dòng chữ.
// `*từ*` (chữ nhấn) tách thành chữ riêng cùng dòng. Không rã nhóm "quanh mặt" (mt_prop_note, mt_quote_card, mt_polaroid,
// mt_label_tape, mt_prop_bars): vị trí tính từ TL.face lúc render (C44: giữ module), toạ độ rã cố định sẽ đè mặt video khác.
(function (X) {
  if (!X) return;
  const { base, text, box, delay, r1, len, tokC, SERIF } = X.H;
  const F = { sans: "'Inter Tight','Be Vietnam Pro',sans-serif", disp: "'Montserrat','Be Vietnam Pro',sans-serif" };
  // `a *b c* d` → [{ t: 'a', hi: false }, { t: 'b c', hi: true }, { t: 'd', hi: false }] (theo từ, giữ thứ tự)
  function runs(v) {
    const out = []; let on = false;
    for (const w0 of String(v ?? '').split(/\s+/).filter(Boolean)) {
      let w = w0, hi = on;
      if (w.startsWith('*')) { hi = true; on = true; w = w.slice(1); }
      if (w.endsWith('*')) { on = false; w = w.slice(0, -1); }
      if (w) out.push({ w, hi });
    }
    return out;
  }
  // xếp từ thành dòng (ngắt theo maxW), mỗi dòng gom các đoạn cùng kiểu: [{ w, runs: [{ t, hi, dx, w }] }]; em(hi) = độ rộng ký tự / cỡ
  function flow(ws, size, em, maxW = Infinity, sp = .26) {
    const wd = o => len(o.w) * size * em(o.hi), S = size * sp, lines = [];
    let cur = [], cw = 0;
    for (const o of ws) { const ww = wd(o); if (cur.length && cw + S + ww > maxW) { lines.push(cur); cur = []; cw = 0; } cw += (cur.length ? S : 0) + ww; cur.push(o); }
    if (cur.length) lines.push(cur);
    return lines.map(L => {
      const rs = []; let x = 0;
      L.forEach((o, i) => { if (i) x += S; const last = rs[rs.length - 1], ww = wd(o);
        if (last && last.hi === o.hi) { last.t += ' ' + o.w; last.w = x + ww - last.dx; } else rs.push({ t: o.w, hi: o.hi, dx: x, w: ww }); x += ww; });
      return { w: x, runs: rs };
    });
  }

  // POV: trang chữ động (cover). Trang tối + lưới + cửa sổ tròn giữ khối module (lines rỗng, kicker bỏ); kicker là thẻ celem, mỗi dòng rã
  // thành chữ (đoạn *nhấn* màu chanh). Khối chữ canh trái ở x, tâm dọc ở y như module.
  function mt_pov_kinetic(s, ctx) {
    const B = ctx.brand || {}, acc = s.color || tokC(B, 'primary', '#A6FF00'), b = base(s, ctx, 'Chữ POV'), hc = s.hideCaptions ?? true;
    const lines = (s.lines || ['39 phút nữa', 'mà mình *vẫn trễ*']).map(x => (typeof x === 'string' ? { text: x } : x)), sz = s.size || 64, pipOn = s.pip !== false;
    const x = s.x ?? 56, cy = s.y ?? (pipOn ? ctx.H * .58 : ctx.H * .45), kH = s.kicker ? 40 + 18 + 4 : 0;
    const Ht = kH + lines.reduce((a, L) => a + (L.size || sz) * 1.2, 0);
    let yy = cy - Ht / 2;
    const rest = { ...s, grp: b.grp, grp_name: b.grp_name, lines: [], kicker: '' }; delete rest.cid;
    const out = [rest];
    if (s.kicker) {
      const kt = String(s.kicker).toUpperCase(), kw = 32 + len(kt) * 24 * .72;
      out.push(delay(box(b, 'Thẻ POV', x, yy, kw, 40, [{ k: 'round', x: 0, y: 0, w: kw, h: 40, r: 8, fill: acc },
        { k: 'text', x: 0, y: 0, w: kw, h: 40, text: '{text}', font: 'JetBrains Mono', size: 24, weight: 800, color: '#111111', lh: 1, ls: 24 * .12, upper: true }], { text: kt, anim: 'fade', hideCaptions: hc }), .05));
      yy += kH;
    }
    lines.forEach((L, i) => {
      const ls = L.size || sz, at = L.at ?? .15 + i * .45, ln = flow(runs(L.text), ls, () => .58)[0], yc = r1(yy + ls * .6);
      if (ln) for (const r of ln.runs) out.push(text(b, delay({ text: r.t, x: r1(x + r.dx), y: yc, align: 'left', size: ls, lh: 1.2, weight: 900, italic: false,
        style: 'dark', color: r.hi ? acc : '#FFFFFF', font: F.sans, anim: 'pop' }, at), hc));
      yy += ls * 1.2;
    });
    return { elements: out, missing: ['tách màu RGB khi chữ đập vào', 'giãn chữ âm −.035em', 'trang tối / lưới / cửa sổ tròn chiếu video giữ khối module (C44)'] };
  }

  // Hoạt hình: tiêu đề serif trên tấm kem bo góc (dark: tấm tối); ngắt dòng như module (rộng tối đa w, mặc định 620), đoạn *nhấn* nghiêng màu đồng.
  function mt_vec_headline(s, ctx) {
    const dk = !!s.dark, sz = s.size || 50, hc = s.hideCaptions ?? true, raw = String(s.text || 'Cây mọc theo *hai hướng*');
    const b = base(s, ctx, `Tiêu đề ${raw.replace(/\*/g, '').slice(0, 24)}`), maxW = (s.w || 620) - 68;
    const lines = flow(runs(raw), sz, hi => (hi ? .5 : .56), maxW, .28), lh = sz * 1.22;
    const w = Math.min(maxW, Math.max(...lines.map(L => L.w))) + 68, h = lines.length * lh + 48, cx = s.x ?? ctx.W / 2, cy = s.y ?? 250, x0 = cx - w / 2, y0 = cy - h / 2;
    const out = [box(b, 'Tấm tiêu đề', x0, y0, w, h, [{ k: 'round', x: 0, y: 0, w, h, r: 22, fill: dk ? 'rgba(27,20,16,.86)' : 'rgba(247,239,224,.93)',
      shadow: { x: 0, y: 14, blur: 40, color: `rgba(0,0,0,${dk ? .45 : .18})` } }], { anim: 'pop' })];
    let wi = 0;
    lines.forEach((L, li) => {
      const lx = cx - L.w / 2, yc = r1(y0 + 22 + li * lh + lh / 2);
      for (const r of L.runs) {
        out.push(text(b, delay({ text: r.t, x: r1(lx + r.dx), y: yc, align: 'left', size: sz, lh: 1.22, weight: 600, italic: r.hi, style: 'dark',
          color: r.hi ? (dk ? '#E7C27A' : '#9A6A22') : (dk ? '#F4EAD8' : '#2A1F18'), font: SERIF, anim: 'fade' }, (s.at ?? .12) + wi * (s.stagger ?? .11)), hc));
        wi += r.t.split(' ').length;
      }
    });
    return { elements: out, missing: ['từng từ hiện ra khỏi mờ (blur) thay bằng từng đoạn mờ dần', 'độ rộng chữ serif đo xấp xỉ (ngắt dòng có thể khác)'] };
  }

  // Hoạt hình: nhãn chỉ vào hình. Chấm + vòng + đường dẫn là một celem (đường xoay theo góc), nhãn bo góc là celem, chữ rã (đoạn *nhấn* serif nghiêng).
  function mt_vec_label(s, ctx) {
    const x = s.x ?? 470, y = s.y ?? 1000, dx = s.dx ?? 120, dy = s.dy ?? -90, dk = s.dark ?? y > 640, sz = s.size || 28, raw = String(s.text || 'công sức thầm lặng');
    const col = dk ? '#C9A15B' : '#5A3E2B', b = base(s, ctx, `Nhãn ${raw.replace(/\*/g, '').slice(0, 24)}`), hc = s.hideCaptions ?? false;
    const estW = len(raw.replace(/\*/g, '')) * sz * .56 + 40;
    const lx = dx < 0 ? Math.max(14 + estW, x + dx) : Math.min(ctx.W - 14 - estW, x + dx), ly = y + dy, L = Math.hypot(lx - x, dy), ang = Math.atan2(dy, lx - x) * 180 / Math.PI;
    const x0 = Math.min(x, lx) - 20, y0 = Math.min(y, ly) - 20, bw = Math.abs(lx - x) + 40, bh = Math.abs(dy) + 40, px = x - x0, py = y - y0;
    const mx = (x + lx) / 2 - x0, my = (y + ly) / 2 - y0;
    const out = [box(b, 'Chấm + đường dẫn', x0, y0, bw, bh, [
      { k: 'line', x: mx - L / 2, y: my - 5, w: L, h: 10, sw: 3, stroke: col, rot: r1(ang), in: 'grow_x', delay: .12, dur: .35 },
      { k: 'round', x: px - 18, y: py - 18, w: 36, h: 36, r: 18, sw: 2, stroke: col, opacity: .5, in: 'pop', dur: .25 },
      { k: 'round', x: px - 9, y: py - 9, w: 18, h: 18, r: 9, fill: col, in: 'pop', dur: .25 }])];
    const ln = flow(runs(raw), sz, hi => (hi ? .52 : .62), Infinity, .45)[0] || { w: 0, runs: [] }, pw = ln.w + 36, ph = sz * 1.15 + 20, pl = dx < 0 ? lx - pw : lx;
    out.push(delay(box(b, 'Nhãn', pl, ly - ph / 2, pw, ph, [{ k: 'round', x: 0, y: 0, w: pw, h: ph, r: 12, fill: dk ? 'rgba(244,234,216,.95)' : '#2A1F18',
      shadow: { x: 0, y: 8, blur: 20, color: 'rgba(0,0,0,.3)' } }], { anim: 'pop' }), .4));
    for (const r of ln.runs) out.push(text(b, delay({ text: r.t, x: r1(pl + 18 + r.dx), y: r1(ly), align: 'left', size: sz, lh: 1.15, weight: r.hi ? 600 : 800, italic: r.hi,
      style: 'dark', color: dk ? '#2A1F18' : '#F4EAD8', font: r.hi ? SERIF : F.disp, anim: 'pop' }, .45), hc));
    return { elements: out, missing: ['nhãn phóng từ mép gần chấm thay bằng pop', 'độ rộng nhãn đo xấp xỉ'] };
  }

  X.add({ mt_pov_kinetic, mt_vec_headline, mt_vec_label });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
