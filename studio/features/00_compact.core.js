// S41 M263: control gọn dùng chung cho cột Thuộc tính và panel tính năng.
// - colorCell(attr, value, label, opt): ô màu vuông 22px (token --swatch). Bấm mở popover (màu thương hiệu, bảng màu, picker, hex, "Gốc").
//   Giá trị nằm trên một <input type="hidden" ${attr}>: chọn màu thì đặt value rồi phát sự kiện input (+ change khi chốt), nên handler
//   cũ của từng tính năng (data-f, data-shc, data-cel, data-bk…) chạy y như với <input type="color"> trước đây.
// - slider(attr, v, min, max, step, label, shown, opt): một hàng thanh trượt .slrow (thay 11 bản dựng trùng); opt.half = .slrow--half
//   để ghép cặp trên một hàng bằng pair(...rows) (Tâm X | Tâm Y, Lệch x | Lệch y | Mờ, Vào | Ra).
// - iconBtn(attrs, icon, label, cls): nút icon 28px có tooltip (title + aria-label) thay nút chữ dài.
// Phần thuần chạy trong trình duyệt (window.CompactCore) và Node (scripts/tests/s41_compact.test.mjs); phần DOM (popover) chỉ gắn khi có document.
'use strict';
(function (root) {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // #abc / abc / #AABBCC / aabbcc → #AABBCC; còn lại (design-token-ok: ví dụ định dạng, không phải màu UI) (rỗng, '@primary', 'none', tên màu) → ''
  function hex(v) {
    let s = String(v ?? '').trim();
    if (!s) return '';
    if (s[0] !== '#') s = '#' + s;
    if (/^#[0-9a-f]{3}$/i.test(s)) s = '#' + [...s.slice(1)].map(c => c + c).join('');
    return /^#[0-9a-f]{6}$/i.test(s) ? s.toUpperCase() : '';
  }
  // attr: chuỗi thuộc tính thô của ô giá trị (vd 'data-f="color"'). opt.orig: có thì popover hiện nút "Gốc" (đặt lại giá trị này,
  // '' = bỏ màu riêng). opt.disabled khoá ô. opt.cls thêm lớp cho vỏ.
  function colorCell(attr, value, label, opt = {}) {
    const v = hex(value), lab = String(label || 'Màu');
    const orig = opt.orig === undefined ? '' : ` data-corig="${esc(opt.orig)}"`;
    return `<span class="ccell${opt.cls ? ' ' + esc(opt.cls) : ''}"><button type="button" class="swatch${v ? '' : ' swatch--none'}" data-ccell${v ? ` data-dfill="${v}"` : ''}`
      + ` title="${esc(lab)}${v ? ' ' + v : ''}" aria-label="${esc(lab)}: ${v || 'gốc'}" aria-haspopup="dialog"${opt.disabled ? ' disabled' : ''}></button>`
      + `<input type="hidden" ${attr} value="${esc(value ?? '')}" data-clabel="${esc(lab)}"${orig}></span>`;
  }
  // Nội dung popover: hàng thương hiệu (nếu có), bảng màu, picker + hex, nút Gốc. brand: [{v, label}], swatch: ['#…'].
  function popoverHtml({ label = 'Màu', cur = '', brand = [], swatch = [], orig } = {}) {
    const c = hex(cur), sw = (v, t) => { const h = hex(v); return h ? `<button type="button" data-ccv="${h}" data-dfill="${h}" class="${h === c ? 'on' : ''}" title="${esc(t || h)}" aria-label="${esc(t || h)}"></button>` : ''; };
    const br = brand.map(b => sw(b.v, `${b.label || ''} ${hex(b.v)}`.trim())).filter(Boolean);
    return `<div class="ccp-h"><b>${esc(label)}</b><button type="button" class="icon" data-ccx title="Đóng" aria-label="Đóng"><i class="ti ti-x"></i></button></div>`
      + (br.length ? `<small>Thương hiệu</small><div class="ccp-sw">${br.join('')}</div>` : '')
      + `<small>Bảng màu</small><div class="ccp-sw">${swatch.map(v => sw(v)).join('')}</div>`
      + `<div class="ccp-in"><input type="color" data-ccpick value="${c || '#FFFFFF'}" aria-label="Chọn màu bất kỳ">` // design-token-ok: giá trị mặc định của picker (màu video)
      + `<input data-cchex value="${c}" maxlength="7" placeholder="#RRGGBB" aria-label="Mã màu hex" spellcheck="false">`
      + (orig !== undefined ? `<button type="button" data-ccv="" data-ccorig class="${c ? '' : 'on'}" title="Về màu gốc">Gốc</button>` : '') + '</div>';
  }
  // shown: chữ hiện bên phải (đã gồm đơn vị). opt.vattr: thuộc tính thô cho ô giá trị (vd 'data-v="zoom"'), opt.half, opt.aria.
  function slider(attr, v, min, max, step, label, shown, opt = {}) {
    const aria = opt.aria ? ` aria-label="${esc(label)}"` : '';
    return `<div class="slrow${opt.half ? ' slrow--half' : ''}"><span>${label}</span><input type="range" ${attr} min="${min}" max="${max}" step="${step}" value="${v}"${aria}><b${opt.vattr ? ' ' + opt.vattr : ''}>${shown ?? v}</b></div>`;
  }
  // 2–3 thanh trượt .slrow--half trên một hàng
  const pair = (...rows) => `<div class="slpair${rows.length > 2 ? ' slpair--3' : ''}">${rows.join('')}</div>`;
  const iconBtn = (attrs, icon, label, cls = '') => `<button type="button" class="ib${cls ? ' ' + cls : ''}" ${attrs} title="${esc(label)}" aria-label="${esc(label)}"><i class="ti ${icon}"></i></button>`;

  const api = { hex, colorCell, popoverHtml, slider, pair, iconBtn };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CompactCore = api;

  // ---------- popover (chỉ trong trình duyệt) ----------
  const doc = root.document; if (!doc) return;
  let pop = null, cell = null, key = null;
  // Ô giá trị bị vẽ lại sau mỗi lần đổi (renderInspector): tìm lại theo đúng các data-* của nó, trong cùng khung có id
  function carrier() {
    if (cell?.isConnected) return cell;
    if (!key) return null;
    const scope = key.scope && doc.getElementById(key.scope);
    return (cell = (scope || doc).querySelector(key.sel) || doc.querySelector(key.sel));
  }
  function keyOf(inp) {
    const sel = 'input[type=hidden]' + [...inp.attributes].filter(a => a.name.startsWith('data-') && !['data-corig', 'data-clabel'].includes(a.name))
      .map(a => `[${a.name}="${root.CSS ? root.CSS.escape(a.value) : a.value.replace(/"/g, '\\"')}"]`).join('');
    return { sel, scope: inp.parentNode.closest('[id]')?.id || '' };
  }
  function close() { pop?.remove(); pop = cell = key = null; doc.removeEventListener('keydown', onKey, true); }
  function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
  function paint(v) {
    const inp = carrier(), btn = inp?.parentNode.querySelector('[data-ccell]'); if (!btn) return;
    const h = hex(v), lab = inp.dataset.clabel || 'Màu';
    btn.style.background = h; btn.classList.toggle('swatch--none', !h); btn.title = `${lab}${h ? ' ' + h : ''}`; btn.setAttribute('aria-label', `${lab}: ${h || 'gốc'}`);
    if (h) btn.dataset.dfill = h; else delete btn.dataset.dfill;
    pop?.querySelectorAll('[data-ccv]').forEach(b => b.classList.toggle('on', b.dataset.ccv === h));
  }
  function pick(v, done) {
    const inp = carrier(); if (!inp) return close();
    inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true }));
    if (done) carrier()?.dispatchEvent(new Event('change', { bubbles: true }));
    paint(v);
    if (pop) { const p = pop.querySelector('[data-ccpick]'), x = pop.querySelector('[data-cchex]'); if (hex(v)) { if (p && done) p.value = hex(v); if (x && doc.activeElement !== x) x.value = hex(v); } }
    if (done === 'close') close();
  }
  function open(btn) {
    const inp = btn.parentNode.querySelector('input[type=hidden]'); if (!inp || btn.disabled) return;
    if (pop && cell === inp) return close();
    close();
    const S = root.Studio, brand = root.KnobsCore?.brandColors?.(S?.TL?.brand) || [];
    cell = inp; key = keyOf(inp);
    pop = doc.createElement('div'); pop.id = 'ccpop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', inp.dataset.clabel || 'Màu');
    pop.innerHTML = popoverHtml({ label: inp.dataset.clabel, cur: inp.value, brand, swatch: S?.SWATCH || [], orig: inp.dataset.corig });
    doc.body.appendChild(pop);
    const r = btn.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight, m = 8;
    pop.style.left = Math.max(m, Math.min(r.left, root.innerWidth - pw - m)) + 'px';
    pop.style.top = (r.bottom + 4 + ph > root.innerHeight - m ? Math.max(m, r.top - 4 - ph) : r.bottom + 4) + 'px';
    doc.addEventListener('keydown', onKey, true);
    pop.querySelector('[data-ccv].on, [data-ccpick]')?.focus();
  }
  doc.addEventListener('click', e => {
    const b = e.target.closest?.('[data-ccell]');
    if (b) { e.preventDefault(); e.stopPropagation(); return open(b); }
    if (!pop) return;
    if (!pop.contains(e.target)) return close();
    if (e.target.closest('[data-ccx]')) return close();
    const v = e.target.closest('[data-ccv]');
    if (v) pick(v.dataset.ccorig != null ? (carrier()?.dataset.corig ?? '') : v.dataset.ccv, 'close');
  }, true);
  doc.addEventListener('input', e => {
    if (!pop || !pop.contains(e.target)) return;
    e.stopPropagation();
    if (e.target.matches('[data-ccpick]')) pick(e.target.value.toUpperCase(), false);
  }, true);
  doc.addEventListener('change', e => {
    if (!pop || !pop.contains(e.target)) return;
    e.stopPropagation();
    if (e.target.matches('[data-ccpick]')) pick(e.target.value.toUpperCase(), true);
    if (e.target.matches('[data-cchex]') && hex(e.target.value)) pick(hex(e.target.value), true);
  }, true);
  root.CompactCore.close = close;
})(typeof window !== 'undefined' ? window : globalThis);
