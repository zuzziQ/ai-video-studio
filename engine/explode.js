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

  const CONV = { top_item, top_number, kinetic_hook, kinetic_cta, kinetic_slam, kinetic_words, re_specs, re_price };
  const has = s => !!(s && typeof s === 'object' && Object.prototype.hasOwnProperty.call(CONV, s.type) && !s.hf);

  function explode(scene, ctx = {}) {
    if (!has(scene)) return { ok: false, elements: [], missing: [`chưa có bộ chuyển cho ${scene && scene.type}`] };
    const c = { W: 720, H: 1280, brand: {}, ...ctx };
    const r = CONV[scene.type](scene, c);
    for (const e of r.elements) { if (scene.hidden) e.hidden = true; if (scene.locked) e.locked = true; }
    return { ok: true, elements: r.elements, missing: r.missing || [] };
  }

  const api = { explode, has, types: Object.keys(CONV) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.EXPLODE = api;
})(typeof window !== 'undefined' ? window : null);
