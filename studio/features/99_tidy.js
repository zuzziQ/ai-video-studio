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
  let raf = 0;
  new MutationObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => body.querySelectorAll('.chips').forEach(fade)); })
    .observe(body, { childList: true, subtree: true });
})();
