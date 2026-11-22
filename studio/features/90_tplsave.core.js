// S31 M227: lõi thuần của "Lưu thành mẫu" (studio/library.js) và mẫu từ kịch bản (scripts/script_draft.mjs toTemplate).
// Bỏ cờ máy của bản dựng (_ai, _sheet, _qc, _auto…; không bỏ thì AI dựng giúp ở dự án mới coi cảnh mẫu là cảnh AI cũ và xoá,
// _sheet làm cảnh mẫu thành dòng bảng dựng), giữ nhóm element (grp / grp_name / xpl). Mẫu chỉ gồm element / nhóm rã thì ghi v: 2
// (cùng luật scripts/tpl_v2.mjs: có phần rã xpl hoặc mọi scene là element). Không DOM: window.TplSaveCore và module.exports.
'use strict';
(function (root) {
  const ELEM = new Set(['text', 'shape', 'photo', 'sticker', 'celem', 'icon', 'emoji_pop']);
  const MACHINE = ['cid', '_orig', '_recipe', '_tpl', 'note', '_ai', '_sheet', '_script', '_qc', '_auto', '_planned', '__qi', '_was', '_fit', '_placed'];
  // drop: cờ cần bỏ (mặc định MACHINE). Đệ quy (lines[], spec…); grp / grp_name / xpl không nằm trong danh sách nên luôn giữ.
  function clean(o, drop = MACHINE) {
    const D = drop instanceof Set ? drop : new Set(drop);
    const walk = x => (Array.isArray(x) ? x.map(walk) : x && typeof x === 'object'
      ? Object.fromEntries(Object.entries(x).filter(([k]) => !D.has(k)).map(([k, v]) => [k, walk(v)])) : x);
    return walk(o);
  }
  // nhóm một phần (phần còn lại bị lọc vì _recipe / ẩn) thì bỏ grp: build / áp mẫu từ chối nhóm một phần
  function fixGroups(scenes) {
    const n = {}; for (const s of scenes) if (s && s.grp) n[s.grp] = (n[s.grp] || 0) + 1;
    for (const s of scenes) if (s && s.grp && n[s.grp] < 2) { delete s.grp; delete s.grp_name; }
    return scenes;
  }
  const isV2 = scenes => scenes.length > 0 && (scenes.some(s => s && s.xpl) || scenes.every(s => s && ELEM.has(s.type)));
  // tpl → bản sạch, có v: 2 khi đủ điều kiện (v đặt ngay sau id nếu có, như tpl_v2)
  function finish(tpl, drop) {
    const scenes = fixGroups(clean(tpl.scenes || [], drop));
    const out = { ...tpl, scenes, fx: tpl.fx ? clean(tpl.fx, drop) : tpl.fx };
    if (out.fx === undefined) delete out.fx;
    delete out.v;
    return isV2(scenes) ? { v: 2, ...out } : out;
  }
  const T = { MACHINE, ELEM, clean, fixGroups, isV2, finish };
  if (typeof module === 'object' && module.exports) module.exports = T;
  else root.TplSaveCore = T;
})(typeof window !== 'undefined' ? window : globalThis);
