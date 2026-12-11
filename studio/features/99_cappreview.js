// M398: kiểu phụ đề có ô xem trước TĨNH (một khung hình, không chạy: chạy làm giật). Engine tự vẽ một câu mẫu (CAPTION_STYLES trong
// khung xem), chép nét chữ đã tính sang ô nhỏ; lấy khung lúc chữ đã hiện đủ và từ sau đang được nhấn, mọi ô cùng nền để so được.
'use strict';
(() => {
  const body = document.querySelector('#libbody'), frame = document.querySelector('#frame');
  if (!body || !frame || !window.IntersectionObserver) return;
  const css = document.createElement('style');
  css.textContent = `
  #libbody .cslist:has(.cspv) { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-1); }
  #libbody .cslist button:has(> .cspv) { align-items: stretch; height: auto; padding: var(--space-050); min-width: 0; }
  #libbody .cspv { flex: 1; height: 32px; min-width: 0; overflow: hidden; display: flex; align-items: center; justify-content: center; border-radius: var(--radius-xs); background: rgb(var(--color-line-control)); white-space: nowrap; }
  #libbody .cspv > span { flex: none; }
  #libbody .cslist button:has(> .cspv) .cn { display: none; }
  #libbody .csg > summary { text-transform: none; letter-spacing: 0; margin: 0; min-height: var(--h-sm); white-space: nowrap; overflow: hidden; }
  #libbody :is(.stgrid button, .stgrid button:hover, .elico button) { background: rgb(var(--color-surface-muted)); }
  #libbody .txgrid .tx, #libbody .txgrid .tx:hover { background: rgb(var(--color-line-control)); }
  #libbody .txgrid .tx small { color: rgb(var(--color-white)); }
  `;
  document.head.appendChild(css);

  const WORDS = ['Chữ', 'mẫu'].map((w, i) => ({ w, s: i * .6, e: (i + 1) * .6 }));
  const AT = 1.05; // đã hiện đủ hai từ, đang đọc từ thứ hai
  const PROPS = ['font-family', 'font-size', 'font-weight', 'font-style', 'color', 'background-color', 'background-image', 'background-clip', '-webkit-text-fill-color', 'text-shadow',
    '-webkit-text-stroke', 'paint-order', 'letter-spacing', 'text-transform', 'text-decoration', 'padding', 'border-radius', 'border', 'box-shadow', 'filter', 'line-height', 'margin-left', 'margin-right', 'opacity'];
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
      host.innerHTML = fn({ t0: 0, t1: 3, words: WORDS.map(x => ({ ...x })) }, AT);
      loadFonts(W.document);
      const root = host.firstElementChild;
      if (root) { out = copy(root, W); if (out) { out.style.padding = out.style.margin = '0'; out.style.opacity = '1'; } }
    } catch { out = null; } finally { host.remove(); }
    cache.set(name, out);
    return out;
  }

  // Dựng dần lúc máy rảnh, mỗi lượt vài ô: mở nhóm / cuộn không bị khựng
  const queue = [], idle = window.requestIdleCallback || (f => setTimeout(() => f({ timeRemaining: () => 8 }), 16));
  let working = false;
  function work(deadline) {
    do { try { queue.shift()?.(); } catch { /* một kiểu lỗi không chặn các kiểu khác */ } } while (queue.length && deadline.timeRemaining() > 8);
    if (queue.length) idle(work, { timeout: 500 }); else working = false;
  }
  const later = job => { queue.push(job); if (!working) { working = true; idle(work, { timeout: 500 }); } };

  // Ô trống đúng cỡ được đặt ngay khi danh sách vẽ (trước lần paint), nên tên kiểu không loé lên rồi mới đổi thành ảnh
  function paint(box) {
    const b = box.parentElement; if (!b || box.firstChild) return;
    const node = render(b.dataset.cs); if (!node) return box.remove(); // không dựng được: hiện tên như cũ
    const el = node.cloneNode(true); box.appendChild(el);
    if (!box.clientWidth) return;
    const z = Math.min(.55, (box.clientWidth - 6) / (el.offsetWidth || 1), (box.clientHeight - 4) / (el.offsetHeight || 1));
    el.style.zoom = String(z > 0 ? z : .4);
  }
  const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); later(() => paint(e.target)); } }, { root: body, rootMargin: '120px' });
  function watch() {
    const fresh = [];
    for (const b of body.querySelectorAll('.cslist button[data-cs]')) {
      if (!b.dataset.cs || b.dataset.cs === 'none' || b.querySelector(':scope > .cspv')) continue;
      const box = document.createElement('span'); box.className = 'cspv'; box.setAttribute('aria-hidden', 'true');
      b.setAttribute('aria-label', b.title); b.prepend(box); fresh.push(box);
    }
    // đã dựng rồi (mở lại menu): vẽ ngay; chưa có: đợi ô vào tầm nhìn, dựng lúc rảnh
    for (const box of fresh) if (cache.has(box.parentElement.dataset.cs) && box.clientWidth) paint(box); else io.observe(box);
  }
  new MutationObserver(ms => { if (ms.some(m => !m.target.closest?.('.cspv'))) watch(); }).observe(body, { childList: true, subtree: true });
  watch();
})();
