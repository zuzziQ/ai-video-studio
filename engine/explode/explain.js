// Bộ chuyển rã module của gói explain (engine/packs/explain.js, S31 M222): ex_board_hook, ex_deck_title, ex_deck_card, ex_deck_numeral,
// ex_stan_hook, ex_stan_step, ex_stan_cta, ex_pp_hook, ex_os_pen. Nền phủ khung / người nói / icon app / bảng màu bút là phần
// động hoặc vẽ riêng của gói nên theo C44 giữ một scene module "phần còn lại" (chữ thay bằng khoảng trắng không ngắt để giữ cỡ
// khung), chữ rã thành text / celem đặt đúng chỗ. Toạ độ đo từ DOM của module ở 720×1280 (mặt người mặc định y = 0,41 H).
(function (X) {
  if (!X) return;
  const { base, text, box, delay, r1, len, tokC } = X.H;
  const INTER = "'Inter','Be Vietnam Pro',sans-serif", TIGHT = "'Inter Tight','Inter','Be Vietnam Pro',sans-serif";
  const SERIF = "'Playfair Display','DM Serif Display',serif", SIGN = "'Pacifico','Be Vietnam Pro',cursive";
  const NB = ' ';
  // độ rộng chữ xấp xỉ (em) theo loại ký tự, Inter đậm; k nhân thêm cho font khác
  const tw = (t, size, k = 1) => [...String(t ?? '')].reduce((a, c) => a + (c === ' ' ? .27 : /\d/.test(c) ? .56 : /[()·.,:;!?'«»›→\-]/.test(c) ? .32
    : c !== c.toLowerCase() ? .68 : .52), 0) * size * k;
  // chuỗi khoảng trắng không ngắt rộng xấp xỉ w px (giữ cỡ khung module khi bỏ chữ); nbsp đo: Inter ≈ 0,212 em, Pacifico ≈ 0,257 em
  const pad = (w, size, em = .212) => NB.repeat(Math.max(1, Math.round(w / (size * em))));
  const faceY = ctx => (ctx.face && ctx.face.y) || ctx.H * .41;
  const chest = (ctx, d = 0) => Math.min(1080, Math.max(800, faceY(ctx) + 340 + d));
  const accent = (s, B) => s.color || ({ blue: '#0A84FF', orange: '#FF9F0A', green: '#30D158', red: '#FF453A' })[s.accent] || s.accent || tokC(B, 'primary', '#0A84FF');
  const keepMod = (s, b, o) => { const r = { ...s, grp: b.grp, grp_name: b.grp_name, ...o }; delete r.cid; return r; };
  // dải chữ đen trên nền trắng (strip của Stan): celem chữ nhật + chữ; cx, cy = tâm
  function strip(b, name, txt, size, cx, cy, o = {}) {
    let w = tw(txt, size, .98) + .64 * size, sz = size;
    if (w > 680) { sz = size * 680 / w; w = 680; }
    const h = sz * 1.39;
    return box(b, name, cx - w / 2, cy - h / 2, w, h, [{ k: 'rect', x: 0, y: 0, w, h, fill: o.bg || '#FFFFFF', shadow: { x: 0, y: 4, blur: 14, color: 'rgba(0,0,0,.18)' } },
      { k: 'text', x: -20, y: 0, w: w + 40, h, text: '{text}', font: 'Inter', size: sz, weight: o.w || 700, color: o.fg || '#000000', lh: 1.15, ls: -.025 * sz }],
    { text: String(txt), anim: o.anim || 'wipe', hideCaptions: !!o.hc });
  }

  // Viên chữ mở đầu (bảng vẽ): viên trắng + vạch vàng dưới phần *nhấn* + chữ, dựng lại hết bằng một celem.
  function ex_board_hook(s, ctx) {
    const raw = String(s.text || 'Vẽ ra thì *dễ hiểu*'), plain = raw.replace(/\*/g, ''), size = s.size || 38, b = base(s, ctx, plain.slice(0, 30));
    const wT = tw(plain, size, .95), w = wT + 52, h = size * 1.2 + 28, x = s.x ?? ctx.W / 2, y = s.y ?? 880, hc = s.hideCaptions ?? true;
    const L = [{ k: 'pill', x: 0, y: 0, w, h, fill: '#FFFFFF', shadow: { x: 0, y: 8, blur: 24, color: 'rgba(0,0,0,.25)' } }];
    const m = /\*([^*]+)\*/.exec(raw);
    if (m) {
      const pre = raw.slice(0, m.index).replace(/\*/g, ''), x0 = 26 + tw(pre, size, .95), ch = size * 1.21, top = (h - ch) / 2;
      L.push({ k: 'rect', x: x0, y: top + ch * .55, w: tw(m[1], size, .95), h: ch * .45, fill: '#FFE14D' });
    }
    const o = box(b, 'Viên chữ', x - w / 2, y - h / 2, w, h, L, { anim: 'pop', hideCaptions: hc });
    const t1 = text(b, delay({ text: plain, x, y, size, lh: 1.2, weight: 700, style: 'dark', color: '#16171B', font: INTER, anim: 'pop' }, .04), hc);
    return { elements: [o, t1], missing: ['phóng vào outBack thay bằng pop', 'vạch nhấn đo theo độ rộng chữ xấp xỉ'] };
  }

  // Tiêu đề lời hứa (thẻ bước): nền navy giữ khối module (chữ = khoảng trắng); dòng nhỏ, chữ lớn, dòng phụ rã.
  function ex_deck_title(s, ctx) {
    const small = String(s.small || 'ba bước để'), big = String(s.big || 'LÀM CHỦ'), b = base(s, ctx, big), hc = s.hideCaptions ?? true;
    const top = s.y ?? ctx.H / 2 - 90, st = s.stagger ?? .18, nw = small.split(/\s+/).filter(Boolean).length, bt = .25 + nw * st;
    const bsz = s.size || Math.min(128, Math.round(1000 / Math.max(1, len(big)))), cx = ctx.W / 2, warm = '#FAE9D4';
    const out = [keepMod(s, b, { small: NB, big: NB, sub: '', big_t: s.t0 + bt })];
    const sW = Math.min(ctx.W - 40, tw(small.toUpperCase(), 44, .9) * .88 + len(small) * 44 * .123 + 40);
    out.push(delay(box(b, 'Dòng nhỏ', cx - sW / 2, top, sW, 48.4, [{ k: 'text', x: 0, y: 0, w: sW, h: 48.4, text: '{text}', font: 'Playfair Display', size: 44, weight: 500,
      color: warm, lh: 1.1, ls: 44 * .09, upper: true }], { text: small, anim: 'fade', hideCaptions: hc }), .15));
    const bW = Math.min(ctx.W - 20, len(big) * bsz * .7 + 40);
    out.push(delay(box(b, 'Chữ lớn', cx - bW / 2, top + 48.4 + 14, bW, bsz * 1.05, [{ k: 'text', x: 0, y: 0, w: bW, h: bsz * 1.05, text: '{text}', font: 'Playfair Display', size: bsz,
      weight: 600, color: '#FFFFFF', lh: 1, ls: -bsz * .08, shadow: { x: 2, y: 0, blur: 0, color: 'rgba(58,91,255,.7)' } }], { text: big, anim: 'pop', hideCaptions: hc }), bt));
    if (s.sub) out.push(text(b, delay({ text: String(s.sub), x: cx, y: r1(top + 48.4 + 14 + bsz * 1.05 + 20 + 20.4), size: 34, lh: 1.2, weight: 500, italic: true, style: 'dark',
      color: 'rgba(250,233,212,.85)', font: SERIF, anim: 'fade' }, bt + .4), hc));
    return { elements: out, missing: ['tách màu RGB của chữ lớn thay bằng một bóng lam', 'co ngang 0,88 xấp xỉ bằng giãn chữ', 'dòng nhỏ hiện cả dòng thay vì từng từ', 'nền navy giữ khối module (C44)'] };
  }

  // Thẻ chữ (thẻ bước): nền giữ khối module (text = khoảng trắng); cụm chữ thành một text khung rộng, *serif* / [hộp] / ! bỏ kiểu riêng.
  function ex_deck_card(s, ctx) {
    const raw = String(s.text || ''), plain = raw.replace(/[*[\]!]/g, '').replace(/\s+/g, ' ').trim(), b = base(s, ctx, plain.slice(0, 30) || 'Thẻ chữ'), hc = s.hideCaptions ?? true;
    const look = s.look || 'navy', col = { navy: '#FAE9D4', white: '#0E1828', blue: '#FFFFFF', cream: '#141414' }[look] || '#FAE9D4', size = s.size || 64, y = s.y ?? ctx.H / 2;
    const out = [keepMod(s, b, { text: '', sub: '' })];
    delete out[0].words;
    const ser = /\*/.test(raw);
    out.push(text(b, delay({ text: plain, x: ctx.W / 2, y: r1(y), w: ctx.W - 68, size, lh: 1.1, weight: 600, style: 'dark', color: col, font: TIGHT, italic: false, anim: 'fade' }, s.words_at ?? .3), hc));
    if (s.sub) out.push(text(b, delay({ text: String(s.sub), x: ctx.W / 2, y: r1(y + 150), size: 34, lh: 1.2, weight: 500, italic: true, style: 'dark', color: col, font: SERIF, anim: 'fade' }, (s.sub_t ?? s.t0 + 1.2) - s.t0), hc));
    return { elements: out, missing: ['từng từ hiện lần lượt thay bằng cả cụm', ser ? 'chữ *serif nghiêng* thành cùng kiểu' : 'hộp lam [..] / nháy ! bỏ', 'nền giữ khối module (C44)'] };
  }

  // Thẻ số bước: nền màu + số nghiêng khổng lồ giữ khối module (text rỗng); cụm chữ, nhãn rã như ex_deck_card.
  function ex_deck_numeral(s, ctx) {
    const num = s.num ?? 1, look = s.look || ['navy', 'white', 'blue'][(Math.max(1, +num || 1) - 1) % 3], raw = String(s.text || ''), y = s.y ?? ctx.H / 2;
    const plain = raw.replace(/[*[\]!]/g, '').replace(/\s+/g, ' ').trim(), b = base(s, ctx, `Bước ${num} ${plain}`.slice(0, 40)), hc = s.hideCaptions ?? true;
    const col = { navy: '#FCFEFF', white: '#0E1828', blue: '#FFFFFF', cream: '#141414' }[look] || '#FCFEFF', out = [keepMod(s, b, { text: '', label: '' })];
    delete out[0].words;
    out.push(text(b, delay({ text: plain, x: ctx.W / 2, y: r1(y), w: ctx.W - 60, size: s.size || 70, lh: 1.1, weight: 600, style: 'dark', color: col, font: TIGHT, italic: false, anim: 'fade' }, s.words_at ?? .4), hc));
    if (s.label) out.push(text(b, delay({ text: String(s.label).toUpperCase(), x: ctx.W / 2, y: r1(y - 130 + 15), size: 30, lh: 1, weight: 500, style: 'dark', color: col, font: SERIF, italic: false, anim: 'fade' }, .2), hc));
    return { elements: out, missing: ['từng từ hiện lần lượt thay bằng cả cụm', 'chữ *serif* / hộp lam [..] / nháy ! thành cùng kiểu', 'số khổng lồ + nền giữ khối module (C44)'] };
  }

  // Mở đầu Stan: hàng icon app giữ khối module (lines rỗng); mỗi dòng tiêu đề thành một dải trắng (celem) quét từ trái.
  function ex_stan_hook(s, ctx) {
    const lines = s.lines || ['hướng dẫn tự động hoá AI', 'cho ý tưởng nội dung'], b = base(s, ctx, String(lines[0] || 'Mở đầu').slice(0, 30)), hc = s.hideCaptions ?? false;
    const out = [keepMod(s, b, { lines: [] })];
    let yy = (s.y ?? 150) + 66 + 22;
    lines.forEach((L, i) => { const sz = i ? 32 : 40; yy += i ? 2 : 0; out.push(delay(strip(b, `Dòng ${i + 1}`, L, sz, ctx.W / 2, yy + sz * 1.39 / 2, { hc }), .3 + i * .15)); yy += sz * 1.39; });
    return { elements: out, missing: ['quét chữ clip-path thay bằng wipe của celem', 'hàng icon app giữ khối module (C44)'] };
  }

  // Nhãn bước dưới cằm: [Bước n], dải tiêu đề, hàng icon app giữ khối module (chữ = khoảng trắng).
  function ex_stan_step(s, ctx) {
    const lab = `[${s.label || 'Bước ' + (s.num ?? 1)}]`, txt = String(s.text || 'Tạo một kênh riêng'), b = base(s, ctx, `${lab} ${txt}`.slice(0, 40)), hc = s.hideCaptions ?? true;
    const y = s.y ?? chest(ctx, 10), cx = ctx.W / 2;
    const inner = String(s.label || 'Bước ' + (s.num ?? 1)), out = [], icons = (s.icons || []).length > 0, sy = y + 36 + 8 + 36 * 1.39 / 2;
    // có icon: giữ module (ngoặc [ ] + dải trắng còn lại, chữ = khoảng trắng cùng độ rộng), chữ đè lên; không icon: dựng lại hết
    if (icons) out.push(keepMod(s, b, { label: pad(tw(inner, 30, 1.04), 30), text: pad(tw(txt, 36, 1.04), 36) }));
    out.push(text(b, { text: icons ? inner : lab, x: cx, y: r1(y + 18), size: 30, lh: 1.2, weight: 800, style: 'dark', color: '#FFFFFF', font: INTER, anim: 'pop' }, hc));
    if (icons) out.push(text(b, delay({ text: txt, x: cx, y: r1(sy), size: 36, lh: 1.15, weight: 700, style: 'dark', color: '#000000', font: INTER, anim: 'fade' }, .12), hc));
    else out.push(delay(strip(b, 'Dải bước', txt, 36, cx, sy, { hc }), .12));
    return { elements: out, missing: ['bóng mờ của nhãn [Bước]', 'icon app giữ khối module (C44)'] };
  }

  // CTA bình luận từ khoá: dải nhãn, thanh bình luận (celem), từ khoá gõ dần, dòng quà; dựng lại hết.
  function ex_stan_cta(s, ctx) {
    const B = ctx.brand || {}, c = accent(s, B), kw = String(s.keyword || 'kịch bản'), b = base(s, ctx, `Bình luận ${kw}`), hc = s.hideCaptions ?? true;
    const y = s.y ?? chest(ctx, 10), cx = ctx.W / 2, out = [];
    out.push(strip(b, 'Nhãn CTA', s.label || 'bình luận từ khoá để nhận', 28, cx, y + 28 * 1.39 / 2, { w: 600, anim: 'slide_u', hc }));
    const by = y + 28 * 1.39 + 12, bx = cx - 300;
    out.push(delay(box(b, 'Thanh bình luận', bx, by, 600, 78, [{ k: 'pill', x: 0, y: 0, w: 600, h: 78, fill: '#FFFFFF', shadow: { x: 0, y: 10, blur: 30, color: 'rgba(0,0,0,.3)' } },
      { k: 'round', x: 16, y: 16, w: 46, h: 46, r: 10.6, fill: { from: '#B4B4B8', to: '#8E8E93', angle: 160 } },
      { k: 'round', x: 534, y: 12, w: 54, h: 54, r: 27, fill: c }], { anim: 'slide_u' }), .05));
    out.push(delay({ ...text(b, { text: `«${kw}»`, x: bx + 76, y: r1(by + 39), align: 'left', size: 28, lh: 1.2, weight: 700, style: 'dark', color: '#111111', font: INTER, anim: 'type' }, hc), anim_dur: r1(Math.max(.3, len(kw) / 14)) }, .45));
    if (s.gift) out.push(text(b, delay({ text: `→ ${s.gift}`, x: cx, y: r1(by + 78 + 12 + 14.4), size: 24, lh: 1.2, weight: 600, style: 'dark', color: '#FFFFFF', font: INTER, anim: 'slide_u' }, .1), hc));
    return { elements: out, missing: ['icon người / tia sét trong thanh bình luận', 'nút gửi nảy khi gõ xong', 'bóng mờ của dòng quà'] };
  }

  // Mở đầu trang sản phẩm: nền chuyển, thẻ người nói, thẻ tối + icon giữ khối module (tên / dòng phụ = khoảng trắng, lines rỗng);
  // tên, dòng phụ, các tầng tiêu đề rã thành text.
  function ex_pp_hook(s, ctx) {
    const name = String(s.name || 'Tên sản phẩm (ví dụ)'), sub = String(s.sub || 'Thương hiệu · 2026'), b = base(s, ctx, name.slice(0, 30)), hc = s.hideCaptions ?? true;
    const lines = s.lines || ['Một cuốn sách', 'đổi cách tôi', '*dùng điện thoại*'], top = s.y ?? 150, cx = ctx.W / 2;
    const subW = tw(sub, 20), out = [keepMod(s, b, { name: NB, sub: pad(subW * 1.06, 20, .23), lines: [] })];
    out.push(delay(text(b, { text: name, x: cx, y: r1(top + 22 + 19.2), size: 32, lh: 1.2, weight: 600, style: 'dark', color: '#FFFFFF', font: INTER, anim: 'fade' }, hc), .1));
    out.push(delay(text(b, { text: sub, x: r1(cx + 7), y: r1(top + 22 + 38.4 + 8 + 12), size: 20, lh: 1.2, weight: 500, style: 'dark', color: '#BDBDBD', font: INTER, anim: 'fade' }, hc), .15));
    let yy = top + 22 + 38.4 + 8 + 24 + 22 + 34;
    lines.forEach((L, i) => {
      const ser = /^\*.*\*$/.test(L), sz = ser ? s.size_b || 70 : s.size_a || 52, h = sz * (ser ? 1.05 : 1.08);
      out.push(text(b, delay({ text: String(L).replace(/^\*|\*$/g, ''), x: cx, y: r1(yy + h / 2), size: sz, lh: ser ? 1.05 : 1.08, weight: ser ? 600 : 800, italic: ser, style: 'dark',
        color: '#0F0E0E', font: ser ? SERIF : TIGHT, anim: 'slide_u' }, .05 + i * .12), hc));
      yy += h;
    });
    return { elements: out, missing: ['giãn chữ âm của tiêu đề', 'nền chuyển + người nói + thẻ tối + icon giữ khối module (C44)'] };
  }

  // Bút ký: bảng màu bút + ngòi bút giữ khối module (chữ = khoảng trắng cùng độ rộng); chữ ký Pacifico nghiêng thành celem quét từ trái.
  function ex_os_pen(s, ctx) {
    const B = ctx.brand || {}, c = accent(s, B), txt = String(s.text || 'thành công'), size = s.size || 78, b = base(s, ctx, `Chữ ký ${txt}`), hc = s.hideCaptions ?? true;
    const x = s.x ?? ctx.W / 2, y = s.y ?? chest(ctx), w0 = s.write_at ?? .35, wd = s.write_dur ?? 1.1, tW = tw(txt, size, .78);
    const out = [keepMod(s, b, { text: pad(tW, size, .257) })];
    const w = tW + .4 * size + 60, h = size * 1.5;
    out.push(box(b, 'Chữ ký', x - w / 2, y - h / 2, w, h, [{ k: 'text', x: 0, y: 0, w, h, text: '{text}', font: 'Pacifico', size, weight: 400, color: c, lh: 1.5, rot: s.rot ?? -4,
      shadow: { x: 0, y: 4, blur: 24, color: 'rgba(0,0,0,.35)' }, in: 'wipe', delay: Math.min(3, w0), dur: Math.min(2, Math.max(.1, wd)) }], { text: txt, anim: 'none', hideCaptions: hc }));
    return { elements: out, missing: ['viền trắng mảnh của chữ ký', 'bảng màu bút + ngòi bút giữ khối module (C44)'] };
  }

  X.add({ ex_board_hook, ex_deck_title, ex_deck_card, ex_deck_numeral, ex_stan_hook, ex_stan_step, ex_stan_cta, ex_pp_hook, ex_os_pen });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
