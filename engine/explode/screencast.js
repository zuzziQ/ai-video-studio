// S31 M222: bộ chuyển gói screencast (engine/packs/screencast.js). Chỉ sc_keys: sc_callout bám điểm trên màn hình quay (SC_MAP theo
// sc_screen đang phóng / trượt) nên toạ độ không cố định được, để module. So khung: s31_explode_teach.
(function (X) {
  if (!X) return;
  const { r1, len, base, text, box, delay } = X.H;
  const UI = 'Inter';
  // Phím tắt: khay tối mờ, mỗi phím một nắp (celem có chữ), dấu "+" giữa các phím, dòng nhãn dưới. x, y = tâm khối.
  function sc_keys(s, ctx) {
    const v = ctx.H > ctx.W, sz = (s.size || 60) / 60, light = s.theme === 'light', hc = s.hideCaptions ?? false;
    const keys = Array.isArray(s.keys) ? s.keys.map(String) : String(s.keys || '⌘ + K').split('+').map(x => x.trim()).filter(Boolean);
    const b = base(s, ctx, `Phím ${keys.join(' + ')}`), x = s.x ?? ctx.W / 2, y = s.y ?? (v ? 620 : ctx.H - 200), S = q => q * sz;
    const kw = keys.map(k => (k.length > 2 ? Math.max(76, 40 + len(k) * 28 * .62) : 76)), pw = 34 * .62 + 20;
    const tw = kw.reduce((a, q) => a + q, 0) + pw * (keys.length - 1), trayW = S(tw + 44), trayH = S(76 + 32), labH = s.label ? S(14 + 24 * 1.21) : 0;
    const top = y - (trayH + labH) / 2, x0 = x - trayW / 2, out = [];
    out.push(delay(box(b, 'Khay phím', x0, top, trayW, trayH, [{ k: 'round', x: 0, y: 0, w: trayW, h: trayH, r: S(26), fill: 'rgba(10,12,20,.55)' }], { anim: 'pop' }), .05));
    let xx = x0 + S(22);
    keys.forEach((k, i) => {
      const d = .1 + i * .14;
      if (i) { out.push(text(b, delay({ text: '+', x: r1(xx + S(pw) / 2), y: r1(top + trayH / 2), size: r1(S(34)), lh: 1.2, weight: 800, italic: false, style: 'dark', color: light ? '#1B1F2A' : 'rgba(255,255,255,.8)', font: UI, anim: 'fade' }, d), hc)); xx += S(pw); }
      const w = S(kw[i]), h = S(76), wide = k.length > 2;
      out.push(delay(box(b, `Phím ${k}`, xx, top + S(16), w, h, [{ k: 'round', x: 0, y: 0, w, h, r: S(16), fill: light ? { from: '#FFFFFF', to: '#E9EBF0', angle: 180 } : { from: '#3A3D4A', to: '#22242C', angle: 180 },
        stroke: light ? '#D7DAE2' : 'rgba(255,255,255,.12)', sw: 1, shadow: { x: 0, y: S(6), blur: 0, color: light ? '#B9BDC8' : '#0E0F14' } },
        { k: 'text', x: 0, y: 0, w, h, text: '{text}', font: UI, size: S(wide ? 28 : 38), weight: 700, color: light ? '#1B1F2A' : '#FFFFFF', lh: 1 }], { text: k, anim: 'pop', hideCaptions: hc }), d));
      xx += w;
    });
    if (s.label) out.push(text(b, delay({ text: String(s.label), x: r1(x), y: r1(top + trayH + S(14) + S(24 * 1.21) / 2), size: r1(S(24)), lh: 1.21, weight: 600, italic: false, style: 'dark', color: '#FFFFFF', font: UI, anim: 'fade' }, .5), hc));
    return { elements: out, missing: ['nền mờ kính của khay', 'phím lún xuống khi bấm cùng lúc', 'bóng mềm dưới nắp phím'] };
  }
  X.add({ sc_keys });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
