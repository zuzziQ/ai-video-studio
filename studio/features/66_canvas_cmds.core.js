// S20 M140: lõi thuần của bảng lệnh trên khung xem trước — thanh nổi theo ngữ cảnh và menu chuột phải (khung + khối timeline)
// dùng chung một bảng lệnh. Không DOM: 66_canvas_cmds.js đo hộp rồi gọi các hàm ở đây. Chạy trong trình duyệt (window.CanvasCmds)
// và trong Node (module.exports) cho scripts/tests/s20_cmds.test.mjs.
'use strict';
(function (root) {
  // Nhóm thanh nổi theo loại element: chữ (font, cỡ, màu, đậm, hoạt ảnh), phụ đề (cỡ, màu), cảnh (thay, lớp, nhân bản, xoá).
  function barKind(c) {
    if (!c) return null;
    if (c.kind === 'line' || c.kind === 'node') return 'text';
    if (c.kind === 'cap') return 'cap';
    if (c.kind === 'scene' || c.kind === 'badge') return 'scene';
    return null; // clip, âm thanh: không có thanh nổi (inspector + menu chuột phải)
  }
  // Panel thư viện để "Thay" một cảnh cùng loại.
  function replacePanel(type) {
    if (type === 'emoji_pop' || type === 'sticker') return 'sticker';
    if (type === 'photo' || type === 'broll' || type === 'media_card') return 'media';
    if (type === 'shape') return 'shapes';
    return 'fx';
  }

  // Thứ tự lớp: cảnh = vị trí trong TL.scenes (engine vẽ front theo thứ tự mảng, sau cùng ở trên); chữ thêm (cảnh text một dòng)
  // đổi theo cảnh của nó; chữ graphic / node đổi trong lines / nodes của cảnh. Phụ đề luôn trên cùng, clip / âm thanh không có lớp.
  // Trả {arr, item} (mảng chứa và phần tử đổi chỗ) hoặc null.
  function layerOf(c, scenes) {
    if (!c) return null;
    if (c.kind === 'scene') return { arr: scenes, item: c.obj };
    if (c.kind === 'line' && c.scene?.type === 'text' && c.scene.lines?.length === 1) return { arr: scenes, item: c.scene };
    if (c.kind === 'line') return { arr: c.scene?.lines, item: c.obj };
    if (c.kind === 'node') return { arr: c.scene?.nodes, item: c.obj };
    return null;
  }
  // Vị trí mới khi đổi lớp: how = 'up' | 'down' | 'top' | 'bottom'. -1 khi không đổi được (đã ở mép, không có lớp).
  function layerTarget(arr, item, how) {
    const i = arr ? arr.indexOf(item) : -1; if (i < 0) return -1;
    const j = how === 'up' ? i + 1 : how === 'down' ? i - 1 : how === 'top' ? arr.length - 1 : how === 'bottom' ? 0 : i;
    return j < 0 || j >= arr.length || j === i ? -1 : j;
  }
  // Đổi lớp tại chỗ. Trả true khi đã đổi.
  function moveLayer(arr, item, how) {
    const j = layerTarget(arr, item, how); if (j < 0) return false;
    arr.splice(arr.indexOf(item), 1); arr.splice(j, 0, item);
    return true;
  }

  // Bảng lệnh của menu chuột phải (cũng là nút ⋯ của thanh nổi). ctx: {scenes, hasOrig, hidden, canEditText, canSplit, locked, canPaste,
  //   props, canPasteProps, canGroup, grouped} — S29 M211: props = mục có thuộc tính chép được (KeysCore.propKind), canPasteProps = clipboard thuộc tính hợp.
  // Mỗi mục {id, label, icon, key?, off?}; '-' là gạch ngăn. S20 M141: Cắt / Chép / Dán, Khoá (element khoá: không cắt, xoá, đổi lớp).
  function menuItems(c, ctx = {}) {
    if (!c) return [];
    const clip = (cut = true) => [...(cut ? [{ id: 'cut', label: 'Cắt', icon: 'ti-cut', key: '⌘X', off: !!ctx.locked }] : []),
      { id: 'copy', label: c.kind === 'clip' ? 'Chép (dán = nhân bản sau clip)' : 'Chép', icon: 'ti-clipboard-copy', key: '⌘C' },
      { id: 'paste', label: 'Dán tại playhead', icon: 'ti-clipboard', key: '⌘V', off: !ctx.canPaste }, ...props];
    const props = !ctx.props ? [] : [{ id: 'pcopy', label: 'Chép thuộc tính', icon: 'ti-clipboard-data' },
      { id: 'ppaste', label: 'Dán thuộc tính…', icon: 'ti-clipboard-check', off: !ctx.canPasteProps || !!ctx.locked }];
    if (c.kind === 'clip') return [
      { id: 'split', label: 'Tách tại playhead', icon: 'ti-scissors', key: '⌘B', off: !ctx.canSplit },
      { id: 'dup', label: 'Nhân bản', icon: 'ti-copy', key: '⌘D' }, '-', ...clip(false), '-',
      { id: 'del', label: 'Xoá', icon: 'ti-trash', key: 'Del', danger: true }];
    if (c.kind === 'sfx' || c.kind === 'music') return [
      { id: 'seek', label: 'Tua tới đầu', icon: 'ti-clock-play' }, { id: 'dup', label: 'Nhân bản', icon: 'ti-copy', key: '⌘D', off: c.kind === 'music' }, '-', ...clip(), '-',
      { id: 'del', label: 'Xoá', icon: 'ti-trash', key: 'Del', danger: true }];
    const L = layerOf(c, ctx.scenes || []), can = how => !ctx.locked && !!L && layerTarget(L.arr, L.item, how) >= 0;
    const out = [];
    if (ctx.canEditText && !ctx.locked) out.push({ id: 'edit', label: 'Sửa chữ', icon: 'ti-cursor-text', key: 'Bấm đúp' });
    out.push({ id: 'dup', label: 'Nhân bản', icon: 'ti-copy', key: '⌘D' }, { id: 'hide', label: ctx.hidden ? 'Hiện' : 'Ẩn', icon: ctx.hidden ? 'ti-eye' : 'ti-eye-off' }, '-', ...clip());
    if (L) out.push('-', { id: 'up', label: 'Đưa lên một lớp', icon: 'ti-arrow-bar-up', key: '⌘]', off: !can('up') }, { id: 'top', label: 'Đưa lên trên cùng', icon: 'ti-arrow-bar-to-up', key: '⌘⌥]', off: !can('top') },
      { id: 'down', label: 'Đưa xuống một lớp', icon: 'ti-arrow-bar-down', key: '⌘[', off: !can('down') }, { id: 'bottom', label: 'Đưa xuống dưới cùng', icon: 'ti-arrow-bar-to-down', key: '⌘⌥[', off: !can('bottom') });
    // S31 M216: ctx.canGroup (≥ 2 element khác nhóm đang chọn), ctx.grouped ('whole' = cả nhóm đang chọn, 'in' = đang sửa trong nhóm)
    if (ctx.canGroup || ctx.grouped) out.push('-');
    if (ctx.grouped === 'whole') out.push({ id: 'gin', label: 'Sửa từng phần', icon: 'ti-pointer', key: 'Bấm đúp' });
    if (ctx.canGroup) out.push({ id: 'group', label: 'Nhóm', icon: 'ti-box-multiple', key: '⌘G', off: !!ctx.locked });
    if (ctx.grouped) out.push({ id: 'ungroup', label: 'Bỏ nhóm', icon: 'ti-box-off', key: '⇧⌘G' });
    out.push('-', { id: 'lock', label: ctx.locked ? 'Mở khoá' : 'Khoá', icon: ctx.locked ? 'ti-lock-open' : 'ti-lock', key: '⌥⇧L' });
    if (ctx.hasOrig) out.push({ id: 'reset', label: 'Về thiết kế', icon: 'ti-restore' });
    out.push({ id: 'note', label: 'Chú thích cho Claude', icon: 'ti-message-2' }, { id: 'seek', label: 'Tua tới đầu', icon: 'ti-clock-play' }, '-',
      { id: 'del', label: 'Xoá', icon: 'ti-trash', key: 'Del', danger: true, off: !!ctx.locked });
    return out;
  }

  // Chỗ đặt thanh nổi: trên khung chọn (cách gap), không đủ chỗ thì dưới; giữa theo chiều ngang, kẹp trong view.
  // sel / view = {l, t, r, b}, bar = {w, h} (px màn hình). Trả {x, y, below}.
  function placeBar(sel, bar, view, gap = 10) {
    const cx = (sel.l + sel.r) / 2;
    let below = sel.t - gap - bar.h < view.t;
    let y = below ? sel.b + gap : sel.t - gap - bar.h;
    if (below && y + bar.h > view.b) {
      // S23 M160 (PR 177): element cao gần cả khung (khung 9:16 hẹp trong cột rộng): đặt cạnh khung chọn (phải, rồi trái) nếu đủ chỗ,
      // dóng mép trên với element; hết chỗ cả hai bên mới đè mép trên trong khung.
      const ty = Math.round(Math.min(Math.max(view.t, sel.t), Math.max(view.t, view.b - bar.h)));
      if (view.r - sel.r - gap >= bar.w) return { x: Math.round(sel.r + gap), y: ty, below: false, side: 'right' };
      if (sel.l - gap - view.l >= bar.w) return { x: Math.round(sel.l - gap - bar.w), y: ty, below: false, side: 'left' };
      below = false; y = Math.max(view.t, sel.t + gap);
    }
    const x = Math.min(Math.max(view.l, cx - bar.w / 2), Math.max(view.l, view.r - bar.w));
    return { x: Math.round(x), y: Math.round(y), below };
  }
  // Menu chuột phải tại (x, y): lật sang trái / lên trên khi tràn view.
  function placeMenu(x, y, m, view) {
    return { x: Math.round(x + m.w > view.r ? Math.max(view.l, x - m.w) : x), y: Math.round(y + m.h > view.b ? Math.max(view.t, y - m.h) : y) };
  }
  // Cỡ chữ ±: bước 10 % cỡ hiện tại, kẹp 8–400 px thiết kế.
  const stepSize = (size, dir) => Math.round(Math.min(400, Math.max(8, size * (dir > 0 ? 1.1 : 1 / 1.1))) * 10) / 10;

  // S28 M205: ghi bộ anim chung của element (engine/fx_registry.js FX.animOf): which = 'in' | 'out' | 'loop' (id, '' = bỏ),
  // 'in_dur' | 'out_dur' (giây, 0 = mặc định) | 'speed' (tốc độ lặp) | 'delay' (anim_delay, trễ vào, S31 M217). Dùng chung cho thanh nổi chữ và khối Hoạt ảnh (83_anim.js).
  function animSet(o, which, v) {
    const obj = x => (x && typeof x === 'object' ? { ...x } : typeof x === 'string' ? { type: x } : null), n = +v;
    if (which === 'in') { if (v) o.anim = v; else delete o.anim; return o; }
    if (which === 'in_dur') { if (n > 0) o.anim_dur = Math.min(3, n); else delete o.anim_dur; return o; }
    if (which === 'delay') { if (n > 0) o.anim_delay = Math.min(10, Math.round(n * 100) / 100); else delete o.anim_delay; return o; } // S31 M217
    const f = which === 'out' || which === 'out_dur' ? 'anim_out' : 'anim_loop';
    if (which === 'out' || which === 'loop') { if (!v) delete o[f]; else o[f] = { ...(obj(o[f]) || {}), type: v }; return o; }
    const cur = obj(o[f]); if (!cur) return o;
    if (which === 'out_dur') { if (n > 0) cur.dur = Math.min(3, n); else delete cur.dur; }
    if (which === 'speed') { if (n > 0) cur.speed = Math.min(3, Math.max(.25, n)); else delete cur.speed; }
    o[f] = cur; return o;
  }
  // Element có khối Vào / Ra / Lặp: dòng chữ (chữ thêm, chữ graphic) và cảnh hình khối / element riêng / sticker
  const ANIM_SCENES = new Set(['shape', 'celem', 'sticker', 'icon']); // icon: S31 M217 (engine/icon.js)
  const animCan = c => !!c && (c.kind === 'line' || (c.kind === 'scene' && ANIM_SCENES.has(c.obj?.type)));

  const T = { barKind, replacePanel, layerOf, layerTarget, moveLayer, menuItems, placeBar, placeMenu, stepSize, animSet, animCan };
  if (typeof module === 'object' && module.exports) module.exports = T;
  else root.CanvasCmds = T;
})(typeof window !== 'undefined' ? window : globalThis);
