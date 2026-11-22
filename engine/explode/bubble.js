// Bộ chuyển gói bubble (engine/vertical.js, S31 M222): thẻ mở đầu, spotlight, nút Follow.
// C44: nền lưới / thẻ màn hình / mặt người / mặt mờ và viên Follow co giãn là động → giữ khối module (chữ đã bỏ);
// từng dòng chữ (lines[]) và từ khoá neon rã thành text element đặt đúng toạ độ của module.
(function (X) {
  if (!X) return;
  const { base, text, delay, r1 } = X.H;

  // dòng chữ của module (textLine): giữ style / anim / cỡ / toạ độ, thời điểm vào thành anim_delay tính từ t0 của scene
  function lineEl(b, L, hc) {
    const { t, cid, out, ...rest } = L, o = { ...rest, x: r1(L.x ?? 360), italic: L.italic !== false, upper: L.upper };
    if (o.upper == null) delete o.upper;
    return text(b, delay(o, Math.max(0, (t ?? b.t0) - b.t0)), hc);
  }
  // module chỉ mang lines[]: giữ phần còn lại (lines rỗng), mỗi dòng thành một chữ
  const linesConv = name => (s, ctx) => {
    const b = base(s, ctx, name), rest = { ...s, grp: b.grp, grp_name: b.grp_name, lines: [] }; delete rest.cid;
    const out = [rest, ...(s.lines || []).filter(L => L && L.text).map(L => lineEl(b, L, true))];
    return { elements: out, missing: ['nền / thẻ màn hình / mặt người giữ khối module (C44)'] };
  };

  // Nút Follow: viên đen + avatar + dấu ✓ giữ khối module (nhãn ' '); nhãn Follow và từ khoá neon rã thành chữ.
  function follow_cta(s, ctx) {
    const b = base(s, ctx, 'Nút Follow'), y = s.y ?? 858, hc = s.hideCaptions ?? false;
    const rest = { ...s, grp: b.grp, grp_name: b.grp_name, label: ' ', keyword: null }; delete rest.cid;
    const out = [rest];
    // viên flex: avatar 52 + khe 16 + chữ, căn giữa → tâm chữ lệch phải (52 + 16) / 2
    out.push(text(b, delay({ text: String(s.label || 'Follow'), x: 360 + 34, y: r1(y), size: 40, lh: 1.3, weight: 800, style: 'dark', color: '#FFFFFF', font: 'var(--ui)', anim: 'fade' }, .25), hc));
    if (s.keyword && s.keyword.text) {
      const { t, cid, ...k } = s.keyword;
      out.push(text(b, delay({ style: 'neon', size: 110, y: y + 157, anim: 'pop', upper: false, italic: true, x: 360, ...k }, Math.max(0, (t ?? b.t0) - b.t0)), hc));
    }
    return { elements: out, missing: ['viên Follow + avatar giữ khối module (C44)', 'nhãn Follow không trượt lên cùng viên'] };
  }

  X.add({ hook_card: linesConv('Thẻ mở đầu'), spotlight: linesConv('Spotlight'), follow_cta });
})(typeof window !== 'undefined' && window.EXPLODE ? window.EXPLODE : typeof require === 'function' ? require('../explode.js') : null);
