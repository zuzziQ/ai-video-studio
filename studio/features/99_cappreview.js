// M398: kiểu phụ đề có ô xem trước như mẫu chữ. Engine tự vẽ một câu mẫu (CAPTION_STYLES trong khung xem), chép nét chữ đã tính
// sang ô nhỏ; chỉ vẽ ô đang thấy (nhóm đang mở).
'use strict';
(() => {
  const body = document.querySelector('#libbody'), frame = document.querySelector('#frame');
  if (!body || !frame || !window.IntersectionObserver) return;
  const css = document.createElement('style');
  css.textContent = `
  #libbody .cslist:has(.cspv) { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-1); }
  #libbody .cslist button:has(> .cspv) { flex-direction: column; align-items: stretch; gap: var(--space-050); height: auto; padding: var(--space-050); min-width: 0; }
  #libbody .cspv { height: 32px; min-width: 0; overflow: hidden; display: flex; align-items: center; justify-content: center; border-radius: var(--radius-xs); background: rgb(var(--stage-card)); white-space: nowrap; }
  #libbody .cspv > span { flex: none; }
  #libbody .cslist button:has(> .cspv) .cn { display: none; }
  #libbody .csg > summary { text-transform: none; letter-spacing: 0; margin: 0; min-height: var(--h-sm); white-space: nowrap; overflow: hidden; }
  `;
  document.head.appendChild(css);

  const WORDS = ['Chữ', 'mẫu'].map((w, i) => ({ w, s: i * .4, e: (i + 1) * .4 }));
  const PROPS = ['font-family', 'font-size', 'font-weight', 'font-style', 'color', 'background-color', 'background-image', 'background-clip', '-webkit-text-fill-color', 'text-shadow',
    '-webkit-text-stroke', 'paint-order', 'letter-spacing', 'text-transform', 'text-decoration', 'padding', 'border-radius', 'border', 'box-shadow', 'filter', 'line-height', 'margin-left', 'margin-right'];
  const cache = new Map(), fonts = new Set();
  function copy(src, W) {
    if (src.nodeType === 3) return document.createTextNode(src.textContent);
    if (src.nodeType !== 1 || /^(STYLE|SCRIPT)$/.test(src.tagName)) return null;
    const cs = W.getComputedStyle(src); if (cs.display === 'none') return null;
    const el = document.createElement('span');
    for (const p of PROPS) el.style.setProperty(p, cs.getPropertyValue(p));
    el.style.display = /flex|grid/.test(cs.display) ? 'inline-flex' : cs.display === 'inline' ? 'inline' : 'inline-block';
    el.style.gap = cs.gap; el.style.flexDirection = cs.flexDirection;
    for (const c of src.childNodes) { const k = copy(c, W); if (k) el.appendChild(k); }
    return el;
  }
  // font của khung xem nạp thêm vào trang Studio (một lần mỗi tờ)
  function loadFonts(doc) {
    for (const l of doc.querySelectorAll('link[rel="stylesheet"][href*="font"]')) if (!fonts.has(l.href)) { fonts.add(l.href); document.head.appendChild(l.cloneNode()); }
  }
  function render(name) {
    if (cache.has(name)) return cache.get(name);
    const W = frame.contentWindow; if (!W?.CAPTION_STYLES) return null;
    // kiểu không có hàm riêng (karaoke theo lớp CSS) dựng như captionHTML mặc định
    const fn = W.CAPTION_STYLES[name] || (() => '<div id="cap" class="' + name.replace(/[^\w-]/g, '') + '">' + WORDS.map((x, i) => '<span class="' + (i === 1 ? 'on' : '') + '">' + x.w + '</span>').join(' ') + '</div>');
    const host = W.document.createElement('div'); host.style.visibility = 'hidden';
    (W.document.querySelector('#stage') || W.document.body).appendChild(host);
    let out = null;
    try {
      host.innerHTML = fn({ t0: 0, t1: 3, words: WORDS.map(x => ({ ...x })) }, 1);
      loadFonts(W.document);
      const root = host.firstElementChild;
      if (root) { out = copy(root, W); if (out) { out.style.padding = '0'; } }
    } catch { out = null; } finally { host.remove(); }
    if (out) cache.set(name, out);
    return out;
  }
  function fill(b) {
    if (b.querySelector(':scope > .cspv')) return;
    const node = render(b.dataset.cs); if (!node) return;
    const box = document.createElement('span'); box.className = 'cspv'; box.setAttribute('aria-hidden', 'true'); box.appendChild(node.cloneNode(true));
    b.prepend(box);
    // co cả mẫu cho vừa ô (không cắt chữ); tên kiểu xem ở tooltip và aria-label
    const el = box.firstChild, z = Math.min(.55, (box.clientWidth - 6) / (el.offsetWidth || 1), (box.clientHeight - 4) / (el.offsetHeight || 1));
    if (z > 0) el.style.zoom = String(z);
    b.setAttribute('aria-label', b.title);
  }
  const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); fill(e.target); } }, { root: body, rootMargin: '120px' });
  const watch = () => body.querySelectorAll('.cslist button[data-cs]').forEach(b => { if (b.dataset.cs && b.dataset.cs !== 'none' && !b.querySelector('.cspv')) io.observe(b); });
  new MutationObserver(watch).observe(body, { childList: true, subtree: true });
  watch();
})();
