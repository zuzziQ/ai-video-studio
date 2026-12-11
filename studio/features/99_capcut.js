// M398: hai thay đổi bố cục học từ CapCut.
//  1. Timeline đầy đủ và cửa sổ ≥ 1280 px: thanh nút phát (#controls) nằm chung hàng công cụ timeline, khung xem cao thêm.
//  2. Tab của cột phải (Thuộc tính · Lớp · Claude) là dải icon dọc ở mép phải; bấm lại tab đang mở thì thu cột còn dải icon,
//     bấm tab khác (hoặc chọn một mục làm tab đổi) thì mở lại.
'use strict';
(() => {
  const $ = q => document.querySelector(q), body = document.body;
  const controls = $('#controls'), center = $('#center'), tlhead = $('#tlhead'), bar = $('#rtabs');
  if (!controls || !center || !tlhead || !bar) return;

  const css = document.createElement('style');
  css.textContent = `
  #tlhead > #controls { flex: 1 1 0; min-width: 0; height: 100%; border: 0; border-radius: 0; padding: 0 var(--space-2); background: transparent; }
  body[data-merged] #tlhead { height: 48px; }
  body[data-merged] #tlhead > .grow { display: none; }
  body[data-merged] #center > #stagewrap { border-radius: var(--radius-card); }
  body[data-merged] #tlinfo { display: none; }
  #tlfiltbtn { display: none; }
  @media (max-width: 1799px) {
    body[data-merged] #tlhead .tlfilt { display: none; }
    body[data-merged] #tlfiltbtn { display: inline-flex; }
    body[data-merged][data-tlfilt] #tlhead .tlfilt { display: inline-flex; position: fixed; left: var(--space-3); bottom: calc(var(--tlh) - var(--space-1)); z-index: 30; background: rgb(var(--color-surface)); border: 1px solid rgb(var(--color-line-strong)); box-shadow: var(--shadow-raised); padding: var(--space-1); }
    body[data-merged][data-tlfilt] #tlhead .tlfilt button { height: var(--h-sm); padding: 0 var(--space-2); }
  }

  #right:has(#rtabs:not([hidden])) { --rtabs-h: 0px; display: grid; grid-template-columns: minmax(0, 1fr) 64px; grid-template-rows: minmax(100%, max-content); }
  #right:has(#rtabs:not([hidden])) > #insp { grid-area: 1 / 1; min-width: 0; }
  #right > #rtabs:not([hidden]) { grid-area: 1 / 2; position: sticky; top: 0; align-self: start; height: 100%; max-height: 100%; flex-direction: column; justify-content: flex-start; gap: var(--space-1);
    padding: var(--space-2) var(--space-050); border-bottom: 0; border-left: 1px solid rgb(var(--color-line)); box-sizing: border-box; }
  #right > #rtabs button { flex: none; flex-direction: column; gap: var(--space-050); width: 100%; height: 52px; padding: 0; border-radius: var(--radius-control); font-size: var(--text-2xs); }
  #right > #rtabs button span { max-width: 100%; letter-spacing: -.02em; }
  #right > #rtabs button .ti { font-size: 18px; }
  #right > #rtabs button:hover:not(:disabled) { background: var(--color-hover); }
  #right > #rtabs button.on { background: var(--color-selected-bg); color: var(--color-selected-fg); font-weight: 700; }
  #right > #rtabs button.on::after { display: none; }
  #right > #rtabs .dot { position: absolute; top: var(--space-1); right: var(--space-1); }
  body[data-rmini] #right > #insp { display: none; }
  body[data-rmini] #right > #rtabs { grid-column: 1 / -1; border-left: 0; }
  body[data-rmini] #right > #rtabs button.on { background: transparent; }
  body[data-rmini]:not([data-focus], [data-right="none"], [data-phone]) main { grid-template-columns: var(--rail-w) var(--libw) minmax(0, 1fr) 64px; }
  body[data-rmini][data-lib]:not([data-lib="panel"], [data-focus], [data-right="none"], [data-phone]) main { grid-template-columns: var(--rail-w) minmax(0, 1fr) 64px; }
  body[data-rmini][data-lib="flyout"][data-libopen]:not([data-focus], [data-right="none"], [data-phone]) main { grid-template-columns: var(--rail-w) var(--libw) minmax(0, 1fr) 64px; }
  `;
  document.head.appendChild(css);

  // bộ lọc timeline (bị ẩn khi gộp thanh) gom vào một nút
  const fb = document.createElement('button'); fb.id = 'tlfiltbtn'; fb.className = 'icon'; fb.title = 'Lọc loại trên timeline'; fb.setAttribute('aria-label', 'Lọc loại trên timeline');
  fb.innerHTML = '<i class="ti ti-filter"></i>'; tlhead.querySelector('.tools')?.appendChild(fb);
  fb.addEventListener('click', () => body.toggleAttribute('data-tlfilt'));
  document.addEventListener('pointerdown', e => { if (!e.target.closest?.('#tlfiltbtn, .tlfilt')) body.removeAttribute('data-tlfilt'); }, true);

  const refit = () => requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));

  // ---------- 1. gộp thanh nút phát ----------
  function place() {
    const on = body.dataset.tl === 'full' && window.innerWidth >= 1280 && !body.hasAttribute('data-phone');
    if (on === (controls.parentElement === tlhead)) return;
    if (on) tlhead.querySelector('.zoomer').before(controls); else center.appendChild(controls);
    body.toggleAttribute('data-merged', on);
    refit();
  }
  new MutationObserver(place).observe(body, { attributes: true, attributeFilter: ['data-tl', 'data-phone'] });
  window.addEventListener('resize', place);
  place();

  // ---------- 2. thu cột phải còn dải icon ----------
  const setMini = v => { if (v !== body.hasAttribute('data-rmini')) { body.toggleAttribute('data-rmini', v); refit(); } };
  let was = '';
  const current = () => bar.querySelector('[aria-selected="true"]')?.dataset.rtab || '';
  bar.addEventListener('click', e => { was = current(); }, true);
  bar.addEventListener('click', e => {
    const b = e.target.closest('[data-rtab]'); if (!b || b.disabled) return;
    setMini(!body.hasAttribute('data-rmini') && b.dataset.rtab === was);
    was = b.dataset.rtab;
  });
  // tab đổi do chọn element, phím /, nút ✦… thì mở lại cột
  let last = current();
  new MutationObserver(() => { const c = current(); if (c !== last) { last = c; if (body.hasAttribute('data-rmini')) setMini(false); } })
    .observe(bar, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-selected'] });
  $('#askbtn')?.addEventListener('click', () => setMini(false));
  window.addEventListener('keydown', e => { if ((e.key === '/' || e.code === 'BracketRight') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) setMini(false); }, true);
})();
