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

  // Bấm lặp chọn lớp dưới (S20 M142) khi đang ở trong nhóm: chỉ đi qua các phần của nhóm đó, không rơi xuống lớp phủ khung
  // (letterbox, nền) nằm dưới. Ngoài nhóm: cả chồng như cũ.
  const cycleStack = (stack, inGrp) => (inGrp ? (stack || []).filter(c => gidOf(c) === inGrp) : stack || []);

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

  // S31 M223: đơn vị dời của một bước tự động (QC né mặt, Claude dời / cắt): scene i thuộc nhóm có ≥ 2 phần đang hiện → mọi chỉ số
  // của nhóm đó (issue của một phần là issue của cả nhóm), không thì [i]. Scene ẩn không tính, không dời.
  function unitOf(scenes, i) {
    const s = (scenes || [])[i];
    if (!s || !s.grp) return [i];
    const idx = []; scenes.forEach((x, j) => { if (x && x.grp === s.grp && !x.hidden) idx.push(j); });
    return idx.length > 1 && idx.includes(i) ? idx : [i];
  }
  // S31 M223: rã các scene module có bộ chuyển (X = engine/explode.js: has / explode) thành nhóm element, giữ thứ tự. pick(s) chọn scene
  // được rã (recipe: _recipe, AI dựng giúp: _ai). Bỏ qua scene đã thuộc nhóm / đã là phần rã (xpl), lớp nền (_base), scene ẩn.
  // Mỗi phần mang xpl = loại gốc và các cờ máy (keep) của scene gốc; id nhóm `<loại>_<n>` không trùng id đang có. Bộ chuyển lỗi
  // (ném, trả rỗng, hay ra số không hữu hạn / thời gian ngược do tham số LLM lạ) thì giữ module như cũ.
  // ctx: { W, H, brand, used: id nhóm đã có ngoài scenes (vd timeline giữ lại) }. Trả { scenes (mảng mới), n: số scene đã rã }.
  const KEEP = ['_recipe', '_tpl', '_ai', '_auto', '_sheet', '_qc'];
  const finite = o => (typeof o === 'number' ? Number.isFinite(o) : !o || typeof o !== 'object' || Object.values(o).every(finite));
  const sane = e => e && typeof e === 'object' && typeof e.type === 'string' && Number.isFinite(e.t0) && Number.isFinite(e.t1) && e.t1 > e.t0 && finite(e);
  function explodeAll(scenes, X, ctx, pick, keep = KEEP) {
    const { used: used0, ...cx } = ctx || {};
    const list = scenes || [], out = [], used = new Set([...list.map(s => s && s.grp), ...(used0 || [])].filter(Boolean));
    let n = 0;
    for (const s of list) {
      const ok = s && X && !s.grp && !s.xpl && !s._base && !s.hidden && s.type !== 'celem' && (!pick || pick(s)) && X.has(s); // S37: celem chỉ rã bằng tay
      let r = null;
      if (ok) {
        let k = 1; while (used.has(`${s.type}_${k}`)) k++;
        const grp = `${s.type}_${k}`;
        try { r = X.explode(s, { ...cx, grp }); } catch (e) { r = null; }
        if (r && r.ok && Array.isArray(r.elements) && r.elements.length && r.elements.every(sane)) used.add(grp); else r = null;
      }
      if (!r) { out.push(s); continue; }
      n++;
      const tags = {}; for (const k of keep) if (s[k] !== undefined) tags[k] = s[k];
      for (const e of r.elements) out.push({ ...e, ...tags, xpl: s.type });
    }
    return { scenes: out, n };
  }

  // S31 M228: các nhóm có ≥ 2 phần (kể cả phần ẩn) của một danh sách scene: { id: [scene…] }.
  function groupsOf(scenes) {
    const by = {}; for (const s of scenes || []) if (s && s.grp) (by[s.grp] = by[s.grp] || []).push(s);
    for (const g of Object.keys(by)) if (by[g].length < 2) delete by[g];
    return by;
  }
  // S31 M228: ánh xạ thời gian f (cắt ripple, đổi tốc độ / điểm vào ra clip) lên mọi scene, nhóm là một đơn vị. cut = [a, b] đoạn bị
  // bỏ. Nhóm có mọi phần nằm trọn trong cut → xoá cả nhóm. Còn lại hộp [G0, G1] của nhóm thành [f(G0), f(G1)] và mọi phần đi theo
  // cùng ánh xạ tuyến tính của hộp: cắt ngoài hộp = cả nhóm dời cùng một độ lệch; cắt đè một phần hộp = nhóm co theo hộp mới, không
  // phần nào bị xoá riêng hay kẹp về các điểm khác nhau (phần giữ ≥ MIN_DUR). Scene không nhóm: như cũ (trọn trong cut thì bỏ, còn
  // lại map từng scene, ngắn hơn 0,04 s thì bỏ). mapOne(s, g) = mapScene của studio/clips.js (map cả giờ lồng bên trong). Trả mảng mới.
  function remapTimes(scenes, f, cut, mapOne) {
    const inside = s => !!cut && s.t0 >= cut[0] - 1e-3 && s.t1 <= cut[1] + 1e-3;
    const unit = {};
    for (const [g, ss] of Object.entries(groupsOf(scenes))) {
      const b = span(ss), a0 = f(b.t0), a1 = f(b.t1), k = b.t1 - b.t0 > 1e-6 ? (a1 - a0) / (b.t1 - b.t0) : 1;
      unit[g] = ss.every(inside) || Math.abs(a1 - a0) <= .04 ? null : t => a0 + (t - b.t0) * k;
    }
    return (scenes || []).filter(s => {
      if (s && s.grp && s.grp in unit) {
        if (!unit[s.grp]) return false;
        mapOne(s, unit[s.grp]);
        if (s.t1 - s.t0 < MIN_DUR) s.t1 = r2(s.t0 + MIN_DUR);
        return true;
      }
      if (inside(s)) return false;
      mapOne(s, f); return s.t1 - s.t0 > .04;
    });
  }

  const T = { gidOf, members, nameOf, scenesOf, selectionOf, cycleStack, bbox, scaleAbout, span, shiftTimes, trimTimes, newId, make, unmake, rename, cloneGroup, remapGroups, layerTree, unitOf, explodeAll, groupsOf, remapTimes };
  if (typeof module === 'object' && module.exports) module.exports = T;
  else root.GroupCore = T;
})(typeof window !== 'undefined' ? window : globalThis);
