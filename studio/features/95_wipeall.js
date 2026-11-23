// S42 M276 (C55): việc "Xoá chữ / logo in sẵn" ở bước Dựng ("Bạn muốn làm gì?", 26_tasks.js). Chủ repo 2026-11-23: thả nhiều video
// của cùng kênh thì chữ kênh / phụ đề in sẵn thường ở cùng chỗ → vẽ vùng một lần trên khung của một video, chọn chế độ, Thử 3 giây,
// rồi bấm Làm: Studio gắn clip.bake.wipe cho mọi clip cùng khổ hình (lõi 95_wipeall.core.js) trong một bước hoàn tác và nướng lần
// lượt từng clip qua job `bake` (Studio.bake.run, 86_bake.js), có tiến độ và Huỷ. Clip khác khổ thì báo, không áp mù.
// Lần đầu tích xác nhận quyền (localStorage avs.wipeOk, chung với 86_wipe.js). Không có trong Tự lái hay làm hàng loạt từ CSV.
// Studio.wipeAll = { html(), run(), state } — 26_tasks.js vẽ html() dưới ô "Xoá chữ / logo" khi được chọn, gọi run() ở bước 'wipe'.
'use strict';
(() => {
  const S = window.Studio, BK = window.BakeCore, C = window.WipeAllCore;
  if (!S || !BK || !C || !BK.wipeBox) return;
  const esc = S.esc;
  const css = document.createElement('style');
  css.textContent = `#wpall { display:flex; flex-direction:column; gap:var(--space-2); padding:var(--space-2); margin:calc(-1 * var(--space-1)) 0 var(--space-1);
  border:1px solid rgb(var(--color-line-strong)); border-top:0; border-radius:0 0 var(--radius-control) var(--radius-control); background:rgb(var(--color-surface)); font-size:var(--text-2xs); }
#wpall .warow { display:flex; gap:var(--space-2); align-items:center; flex-wrap:wrap; }
#wpall .warow .grow { flex:1; min-width:0; color:rgb(var(--color-fg-muted)); overflow-wrap:anywhere; }
#wpall .wafr { position:relative; margin:0 auto; max-width:100%; background:rgb(var(--color-surface-muted)); border-radius:var(--radius-sm); overflow:hidden; cursor:crosshair; touch-action:none; user-select:none; }
#wpall .wafr img { display:block; width:100%; height:auto; pointer-events:none; }
#wpall .wabox { position:absolute; border:1px solid rgb(var(--color-accent-text)); background:rgb(var(--color-accent-soft) / .28); box-sizing:border-box; pointer-events:none; }
#wpall .wabox b { position:absolute; left:0; top:0; padding:0 var(--space-1); font-size:var(--text-2xs); background:rgb(var(--color-accent-text)); color:rgb(var(--color-bg)); }
#wpall .wabox.draft { border-style:dashed; }
#wpall .wast { color:rgb(var(--color-fg-muted)); } #wpall .wast.err { color:rgb(var(--color-warning)); }
#wpall .bar { flex:1; min-width:60px; height:4px; border-radius:var(--radius-pill); background:rgb(var(--color-line)); overflow:hidden; }
#wpall .bar i { display:block; height:100%; width:var(--w, 0%); background:rgb(var(--color-accent-text)); }
#wpall button.on { background:rgb(var(--color-accent-soft) / .24); border-color:rgb(var(--color-accent-text) / .5); }
#wpall select { max-width:100%; font-size:var(--text-2xs); }`;
  document.head.appendChild(css);

  const OK_KEY = 'avs.wipeOk';
  const okd = () => { try { return localStorage.getItem(OK_KEY) === '1'; } catch { return false; } };
  const fps = () => S.TL?.fps || 30;
  const r2 = v => Math.round(v * 100) / 100;
  const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
  const base = () => (S.purl ? S.purl('') : '/project/');
  const frameAt = (seq, n) => base() + seq.replace(/%0(\d)d/, (_, w) => String(n).padStart(+w, '0'));

  // trạng thái theo dự án (không lưu: bộ vùng nằm trong clip.bake.wipe sau khi áp)
  let W = { dir: null };
  const fresh = () => {
    const dir = S.META?.dir || '';
    if (W.dir !== dir) { stopPlay(); W = { dir, mode: 'delogo', boxes: [], ref: null, sizes: {}, trial: null, batch: null }; seed(); }
    return W;
  };
  const clips = () => S.TL?.clips || [];
  const refClip = () => { const s = C.sources(clips()); const r = s.find(x => x.seq === W.ref) || s[0]; if (r) W.ref = r.seq; return r ? { seq: r.seq, idx: r.idxs[0], o: clips()[r.idxs[0]] } : null; };
  // dự án đã có bộ vùng (áp lần trước): nạp lại để sửa tiếp
  function seed() { const o = clips().find(c => C.seqOf(c) && c.bake?.wipe?.boxes?.length); if (o) { W.mode = o.bake.wipe.mode || 'delogo'; W.boxes = o.bake.wipe.boxes.map(b => ({ ...b })); W.ref = C.seqOf(o); } }
  const midSec = o => { const a = +o.in || 0, b = o.out != null ? +o.out : a + 3; return (a + b) / 2; };
  const refFrame = r => { const sp = BK.range({ ...r.o, in: midSec(r.o), out: midSec(r.o) }, fps()); return sp ? frameAt(r.seq, sp.n0) : ''; };

  // cỡ khung gốc của mỗi nguồn: đọc từ ảnh khung đầu (clip.src không ghi width / height)
  function size(seq) {
    if (W.sizes[seq]) return Promise.resolve(W.sizes[seq]);
    return new Promise(ok => {
      const im = new Image(), done = v => { if (v) W.sizes[seq] = v; ok(v || null); };
      im.onload = () => done(im.naturalWidth && im.naturalHeight ? { w: im.naturalWidth, h: im.naturalHeight } : null);
      im.onerror = () => done(null);
      im.src = frameAt(seq, 1);
    });
  }
  const measure = () => Promise.all(C.sources(clips()).map(s => size(s.seq)));
  const redraw = () => S.tasks && typeof panel !== 'undefined' && panel === 'wf-aihelp' && S.ai?.renderBuild?.();
  const planNow = () => { const r = refClip(); return C.plan(clips(), W.sizes, r && W.sizes[r.seq]); };

  function summary() {
    const r = refClip(); if (!r) return 'Dự án chưa có clip video.';
    const ref = W.sizes[r.seq]; if (!ref) return 'Đang đọc cỡ khung…';
    const p = planNow(), sk = C.skipText(p.skip);
    return `Áp cho <b>${p.apply.length}</b> clip khổ ${C.sizeText(ref)}${sk ? ` · bỏ qua ${esc(sk)}` : ''}`;
  }
  function batchHtml() {
    const b = W.batch; if (!b) return '';
    if (b.done) return `<div class="wast ${b.bad ? 'err' : ''}"><i class="ti ${b.bad ? 'ti-alert-triangle' : 'ti-circle-check'}"></i> ${esc(b.text)}</div>`;
    const j = b.idx != null ? S.bake?.job?.(b.idx) : null, pr = Math.round((j?.progress || 0) * 100);
    return `<div class="warow wast"><i class="ti ti-loader-2 spin"></i><span class="grow" data-wa-prog>Clip ${b.i}/${b.n} · ${esc(j?.state === 'queued' ? 'Đang chờ lượt…' : j?.step || 'Đang xử lý…')}</span>
      <span class="bar" style="--w:${pr}%"><i></i></span><!-- design-token-ok: % tiến độ --><button data-wa="stop" title="Huỷ việc đang chạy, bỏ các clip còn lại"><i class="ti ti-x"></i> Huỷ</button></div>`;
  }
  function trialHtml() {
    const t = W.trial; if (!t) return '';
    if (t.state === 'ready') return `<div class="warow"><span class="grow">Đang phát thử ${fmt((t.n0 - 1) / t.fps)}–${fmt(t.n1 / t.fps)}</span>
      <button data-wa="orig" title="Giữ để xem khung gốc">Giữ xem gốc</button><button data-wa="tstop" title="Dừng xem thử"><i class="ti ti-player-stop"></i></button></div>`;
    if (t.state === 'error') return `<div class="wast err"><i class="ti ti-alert-triangle"></i> ${esc(t.error || 'Thử lỗi')}</div>`;
    return `<div class="warow wast"><i class="ti ti-loader-2 spin"></i><span class="grow">${esc(t.step || 'Đang thử 3 giây…')}</span><button data-wa="tcancel" title="Huỷ thử"><i class="ti ti-x"></i></button></div>`;
  }
  function html() {
    fresh();
    if (!okd()) return `<div id="wpall"><div>Xoá phụ đề in sẵn, chữ kênh, logo cũ trên video <b>của bạn</b>, cho mọi clip cùng khổ hình.
      ${S.tip('Dùng cho video bạn có quyền chỉnh, ví dụ xoá phụ đề gốc trước khi đặt phụ đề mới. Không dùng để xoá dấu bản quyền của người khác.')}</div>
      <label class="warow"><input type="checkbox" data-wa-ok> Tôi có quyền chỉnh các video này</label></div>`;
    const r = refClip();
    if (!r) return '<div id="wpall"><div class="wast">Dự án chưa có clip video.</div></div>';
    measure().then(() => { const s = document.querySelector('#wpall [data-wa-sum]'); if (s) s.innerHTML = summary(); });
    const src = C.sources(clips()), busy = !!(W.batch && !W.batch.done);
    const pick = src.length > 1 ? `<label class="warow"><span>Vẽ trên khung của</span><select data-wa-ref ${busy ? 'disabled' : ''}>${src.map((s, i) =>
      `<option value="${esc(s.seq)}" ${s.seq === r.seq ? 'selected' : ''}>Video ${i + 1}${W.sizes[s.seq] ? ` · ${C.sizeText(W.sizes[s.seq])}` : ''} · ${s.idxs.length} clip</option>`).join('')}</select></label>` : '';
    const modes = BK.WIPE_MODES.map(m => `<button class="mini ${W.mode === m ? 'on' : ''}" data-wa-mode="${m}" ${busy ? 'disabled' : ''}>${esc(BK.WIPE_MODES_VI[m])}</button>`).join('');
    const rows = W.boxes.map((b, i) => `<div class="warow"><b>${i + 1}</b><span class="grow">${b.t0 != null ? `${fmt(b.t0)}–${fmt(b.t1)}` : 'cả clip'}</span>
      <button class="mini" data-wa="rm" data-i="${i}" title="Bỏ vùng này" ${busy ? 'disabled' : ''}><i class="ti ti-x"></i></button></div>`).join('');
    const boxes = W.boxes.map((b, i) => { const x = BK.wipeBox(b) || b; return `<div class="wabox" style="left:${x.x}%;top:${x.y}%;width:${x.w}%;height:${x.h}%"><b>${i + 1}</b></div>`; }).join(''); // design-token-ok: vị trí vùng theo % khung
    return `<div id="wpall">${pick}
      <div class="warow">${modes}${S.tip('Xoá: lấp vùng bằng màu viền quanh, hợp với chữ trên nền mờ hoặc đơn giản. Xoá + làm mịn: thêm lớp mịn nhẹ khi nền có vân (gỗ, vải) bị sọc. Làm mờ: chỉ che cho không đọc được.')}</div>
      <div class="wafr" data-wa-fr><img alt="Khung gốc, kéo để vẽ vùng cần xoá" data-wa-img src="${esc(refFrame(r))}">${boxes}</div>
      <div class="wast">${W.boxes.length ? `${W.boxes.length}/${BK.WIPE_MAX} vùng.` : 'Kéo trên khung để vẽ vùng cần xoá.'} ${S.tip('Phụ đề đổi độ dài theo câu: vẽ một vùng phủ câu dài nhất. Vùng nên rộng hơn chữ một chút.')}</div>
      ${rows}
      <div class="wast" data-wa-sum>${summary()}</div>
      ${trialHtml()}${batchHtml()}
      <div class="warow"><button class="mini" data-wa="trial" ${W.boxes.length && !busy ? '' : 'disabled'} title="Xử lý khoảng 3 giây giữa clip đang vẽ rồi phát thử"><i class="ti ti-player-play"></i> Thử 3 giây</button>
        ${W.boxes.length && !busy ? '<button class="mini" data-wa="clear" title="Bỏ mọi vùng"><i class="ti ti-trash"></i></button>' : ''}</div></div>`;
  }

  // ---------- vẽ vùng ----------
  const place = (el, b) => Object.assign(el.style, { left: b.x + '%', top: b.y + '%', width: b.w + '%', height: b.h + '%' });
  let drag = null;
  document.addEventListener('pointerdown', e => {
    const fr = e.target.closest?.('#wpall [data-wa-fr]'); if (!fr || e.button || (W.batch && !W.batch.done)) return;
    if (W.boxes.length >= BK.WIPE_MAX) return S.toast(`Tối đa ${BK.WIPE_MAX} vùng`);
    const r = fr.getBoundingClientRect(), pt = ev => ({ x: Math.min(100, Math.max(0, (ev.clientX - r.left) / r.width * 100)), y: Math.min(100, Math.max(0, (ev.clientY - r.top) / r.height * 100)) });
    const el = document.createElement('div'); el.className = 'wabox draft'; fr.appendChild(el);
    drag = { el, a: pt(e), b: pt(e), pt }; fr.setPointerCapture(e.pointerId); e.preventDefault();
  });
  document.addEventListener('pointermove', e => {
    if (!drag) return; drag.b = drag.pt(e);
    const { a, b } = drag; place(drag.el, { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
  });
  let showOrig = false;
  document.addEventListener('pointerup', () => {
    showOrig = false;
    if (!drag) return;
    const { a, b, el } = drag; drag = null; el.remove();
    const bx = { x: r2(Math.min(a.x, b.x)), y: r2(Math.min(a.y, b.y)), w: r2(Math.abs(a.x - b.x)), h: r2(Math.abs(a.y - b.y)) };
    if (bx.w < 1 || bx.h < 0.5) return; // bấm nhầm
    W.boxes.push(bx); W.trial = null; stopPlay(); redraw();
  });
  document.addEventListener('pointerdown', e => { if (e.target.closest?.('#wpall [data-wa="orig"]')) showOrig = true; });
  document.addEventListener('change', e => {
    if (e.target.closest?.('#wpall [data-wa-ok]')) { if (e.target.checked) { try { localStorage.setItem(OK_KEY, '1'); } catch {} redraw(); } return; }
    const sel = e.target.closest?.('#wpall [data-wa-ref]'); if (sel) { fresh().ref = sel.value; W.trial = null; stopPlay(); redraw(); }
  });
  document.addEventListener('click', async e => {
    if (!e.target.closest?.('#wpall')) return;
    fresh();
    const md = e.target.closest('[data-wa-mode]')?.dataset.waMode;
    if (md) { W.mode = md; W.trial = null; stopPlay(); return redraw(); }
    const a = e.target.closest('[data-wa]')?.dataset.wa; if (!a) return;
    if (a === 'rm') { W.boxes.splice(+e.target.closest('[data-wa]').dataset.i, 1); W.trial = null; stopPlay(); return redraw(); }
    if (a === 'clear') { W.boxes = []; W.trial = null; stopPlay(); return redraw(); }
    if (a === 'trial') return runTrial();
    if (a === 'tstop') { W.trial = null; stopPlay(); return redraw(); }
    if (a === 'tcancel') { if (W.trial?.id) await S.api('/api/autopilot/item', { id: W.trial.id, action: 'cancel' }).catch(() => {}); W.trial = null; return redraw(); }
    if (a === 'stop' && W.batch && !W.batch.done) { W.batch.stop = true; if (W.batch.idx != null) await S.bake?.cancel?.(W.batch.idx); }
  });

  // ---------- thử 3 giây (giữa clip đầu của video đang vẽ; bộ vùng chưa gắn vào clip nào) ----------
  let player = 0;
  function stopPlay() { clearInterval(player); player = 0; }
  function startPlay() {
    stopPlay();
    const t = W.trial; let n = t.n0;
    player = setInterval(() => {
      const im = document.querySelector('#wpall [data-wa-img]');
      if (!im || W.trial !== t) return stopPlay();
      im.src = frameAt(showOrig ? t.src : t.seq, n); n = n >= t.n1 ? t.n0 : n + 1;
    }, 1000 / Math.min(30, t.fps || 30));
  }
  async function runTrial() {
    const r = refClip(), wipe = C.wipeOf(W.mode, W.boxes, BK.wipeBox, BK.WIPE_MAX); if (!r || !wipe) return;
    const tc = BK.trialClip({ ...r.o, bake: { ...(r.o.bake || {}), wipe } }, midSec(r.o), 3), sp = tc && BK.spec(tc, fps());
    if (!sp) return S.toast('Chưa có vùng nào để thử');
    const dir = W.dir, t = W.trial = { state: 'queued', step: 'Đang xếp việc…', hash: sp.hash, seq: sp.out, src: sp.seq, n0: sp.n0, n1: sp.n1, fps: sp.fps };
    stopPlay(); redraw();
    const mine = () => W.trial === t && W.dir === dir;
    const ready = seq => { t.state = 'ready'; t.seq = seq; redraw(); startPlay(); };
    const q = await S.api('/api/bake', { spec: { seq: sp.seq, fps: sp.fps, n0: sp.n0, n1: sp.n1, ops: sp.ops, hash: sp.hash } }).catch(x => ({ error: x.message }));
    if (!mine()) return;
    if (!q?.ok) { Object.assign(t, { state: 'error', error: q?.error || 'Chưa xếp được việc' }); return redraw(); }
    if (q.ready) return ready(q.ready.seq);
    t.id = q.item?.id;
    for (let i = 0; i < 300; i++) {
      await new Promise(ok => setTimeout(ok, 800));
      if (!mine()) return;
      const g = await S.api('/api/bake?hash=' + sp.hash).catch(() => null);
      if (g?.ready) return ready(g.ready.seq);
      const j = g?.job; if (!j) continue;
      if (j.state === 'cancelled') { W.trial = null; return redraw(); }
      if (j.state === 'error' || j.state === 'done') { Object.assign(t, { state: 'error', error: j.error || 'Việc xong nhưng không thấy kết quả' }); return redraw(); }
    }
  }

  // ---------- Làm (bước 'wipe' của 26_tasks): gắn vùng cho mọi clip cùng khổ (một bước hoàn tác) rồi nướng lần lượt ----------
  // → { st: 'ok'|'err', text } cho dòng trạng thái của việc
  async function run() {
    fresh();
    if (!okd()) return { st: 'err', text: 'Chưa tích xác nhận quyền chỉnh video' };
    const wipe = C.wipeOf(W.mode, W.boxes, BK.wipeBox, BK.WIPE_MAX);
    if (!wipe) return { st: 'err', text: 'Chưa vẽ vùng cần xoá' };
    if (!S.bake?.run) return { st: 'err', text: 'Chưa có công cụ nướng khung' };
    await measure();
    const r = refClip(), p = planNow(), sk = C.skipText(p.skip);
    if (!r || !W.sizes[r.seq]) return { st: 'err', text: 'Chưa đọc được cỡ khung của video đang vẽ' };
    if (!p.apply.length) return { st: 'err', text: `Không có clip nào cùng khổ ${C.sizeText(W.sizes[r.seq])}` };
    S.pushUndo?.();
    C.applyTo(clips(), p.apply, wipe);
    S.changed?.(true);
    trialStop();
    const dir = W.dir, b = W.batch = { n: p.apply.length, i: 0, idx: null, stop: false };
    redraw();
    const tick = setInterval(() => { if (W.batch === b && !b.done) { const el = document.querySelector('#wpall [data-wa-prog]'); if (!el) return; const j = S.bake.job?.(b.idx); el.textContent = `Clip ${b.i}/${b.n} · ${j?.state === 'queued' ? 'Đang chờ lượt…' : j?.step || 'Đang xử lý…'}`; const bar = el.parentNode.querySelector('.bar'); if (bar) bar.style.setProperty('--w', Math.round((j?.progress || 0) * 100) + '%'); } }, 700);
    try {
      for (const idx of p.apply) {
        if (b.stop || W.dir !== dir) break;
        b.i++; b.idx = idx; redraw();
        await S.bake.run(idx);
      }
    } finally { clearInterval(tick); }
    if (W.dir !== dir) return { st: 'err', text: 'Đã đổi dự án giữa chừng' };
    const ok = p.apply.filter(i => S.bake.state(i) === 'ready').length;
    const text = `${b.stop ? 'Đã huỷ: ' : ''}xoá xong ${ok}/${p.apply.length} clip${sk ? ` · bỏ qua ${sk}` : ''}${ok < p.apply.length && !b.stop ? ' · clip chưa xong: mở Thuộc tính clip → Màu → Nâng cao để thử lại' : ''}`;
    Object.assign(b, { done: true, bad: ok < p.apply.length, text, idx: null });
    redraw();
    return { st: ok === p.apply.length ? 'ok' : 'err', text: text.charAt(0).toUpperCase() + text.slice(1) };
  }
  function trialStop() { W.trial = null; stopPlay(); }

  S.wipeAll = { html, run, get state() { return fresh(); } };
})();
