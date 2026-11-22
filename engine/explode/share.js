// S31 M222: bộ chuyển gói share (engine/packs/share.js): thẻ giấy kem (celem, bỏ hạt giấy), chữ serif / sans thành text một dòng.
// "*từ khoá*" (nghiêng serif màu nhấn trong module) thành chữ thường: một dòng chữ chỉ có một kiểu (ghi ở missing).
// Thẻ dưới neo mép dưới (y = mép dưới, mặc định 985 dọc / 690 ngang) như rootB của gói. Nghiêng nhẹ của thẻ (tilt ≈ 1°) bỏ.
(function (X) {
  if (!X) return;
  const { SANS, SERIF, NORMAL, r1, len, rgba, mix, tokC, tokF, base, text, box, delay } = X.H;
  const DISP = "'DM Serif Display','Playfair Display',Georgia,serif";
  const pal = (B, s = {}) => {
    const x = s.palette || {};
    const paperV = x.paper || B.paper || '#F4EDE2', inkV = x.ink || B.ink || B.dark || '#1D1B19', accV = x.accent || B.primary || '#D9653B', sageV = x.sage || B.sage || B.accent || '#8FA98F';
    return { paperV, inkV, accV, sageV, paper: paperV, ink: x.ink ? inkV : B.ink ? inkV : tokC(B, 'dark', inkV), acc: x.accent ? accV : tokC(B, 'primary', accV),
      sage: x.sage || B.sage ? sageV : tokC(B, 'accent', sageV), muted: x.muted || B.muted || '#7D7166',
      serif: x.serif || B.serif || SERIF, sans: x.sans || tokF(B, 'font', SANS) };
  };
  const plain = t => String(t ?? '').replace(/\*/g, '');
  // nền giấy: gradient sáng → sẫm nhẹ + bóng (hạt giấy SVG của module không có ở celem)
  const paper = (P, w, h, r) => ({ k: 'round', x: 0, y: 0, w, h, r, fill: { from: mix(P.paperV, '#FFFFFF', .25), to: mix(P.paperV, '#6E461E', .07), angle: 180 },
    shadow: { x: 0, y: 22, blur: 44, color: 'rgba(29,18,8,.34)' } });
  const bot = ctx => (ctx.H > ctx.W ? 985 : 690);
  const lines = (t, size, em, w) => Math.max(1, Math.ceil(len(t) * size * em / Math.max(40, w)));
  // "1.000+" → số "1.000" + đuôi "+" (đuôi nhỏ nghiêng); "80%" giữ % trong số lớn (như parseNum của gói)
  function numParts(v) {
    const str = String(v ?? ''), m = /\d[\d.,]*/.exec(str);
    if (!m) return { num: str, suf: '', pct: false };
    const raw = m[0].replace(/[.,]$/, ''), suf = str.slice(m.index + raw.length).trim(), pct = suf.startsWith('%');
    return { num: str.slice(0, m.index) + raw + (pct ? '%' : ''), suf: pct ? suf.slice(1).trim() : suf, pct };
  }

  // Con số lớn: thẻ giấy, nhãn trên (kicker), số đếm (DM Serif), đuôi nghiêng, vạch xanh chạy dài, dòng nhãn.
  function sh_stat(s, ctx) {
    const B = ctx.brand || {}, P = pal(B, s), b = base(s, ctx, s.kicker || s.label ? `Số ${plain(s.value ?? '90%')}` : 'Con số'), hc = s.hideCaptions ?? true;
    const size = s.size || 124, onCard = s.card !== false, { num, suf, pct } = numParts(s.value ?? '90%');
    const lsz = Math.round(size * .21), lw = s.w || 520, ssz = Math.round(size * (pct ? .4 : .44));
    const numW = len(num) * size * .44 + (suf ? ssz * .22 + len(suf) * ssz * .5 : 0);
    const labL = s.label ? lines(s.label, lsz, .52, lw) : 0, labW = s.label ? Math.min(lw, len(s.label) * lsz * .52) : 0;
    const kH = s.kicker ? 18 * 1.5 : 0, nH = size * 1.12 + size * .04, barH = 19, labH = labL * lsz * 1.4;
    const w = Math.max(numW, labW, s.kicker ? len(s.kicker) * 18 * .82 : 0) + 92, h = 22 + kH + nH + barH + labH + 26;
    const x = s.x ?? ctx.W / 2, y1 = s.y ?? bot(ctx), x0 = x - w / 2, y0 = y1 - h, out = [];
    if (onCard) out.push(box(b, 'Thẻ số', x0, y0, w, h, [paper(P, w, h, 26)], { anim: 'pop' }));
    let yy = y0 + 22;
    if (s.kicker) { out.push(text(b, { text: String(s.kicker).toUpperCase(), x: r1(x), y: r1(yy + kH / 2), size: 18, lh: 1.5, weight: 700, style: 'dark', color: onCard ? P.sage : '#E9DFC9', font: P.sans, anim: 'fade' }, hc)); yy += kH; }
    const ny = yy + size * .04 + size * 1.12 / 2, nx = suf ? x - numW / 2 + len(num) * size * .44 / 2 : x;
    out.push(text(b, delay({ text: num, x: r1(nx), y: r1(ny), size, lh: 1.12, weight: 400, italic: false, style: 'dark', color: s.color || (onCard ? P.acc : '#FBF6EE'), font: DISP, anim: 'pop', count: Math.min(5, Math.max(.2, s.count ?? 1.1)) }, .15), hc));
    if (suf) out.push(text(b, delay({ text: suf, x: r1(x - numW / 2 + len(num) * size * .44 + ssz * .22), y: r1(ny + size * .2), align: 'left', size: ssz, lh: 1.12, weight: 600, italic: !pct, style: 'dark', color: onCard ? P.ink : '#FBF6EE', font: P.serif, anim: 'fade' }, .15), hc));
    yy += nH + 6;
    out.push(delay(box(b, 'Vạch', x - 60, yy, 120, 3, [{ k: 'round', x: 0, y: 0, w: 120, h: 3, r: 2, fill: P.sageV, in: 'grow_x', dur: .6 }]), .7));
    yy += 13;
    if (s.label) out.push(text(b, delay({ text: String(s.label), x: r1(x), y: r1(yy + labH / 2), w: Math.round(Math.min(lw, labW + 4)), size: lsz, lh: 1.4, weight: 600, italic: false, style: 'dark', color: onCard ? P.muted : '#F4EDE2', font: P.sans, anim: 'fade' }, .5), hc));
    return { elements: out, missing: ['hạt giấy', 'thẻ nghiêng 1°', 'giãn chữ nhãn trên', 'độ rộng chữ đo xấp xỉ'] };
  }

  // Thẻ trích dẫn: thẻ giấy, dấu “ lớn màu nhấn, lời trích (serif, xuống dòng trong hộp), vạch + tác giả. full: trang giấy phủ khung.
  function sh_quote(s, ctx) {
    const B = ctx.brand || {}, P = pal(B, s), v = ctx.H > ctx.W, full = !!s.full, b = base(s, ctx, 'Trích dẫn'), hc = s.hideCaptions ?? true;
    const size = s.size || (full ? 52 : 40), q = plain(s.text || 'Đi chậm cũng được.'), w = s.w || (full ? (v ? 580 : 900) : (v ? 600 : 760));
    const tw = full ? w : w - 88, tL = lines(q, size, .5, tw), tH = 6 + tL * size * 1.38, asz = Math.round(size * .5), aH = s.author ? 22 + asz * 1.4 : 0;
    const n = q.split(/\s+/).filter(Boolean).length, done = .3 + n / (s.wps ?? 5), out = [];
    let x0, y0, h;
    if (full) {
      out.push(box(b, 'Trang giấy', 0, 0, ctx.W, ctx.H, [{ k: 'rect', x: 0, y: 0, w: ctx.W, h: ctx.H, fill: { from: mix(P.paperV, '#FFFFFF', .25), to: mix(P.paperV, '#6E461E', .07), angle: 180 } }], { anim: 'wipe' }));
      h = tH + aH; x0 = (s.x ?? ctx.W / 2) - w / 2; y0 = (s.y ?? ctx.H * .5) - h / 2;
      out.push(text(b, delay({ text: '“', x: r1(x0 + w / 2), y: r1(y0 - 170 + 120), size: 240, lh: 1, weight: 400, italic: false, style: 'dark', color: P.acc, font: DISP, anim: 'pop' }, .05), hc));
    } else {
      h = 58 + tH + aH + 38; x0 = (s.x ?? ctx.W / 2) - w / 2; y0 = (s.y ?? bot(ctx)) - h;
      out.push(box(b, 'Thẻ trích dẫn', x0, y0, w, h, [paper(P, w, h, 22)], { anim: 'slide_u' }));
      out.push(text(b, delay({ text: '“', x: r1(x0 + 26), y: r1(y0 - 74 + 100), align: 'left', size: 200, lh: 1, weight: 400, italic: false, style: 'dark', color: P.acc, font: DISP, anim: 'pop' }, .05), hc));
      x0 += 44; y0 += 58;
    }
    out.push(text(b, delay({ text: q, x: r1(full ? x0 + w / 2 : x0), y: r1(y0 + tH / 2 + 3), w: Math.round(tw), align: full ? 'center' : 'left', size, lh: 1.38, weight: 500, italic: false, style: 'dark', color: P.ink, font: P.serif, anim: 'fade' }, .3), hc));
    if (s.author) {
      const ay = y0 + tH + 22 + asz * 1.4 / 2, aw = len(s.author) * asz * .52, ax = full ? x0 + w / 2 - (aw + 52) / 2 : x0;
      out.push(delay(box(b, 'Vạch tác giả', ax, ay - 1, 38, 2, [{ k: 'rect', x: 0, y: 0, w: 38, h: 2, fill: P.sageV, in: 'grow_x', dur: .4 }]), done + .05));
      out.push(text(b, delay({ text: String(s.author), x: r1(ax + 52), y: r1(ay), align: 'left', size: asz, lh: 1.4, weight: 600, italic: false, style: 'dark', color: P.muted, font: P.sans, anim: 'slide_l' }, done + .05), hc));
    }
    return { elements: out, missing: ['từ khoá *…* nghiêng màu nhấn thành chữ thường', 'từng từ hiện dần thay bằng cả đoạn', 'gạch chân vẽ tay', 'hạt giấy', 'thẻ nghiêng'] };
  }

  X.add({ sh_stat, sh_quote });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
