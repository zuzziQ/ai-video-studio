// S31 M216: lõi thuần của nhóm element. Nhóm là một trường trên scene (grp = id, grp_name = tên), không phải container: engine vẽ
// từng element như cũ. Studio (studio/studio.js) dùng các hàm ở đây để chọn cả nhóm, phóng quanh hộp bao, dời / cắt thời gian,
// nhân bản đổi id; bảng Lớp (67_layers.js) gom dòng theo nhóm. Không DOM. Chạy trong trình duyệt (window.GroupCore) và trong Node
// (module.exports) cho scripts/tests/s31_group.test.mjs.
'use strict';
(function (root) {
  const MIN_DUR = 0.05, MIN_F = 0.05;
  const r2 = v => Math.round(v * 100) / 100;

  // Id nhóm của một component (build() của studio.js): đọc trên scene chứa nó (chữ thêm, chữ graphic, node, huy hiệu dùng c.scene).
  const gidOf = c => (c && c.kind !== 'clip' && c.scene && c.scene.grp) || null;
  const members = (comps, gid) => (gid ? comps.filter(c => gidOf(c) === gid) : []);
  const nameOf = (scenes, gid) => (scenes.find(s => s.grp === gid && s.grp_name) || {}).grp_name || 'Nhóm';
  // Scene khác nhau của một danh sách component, theo thứ tự gặp.
  const scenesOf = list => { const out = []; for (const c of list) { const s = c && c.kind !== 'clip' && c.scene; if (s && !out.includes(s)) out.push(s); } return out; };

  // Bấm chọn c: thuộc nhóm và chưa vào trong nhóm đó → chọn cả nhóm (sel = c, multi = phần còn lại); đang ở trong (inGrp) → chỉ c.
  function selectionOf(c, comps, inGrp) {
    const g = gidOf(c);
    if (!g || g === inGrp) return { sel: c, multi: [], grp: null };
    return { sel: c, multi: members(comps, g).filter(m => m !== c), grp: g };
  }

  function bbox(rects) {
    const rs = (rects || []).filter(Boolean);
    if (!rs.length) return null;
    const x = Math.min(...rs.map(r => r.x)), y = Math.min(...rs.map(r => r.y));
    return { x, y, w: Math.max(...rs.map(r => r.x + r.w)) - x, h: Math.max(...rs.map(r => r.y + r.h)) - y };
  }
  // Phóng một phần tử quanh tâm hộp bao của nhóm: tâm phần tử dời theo hệ số, cỡ nhân theo hệ số (kẹp dưới MIN_F).
  function scaleAbout(p, c, f) {
    const k = Math.max(MIN_F, f);
    return { ...p, x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k, size: p.size * k };
  }

  const span = items => (items.length ? { t0: Math.min(...items.map(i => i.t0)), t1: Math.max(...items.map(i => i.t1)) } : null);
  // Dời cả nhóm dt giây; phần tử sớm nhất không ra trước 0.
  function shiftTimes(items, dt) {
    const s = span(items); if (!s) return [];
    const d = Math.max(-s.t0, dt);
    return items.map(i => ({ t0: r2(i.t0 + d), t1: r2(i.t1 + d) }));
  }
  // Kéo mép trái ('l') / phải ('r') của nhóm d giây: mọi phần tử đổi cùng mép, mỗi phần giữ ≥ MIN_DUR, không ra trước 0.
  function trimTimes(items, edge, d) {
    return items.map(i => (edge === 'l'
      ? { t0: r2(Math.max(0, Math.min(i.t0 + d, i.t1 - MIN_DUR))), t1: i.t1 }
      : { t0: i.t0, t1: r2(Math.max(i.t1 + d, i.t0 + MIN_DUR)) }));
  }

  // Id mới không trùng (g1, g2…), tính cả id đang dùng trong scenes và trong extra.
  function newId(scenes, extra = []) {
    let n = 0;
    for (const id of [...(scenes || []).map(s => s && s.grp), ...extra]) { const m = /^g(\d+)$/.exec(id || ''); if (m) n = Math.max(n, +m[1]); }
    return 'g' + (n + 1);
  }
  const groupCount = scenes => new Set((scenes || []).map(s => s && s.grp).filter(Boolean)).size;
  // Nhóm các scene trong list (≥ 2 scene khác nhau). Scene đang ở nhóm khác chuyển sang nhóm mới. Trả {count, id, name}.
  function make(list, id, scenes, name) {
    const ss = [...new Set(list.filter(Boolean))];
    if (ss.length < 2) return { count: 0, id: null, name: null };
    const nm = name || 'Nhóm ' + (groupCount((scenes || []).filter(s => !ss.includes(s) || !s.grp)) + 1);
    for (const s of ss) { s.grp = id; s.grp_name = nm; }
    return { count: ss.length, id, name: nm };
  }
  // Bỏ nhóm: xoá grp / grp_name khỏi mọi scene của nhóm. Trả số scene đã bỏ.
  function unmake(scenes, gid) {
    let n = 0;
    for (const s of scenes || []) if (gid && s.grp === gid) { delete s.grp; delete s.grp_name; n++; }
    return n;
  }
  function rename(scenes, gid, name) { for (const s of scenes || []) if (s.grp === gid) s.grp_name = name; }

  const cloneObj = o => JSON.parse(JSON.stringify(o, (k, v) => (k === 'cid' || k === '_orig' || k === 'locked' ? undefined : v)));
  // Nhân bản các scene của một nhóm sang id mới (giữ tên nhóm). Bản sao độc lập, không cid / _orig / khoá.
  function cloneGroup(scenes, id) { return scenes.map(s => { const c = cloneObj(s); c.grp = id; return c; }); }
  // Bản sao vừa dán / ⌥ kéo (objs: scene) không được trỏ vào nhóm gốc: mỗi id cũ thành id mới; id chỉ còn một phần thì bỏ nhóm.
  function remapGroups(objs, scenes) {
    const cnt = {}; for (const o of objs) if (o && o.grp) cnt[o.grp] = (cnt[o.grp] || 0) + 1;
    const map = {}, made = [];
    for (const o of objs) {
      if (!o || !o.grp) continue;
      if (cnt[o.grp] < 2) { delete o.grp; delete o.grp_name; continue; }
      if (!map[o.grp]) { map[o.grp] = newId(scenes, made); made.push(map[o.grp]); }
      o.grp = map[o.grp];
    }
    return map;
  }

  // Bảng Lớp: list = component theo thứ tự lớp (trên cùng ở đầu). Phần tử cùng nhóm gom vào một dòng nhóm đặt ở chỗ phần trên cùng.
  // Trả [{grp, items:[c…]} | {c}].
  function layerTree(list) {
    const out = [], at = {};
    for (const c of list) {
      const g = gidOf(c);
      if (!g) { out.push({ c }); continue; }
      if (!at[g]) { at[g] = { grp: g, items: [] }; out.push(at[g]); }
      at[g].items.push(c);
    }
    return out;
  }

  const T = { gidOf, members, nameOf, scenesOf, selectionOf, bbox, scaleAbout, span, shiftTimes, trimTimes, newId, make, unmake, rename, cloneGroup, remapGroups, layerTree };
  if (typeof module === 'object' && module.exports) module.exports = T;
  else root.GroupCore = T;
})(typeof window !== 'undefined' ? window : globalThis);
