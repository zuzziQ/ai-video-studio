// Bộ chuyển rã module gói greenscreen (gs_tweet, gs_pointer; S31 M222). C44: thẻ bài đăng (nền, ảnh đại diện, ảnh, số tương tác đếm,
// tim) và nét vẽ của gs_pointer giữ một scene module "phần còn lại" (chữ thay bằng khoảng trắng không ngắt để bố cục không đổi);
// tên, tài khoản, nội dung bài đăng và nhãn chỉ trỏ rã thành text / celem. gs_backdrop (nền + người tách nền) không có chữ: không rã.
(function (X) {
  if (!X) return;
  const { base, text, box, delay, r1, len, tokC, tokF, SANS, clean, scaler } = X.H;
  const NB = ' ', UI = "'Inter','Be Vietnam Pro',sans-serif";
  const NAR = { I: .32, J: .58, L: .6, T: .64, F: .62, E: .64, S: .64, P: .68, M: .93, W: 1.04, O: .8, Q: .8, C: .74, G: .78, D: .78, N: .8, H: .8, U: .78, ' ': .26 };
  const base0 = ch => ch.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/Đ/g, 'D');
  const wM = (t, fs) => [...String(t).toUpperCase()].reduce((a, ch) => a + (NAR[base0(ch)] ?? (/[0-9]/.test(ch) ? .66 : /[.,:;!'|-]/.test(ch) ? .3 : .72)) * fs, 0);
  const cl = (v, a, b) => Math.min(b, Math.max(a, v));
  // số dòng xấp xỉ khi gói chữ theo từ trong hộp maxW (em = độ rộng trung bình mỗi ký tự)
  const nLines = (t, fs, maxW, em) => String(t).split('\n').reduce((n, para) => {
    let lines = 1, w = 0;
    for (const word of para.split(/\s+/).filter(Boolean)) { const ww = len(word) * fs * em, add = (w ? fs * .28 : 0) + ww; if (w && w + add > maxW) { lines++; w = ww; } else w += add; }
    return n + lines;
  }, 0);

  // Bài đăng mạng xã hội: tên (+ dấu xác minh), tài khoản · giờ, nội dung; thẻ, ảnh đại diện, ảnh, số tương tác giữ khối module.
  function gs_tweet(s, ctx) {
    const B = ctx.brand || {}, W = ctx.W, v = ctx.H > W, dark = s.theme === 'dark', hc = s.hideCaptions ?? false, b = base(s, ctx, 'Bài đăng');
    const ink = dark ? '#EEF0F3' : '#0F1419', sub = dark ? '#8B95A1' : '#5B6670', font = tokF(B, 'font', SANS);
    const w = s.w || (v ? 620 : 600), k = (s.size ?? 100) / 100, x = s.x ?? (v ? W / 2 : 420), y = s.y ?? (v ? 330 : 300);
    const body = String(s.text || 'Nội dung bài đăng…'), ts = s.text_size || ((s.text || '').length > 140 ? 23 : 26), iw = w - 48;
    const nL = Math.max(1, nLines(body, ts, iw, .53)), bodyH = nL * ts * 1.45, imgH = s.image ? 14 + (s.image_h || 230) + 2 : 0;
    const h = 22 + 54 + 14 + bodyH + imgH + 16 + 12 + 1 + 22 + 16, G = scaler(x, y, w, h, k), S = G.S;
    const name = String(s.name || 'Tên tài khoản'), handle = String(s.handle || '@taikhoan') + (s.time ? ` · ${s.time}` : '');
    const rest = { ...s, grp: b.grp, grp_name: b.grp_name, name: NB, handle: NB, time: '', verified: false, text_size: ts, text: Array(nL).fill(NB).join('\n') }; delete rest.cid;
    const out = [rest], ny = 22 + (54 - 48.1) / 2 + 27.3 / 2;
    out.push(text(b, delay({ text: name, x: r1(G.X(90)), y: r1(G.Y(ny)), align: 'left', size: r1(S(21)), lh: 1.3, weight: 800, style: 'dark', color: ink, font, anim: 'fade' }, .1), hc));
    if (s.verified !== false) {
      const tx = 90 + len(name) * 21 * .6 + 6;
      out.push(delay(box(b, 'Dấu xác minh', G.X(tx), G.Y(ny - 10), S(20), S(20), [{ k: 'round', x: 0, y: 0, w: S(20), h: S(20), r: S(10), fill: '#1D9BF0' },
        { k: 'text', x: 0, y: 0, w: S(20), h: S(20), text: '✓', font: 'Be Vietnam Pro', size: S(13), weight: 900, color: '#FFFFFF', lh: 1 }], { anim: 'pop' }), .1));
    }
    out.push(text(b, delay({ text: handle, x: r1(G.X(90)), y: r1(G.Y(ny + 27.3 / 2 + 20.8 / 2)), align: 'left', size: r1(S(16)), lh: 1.3, weight: 500, style: 'dark', color: sub, font: UI, anim: 'fade' }, .1), hc));
    out.push(text(b, delay({ text: body, x: r1(G.X(24)), y: r1(G.Y(90 + bodyH / 2)), w: Math.round(S(iw)), align: 'left', size: r1(S(ts)), lh: 1.45, weight: 500, style: 'dark', color: ink, font, anim: 'fade' }, .25), hc));
    return { elements: out, missing: ['chữ nội dung hiện dần từng từ thay bằng cả khối', 'số dòng nội dung đo xấp xỉ', 'khi có gs_backdrop: thẻ nằm sau người nói và phóng theo gs_zoomfocus, chữ rã nằm trước',
      s.avatar ? '' : 'ảnh đại diện chữ cái đầu thành A'].filter(Boolean) };
  }

  // Chỉ trỏ (vòng / mũi tên / khung / gạch chân / tay): nét vẽ giữ khối module, nhãn nghiêng −3° rã thành celem.
  // Mũi tên / tay không có from: điểm đầu (và nhãn) tính theo người nói mặc định của gs_backdrop, ghi vào from của khối giữ lại;
  // có from: nhãn đặt như khi không có gs_backdrop.
  function gs_pointer(s, ctx) {
    const B = ctx.brand || {}, W = ctx.W, H = ctx.H, v = H > W, hc = s.hideCaptions ?? false, b = base(s, ctx, s.label ? `Chỉ ${s.label}` : 'Chỉ trỏ');
    const kind = s.kind || 'arrow', k = (s.size ?? 100) / 100;
    const x = s.x ?? W / 2, y = s.y ?? (v ? 300 : 260), h = (s.h ?? (v ? 110 : 100)) * k;
    const ph = H * (v ? 52 : 92) / 100, pg = { x: v ? W / 2 : W * .77, top: H - ph, h: ph };
    const fr = s.from || { x: pg.x + (x < pg.x ? -40 : 40), y: pg.top + pg.h * .14 };
    const rest = { ...s, grp: b.grp, grp_name: b.grp_name, label: '' }; delete rest.cid;
    if ((kind === 'arrow' || kind === 'hand') && !s.from) rest.from = { x: r1(fr.x), y: r1(fr.y) };
    const out = [rest];
    if (s.label) {
      const lab = String(s.label), lf = Math.round(26 * k), pw = 32 + wM(lab, lf), phh = 8 + lf * 1.3;
      const ly = s.label_y ?? (kind === 'arrow' ? fr.y + (fr.y > y ? 26 : -60) : (y - h / 2 - 66 > 110 ? y - h / 2 - 66 : y + h / 2 + 26));
      const lx = cl(s.label_x ?? (kind === 'arrow' ? (s.from ? fr.x : cl(fr.x + (fr.x < W / 2 ? -150 : 150), 160, W - 160)) : x), 160, W - 160);
      const col = s.color ? clean(s.color) : tokC(B, 'primary', '#FF3B30'), font = !s.font && B.disp && B.disp !== 'var(--disp)' ? '@disp' : 'Montserrat';
      out.push(delay(box(b, `Nhãn ${lab}`, lx - pw / 2, ly, pw, phh, [{ k: 'round', x: 0, y: 0, w: pw, h: phh, r: 10, fill: col, rot: -3, shadow: { x: 0, y: 6, blur: 0, color: 'rgba(0,0,0,.35)' } },
        { k: 'text', x: 0, y: 0, w: pw, h: phh, text: '{text}', font, size: lf, weight: 900, color: '#FFFFFF', lh: 1.3, rot: -3 }], { text: lab, anim: 'pop', hideCaptions: hc }), .35));
    }
    return { elements: out, missing: ['nhãn bật ×1,3 thay bằng pop', 'điểm đầu mũi tên theo người nói mặc định (không đọc gs_backdrop đang bật)'] };
  }

  X.add({ gs_tweet, gs_pointer });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
