// S21 M146: lõi thuần của Thuộc tính dạng mục xếp chồng (như Premiere Pro Properties). Mỗi "tab" cũ của inspector (lõi inspTabs +
// Studio.addInspectorTab, chữ ký [key, label, html]) thành một mục thu gọn được; dải mục dính dưới đầu inspector để nhảy nhanh.
// Không DOM: studio.js (renderInspector) gọi các hàm ở đây. Chạy trong trình duyệt (window.SectCore) và Node (scripts/tests/s21_sections.test.mjs).
'use strict';
(function (root) {
  // Mục ẩn ở chế độ Cơ bản (01_workflow.js, avs.uiLevel): Keyframe, Mặt nạ, Nâng cao (JSON) — như ẩn tab trước M146.
  const PRO = ['kf', 'mask', 'json'];
  // Mục luôn đứng đầu (và vì thế mở sẵn như mục đầu): Núm điều chỉnh (S21 M148, 71_knobs.js).
  const FIRST = ['knobs'];
  const ICON = {
    basic: 'ti-forms', anim: 'ti-sparkles', pos: 'ti-arrows-move', json: 'ti-code', kf: 'ti-timeline-event', mask: 'ti-mask',
    shape: 'ti-shape', hf: 'ti-box', reframe: 'ti-focus-centered', alts: 'ti-arrows-shuffle', fade: 'ti-chart-line', fx: 'ti-wave-sine',
    trk: 'ti-adjustments-alt', knobs: 'ti-adjustments-horizontal', speed: 'ti-brand-speedtest', color: 'ti-color-filter', audio: 'ti-volume', trans: 'ti-transition-right',
  };
  const iconOf = k => ICON[String(k).replace(/-\d+$/, '')] || 'ti-point';
  // S32 M230: thứ tự cố định theo nhóm (chủ repo duyệt 2026-11-22). Trước đây mục theo thứ tự đăng ký (lõi rồi tính năng), nên
  // mục chính của icon / hình / celem / ảnh nằm cuối, sau Keyframe / Mặt nạ / Nâng cao. Khoá lạ (mục chính do tính năng thêm:
  // elicon, elphoto, shape, celem, elbox, hf…) xếp ngay sau Cơ bản. Cùng hạng thì giữ thứ tự đăng ký.
  const MAIN_RANK = 20, ADV_RANK = 80;
  const RANK = {
    knobs: 0, basic: 10, alts: 25, pos: 30, anim: 40, trans: 45, color: 50, bake: 55, reframe: 57, fx: 58, trk: 59,
    time: 60, speed: 62, audio: 64, fade: 66, beats: 68, kf: 80, kfclip: 81, mask: 85, json: 90,
  };
  const rankOf = k => { const b = String(k).replace(/-\d+$/, ''); return b in RANK ? RANK[b] : MAIN_RANK; };
  ICON.time = 'ti-clock'; ICON.bake = 'ti-adjustments'; ICON.celem = 'ti-components'; ICON.elicon = 'ti-icons'; ICON.elphoto = 'ti-photo'; ICON.elbox = 'ti-text-size'; ICON.kfclip = 'ti-timeline-event'; ICON.beats = 'ti-wave-square';

  // Danh sách tab → danh sách mục theo đúng thứ tự (lõi trước, tính năng sau). Bỏ phần tử hỏng; khoá trùng được hậu tố -2, -3
  // (trước M146 tab trùng khoá không mở được; nay mỗi mục đều hiện).
  function normalize(tabs) {
    const seen = {}, out = [];
    for (const t of tabs || []) {
      if (!Array.isArray(t) || t[0] == null || t[0] === '') continue;
      const base = String(t[0]); seen[base] = (seen[base] || 0) + 1;
      const key = seen[base] > 1 ? `${base}-${seen[base]}` : base;
      const rank = FIRST.includes(base) ? -1 : rankOf(base);
      out.push({ key, label: String(t[1] ?? base), html: t[2] == null ? '' : String(t[2]), icon: iconOf(key), pro: PRO.includes(base), rank, adv: rank >= ADV_RANK, i: out.length });
    }
    // S24 M172: bỏ luật "Hỏi Claude là mục thứ hai" của M149. S32 M230: xếp theo hạng nhóm (sort ổn định theo thứ tự đăng ký)
    return out.sort((a, b) => a.rank - b.rank || a.i - b.i);
  }
  // S32 M230: mục mở sẵn khi chưa bấm gập / mở lần nào (chủ repo chọn "mục chính + Vị trí"): mục chính đầu tiên (Cơ bản hoặc mục
  // chính của tính năng) và Vị trí & cỡ; không có mục chính thì mục đầu không phải Núm. Núm và mục khác gập.
  function defaults(secs) {
    const list = (secs || []).filter(s => !FIRST.includes(s.key));
    const main = list.find(s => s.rank === RANK.basic || s.rank === MAIN_RANK) || list[0];
    const keys = new Set(main ? [main.key] : []);
    if (list.some(s => s.key === 'pos')) keys.add('pos');
    if (!keys.size && secs?.length) keys.add(secs[0].key);
    return keys;
  }
  // Gập hết khi có mục đang mở, không thì mở hết: trạng thái mới cho mọi khoá của loại này.
  function setAll(state, kind, keys, open) {
    let s = state || {};
    for (const k of keys || []) s = setOpen(s, kind, k, open);
    return s;
  }
  // Mục thấy được theo chế độ giao diện (trước S22). S22 M151: studio.js dùng split — ở Cơ bản mục ngoài Núm / mục
  // chính (LevelCore.splitSections) thu sau "Thêm thuộc tính", kể cả Keyframe / Mặt nạ / Nâng cao, nên không mục nào mất hẳn.
  const visible = (secs, basic) => (basic ? secs.filter(s => !s.pro) : secs);
  const split = (secs, basic, L = root.LevelCore) => (L ? L.splitSections(secs, basic ? 'basic' : 'pro') : { main: visible(secs, basic), more: basic ? secs.filter(s => s.pro) : [] });

  // Trạng thái mở / đóng nhớ theo loại element: { [kind]: { [key]: true|false } } (localStorage avs.isec).
  function parse(str) {
    try { const v = JSON.parse(str || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; }
  }
  // Chưa từng bấm: dùng dflt (S32 M230: SectCore.defaults; trước đó chỉ mục đầu).
  const isOpen = (state, kind, key, first) => (typeof state?.[kind]?.[key] === 'boolean' ? state[kind][key] : !!first);
  function setOpen(state, kind, key, open) {
    const s = { ...(state || {}) }; s[kind] = { ...(s[kind] || {}), [key]: !!open }; return s;
  }

  // Mục đang thấy trong vùng cuộn: tops = [[key, top]] theo thứ tự DOM (top đo so với mép trên vùng cuộn), line = đáy phần dính
  // (dải tab + đầu inspector + dải mục). Mục cuối có đầu mục đã lên tới line; chưa mục nào thì mục đầu. Cuộn chạm đáy → mục cuối.
  function active(tops, line, atBottom = false) {
    if (!tops?.length) return null;
    if (atBottom) return tops[tops.length - 1][0];
    let k = tops[0][0];
    for (const [key, top] of tops) if (top <= line + 2) k = key;
    return k;
  }

  // S41 M263: đầu mục đã ghi tên, nên bỏ tiêu đề khối (.sh của sect()) đầu tiên khi mục chỉ có một khối hoặc tiêu đề trùng tên mục
  // ("Vị trí & cỡ" / "Vị trí và cỡ"). Biểu tượng (i) giải thích trong tiêu đề được giữ (.sh--bare, nổi bên phải).
  const norm = s => String(s ?? '').toLowerCase().replace(/&/g, ' và ').replace(/\([^)]*\)/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  function dedupe(label, html) {
    const s = String(html ?? ''), n = (s.match(/<section>/g) || []).length;
    if (!n) return s;
    return s.replace(/<div class="sh">([\s\S]*?)<\/div>/, (m, inner) => {
      const at = inner.indexOf('<span class="tip"'), head = (at < 0 ? inner : inner.slice(0, at)).replace(/<[^>]+>/g, '');
      if (n > 1 && norm(head) !== norm(label)) return m;
      return at < 0 ? '' : `<div class="sh sh--bare">${inner.slice(at)}</div>`;
    });
  }

  const T = { PRO, FIRST, ICON, RANK, MAIN_RANK, ADV_RANK, iconOf, rankOf, normalize, defaults, setAll, visible, split, parse, isOpen, setOpen, active, dedupe, norm };
  if (typeof module === 'object' && module.exports) module.exports = T;
  else root.SectCore = T;
})(typeof window !== 'undefined' ? window : globalThis);
