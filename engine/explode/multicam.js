// Bộ chuyển gói multicam (engine/packs/multicam.js, S31 M226): mc_names (tên lower-third theo từng cú máy) và mc_topic (thanh tập / chủ đề).
// Dựng lại hết bằng element (celem nền + text). Bỏ: mc_switch, mc_split (bố cục video camera, không chữ), mc_reaction (khung PIP video người nghe),
// mc_wave (sóng âm theo mức âm). Cam / cuts lấy từ chính scene, không có thì từ mc_switch trong ctx.scenes, không có nữa thì hai cam mặc định của gói.
(function (X) {
  if (!X) return;
  const { base, text, box, delay, r1, len, rgba, tokF } = X.H;
  const CAM_COLORS = ['#FFB020', '#3DD6FF', '#B78CFF'], DEF_CAMS = [
    { media: 'aroll', name: 'Người dẫn', title: 'Host', face: { x: 50, y: 38 } },
    { media: 'aroll', name: 'Khách mời', title: 'Chuyên gia', face: { x: 50, y: 34 }, zoom: 1.45, flip: true }];
  const FONT = "'Be Vietnam Pro',sans-serif", PLATE = 'rgba(10,12,18,.84)', WHITE = '#F5F7FA';
  const isHex = c => /^#[0-9a-f]{6}$/i.test(String(c || ''));
  const font = (B, s) => (s.font ? X.H.clean(s.font) : tokF(B, 'font', FONT));
  // màu cam: cam.color, rồi màu thương hiệu (cam 0 primary, cam 1 accent), rồi bảng mặc định của gói (giá trị cụ thể để tính ánh sáng)
  const camCol = (cam, i, B) => { const c = (cam && cam.color) || (i === 0 ? B.primary : i === 1 ? B.accent : null) || CAM_COLORS[i % 3]; return isHex(c) ? c : CAM_COLORS[i % 3]; };
  const camOf = c => (c == null ? 0 : c.cam ?? 0);
  // cams + cuts như rig() của gói: scene, rồi mc_switch / mc_split trong ctx.scenes, rồi mặc định (đổi cam mỗi 4 s)
  function rig(s, ctx) {
    const r = (ctx.scenes || []).find(x => x && !x.hidden && (x.type === 'mc_switch' || x.type === 'mc_split') && (x.cams || x.cuts)) || {};
    const cams = s.cams || r.cams || DEF_CAMS;
    let cuts = s.cuts || r.cuts;
    if (!cuts || !cuts.length) {
      cuts = []; const t0 = r.t0 ?? s.t0 ?? 0, t1 = r.t1 ?? s.t1 ?? t0 + 4;
      for (let t = t0, i = 0; t < t1; t += 4, i++) cuts.push({ t, cam: i % Math.min(2, cams.length) });
    }
    return { cams, cuts: cuts.slice().sort((a, b) => a.t - b.t) };
  }

  // Tên lower-third: mỗi cú máy (hoặc lần đầu cam lên hình, mode first) một nhóm chữ trong khoảng [a, b] như module: vạch màu cam, thẻ tên (+ nhãn CAM n), thẻ chức danh.
  function mc_names(s, ctx) {
    const B = ctx.brand || {}, b0 = base(s, ctx, 'Tên người nói'), v = ctx.H > ctx.W, { cams, cuts } = rig(s, ctx), ft = font(B, s), out = [];
    const hold = s.hold ?? 3, mode = s.mode || 'first', size = s.size || (v ? 34 : 30), x = s.x ?? (v ? 40 : 60), y = s.y ?? (v ? 760 : 540);
    cuts.forEach((cut, i) => {
      const cur = camOf(cut), next = cuts[i + 1] ? cuts[i + 1].t : Infinity;
      if (typeof cur !== 'number' || next <= b0.t0) return;
      let first = true;
      for (let j = 0; j < i; j++) if (camOf(cuts[j]) === cur && (cuts[j + 1] ? cuts[j + 1].t : Infinity) > b0.t0) first = false;
      if (mode === 'first' && !first) return;
      const a = Math.max(b0.t0, cut.t) + (s.delay ?? .25), e = Math.min(a + (mode === 'every' && !first ? 1.8 : hold), next - .05, b0.t1);
      if (a >= b0.t1 || e - a < .1) return;
      const cam = cams[cur] || {}, col = camCol(cam, cur, B), b = { ...b0, t0: r1(a * 100) / 100, t1: r1(e * 100) / 100 };
      const name = String(cam.name || `Cam ${cur + 1}`), tag = s.cam_tag === false ? '' : `CAM ${cur + 1}`, ttl = cam.title ? String(cam.title) : '';
      const tagS = size * .42, tagW = tag ? len(tag) * tagS * .76 + .9 * tagS + 3 : 0, nameW = len(name) * size * .6;
      const nH = size * 1.51, nW = size + nameW + (tag ? size * .4 + tagW : 0), tS = size * .5, tH = tS * 1.2 + tS * .56, tW = len(ttl) * tS * .8 + 1.4 * tS;
      const H = nH + (ttl ? 6 + tH : 0), top = y - H / 2, cx = x + 17, delayT = .08;
      out.push(box(b, `Vạch ${name}`, x, top, 7, H, [{ k: 'round', x: 0, y: 0, w: 7, h: H, r: 3.5, fill: col, shadow: { x: 0, y: 0, blur: 16, color: rgba(col, .7) } }], { anim: 'wipe', hideCaptions: false }));
      out.push(delay(box(b, `Thẻ tên ${name}`, cx, top, nW, nH, [{ k: 'round', x: 0, y: 0, w: nW, h: nH, r: 10, fill: PLATE },
        ...(tag ? [{ k: 'round', x: nW - .5 * size - tagW, y: nH / 2 - tagS * .8, w: tagW, h: tagS * 1.6, r: 6, stroke: rgba(col, .7), sw: 1.5 }] : [])], { anim: 'wipe', hideCaptions: false }), delayT));
      out.push(text(b, delay({ text: name, x: r1(cx + .5 * size), y: r1(top + nH * .49), align: 'left', size, lh: 1.15, weight: 800, color: WHITE, font: ft, anim: 'fade' }, .2), false));
      if (tag) out.push(text(b, delay({ text: tag, x: r1(cx + nW - .5 * size - tagW / 2), y: r1(top + nH / 2), size: r1(tagS), lh: 1, weight: 800, color: col, font: ft, anim: 'fade' }, .3), false));
      if (ttl) {
        const ty = top + nH + 6;
        out.push(delay(box(b, `Chức danh ${name}`, cx, ty, tW, tH, [{ k: 'round', x: 0, y: 0, w: tW, h: tH, r: 8, fill: col }], { anim: 'slide_l', hideCaptions: false }), .25));
        out.push(text(b, delay({ text: ttl, x: r1(cx + tW / 2), y: r1(ty + tH / 2), size: r1(tS), lh: 1, weight: 800, upper: true, color: '#0B0B0E', font: ft, anim: 'fade' }, .4), false));
      }
    });
    return { elements: out, missing: ['vạch chiều cao co giãn thay bằng quét ngang', 'giãn chữ nhãn CAM / chức danh', 'cam lấy từ scene hoặc mc_switch cùng ctx, thiếu thì dùng hai cam mặc định'] };
  }

  // Thanh tập / chủ đề: nền thẻ + pill tập (celem), mốc chương, chữ tập / tên chương hiện tại / đếm i/n (mỗi chương một text theo khoảng của nó).
  // Thanh tiến độ chạy suốt scene (động, dài hơn giới hạn 2 s của hoạt ảnh celem) bỏ: chỉ còn rãnh + mốc chương.
  function mc_topic(s, ctx) {
    const B = ctx.brand || {}, b = base(s, ctx, 'Thanh chủ đề'), v = ctx.H > ctx.W, ft = font(B, s), acc = isHex(s.color || B.primary) ? (s.color || B.primary) : CAM_COLORS[0], out = [];
    const ch = (s.chapters && s.chapters.length ? s.chapters : [{ t: b.t0, title: s.title || 'Chủ đề hôm nay' }]).slice().sort((p, q) => p.t - q.t);
    const w = s.w || (v ? 640 : 760), x = s.x ?? ctx.W / 2, y = s.y ?? (v ? 150 : 46), size = s.size || (v ? 24 : 22), xl = x - w / 2, dur = Math.max(.1, b.t1 - b.t0);
    const rowH = 2.16 * size, H = rowH + 10, top = y - H / 2, pf = size * .72, ep = String(s.episode || 'TẬP 1'), pillH = 1.26 * size;
    const pillW = 1.2 * pf + .55 * pf + .35 * pf + len(ep) * pf * .78, px = xl + 1 + .45 * size, py = top + rowH / 2 - pillH / 2, dot = .55 * pf;
    const trk = { x: .6 * size, y: rowH + 7, w: w - 1.2 * size }, layers = [
      { k: 'round', x: 0, y: 0, w, h: rowH, r: .7 * size, fill: PLATE, stroke: 'rgba(255,255,255,.12)', sw: 1 },
      { k: 'pill', x: px - xl, y: py - top, w: pillW, h: pillH, fill: acc },
      { k: 'round', x: px - xl + .6 * pf, y: py - top + pillH / 2 - dot / 2, w: dot, h: dot, r: dot / 2, fill: '#E8202A', stroke: 'rgba(255,255,255,.6)', sw: 1.5 },
      { k: 'round', x: trk.x, y: trk.y, w: trk.w, h: 3, r: 1.5, fill: 'rgba(255,255,255,.18)' },
      ...ch.slice(1).map(q => ({ k: 'rect', x: trk.x + Math.min(1, Math.max(0, (q.t - b.t0) / dur)) * trk.w, y: trk.y - 2, w: 2, h: 7, fill: 'rgba(255,255,255,.7)' }))];
    out.push(box(b, 'Thanh chủ đề', xl, top, w, H, layers, { anim: 'slide_d', hideCaptions: false }));
    out.push(text(b, delay({ text: ep, x: r1(px + 1.2 * pf + .9 * pf + len(ep) * pf * .78 / 2 - .6 * pf), y: r1(py + pillH / 2), size: r1(pf), lh: 1, weight: 800, color: '#0B0B0E', font: ft, anim: 'fade' }, .15), false));
    const tl = px + pillW + .5 * size, cnt = ch.length > 1 ? len(`${ch.length}/${ch.length}`) * size * .7 * .6 : 0, maxW = xl + w - 1 - .45 * size - cnt - .5 * size - tl, cy = top + rowH / 2;
    ch.forEach((c, i) => {
      const a = i === 0 ? b.t0 : Math.min(b.t1 - .1, Math.max(b.t0, c.t)), e = ch[i + 1] ? Math.min(b.t1, Math.max(b.t0, ch[i + 1].t)) : b.t1;
      if (e - a < .1) return;
      const bb = { ...b, t0: r1(a * 100) / 100, t1: r1(e * 100) / 100 }, d = i === 0 ? .3 : .05, title = String(c.title ?? '');
      out.push(text(bb, delay({ text: title, x: r1(tl), y: r1(cy), align: 'left', size: Math.max(8, Math.min(size, X.H.fitPx(title, size, maxW, .56))), lh: 1.2, weight: 700, color: WHITE, font: ft, anim: i === 0 ? 'fade' : 'slide_u' }, d), false));
      if (ch.length > 1) out.push(text(bb, delay({ text: `${i + 1}/${ch.length}`, x: r1(xl + w - 1 - .45 * size), y: r1(cy), align: 'right', size: r1(size * .7), lh: 1, weight: 700, color: 'rgba(245,247,250,.62)', font: ft, anim: 'fade' }, d), false));
    });
    return { elements: out, missing: ['thanh tiến độ chạy suốt scene (chỉ còn rãnh + mốc chương)', 'độ rộng chữ đo xấp xỉ', 'chữ chương cũ trượt ra thay bằng đổi chữ'] };
  }

  X.add({ mc_names, mc_topic });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
