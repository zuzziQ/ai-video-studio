// Icon đơn (S31 M217, docs/plans/S31-mau-bang-element.md): cảnh `icon` vẽ một icon nét của các gói đang dùng, không có bộ icon mới.
// Gói tự đăng ký bộ của mình: ICONSET.add(id, nhãn, tên[], vẽ(tên, cỡ, màu, nét) → svg) — realestate.js 're' (area, bed, bath,
// compass, doc, building… của re_specs), podcast.js 'pod', broadcast.js 'bc'. Tên trần ('bed') tìm theo thứ tự đăng ký, 'pod:mic'
// chọn đúng bộ; 'si:openai', emoji, ảnh đi qua slIcon (engine/slate.js) như icon của các gói.
// Trường: icon · x y (tâm, px thiết kế) · size (px, mặc định 96) · color (màu CSS hoặc '@primary…', mặc định '#FFFFFF') · sw (độ dày
// nét, 0.5–4, mặc định theo bộ) · anim (mặc định 'pop') / anim_dur / anim_out / anim_loop / anim_delay (bộ chung FX).
// Chạy trong trình duyệt (MODULES.icon, window.ICONSET) và Node (module.exports) cho scripts/tests/s31_elem.test.mjs.
(function (root) {
  const SETS = [];
  const COLOR = /^(#[0-9a-f]{3,8}|(rgba?|hsla?)\([\d\s.,%/]+\)|[a-z]{3,20}|var\(--[\w-]+\))$/i;
  const NAME = /^[a-z][a-z0-9_-]{0,23}$/;
  const FXR = typeof FX !== 'undefined' ? FX : typeof require === 'function' ? require('./fx_registry.js') : null;
  const num = (v, d) => (v != null && v !== '' && Number.isFinite(+v) ? +v : d);
  const cl = (v, a, b) => Math.min(b, Math.max(a, v));
  const f1 = v => Math.round(v * 10) / 10;

  function add(id, label, names, draw) {
    if (!NAME.test(id) || typeof draw !== 'function') return;
    const i = SETS.findIndex(x => x.id === id), set = { id, label: String(label || id), names: [...names].filter(n => NAME.test(n)), draw };
    if (i >= 0) SETS[i] = set; else SETS.push(set);
  }
  // { set, name } của tên icon ('bed' | 'pod:mic'), null nếu không bộ nào có
  function find(icon) {
    const v = String(icon || ''), m = /^([a-z][a-z0-9_-]*):([a-z][a-z0-9_-]*)$/.exec(v);
    if (m && m[1] !== 'si') { const s = SETS.find(x => x.id === m[1]); return s && s.names.includes(m[2]) ? { set: s, name: m[2] } : null; }
    const s = SETS.find(x => x.names.includes(v));
    return s ? { set: s, name: v } : null;
  }
  const list = () => SETS.map(s => ({ id: s.id, label: s.label, names: s.names.slice() }));
  // S35 M241: nhóm chức năng cho lưới icon; mỗi tên một lần (bản của bộ đăng ký trước), tên chưa có trong bảng vào "Khác"
  const GROUPS = [
    ['Liên lạc', 'mail chat phone bell feed link'], ['Thời gian', 'clock calendar'],
    ['Nhà & địa điểm', 'house home building bed bath area compass pin key car'], ['Tiền & mua bán', 'money shop cup'],
    ['Media & thiết bị', 'img vid video mic laptop play cursor cut text doc book folder'], ['Người & cảm xúc', 'user heart star moon'],
    ['Dấu & trạng thái', 'check alert bolt spark gear chart'],
  ].map(([title, n]) => [title, n.split(' ')]);
  function groups(sets) {
    const seen = new Map(), order = [];
    for (const s of sets || []) for (const n of s.names) if (!seen.has(n)) { seen.set(n, `${s.id}:${n}`); order.push(n); }
    const out = GROUPS.map(([title, names]) => ({ title, items: names.filter(n => seen.has(n)).map(n => ({ name: n, value: seen.get(n) })) }));
    const known = new Set(GROUPS.flatMap(g => g[1])), rest = order.filter(n => !known.has(n));
    out.push({ title: 'Khác', items: rest.map(n => ({ name: n, value: seen.get(n) })) });
    return out.filter(g => g.items.length);
  }
  const colorOf = v => {
    const c = typeof v === 'string' && v[0] === '@' && FXR ? FXR.brandTok(v, 'color') : v;
    return typeof c === 'string' && COLOR.test(c.trim()) ? c.trim() : '#FFFFFF';
  };
  // svg của icon (cỡ px, màu đã kiểm); tên lạ → slIcon (si:, emoji, ảnh) hoặc chấm tròn
  function svg(icon, size, color, sw) {
    const f = find(icon);
    if (f) return f.set.draw(f.name, size, color, sw);
    const v = String(icon || '');
    if (typeof slIcon === 'function' && v && !/["<>]/.test(v)) return slIcon(v, size, 'white');
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" style="display:block"><circle cx="12" cy="12" r="5" fill="${color}"/></svg>`;
  }

  function icon(s, t, lt) {
    const W = typeof STAGE_WH !== 'undefined' && STAGE_WH ? STAGE_WH : [720, 1280];
    const dl = FXR ? FXR.delayOf(s) : 0;
    if (lt < dl) return { front: '' };
    lt -= dl;
    const size = cl(num(s.size, 96), 8, 1200), x = num(s.x, W[0] / 2), y = num(s.y, W[1] / 2);
    const color = colorOf(s.color), sw = s.sw != null ? cl(num(s.sw, 1.6), .5, 4) : undefined;
    const an = FXR ? FXR.animOf(s, 'pop') : null;
    const r = an ? FXR.animAt(an, lt, s.t1 != null && Number.isFinite(+s.t1) ? s.t1 - t : Infinity, {}) : { tr: '', fl: '', o: 1, clip: 1 };
    const cid = s.cid ? ` data-cid="${s.cid}"` : '';
    return { front: `<div class="abs"${cid} style="left:${f1(x - size / 2)}px;top:${f1(y - size / 2)}px;width:${f1(size)}px;height:${f1(size)}px;display:flex;align-items:center;justify-content:center;opacity:${r.o.toFixed(3)};${r.tr ? `transform:${r.tr};` : ''}${r.fl ? `filter:${r.fl};` : ''}${FXR ? FXR.clipCss(r) : ''}">${svg(s.icon, f1(size), color, sw)}</div>` };
  }

  const api = { add, find, list, groups, svg, icon, colorOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof MODULES !== 'undefined') MODULES.icon = icon;
  if (root) root.ICONSET = api;
})(typeof window !== 'undefined' ? window : null);
