// S42 M276 (C55): lõi thuần của việc "Xoá chữ / logo in sẵn" ở bước Dựng — một bộ vùng vẽ trên khung của một video, áp cho mọi clip
// cùng khổ hình (cùng width × height nguồn) của dự án. Clip khác khổ, ảnh tĩnh, clip khoá hay chưa đo được cỡ thì bỏ qua và báo, không áp mù.
// Không DOM: 95_wipeall.js vẽ và chạy; test scripts/tests/s42_wipe_all.test.mjs. Chạy trong trình duyệt (window.WipeAllCore) và Node.
// Không có trong Tự lái hay làm hàng loạt từ CSV (C55): chỉ người dùng bấm trong dự án đang mở.
'use strict';
(function (root) {
  const seqOf = c => (c && c.src && typeof c.src === 'object' && typeof c.src.seq === 'string' ? c.src.seq : null);
  const okSize = s => !!s && +s.w > 0 && +s.h > 0;
  const sameSize = (a, b) => okSize(a) && okSize(b) && +a.w === +b.w && +a.h === +b.h;
  const sizeText = s => (okSize(s) ? `${s.w}×${s.h}` : '?');

  // nguồn video khác nhau theo thứ tự xuất hiện → [{ seq, idxs: [chỉ số clip] }]
  function sources(clips) {
    const m = new Map();
    (clips || []).forEach((c, i) => { const s = seqOf(c); if (!s) return; if (!m.has(s)) m.set(s, []); m.get(s).push(i); });
    return [...m].map(([seq, idxs]) => ({ seq, idxs }));
  }

  // sizes: { [seq]: { w, h } } (cỡ khung gốc đo từ ảnh khung đầu); ref: { w, h } khổ của video đã vẽ vùng
  // → { apply: [idx], skip: [{ idx, why: 'still'|'locked'|'nosize'|'size', size }] }
  function plan(clips, sizes, ref) {
    const apply = [], skip = [];
    (clips || []).forEach((c, idx) => {
      const s = seqOf(c), size = s && sizes ? sizes[s] : null;
      if (!s) return skip.push({ idx, why: 'still' });
      if (c.locked) return skip.push({ idx, why: 'locked', size });
      if (!okSize(size)) return skip.push({ idx, why: 'nosize' });
      if (!sameSize(size, ref)) return skip.push({ idx, why: 'size', size: { w: +size.w, h: +size.h } });
      apply.push(idx);
    });
    return { apply, skip };
  }

  // bộ vùng đã làm sạch (clean = BakeCore.wipeBox) → { mode, boxes } hoặc null khi không còn vùng nào
  function wipeOf(mode, boxes, clean, max = 8) {
    const L = (boxes || []).map(b => (clean ? clean(b) : b)).filter(Boolean).slice(0, max);
    if (!L.length) return null;
    return { mode: ['delogo', 'soft', 'blur'].includes(mode) ? mode : 'delogo', boxes: L.map(b => ({ ...b })) };
  }

  const same = (a, b) => !!a && !!b && a.mode === b.mode && JSON.stringify(a.boxes || []) === JSON.stringify(b.boxes || []);
  // gắn wipe cho các clip idxs (thay vùng vẽ tay cũ; giữ kết quả videowipe `vw` / `auto` của M272 và mọi thao tác nướng khác)
  // → số clip đổi (clip đã có đúng bộ vùng này thì không đổi, hash nướng giữ nguyên)
  function applyTo(clips, idxs, wipe) {
    if (!wipe) return 0;
    let n = 0;
    for (const i of idxs || []) {
      const o = clips && clips[i]; if (!o) continue;
      const old = o.bake && o.bake.wipe;
      if (same(old, wipe)) continue;
      const keep = {};
      if (old && old.vw) keep.vw = old.vw;
      if (old && old.auto) keep.auto = old.auto;
      o.bake = { ...(o.bake || {}), wipe: { ...keep, mode: wipe.mode, boxes: wipe.boxes.map(b => ({ ...b })) } };
      n++;
    }
    return n;
  }

  // câu báo clip bỏ qua: "2 clip khác khổ (1080×1920), 1 ảnh tĩnh"
  function skipText(skip) {
    const by = k => (skip || []).filter(s => s.why === k);
    const sz = by('size'), sizes = [...new Set(sz.map(s => sizeText(s.size)))];
    return [sz.length && `${sz.length} clip khác khổ (${sizes.join(', ')})`, by('locked').length && `${by('locked').length} clip đang khoá`,
      by('nosize').length && `${by('nosize').length} clip chưa đọc được cỡ khung`, by('still').length && `${by('still').length} ảnh tĩnh`].filter(Boolean).join(', ');
  }

  const T = { seqOf, okSize, sameSize, sizeText, sources, plan, wipeOf, applyTo, skipText };
  if (typeof module === 'object' && module.exports) module.exports = T;
  else root.WipeAllCore = T;
})(typeof window !== 'undefined' ? window : globalThis);
