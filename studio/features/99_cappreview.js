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
  #libbody .cspv { height: 32px; min-width: 0; overflow: hidden; display: flex; align-items: center; justify-content: center; border-radius: var(--radius-xs); background: rgb(var(--color-surface-muted)); white-space: nowrap; }
  /* nền tối chỉ cho kiểu chữ sáng không viền (trên nền sáng sẽ mất chữ) */
  #libbody .cspv.dk, #libbody .txgrid .tx:not(.lt), #libbody .txgrid .tx:not(.lt):hover { background: rgb(var(--color-line-control)); }
  #libbody .txgrid .tx:not(.lt) small { color: rgb(var(--color-white)); }
  #libbody :is(.stgrid button, .stgrid button:hover, .elico button, .shgrid button) { background: rgb(var(--color-surface-muted)); }
  #libbody .txgrid .tx.lt, #libbody .txgrid .tx.lt:hover { background: rgb(var(--color-surface-muted)); }
  #libbody .txgrid .tx.lt small { color: rgb(var(--color-fg-muted)); }
  #libbody .cspv > span { flex: none; }
  #libbody .cslist button:has(> .cspv) .cn { display: none; }
  #libbody .csg > summary { text-transform: none; letter-spacing: 0; margin: 0; min-height: var(--h-sm); white-space: nowrap; overflow: hidden; }
  `;
  document.head.appendChild(css);

  const WORDS = ['Chữ', 'mẫu'].map((w, i) => ({ w, s: i * .6, e: (i + 1) * .6 }));
  const TIMES = [.05, .15, .3, .5, .65, .75, .95, 1.4];
  const PROPS = ['font-family', 'font-size', 'font-weight', 'font-style', 'color', 'background-color', 'background-image', 'background-clip', '-webkit-text-fill-color', 'text-shadow',
    '-webkit-text-stroke', 'paint-order', 'letter-spacing', 'text-transform', 'text-decoration', 'padding', 'border-radius', 'border', 'box-shadow', 'filter', 'line-height', 'margin-left', 'margin-right', 'opacity', 'transform', 'translate', 'scale', 'rotate', 'clip-path'];
  const cache = new Map(), fonts = new Set(), live = new Set();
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
  function render(name, t) {
    const W = frame.contentWindow; if (!W?.CAPTION_STYLES) return null;
    // kiểu không có hàm riêng (karaoke theo lớp CSS) dựng như captionHTML mặc định
    const fn = W.CAPTION_STYLES[name] || (() => '<div id="cap" class="' + name.replace(/[^\w-]/g, '') + '">' + WORDS.map((x, i) => '<span class="' + (i === (t >= .6 ? 1 : 0) ? 'on' : '') + '">' + x.w + '</span>').join(' ') + '</div>');
    const host = W.document.createElement('div'); host.style.visibility = 'hidden';
    (W.document.querySelector('#stage') || W.document.body).appendChild(host);
    let out = null;
    try {
      host.innerHTML = fn({ t0: 0, t1: 2, words: WORDS.map(x => ({ ...x })) }, t);
      loadFonts(W.document);
      const root = host.firstElementChild;
      if (root) { out = copy(root, W); if (out) { out.style.padding = '0'; out.style.transform = out.style.translate = 'none'; out.style.margin = '0'; } }
    } catch { out = null; } finally { host.remove(); }
    return out;
  }
  const frames = name => {
    if (!cache.has(name)) cache.set(name, TIMES.map(t => render(name, t)).filter(Boolean));
    return cache.get(name);
  };
  // chữ sáng, không viền, không hộp nền → cần nền tối
  const lum = c => { const m = c.match(/[\d.]+/g); return !m || m[3] === '0' ? null : (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / 255; };
  function needsDark(root) {
    let light = false, safe = false;
    for (const el of [root, ...root.querySelectorAll('*')]) {
      const st = el.style; if (parseFloat(st.webkitTextStrokeWidth) >= 1 || (lum(st.backgroundColor) != null) || st.backgroundImage !== 'none' && st.backgroundImage) safe = true;
      if ([...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) { const l = lum(st.color); if (l != null && l > .6) light = true; }
    }
    return light && !safe;
  }
  // đặt một khung vào ô, co cho vừa (tỉ lệ tính một lần theo khung đã hiện đủ)
  function show(box, node, z) { const el = node.cloneNode(true); el.style.zoom = String(z); box.replaceChildren(el); }
  function fill(b) {
    if (b.querySelector(':scope > .cspv')) return;
    const list = frames(b.dataset.cs); if (!list.length) return;
    const full = list[list.length - 1];
    const box = document.createElement('span'); box.className = 'cspv'; box.setAttribute('aria-hidden', 'true');
    box.classList.toggle('dk', needsDark(full));
    b.prepend(box);
    box.appendChild(full.cloneNode(true));
    const el = box.firstChild, z = Math.min(.55, (box.clientWidth - 6) / (el.offsetWidth || 1), (box.clientHeight - 4) / (el.offsetHeight || 1));
    box._z = z > 0 ? z : .4; box._list = list; el.style.zoom = String(box._z);
    b.setAttribute('aria-label', b.title);
    live.add(box); seen.observe(box);
  }
  // chỉ ô đang thấy mới chạy; tắt khi người dùng bật giảm chuyển động
  const shown = new Set(), seen = new IntersectionObserver(es => { for (const e of es) shown[e.isIntersecting ? 'add' : 'delete'](e.target); }, { root: body });
  let tick = 0;
  // chạy kể cả khi hệ điều hành bật giảm chuyển động: ô này để xem hiệu ứng chữ (chủ repo yêu cầu)
  setInterval(() => {
    if (document.hidden || !shown.size) return;
    tick++;
    for (const box of shown) {
      if (!box.isConnected) { shown.delete(box); live.delete(box); continue; }
      const L = box._list, i = tick % (L.length + 3); // dừng vài nhịp ở khung đủ chữ
      show(box, L[Math.min(i, L.length - 1)], box._z);
    }
  }, 180);
  const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); fill(e.target); } }, { root: body, rootMargin: '120px' });
  const light = () => body.querySelectorAll('.txgrid .tx > span').forEach(sp => {
    const cs = getComputedStyle(sp), l = lum(cs.color);
    sp.parentElement.classList.toggle('lt', (l != null && l < .6) || parseFloat(cs.webkitTextStrokeWidth) >= 1 || lum(cs.backgroundColor) != null);
  });
  const watch = () => requestAnimationFrame(light) && body.querySelectorAll('.cslist button[data-cs]').forEach(b => { if (b.dataset.cs && b.dataset.cs !== 'none' && !b.querySelector('.cspv')) io.observe(b); });
  new MutationObserver(ms => { if (ms.some(m => !m.target.closest?.('.cspv'))) watch(); }).observe(body, { childList: true, subtree: true });
  watch();
})();
