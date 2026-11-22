// Bộ chuyển rã module gói transform (tf_stamp; S31 M222). C44: tia xoay, pháo giấy, chớp, sao lấp lánh (và hình nổ của kiểu 'wow')
// giữ một scene module "phần còn lại" (chữ thay bằng khoảng trắng không ngắt để bố cục không đổi); con dấu chữ và dòng phụ rã thành
// celem + text đặt đúng chỗ ở khung đã ổn định.
(function (X) {
  if (!X) return;
  const { base, text, box, delay, r1, len, rgba, tokC, tokF, SANS, clean } = X.H;
  const NB = ' ';
  const NAR = { I: .32, J: .58, L: .6, T: .64, F: .62, E: .64, S: .64, P: .68, M: .93, W: 1.04, O: .8, Q: .8, C: .74, G: .78, D: .78, N: .8, H: .8, U: .78, ' ': .26 };
  const base0 = ch => ch.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/Đ/g, 'D');
  // độ rộng xấp xỉ Montserrat đậm chữ hoa (px), ls = giãn chữ (em)
  const wM = (t, fs, ls = 0) => [...String(t).toUpperCase()].reduce((a, ch) => a + ((NAR[base0(ch)] ?? (/[0-9]/.test(ch) ? .66 : /[.,:;!'|-]/.test(ch) ? .3 : .72)) + ls) * fs, 0);
  const cl = (v, a, b) => Math.min(b, Math.max(a, v));

  // Con dấu kết quả: hộp gradient viền trắng + 2 vòng (tối, vàng) nghiêng, chữ trong hộp; kiểu 'wow' chỉ chữ nghiêng viền tối trên hình nổ.
  function tf_stamp(s, ctx) {
    const B = ctx.brand || {}, wow = s.style === 'wow', b = base(s, ctx, 'Con dấu'), hc = s.hideCaptions ?? true;
    const txt = String(s.text ?? (wow ? 'WOW!' : 'KẾT QUẢ')), rot = cl(+(s.rotate ?? (wow ? -8 : -6)) || 0, -180, 180), k = (s.size ?? 100) / 100;
    const aftV = s.color || B.primary || '#FF3D8B', goldV = s.gold || B.accent || '#FFC23D', cardV = s.bg || B.dark || '#120D18';
    const aft = s.color ? clean(s.color) : tokC(B, 'primary', '#FF3D8B'), gold = s.gold ? clean(s.gold) : tokC(B, 'accent', '#FFC23D');
    const fontC = !s.font && B.disp && B.disp !== 'var(--disp)' ? '@disp' : 'Montserrat';
    const fs = s.font_size || cl(520 / Math.max(3, len(txt) * .72), 44, wow ? 100 : 92);
    const x = s.x ?? ctx.W / 2, y = s.y ?? Math.round(ctx.H * .42), S = v => v * k;
    const tw = wM(txt, fs, wow ? -.02 : .03), cw = wow ? 520 : 102 + tw, chh = wow ? 520 : 40 + fs * 1.28;
    const sm = wow ? -30 : 30, bodyH = chh + (s.sub ? sm + 30 * 1.35 : 0), cy = y + S(-bodyH / 2 + chh / 2);
    const rest = { ...s, grp: b.grp, grp_name: b.grp_name, text: NB, sub: s.sub ? NB : '', font_size: r1(fs) }; delete rest.cid;
    const out = [rest];
    if (wow) {
      const bw = tw + 40, bh = fs * 1.1 + 20;
      out.push(delay(box(b, 'Chữ WOW', x - S(bw) / 2, cy - S(bh) / 2, S(bw), S(bh), [{ k: 'text', x: 0, y: 0, w: S(bw), h: S(bh), text: '{text}', font: fontC, size: S(fs), weight: 900, italic: true,
        color: aft, ls: -S(fs) * .02, lh: 1.1, rot, shadow: { x: S(4), y: S(6), blur: 0, color: '#1A1020' } }], { text: txt, anim: 'pop', hideCaptions: hc }), .05));
    } else {
      const m = 9, W0 = cw + 2 * m, H0 = chh + 2 * m;
      out.push(delay(box(b, 'Con dấu', x - S(W0) / 2, cy - S(H0) / 2, S(W0), S(H0), [
        { k: 'round', x: 0, y: 0, w: S(W0), h: S(H0), r: S(33), fill: rgba(goldV, .9), rot, shadow: { x: 0, y: S(24), blur: S(50), color: 'rgba(0,0,0,.55)' } },
        { k: 'round', x: S(3), y: S(3), w: S(W0 - 6), h: S(H0 - 6), r: S(30), fill: rgba(cardV, .9), rot },
        { k: 'round', x: S(m), y: S(m), w: S(cw), h: S(chh), r: S(24), fill: { from: aft, to: gold, angle: 120 }, stroke: '#FFFFFF', sw: S(5), rot, shadow: { x: 0, y: 0, blur: S(60), color: rgba(aftV, .6) } },
        { k: 'text', x: S(m), y: S(m + 2), w: S(cw), h: S(chh), text: '{text}', font: fontC, size: S(fs), weight: 900, color: '#FFFFFF', ls: S(fs) * .03, lh: 1.28, rot, shadow: { x: 0, y: S(4), blur: 0, color: 'rgba(0,0,0,.18)' } },
      ], { text: txt, anim: 'pop', hideCaptions: hc }), .05));
    }
    if (s.sub) out.push(text(b, delay({ text: String(s.sub), x, y: r1(y + S(-bodyH / 2 + chh + sm + 30 * 1.35 / 2)), size: r1(S(30)), lh: 1.35, weight: 800, style: 'dark', color: '#FFFFFF',
      font: tokF(B, 'font', SANS), anim: 'slide_u' }, .45), hc));
    return { elements: out, missing: ['con dấu đập ×2,6 + rung thay bằng pop', 'bóng mờ dưới dòng phụ', 'độ rộng con dấu đo xấp xỉ', 'tia / pháo giấy / chớp / sao giữ khối module (C44)'] };
  }

  X.add({ tf_stamp });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
