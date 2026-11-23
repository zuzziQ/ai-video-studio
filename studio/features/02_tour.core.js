// S41 M265: lõi thuần của 4 coachmark lần đầu vào màn dựng (docs/plans/S41-gon-ro-de-dung.md mục M265, "Hướng dẫn không chặn").
// Bong bóng nhỏ neo vào thư viện trái, khung xem trước, cột Thuộc tính, nút Xuất; không phủ màn, bấm ra ngoài là tắt.
// Đã xem lưu theo máy ở $AVS_HOME/onboarding.json (khoá `tour`, studio/routes/02_onboarding.mjs); "Xem lại hướng dẫn" ở menu ⋯
// chạy lại mà không ghi gì. Không đụng DOM: chạy trong trình duyệt (window.TourCore, 02_onboarding.js vẽ) và trong Node
// (module.exports) cho scripts/tests/onboarding_tour.test.mjs.
'use strict';
(function (root) {
  const STEPS = [
    { id: 'lib', sel: '#lib', title: 'Thư viện', text: 'Kéo vào timeline, hoặc bấm để áp vào mục đang chọn.' },
    { id: 'stage', sel: '#stagebox', title: 'Khung xem trước', text: 'Bấm để chọn, kéo để dời.' },
    { id: 'insp', sel: '#right', title: 'Thuộc tính', text: 'Chỉnh mục đang chọn.' },
    { id: 'export', sel: '#export', title: 'Xuất', text: 'Xong thì bấm Xuất để ra video.' },
  ];

  /** st: trạng thái /api/onboarding. Tự mở lần đầu khi có dự án và chưa xem; o.replay (menu ⋯) luôn mở. */
  const shouldStart = (st, o = {}) => !!o.replay || !!(st && st.project && !st.tour && !o.readOnly);
  /** Chỉ giữ bước có chỗ neo đang hiện (thư viện gấp, cột phải ẩn thì bỏ). visible(sel) → boolean. */
  const pickSteps = (steps, visible) => (steps || []).filter(s => visible(s.sel));
  /** Bước kế; -1 = hết. */
  const advance = (i, n) => (i + 1 < n ? i + 1 : -1);
  /** Ghi gì khi kết thúc (Xong, Tắt hướng dẫn, bấm ra ngoài): xem lại thì không ghi; lần đầu ghi đã xem một lần. */
  const endPatch = (o = {}) => (o.replay || o.seen ? null : { tour: true });

  /** Chỗ đặt bong bóng w×h cạnh khung neo r ({left, top, right, bottom}) trong màn vw×vh: phải → trái → dưới → trên;
   *  không chỗ nào vừa thì đặt trong khung neo (khung xem trước rộng). Luôn cách mép màn ≥ pad. */
  function place(r, w, h, vw, vh, gap = 12, pad = 8) {
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const cy = clamp((r.top + r.bottom) / 2 - h / 2, pad, vh - h - pad), cx = clamp((r.left + r.right) / 2 - w / 2, pad, vw - w - pad);
    if (r.right + gap + w <= vw - pad) return { x: r.right + gap, y: cy, side: 'right' };
    if (r.left - gap - w >= pad) return { x: r.left - gap - w, y: cy, side: 'left' };
    if (r.bottom + gap + h <= vh - pad) return { x: cx, y: r.bottom + gap, side: 'below' };
    if (r.top - gap - h >= pad) return { x: cx, y: r.top - gap - h, side: 'above' };
    return { x: cx, y: clamp(r.top + gap, pad, vh - h - pad), side: 'inside' };
  }

  const T = { STEPS, shouldStart, pickSteps, advance, endPatch, place };
  if (typeof module === 'object' && module.exports) module.exports = T;
  else root.TourCore = T;
})(typeof window !== 'undefined' ? window : globalThis);
