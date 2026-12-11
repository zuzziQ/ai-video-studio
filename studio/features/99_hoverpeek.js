// M391: rê chuột (hoặc focus) vào một mục thư viện → khung xem trước chính phát lặp mục đó tại playhead, trên video
// đang dựng: mẫu, đồ hoạ, chữ, kiểu phụ đề, sticker, hình khối, bộ lọc, media / b-roll, hoạt ảnh của lớp đang chọn.
// Cùng cơ chế TL TẠM của M202 (79_transpeek.js, lo chuyển cảnh; 81_fxtrack.js lo hiệu ứng khung): bản sao timeline →
// win.init, timeline thật không đổi (không pushUndo, không tự lưu). Rời ô, bấm hay kéo là dựng lại từ timeline thật.
'use strict';
(() => {
  const S = window.Studio;
  if (!S?.previewTL) return;
  const clone = o => JSON.parse(JSON.stringify(o));
  const r2 = v => Math.round(v * 100) / 100;
  const SEL = ['[data-tpl]', '[data-fx]', '[data-tp]', '[data-cs]', '[data-st]', '[data-shadd]', '[data-flt]', '.mcell[data-m]', '.mcell[data-k]', '#abpanel .abcell', '#insp [data-anx]']
    .map(s => (s.startsWith('#') ? s : '#libbody ' + s)).join(', ');

  // đoạn phát lặp: len giây từ playhead, lùi lại nếu sát cuối video
  const span = len => { const total = S.TL.duration || 0, a = Math.max(0, Math.min(S.T, total - len)); return { a, b: Math.min(total, a + len) }; };
  const withScene = (make, len) => {
    const sp = span(len), tl = clone(S.TL), s = make(sp.a);
    if (!s) return null;
    s.t1 = r2(Math.min(tl.duration, s.t1));
    (tl.scenes = tl.scenes || []).push(s);
    return { tl, sp };
  };
  const mediaScene = (media, video) => withScene(t => ({ type: 'photo', t0: r2(t), t1: r2(t + 3), mode: 'full', media: video ? { ...media, t0: r2(t) } : media }), 3);
  // đường tới một object trong timeline, để sửa đúng chỗ đó trên bản sao
  function pathOf(root, obj, path = []) {
    if (root === obj) return path;
    if (!root || typeof root !== 'object') return null;
    for (const k of Object.keys(root)) { const p = pathOf(root[k], obj, [...path, k]); if (p) return p; }
    return null;
  }

  // mỗi loại trả { tl, sp } (có thể async) hoặc null khi không xem thử được
  async function build(el) {
    const d = el.dataset;
    if (d.tpl) {
      const tpl = (TEMPLATES || []).find(x => x.id === d.tpl);
      if (!tpl || typeof S.win.applyTemplate !== 'function') return null;
      const tl = clone(S.TL);
      S.win.applyTemplate(tl, clone(tpl), clone(S.CAP), tl.title || '');
      const total = tl.duration || 0, a = Math.max(0, Math.min(tpl.preview?.from ?? 0, total - 1));
      return { tl, sp: { a, b: Math.min(total, tpl.preview?.to ?? a + 6) } };
    }
    if (d.fx) {
      const [i, j] = d.fx.split(':').map(Number), it = packs()[i]?.items[j];
      if (!it) return null;
      const s = await fillDemoMedia(clone(it.make(r2(S.T))));
      const t0 = s.t0 ?? S.T, len = Math.min(8, Math.max(1, (s.t1 ?? t0 + 3) - t0)), sp = span(len), tl = clone(S.TL);
      Object.assign(s, { t0: r2(t0), t1: r2(Math.min(tl.duration, s.t1 ?? t0 + len)) });
      (tl.scenes = tl.scenes || []).push(s);
      return { tl, sp: Math.abs(sp.a - t0) < .01 ? sp : { a: t0, b: Math.min(tl.duration, t0 + len) } };
    }
    if (d.tp != null) {
      const p = TEXT_PRESETS[+d.tp];
      return p && withScene(t => ({ type: 'text', t0: r2(t), t1: r2(t + 2), added: true, lines: [{ text: p.text, t: r2(t), y: DH > DW ? 640 : 360, ...(DH > DW ? {} : { x: 640 }), ...p.p }] }), 2);
    }
    if (d.cs != null) { const tl = clone(S.TL); tl.caption_style = d.cs || undefined; return { tl, sp: span(4) }; }
    if (d.st) return withScene(t => ({ type: 'emoji_pop', t0: r2(t), t1: r2(t + 1.6), src: d.st, x: DW / 2, y: DH > DW ? 900 : 420, size: 160 }), 1.6);
    if (d.shadd) {
      const s0 = S.shapeScene?.(d.shadd);
      return s0 ? withScene(t => ({ ...s0, t0: r2(t), t1: r2(t + 2) }), 2) : null;
    }
    if (d.flt != null) {
      const k = S.sel?.kind === 'clip' ? clipLayout()[S.sel.idx] : clipAtT(S.T);
      if (!k) return null;
      const tl = clone(S.TL), c = tl.clips[k.i];
      c.filter = { ...(c.filter || {}), preset: d.flt || undefined };
      const a = Math.max(k.t0, Math.min(S.T, k.t1 - 1));
      return { tl, sp: { a, b: Math.min(k.t1, a + 2) } };
    }
    if (d.m != null) {
      const m = MEDIA[+d.m];
      return m && m.kind !== 'audio' ? mediaScene(m.kind === 'video' ? m.seq : m.path, m.kind === 'video') : null;
    }
    if (d.k != null) { // Kho: chỉ mục đã đưa vào dự án mới có khung hình; mục chưa dùng không tách chỉ vì rê chuột
      const it = KHOM?.items?.[+d.k], m = it?.used && MEDIA.find(x => x.path === it.used);
      return m && m.kind !== 'audio' ? mediaScene(m.kind === 'video' ? m.seq : m.path, m.kind === 'video') : null;
    }
    if (d.abi != null) { // kho ảnh online: ảnh bìa của kết quả (chưa tải về máy)
      const img = el.querySelector('.th')?.dataset.thumb;
      return img ? mediaScene(img, false) : null;
    }
    if (d.anx) {
      const obj = window.CanvasCmds?.animCan(S.sel) ? S.sel.obj : null, path = obj && pathOf(S.TL, obj);
      if (!path) return null;
      const tl = clone(S.TL), o = path.reduce((x, k) => x[k], tl);
      CanvasCmds.animSet(o, d.anx, d.v);
      const total = tl.duration || 0, t0 = o.t0 ?? o.t ?? S.T, t1 = o.t1 ?? t0 + 3;
      return { tl, sp: { a: Math.max(0, t0), b: Math.min(total, Math.max(t0 + 1, Math.min(t1, t0 + 4))) } };
    }
    return null;
  }

  let P = null, wait = 0, out = 0, gen = 0;
  const can = () => S.TL && !S.playing && !S.dragging && !S.review?.active && !S.transPeek?.active && S.win?.init && S.win?.renderFrame;
  function tag(on) {
    let el = document.querySelector('#stagebox .tp-tag'); // nhãn dùng chung với 79_transpeek.js
    if (!el && on) { el = document.createElement('div'); el.className = 'tp-tag'; el.setAttribute('aria-live', 'polite'); document.querySelector('#stagebox')?.appendChild(el); }
    if (el) { el.textContent = on ? 'Xem thử' : ''; el.hidden = !on; }
  }
  async function start(btn) {
    if (P?.btn === btn) return;
    stop(false);
    if (!btn.isConnected || !can()) return;
    const my = ++gen; P = { btn };
    try {
      const p = await build(btn);
      if (my !== gen) return;
      if (!p) { P = null; S.redraw(); return; }
      tag(true);
      await S.win.init(S.previewTL(p.tl));
      if (my !== gen) return;
      const t0 = performance.now(), len = Math.max(.1, p.sp.b - p.sp.a);
      let last = -1; // chỉ dựng khi sang hình mới (30 hình/giây): dựng dày hơn thì khung nháy
      const loop = async () => {
        if (my !== gen) return;
        if (!can() || !btn.isConnected) return stop();
        const f = Math.floor((((performance.now() - t0) / 1000) % len) * 30);
        if (f !== last) { last = f; try { await S.win.renderFrame(p.sp.a + f / 30); } catch (e) { console.error(e); } }
        if (my === gen) setTimeout(loop, 16);
      };
      loop();
    } catch (e) { console.error(e); if (my === gen) stop(); }
  }
  function stop(redraw = true) {
    clearTimeout(wait); clearTimeout(out);
    if (!P) return;
    P = null; gen++; tag(false);
    if (redraw) S.redraw();
  }
  const enter = btn => { clearTimeout(wait); clearTimeout(out); if (P?.btn !== btn) wait = setTimeout(() => start(btn), 200); };
  const leave = (btn, to) => { if (to && btn.contains(to)) return; clearTimeout(wait); if (P?.btn === btn) out = setTimeout(stop, 350); }; // chờ một nhịp: lướt sang ô kế thì đổi thẳng, không nháy về video thật
  document.addEventListener('mouseover', e => { const b = e.target.closest?.(SEL); if (b) enter(b); });
  document.addEventListener('mouseout', e => { const b = e.target.closest?.(SEL); if (b) leave(b, e.relatedTarget); });
  document.addEventListener('focusin', e => { const b = e.target.closest?.(SEL); if (b) enter(b); });
  document.addEventListener('focusout', e => { const b = e.target.closest?.(SEL); if (b) leave(b, e.relatedTarget); });
  // bấm = chèn / áp thật, kéo = thả vào khung: dựng lại từ timeline thật trước
  document.addEventListener('click', () => stop(), true);
  document.addEventListener('dragstart', () => stop(), true);
  S.hoverPeek = { get active() { return !!P; }, stop };
})();
