// M398: gọn panel trái (kiểu CapCut): danh mục một hàng cuộn ngang, tab con không bị cắt, lời hướng dẫn thu còn 2 dòng
// (bấm để mở), thẻ AI xếp dọc. Chỉ đổi cách hiện, không đổi nội dung của tính năng nào.
'use strict';
(() => {
  const body = document.querySelector('#libbody'), lib = document.querySelector('#lib');
  if (!body || !lib) return;
  const HELP = ':is(.help, .wf-hint, .eng-help, .tx-help, .wf-card > p, .sl-card > p):not(:has(a, button, input, select))';
  const css = document.createElement('style');
  css.textContent = `
  #libbody .chips:not(:has([data-afs])) { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
  #libbody .chips:not(:has([data-afs])) > * { flex: none; }
  #libbody .chips:not(:has([data-afs]))::-webkit-scrollbar { display: none; }
  #libbody .chips.is-more { mask-image: linear-gradient(90deg, rgb(var(--color-black)) 85%, transparent); }
  #lib #wf-tabs { flex-wrap: wrap; overflow: visible; }
  #libbody ${HELP} { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; cursor: pointer; }
  #libbody ${HELP}.is-full { display: block; }
  #libbody :is(.ais-tsug-h, .as-head) { flex-direction: column; align-items: stretch; gap: var(--space-1); }
  #libbody :is(.ais-tsug-h > .muted, .as-hint) { font-size: var(--text-2xs); text-align: center; }
  #libbody .ce-addref { flex: 1 1 100%; white-space: nowrap; }
  #lib .nf-foot > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #libbody > :is(.chips, .seg) { position: sticky; top: calc(-1 * var(--space-050)); z-index: 3; background: rgb(var(--color-surface)); padding-block: var(--space-1); }
  #libbody .upl { background: rgb(var(--color-accent)); border-color: rgb(var(--color-accent)); box-shadow: var(--shadow-accent); }
  #libbody .upl :is(i, b, small) { color: rgb(var(--color-accent-fg)); }
  #libbody .qhost { position: relative; }
  #libbody .qadd { position: absolute; right: var(--space-1); bottom: var(--space-1); z-index: 2; width: var(--h-sm); height: var(--h-sm); display: grid; place-items: center; border-radius: var(--radius-pill);
    background: rgb(var(--color-accent)); color: rgb(var(--color-accent-fg)); box-shadow: var(--shadow-accent); font-size: var(--text-lg); line-height: 1; cursor: pointer; }
  #libbody .qhost:not(:hover, :focus-within) > .qadd { display: none; }
  #wf-more .wf-sec { padding: var(--space-2) var(--space-2) var(--space-050); font-size: var(--text-2xs); font-weight: 700; text-transform: uppercase; letter-spacing: .05em; color: rgb(var(--color-fg-subtle)); }
  #wf-more hr { display: none; }
  #insp .isec.sec-off { display: none; }
  #insp .isecbar button[data-secgo].on:not(.tabon) { color: rgb(var(--color-fg-subtle)); background: transparent; border-color: rgb(var(--color-line)); }
  #insp .isecbar button[data-secgo].tabon { color: var(--color-selected-fg); background: var(--color-selected-bg); border-color: var(--color-selected-line); font-weight: 700; }
  `;
  document.head.appendChild(css);

  body.addEventListener('click', e => { const p = e.target.closest(HELP); if (p) p.classList.toggle('is-full'); });
  // hàng danh mục: lăn chuột để cuộn ngang, mờ mép phải khi còn mục
  const fade = c => c.classList.toggle('is-more', c.scrollLeft + c.clientWidth < c.scrollWidth - 2);
  body.addEventListener('wheel', e => {
    const c = e.target.closest('.chips'); if (!c || c.scrollWidth <= c.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault(); c.scrollLeft += e.deltaY; fade(c);
  }, { passive: false });
  body.addEventListener('scroll', e => { if (e.target.classList?.contains('chips')) fade(e.target); }, true);
  // ---------- nút + khi rê vào một mục thư viện: chèn / áp ngay (thẻ mẫu đã có "Dùng mẫu") ----------
  const QUICK = new Set(['text', 'sticker', 'fx', 'shape', 'trans', 'filter']);
  body.addEventListener('mouseover', e => {
    const it = window.libItemOf?.(e.target); if (!it || !QUICK.has(it[0])) return;
    const el = it[2]; if (el.querySelector(':scope > .qadd')) return;
    el.classList.add('qhost');
    el.insertAdjacentHTML('beforeend', '<span class="qadd" role="button" title="Chèn / áp ngay" aria-label="Chèn / áp ngay">+</span>');
  });
  body.addEventListener('click', e => {
    const q = e.target.closest('.qadd'); if (!q) return;
    const it = window.libItemOf?.(q.parentElement); if (!it) return;
    e.preventDefault(); e.stopPropagation(); window.libAct?.(it[0], it[1]);
  }, true);

  // ---------- menu ⋯ chia nhóm ----------
  const MENU = [['Dự án', ['.selwrap', '[data-wf="longform"]', '#app-reveal']], ['Giao diện', ['#fitall', '[data-wf="layout"]', '.th-row']],
    ['Cài đặt', ['#eng-btn', '#bk-sw', '#setup-btn', '[data-wf="settings"]']], ['Trợ giúp', ['[data-wf="cmdk"]', '#keys-btn', '#tour-btn']]];
  function groupMenu() {
    const more = document.querySelector('#wf-more'); if (!more) return;
    more.querySelectorAll('.wf-sec').forEach(x => x.remove());
    const ver = more.querySelector('.wf-ver');
    for (const [name, sels] of MENU) {
      const els = sels.map(q => more.querySelector(`:scope > ${q}`) || more.querySelector(q)?.closest('#wf-more > *')).filter(el => el && !el.hidden);
      if (!els.length) continue;
      const h = document.createElement('div'); h.className = 'wf-sec'; h.textContent = name;
      for (const el of [h, ...els]) more.insertBefore(el, ver);
    }
    if (ver) more.appendChild(ver);
  }
  document.querySelector('#wf-morebtn')?.addEventListener('click', () => requestAnimationFrame(groupMenu));

  // ---------- Thuộc tính: dải mục thành tab, mỗi lần một mục ----------
  const insp = document.querySelector('#insp');
  let tab = '';
  function tabs() {
    const chips = [...(insp?.querySelectorAll('.isecbar [data-secgo]') || [])];
    if (chips.length < 2) return;
    const keys = chips.map(b => b.dataset.secgo);
    if (!keys.includes(tab)) tab = keys[0];
    insp.querySelectorAll('.isec[data-sec]').forEach(s => s.classList.toggle('sec-off', keys.includes(s.dataset.sec) && s.dataset.sec !== tab));
    chips.forEach(b => b.classList.toggle('tabon', b.dataset.secgo === tab));
  }
  insp?.addEventListener('click', e => { const b = e.target.closest('.isecbar [data-secgo]'); if (b) { tab = b.dataset.secgo; tabs(); } }, true);
  if (insp) new MutationObserver(tabs).observe(insp, { childList: true, subtree: true });
  if (typeof window.openSect === 'function') { const open = window.openSect; window.openSect = k => { tab = k; open(k); tabs(); }; } // nhảy tới mục từ timeline

  let raf = 0;
  new MutationObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => body.querySelectorAll('.chips').forEach(fade)); })
    .observe(body, { childList: true, subtree: true });
})();
