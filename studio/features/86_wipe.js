// S42 M271: mục "Xoá chữ / logo" đầu phần Nâng cao của tab Màu (panel nướng 86_bake.js) — xoá vùng cố định chỗ (logo góc, giờ quay,
// thanh app, phụ đề in sẵn đứng yên) trên video của mình bằng ffmpeg delogo / làm mờ, không cần cài thêm (C54, docs/plans/S42-xoa-chu-cung.md).
// Lõi: engine/bake.js (ops.wipe, wipePx, trialClip). Nướng qua job `bake` như mọi hiệu chỉnh: không thêm route, không sửa queue.
//   Vẽ vùng: kéo trên ảnh khung gốc tại playhead (tối đa BK.WIPE_MAX vùng); mỗi vùng: Từ đây / Đến đây (giây nguồn) hoặc cả clip, xoá.
//   Thử 3 giây: nướng ~3 s quanh playhead thành chuỗi riêng (hash riêng trong .studio/bake/), phát lặp trong panel, giữ nút để xem gốc.
//   Áp cho cả clip: Studio.bake.run(idx) — engine đọc chuỗi nướng khi xong, trước đó đọc chuỗi gốc (logo còn hiện).
// Lần đầu dùng: tích xác nhận có quyền chỉnh video (localStorage avs.wipeOk; không có chế độ hàng loạt / tự lái, ROADMAP mục 6).
// Studio.bakeWipe(c) → HTML của mục (86_bake.js gọi khi vẽ panel). M272: S.wipeAuto(c) (94_wipe.js, Tự tìm chữ bằng videowipe) chèn
// vào mục này; S.wipePlay(t) cho 94_wipe phát thử kết quả bằng cùng trình phát; clip.bake.wipe.vw / .auto được giữ khi bỏ hết vùng vẽ tay.
'use strict';
(() => {
  const S = window.Studio, BK = window.BakeCore;
  if (!S || !BK || !BK.wipeBox) return;
  const { esc, sect } = S;
  const css = document.createElement('style');
  css.textContent = `#wpsect .wpframe { position:relative; margin:var(--space-2) auto; max-width:100%; background:rgb(var(--color-surface-muted)); border-radius:var(--radius-sm);
  overflow:hidden; cursor:crosshair; touch-action:none; user-select:none; }
#wpsect .wpframe img { display:block; width:100%; height:auto; pointer-events:none; }
#wpsect .wpbox { position:absolute; border:1px solid rgb(var(--color-accent-text)); background:rgb(var(--color-accent-soft) / .28); box-sizing:border-box; pointer-events:none; }
#wpsect .wpbox b { position:absolute; left:0; top:0; padding:0 var(--space-1); font-size:var(--text-xs); background:rgb(var(--color-accent-text)); color:rgb(var(--color-bg)); }
#wpsect .wpbox.draft { border-style:dashed; }
#wpsect .wprow { display:flex; gap:var(--space-2); align-items:center; flex-wrap:wrap; margin:var(--space-1) 0; font-size:var(--text-xs); }
#wpsect .wprow .grow { flex:1; min-width:0; color:rgb(var(--color-fg-muted)); }
#wpsect .wpstat { font-size:var(--text-xs); color:rgb(var(--color-fg-muted)); }
#wpsect .wpstat.err { color:rgb(var(--color-danger-text)); }
#wpsect button.on { background:rgb(var(--color-accent-soft) / .24); border-color:rgb(var(--color-accent-text) / .5); }`;
  document.head.appendChild(css);

  const OK_KEY = 'avs.wipeOk';
  const okd = () => { try { return localStorage.getItem(OK_KEY) === '1'; } catch { return false; } };
  const fps = () => S.TL?.fps || 30;
  const cur = () => (S.sel?.kind === 'clip' ? S.sel : null);
  const r2 = v => Math.round(v * 100) / 100;
  const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
  let trial = null; // { idx, hash, state, step, progress, error, seq, n0, n1, fps, id }
  let player = 0, showOrig = false;

  // giây nguồn tại playhead (playhead ngoài clip → giữa clip)
  function srcNow(c) {
    try {
      const k = clipLayout()[c.idx]; if (!k) return +c.obj.in || 0;
      const t = S.T >= k.t0 && S.T < k.t1 ? S.T : (k.t0 + k.t1) / 2;
      return srcAt(k, t);
    } catch { return +c.obj.in || 0; }
  }
  // S.purl: dự án mở ở tab riêng dùng /p/<mã>/ thay /project/
  const frameAt = (seq, n) => (S.purl ? S.purl('') : '/project/') + seq.replace(/%0(\d)d/, (_, w) => String(n).padStart(+w, '0'));
  const boxes = o => o.bake?.wipe?.boxes || [];

  function boxRow(bx, i, o) {
    const span = bx.t0 != null ? `${fmt(bx.t0)}–${fmt(bx.t1)}` : 'cả clip';
    return `<div class="wprow"><b>${i + 1}</b><span class="grow">${span}</span>
      <button data-wpact="from" data-i="${i}" title="Vùng bắt đầu ở giây nguồn tại playhead">Từ đây</button>
      <button data-wpact="to" data-i="${i}" title="Vùng kết thúc ở giây nguồn tại playhead">Đến đây</button>
      ${bx.t0 != null ? `<button data-wpact="all" data-i="${i}" title="Xoá vùng suốt cả clip"><i class="ti ti-arrows-horizontal"></i></button>` : ''}
      <button data-wpact="rm" data-i="${i}" title="Bỏ vùng này"><i class="ti ti-x"></i></button></div>`;
  }
  function trialHtml(c) {
    if (!trial || trial.idx !== c.idx) return '';
    if (trial.state === 'ready') return `<div class="wprow"><span class="grow">Đang phát thử ${fmt((trial.n0 - 1) / trial.fps)}–${fmt(trial.n1 / trial.fps)}</span>
      <button data-wpact="orig" title="Giữ để xem khung gốc">Giữ xem gốc</button><button data-wpact="stop" title="Dừng xem thử"><i class="ti ti-player-stop"></i></button></div>`;
    if (trial.state === 'error') return `<div class="wpstat err"><i class="ti ti-alert-triangle"></i> ${esc(trial.error || 'Thử lỗi')}</div>`;
    return `<div class="wprow wpstat"><i class="ti ti-loader-2 spin"></i><span class="grow">${esc(trial.step || 'Đang thử 3 giây…')}</span>
      <button data-wpact="cancel" title="Huỷ thử"><i class="ti ti-x"></i></button></div>`;
  }
  function html(c) {
    const o = c.obj, w = o.bake?.wipe, list = boxes(o), mode = w?.mode || 'delogo', st = BK.state(o, fps());
    if (!okd()) return `<div id="wpsect"><div class="help">Xoá logo cũ, giờ quay, phụ đề in sẵn đứng yên trên video <b>của bạn</b>.
      ${S.tip('Dùng cho video bạn có quyền chỉnh, ví dụ xoá phụ đề gốc trước khi đặt phụ đề mới. Không dùng để xoá dấu bản quyền của người khác.')}</div>
      <label class="wprow"><input type="checkbox" data-wpok> Tôi có quyền chỉnh video này</label></div>`;
    const modes = BK.WIPE_MODES.map(m => `<button data-wpmode="${m}" class="${mode === m ? 'on' : ''}">${esc(BK.WIPE_MODES_VI[m])}</button>`).join('');
    return `<div id="wpsect"><div class="wprow">${modes}${S.tip('Xoá: lấp vùng bằng màu viền quanh, hợp với logo, chữ trên nền mờ hoặc đơn giản. Xoá + làm mịn: thêm lớp mịn nhẹ, dùng khi nền có vân (gỗ, vải) bị sọc. Làm mờ: chỉ che cho không đọc được, vùng thấy rõ là mờ.')}</div>
      ${S.wipeAuto ? S.wipeAuto(c) : ''}
      <div class="wpframe" data-wpframe><img alt="Khung gốc tại playhead, kéo để vẽ vùng cần xoá" data-wpimg></div>
      <div class="help">${list.length ? `${list.length}/${BK.WIPE_MAX} vùng.` : 'Kéo trên khung để vẽ vùng cần xoá.'} ${S.tip('Khung là hình gốc tại playhead. Vùng nên rộng hơn chữ một chút. Mỗi vùng có thể chỉ áp một đoạn: đưa playhead tới rồi bấm Từ đây / Đến đây.')}</div>
      ${list.map((bx, i) => boxRow(bx, i, o)).join('')}
      ${trialHtml(c)}
      <div class="wprow"><button data-wpact="trial" ${list.length ? '' : 'disabled'} title="Xử lý khoảng 3 giây quanh playhead rồi phát thử"><i class="ti ti-player-play"></i> Thử 3 giây</button>
        <button data-wpact="apply" ${list.length && st === 'stale' ? '' : 'disabled'} title="Xử lý cả đoạn clip (chạy nền)"><i class="ti ti-wand"></i> ${st === 'ready' ? 'Đã áp cho cả clip' : 'Áp cho cả clip'}</button>
        ${list.length ? '<button data-wpact="clear" title="Bỏ mọi vùng"><i class="ti ti-trash"></i></button>' : ''}</div></div>`;
  }
  S.bakeWipe = c => (typeof c.obj.src === 'string' ? '' : sect('Xoá chữ / logo', html(c), 'ti-eraser'));

  // ---------- vẽ khung + vùng (sau khi panel vẽ xong) ----------
  function place(el, bx) { Object.assign(el.style, { left: bx.x + '%', top: bx.y + '%', width: bx.w + '%', height: bx.h + '%' }); }
  function paintFrame() {
    const c = cur(), fr = document.querySelector('#wpsect [data-wpframe]'); if (!c || !fr) return;
    const im = fr.querySelector('img');
    const k = (() => { try { return clipLayout()[c.idx]; } catch { return null; } })();
    const want = k ? clipFrameUrl({ ...c.obj, bake: undefined }, srcNow(c)) : '';
    if (!trial || trial.idx !== c.idx || trial.state !== 'ready') { stopPlay(); if (want && im.getAttribute('src') !== want) im.src = want; }
    // khung dọc cao: giới hạn cao ~220px bằng cách co bề rộng theo tỉ lệ ảnh
    im.onload = () => { const ar = im.naturalWidth / im.naturalHeight || 1; fr.style.width = Math.min(fr.parentNode.clientWidth, 220 * ar) + 'px'; };
    fr.querySelectorAll('.wpbox').forEach(x => x.remove());
    boxes(c.obj).forEach((bx, i) => { const d = document.createElement('div'); d.className = 'wpbox'; d.innerHTML = `<b>${i + 1}</b>`; place(d, BK.wipeBox(bx) || bx); fr.appendChild(d); });
    if (trial?.idx === c.idx && trial.state === 'ready') startPlay(im);
  }
  new MutationObserver(() => { const fr = document.querySelector('#wpsect [data-wpframe]'); if (fr && !fr.dataset.wpd) { fr.dataset.wpd = '1'; paintFrame(); } })
    .observe(document.body, { childList: true, subtree: true });

  const locked = o => { if (!o.locked) return false; S.toast('Mục đang khoá · ⌥⇧L để mở khoá'); return true; };
  function setBoxes(o, list, mode) {
    o.bake = { ...(o.bake || {}) };
    if (!list.length && !o.bake.wipe?.vw && !o.bake.wipe?.auto) { delete o.bake.wipe; if (!BK.ops(o.bake) && !o.bake.seq) delete o.bake; return; }
    o.bake.wipe = { ...(o.bake.wipe || {}), mode: mode || o.bake.wipe?.mode || 'delogo', boxes: list };
  }
  function edit(fn) { const c = cur(); if (!c || locked(c.obj)) return; S.pushUndo(); fn(c.obj, c); trial = null; S.changed(true); }

  let drag = null;
  document.addEventListener('pointerdown', e => {
    const fr = e.target.closest?.('#wpsect [data-wpframe]'), c = cur(); if (!fr || !c || e.button) return;
    if (boxes(c.obj).length >= BK.WIPE_MAX) return S.toast(`Tối đa ${BK.WIPE_MAX} vùng`);
    const r = fr.getBoundingClientRect(), pt = ev => ({ x: Math.min(100, Math.max(0, (ev.clientX - r.left) / r.width * 100)), y: Math.min(100, Math.max(0, (ev.clientY - r.top) / r.height * 100)) });
    const el = document.createElement('div'); el.className = 'wpbox draft'; fr.appendChild(el);
    drag = { fr, el, a: pt(e), pt, b: pt(e) };
    fr.setPointerCapture(e.pointerId); e.preventDefault();
  });
  document.addEventListener('pointermove', e => {
    if (!drag) return;
    drag.b = drag.pt(e);
    const { a, b } = drag; place(drag.el, { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
  });
  document.addEventListener('pointerup', () => {
    if (!drag) return;
    const { a, b, el } = drag; drag = null; el.remove();
    const bx = { x: r2(Math.min(a.x, b.x)), y: r2(Math.min(a.y, b.y)), w: r2(Math.abs(a.x - b.x)), h: r2(Math.abs(a.y - b.y)) };
    if (bx.w < 1 || bx.h < 0.5) return; // bấm nhầm, không kéo
    edit(o => setBoxes(o, [...boxes(o), bx]));
  });

  document.addEventListener('change', e => {
    if (!e.target.closest?.('#wpsect [data-wpok]')) return;
    if (e.target.checked) { try { localStorage.setItem(OK_KEY, '1'); } catch {} S.changed(true); }
  });
  document.addEventListener('pointerdown', e => { if (e.target.closest?.('#wpsect [data-wpact="orig"]')) { showOrig = true; } });
  document.addEventListener('pointerup', () => { showOrig = false; });
  document.addEventListener('click', async e => {
    if (!e.target.closest?.('#wpsect')) return;
    const c = cur(); if (!c) return;
    const md = e.target.closest('[data-wpmode]')?.dataset.wpmode;
    if (md) return edit(o => { if (boxes(o).length) setBoxes(o, boxes(o), md); else { o.bake = { ...(o.bake || {}), wipe: { mode: md, boxes: [] } }; } });
    const btn = e.target.closest('[data-wpact]'); if (!btn) return;
    const a = btn.dataset.wpact, i = +btn.dataset.i;
    if (a === 'from' || a === 'to' || a === 'all' || a === 'rm') return edit(o => {
      const L = boxes(o).map(x => ({ ...x })), bx = L[i]; if (!bx) return;
      const st = r2(srcNow(c)), cin = +o.in || 0, cout = o.out != null ? +o.out : cin + 3;
      if (a === 'rm') L.splice(i, 1);
      else if (a === 'all') { delete bx.t0; delete bx.t1; }
      else if (a === 'from') { bx.t0 = st; bx.t1 = bx.t1 != null && bx.t1 > st ? bx.t1 : r2(cout); }
      else { bx.t1 = st; bx.t0 = bx.t0 != null && bx.t0 < st ? bx.t0 : r2(cin); }
      setBoxes(o, L);
    });
    if (a === 'clear') return edit(o => setBoxes(o, []));
    if (a === 'apply') return S.bake?.run(c.idx);
    if (a === 'trial') return runTrial(c);
    if (a === 'stop') { trial = null; stopPlay(); return S.changed(true); }
    if (a === 'cancel') { if (trial?.id) await S.api('/api/autopilot/item', { id: trial.id, action: 'cancel' }).catch(() => {}); trial = null; return S.changed(true); }
  });

  // ---------- thử 3 giây ----------
  const repaint = () => { const c = cur(); if (c) S.changed(true); };
  async function runTrial(c) {
    const tc = BK.trialClip(c.obj, srcNow(c), 3), sp = tc && BK.spec(tc, fps());
    if (!sp) return S.toast('Chưa có vùng nào để thử');
    const pid = S.META?.pid, idx = c.idx;
    trial = { idx, hash: sp.hash, state: 'queued', step: 'Đang xếp việc…', seq: sp.out, n0: sp.n0, n1: sp.n1, fps: sp.fps, src: sp.seq };
    repaint();
    const r = await S.api('/api/bake', { spec: { seq: sp.seq, fps: sp.fps, n0: sp.n0, n1: sp.n1, ops: sp.ops, hash: sp.hash } }).catch(e => ({ error: e.message }));
    const mine = () => trial && trial.hash === sp.hash && S.META?.pid === pid;
    if (!mine()) return;
    if (!r?.ok) { Object.assign(trial, { state: 'error', error: r?.error || 'Chưa xếp được việc' }); return repaint(); }
    if (r.ready) { Object.assign(trial, { state: 'ready', seq: r.ready.seq }); return repaint(); }
    Object.assign(trial, { id: r.item?.id });
    for (let n = 0; n < 300; n++) {
      await new Promise(ok => setTimeout(ok, 800));
      if (!mine()) return;
      const g = await S.api('/api/bake?hash=' + sp.hash).catch(() => null);
      if (g?.ready) { Object.assign(trial, { state: 'ready', seq: g.ready.seq }); return repaint(); }
      const j = g?.job; if (!j) continue;
      const step = j.state === 'queued' ? 'Đang chờ lượt…' : j.step;
      if (step !== trial.step) { trial.step = step; const s = document.querySelector('#wpsect .wpstat .grow'); if (s) s.textContent = step || 'Đang thử…'; }
      if (j.state === 'cancelled') { trial = null; return repaint(); }
      if (j.state === 'error' || j.state === 'done') { Object.assign(trial, { state: 'error', error: j.error || 'Việc xong nhưng không thấy kết quả' }); return repaint(); }
    }
  }
  S.wipePlay = t => { trial = t ? { ...t, state: 'ready' } : null; if (!t) stopPlay(); repaint(); };
  function stopPlay() { clearInterval(player); player = 0; }
  function startPlay(im) {
    stopPlay();
    const t = trial; let n = t.n0;
    const tick = () => {
      if (!im.isConnected || trial !== t) return stopPlay();
      im.src = frameAt(showOrig ? t.src : t.seq, n);
      n = n >= t.n1 ? t.n0 : n + 1;
    };
    tick(); player = setInterval(tick, 1000 / Math.min(30, t.fps || 30));
  }
})();
