// Rã module thành nhóm element (S31 M218, docs/plans/S31-mau-bang-element.md mục 2.3): explode(scene, ctx) → { ok, elements, missing }.
// Mỗi loại module có một bộ chuyển viết tay: tham số module → element của kho (text một dòng, shape, celem, photo, icon, sticker)
// cùng một nhóm (grp + grp_name). Toạ độ tính lại theo bố cục của module ở khung đã ổn định (sau hoạt ảnh vào); chữ đo xấp xỉ theo
// độ rộng ký tự của font (Node không có trình duyệt), lệch so với module chặn bằng scripts/tests/s31_explode.test.mjs (so khung).
// ctx: { brand (TL.brand), W, H (khung thiết kế, 720×1280 dọc / 1280×720 ngang), t (giây đang xem, chưa dùng), grp (id nhóm) }.
// Màu / font của bộ thương hiệu giữ dạng '@primary…' / '@font' khi brand có khoá đó (đổi brand sau vẫn ăn); màu pha độ mờ tính sẵn.
// Thời gian: mọi element giữ t0 / t1 / keep của scene; phần vào lần lượt dùng anim_delay. Phần động (đếm số, slam, cung nền, tia)
// theo C44: giữ một scene module "phần còn lại" trong nhóm (chữ đã bỏ), phần tĩnh rã thành element. missing = phần không rã được.
// Giá trị đi vào style="…" không có ngoặc kép (dev-memory ai-video-studio-053). Chạy trong trình duyệt (window.EXPLODE) và Node.
(function (root) {
  const SANS = "'Be Vietnam Pro',system-ui,sans-serif";
  const ANTON = "'Anton','Oswald','Be Vietnam Pro',sans-serif";
  const KIN = "'Inter Tight','Inter','Be Vietnam Pro',sans-serif";
  const SERIF = "'Playfair Display',Georgia,serif";
  const NORMAL = 1.3; // line-height:normal của Be Vietnam Pro / Inter Tight, xấp xỉ
  const r1 = v => Math.round(v * 10) / 10;
  const len = s => [...String(s ?? '')].length;
  const hex = c => { let m = /^#?([\da-f]{3}|[\da-f]{6})$/i.exec(c || ''); if (!m) return null; let h = m[1]; if (h.length === 3) h = [...h].map(x => x + x).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
  const rgba = (c, a) => { const A = hex(c); return A ? `rgba(${A[0]},${A[1]},${A[2]},${a})` : c; };
  const mix = (a, b, k) => { const A = hex(a), B = hex(b); return A && B ? '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join('') : a; };
  const isLight = c => { const A = hex(c); return A ? A[0] * .3 + A[1] * .59 + A[2] * .11 > 150 : false; };
  const clean = v => String(v ?? '').replace(/"/g, "'").replace(/[<>;{}\\]/g, '').trim();
  // màu: '@khoá' khi brand có khoá (giữ thương hiệu), không thì giá trị cụ thể
  const tokC = (B, k, v) => (B && B[k] ? '@' + k : v);
  const tokF = (B, k, v) => (B && B[k] && B[k] !== (k === 'font' ? 'var(--sans)' : 'var(--disp)') ? '@' + k : v);

  // ---- dựng element ----
  function base(s, ctx, name) {
    const b = { t0: +s.t0 || 0, t1: +s.t1 || (+s.t0 || 0) + 3, grp: ctx.grp || 'g1', grp_name: name };
    if (s.keep) b.keep = true;
    return b;
  }
  // chữ một dòng (cảnh text, lines[0]): x / y là tâm (align left: x là mép trái), y luôn là tâm dọc
  const text = (b, L, hideCaptions) => ({ ...b, type: 'text', hideCaptions: !!hideCaptions,
    lines: [{ t: b.t0, style: 'dark', italic: false, upper: false, anim: 'fade', ...L, text: String(L.text ?? '') }] });
  // celem một hộp: lớp đặt theo hộp (0,0)–(w,h); s.text vào lớp chữ '{text}'
  // extra.anim là hoạt ảnh vào của celem (spec.in: fade | pop | wipe | slide_u…), không phải s.anim của bộ chung
  const box = (b, name, x, y, w, h, layers, extra = {}) => { const { anim = 'fade', ...rest } = extra; return { ...b, type: 'celem', card: { x: r1(x), y: r1(y), w: r1(w), h: r1(h) },
    spec: { v: 1, name: clean(name).slice(0, 40) || 'Hộp', w: r1(w), h: r1(h), in: anim, layers: layers.map(L => rnd(L)) }, ...rest }; };
  const rnd = L => { const o = {}; for (const [k, v] of Object.entries(L)) o[k] = typeof v === 'number' ? r1(v) : v; return o; };
  const delay = (o, d) => (d > 0.01 ? { ...o, anim_delay: r1(d * 100) / 100 } : o);
  const isImg = v => typeof v === 'string' && /^(si:|\w[\w/.-]*\.(png|jpe?g|svg|webp|gif)$|https?:)/i.test(v);

  // ---- top (gói topn) ----
  const RANK = { 1: '#FFC83D', 2: '#D9E1EC', 3: '#E8894B', 4: '#4FD3EA', 5: '#B793FF' };
  const topPal = B => ({ ink: B.dark || '#0D0F16', font: B.font && B.font !== 'var(--sans)' ? '@font' : SANS, primary: B.primary || '#FF5A36', ranks: B.ranks || {} });
  const rankCol = (s, B) => s.color || (B.ranks || {})[s.rank ?? 3] || RANK[s.rank ?? 3] || B.primary || '#FF5A36';
  const fitN = (t, size, maxW, em) => Math.min(size, Math.floor(maxW / (Math.max(1, len(t)) * em)));

  // Thẻ mục: nền thẻ (celem), ảnh / emoji, chip hạng, dòng hạng, tên, lý do, giá / điểm.
  function top_item(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, p = topPal(B), rank = s.rank ?? 3, col = rankCol(s, B), b = base(s, ctx, `Hạng ${rank}`);
    const w = s.w || (v ? 650 : 640), ih = s.img_size || (s.compact ? 130 : v ? 200 : 180);
    const x = s.x ?? (v ? ctx.W / 2 : ctx.W - w / 2 - 40), yb = s.y ?? (v ? 985 : 676), hc = s.hideCaptions ?? !s.compact;
    const x0 = x - w / 2, cx = x0 + 29 + ih + 26, cw = w - 55 - ih - 26;
    const nsz = fitN(s.name, s.size || (v ? 44 : 40), (w - ih - 68) * 1.9, .58), name = s.name || 'Tên mục';
    const nameLines = Math.max(1, Math.ceil(len(name) * nsz * .56 / cw)), rsz = v ? 23 : 22, rLines = s.reason ? Math.max(1, Math.ceil(len(s.reason) * rsz * .5 / cw)) : 0;
    const kick = s.kicker !== '' ? (s.kicker || `Hạng ${rank}`) : '', ksz = v ? 19 : 18, fsz = v ? 24 : 22;
    const hasFoot = !!(s.price || s.score != null);
    const parts = []; let hcol = 0;
    if (kick) { parts.push(['kick', hcol, ksz * NORMAL]); hcol += ksz * NORMAL; }
    parts.push(['name', hcol + 4, nameLines * nsz * 1.12]); hcol += 4 + nameLines * nsz * 1.12;
    if (rLines) { parts.push(['reason', hcol + 8, rLines * rsz * 1.38]); hcol += 8 + rLines * rsz * 1.38; }
    const footH = fsz * NORMAL + 12;
    if (hasFoot) { parts.push(['foot', hcol + 14, footH]); hcol += 14 + footH; }
    const inner = Math.max(ih, hcol), H = inner + 44, top = yb - H, cy = top + 22 + inner / 2, ct = cy - hcol / 2;
    const out = [], missing = ['bóng chữ / giãn chữ của dòng hạng xấp xỉ'];
    out.push(box(b, 'Thẻ mục', x0, top, w, H, [
      { k: 'round', x: 0, y: 0, w, h: H, r: 28, fill: { from: 'rgba(26,28,40,.94)', to: 'rgba(10,11,18,.94)', angle: 160 }, stroke: rgba(col, .45), sw: 1.5, shadow: { x: 0, y: 24, blur: 50, color: 'rgba(0,0,0,.5)' } },
      { k: 'round', x: 0, y: 0, w: 7, h: H, r: 4, fill: col }], { anim: 'fade' }));
    const tx = x0 + 29, ty = cy - ih / 2, src = s.image || s.img;
    if (typeof src === 'string' && src && !src.startsWith('si:')) out.push(delay({ ...b, type: 'photo', mode: 'card', src, card: { x: r1(tx), y: r1(ty), w: ih, h: ih, r: 20 }, border_w: 0, shadow: false, kb: 0 }, .15));
    else {
      out.push(delay(box(b, 'Nền ảnh', tx, ty, ih, ih, [{ k: 'round', x: 0, y: 0, w: ih, h: ih, r: 20, fill: { from: rgba(col, .55), to: 'rgba(20,22,32,.95)', angle: 180 } }]), .15));
      const e = s.emoji || s.icon || '⭐';
      if (isImg(e)) out.push(delay({ ...b, type: 'icon', icon: e, x: r1(tx + ih / 2), y: r1(ty + ih / 2), size: Math.round(ih * .62), color: '#FFFFFF', anim: 'pop' }, .15));
      else out.push(delay({ ...b, type: 'sticker', src: e, t: b.t0, x: r1(tx + ih / 2), y: r1(ty + ih / 2), size: Math.round(Math.min(ih, ih) * .72), outline: 0, bob: false, from: 'pop' }, .15));
      if (src) missing.push('ảnh si: / emoji thay ảnh thẻ');
    }
    const chipW = Math.max(70, 24 + len(`#${rank}`) * 23);
    out.push(delay(box(b, 'Chip hạng', tx - 14, ty - 18, chipW, 70, [
      { k: 'round', x: 0, y: 0, w: chipW, h: 70, r: 20, fill: col, rot: -6, shadow: { x: 0, y: 8, blur: 18, color: 'rgba(0,0,0,.5)' } },
      { k: 'text', x: 0, y: 0, w: chipW, h: 70, text: '{text}', font: 'Anton', size: 46, weight: 400, color: isLight(col) ? p.ink : '#FFFFFF', lh: 1, rot: -6 }], { text: `#${rank}`, anim: 'pop' }), .15));
    const cyOf = k => { const q = parts.find(x => x[0] === k); return ct + q[1] + q[2] / 2; };
    if (kick) out.push(text(b, delay({ text: kick, x: r1(cx), y: r1(cyOf('kick')), align: 'left', size: ksz, weight: 800, upper: true, color: col, font: p.font }, .25), hc));
    out.push(text(b, delay({ text: name, x: r1(cx), y: r1(cyOf('name')), w: Math.round(cw), align: 'left', size: nsz, lh: 1.12, weight: 900, color: '#FFFFFF', font: p.font }, .37), hc));
    if (rLines) out.push(text(b, delay({ text: s.reason, x: r1(cx), y: r1(cyOf('reason')), w: Math.round(cw), align: 'left', size: rsz, lh: 1.38, weight: 500, color: '#C9CDD8', font: p.font }, .49), hc));
    if (hasFoot) {
      const fy = cyOf('foot'); let fx = cx;
      if (s.price) {
        const pw = 32 + len(s.price) * fsz * .62;
        out.push(delay(box(b, 'Giá', fx, fy - footH / 2, pw, footH, [{ k: 'round', x: 0, y: 0, w: pw, h: footH, r: 10, fill: col },
          { k: 'text', x: 0, y: 0, w: pw, h: footH, text: '{text}', font: 'Be Vietnam Pro', size: fsz, weight: 900, color: isLight(col) ? p.ink : '#FFFFFF' }], { text: String(s.price) }), .61));
        fx += pw + 16;
      }
      if (s.score != null) {
        const max = s.max || (s.score > 5 ? 10 : 5), n = Math.round(Math.min(1, Math.max(0, +s.score / max)) * 5);
        out.push(text(b, delay({ text: '★'.repeat(n) + '☆'.repeat(5 - n) + `  ${s.score}${s.score_suffix ?? (s.score > 5 ? '/10' : '')}`, x: r1(fx), y: r1(fy), align: 'left', size: fsz, weight: 800, color: '#FFFFFF', font: p.font }, .61), hc));
        missing.push('sao điểm vẽ bằng ký tự ★');
      }
    }
    return { elements: out, missing };
  }

  // Số hạng: phần slam (đập vào, rung, vòng, nền tối) là động → giữ module tới lúc thu vào góc; huy hiệu góc + tên rã thành element.
  function top_number(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, p = topPal(B), rank = s.rank ?? 3, col = rankCol(s, B), b = base(s, ctx, `Số hạng ${rank}`);
    const hold = s.hold ?? 1.15, corner = s.corner || 'tl';
    const bx = s.bx ?? (corner === 'tr' ? ctx.W - (v ? 92 : 96) : (v ? 92 : 96)), by = s.by ?? (v ? 196 : 92);
    const out = [], dIn = hold + .3;
    const slamEnd = Math.min(b.t1, b.t0 + hold + .55);
    const rest = { ...s, t0: b.t0, t1: +slamEnd.toFixed(2), grp: b.grp, grp_name: b.grp_name, badge_name: false }; delete rest.keep; delete rest.cid;
    out.push(rest);
    out.push(delay(box(b, 'Huy hiệu hạng', bx - 58, by - 58, 116, 116, [
      { k: 'round', x: 0, y: 0, w: 116, h: 116, r: 26, fill: { from: col, to: rgba(col, .78), angle: 160 }, shadow: { x: 0, y: 10, blur: 26, color: 'rgba(0,0,0,.45)' } },
      { k: 'text', x: -60, y: -4, w: 236, h: 116, text: '{text}', font: 'Anton', size: 112, weight: 400, color: isLight(col) ? p.ink : '#FFFFFF', lh: 1 }], { text: `#${rank}`, anim: 'pop', hideCaptions: false }), dIn));
    if (s.name && s.badge_name !== false) {
      const fs = v ? 24 : 22, bw = Math.min(v ? 420 : 520, 36 + len(s.name) * fs * .58), bh = fs * 1.2 + 18;
      const lx = corner === 'tr' ? bx - 66 - bw : bx + 66;
      out.push(delay(box(b, 'Tên hạng', lx, by - bh / 2, bw, bh, [
        { k: 'round', x: 0, y: 0, w: bw, h: bh, r: 12, fill: 'rgba(12,14,22,.82)', stroke: rgba(col, .7), sw: 1.5 },
        { k: 'text', x: 18, y: 0, w: bw - 36, h: bh, text: '{text}', font: 'Be Vietnam Pro', size: fs, weight: 800, color: '#FFFFFF', align: 'left', lh: 1.2 }], { text: String(s.name), hideCaptions: false }), dIn));
    }
    return { elements: out, missing: ['slam số lớn giữ khối module tới lúc thu vào góc (C44)'] };
  }

  // ---- kinetic ----
  const kinPal = B => ({ hi: tokC(B, 'accent', '#F6E7A2'), red: tokC(B, 'primary', '#E0362C'), redV: B.primary || '#E0362C',
    head: tokF(B, 'disp', ANTON), kin: tokF(B, 'font', KIN) });
  const fitPx = (t, size, maxW, em = .5) => Math.min(size, Math.floor(maxW / (Math.max(1, len(t)) * em)));
  const upper = (s, v) => (s.upper === false ? String(v) : String(v).toUpperCase());

  // Tiêu đề hook: dòng 1 Anton kem + dòng 2 trên thanh đỏ.
  function kinetic_hook(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, c = kinPal(B), b = base(s, ctx, 'Tiêu đề hook');
    const y = s.y ?? ctx.H * (v ? .16 : .2), size = s.size || (v ? 92 : 96);
    const t1 = upper(s, s.text ?? 'ĐIỀU NÀY'), t2 = s.text2 ? upper(s, s.text2) : '';
    const s1 = fitPx(t1, size, ctx.W - 60, .5), s2 = fitPx(t2, size * .62, ctx.W - 110, .52);
    const out = [text(b, { text: t1, x: ctx.W / 2, y: r1(y + s1 * 1.02 / 2), size: s1, lh: 1.02, weight: 400, style: 'ink', color: s.color || c.hi, font: c.head, anim: 'pop' }, false)];
    if (t2) {
      const bh = 8 + s2 * 1.1, bw = 44 + len(t2) * s2 * .46, by = y + s1 * 1.02 + 14, d = Math.max(0, (s.text2_t ?? b.t0 + .3) - b.t0);
      out.push(delay(box(b, 'Thanh đỏ', ctx.W / 2 - bw / 2, by, bw, bh, [{ k: 'rect', x: 0, y: 0, w: bw, h: bh, fill: c.red, rot: -2, shadow: { x: 0, y: 8, blur: 0, color: 'rgba(0,0,0,.55)' } }], { anim: 'wipe' }), d));
      out.push(text(b, delay({ text: t2, x: ctx.W / 2, y: r1(by + 6 + s2 * 1.1 / 2), size: s2, lh: 1.1, weight: 400, color: '#FFFFFF', font: c.head }, d + .1), false));
    }
    return { elements: out, missing: ['viền chữ Anton dùng kiểu "ink" (xấp xỉ)', 'chữ dòng 2 không nghiêng theo thanh'] };
  }

  // CTA: tiêu đề + nút Follow + handle. Cú chạm (bàn tay, đổi chữ "ĐÃ FOLLOW") là động: bàn tay thành sticker hiện ở tap_t.
  function kinetic_cta(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, c = kinPal(B), b = base(s, ctx, 'CTA Follow'), hc = s.hideCaptions ?? false;
    const y = s.y ?? ctx.H * (v ? .85 : .5), handle = s.handle ?? B.handle;
    const hs = s.text ? fitPx(s.text, s.size || 70, ctx.W - 60, .5) : 0, btnH = 40 * 1.21 + 38, label = '＋ ' + (s.button || 'FOLLOW');
    const Hb = (s.text ? hs + 22 : 0) + btnH + (handle ? 16 + 28 * NORMAL : 0);
    let yy = y - Hb / 2; const out = [];
    if (s.text) { out.push(text(b, { text: upper({}, s.text), x: ctx.W / 2, y: r1(yy + hs / 2), size: hs, lh: 1, weight: 400, style: 'ink', color: c.hi, font: c.head }, hc)); yy += hs + 22; }
    const bw = 72 + 6 + len(label) * 40 * .62;
    out.push(delay(box(b, 'Nút', ctx.W / 2 - bw / 2, yy, bw, btnH, [
      { k: 'pill', x: 0, y: 0, w: bw, h: btnH, fill: c.red, stroke: '#FFFFFF', sw: 3, shadow: { x: 0, y: 10, blur: 0, color: 'rgba(0,0,0,.45)' } },
      { k: 'text', x: 0, y: 0, w: bw, h: btnH, text: '{text}', font: c.kin === KIN ? 'Inter Tight' : '@font', size: 40, weight: 900, color: '#FFFFFF', lh: 1.21 }], { text: label, anim: 'pop', hideCaptions: hc }), .15));
    yy += btnH;
    if (handle) out.push(text(b, delay({ text: String(handle), x: ctx.W / 2, y: r1(yy + 16 + 28 * NORMAL / 2), size: 28, weight: 700, style: 'white', color: '#FFFFFF', font: c.kin }, .4), hc));
    const tapT = s.tap_t ?? b.t0 + 1.1;
    if (tapT < b.t1) out.push(delay({ ...b, type: 'sticker', src: s.hand || '👆', t: b.t0, x: r1(ctx.W / 2 + 130 + 48), y: r1(y + 40 + 48), size: 96, outline: 0, bob: false, from: 'up' }, Math.max(0, tapT - b.t0 - .3)));
    return { elements: out, missing: ['nút không đổi sang "ĐÃ FOLLOW ✓" khi chạm (động)'] };
  }

  // Số lớn đập vào: nền tối + tia + chớp giữ khối module (chữ đã bỏ); nhãn trên / dưới và số rã thành chữ (số đếm bằng count).
  function kinetic_slam(s, ctx) {
    const B = ctx.brand || {}, c = kinPal(B), b = base(s, ctx, 'Số lớn'), v = ctx.H > ctx.W;
    const x = s.x ?? ctx.W / 2, y = s.y ?? ctx.H * .47;
    const full = s.count ? `${s.count.prefix || ''}${s.count.to ?? 100}${s.count.suffix || ''}` : String(s.text ?? '90%');
    const size = fitPx(full, s.size || (v ? 360 : 280), ctx.W - 70, .5);
    const ls = t => fitPx(t, s.label_size || 46, ctx.W - 80, .58);
    const hT = s.top ? ls(s.top) * NORMAL + 6 : 0, hB = s.bottom ? 10 + ls(s.bottom) * NORMAL : 0, H = hT + size * .95 + hB;
    let yy = y - H / 2; const out = [];
    const rest = { ...s, grp: b.grp, grp_name: b.grp_name, text: '', top: '', bottom: '' }; delete rest.count; delete rest.cid;
    out.push(rest);
    const lab = (t, yc, d) => text(b, delay({ text: s.upper === false ? t : String(t).toUpperCase(), x, y: r1(yc), size: ls(t), weight: 800, style: 'white', color: '#FFFFFF', font: c.kin }, d), s.hideCaptions ?? true);
    if (s.top) { out.push(lab(s.top, yy + ls(s.top) * NORMAL / 2, .12)); yy += hT; }
    const L = { text: full, x, y: r1(yy + size * .95 / 2), size, lh: .95, weight: 400, style: 'ink', color: s.color || c.hi, font: c.head, anim: 'pop' };
    if (s.count) L.count = Math.min(5, Math.max(.2, s.count.dur ?? .8));
    out.push(text(b, L, s.hideCaptions ?? true)); yy += size * .95;
    if (s.bottom) out.push(lab(s.bottom, yy + 10 + ls(s.bottom) * NORMAL / 2, .32));
    return { elements: out, missing: ['slam ×2.2 + rung thay bằng pop', 'nền / tia / chớp giữ khối module (C44)'] };
  }

  // Chữ xếp tầng: mỗi từ một chữ; nền (cung đỏ / tối) giữ khối module (words rỗng).
  const TIER = { xs: .38, s: .5, m: .74, l: 1, xl: 1.45 };
  function kinetic_words(s, ctx) {
    const B = ctx.brand || {}, c = kinPal(B), b = base(s, ctx, 'Chữ xếp tầng'), v = ctx.H > ctx.W;
    const x = s.x ?? ctx.W / 2, y = s.y ?? ctx.H * (v ? .495 : .5), L = s.size || (v ? 104 : 120), maxW = ctx.W - 80;
    const rows = []; (s.words || []).forEach((w, i) => { const r = w.row ?? i; (rows[r] = rows[r] || []).push(w); });
    const R = rows.filter(Boolean).map(r => {
      const txt = r.map(w => w.text).join(' '), em = r.some(w => (TIER[w.tier || 'l'] || 1) >= .74) ? .56 : .55;
      const ws = r.map(w => { const tier = TIER[w.tier || 'l'] || 1, heavy = tier >= .74, fs = fitPx(txt, L * tier, maxW, em); return { w, fs, heavy, width: len(w.text) * fs * (heavy ? .54 : .5) + fs * .2 }; });
      return { al: r[0].align || 'center', ws, width: ws.reduce((a, q) => a + q.width, 0), h: Math.max(...ws.map(q => q.fs)) * 1.02 };
    });
    const Wc = Math.min(maxW, Math.max(0, ...R.map(r => r.width))), Hc = R.reduce((a, r) => a + r.h, 0);
    const out = [];
    const rest = { ...s, grp: b.grp, grp_name: b.grp_name, words: [] }; delete rest.cid;
    out.push(rest);
    let yy = y - Hc / 2;
    for (const r of R) {
      let xx = r.al === 'left' ? x - Wc / 2 : r.al === 'right' ? x + Wc / 2 - r.width : x - r.width / 2;
      for (const q of r.ws) {
        out.push(text(b, delay({ text: q.w.text, x: r1(xx + q.fs * .1), y: r1(yy + r.h / 2), align: 'left', size: q.fs, lh: 1.02, weight: q.heavy ? 900 : 500,
          color: q.w.hl ? c.hi : q.w.color || '#FFFFFF', font: c.kin }, Math.max(0, (q.w.t ?? b.t0) - b.t0)), s.hideCaptions ?? true));
        xx += q.width;
      }
      yy += r.h;
    }
    return { elements: out, missing: ['độ rộng từ đo xấp xỉ', 'ánh đỏ quanh từ nhấn', 'nền giữ khối module (C44)'] };
  }

  // S31 M221. Zoom-cut: cú cắt phóng mặt + màu + viền tối giữ khối module (word rỗng); chữ nhấn rã thành chữ.
  function kinetic_zoomcut(s, ctx) {
    const B = ctx.brand || {}, c = kinPal(B), b = base(s, ctx, 'Zoom-cut'), v = ctx.H > ctx.W;
    const rest = { ...s, grp: b.grp, grp_name: b.grp_name, word: '' }; delete rest.cid; delete rest.word_cid;
    const out = [rest];
    if (s.word) {
      const w = upper(s, s.word), size = fitPx(w, s.size || (v ? 150 : 140), ctx.W - 60, .5);
      out.push(text(b, delay({ text: w, x: ctx.W / 2, y: r1(s.word_y ?? ctx.H * .78), size, lh: 1, weight: 400, style: 'ink',
        color: s.color || (s.grade === 'red' ? '#FFFFFF' : c.hi), font: c.head, anim: 'pop' }, Math.max(0, (s.word_t ?? b.t0 + .05) - b.t0)), s.hideCaptions ?? true));
    }
    return { elements: out, missing: ['chữ đập ×2 thay bằng pop', 'ánh đỏ quanh chữ', 'phóng mặt / màu / chớp cắt giữ khối module (C44)'] };
  }

  // B-roll + từ khoá: khung b-roll (ảnh / preset động, người nói ở nửa kia) giữ khối module (keyword, sub rỗng); từ khoá + dòng phụ rã.
  function kinetic_broll(s, ctx) {
    const B = ctx.brand || {}, c = kinPal(B), b = base(s, ctx, s.keyword ? `B-roll ${s.keyword}` : 'B-roll'), v = ctx.H > ctx.W;
    const lay = s.layout || 'full', sp = s.split ?? .5, out = [];
    const rest = { ...s, grp: b.grp, grp_name: b.grp_name, keyword: '', sub: '' }; delete rest.cid;
    out.push(rest);
    if (!s.keyword) return { elements: out, missing: ['khung b-roll giữ khối module (C44)'] };
    const bx = lay === 'split' ? (v ? { w: ctx.W, h: Math.round(ctx.H * sp) } : { w: Math.round(ctx.W * sp), h: ctx.H }) : lay === 'card' ? { y: v ? 150 : 60, h: v ? 470 : 380, ...(s.card || {}) } : {};
    const hs = lay === 'split' && !v, kwY = s.kw_y ?? (lay === 'split' ? (v ? bx.h - 90 : ctx.H * .5) : lay === 'card' ? bx.y + bx.h + 70 : ctx.H * .5);
    const kw = upper(s, s.keyword), kwS = fitPx(s.keyword, s.size || (v ? 110 : 120), (hs ? bx.w : ctx.W) - 70, .5), x = hs ? bx.w / 2 : ctx.W / 2;
    const subS = s.sub_size || 34, subH = s.sub ? subS * NORMAL + 30 : 0, top = kwY - (subH + kwS) / 2, d = Math.max(0, (s.kw_t ?? b.t0 + .12) - b.t0);
    if (s.sub) out.push(text(b, delay({ text: String(s.sub), x: r1(x), y: r1(top + subS * NORMAL / 2), size: subS, weight: 800, style: 'white', color: '#FFFFFF', font: c.kin, anim: 'fade' }, Math.max(0, d - .05)), s.hideCaptions ?? true));
    out.push(text(b, delay({ text: kw, x: r1(x), y: r1(top + subH + kwS / 2), size: kwS, lh: 1, weight: 400, style: 'ink', color: s.color || c.hi, font: c.head, anim: 'pop' }, d), s.hideCaptions ?? true));
    return { elements: out, missing: ['từ khoá nghiêng −2° và đập ×1.9 thay bằng pop', 'khung b-roll / người nói / đường nối đỏ giữ khối module (C44)'] };
  }

  // Emoji bung: emoji giữa thành sticker (nảy + lắc nhẹ); hạt bay ra là động, giữ khối module (main: false, C44).
  function kinetic_emoji(s, ctx) {
    const list = s.emojis || ['😱', '🔥', '🤯'], b = base(s, ctx, `Emoji ${list[0]}`), size = s.size || 150;
    const rest = { ...s, grp: b.grp, grp_name: b.grp_name, main: false }; delete rest.cid;
    const st = { ...b, type: 'sticker', src: list[0], t: b.t0, x: r1(s.x ?? ctx.W * .74), y: r1(s.y ?? ctx.H * .3), size: Math.round(size), outline: 0, bob: true, from: 'pop' };
    return { elements: [rest, st], missing: ['emoji giữa lắc ±7° thay bằng nảy của sticker', 'hạt emoji bay ra giữ khối module (C44)'] };
  }

  // ---- tin tức (gói news) ----
  const nwPal = (B, s = {}) => ({ red: s.color || (B.news_red ? B.news_red : tokC(B, 'primary', '#D90F1A')), redV: s.color || B.news_red || B.primary || '#D90F1A',
    navy: s.navy || tokC(B, 'dark', '#0A1C44'), navyV: s.navy || B.dark || '#0A1C44', blueV: B.secondary || '#1556D8', gold: s.accent || tokC(B, 'accent', '#FFC21A'),
    goldV: s.accent || B.accent || '#FFC21A', disp: tokF(B, 'disp', "'Montserrat','Be Vietnam Pro',sans-serif"), dispC: B.disp && B.disp !== 'var(--disp)' ? '@disp' : 'Montserrat', font: tokF(B, 'font', SANS) });
  // ô logo kênh: ảnh / icon, không thì chữ cái đầu của tên kênh (số giữ nguyên ở dòng 2) trên nền đỏ
  function nwLogo(b, P, logo, name, x, y, sz, d, hc) {
    const out = [delay(box(b, 'Logo kênh', x, y, sz, sz, [{ k: 'rect', x: 0, y: 0, w: sz, h: sz, fill: P.red }], { anim: 'pop', hideCaptions: hc }), d)];
    if (logo) { out.push(delay({ ...b, type: isImg(logo) ? 'icon' : 'sticker', ...(isImg(logo) ? { icon: logo, color: '#FFFFFF', anim: 'pop' } : { src: logo, t: b.t0, outline: 0, bob: false, from: 'pop' }), x: r1(x + sz / 2), y: r1(y + sz / 2), size: Math.round(sz * .64) }, d)); return out; }
    const ws = String(name || 'TV').replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter(Boolean);
    const ini = ws.filter(w => !/^\d/.test(w)).map(w => w[0]).join('').slice(0, 3).toUpperCase() || 'TV', num = (ws.find(w => /^\d/.test(w)) || '').slice(0, 4).toUpperCase();
    const fs = Math.round(sz * (ini.length > 2 ? .3 : .38)), ns = Math.round(sz * .2), nh = num ? ns * .95 + sz * .08 : 0, iy = sz / 2 - nh / 2;
    out[0].spec.layers.push(rnd({ k: 'text', x: 0, y: iy - fs * .95 / 2, w: sz, h: fs * .95, text: ini, font: P.dispC, size: fs, weight: 900, color: '#FFFFFF', lh: .95 }));
    if (num) {
      const nw = len(num) * ns * .68 + sz * .12, ny = iy + fs * .95 / 2 + sz * .04;
      out[0].spec.layers.push(rnd({ k: 'rect', x: sz / 2 - nw / 2, y: ny, w: nw, h: ns * .95 + sz * .04, fill: '#FFFFFF' }), rnd({ k: 'text', x: sz / 2 - nw / 2, y: ny, w: nw, h: ns * .95 + sz * .04, text: num, font: P.dispC, size: ns, weight: 900, color: P.redV, lh: .95 }));
    }
    return out;
  }

  // Lower third: ô logo, vạch vàng, nhãn (tuỳ chọn), tên (hộp trắng chữ hoa), chức danh (hộp xanh đậm). x = mép trái, y = tâm dọc.
  function news_lowerthird(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, P = nwPal(B, s), name = String(s.name || 'Nguyễn Văn A'), title = String(s.title || 'Phóng viên');
    const b = base(s, ctx, `Tên ${name}`), hc = s.hideCaptions ?? false, k = (s.size ?? 100) / 100;
    const ls = v ? 104 : 92, nfs = Math.round((v ? 34 : 30) * (name.length > 22 ? .82 : 1)), tfs = v ? 22 : 19, gs = v ? 15 : 14;
    const tagH = s.tag ? gs * 1.45 + 4 : 0, nameH = nfs * 1.3 + (v ? 14 : 10), titH = tfs * 1.35 + (v ? 13 : 11), colH = tagH + nameH + titH, rowH = Math.max(ls, colH);
    const x = s.x ?? (v ? 26 : 50), y = s.y ?? (v ? 792 : 548), X = px => x + px * k, Y = py => y + (py - rowH / 2) * k, S = q => q * k, out = [];
    out.push(...nwLogo(b, P, s.logo || B.logo, B.name || name, X(0), Y(0), S(ls), 0, hc));
    out.push(delay(box(b, 'Vạch vàng', X(ls), Y(0), S(8), S(rowH), [{ k: 'rect', x: 0, y: 0, w: S(8), h: S(rowH), fill: P.gold }], { anim: 'wipe' }), .1));
    let yy = (rowH - colH) / 2; const cx = ls + 8;
    const lab = (nm, txt, h, w, fill, col, font, fs, lh, weight, pad, extra, d) => { out.push(delay(box(b, nm, X(cx), Y(yy), S(w), S(h), [{ k: 'rect', x: 0, y: 0, w: S(w), h: S(h), fill, ...extra },
      { k: 'text', x: S(pad[0]), y: 0, w: S(w - pad[0] - pad[1]), h: S(h), text: '{text}', font, size: S(fs), weight, color: col, lh, align: 'left' }], { text: txt, anim: 'wipe', hideCaptions: hc }), d)); yy += h; };
    if (s.tag) lab('Nhãn', String(s.tag).toUpperCase(), tagH, 24 + len(s.tag) * gs * .82, P.gold, P.navy, P.dispC, gs, 1.45, 800, [12, 12], {}, .18);
    lab('Tên', name.toUpperCase(), nameH, 46 + len(name) * nfs * .7, '#FFFFFF', P.navy, P.dispC, nfs, 1.3, 900, [20, 26], { shadow: { x: 0, y: 8, blur: 22, color: 'rgba(0,0,0,.3)' } }, .18);
    lab('Chức danh', title, titH, 42 + len(title) * tfs * .52, { from: P.navyV, to: rgba(P.navyV, .88), angle: 90 }, '#FFFFFF', P.font === SANS ? 'Be Vietnam Pro' : '@font', tfs, 1.35, 600, [20, 22], {}, .32);
    return { elements: out, missing: ['logo lật 3D thay bằng pop', 'chữ tên trượt vào trong hộp', 'độ rộng hộp đo xấp xỉ'] };
  }

  // Thẻ tiêu đề bản tin: thẻ (nền xanh, vạch đỏ, thanh chạy dài ra), nhãn chuyên mục, tiêu đề, dòng phụ. x, y = tâm.
  function news_headline(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, P = nwPal(B, s), hc = s.hideCaptions ?? false, k = (s.size ?? 100) / 100;
    const txt = String(s.text || 'Tiêu đề bản tin'), w = s.w || (v ? 650 : 760), b = base(s, ctx, s.tag ? `Tin ${s.tag}` : 'Tiêu đề tin');
    const fs = s.text_size || Math.round((v ? 36 : 34) * (txt.length > 70 ? .8 : txt.length > 45 ? .9 : 1)), ss = v ? 21 : 19, iw = w - 60;
    const tL = Math.max(1, Math.ceil(len(txt) * fs * .6 / iw)), sL = s.sub ? Math.max(1, Math.ceil(len(s.sub) * ss * .52 / iw)) : 0, pt = s.tag ? 30 : 22;
    const h = pt + tL * fs * 1.24 + (sL ? 8 + sL * ss * 1.4 : 0) + 18 + 22;
    const G = scaler(s.x ?? ctx.W / 2, s.y ?? (v ? 760 : 520), w, h, k), S = G.S, out = [];
    out.push(box(b, 'Thẻ tin', G.X(0), G.Y(0), S(w), S(h), [{ k: 'rect', x: 0, y: 0, w: S(w), h: S(h), fill: { from: rgba(P.navyV, .96), to: rgba(P.blueV, .92), angle: 120 }, shadow: { x: 0, y: S(20), blur: S(44), color: 'rgba(0,0,0,.45)' } },
      { k: 'rect', x: 0, y: 0, w: S(10), h: S(h), fill: P.red }, { k: 'rect', x: S(34), y: S(h - 26), w: S(w - 60), h: S(4), fill: { from: P.redV, to: P.goldV, angle: 90 }, in: 'grow_x', dur: .8 }], { anim: 'wipe' }));
    let yy = pt;
    out.push(text(b, delay({ text: txt, x: r1(G.X(34)), y: r1(G.Y(yy + tL * fs * 1.24 / 2)), w: Math.round(S(iw)), align: 'left', size: r1(S(fs)), lh: 1.24, weight: 900, color: '#FFFFFF', font: P.disp, anim: 'fade' }, .3), hc));
    yy += tL * fs * 1.24 + 8;
    if (sL) out.push(text(b, delay({ text: String(s.sub), x: r1(G.X(34)), y: r1(G.Y(yy + sL * ss * 1.4 / 2)), w: Math.round(S(iw)), align: 'left', size: r1(S(ss)), lh: 1.4, weight: 600, color: P.gold, font: P.font, anim: 'fade' }, .3), hc));
    if (s.tag) {
      const gs = v ? 18 : 16, gw = 32 + len(s.tag) * gs * .82, gh = gs * 1.4 + 8;
      out.push(delay(box(b, 'Chuyên mục', G.X(22), G.Y(-20), S(gw), S(gh), [{ k: 'rect', x: 0, y: 0, w: S(gw), h: S(gh), fill: P.red, shadow: { x: 0, y: S(6), blur: S(14), color: 'rgba(0,0,0,.35)' } },
        { k: 'text', x: 0, y: 0, w: S(gw), h: S(gh), text: '{text}', font: P.dispC, size: S(gs), weight: 800, color: '#FFFFFF', lh: 1.4 }], { text: String(s.tag).toUpperCase(), anim: 'pop', hideCaptions: hc }), .25));
    }
    return { elements: out, missing: ['giãn chữ nhãn chuyên mục', 'số dòng tiêu đề đo xấp xỉ'] };
  }

  // ---- montage ----
  const MT = { sans: "'Inter Tight','Be Vietnam Pro',sans-serif", hand: "'Pacifico','Be Vietnam Pro',cursive" };
  const words = t => String(t).split(/\s+/).filter(Boolean);
  // Chữ lớn Seoul (serif nghiêng / sans đậm) + dòng phụ trên / dưới. x, y = tâm khối.
  function mt_seoul_word(s, ctx) {
    const fam = s.family || 'serif', caps = !!s.caps, txt = caps ? String(s.text || '').toUpperCase() : String(s.text || 'yên bình'), b = base(s, ctx, `Chữ ${txt}`);
    const cw = fam === 'sans' ? (caps ? .7 : .58) : (caps ? .72 : .5), width = s.width || (fam === 'sans' ? 410 : 440);
    const size = s.size || Math.round(Math.min(138, Math.max(54, width / Math.max(1, len(txt) * cw))));
    const pos = s.sub_pos || 'below-right', subSz = s.sub_size || 34, above = pos.startsWith('above'), al = pos.endsWith('left') ? 'left' : pos.endsWith('right') ? 'right' : 'center';
    const bigH = size * 1.14, bigW = len(txt) * size * (fam === 'sans' ? (caps ? .68 : .56) : .46), subH = s.sub ? subSz * 1.1 : 0, subW = s.sub ? len(s.sub) * subSz * .55 : 0;
    const Wb = Math.max(bigW, subW), x = s.x ?? ctx.W / 2, y = s.y ?? 600, top = y - (bigH + subH) / 2, hc = s.hideCaptions ?? true, col = s.color || '#FFFFFF';
    const ax = al === 'left' ? x - Wb / 2 : al === 'right' ? x + Wb / 2 : x, at = s.at ?? 0, st = s.stagger ?? .1, out = [];
    out.push(text(b, delay({ text: txt, x: r1(ax), y: r1(top + (above ? subH : 0) + bigH / 2), align: al, size, lh: 1.14, weight: fam === 'sans' ? 900 : 600, italic: fam !== 'sans',
      style: 'dark', color: col, font: fam === 'sans' ? MT.sans : SERIF, anim: 'fade' }, at), hc));
    if (s.sub) out.push(text(b, delay({ text: String(s.sub), x: r1(ax), y: r1(top + (above ? 0 : bigH) + subH / 2), align: al, size: subSz, lh: 1.15, weight: 700, style: 'dark', color: col, font: MT.sans, anim: 'fade' },
      s.sub_at ?? at + words(txt).length * st + .15), hc));
    return { elements: out, missing: ['quầng tối quanh chữ trắng', 'từng từ mờ dần vào thay bằng cả dòng', 'giãn chữ âm'] };
  }

  // Thẻ kết quả (phủ khung): nền giấy / xanh + hạt + con dấu giữ khối module (chữ rỗng); dòng dẫn, chữ lớn / chữ viết tay, ghi chú rã.
  function mt_result_card(s, ctx) {
    const sf = s.surface || 'navy', dk = sf === 'navy', ink = dk ? '#FFFDF8' : '#22252B', pen = dk ? '#FFE2A0' : '#1F3B8C', b = base(s, ctx, 'Thẻ kết quả');
    const kick = String(s.kicker ?? 'điều mình học được'), script = !!s.script, big = script ? String(s.script) : String(s.big ?? 'KIÊN NHẪN'), ba = s.big_at ?? .45;
    const bsz = s.size || (script ? Math.round(Math.min(104, Math.max(46, 520 / Math.max(1, len(big) * .62)))) : Math.round(Math.min(120, Math.max(44, 600 / Math.max(1, len(big) * .64)))));
    const ks = s.kicker_size || 40, ns = s.note_size || 34, kH = kick ? ks * 1.15 : 0, bH = bsz * (script ? 1.55 : 1.1), nH = s.note ? 28 + ns * 1.6 : 0;
    const x = s.x ?? ctx.W / 2, top = (s.y ?? ctx.H * .44) - (kH + 10 + bH + nH) / 2, hc = s.hideCaptions ?? !s.captions;
    const rest = { ...s, grp: b.grp, grp_name: b.grp_name, kicker: '', big: '', script: '', note: '' }; delete rest.cid; delete rest.circle_at;
    const out = [rest];
    if (kick) out.push(text(b, delay({ text: kick, x, y: r1(top + kH / 2), size: ks, lh: 1.15, weight: 700, style: 'dark', color: ink, font: MT.sans, anim: 'fade' }, s.kicker_at ?? .1), hc));
    out.push(text(b, delay(script ? { text: big, x, y: r1(top + kH + 10 + bH / 2), size: bsz, lh: 1.55, weight: 400, style: 'dark', color: pen, font: MT.hand, anim: 'type' }
      : { text: big, x, y: r1(top + kH + 10 + bH / 2), size: bsz, lh: 1.1, weight: 900, style: 'dark', color: ink, font: MT.sans, anim: 'pop' }, ba), hc));
    if (s.note) out.push(text(b, delay({ text: String(s.note), x, y: r1(top + kH + 10 + bH + 28 + ns * 1.6 / 2), size: ns, lh: 1.6, weight: 400, style: 'dark', color: pen, font: MT.hand, anim: 'type' }, s.note_at ?? ba + .5), hc));
    return { elements: out, missing: ['vòng bút đỏ quanh chữ lớn', 'ghi chú nghiêng −3°', 'cả khung phóng nhẹ khi giữ', 'nền / hạt / con dấu giữ khối module (C44)'] };
  }

  // ---- bất động sản ----
  const rePal = B => ({ navyV: B.dark || '#0F2A3D', goldV: B.accent || '#C9A35B', ivoryV: B.light || '#F6F1E7',
    gold: tokC(B, 'accent', '#C9A35B'), ivory: tokC(B, 'light', '#F6F1E7'),
    serif: tokF(B, 'disp', SERIF), sans: tokF(B, 'font', SANS), sansL: B.font && B.font !== 'var(--sans)' ? '@font' : 'Be Vietnam Pro' });
  // hộp kính: gradient navy, viền vàng mảnh, bóng (backdrop-filter không có ở element)
  const glass = (C, w, h, r = 24) => ({ k: 'round', x: 0, y: 0, w, h, r, fill: { from: rgba(mix(C.navyV, '#ffffff', .1), .9), to: rgba(C.navyV, .93), angle: 160 },
    stroke: rgba(C.goldV, .45), sw: 1, shadow: { x: 0, y: 26, blur: 60, color: 'rgba(0,0,0,.45)' } });
  const reFit = (t, base0, maxW, ratio = .55, min = 18) => Math.max(min, Math.min(base0, maxW / (Math.max(1, len(t)) * ratio)));
  // toạ độ trong thẻ (chưa phóng) → khung: phóng sc quanh tâm (x, y) như transform scale của module
  const scaler = (x, y, w, h, sc) => ({ X: px => x + (px - w / 2) * sc, Y: py => y + (py - h / 2) * sc, S: v => v * sc });

  function re_specs(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, C = rePal(B), b = base(s, ctx, s.title ?? 'Thông tin căn hộ'), hc = s.hideCaptions ?? false;
    const sc = (s.size || (v ? 60 : 54)) / 60, x = s.x ?? (v ? ctx.W / 2 : ctx.W * .7), y = s.y ?? (v ? 650 : ctx.H / 2);
    const w = s.w || 640, cols = s.cols || 3;
    const items = s.items || [{ icon: 'area', value: '75 m²', label: 'Diện tích' }, { icon: 'bed', value: '2', label: 'Phòng ngủ' }, { icon: 'bath', value: '2', label: 'WC' },
      { icon: 'compass', value: 'Đông Nam', label: 'Hướng' }, { icon: 'doc', value: 'Sổ hồng', label: 'Pháp lý' }, { icon: 'building', value: 'Tầng 12', label: 'Bàn giao 2024' }];
    const cw = Math.floor((w - 58 - (cols - 1) * 12) / cols), cellH = 2 + 18 + 58 + 10 + 26 * 1.3 + 4 + 14 * 1.3 + 16, rows = Math.ceil(items.length / cols);
    const headH = 30 * 1.25 + 2, h = 1 + 26 + headH + 22 + rows * cellH + (rows - 1) * 12 + 28 + 1;
    const G = scaler(x, y, w, h, sc), out = [];
    out.push(box(b, 'Thẻ thông số', G.X(0), G.Y(0), G.S(w), G.S(h), [glass(C, G.S(w), G.S(h), G.S(24)),
      { k: 'rect', x: G.S(29), y: G.S(27 + headH / 2 - 1), w: G.S(34), h: G.S(2), fill: C.gold }]));
    const title = s.title ?? 'Thông tin căn hộ';
    out.push(text(b, delay({ text: title, x: r1(G.X(29 + 34 + 14)), y: r1(G.Y(27 + headH / 2 + 1)), align: 'left', size: r1(G.S(30)), lh: 1.25, weight: 400, color: C.ivory, font: C.serif }, .1), hc));
    if (s.sub) out.push(text(b, delay({ text: String(s.sub).toUpperCase(), x: r1(G.X(w - 29)), y: r1(G.Y(27 + headH / 2)), align: 'right', size: r1(G.S(15)), weight: 600, color: C.gold, font: C.sans }, .1), hc));
    const gy = 1 + 26 + headH + 22;
    items.forEach((it, i) => {
      const cx0 = 29 + (i % cols) * (cw + 12), cy0 = gy + Math.floor(i / cols) * (cellH + 12), d = .3 + i * (s.stagger ?? .12), mid = cx0 + cw / 2;
      out.push(delay(box(b, it.label || `Ô ${i + 1}`, G.X(cx0), G.Y(cy0), G.S(cw), G.S(cellH), [
        { k: 'round', x: 0, y: 0, w: G.S(cw), h: G.S(cellH), r: G.S(18), fill: rgba(C.ivoryV, .05), stroke: rgba(C.goldV, .22), sw: 1 },
        { k: 'round', x: G.S(cw / 2 - 29), y: G.S(19), w: G.S(58), h: G.S(58), r: G.S(29), fill: rgba(C.goldV, .1), stroke: rgba(C.goldV, .75), sw: 1.5 }], { anim: 'pop' }), d));
      out.push(delay({ ...b, type: 'icon', icon: /^[a-z]+$/.test(it.icon || 'house') ? 're:' + (it.icon || 'house') : it.icon, x: r1(G.X(mid)), y: r1(G.Y(cy0 + 19 + 29)), size: Math.round(G.S(30)), color: C.gold, sw: 1.6, anim: 'pop', hideCaptions: hc }, d));
      const vs = reFit(it.value, 26, cw - 16, .56, 16);
      out.push(text(b, delay({ text: String(it.value ?? ''), x: r1(G.X(mid)), y: r1(G.Y(cy0 + 1 + 18 + 58 + 10 + 26 * 1.3 / 2)), size: r1(G.S(vs)), lh: 1.3, weight: 700, color: C.ivory, font: C.sans }, d), hc));
      out.push(text(b, delay({ text: String(it.label ?? '').toUpperCase(), x: r1(G.X(mid)), y: r1(G.Y(cy0 + 1 + 18 + 58 + 10 + 26 * 1.3 + 4 + 14 * 1.3 / 2)), size: r1(G.S(14)), lh: 1.3, weight: 600, color: rgba(C.ivoryV, .6), font: C.sans }, d), hc));
    });
    return { elements: out, missing: ['nền mờ kính (backdrop-filter) của thẻ', 'giãn chữ nhãn (letter-spacing)'] };
  }

  function re_price(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, C = rePal(B), b = base(s, ctx, s.label ?? 'Giá bán'), hc = s.hideCaptions ?? false;
    const sc = (s.size || (v ? 60 : 54)) / 60, x = s.x ?? (v ? ctx.W / 2 : ctx.W * .7), y = s.y ?? (v ? 700 : ctx.H / 2), w = s.w || 560;
    const value = String(s.value ?? '3,25'), unit = s.unit ?? 'tỷ', big = reFit(value + unit, s.value_size || 118, w - 90, .5, 60);
    const per = s.per_m2 === '' || s.per_m2 === false ? '' : (s.per_m2 ?? '~ 43 triệu/m²');
    const labH = 16 * NORMAL, oldH = s.old ? 12 + 26 * 1.3 : 0, valH = (s.old ? 0 : 10) + 6 + big * 1.15, perH = per ? 10 + 21 * NORMAL + 17 + 2 : 0;
    const h = 1 + 30 + labH + oldH + valH + perH + 32 + 1, G = scaler(x, y, w, h, sc), out = [];
    const layers = [glass(C, G.S(w), G.S(h), G.S(24))];
    if (s.ribbon !== false) {
      const rw = 170, rh = 17 + 21;
      layers.push({ k: 'rect', x: G.S(w - 57 - rw / 2), y: G.S(30 + 2), w: G.S(rw), h: G.S(rh), fill: s.ribbon_color && hex(s.ribbon_color) ? s.ribbon_color : '#B3322A', rot: 45 },
        { k: 'text', x: G.S(w - 57 - rw / 2), y: G.S(30 + 2), w: G.S(rw), h: G.S(rh), text: clean(s.ribbon ?? 'GIÁ TỐT').slice(0, 40), font: C.sansL, size: G.S(reFit(s.ribbon ?? 'GIÁ TỐT', 17, 140, .8, 11)), weight: 800, color: '#FFFFFF', rot: 45, lh: 1 });
    }
    out.push(box(b, 'Thẻ giá', G.X(0), G.Y(0), G.S(w), G.S(h), layers));
    let yy = 1 + 30;
    out.push(text(b, { text: String(s.label ?? 'Giá bán').toUpperCase(), x: r1(G.X(w / 2)), y: r1(G.Y(yy + labH / 2)), size: r1(G.S(16)), weight: 700, color: C.gold, font: C.sans }, hc));
    yy += labH;
    if (s.old) {
      const ow = len(s.old) * 26 * .52;
      out.push(text(b, delay({ text: String(s.old), x: r1(G.X(w / 2)), y: r1(G.Y(yy + 12 + 26 * 1.3 / 2)), size: r1(G.S(26)), lh: 1.3, weight: 500, color: rgba(C.ivoryV, .55), font: C.sans }, .15), hc));
      out.push(delay({ ...b, type: 'shape', shape: 'line', card: { x: r1(G.X(w / 2 - ow / 2 - 4)), y: r1(G.Y(yy + 12 + 26 * 1.3 * .54 - 3)), w: r1(G.S(ow + 8)), h: r1(G.S(6)) }, stroke: '#D9534A', stroke_w: r1(G.S(2.5)), anim: 'wipe', rot: -4 }, .45));
      yy += oldH;
    }
    const vw = len(value) * big * .47, uw = len(unit) * big * .38 * .5, row = vw + 8 + uw, vy = yy + valH - big * 1.15 / 2;
    out.push(text(b, delay({ text: value, x: r1(G.X(w / 2 - row / 2)), y: r1(G.Y(vy)), align: 'left', size: r1(G.S(big)), lh: 1.15, weight: 700, color: C.gold, font: C.serif, count: Math.min(5, Math.max(.2, s.count_dur ?? 1.4)) }, .35), hc));
    out.push(text(b, delay({ text: unit, x: r1(G.X(w / 2 - row / 2 + vw + 8)), y: r1(G.Y(vy + big * .24)), align: 'left', size: r1(G.S(big * .38)), weight: 400, color: C.ivory, font: C.serif }, .35), hc));
    yy += valH;
    if (per) {
      const pw = 40 + len(per) * 21 * .55, ph = 21 * NORMAL + 19;
      out.push(delay(box(b, 'Giá / m²', G.X(w / 2 - pw / 2), G.Y(yy + 10), G.S(pw), G.S(ph), [
        { k: 'pill', x: 0, y: 0, w: G.S(pw), h: G.S(ph), stroke: rgba(C.goldV, .6), sw: 1 },
        { k: 'text', x: 0, y: 0, w: G.S(pw), h: G.S(ph), text: '{text}', font: C.sansL, size: G.S(21), weight: 600, color: C.ivory }], { text: String(per) }), 1.3));
    }
    return { elements: out, missing: ['chữ số vàng ánh kim (gradient) thành vàng đặc', 'nền mờ kính', 'dải ruy băng không cắt theo thẻ'] };
  }

  // ---- bất động sản (S31 M220): thẻ tiêu đề, môi giới, ảnh trình chiếu ----
  const ICO = n => 're:' + n;
  function re_title(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, C = rePal(B), name = s.name ?? 'The Riverside Residence', b = base(s, ctx, name), hc = s.hideCaptions ?? true;
    const sc = (s.size || (v ? 60 : 54)) / 60, x = s.x ?? (v ? ctx.W / 2 : ctx.W * .3), y = s.y ?? (v ? 790 : ctx.H * .66), w = s.w || 620;
    const fs = reFit(name, s.name_size || 54, w - 76, .5, 34), tag = s.tag === false ? '' : String(s.tag ?? 'CĂN HỘ 2PN');
    const addr = String(s.address ?? 'Đường Nguyễn Hữu Cảnh, Bình Thạnh, TP.HCM'), aw = w - 76 - 36, aL = Math.max(1, Math.ceil(len(addr) * 21 * .55 / aw));
    const tagH = 17 * NORMAL + 15, nameH = 4 + fs * 1.24, subH = s.sub ? 4 + 24 * 1.3 : 0, addrH = Math.max(26, aL * 21 * 1.35);
    const h = 1 + 30 + (tag ? tagH : 0) + 16 + nameH + subH + 16 + 2 + 14 + addrH + 30 + 1, G = scaler(x, y, w, h, sc), out = [];
    if (s.shade !== false) out.push(box(b, 'Bóng tối dưới', 0, ctx.H * .42, ctx.W, ctx.H * .58, [{ k: 'rect', x: 0, y: 0, w: ctx.W, h: ctx.H * .58, fill: { from: rgba(C.navyV, 0), to: rgba(C.navyV, .72), angle: 180 } }]));
    out.push(box(b, 'Thẻ tiêu đề', G.X(0), G.Y(0), G.S(w), G.S(h), [glass(C, G.S(w), G.S(h), G.S(24)),
      { k: 'rect', x: 0, y: 0, w: G.S(80), h: G.S(3), fill: C.gold, in: 'grow_x', delay: .7, dur: .6 }, { k: 'rect', x: 0, y: 0, w: G.S(3), h: G.S(80), fill: C.gold, in: 'fade', delay: .7, dur: .6 }]));
    let yy = 1 + 30;
    if (tag) {
      const tw = 30 + len(tag) * 17 * .72;
      out.push(delay(box(b, 'Nhãn', G.X(39), G.Y(yy), G.S(tw), G.S(tagH), [{ k: 'round', x: 0, y: 0, w: G.S(tw), h: G.S(tagH), r: G.S(6), fill: C.gold },
        { k: 'text', x: 0, y: 0, w: G.S(tw), h: G.S(tagH), text: '{text}', font: C.sansL, size: G.S(17), weight: 800, color: C.navyV, ls: G.S(2.4) }], { text: tag, anim: 'pop', hideCaptions: hc }), .15));
      yy += tagH;
    }
    yy += 16;
    out.push(text(b, delay({ text: name, x: r1(G.X(39)), y: r1(G.Y(yy + 4 + fs * 1.24 / 2)), align: 'left', size: r1(G.S(fs)), lh: 1.24, weight: 400, color: C.ivory, font: C.serif, anim: 'slide_l' }, .3), hc));
    yy += nameH;
    if (s.sub) { out.push(text(b, delay({ text: String(s.sub), x: r1(G.X(39)), y: r1(G.Y(yy + 4 + 24 * 1.3 / 2)), align: 'left', size: r1(G.S(24)), lh: 1.3, weight: 400, italic: true, color: C.gold, font: C.serif }, .5), hc)); yy += subH; }
    yy += 16;
    out.push(delay(box(b, 'Đường kẻ', G.X(39), G.Y(yy), G.S(w - 78), G.S(2), [{ k: 'rect', x: 0, y: 0, w: G.S(w - 78), h: G.S(2), fill: { from: C.goldV, to: rgba(C.goldV, 0), angle: 90 } }], { anim: 'wipe' }), .7));
    yy += 2 + 14;
    out.push(delay({ ...b, type: 'icon', icon: ICO('pin'), x: r1(G.X(39 + 13)), y: r1(G.Y(yy + addrH / 2)), size: Math.round(G.S(26)), color: C.gold, sw: 1.8, anim: 'pop', hideCaptions: hc }, .9));
    out.push(text(b, delay({ text: addr, x: r1(G.X(39 + 36)), y: r1(G.Y(yy + addrH / 2)), w: Math.round(G.S(aw)), align: 'left', size: r1(G.S(21)), lh: 1.35, weight: 500, color: rgba(C.ivoryV, .88), font: C.sans, anim: 'fade' }, .9), hc));
    return { elements: out, missing: ['nền mờ kính', 'tên dự án hiện bằng trượt thay vì lộ dần (clip)', 'giãn chữ nhãn xấp xỉ'] };
  }

  // Môi giới: thẻ giữa (avatar, tên, vai trò, SĐT, nút Zalo / Gọi, website) hoặc dải dưới (mode 'lower'). Vòng nhịp quanh nút Gọi là động: bỏ.
  function re_agent(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, C = rePal(B), sc = (s.size || (v ? 60 : 54)) / 60, lower = s.mode === 'lower';
    const name = String(s.name ?? (B.name || 'Nguyễn Minh Anh')), phone = String(s.phone ?? (B.phone || '0909 123 456')), role = String(s.role ?? 'Chuyên viên tư vấn BĐS');
    const avatar = s.avatar ?? B.logo, cta = String(s.cta ?? 'Gọi ngay'), b = base(s, ctx, `Môi giới ${name}`), hc = s.hideCaptions ?? !lower;
    const ini = name.split(/\s+/).filter(Boolean).slice(-2).map(w => [...w][0]).join('').toUpperCase();
    const goldG = { from: mix(C.goldV, '#ffffff', .4), to: C.goldV, angle: 140 }, out = [];
    const av = (cx, cy, sz) => {
      out.push(delay(box(b, 'Ảnh đại diện', cx - sz / 2, cy - sz / 2, sz, sz, [
        { k: 'round', x: 0, y: 0, w: sz, h: sz, r: sz / 2, fill: goldG, shadow: { x: 0, y: sz / 16, blur: sz / 6.4, color: 'rgba(0,0,0,.35)' } },
        { k: 'round', x: sz / 32, y: sz / 32, w: sz * 15 / 16, h: sz * 15 / 16, r: sz * 15 / 32, fill: C.navyV },
        { k: 'text', x: 0, y: 0, w: sz, h: sz, text: '{text}', font: C.serif === SERIF ? 'Playfair Display' : '@disp', size: sz * .38 * 15 / 16, weight: 400, color: C.goldV, lh: 1 }], { text: ini || '?', anim: 'pop', hideCaptions: hc }), .15));
      if (isImg(avatar) && !String(avatar).startsWith('si:')) out.push(delay({ ...b, type: 'photo', mode: 'card', src: avatar, card: { x: r1(cx - sz * 15 / 32), y: r1(cy - sz * 15 / 32), w: r1(sz * 15 / 16), h: r1(sz * 15 / 16), r: r1(sz * 15 / 32) }, border_w: 0, shadow: false, kb: 0, hideCaptions: hc }, .15));
    };
    const pill = (nm, x0, yc, fs, padX, padY, fill, col, ico, label, d) => {
      const iw = fs + 4, bw = padX * 2 + iw + 10 + len(label) * fs * .62, bh = padY * 2 + fs * 1.2;
      out.push(delay(box(b, nm, x0, yc - bh / 2, bw, bh, [{ k: 'pill', x: 0, y: 0, w: bw, h: bh, fill, shadow: { x: 0, y: 8 * fs / 22, blur: 22 * fs / 22, color: 'rgba(0,0,0,.3)' } },
        { k: 'text', x: padX + iw + 10, y: 0, w: bw - padX * 2 - iw - 10, h: bh, text: '{text}', font: C.sansL, size: fs, weight: 800, color: col, align: 'left', lh: 1.2 }], { text: label, anim: 'pop', hideCaptions: hc }), d));
      out.push(delay({ ...b, type: 'icon', icon: ICO(ico), x: r1(x0 + padX + iw / 2), y: r1(yc), size: Math.round(iw), color: col, sw: 2.2, anim: 'pop', hideCaptions: hc }, d));
      return bw;
    };
    if (lower) {
      const x = s.x ?? (v ? 30 : 40), y = s.y ?? (v ? 800 : 580), S = q => q * sc;
      const line2 = `${role} · ${phone}`, tw = Math.max(len(name) * 28 * .5, len(line2) * 15 * .62) + 6, bw = 40 + 22 + 10 + len(cta) * 18 * .62;
      const w = 10 + 84 + 16 + tw + 16 + bw + 12, h = 2 + 20 + 84, X = px => x + S(px), Y = py => y + S(py - h / 2);
      out.push(box(b, 'Dải môi giới', X(0), Y(0), S(w), S(h), [glass(C, S(w), S(h), S(h / 2))], { anim: 'slide_l' }));
      av(X(1 + 10 + 42), Y(h / 2), S(84));
      out.push(text(b, delay({ text: name, x: r1(X(1 + 10 + 84 + 16)), y: r1(Y(h / 2 - 54.5 / 2 + 17.5)), align: 'left', size: r1(S(28)), lh: 1.25, weight: 400, color: C.ivory, font: C.serif }, .3), hc));
      out.push(text(b, delay({ text: line2, x: r1(X(1 + 10 + 84 + 16)), y: r1(Y(h / 2 + 54.5 / 2 - 9.75)), align: 'left', size: r1(S(15)), lh: 1.3, weight: 600, color: C.gold, font: C.sans }, .3), hc));
      pill('Nút gọi', X(1 + 10 + 84 + 16 + tw + 16), Y(h / 2), S(18), S(20), S(12), goldG, C.navyV, 'phone', cta, .7);
      return { elements: out, missing: ['nền mờ kính', 'vòng nhịp quanh nút Gọi (động)'] };
    }
    const x = s.x ?? (v ? ctx.W / 2 : ctx.W * .7), y = s.y ?? (v ? 680 : ctx.H / 2), w = s.w || 600, fs = reFit(name, 40, w - 80, .5, 26), web = s.website ?? B.website;
    const h = 1 + 34 + 128 + 16 + fs * 1.25 + 2 + 17 * 1.3 + 18 + 36 * 1.2 + 22 + 22 * 1.2 + 28 + (web ? 18 + 17 * NORMAL : 0) + 32 + 1, G = scaler(x, y, w, h, sc);
    out.push(box(b, 'Thẻ môi giới', G.X(0), G.Y(0), G.S(w), G.S(h), [glass(C, G.S(w), G.S(h), G.S(24))], { anim: 'slide_u' }));
    let yy = 1 + 34;
    av(G.X(w / 2), G.Y(yy + 64), G.S(128)); yy += 128 + 16;
    out.push(text(b, delay({ text: name, x: r1(G.X(w / 2)), y: r1(G.Y(yy + fs * 1.25 / 2)), size: r1(G.S(fs)), lh: 1.25, weight: 400, color: C.ivory, font: C.serif }, .3), hc)); yy += fs * 1.25 + 2;
    out.push(text(b, delay({ text: role.toUpperCase(), x: r1(G.X(w / 2)), y: r1(G.Y(yy + 17 * 1.3 / 2)), size: r1(G.S(17)), lh: 1.3, weight: 600, color: C.gold, font: C.sans }, .3), hc)); yy += 17 * 1.3 + 18;
    const pw = 30 + 12 + len(phone) * 36 * .6, px0 = w / 2 - pw / 2, py = yy + 36 * 1.2 / 2;
    out.push(delay({ ...b, type: 'icon', icon: ICO('phone'), x: r1(G.X(px0 + 15)), y: r1(G.Y(py)), size: Math.round(G.S(30)), color: C.gold, sw: 1.8, anim: 'pop', hideCaptions: hc }, .5));
    out.push(text(b, delay({ text: phone, x: r1(G.X(px0 + 42)), y: r1(G.Y(py)), align: 'left', size: r1(G.S(36)), lh: 1.2, weight: 800, color: C.ivory, font: C.sans }, .5), hc)); yy += 36 * 1.2 + 22;
    const zw = s.zalo === false ? 0 : 52 + 26 + 10 + len('Zalo') * 22 * .62, cw = 56 + 26 + 10 + len(cta) * 22 * .62, row = zw + (zw ? 16 : 0) + cw, by = yy + (22 * 1.2 + 28) / 2;
    if (zw) pill('Nút Zalo', G.X(w / 2 - row / 2), G.Y(by), G.S(22), G.S(26), G.S(14), '#0068FF', '#FFFFFF', 'chat', 'Zalo', .7);
    pill('Nút gọi', G.X(w / 2 - row / 2 + zw + (zw ? 16 : 0)), G.Y(by), G.S(22), G.S(28), G.S(14), goldG, C.navyV, 'phone', cta, .7);
    yy += 22 * 1.2 + 28;
    if (web) out.push(text(b, delay({ text: String(web), x: r1(G.X(w / 2)), y: r1(G.Y(yy + 18 + 17 * NORMAL / 2)), size: r1(G.S(17)), weight: 500, color: rgba(C.ivoryV, .6), font: C.sans }, .5), hc));
    return { elements: out, missing: ['nền mờ kính', 'vòng nhịp quanh nút Gọi (động)', 'giãn chữ vai trò'] };
  }

  // Ảnh trình chiếu: mỗi ảnh một cảnh photo (toàn khung hoặc thẻ) nối tiếp, chồng mờ xfade; nhãn phòng + số ảnh theo từng ảnh;
  // lớp tối và thanh tiến độ một celem. Ken Burns còn phóng, không trôi chéo.
  function re_gallery(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, C = rePal(B), b = base(s, ctx, 'Ảnh trình chiếu'), hc = s.hideCaptions ?? false;
    const imgs = s.images && s.images.length ? s.images : (s.media ? [].concat(s.media) : []), n = Math.max(1, imgs.length), labels = s.labels || [];
    const T0 = b.t0, T1 = b.t1, per = s.per || (T1 - T0) / n, xf = Math.min(s.xfade ?? .5, per * .5), full = (s.mode || 'full') === 'full', out = [];
    const slot = j => [T0 + j * per, j === n - 1 ? T1 : Math.min(T1, T0 + (j + 1) * per + xf)];
    let cb = null;
    if (!full) {
      const w = s.w || 560, h = s.h || 700, sc = s.card ? 1 : (s.size || (v ? 60 : 54)) / 60;
      const c0 = s.card || { x: (s.x ?? (v ? ctx.W / 2 : ctx.W * .7)) - w / 2, y: (s.y ?? (v ? 560 : ctx.H / 2)) - h / 2, w, h };
      cb = { x: c0.x + c0.w / 2 - c0.w * sc / 2, y: c0.y + c0.h / 2 - c0.h * sc / 2, w: c0.w * sc, h: c0.h * sc, sc };
    }
    // nền chờ như placeholder của module (ảnh chưa có / hỏng thì vẫn thấy nền + icon nhà; ảnh thật phủ kín lên trên)
    const pb = full ? { x: 0, y: 0, w: ctx.W, h: ctx.H } : cb, pr = full ? 0 : 26 * cb.sc;
    out.push(box(b, 'Nền chờ ảnh', pb.x, pb.y, pb.w, pb.h, [{ k: 'round', x: 0, y: 0, w: pb.w, h: pb.h, r: pr, fill: { from: mix(C.navyV, '#ffffff', .2), to: C.navyV, angle: 165 } },
      { k: 'round', x: -pb.w * .25, y: -pb.h * .2, w: pb.w * .9, h: pb.h * .6, r: pb.w * .45, fill: rgba(C.goldV, .12) }], { anim: 'fade' }));
    out.push({ ...b, type: 'icon', icon: ICO('house'), x: r1(pb.x + pb.w / 2), y: r1(pb.y + pb.h * .46), size: Math.round(pb.w * .26), color: rgba(C.goldV, .9), sw: 1.1, anim: 'fade' });
    for (let j = 0; j < n && j < 12; j++) {
      const [a0, a1] = slot(j), src = imgs[j] || '', ph = { ...b, t0: r1(a0 * 100) / 10 / 10, t1: r1(a1 * 100) / 10 / 10, type: 'photo', kb: .12, kb_dir: j % 2 ? -1 : 1, fade: j ? Math.max(.1, xf) : .3 };
      if (j < n - 1) delete ph.keep;
      if (typeof src === 'string') ph.src = src; else ph.media = src;
      if (full) ph.mode = 'full';
      else Object.assign(ph, { mode: 'card', card: { x: r1(cb.x), y: r1(cb.y), w: r1(cb.w), h: r1(cb.h), r: r1(26 * cb.sc) }, border_w: r1(1.5 * cb.sc), border_color: rgba(C.goldV, .55) });
      out.push(ph);
    }
    if (full) {
      out.push(box(b, 'Lớp tối', 0, 0, ctx.W, ctx.H, [{ k: 'rect', x: 0, y: 0, w: ctx.W, h: ctx.H * .22, fill: { from: rgba(C.navyV, .5), to: rgba(C.navyV, 0), angle: 180 } },
        { k: 'rect', x: 0, y: ctx.H * .45, w: ctx.W, h: ctx.H * .21, fill: { from: rgba(C.navyV, 0), to: rgba(C.navyV, .55), angle: 180 } },
        { k: 'rect', x: 0, y: ctx.H * .66, w: ctx.W, h: ctx.H * .34, fill: { from: rgba(C.navyV, .55), to: rgba(C.navyV, .88), angle: 180 } }]));
      if (s.progress !== false) {
        const top = v ? 150 : 36, sw = (ctx.W - 80 - (n - 1) * 8) / n, L = [];
        for (let j = 0; j < n; j++) L.push({ k: 'round', x: 40 + j * (sw + 8), y: top, w: sw, h: 3, r: 2, fill: rgba(C.ivoryV, .3) });
        for (let j = 0; j < n && L.length < 12; j++) if (j * per <= 3) L.push({ k: 'round', x: 40 + j * (sw + 8), y: top, w: sw, h: 3, r: 2, fill: C.gold, in: 'grow_x', delay: r1(j * per * 100) / 100, dur: Math.min(2, Math.max(.1, per)) });
        out.push(box(b, 'Thanh tiến độ', 0, 0, ctx.W, top + 3, L, { anim: 'none' }));
      }
    } else out.push(box(b, 'Lớp tối', cb.x, cb.y, cb.w, cb.h, [{ k: 'round', x: 0, y: cb.h * .55, w: cb.w, h: cb.h * .45, r: 0, fill: { from: rgba(C.navyV, 0), to: rgba(C.navyV, .85), angle: 180 } }]));
    const fs = full ? s.label_size || 50 : (s.label_size || 40) * cb.sc, k = full ? 1 : cb.sc;
    const lx = full ? 44 : cb.x + 30 * k, ly = full ? (s.label_y ?? (v ? 870 : 600)) : cb.y + cb.h - 28 * k;
    for (let j = 0; j < n && j < 12; j++) {
      const lab = labels[j]; if (lab == null || lab === '') continue;
      const a0 = T0 + j * per, a1 = j === n - 1 ? T1 : T0 + (j + 1) * per, d = j ? xf * .5 : .2, lb = { ...b, t0: r1(a0 * 100) / 10 / 10, t1: r1(a1 * 100) / 10 / 10 };
      if (j < n - 1) delete lb.keep;
      const cnt = `${String(j + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`, cw = len(cnt) * 16 * k * .78 + 12 * k + 60 * k, ch = 16 * k * 1.3;
      const cy = ly - fs * 1.25 - 4 * k - 6 * k - ch;
      out.push(delay(box(lb, 'Số ảnh', lx, cy, cw, ch, [{ k: 'text', x: 0, y: 0, w: cw - 72 * k, h: ch, text: '{text}', font: C.sansL, size: 16 * k, weight: 700, color: C.goldV, ls: 3.5 * k, align: 'left', lh: 1.3 },
        { k: 'rect', x: cw - 60 * k, y: ch / 2 - k, w: 60 * k, h: 2 * k, fill: C.goldV, in: 'grow_x', dur: .55 }], { text: cnt, hideCaptions: hc }), d));
      out.push(text(lb, delay({ text: String(lab), x: r1(lx), y: r1(ly - fs * 1.25 / 2), align: 'left', size: r1(fs), lh: 1.25, weight: 400, color: C.ivory, font: C.serif, anim: 'slide_l' }, d), hc));
    }
    return { elements: out, missing: ['Ken Burns chỉ phóng, không trôi chéo', 'nhãn phòng trượt vào thay vì lộ dần', ...(full ? [] : ['ảnh thẻ bật nhẹ mỗi lần chuyển'])] };
  }

  // ---- review (gói review, S31 M220) ----
  const rvPal = (B, s = {}) => ({
    cardV: s.bg || B.dark || '#0E0E10', goodV: s.good || B.good || B.primary || '#00E08A', hlV: s.hl || B.accent || '#FFE14D', badV: s.bad || B.bad || '#FF4D4D',
    good: s.good || B.good || tokC(B, 'primary', '#00E08A'), hl: s.hl || tokC(B, 'accent', '#FFE14D'), bad: s.bad || B.bad || '#FF4D4D',
    text: s.color || tokC(B, 'light', '#FFFFFF'), muted: tokC(B, 'muted', '#9A9AA6'),
    disp: s.font ? clean(s.font) : tokF(B, 'disp', "'Montserrat','Be Vietnam Pro',sans-serif"), dispC: B.disp && B.disp !== 'var(--disp)' && !s.font ? '@disp' : 'Montserrat',
    font: tokF(B, 'font', SANS), fontC: B.font && B.font !== 'var(--sans)' ? '@font' : 'Be Vietnam Pro',
  });
  const rvK = (s, v) => (s.size ?? (v ? 100 : 82)) / 100;
  const rvCard = (P, w, h, k) => ({ k: 'round', x: 0, y: 0, w, h, r: 28 * k, fill: { from: rgba(P.cardV, .95), to: rgba(P.cardV, .9), angle: 180 }, stroke: 'rgba(255,255,255,.09)', sw: 1.5 * k,
    shadow: { x: 0, y: 26 * k, blur: 60 * k, color: 'rgba(0,0,0,.55)' } });
  const rvNum = v => +String(v ?? '').replace(/[^\d.,]/g, '').replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.') || 0;
  const rvTier = (P, v, max = 10) => (v / max >= .8 ? [P.good, P.goodV] : v / max >= .62 ? [P.hl, P.hlV] : [P.bad, P.badV]);
  const f1s = v => (Math.round(v * 10) / 10).toFixed(1);
  const BRAND_BG = { shopee: '#EE4D2D', lazada: '#0F146D', tiktok: '#000000', tiktokshop: '#000000', tiki: '#1A94FF', sendo: '#D0021B', amazon: '#FF9900',
    apple: '#111111', samsung: '#1428A0', xiaomi: '#FF6900', oppo: '#1BA784', vivo: '#415FFF', cellphones: '#D70018', fptshop: '#CB1C22', thegioididong: '#FFD400', dienmayxanh: '#2F80ED' };
  const lum = c => { const A = hex(c); return A ? (A[0] * .299 + A[1] * .587 + A[2] * .114) / 255 : 1; };
  // ô logo (nền + icon / chữ tắt) như logoTile của gói review: một celem + một icon (khi có icon)
  function logoEls(b, icon, name, x0, y0, sz, bg0, d, hc) {
    const key = String((icon && String(icon).startsWith('si:') ? String(icon).slice(3) : name) || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const bg = bg0 && hex(bg0) ? bg0 : BRAND_BG[key] || '#FFFFFF', dark = lum(bg) < .6;
    const ini = String(name || key || '?').replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter(Boolean).map(w => [...w][0]).join('').slice(0, 2).toUpperCase() || '?';
    const L = [{ k: 'round', x: 0, y: 0, w: sz, h: sz, r: sz * .26, fill: bg, stroke: 'rgba(255,255,255,.12)', sw: 1, shadow: { x: 0, y: sz * .11, blur: sz * .28, color: 'rgba(0,0,0,.35)' } }];
    if (!icon) L.push({ k: 'text', x: 0, y: 0, w: sz, h: sz, text: '{text}', font: 'Montserrat', size: sz * (ini.length > 1 ? .34 : .44), weight: 900, color: dark ? '#FFFFFF' : '#111111', lh: 1 });
    const out = [delay(box(b, 'Logo', x0, y0, sz, sz, L, icon ? { anim: 'pop', hideCaptions: hc } : { text: ini, anim: 'pop', hideCaptions: hc }), d)];
    if (icon) out.push(delay({ ...b, type: 'icon', icon: String(icon), x: r1(x0 + sz / 2), y: r1(y0 + sz / 2), size: Math.round(sz * (String(icon).startsWith('si:') ? .58 : .66)), color: dark ? '#FFFFFF' : '#111111', anim: 'pop', hideCaptions: hc }, d));
    return out;
  }

  // Sản phẩm: ảnh + tia + quầng + lắc 3D là động → giữ module (chữ, logo, giá, huy hiệu đã bỏ) theo C44; chữ / giá / logo rã thành element.
  function rv_product(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, P = rvPal(B, s), b = base(s, ctx, s.name || 'Sản phẩm'), hc = s.hideCaptions ?? false;
    const k = rvK(s, v), x = s.x ?? ctx.W / 2, y = s.y ?? Math.round(ctx.H * .4), iw = s.img_w || (v ? 330 : 250), ih = s.img_h || (v ? 420 : 290), ns = s.name_size || 50;
    const brH = s.logo || s.brand ? 14 + (s.logo ? 44 : 22 * 1.22) : 0, nmH = 8 + ns * 1.22, prH = s.price ? 12 + 40 * 1.25 + 8 : 0;
    const H0 = ih + brH + nmH + prH, top = y - k * H0 / 2, X = px => x + (px - 330) * k, Y = py => top + py * k, S = q => q * k, out = [];
    // tên = khoảng trắng không ngắt: giữ chiều cao dòng tên (chuỗi rỗng thì module vẽ "Tên sản phẩm", ' ' thì dòng gập về 0)
    const rest = { ...s, grp: b.grp, grp_name: b.grp_name, name: ' ', brand: '', logo: '', price: '', old_price: '', badge: '', y: r1(top + k * (ih + nmH) / 2) }; delete rest.cid;
    out.push(rest);
    let yy = ih;
    if (brH) {
      const tw = s.brand ? len(s.brand) * 22 * .78 : 0, row = (s.logo ? 44 : 0) + (s.logo && s.brand ? 12 : 0) + tw, x0 = 330 - row / 2, cy = yy + 14 + (brH - 14) / 2;
      if (s.logo) out.push(...logoEls(b, s.logo, s.brand, X(x0), Y(cy) - S(22), S(44), '#FFFFFF', .28, hc));
      if (s.brand) out.push(text(b, delay({ text: String(s.brand).toUpperCase(), x: r1(X(x0 + row - tw)), y: r1(Y(cy)), align: 'left', size: r1(S(22)), weight: 800, color: P.muted, font: P.disp, anim: 'slide_u' }, .28), hc));
      yy += brH;
    }
    out.push(text(b, delay({ text: String(s.name || 'Tên sản phẩm'), x: r1(X(330)), y: r1(Y(yy + 8 + ns * 1.22 / 2)), size: r1(S(ns)), lh: 1.22, weight: 900, color: P.text, font: P.disp, anim: 'slide_u' }, .28), hc));
    yy += nmH;
    if (s.price) {
      const pw = 64 + len(s.price) * 40 * .66, ph = 40 * 1.25 + 8, ow = s.old_price ? len(s.old_price) * 24 * .6 : 0, row = pw + (ow ? 14 + ow : 0), x0 = 330 - row / 2, cy = yy + 12 + ph / 2;
      out.push(delay(box(b, 'Giá', X(x0), Y(cy) - S(ph / 2), S(pw), S(ph), [
        { k: 'pill', x: 0, y: 0, w: S(pw), h: S(ph), fill: P.hl, rot: -3, shadow: { x: 0, y: S(8), blur: 0, color: 'rgba(0,0,0,.45)' } },
        { k: 'round', x: S(14), y: S(ph / 2 - 6), w: S(12), h: S(12), r: S(6), fill: rgba(P.cardV, .9) },
        { k: 'text', x: S(40), y: 0, w: S(pw - 64), h: S(ph), text: '{text}', font: P.dispC, size: S(40), weight: 900, color: '#111111', lh: 1.25, rot: -3 }], { text: String(s.price), anim: 'pop', hideCaptions: hc }), .55));
      if (ow) {
        out.push(text(b, delay({ text: String(s.old_price), x: r1(X(x0 + pw + 14)), y: r1(Y(cy)), align: 'left', size: r1(S(24)), weight: 700, color: P.muted, font: P.disp, anim: 'fade' }, .6), hc));
        out.push(delay({ ...b, type: 'shape', shape: 'line', card: { x: r1(X(x0 + pw + 12)), y: r1(Y(cy) - S(3)), w: r1(S(ow + 4)), h: r1(S(6)) }, stroke: P.badV, stroke_w: r1(S(3)), anim: 'wipe' }, .75));
      }
    }
    if (s.badge) {
      const bw = 32 + len(s.badge) * 22 * .72, bh = 22 * 1.3 + 12, bx = 330 + iw / 2 + 6 - bw;
      out.push(delay(box(b, 'Huy hiệu', X(bx), Y(ih * .08), S(bw), S(bh), [{ k: 'pill', x: 0, y: 0, w: S(bw), h: S(bh), fill: P.bad, rot: 8, shadow: { x: 0, y: S(8), blur: S(18), color: 'rgba(0,0,0,.4)' } },
        { k: 'text', x: 0, y: 0, w: S(bw), h: S(bh), text: '{text}', font: P.dispC, size: S(22), weight: 900, color: '#FFFFFF', lh: 1.3, rot: 8 }], { text: String(s.badge), anim: 'pop', hideCaptions: hc }), .55));
    }
    return { elements: out, missing: ['ảnh sản phẩm + tia + quầng + lắc 3D giữ khối module (C44)', 'giãn chữ thương hiệu', 'bóng chữ tên sản phẩm', 'thẻ giá bo đều hai đầu'] };
  }

  // Con dấu kết luận: dấu, icon tròn, dòng phụ rã hết; cú đập ×2.6, rung, vòng sóng, tia, chớp đổi thành pop.
  function rv_verdict(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, P = rvPal(B, s), hc = s.hideCaptions ?? false;
    const V = { buy: ['ĐÁNG MUA', P.good, P.goodV, '✓'], consider: ['CÂN NHẮC', P.hl, P.hlV, '!'], skip: ['KHÔNG NÊN MUA', P.bad, P.badV, '✕'] }[s.verdict || 'buy'] || ['ĐÁNG MUA', P.good, P.goodV, '✓'];
    const label = String(s.text || V[0]), colV = s.color && hex(s.color) ? s.color : V[2], b = base(s, ctx, `Kết luận: ${label}`);
    const fs = s.font_size || Math.min(86, Math.max(40, 560 / (len(label) * .74))), k = rvK(s, v), x = s.x ?? ctx.W / 2, y = s.y ?? Math.round(ctx.H * .55), rot = s.rotate ?? -7;
    const sw = 14 + 68 + len(label) * fs * .78, sh = 14 + 20 + fs * 1.28, subH = s.sub ? 26 + 28 * 1.35 : 0, Hb = sh + subH, top = y - k * Hb / 2;
    const S = q => q * k, X = px => x + (px - sw / 2) * k, Y = py => top + py * k, out = [];
    if (s.backdrop === 'dim') out.push(box(b, 'Nền tối', 0, 0, ctx.W, ctx.H, [{ k: 'rect', x: 0, y: 0, w: ctx.W, h: ctx.H, fill: rgba(P.cardV, .6) }]));
    out.push(box(b, 'Con dấu', X(0), Y(0), S(sw), S(sh), [
      { k: 'round', x: 0, y: 0, w: S(sw), h: S(sh), r: S(18), fill: rgba(P.cardV, .88), stroke: colV, sw: S(7), rot, shadow: { x: 0, y: S(20), blur: S(40), color: 'rgba(0,0,0,.5)' } },
      { k: 'round', x: S(12), y: S(12), w: S(sw - 24), h: S(sh - 24), r: S(10), stroke: rgba(colV, .8), sw: S(3), rot },
      { k: 'text', x: 0, y: 0, w: S(sw), h: S(sh), text: '{text}', font: P.dispC, size: S(fs), weight: 900, color: colV, lh: 1.28, ls: S(fs * .02), rot, shadow: { x: 0, y: 0, blur: S(18), color: rgba(colV, .55) } }],
    { text: label, anim: 'pop', hideCaptions: hc }));
    // icon tròn ở góc trên trái của dấu (xoay theo dấu quanh tâm dấu)
    const a = rot * Math.PI / 180, ox = -26 + 32 - sw / 2, oy = -30 + 32 - sh / 2, icx = sw / 2 + ox * Math.cos(a) - oy * Math.sin(a), icy = sh / 2 + ox * Math.sin(a) + oy * Math.cos(a);
    out.push(delay(box(b, 'Icon kết luận', X(icx - 32), Y(icy - 32), S(64), S(64), [
      { k: 'round', x: 0, y: 0, w: S(64), h: S(64), r: S(32), fill: colV, stroke: rgba(P.cardV, .95), sw: S(5) },
      { k: 'text', x: 0, y: 0, w: S(64), h: S(64), text: '{text}', font: P.dispC, size: S(38), weight: 900, color: '#0B0B0C', lh: 1 }], { text: V[3], anim: 'pop', hideCaptions: hc }), .12));
    if (s.sub) out.push(text(b, delay({ text: String(s.sub), x: r1(X(sw / 2)), y: r1(Y(sh + 26 + 28 * 1.35 / 2)), size: r1(S(28)), lh: 1.35, weight: 800, style: 'white', color: P.text, font: P.font, anim: 'slide_u' }, .5), hc));
    return { elements: out, missing: ['đập vào ×2.6 + rung + vòng sóng / tia / chớp thay bằng pop', 'icon ✓ / ✕ là ký tự thay vì nét vẽ'] };
  }

  // Chú thích chỉ điểm: chấm, đường gấp khúc (2 đoạn shape line), hộp chữ. Vòng lan quanh chấm (nhịp lặp) bỏ.
  function rv_callout(s, ctx) {
    const B = ctx.brand || {}, P = rvPal(B, s), col = s.color || P.hl, colV = s.color && hex(s.color) ? s.color : P.hlV, b = base(s, ctx, s.text || 'Chú thích'), hc = s.hideCaptions ?? false;
    const px = s.px ?? ctx.W * .5, py = s.py ?? ctx.H * .4, x = s.x ?? ctx.W * .72, y = s.y ?? ctx.H * .3, bw = s.w || 250, k = (s.size ?? 100) / 100, dir = px < x ? -1 : 1;
    const ax = x + dir * (bw * k) / 2, ay = y, ex = ax + dir * 34, tw = bw - 36 - 4, tL = Math.max(1, Math.ceil(len(s.text || 'Tính năng') * 26 * .62 / tw));
    const sL = s.sub ? Math.max(1, Math.ceil(len(s.sub) * 18 * .55 / tw)) : 0, bh = 24 + 4 + tL * 26 * 1.28 + (sL ? 2 + sL * 18 * 1.35 : 0), out = [];
    const seg = (x1, y1, x2, y2, d, w0, c) => {
      const L = Math.hypot(x2 - x1, y2 - y1), ang = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI, mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      const o = { ...b, type: 'shape', shape: 'line', card: { x: r1(mx - (L + w0) / 2), y: r1(my - 6), w: r1(L + w0), h: 12 }, stroke: c, stroke_w: w0, anim: 'wipe' };
      if (Math.abs(ang) > .05) o.rot = r1(ang);
      return delay(o, d);
    };
    if (Math.hypot(ex - px, ay - py) > 1) { out.push(seg(px, py, ex, ay, .15, 7, 'rgba(0,0,0,.45)')); out.push(seg(px, py, ex, ay, .15, 3.5, colV)); }
    out.push(seg(ex, ay, ax, ay, .35, 7, 'rgba(0,0,0,.45)')); out.push(seg(ex, ay, ax, ay, .35, 3.5, colV));
    out.push(box(b, 'Chấm', px - 10, py - 10, 20, 20, [{ k: 'round', x: 0, y: 0, w: 20, h: 20, r: 10, fill: colV, stroke: 'rgba(0,0,0,.5)', sw: 2 }], { anim: 'pop', hideCaptions: hc }));
    const S = q => q * k, x0 = x - S(bw) / 2, y0 = y - S(bh) / 2, al = dir < 0 ? 'left' : 'right', tx = dir < 0 ? x0 + S(20) : x0 + S(bw - 20);
    out.push(delay(box(b, 'Hộp chú thích', x0, y0, S(bw), S(bh), [{ k: 'round', x: 0, y: 0, w: S(bw), h: S(bh), r: S(16), fill: rgba(P.cardV, .92), stroke: colV, sw: S(2), shadow: { x: 0, y: S(12), blur: S(30), color: 'rgba(0,0,0,.5)' } }], { anim: 'pop', hideCaptions: hc }), .5));
    const ty = y0 + S(14) + S(tL * 26 * 1.28) / 2;
    out.push(text(b, delay({ text: String(s.text || 'Tính năng'), x: r1(tx), y: r1(ty), w: Math.round(S(tw)), align: al, size: r1(S(26)), lh: 1.28, weight: 900, color: col, font: P.disp, anim: 'fade' }, .55), hc));
    if (sL) out.push(text(b, delay({ text: String(s.sub), x: r1(tx), y: r1(y0 + S(14 + tL * 26 * 1.28 + 2) + S(sL * 18 * 1.35) / 2), w: Math.round(S(tw)), align: al, size: r1(S(18)), lh: 1.35, weight: 600, color: P.text, font: P.font, anim: 'fade' }, .6), hc));
    return { elements: out, missing: ['vòng lan quanh chấm (lặp) bỏ', 'đường gấp khúc vẽ bằng 2 đoạn thẳng'] };
  }

  // Mã giảm giá: vé (cuống vàng + thân tối + đường xé nét đứt), chữ giảm, mã gõ dần, nút sao chép, hạn dùng.
  function rv_coupon(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, P = rvPal(B, s), b = base(s, ctx, `Mã ${s.code || 'REVIEW15'}`), hc = s.hideCaptions ?? false;
    const Wt = 620, Ht = 236, sx = 200, k = rvK(s, v), x = s.x ?? ctx.W / 2, y = s.y ?? Math.round(ctx.H * .44), G = scaler(x, y, Wt, Ht, k), S = G.S, out = [];
    out.push(box(b, 'Vé', G.X(0), G.Y(0), S(Wt), S(Ht), [
      { k: 'round', x: 0, y: 0, w: S(Wt), h: S(Ht), r: S(22), fill: P.cardV, stroke: 'rgba(255,255,255,.1)', sw: S(1.5), shadow: { x: 0, y: S(22), blur: S(34), color: 'rgba(0,0,0,.55)' } },
      { k: 'round', x: 0, y: 0, w: S(sx + 24), h: S(Ht), r: S(22), fill: P.hl },
      { k: 'rect', x: S(sx), y: 0, w: S(26), h: S(Ht), fill: P.cardV },
      { k: 'line', x: S(sx - (Ht - 52) / 2), y: S(Ht / 2 - 2), w: S(Ht - 52), h: S(4), stroke: 'rgba(0,0,0,.4)', sw: S(3), dash: true, rot: 90 }], { anim: 'slide_r' }));
    const disc = String(s.discount || '15%'), dz = disc.length > 4 ? 46 : 64, dl = String(s.discount_label ?? 'GIẢM'), stH = 22 * 1.3 + dz * 1.1 + (s.sub ? 4 + 17 * 1.3 : 0);
    let yy = Ht / 2 - stH / 2;
    out.push(text(b, delay({ text: dl, x: r1(G.X(sx / 2)), y: r1(G.Y(yy + 22 * 1.3 / 2)), size: r1(S(22)), lh: 1.3, weight: 900, color: '#111111', font: P.disp, anim: 'fade' }, .15), hc)); yy += 22 * 1.3;
    out.push(text(b, delay({ text: disc, x: r1(G.X(sx / 2)), y: r1(G.Y(yy + dz * 1.1 / 2)), size: r1(S(dz)), lh: 1.1, weight: 900, color: '#111111', font: P.disp, anim: 'pop' }, .2), hc)); yy += dz * 1.1;
    if (s.sub) out.push(text(b, delay({ text: String(s.sub), x: r1(G.X(sx / 2)), y: r1(G.Y(yy + 4 + 17 * 1.3 / 2)), size: r1(S(17)), lh: 1.3, weight: 700, color: '#111111', font: P.font, anim: 'fade' }, .25), hc));
    const code = String(s.code || 'REVIEW15'), cs = code.length > 10 ? 30 : 38, cH = 17 + cs * 1.3, cW = 37 + len(code) * cs * .68, rx = sx + 30;
    const colH = 30 + 12 + cH + 12 + (18 * 1.3 + 14), r0 = Ht / 2 - colH / 2, lab = String(s.label ?? 'MÃ GIẢM GIÁ');
    let lx = rx;
    if (s.logo) { out.push(...logoEls(b, s.logo, s.shop, G.X(rx), G.Y(r0), S(30), '', .2, hc)); lx += 40; }
    out.push(text(b, delay({ text: lab, x: r1(G.X(lx)), y: r1(G.Y(r0 + 15)), align: 'left', size: r1(S(18)), lh: 1.3, weight: 900, color: P.muted, font: P.disp, anim: 'fade' }, .2), hc));
    const cy0 = r0 + 30 + 12;
    out.push(delay(box(b, 'Ô mã', G.X(rx), G.Y(cy0), S(cW), S(cH), [{ k: 'round', x: 0, y: 0, w: S(cW), h: S(cH), r: S(12), fill: rgba(P.hlV, .08), stroke: P.hlV, sw: S(2.5), dash: true }]), .3));
    out.push(text(b, delay({ text: code, x: r1(G.X(rx + 18.5)), y: r1(G.Y(cy0 + cH / 2)), align: 'left', size: r1(S(cs)), lh: 1.3, weight: 800, color: P.text, font: "Menlo,'SF Mono',Consolas,'Courier New',monospace", anim: 'type' }, .45), hc));
    const by0 = cy0 + cH + 12, cp = '⧉ ' + String(s.copy ?? 'SAO CHÉP'), bw = 36 + len(cp) * 18 * .74, bh = 18 * 1.3 + 14;
    out.push(delay(box(b, 'Nút sao chép', G.X(rx), G.Y(by0), S(bw), S(bh), [{ k: 'pill', x: 0, y: 0, w: S(bw), h: S(bh), fill: P.good },
      { k: 'text', x: 0, y: 0, w: S(bw), h: S(bh), text: '{text}', font: P.dispC, size: S(18), weight: 900, color: '#0B0B0C', lh: 1.3, ls: S(1) }], { text: cp, anim: 'pop', hideCaptions: hc }), .8));
    if (s.expiry) out.push(text(b, delay({ text: String(s.expiry), x: r1(G.X(rx + bw + 14)), y: r1(G.Y(by0 + bh / 2)), align: 'left', size: r1(S(17)), lh: 1.3, weight: 700, color: P.muted, font: P.font, anim: 'fade' }, .85), hc));
    return { elements: out, missing: ['khuyết tròn hai đầu đường xé', 'vé lắc nhẹ + bay vào từ phải xấp xỉ', 'nút sao chép không nhịp đập'] };
  }

  // So giá các sàn: thẻ, tiêu đề, mỗi dòng (ô, logo, tên, ghi chú, giá), nhãn "RẺ NHẤT" ở dòng rẻ nhất.
  function rv_price_compare(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, P = rvPal(B, s), b = base(s, ctx, s.title ?? 'So giá các sàn'), hc = s.hideCaptions ?? false;
    const shops = s.shops || [], prices = shops.map(q => rvNum(q.price)), pos = prices.filter(p => p > 0);
    const bi = typeof s.best === 'number' ? s.best : pos.length ? prices.indexOf(Math.min(...pos)) : -1, st = s.stagger ?? .28;
    const w = s.w || 600, rowH = 84, headH = 21 * 1.3, noteH = s.note ? 14 + 16 * 1.35 : 0, h = 52 + headH + shops.length * (14 + rowH) + noteH;
    const k = rvK(s, v), G = scaler(s.x ?? ctx.W / 2, s.y ?? Math.round(ctx.H * .37), w, h, k), S = G.S, out = [];
    out.push(box(b, 'Thẻ so giá', G.X(0), G.Y(0), S(w), S(h), [rvCard(P, S(w), S(h), k), { k: 'round', x: S(26), y: S(26 + headH / 2 - 5), w: S(10), h: S(10), r: S(3), fill: P.hl }], { anim: 'slide_u' }));
    out.push(text(b, { text: String(s.title ?? 'So giá các sàn').toUpperCase(), x: r1(G.X(46)), y: r1(G.Y(26 + headH / 2)), align: 'left', size: r1(S(21)), lh: 1.3, weight: 900, color: P.hl, font: P.disp }, hc));
    let last = 0;
    shops.forEach((q, i) => {
      const d = Math.max(0, (q.t ?? b.t0 + .35 + i * st) - b.t0), y0 = 26 + headH + 14 + i * (14 + rowH), best = i === bi, cy = y0 + rowH / 2;
      last = Math.max(last, d);
      out.push(delay(box(b, q.shop || `Dòng ${i + 1}`, G.X(26), G.Y(y0), S(w - 52), S(rowH), [{ k: 'round', x: 0, y: 0, w: S(w - 52), h: S(rowH), r: S(18),
        fill: best ? rgba(P.goodV, .12) : 'rgba(255,255,255,.04)', stroke: best ? P.goodV : 'rgba(255,255,255,.06)', sw: S(2) }], { anim: 'slide_r' }), d));
      out.push(...logoEls(b, q.icon, q.shop, G.X(40), G.Y(cy - 28), S(56), q.bg, d, hc));
      const nx = 40 + 56 + 16, two = !!q.note;
      out.push(text(b, delay({ text: String(q.shop || ''), x: r1(G.X(nx)), y: r1(G.Y(two ? cy - 22.95 / 2 : cy)), align: 'left', size: r1(S(25)), lh: 1.25, weight: 900, color: P.text, font: P.disp, anim: 'fade' }, d), hc));
      if (two) out.push(text(b, delay({ text: String(q.note), x: r1(G.X(nx)), y: r1(G.Y(cy + 31.25 / 2)), align: 'left', size: r1(S(17)), lh: 1.35, weight: 600, color: P.muted, font: P.font, anim: 'fade' }, d), hc));
      out.push(text(b, delay({ text: String(q.price || ''), x: r1(G.X(w - 46)), y: r1(G.Y(cy)), align: 'right', size: r1(S(29)), lh: 1.25, weight: 900, color: best ? P.good : P.text, font: P.disp, anim: 'fade' }, d), hc));
    });
    if (bi >= 0 && bi < shops.length) {
      const lab = String(s.best_label ?? 'RẺ NHẤT'), bw = 24 + len(lab) * 15 * .78, bh = 15 * 1.35 + 6, y0 = 26 + headH + 14 + bi * (14 + rowH);
      out.push(delay(box(b, 'Nhãn rẻ nhất', G.X(w - 26 - 2 - 16 - bw), G.Y(y0 - 15 + 2), S(bw), S(bh), [{ k: 'pill', x: 0, y: 0, w: S(bw), h: S(bh), fill: P.good },
        { k: 'text', x: 0, y: 0, w: S(bw), h: S(bh), text: '{text}', font: P.dispC, size: S(15), weight: 900, color: '#0B0B0C', lh: 1.35, ls: S(.9) }], { text: lab, anim: 'pop', hideCaptions: hc }), last + .3));
    }
    if (s.note) out.push(text(b, delay({ text: String(s.note), x: r1(G.X(26)), y: r1(G.Y(h - 26 - 16 * 1.35 / 2)), w: Math.round(S(w - 52)), align: 'left', size: r1(S(16)), lh: 1.35, weight: 400, color: P.muted, font: P.font, anim: 'fade' }, last + .3), hc));
    return { elements: out, missing: ['nền mờ kính', 'dòng rẻ nhất sáng màu ngay từ lúc hiện', 'giãn chữ tiêu đề'] };
  }

  // Điểm chi tiết: thẻ, tiêu đề, mỗi dòng (icon, nhãn, thanh chạy dài ra, điểm đếm).
  function rv_rating_bar(s, ctx) {
    const B = ctx.brand || {}, v = ctx.H > ctx.W, P = rvPal(B, s), b = base(s, ctx, s.title ?? 'Điểm chi tiết'), hc = s.hideCaptions ?? false, max = s.max || 10;
    const items = s.items || [], w = s.w || 600, lw = s.label_w || 160, headH = 21 * 1.3, rH = 34, h = 56 + headH + items.length * (18 + rH);
    const k = rvK(s, v), G = scaler(s.x ?? ctx.W / 2, s.y ?? Math.round(ctx.H * .37), w, h, k), S = G.S, out = [];
    out.push(box(b, 'Thẻ điểm', G.X(0), G.Y(0), S(w), S(h), [rvCard(P, S(w), S(h), k), { k: 'round', x: S(28), y: S(28 + headH / 2 - 5), w: S(10), h: S(10), r: S(3), fill: P.hl }], { anim: 'slide_u' }));
    out.push(text(b, { text: String(s.title ?? 'Điểm chi tiết').toUpperCase(), x: r1(G.X(48)), y: r1(G.Y(28 + headH / 2)), align: 'left', size: r1(S(21)), lh: 1.3, weight: 900, color: P.hl, font: P.disp }, hc));
    items.forEach((q, i) => {
      const d = Math.max(0, (q.t ?? b.t0 + .3 + i * (s.stagger ?? .2)) - b.t0), cy = 28 + headH + 18 + i * (rH + 18) + rH / 2, sc = +q.score || 0;
      const [col, colV] = q.color ? [q.color, hex(q.color) ? q.color : P.goodV] : rvTier(P, sc, max);
      let xx = 28;
      if (q.icon) { out.push(delay({ ...b, type: 'icon', icon: String(q.icon), x: r1(G.X(xx + 17)), y: r1(G.Y(cy)), size: Math.round(S(34)), color: '#FFFFFF', anim: 'pop', hideCaptions: hc }, d)); xx += 34 + 14; }
      out.push(text(b, delay({ text: String(q.label || ''), x: r1(G.X(xx)), y: r1(G.Y(cy)), align: 'left', size: r1(S(23)), lh: 1.32, weight: 700, color: P.text, font: P.font, anim: 'slide_l' }, d), hc));
      xx += lw + 14;
      const bw = Math.max(20, w - 28 - 58 - 14 - xx), fw = bw * Math.min(1, Math.max(0, sc / max));
      out.push(delay(box(b, `Thanh ${q.label || i + 1}`, G.X(xx), G.Y(cy - 7), S(bw), S(14), [{ k: 'round', x: 0, y: 0, w: S(bw), h: S(14), r: S(7), fill: 'rgba(255,255,255,.08)' },
        ...(fw > 0 ? [{ k: 'round', x: 0, y: 0, w: S(fw), h: S(14), r: S(7), fill: colV, shadow: { x: 0, y: 0, blur: S(12), color: rgba(colV, .55) }, in: 'grow_x', dur: .7 }] : [])]), d));
      out.push(text(b, delay({ text: f1s(sc), x: r1(G.X(w - 28)), y: r1(G.Y(cy)), align: 'right', size: r1(S(27)), lh: 1.25, weight: 900, color: col, font: P.disp, anim: 'fade', count: .7 }, d), hc));
    });
    return { elements: out, missing: ['nền mờ kính', 'giãn chữ tiêu đề'] };
  }

  // ---- HyperFrames ----
  // cta-lockup (khung 1920×1080 'full', vừa khung; engine gắn khối phủ cả khung, đơn vị cq theo 1920×1080, màu nút mặc định tím
  // theo biến của bản demo): nền tối + dòng hành động, nút, dòng phụ.
  function hf_cta_lockup(s, ctx) {
    const V = s.vars || {}, act = String(V.action_line ?? 'Start building today'), btn = String(V.button_label ?? 'Get HyperFrames'), mic = String(V.microcopy ?? 'Free while in beta');
    const acc = { green: '#22C55E', blue: '#38BDF8', violet: '#A78BFA' }[V.accent] || '#A78BFA', b = base(s, ctx, 'CTA kết video'), hc = s.hideCaptions ?? false;
    const k0 = Math.min(ctx.W / 1920, ctx.H / 1080) * (s.size ?? 100) / 100, cx = s.x ?? ctx.W / 2, cy = s.y ?? ctx.H / 2;
    const hx = cx - 960 * k0, hy = cy - 540 * k0, cw = 1920, ch = 1080, X0 = hx, Y0 = hy, S = q => q * k0, out = [];
    out.push(box(b, 'Nền CTA', hx, hy, S(1920), S(1080), [{ k: 'rect', x: 0, y: 0, w: S(1920), h: S(1080), fill: '#0B0C0E' },
      { k: 'round', x: S(260), y: S(-40), w: S(1400), h: S(1030), r: S(700), fill: '#15181D', opacity: .85, shadow: { x: 0, y: 0, blur: S(260), color: '#15181D' } }], { anim: 'fade' }));
    const af = Math.min(.1 * cw, .14 * ch), aw = .86 * cw, aL = Math.max(1, Math.ceil(len(act) * af * .5 / aw)), bf = Math.min(.043 * cw, .068 * ch);
    const bH = bf + 2 * .032 * ch, bW = Math.min(.78 * cw, Math.max(.34 * cw, 2 * .055 * cw + len(btn) * bf * .56)), mf = Math.min(.03 * cw, .042 * ch), mL = Math.max(1, Math.ceil(len(mic) * mf * .52 / (.76 * cw)));
    const tot = aL * af * 1.02 + .065 * ch + bH + .038 * ch + mL * mf * 1.25;
    let yy = ch / 2 - tot / 2;
    out.push(text(b, delay({ text: act, x: r1(X0 + S(cw / 2)), y: r1(Y0 + S(yy + aL * af * 1.02 / 2)), w: Math.round(S(aw)), size: r1(S(af)), lh: 1.02, weight: 760, color: '#F8FAFC', font: 'Inter,system-ui,sans-serif', anim: 'slide_u' }, .05), hc));
    yy += aL * af * 1.02 + .065 * ch;
    out.push(delay(box(b, 'Nút CTA', X0 + S(cw / 2 - bW / 2), Y0 + S(yy), S(bW), S(bH), [{ k: 'pill', x: 0, y: 0, w: S(bW), h: S(bH), fill: acc, shadow: { x: 0, y: S(.022 * ch), blur: S(.06 * ch), color: rgba(acc, .28) } },
      { k: 'text', x: 0, y: 0, w: S(bW), h: S(bH), text: '{text}', font: 'Inter', size: S(bf), weight: 700, color: '#07110D', lh: 1 }], { text: btn, anim: 'pop', hideCaptions: hc }), .56));
    yy += bH + .038 * ch;
    out.push(text(b, delay({ text: mic, x: r1(X0 + S(cw / 2)), y: r1(Y0 + S(yy + mL * mf * 1.25 / 2)), w: Math.round(S(.76 * cw)), size: r1(S(mf)), lh: 1.25, weight: 500, color: '#AEB7C5', font: 'Inter,system-ui,sans-serif', anim: 'slide_u' }, 1.18), hc));
    return { elements: out, missing: ['nền vignette tròn thành nền phẳng', 'cả khối trôi nhẹ khi giữ', 'giãn chữ âm (letter-spacing) của dòng hành động'] };
  }

  const CONV = { top_item, top_number, kinetic_hook, kinetic_cta, kinetic_slam, kinetic_words, re_specs, re_price,
    re_title, re_agent, re_gallery, rv_product, rv_verdict, rv_callout, rv_coupon, rv_price_compare, rv_rating_bar, 'hf:cta-lockup': hf_cta_lockup,
    kinetic_zoomcut, kinetic_broll, kinetic_emoji, news_lowerthird, news_headline, mt_seoul_word, mt_result_card };
  // khoá bộ chuyển: loại module, hoặc 'hf:<block>' cho khối HyperFrames
  const keyOf = s => (s && s.type === 'hf' ? 'hf:' + (s.block || s.hf || '') : s && s.type);
  // S37: celem (element riêng, engine/explode/celem.js) chỉ rã khi có từ 2 lớp và chưa thuộc nhóm (dev-memory ai-video-studio-076)
  const has = s => !!(s && typeof s === 'object' && Object.prototype.hasOwnProperty.call(CONV, keyOf(s)) && (s.type === 'hf' || !s.hf) &&
    (s.type !== 'celem' || (!s.grp && Array.isArray(s.spec?.layers) && s.spec.layers.length >= 2)));

  function explode(scene, ctx = {}) {
    if (!has(scene)) return { ok: false, elements: [], missing: [`chưa có bộ chuyển cho ${keyOf(scene)}`] };
    const c = { W: 720, H: 1280, brand: {}, ...ctx };
    const r = CONV[keyOf(scene)](scene, c);
    for (const e of r.elements) { if (scene.hidden) e.hidden = true; if (scene.locked) e.locked = true; }
    return { ok: true, elements: r.elements, missing: r.missing || [] };
  }

  // S31 M222: bộ chuyển thêm theo gói ở engine/explode/<nhóm>.js gọi add({ loại: fn }) với các hàm dựng chung H (không ghi đè loại đã có).
  // Node: nạp hết file trong engine/explode/ ngay sau khi xuất api; trình duyệt: studio/index.html nạp từng file sau explode.js.
  const H = { SANS, ANTON, KIN, SERIF, NORMAL, r1, len, hex, rgba, mix, isLight, clean, tokC, tokF, base, text, box, rnd, delay, isImg,
    fitN, fitPx, upper, scaler, words, glass, reFit, rvPal, rvK, rvCard, rvTier, f1s, logoEls, nwPal, nwLogo, MT };
  function add(map) {
    for (const [k, fn] of Object.entries(map || {})) if (typeof fn === 'function' && !Object.prototype.hasOwnProperty.call(CONV, k)) CONV[k] = fn;
    api.types = Object.keys(CONV);
  }
  const api = { explode, has, add, H, types: Object.keys(CONV) };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
    const fs = require('fs'), pth = require('path'), dir = pth.join(__dirname, 'explode');
    if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort()) require(pth.join(dir, f));
  }
  if (root) root.EXPLODE = api;
})(typeof window !== 'undefined' ? window : null);
