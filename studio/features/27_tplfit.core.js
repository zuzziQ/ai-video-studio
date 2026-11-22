// S31 M225: lõi thuần của "Bám lời thoại" chạy hai pha (scripts/tpl_fit.mjs, route 27_tplfit.mjs, feature 27_tplfit.js).
// Pha 1 (nhanh, khoá timeline vài giây): canh giờ các cảnh mẫu theo câu nói, ghi timeline.json rồi nhả khoá (job.unlocked).
// Pha 2 (không khoá): Claude viết lại chữ, tìm ảnh. Xong thì server không ghi đĩa nữa mà trả bản vá (job.out.patch); trình duyệt
// gộp vào timeline đang mở, chỉ vào scene còn y như lúc pha 1 ghi (dấu vân tay fp). Scene người dùng đã sửa, xoá hay dời thì bỏ.
// Nhóm element (grp) gộp cả khối hoặc bỏ cả khối, và grp / grp_name / xpl luôn lấy từ scene đang có (dev-memory 074).
// Không DOM. Chạy trong trình duyệt (window.TplFitCore) và trong Node (module.exports).
'use strict';
(function (root) {
  const GRP_KEYS = ['grp', 'grp_name', 'xpl'];
  // cid do studio.js gán lúc dựng component, _fit do pha 2 đặt: không tính vào dấu vân tay
  const strip = (k, v) => (k === 'cid' || k === '_fit' ? undefined : v);
  // FNV-1a 32 bit trên JSON của scene (giữ thứ tự khoá: JSON.parse của trình duyệt giữ đúng thứ tự trong timeline.json)
  function fp(scene) {
    const s = JSON.stringify(scene, strip) || '';
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, '0') + ':' + s.length;
  }

  // S31 M227: celem sau khi gộp phải qua cổng CELEM.check (engine/celem.js) và giữ lớp chữ '{text}' nếu bản đang có có nó.
  // Trình duyệt: CELEM ở cửa sổ engine (iframe #frame); Node: require. Không có cổng thì chỉ kiểm hình dạng.
  let NODE_CELEM;
  function celemApi() {
    if (root.CELEM) return root.CELEM;
    // cửa sổ engine lấy thẳng từ iframe #frame: thử tay M227 thấy biến win của studio.js không trỏ tới nó lúc gộp (bản vá hỏng lọt qua)
    try { const f = root.document && root.document.getElementById('frame'); if (f && f.contentWindow && f.contentWindow.CELEM) return f.contentWindow.CELEM; } catch { /* khác origin */ }
    if (NODE_CELEM === undefined) { try { NODE_CELEM = typeof require === 'function' ? require('../../engine/celem.js') : null; } catch { NODE_CELEM = null; } }
    return NODE_CELEM;
  }
  const hasT = sp => !!sp?.layers?.some?.(L => L && L.k === 'text' && String(L.text || '').includes('{text}'));
  function celemOk(next, cur) {
    if (!next || next.type !== 'celem') return true;
    const C = celemApi(), sp = next.spec;
    if (!sp || typeof sp !== 'object' || !Array.isArray(sp.layers)) return false;
    if (C && !C.check(sp).ok) return false;
    return !(cur && cur.type === 'celem' && hasT(cur.spec) && !hasT(sp));
  }

  // patch = { scenes: [{ k, fp, scene }], hl: [{ c, w, word }] } (tpl_fit.mjs). Sửa tại chỗ scenes / caps.
  // → { applied, skipped, hl }: số scene đã gộp, số scene bỏ vì người dùng đã sửa, số từ khoá phụ đề đã nhấn.
  function merge(scenes, caps, patch) {
    const out = { applied: 0, skipped: 0, hl: 0 };
    const list = Array.isArray(patch?.scenes) ? patch.scenes : [];
    if (!Array.isArray(scenes)) return out;
    // tìm scene đích: đúng chỉ số trước, không thì scene khác còn cùng dấu vân tay (người dùng xoá / thêm scene phía trước)
    const fps = scenes.map(fp), used = new Set(), at = new Map();
    for (const e of list) {
      let k = Number.isInteger(e?.k) && fps[e.k] === e.fp && !used.has(e.k) ? e.k : fps.findIndex((f, j) => f === e?.fp && !used.has(j));
      if (k < 0 || !e?.scene || typeof e.scene !== 'object') continue;
      used.add(k); at.set(e, k);
    }
    // nhóm: thiếu một phần (đã sửa) thì bỏ cả nhóm
    const gOf = e => e?.scene?.grp || null; // nhóm theo bản vá (= lúc pha 1): mọi phần của một nhóm cùng một khoá
    const badG = new Set(list.filter(e => !at.has(e) && gOf(e)).map(gOf));
    for (const e of list) {
      const k = at.get(e);
      if (k == null || (gOf(e) && badG.has(gOf(e)))) { out.skipped++; continue; }
      if (!celemOk(e.scene, scenes[k])) { out.skipped++; out.bad = (out.bad || 0) + 1; continue; } // S31 M227: spec hỏng → bỏ bản vá
      // sửa tại chỗ (giữ object: vùng chọn / inspector của studio.js vẫn trỏ đúng scene, cid giữ nguyên)
      const cur = scenes[k], next = JSON.parse(JSON.stringify(e.scene, strip));
      for (const g of GRP_KEYS) { if (g in cur) next[g] = cur[g]; else delete next[g]; }
      next._fit = true;
      for (const key of Object.keys(cur)) if (key !== 'cid' && !(key in next)) delete cur[key];
      Object.assign(cur, next); out.applied++;
    }
    // từ khoá phụ đề: chỉ khi dòng còn đúng chữ đó
    for (const h of Array.isArray(patch?.hl) ? patch.hl : []) {
      const w = caps?.[h?.c]?.words?.[h?.w];
      if (w && w.w === h.word && !w.hl) { w.hl = true; out.hl++; }
    }
    return out;
  }

  const T = { fp, merge, celemOk, GRP_KEYS };
  if (typeof module === 'object' && module.exports) module.exports = T;
  else root.TplFitCore = T;
})(typeof window !== 'undefined' ? window : globalThis);
