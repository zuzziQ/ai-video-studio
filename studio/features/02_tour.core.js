// S41 M265: lõi thuần của 4 coachmark lần đầu vào màn dựng (docs/plans/S41-gon-ro-de-dung.md mục M265, "Hướng dẫn không chặn").
// Bong bóng nhỏ neo vào thư viện trái, khung xem trước, cột Thuộc tính, nút Xuất; không phủ màn, bấm ra ngoài là tắt.
// Đã xem lưu theo máy ở $AVS_HOME/onboarding.json (khoá `tour`, studio/routes/02_onboarding.mjs); "Xem lại hướng dẫn" ở menu ⋯
// chạy lại mà không ghi gì. Không đụng DOM: chạy trong trình duyệt (window.TourCore, 02_onboarding.js vẽ) và trong Node
// (module.exports) cho scripts/tests/onboarding_tour.test.mjs.
'use strict';
(function (root) {
  const STEPS = [
    { id: 'lib', sel: '#lib', title: 'Thư viện', text: 'Kéo vào timeline, hoặc bấm để áp vào mục đang chọn.',
      alt: { sel: '#rail', text: 'Bấm một mục ở thanh trái để mở thư viện.' } }, // Cơ bản: thư viện là ngăn trượt, đang đóng thì chỉ vào thanh mở nó
    { id: 'stage', sel: '#stagebox', title: 'Khung xem trước', text: 'Bấm để chọn, kéo để dời.' },
    { id: 'insp', sel: '#right', title: 'Thuộc tính', text: 'Chỉnh mục đang chọn.' },
    { id: 'export', sel: '#export', title: 'Xuất', text: 'Xong thì bấm Xuất để ra video.' },
  ];

  /** st: trạng thái /api/onboarding. Tự mở lần đầu khi có dự án và chưa xem; o.replay (menu ⋯) luôn mở. */
  const shouldStart = (st, o = {}) => !!o.replay || !!(st && st.project && !st.tour && !o.readOnly);
  /** Chỗ neo của một bước lúc này: chỗ chính đang hiện, không thì chỗ thay (alt), không có thì null. visible(sel) → boolean. */
  const anchor = (s, visible) => (visible(s.sel) ? { ...s } : s.alt && visible(s.alt.sel) ? { ...s, ...s.alt } : null);
  /** Chỉ giữ bước có chỗ neo đang hiện (cột phải ẩn thì bỏ); giữ bước gốc để mỗi lần vẽ chọn lại chỗ neo. */
  const pickSteps = (steps, visible) => (steps || []).filter(s => anchor(s, visible));
  /** Bước kế; -1 = hết. */
  const advance = (i, n) => (i + 1 < n ? i + 1 : -1);
  /** Ghi gì khi kết thúc (Xong, Tắt hướng dẫn, bấm ra ngoài): xem lại thì không ghi; lần đầu ghi đã xem một lần. */
  const endPatch = (o = {}) => (o.replay || o.seen ? null : { tour: true });

  /** Chỗ đặt bong bóng w×h cạnh khung neo r ({left, top, right, bottom}) trong màn vw×vh: phải → trái → dưới → trên;
   *  không chỗ nào vừa thì đặt trong khung neo (khung xem trước rộng). Luôn cách mép màn ≥ pad.
   *  Vùng cao (cột, thanh trái): ngang đầu vùng, gần nút và không che giữa video. Nút thấp (Xuất): dưới nút trước, không che nút bên cạnh. */
  function place(r, w, h, vw, vh, gap = 12, pad = 8) {
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const tall = r.bottom - r.top > 2 * h, cy = clamp(tall ? r.top + gap : (r.top + r.bottom) / 2 - h / 2, pad, vh - h - pad), cx = clamp((r.left + r.right) / 2 - w / 2, pad, vw - w - pad);
    const below = r.bottom + gap + h <= vh - pad ? { x: cx, y: r.bottom + gap, side: 'below' } : null;
    if (below && r.bottom - r.top < h) return below;
    if (r.right + gap + w <= vw - pad) return { x: r.right + gap, y: cy, side: 'right' };
    if (r.left - gap - w >= pad) return { x: r.left - gap - w, y: cy, side: 'left' };
    if (below) return below;
    if (r.top - gap - h >= pad) return { x: cx, y: r.top - gap - h, side: 'above' };
    return { x: cx, y: clamp(r.top + gap, pad, vh - h - pad), side: 'inside' };
  }

  /** Khung khoanh quanh r, nới `o` px nhưng luôn nằm trong màn (thanh trái sát mép không bị mất nét). */
  function ring(r, vw, vh, o = 3, pad = 2) {
    const l = Math.max(pad, r.left - o), t = Math.max(pad, r.top - o);
    return { left: l, top: t, width: Math.min(vw - pad, r.right + o) - l, height: Math.min(vh - pad, r.bottom + o) - t };
  }

  const T = { STEPS, shouldStart, anchor, pickSteps, advance, endPatch, place, ring };
  if (typeof module === 'object' && module.exports) module.exports = T;
  else root.TourCore = T;
})(typeof window !== 'undefined' ? window : globalThis);
