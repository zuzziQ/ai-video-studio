// Bộ chuyển gói slate (engine/slate.js), S31 M222: chữ LED, chữ neon, thẻ media, thẻ kết.
// C44: media_card giữ khối module cho thẻ b-roll (lines rỗng), title_card giữ nền đen + nét quét + pill logo (tiêu đề tô trong suốt
// để bố cục không đổi, câu hỏi rỗng); chữ rã thành text element. Chữ phát sáng: ruột là text element, quầng là celem chữ trong suốt.
// frame_grid (khung video), diagram (nút chạy theo keyframe), logo_row (logo đen trên ô trắng: icon element chỉ có logo trắng) chưa rã.
(function (X) {
  if (!X) return;
  const { base, text, box, delay, rgba, r1, len, SANS, SERIF } = X.H;
  const SL = { led: '#FF8A1E', neon: '#FF3348' };
  const safe = v => String(v ?? '').replace(/["<>;{}\\]/g, '').trim();
  const DISP = 'Montserrat';

  // Chữ LED: bảng tối (celem) + chữ màu LED đục 80 % (gần độ sáng của mặt nạ chấm)
  function led_text(s, ctx) {
    const b = base(s, ctx, 'Chữ LED'), size = s.size || 74, x = s.x ?? ctx.W / 2, y = s.y ?? 400, col = safe(s.color) || SL.led;
    const t = String(s.text || 'TIN SHOCK'), w = len(t) * size * .76, out = [];
    if (s.panel !== false) {
      const pw = w + size * .44, ph = size * 1.24;
      out.push(box(b, 'Bảng LED', x - pw / 2, y - ph / 2, pw, ph, [{ k: 'round', x: 0, y: 0, w: pw, h: ph, r: 6, fill: 'rgba(12,10,9,.72)' }], { anim: 'fade' }));
    }
    out.push(text(b, delay({ text: t, x, y, size, lh: 1, weight: 900, style: 'dark', color: rgba(col, .8), font: DISP, anim: 'type' }, .02), s.hideCaptions ?? false));
    return { elements: out, missing: ['mặt nạ chấm LED trên chữ và chấm nền bảng', 'giãn chữ .06em', 'quầng cam: chữ màu LED đục 80 % thay mặt nạ chấm'] };
  }

  // Chữ neon: quầng đỏ nhiều lớp (celem chữ trong suốt) + ruột chữ text element
  function neon_text(s, ctx) {
    const b = base(s, ctx, 'Chữ neon'), size = s.size || 80, x = s.x ?? ctx.W / 2, y = s.y ?? 400, col = safe(s.color) || SL.neon;
    const t = String(s.text || 'đáng sợ'), font = safe(s.font) || 'var(--sans)', weight = s.weight || 800;
    const w = len(t) * size * .62 + size, h = size * 1.7;
    const cf = font === 'var(--sans)' ? 'Be Vietnam Pro' : font.split(',')[0].replace(/'/g, '').trim();
    const lay = (blur, a) => ({ k: 'text', x: 0, y: 0, w, h, text: '{text}', font: cf, size, weight, color: 'transparent', lh: 1.3, shadow: { x: 0, y: 0, blur, color: rgba(col, a) } });
    const out = [box(b, 'Quầng neon', x - w / 2, y - h / 2, w, h, [lay(4, 1), lay(12, 1), lay(26, 1), lay(48, .67), lay(80, .4)], { text: t, anim: 'fade' }),
      text(b, { text: t, x, y, size, lh: 1.3, weight, style: 'dark', color: safe(s.core) || '#FF4D61', font: font === 'var(--sans)' ? SANS : font, anim: 'fade' }, s.hideCaptions ?? false)];
    return { elements: out, missing: ['nghiêng −3°', 'nhấp nháy khi bật', 'quầng là bản chép chữ: sửa chữ thì sửa cả celem quầng'] };
  }

  // Thẻ media: giữ khối module cho thẻ b-roll (lines rỗng), mỗi dòng lines[] thành một text element cùng kiểu
  function media_card(s, ctx) {
    const b = base(s, ctx, 'Thẻ media'), rest = { ...s, grp: b.grp, grp_name: b.grp_name, lines: [] }; delete rest.cid;
    const out = [rest];
    for (const L of s.lines || []) {
      if (!L || !String(L.text ?? '').trim()) continue;
      const { t, out: _o, cid, hidden, ...o } = L;
      out.push(text(b, delay({ ...o, x: L.x ?? ctx.W / 2, text: String(L.text) }, Math.max(0, (t ?? s.t0) - b.t0)), s.hideCaptions ?? false));
    }
    return { elements: out, missing: ['thẻ b-roll giữ khối module (C44)'] };
  }

  // Thẻ kết: giữ nền, nét quét, pill logo (tiêu đề trong suốt giữ bố cục); tiêu đề (mỗi phần một màu) và câu hỏi rã thành chữ
  function title_card(s, ctx) {
    const b = base(s, ctx, 'Thẻ kết'), y = s.y ?? 560, cx = ctx.W / 2;
    const parts0 = v => {
      if (Array.isArray(v)) return v.length ? v : null;
      const str = String(v || '').trim().replace(/\s+/g, ' ').toUpperCase(); if (!str) return null;
      const sp = str.indexOf(' ');
      return sp < 0 ? [{ text: str, color: '#fff' }] : [{ text: str.slice(0, sp + 1), color: '#fff' }, { text: str.slice(sp + 1), color: '#FF7A2E', italic: true }];
    };
    const ps = parts0(s.title) || parts0(ctx.title) || []; // M399: không có tiêu đề thì không hiện chữ mẫu
    const avail = ctx.W - 80, bs = s.size || 50, n = len(ps.map(p => p.text).join('')) || 1;
    let fz = Math.min(bs, Math.floor(avail / (n * .62))); const wrap = fz < 32; if (wrap) fz = Math.min(bs, 40);
    const rest = { ...s, grp: b.grp, grp_name: b.grp_name, title: ps.length ? ps.map(p => ({ ...p, color: 'transparent' })) : [{ text: '' }], question: '' }; delete rest.cid;
    const out = [rest], hc = s.hideCaptions ?? true, lhT = 1.22, missing = ['nền / nét quét / pill logo giữ khối module (C44)'];
    const ty = y + fz * lhT / 2;
    if (!ps.length) { /* không tiêu đề */ } else if (wrap) {
      out.push(text(b, delay({ text: ps.map(p => p.text).join(''), x: cx, y: r1(y + fz * 1.12), w: avail, lh: 1.12, size: fz, weight: 900, style: 'dark', color: safe(ps[0].color) || '#fff', anim: 'fade' }, .05), hc));
      missing.push('tiêu đề hai dòng một màu');
    } else {
      const ws = ps.map(p => len(p.text) * fz * .74), tot = ws.reduce((a, c) => a + c, 0);
      let xx = cx - tot / 2;
      ps.forEach((p, i) => {
        const L = { text: String(p.text), x: r1(xx), y: r1(ty), align: 'left', size: fz, lh: lhT, weight: p.weight || 900, italic: !!p.italic, style: 'dark', color: safe(p.color) || '#fff', anim: 'fade' };
        if (p.font) L.font = safe(p.font);
        out.push(text(b, delay(L, .05 + i * .05), hc)); xx += ws[i];
      });
    }
    const q = s.question ?? 'Bạn thấy sao?';
    if (String(q).trim()) {
      const pillH = s.pill === false ? 0 : 22 + 16 + 40 * 1.33;
      const qy = y + (wrap ? fz * 1.12 * 2 : fz * lhT) + 36 + pillH + 26 + 36 * 1.33 / 2;
      out.push(text(b, delay({ text: String(q), x: cx, y: r1(qy), size: 36, lh: 1.33, weight: 500, italic: true, style: 'dark', color: '#FFFFFF', font: SERIF, anim: 'fade' }, .7), hc));
    }
    return { elements: out, missing };
  }

  X.add({ led_text, neon_text, media_card, title_card });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
