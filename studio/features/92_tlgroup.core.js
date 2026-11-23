// S36 M244: lõi thuần của timeline gọn. Nhóm element (grp, S31) thu thành một khối trên track "Nhóm"; mở ra thì các phần của
// nhóm hiện ở hàng con ngay dưới (mặc định mọi phần; nút ≡ lọc chỉ phần có giờ riêng). Thêm: co giãn cả nhóm theo hộp thời gian, cắt nhóm tại playhead,
// hàng gọn, lọc theo loại. Studio (studio/studio.js renderTimeline, kéo / cắt / nam châm) gọi các hàm ở đây; nút ở 92_tlgroup.js.
// Không DOM. Chạy trong trình duyệt (window.TlGroupCore) và trong Node (module.exports) cho scripts/tests/s36_tlgroup.test.mjs.
'use strict';
(function (root) {
  const EPS = 0.05, MIN_DUR = 0.05;
  const r2 = v => Math.round(v * 100) / 100;
  const gidOf = c => (c && c.kind !== 'clip' && c.scene && c.scene.grp) || null;
  const span = items => (items.length ? { t0: Math.min(...items.map(i => i.t0)), t1: Math.max(...items.map(i => i.t1)) } : null);

  // Xếp hàng tham lam: khối không chồng thời gian dùng chung hàng. Gán c.lane, trả số hàng (≥ 1).
  function lanes(list) {
    const ends = [];
    for (const c of [...list].sort((a, b) => a.t0 - b.t0)) {
      let l = ends.findIndex(e => e <= c.t0 + 0.001);
      if (l < 0) { l = ends.length; ends.push(0); }
      ends[l] = c.t1; c.lane = l;
    }
    return Math.max(1, ends.length);
  }

  // Nhóm có ≥ 2 phần nằm trên track (component của build()). Trả [{gid, name, items, n, t0, t1, tracks:{track: số}, locked, hidden}]
  // theo thứ tự thời gian. n = số scene khác nhau (đúng "N element" của Thuộc tính nhóm).
  function groupsOf(comps) {
    const by = new Map();
    for (const c of comps || []) { const g = gidOf(c); if (g && c.track) { if (!by.has(g)) by.set(g, []); by.get(g).push(c); } }
    const out = [];
    for (const [gid, items] of by) {
      const ss = new Set(items.map(c => c.scene));
      if (ss.size < 2) continue;
      const sp = span(items), tracks = {};
      for (const c of items) tracks[c.track] = (tracks[c.track] || 0) + 1;
      const nm = [...ss].find(s => s.grp_name);
      out.push({ gid, name: (nm && nm.grp_name) || 'Nhóm', items, n: ss.size, t0: sp.t0, t1: sp.t1, tracks,
        locked: items.every(c => c.obj.locked), hidden: items.every(c => c.obj.hidden) });
    }
    return out.sort((a, b) => a.t0 - b.t0);
  }

  // Phần có giờ riêng: không chạy trọn hộp thời gian của nhóm (lệch > EPS ở một mép).
  const ownParts = (items, sp) => items.filter(c => Math.abs(c.t0 - sp.t0) > EPS || Math.abs(c.t1 - sp.t1) > EPS);
  // Phần hiện ở hàng con khi mở nhóm g: mặc định mọi phần (theo giờ); ownOnly = nút ≡ "Chỉ phần có giờ riêng".
  const subParts = (g, ownOnly) => (ownOnly ? ownParts(g.items, g) : [...g.items]).sort((a, b) => a.t0 - b.t0);
  // Khối nhóm theo bề rộng (px): < 40 chỉ còn nút ▸ ('w-xs'); < 160 bỏ icon, số phần và chấm loại để tên đọc được ('w-s').
  const blkFit = w => (w < 40 ? 'w-xs' : w < 160 ? 'w-s' : '');

  // Co giãn tuyến tính: hộp [a.t0, a.t1] thành [b.t0, b.t1], mọi phần đi theo cùng ánh xạ (phần giữ ≥ MIN_DUR, không ra trước 0).
  function scaleTimes(items, a, b) {
    const k = a.t1 - a.t0 > 1e-6 ? (b.t1 - b.t0) / (a.t1 - a.t0) : 1, f = t => b.t0 + (t - a.t0) * k;
    return items.map(i => { const t0 = r2(Math.max(0, f(i.t0))); return { t0, t1: r2(Math.max(t0 + MIN_DUR, f(i.t1))) }; });
  }
  // Mép mới của hộp khi kéo mép trái / phải d giây: giữ độ dài ≥ MIN_DUR·(số phần) và không ra trước 0.
  function trimSpan(sp, edge, d) {
    if (edge === 'l') return { t0: r2(Math.max(0, Math.min(sp.t0 + d, sp.t1 - MIN_DUR))), t1: sp.t1 };
    return { t0: sp.t0, t1: r2(Math.max(sp.t1 + d, sp.t0 + MIN_DUR)) };
  }

  // Cắt giờ lồng bên trong một scene (dòng chữ graphic, node) theo mép: side 'l' = nửa trái (kết thúc ở t), 'r' = nửa phải (bắt đầu ở t).
  function trimNested(s, side, t) {
    for (const key of ['lines', 'nodes']) {
      const arr = s[key]; if (!Array.isArray(arr)) continue;
      s[key] = arr.filter(L => {
        const a = L.t ?? s.t0, b = L.out ?? s.t1;
        if (side === 'l') { if (a >= t - 1e-3) return false; if (L.out != null && L.out > t) L.out = t; return true; }
        if (b <= t + 1e-3) return false; if (L.t != null && L.t < t) L.t = t; return true;
      });
      if (key === 'nodes' && Array.isArray(s.edges)) { const ids = new Set(s.nodes.map(n => n.id)); s.edges = s.edges.filter(e => ids.has(e.from) && ids.has(e.to)); }
    }
  }
  const cloneObj = o => JSON.parse(JSON.stringify(o, (k, v) => (k === 'cid' || k === '_orig' ? undefined : v)));

  // Cắt nhóm gid tại t: phần đi qua t tách đôi (nửa phải là bản sao), phần sau t và mọi nửa phải sang nhóm mới nid (tên "… (2)").
  // Bên nào còn < 2 phần thì bỏ nhóm bên đó. Phần khoá không cắt (giữ bên trái). Trả { left, right, id } hoặc null khi t không nằm
  // trong hộp của nhóm (cách mép ≥ EPS). Sửa trực tiếp mảng scenes (bản sao chèn ngay sau scene gốc).
  function splitGroup(scenes, gid, t, nid) {
    const parts = (scenes || []).filter(s => s && s.grp === gid);
    const sp = span(parts);
    if (!sp || parts.length < 2 || !(t > sp.t0 + EPS && t < sp.t1 - EPS)) return null;
    const name = (parts.find(s => s.grp_name) || {}).grp_name || 'Nhóm';
    const left = [], right = [];
    for (const s of parts) {
      if (s.locked || s.t1 <= t + 1e-3) { left.push(s); continue; }
      if (s.t0 >= t - 1e-3) { right.push(s); continue; }
      const c = cloneObj(s);
      s.t1 = r2(t); trimNested(s, 'l', t);
      c.t0 = r2(t); trimNested(c, 'r', t);
      scenes.splice(scenes.indexOf(s) + 1, 0, c);
      left.push(s); right.push(c);
    }
    for (const s of right) { s.grp = nid; s.grp_name = name + ' (2)'; }
    for (const side of [left, right]) if (side.length < 2) for (const s of side) { delete s.grp; delete s.grp_name; }
    return { left, right, id: right.length >= 2 ? nid : null };
  }

  // Lọc theo loại: track nào hiện. Video chính luôn hiện (mốc để canh). 'grp' = track Nhóm và hàng con của nhóm đang mở.
  const FILTERS = [
    ['all', 'Tất cả', null],
    ['grp', 'Nhóm', ['grp']],
    ['text', 'Chữ', ['cap', 'add', 'gline']],
    ['gfx', 'Graphic', ['gfx', 'scene', 'efx']],
    ['media', 'B-roll', ['broll']],
    ['audio', 'Âm thanh', ['audio', 'wave']],
  ];
  function showTrack(filter, key) {
    if (key === 'video') return true;
    const f = FILTERS.find(x => x[0] === filter);
    if (!f || !f[2]) return true;
    const k = key.startsWith('g:') ? 'grp' : key.startsWith('xa:') ? 'audio' : key;
    return f[2].includes(k);
  }

  // Kích thước hàng: thường (hàng 24, video 64, track tối thiểu 28) / gọn (hàng 18, video 40, track rỗng 16).
  const metrics = dense => (dense ? { lane: 18, blk: 16, video: 40, min: 20, empty: 16 } : { lane: 24, blk: 21, video: 64, min: 28, empty: 28 });

  // Dòng trạng thái dưới timeline.
  const infoText = (clips, groups, parts, dur) => `${clips} clip · ${groups ? groups + ' nhóm · ' : ''}${parts} thành phần · ${dur}`;

  const T = { EPS, gidOf, span, lanes, groupsOf, ownParts, subParts, blkFit, scaleTimes, trimSpan, trimNested, splitGroup, FILTERS, showTrack, metrics, infoText };
  if (typeof module === 'object' && module.exports) module.exports = T;
  else root.TlGroupCore = T;
})(typeof window !== 'undefined' ? window : globalThis);
