// S31 M226: bộ chuyển gói news còn lại (engine/packs/news.js): ident kênh, badge TRỰC TIẾP, banner TIN NÓNG, bản đồ, ticker.
// Phần động (quả địa cầu quay, dải sọc chạy, bản đồ + ghim, dải chữ cuộn) giữ một scene module "phần còn lại" (C44, trường chữ bỏ); nhãn, chữ, thẻ rã
// thành celem / text. Đồng hồ của badge LIVE rã thành số đứng yên (module không tách được đồng hồ chạy). news_headline / news_lowerthird ở explode.js.
(function (X) {
  if (!X) return;
  const { r1, len, base, text, box, delay, nwPal, nwLogo, scaler } = X.H;
  const COND = 'Oswald';
  // chữ một dòng: <br> / xuống dòng gộp thành dấu cách (module esc() cũng hiện một dòng)
  const one = t => String(t ?? '').replace(/<br\s*\/?>|\s+/gi, ' ').trim();
  // phần module giữ lại: bỏ cid, đưa vào nhóm, đè trường chữ bằng giá trị rỗng an toàn
  const rest = (s, b, over) => { const r = { ...s, grp: b.grp, grp_name: b.grp_name, ...over }; delete r.cid; return r; };
  const nlines = (t, size, em, w) => Math.max(1, Math.ceil(len(t) * size * em / Math.max(40, w)));

  // Ident kênh (phủ khung): nền xanh, quả địa cầu, dải đỏ / vàng giữ module (chữ bỏ); logo kênh, tên kênh, nhãn chương trình, dòng phụ rã.
  function news_intro(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, P = nwPal(B, s), W = ctx.W, H = ctx.H, hc = s.hideCaptions ?? true;
    const chan = one(s.channel || B.name || 'TIN TỨC 24H'), prog = one(s.name || 'BẢN TIN 60 GIÂY'), sub = one(s.sub);
    const b = base(s, ctx, `Ident ${chan}`), cx = W / 2, cy = H * .44, ls = v ? 150 : 128, top = cy - ls / 2 - 30;
    const cs = v ? 44 : 40, ps = v ? 30 : 26, ss = v ? 22 : 20, out = [rest(s, b, { channel: ' ', name: ' ', sub: '' })];
    out.push(...nwLogo(b, P, s.logo || B.logo, B.name || chan, cx - ls / 2, top, ls, .25, hc));
    const cyT = top + ls + 34 + cs * 1.25 / 2;
    out.push(text(b, delay({ text: chan, x: r1(cx), y: r1(cyT), size: cs, lh: 1.25, weight: 900, italic: false, style: 'dark', color: '#FFFFFF', font: P.disp, anim: 'slide_u' }, .7), hc));
    const ph = 12 + ps * 1.35, pw = 52 + len(prog) * ps * .66, py = top + ls + 34 + cs * 1.25 + 12;
    out.push(delay(box(b, 'Chương trình', cx - pw / 2, py, pw, ph, [{ k: 'rect', x: 0, y: 0, w: pw, h: ph, fill: P.gold },
      { k: 'text', x: 0, y: 0, w: pw, h: ph, text: '{text}', font: P.dispC, size: ps, weight: 800, color: P.navy, lh: 1.35 }], { text: prog, anim: 'wipe', hideCaptions: hc }), .7));
    if (sub) out.push(text(b, delay({ text: sub, x: r1(cx), y: r1(py + ph + 16 + ss * 1.4 / 2), size: ss, lh: 1.4, weight: 600, italic: false, style: 'dark', color: 'rgba(255,255,255,.85)', font: P.font, anim: 'fade' }, 1), hc));
    return { elements: out, missing: ['quả địa cầu quay, tia sáng quét, dải đỏ / vàng giữ trong khối module', 'ánh quét trên logo và logo lật xoay', 'quét thoát cuối cảnh chỉ chạy ở khối module', 'giãn chữ tên kênh'] };
  }

  // Badge TRỰC TIẾP: ô logo (nếu có), nhãn đỏ có chấm trắng, đồng hồ (số đứng yên), chip địa điểm. x = mép trái, y = tâm dọc.
  function news_live(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, P = nwPal(B, s), hc = s.hideCaptions ?? false, k = (s.size ?? 100) / 100;
    const label = one(s.label || 'TRỰC TIẾP'), place = one(s.place), m = /(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(s.clock || '20:00:00') || [0, 20, 0, 0];
    const clock = `${String(m[1]).padStart(2, '0')}:${m[2]}:${m[3] || '00'}`, b = base(s, ctx, `Trực tiếp ${label}`);
    const h = v ? 46 : 40, fs = v ? 22 : 19, x = s.x ?? (v ? 30 : 36), y = s.y ?? (v ? 162 : 46), S = q => q * k, out = [];
    let xx = x;
    if (s.logo || B.logo) { out.push(...nwLogo(b, { ...P, red: P.navy, redV: P.navyV }, s.logo || B.logo, B.name, xx, y - S(h) / 2, S(h), 0, hc)); xx += S(h + 8); }
    const lw = 32 + 12 + 10 + len(label) * fs * .82;
    out.push(delay(box(b, 'Nhãn trực tiếp', xx, y - S(h) / 2, S(lw), S(h), [{ k: 'rect', x: 0, y: 0, w: S(lw), h: S(h), fill: P.red, shadow: { x: 0, y: S(6), blur: S(18), color: 'rgba(0,0,0,.35)' } },
      { k: 'round', x: S(16), y: S(h / 2 - 6), w: S(12), h: S(12), r: S(6), fill: '#FFFFFF', shadow: { x: 0, y: 0, blur: S(10), color: '#FFFFFF' } },
      { k: 'text', x: S(38), y: 0, w: S(lw - 38 - 16), h: S(h), text: '{text}', font: P.dispC, size: S(fs), weight: 900, color: '#FFFFFF', lh: 1, align: 'left' }], { text: label, anim: 'pop', hideCaptions: hc }), 0));
    xx += S(lw);
    const cw = 28 + 8 * (fs + 2) * .5;
    out.push(delay(box(b, 'Đồng hồ', xx, y - S(h) / 2, S(cw), S(h), [{ k: 'rect', x: 0, y: 0, w: S(cw), h: S(h), fill: rgba2(P.navyV, .92) },
      { k: 'text', x: 0, y: 0, w: S(cw), h: S(h), text: '{text}', font: COND, size: S(fs + 2), weight: 600, color: '#FFFFFF', lh: 1 }], { text: clock, anim: 'wipe', hideCaptions: hc }), .2));
    xx += S(cw);
    if (place) {
      const pw = 28 + len(place) * (fs - 2) * .8;
      out.push(delay(box(b, 'Địa điểm', xx, y - S(h) / 2, S(pw), S(h), [{ k: 'rect', x: 0, y: 0, w: S(pw), h: S(h), fill: 'rgba(255,255,255,.92)' },
        { k: 'text', x: 0, y: 0, w: S(pw), h: S(h), text: '{text}', font: P.dispC, size: S(fs - 2), weight: 800, color: P.navy, lh: 1 }], { text: place, anim: 'wipe', hideCaptions: hc }), .35));
    }
    return { elements: out, missing: ['đồng hồ chạy từng giây thành số đứng yên', 'chấm trắng nhấp nháy thành chấm sáng cố định', 'giãn chữ nhãn'] };
  }
  const rgba2 = (c, a) => X.H.rgba(c, a);

  // Banner TIN NÓNG: dải sọc chạy + quầng còi giữ module (chữ bỏ); chữ nhãn lớn, chip phụ, hộp chữ tin trắng rã.
  function news_breaking(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, P = nwPal(B, s), W = ctx.W, hc = s.hideCaptions ?? false, k = (s.size ?? 100) / 100;
    const label = one(s.label || 'TIN NÓNG'), sub = one(s.sub || 'BREAKING NEWS'), txt = one(s.text);
    const b = base(s, ctx, `Tin nóng ${label}`), y = s.y ?? (v ? 330 : 300), bh = (v ? 132 : 118) * k, out = [rest(s, b, { label: ' ', sub: ' ', text: '' })];
    const fs = Math.round((v ? 84 : 78) * k * (label.length > 10 ? .8 : 1));
    out.push(text(b, delay({ text: label, x: r1(W / 2), y: r1(y), size: fs, lh: 1.12, weight: 900, italic: true, style: 'dark', color: '#FFFFFF', font: P.disp, anim: 'pop' }, .12), hc));
    const ss = Math.round((v ? 20 : 18) * k), sh = ss * 1.35 + 8, sw = 32 + len(sub) * ss * .95, sx = v ? 40 : 120;
    out.push(delay(box(b, 'Nhãn phụ', sx, y - bh / 2 - (v ? 40 : 36) * k, sw, sh, [{ k: 'rect', x: 0, y: 0, w: sw, h: sh, fill: P.navy },
      { k: 'text', x: 0, y: 0, w: sw, h: sh, text: '{text}', font: P.dispC, size: ss, weight: 800, color: P.gold, lh: 1.35 }], { text: sub, anim: 'wipe', hideCaptions: hc }), .4));
    if (txt) {
      const tx = v ? 24 : 120, tw = W - 2 * tx, ts = Math.round((v ? 28 : 26) * k), tl = nlines(txt, ts, .6, tw - 40), th = tl * ts * 1.32 + (v ? 24 : 20);
      out.push(delay(box(b, 'Chữ tin', tx, y + bh / 2 + 10, tw, th, [{ k: 'rect', x: 0, y: 0, w: tw, h: th, fill: '#FFFFFF', shadow: { x: 0, y: 12, blur: 28, color: 'rgba(0,0,0,.35)' } },
        { k: 'text', x: 20, y: 0, w: tw - 40, h: th, text: '{text}', font: P.dispC, size: ts, weight: 800, color: P.navy, lh: 1.32 }], { text: txt, anim: 'wipe', hideCaptions: hc }), .55));
    }
    return { elements: out, missing: ['chữ nhãn lao vào từ to + mờ thành bật nhanh', 'rung dải khi chữ vào', 'đèn còi, dải sọc chạy, emoji 🚨 giữ trong khối module', 'giãn chữ nhãn phụ'] };
  }

  // Bản đồ địa điểm: bản đồ + ghim rơi + thẻ trắng giữ module (chữ bỏ); bảng thông tin: nhãn đỏ, tên nơi, dòng phụ, toạ độ rã. x, y = tâm thẻ.
  function news_map(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, P = nwPal(B, s), hc = s.hideCaptions ?? false, k = (s.size ?? 100) / 100;
    const place = one(s.place || 'Hà Nội'), label = one(s.label || 'ĐỊA ĐIỂM'), sub = one(s.sub), coord = one(s.coord);
    const b = base(s, ctx, `Bản đồ ${place}`), M = v ? 210 : 190, cw = v ? 640 : 600, iw = cw - M - 52, pad = v ? 22 : 18;
    const pfs = Math.round((v ? 40 : 36) * (place.length > 16 ? .78 : 1)), sfs = v ? 21 : 19, cfs = v ? 17 : 15, gs = v ? 16 : 15;
    const pL = nlines(place, pfs, .68, iw), sL = sub ? nlines(sub, sfs, .52, iw) : 0, chipH = gs * 1.4 + 6;
    const col = chipH + 10 + pL * pfs * 1.2 + (sL ? 4 + sL * sfs * 1.35 : 0) + (coord ? 8 + cfs : 0), Hc = Math.max(M, col + 2 * pad);
    const G = scaler(s.x ?? ctx.W / 2, s.y ?? (v ? 752 : 470), cw, Hc + 6, k), S = G.S, out = [rest(s, b, { place: ' ', label: ' ', sub: '', coord: '' })];
    out.push(box(b, 'Bảng thông tin', G.X(M), G.Y(0), S(cw - M), S(Hc), [{ k: 'rect', x: 0, y: 0, w: S(cw - M), h: S(Hc), fill: '#FFFFFF' }], { anim: 'fade' }));
    const x0 = G.X(M + 26), tw = Math.round(S(iw));
    let yy = (Hc - col) / 2;
    const gw = 24 + (len(label) + 2) * gs * .88;
    out.push(delay(box(b, 'Nhãn địa điểm', x0, G.Y(yy), S(gw), S(chipH), [{ k: 'rect', x: 0, y: 0, w: S(gw), h: S(chipH), fill: P.red },
      { k: 'text', x: 0, y: 0, w: S(gw), h: S(chipH), text: '{text}', font: P.dispC, size: S(gs), weight: 800, color: '#FFFFFF', lh: 1.4 }], { text: `📍 ${label}`, anim: 'pop', hideCaptions: hc }), .5));
    yy += chipH + 10;
    out.push(text(b, delay({ text: place.toUpperCase(), x: r1(x0), y: r1(G.Y(yy + pL * pfs * 1.2 / 2)), w: tw, align: 'left', size: r1(S(pfs)), lh: 1.2, weight: 900, italic: false, style: 'dark', color: P.navy, font: P.disp, anim: 'slide_l' }, .6), hc));
    yy += pL * pfs * 1.2;
    if (sub) { yy += 4; out.push(text(b, delay({ text: sub, x: r1(x0), y: r1(G.Y(yy + sL * sfs * 1.35 / 2)), w: tw, align: 'left', size: r1(S(sfs)), lh: 1.35, weight: 600, italic: false, style: 'dark', color: '#46536B', font: P.font, anim: 'fade' }, .65), hc)); yy += sL * sfs * 1.35; }
    if (coord) { yy += 8; out.push(text(b, delay({ text: coord, x: r1(x0), y: r1(G.Y(yy + cfs / 2)), w: tw, align: 'left', size: r1(S(cfs)), lh: 1, weight: 600, italic: false, style: 'dark', color: P.blue || P.blueV, font: COND, anim: 'fade' }, .7), hc)); }
    return { elements: out, missing: ['bản đồ nền + ghim rơi + vòng sóng giữ trong khối module', 'thẻ trắng và vạch đỏ dưới giữ ở khối module', 'giãn chữ nhãn', 'số dòng chữ đo xấp xỉ'] };
  }

  // Ticker chạy chữ: dải trắng + chữ cuộn giữ module (nhãn, ô tên bỏ); nhãn đỏ có chấm và ô tên kênh rã. y = tâm dải.
  function news_ticker(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, P = nwPal(B, s), W = ctx.W, H = ctx.H, hc = s.hideCaptions ?? false, k = (s.size ?? 100) / 100;
    const label = one(s.label || 'TIN NÓNG'), right = one(s.right ?? B.name ?? ''), h = (s.h || (v ? 56 : 50)) * k, y = s.y ?? (v ? 972 : H - (s.h || 50) / 2);
    const b = base(s, ctx, `Ticker ${label}`), fs = Math.round((s.h || (v ? 56 : 50)) * .42), out = [rest(s, b, { label: ' ', right: '' })];
    const lw = Math.round(label.length * fs * .82 + 54), tw = (len(label)) * (fs + 2) * .68;
    out.push(box(b, 'Nhãn ticker', 0, y - h / 2, lw, h, [{ k: 'rect', x: 0, y: 0, w: lw, h, fill: P.red },
      { k: 'round', x: lw / 2 - tw / 2 - 17, y: h / 2 - 4.5, w: 9, h: 9, r: 4.5, fill: '#FFFFFF' },
      { k: 'text', x: 0, y: 0, w: lw, h, text: '{text}', font: P.dispC, size: fs + 2, weight: 900, color: '#FFFFFF', lh: 1 }], { text: label, anim: 'slide_l', hideCaptions: hc }));
    if (right) {
      const rw = 32 + len(right) * (fs - 2) * .78;
      out.push(delay(box(b, 'Tên kênh', W - rw, y - h / 2, rw, h, [{ k: 'rect', x: 0, y: 0, w: rw, h, fill: P.navy }, { k: 'rect', x: 0, y: 0, w: rw, h: 3, fill: P.gold },
        { k: 'text', x: 0, y: 0, w: rw, h, text: '{text}', font: P.dispC, size: fs - 2, weight: 800, color: '#FFFFFF', lh: 1 }], { text: right, anim: 'fade', hideCaptions: hc }), .2));
    }
    return { elements: out, missing: ['dải chữ cuộn (các dòng tin) giữ trong khối module', 'nhãn vát chéo thành hình chữ nhật', 'chấm nhãn nhấp nháy thành chấm cố định', 'logo trong ô tên kênh'] };
  }

  X.add({ news_intro, news_live, news_breaking, news_map, news_ticker });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
