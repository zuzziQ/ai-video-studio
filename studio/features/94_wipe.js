// S42 M272: nút "Tự tìm chữ" trong mục Xoá chữ / logo (86_wipe.js) — phụ đề chạy theo thời gian, nhiều dòng, nền động bằng videowipe:
// engine ngoài, tuỳ chọn, GPL-3.0, người dùng tự cài vào môi trường Python riêng (C54). Studio không cài hộ, chỉ gọi lệnh của nó qua
// job `wipe` (route studio/routes/94_wipe.mjs, scripts/wipe_job.mjs). Chỉ cho video của chính người dùng; không có chế độ hàng loạt.
//   Chưa cài: hướng dẫn cài ngoài app + ô dán đường dẫn lệnh (POST /api/wipe/config). Không có nút tự cài.
//   Đã cài: Tự tìm chữ (dò cả đoạn in–out) → mỗi track một thẻ: ảnh khung tô vùng, loại, thời gian, Xoá / Giữ, chuyển sang vùng ffmpeg (M271).
//   Thử 3 giây (dò lại đoạn ngắn, phát bằng trình phát của 86_wipe) · Áp cho cả clip (job full → chuỗi nướng, gắn qua S.bake.run).
// Lựa chọn lưu ở clip.bake.wipe.auto = { d, act: { id: 'remove' | 'keep' } }; kết quả đã áp: clip.bake.wipe.vw = { d, a } (vào hash nướng).
// Studio.wipeAuto(c) → HTML (86_wipe.js chèn sau hàng chọn cách xoá).
'use strict';
(() => {
  const S = window.Studio, BK = window.BakeCore;
  if (!S || !BK || !BK.vwRange) return;
  const { esc } = S;
  const css = document.createElement('style');
  css.textContent = `#wpsect .vwsect { margin:var(--space-2) 0; padding:var(--space-2); border:1px solid rgb(var(--color-line)); border-radius:var(--radius-sm); }
#wpsect .vwsect pre { margin:var(--space-1) 0; padding:var(--space-2); font-size:var(--text-xs); white-space:pre-wrap; word-break:break-all; background:rgb(var(--color-surface-muted)); border-radius:var(--radius-sm); }
#wpsect .vwsect input[data-vwcmd] { flex:1; min-width:0; }
#wpsect .vwcards { display:flex; flex-direction:column; gap:var(--space-2); margin:var(--space-2) 0; }
#wpsect .vwcard { display:flex; gap:var(--space-2); align-items:flex-start; }
#wpsect .vwthumb { position:relative; flex:0 0 72px; background:rgb(var(--color-surface-muted)); border-radius:var(--radius-sm); overflow:hidden; }
#wpsect .vwthumb img { display:block; width:100%; height:auto; }
#wpsect .vwthumb i { position:absolute; border:1px solid rgb(var(--color-warning-text)); background:rgb(var(--color-warning-text) / .35); box-sizing:border-box; }
#wpsect .vwcard .vwinfo { flex:1; min-width:0; font-size:var(--text-xs); }
#wpsect .vwcard .vwinfo .muted { color:rgb(var(--color-fg-muted)); overflow-wrap:anywhere; }
#wpsect .vwcard.keep .vwthumb i { border-style:dashed; background:none; }`;
  document.head.appendChild(css);

  const fps = () => S.TL?.fps || 30;
  const cur = () => (S.sel?.kind === 'clip' ? S.sel : null);
  const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
  const KIND_VI = { subtitle: 'Phụ đề', logo: 'Logo', timestamp: 'Giờ quay', other: 'Chữ khác' };
  const IS_WIN = /Win/i.test(navigator.platform || navigator.userAgent || '');
  let ST = null, stBusy = false, stErr = '';
  const PL = new Map(); // d → { ready, error, reviewed, jobs }
  const polling = new Set();
  let trialReq = null; // { d, idx }

  const rangeOf = o => { const r = BK.range(o, fps()); return r && r.n1 > r.n0 ? { ...r, d: BK.vwRange(r) } : null; };
  const auto = o => o.bake?.wipe?.auto;
  const frameUrl = (seq, n) => (S.purl ? S.purl('') : '/project/') + seq.replace(/%0(\d)d/, (_, w) => String(n).padStart(+w, '0'));
  function srcNow(c) {
    try {
      const k = clipLayout()[c.idx]; if (!k) return +c.obj.in || 0;
      const t = S.T >= k.t0 && S.T < k.t1 ? S.T : (k.t0 + k.t1) / 2;
      return srcAt(k, t);
    } catch { return +c.obj.in || 0; }
  }
  const repaint = () => { if (cur()) S.changed(true); };

  async function loadStatus(force) {
    if (stBusy || (ST && !force)) return;
    stBusy = true;
    ST = await S.api('/api/wipe/status').catch(e => ({ ok: false, error: e.message }));
    stBusy = false; repaint();
  }
  async function loadPlan(d) {
    const r = await S.api('/api/wipe/plan?d=' + d).catch(() => null);
    if (r && !r.error?.startsWith?.('d lạ')) PL.set(d, r);
    return r;
  }
  // chờ việc của d (detect / trial / full) xong: đọc lại plan mỗi 1,5 s
  async function poll(d, mode, done) {
    const key = d + mode; if (polling.has(key)) return; polling.add(key);
    const pid = S.META?.pid;
    try {
      for (let i = 0; i < 2400; i++) { // ≤ ~1 giờ
        await new Promise(ok => setTimeout(ok, 1500));
        if (S.META?.pid !== pid) return;
        const r = await loadPlan(d); const j = r?.jobs?.[mode];
        const s = document.querySelector(`#wpsect [data-vwstep="${mode}"]`); if (s && j?.step) s.textContent = j.state === 'queued' ? 'Đang chờ lượt…' : j.step;
        if (!j || ['queued', 'running', 'paused'].includes(j.state)) continue;
        if (j.state === 'done') await done?.(j, r);
        else if (j.state === 'error') S.toast('videowipe: ' + (j.error || 'lỗi'));
        return repaint();
      }
    } finally { polling.delete(key); }
  }
  const active = j => j && ['queued', 'running', 'paused'].includes(j.state);

  // ---------- HTML ----------
  function setupHtml() {
    const env = IS_WIN ? '%USERPROFILE%\\videowipe-env' : '~/videowipe-env';
    const act = IS_WIN ? `${env}\\Scripts\\activate` : `source ${env}/bin/activate`;
    const exe = IS_WIN ? `${env}\\Scripts\\videowipe.exe` : `${env}/bin/videowipe`;
    return `<div class="help"><b>Tự tìm chữ</b> cần videowipe (GPL-3.0): bạn tự cài ngoài app, vào môi trường Python riêng.
      ${S.tip('videowipe là phần mềm ngoài (github.com/KKenny0/videowipe), cần Python 3.10+, tải model lần đầu. Studio không cài hộ, chỉ gọi lệnh của nó. Lệnh cài lấy từ README của họ. Không có nó vẫn xoá được vùng cố định chỗ bằng cách vẽ vùng bên dưới.')}</div>
      <pre>python -m venv ${esc(env)}\n${esc(act)}\ngit clone https://github.com/KKenny0/videowipe.git\ncd videowipe\npip install -e ".[onnx]"</pre>
      <div class="help">Rồi dán đường dẫn lệnh, ví dụ <code>${esc(exe)}</code></div>
      <div class="wprow"><input data-vwcmd placeholder="${esc(exe)}" value="${esc(ST?.from === 'config' ? ST.cmd || '' : '')}" aria-label="Đường dẫn lệnh videowipe">
        <button data-vwact="save" title="Kiểm lệnh rồi lưu">Lưu</button><button data-vwact="recheck" title="Kiểm lại"><i class="ti ti-refresh"></i></button></div>
      ${stErr || ST?.error ? `<div class="wpstat err">${esc(stErr || ST.error)}</div>` : ''}`;
  }
  function jobLine(mode, j) {
    if (active(j)) return `<div class="wprow wpstat"><i class="ti ti-loader-2 spin"></i><span class="grow" data-vwstep="${mode}">${esc(j.state === 'queued' ? 'Đang chờ lượt…' : j.step || 'Đang chạy…')}</span>
      <button data-vwact="cancel" data-id="${esc(j.id)}" title="Huỷ"><i class="ti ti-x"></i></button></div>`;
    if (j?.state === 'error') return `<div class="wpstat err"><i class="ti ti-alert-triangle"></i> ${esc(j.error || 'Lỗi')}</div>`;
    return '';
  }
  function card(t, a, rd) {
    const mid = t.f[0] ? Math.floor((t.f[0][0] + t.f[0][1] - 1) / 2) : 0, on = a === 'remove';
    const span = t.t.length === 1 && t.f[0][0] === 0 && t.f[0][1] >= rd.n1 - rd.n0 + 1 ? 'cả clip' : t.t.slice(0, 3).map(([x, y]) => `${fmt(x)}–${fmt(y)}`).join(', ') + (t.t.length > 3 ? ` +${t.t.length - 3}` : '');
    return `<div class="vwcard ${on ? '' : 'keep'}" data-tid="${esc(t.id)}"><div class="vwthumb"><img alt="" loading="lazy" src="${esc(frameUrl(rd.seq, rd.n0 + mid))}"><i data-vwbox="${esc(t.id)}"></i></div>
      <div class="vwinfo"><b>${esc(KIND_VI[t.kind] || 'Chữ khác')}</b>${t.label ? ` <span class="muted">${esc(t.label)}</span>` : ''}<div class="muted">${esc(span)}${t.conf != null ? ` · ${Math.round(t.conf * 100)}%` : ''}</div>
        <div class="wprow"><button data-vwtog="remove" data-tid="${esc(t.id)}" class="${on ? 'on' : ''}">Xoá</button><button data-vwtog="keep" data-tid="${esc(t.id)}" class="${on ? '' : 'on'}">Giữ</button>
          <button data-vwff="${esc(t.id)}" title="Chuyển thành vùng vẽ tay (ffmpeg, nhanh, hợp với chữ đứng yên): sửa được thời gian ở danh sách vùng"><i class="ti ti-arrow-down"></i> Vùng tay</button></div></div></div>`;
  }
  function html(c) {
    const o = c.obj;
    if (!ST) { loadStatus(); return '<div class="vwsect wpstat"><i class="ti ti-loader-2 spin"></i> Đang kiểm videowipe…</div>'; }
    if (!ST.ok) return `<div class="vwsect">${setupHtml()}</div>`;
    const r = rangeOf(o); if (!r) return '';
    const P = PL.get(r.d); if (!P) loadPlan(r.d).then(repaint);
    const rd = P?.ready, J = P?.jobs || {}, au = auto(o)?.d === r.d ? auto(o) : null;
    if (active(J.detect)) poll(r.d, 'detect', () => loadPlan(r.d));
    let body = '';
    if (P?.error) body += `<div class="wpstat err"><i class="ti ti-alert-triangle"></i> ${esc(P.error)}</div>`;
    // vwStale (engine/bake.js spec): cắt lại in/out sau khi Áp → kết quả videowipe cũ bị bỏ, video xuất ra còn chữ
    if (o.bake?.wipe?.vw && o.bake.wipe.vw.d !== r.d && BK.state(o, fps()) !== 'ready') body += '<div class="wpstat err" data-vwstale><i class="ti ti-alert-triangle"></i> Đoạn clip đã đổi sau khi Áp: kết quả videowipe cũ không còn dùng, video xuất ra vẫn còn chữ. Bấm Tự tìm chữ rồi Áp lại.</div>';
    if (rd) {
      const act = au?.act || {}, n = rd.tracks.filter(t => (act[t.id] || t.action) === 'remove').length;
      const a = BK.vwKey(Object.fromEntries(rd.tracks.map(t => [t.id, act[t.id] || t.action]))), vw = o.bake?.wipe?.vw, applied = vw?.d === r.d && vw.a === a && BK.state(o, fps()) === 'ready';
      body += rd.tracks.length ? `<div class="vwcards">${rd.tracks.map(t => card(t, act[t.id] || t.action, rd)).join('')}</div>` : '<div class="help">videowipe không thấy chữ nào trong đoạn clip.</div>';
      if (rd.warnings?.length) body += `<div class="help">${esc(rd.warnings.length)} track bị bỏ khi đọc plan. ${S.tip(rd.warnings.slice(0, 5).join(' · '))}</div>`;
      body += jobLine('trial', J.trial) + jobLine('full', J.full);
      if (rd.tracks.length) body += `<div class="wprow"><button data-vwact="trial" ${n && !active(J.trial) ? '' : 'disabled'} title="videowipe xử lý khoảng 3 giây quanh playhead rồi phát thử"><i class="ti ti-player-play"></i> Thử 3 giây</button>
        <button data-vwact="full" ${n && !applied && !active(J.full) ? '' : 'disabled'} title="videowipe xử lý cả đoạn clip (chạy nền, có thể lâu)"><i class="ti ti-wand"></i> ${applied ? 'Đã áp cho cả clip' : `Áp cho cả clip (${n})`}</button></div>`;
    }
    return `<div class="vwsect"><div class="wprow"><button data-vwact="detect" ${active(J.detect) ? 'disabled' : ''} title="videowipe dò chữ, logo, giờ quay trong cả đoạn clip; chưa xoá gì"><i class="ti ti-scan"></i> Tự tìm chữ</button>
      <span class="grow">videowipe${ST.version ? ' ' + esc(ST.version) : ''}</span>${S.tip('Engine ngoài (GPL-3.0) bạn đã tự cài. Dò xong, chọn Xoá / Giữ từng track rồi Thử 3 giây hoặc Áp cho cả clip.')}</div>
      ${jobLine('detect', J.detect)}${body}</div>`;
  }
  S.wipeAuto = c => html(c);

  // tô vùng trên ảnh thu nhỏ (không gắn thuộc tính style trong HTML: đặt sau khi vẽ)
  function paint() {
    const c = cur(), r = c && rangeOf(c.obj), rd = r && PL.get(r.d)?.ready; if (!rd) return;
    document.querySelectorAll('#wpsect [data-vwbox]').forEach(el => {
      const t = rd.tracks.find(x => x.id === el.dataset.vwbox); if (!t) return;
      Object.assign(el.style, { left: t.box.x + '%', top: t.box.y + '%', width: t.box.w + '%', height: t.box.h + '%' });
    });
  }
  new MutationObserver(() => { const el = document.querySelector('#wpsect .vwcards'); if (el && !el.dataset.vwp) { el.dataset.vwp = '1'; paint(); } })
    .observe(document.body, { childList: true, subtree: true });

  const locked = o => { if (!o.locked) return false; S.toast('Mục đang khoá · ⌥⇧L để mở khoá'); return true; };
  function setAuto(o, d, act) {
    o.bake = { ...(o.bake || {}) };
    o.bake.wipe = { mode: 'delogo', boxes: [], ...(o.bake.wipe || {}), auto: { d, act } };
  }
  const actsOf = (o, rd, d) => { const au = auto(o)?.d === d ? auto(o).act : {}; return Object.fromEntries(rd.tracks.map(t => [t.id, au[t.id] || t.action])); };

  document.addEventListener('click', async e => {
    if (!e.target.closest?.('#wpsect .vwsect')) return;
    const c = cur(); if (!c) return;
    const o = c.obj, btn = e.target.closest('[data-vwact],[data-vwtog],[data-vwff]'); if (!btn) return;
    const r = rangeOf(o), P = r && PL.get(r.d), rd = P?.ready;
    if (btn.dataset.vwtog || btn.dataset.vwff) {
      if (!rd || locked(o)) return;
      const id = btn.dataset.tid || btn.dataset.vwff, t = rd.tracks.find(x => x.id === id); if (!t) return;
      S.pushUndo();
      const act = { ...actsOf(o, rd, r.d), [id]: btn.dataset.vwtog === 'remove' ? 'remove' : 'keep' };
      setAuto(o, r.d, act);
      if (btn.dataset.vwff) {
        const L = o.bake.wipe.boxes || [];
        if (L.length >= BK.WIPE_MAX) return S.toast(`Tối đa ${BK.WIPE_MAX} vùng vẽ tay`);
        o.bake.wipe.boxes = [...L, t.ff];
        S.toast('Đã chuyển thành vùng vẽ tay: bấm Thử 3 giây / Áp cho cả clip ở dưới');
      }
      return S.changed(true);
    }
    const a = btn.dataset.vwact;
    if (a === 'recheck') { stErr = ''; return loadStatus(true); }
    if (a === 'save') {
      const v = document.querySelector('#wpsect [data-vwcmd]')?.value.trim() || '';
      const res = await S.api('/api/wipe/config', { cmd: v }).catch(e2 => ({ error: e2.message }));
      stErr = res?.ok ? '' : res?.error || 'Chưa lưu được';
      if (res?.ok) S.toast(v ? `Đã lưu lệnh videowipe${res.version ? ' ' + res.version : ''}` : 'Đã bỏ đường dẫn lệnh');
      return loadStatus(true);
    }
    if (a === 'cancel') { await S.api('/api/autopilot/item', { id: btn.dataset.id, action: 'cancel' }).catch(() => {}); if (r) await loadPlan(r.d); return repaint(); }
    if (!r) return;
    if (a === 'detect') {
      const res = await S.api('/api/wipe/detect', { spec: { seq: r.seq, fps: r.fps, n0: r.n0, n1: r.n1 }, ok: true }).catch(e2 => ({ error: e2.message }));
      if (!res?.ok) return S.toast(res?.error || 'Chưa xếp được việc');
      await loadPlan(r.d); repaint();
      if (!res.ready) poll(r.d, 'detect', () => loadPlan(r.d));
      return;
    }
    if (!rd) return;
    const act = actsOf(o, rd, r.d);
    if (!Object.values(act).includes('remove')) return S.toast('Chưa chọn Xoá track nào');
    if (a === 'trial') {
      const tc = BK.trialClip(o, srcNow(c), 3), tr = tc && BK.range(tc, fps()); if (!tr) return;
      const res = await S.api('/api/wipe/trial', { spec: { seq: tr.seq, fps: tr.fps, n0: tr.n0, n1: tr.n1, ops: BK.ops(tc.bake) }, from: r.d, actions: act }).catch(e2 => ({ error: e2.message }));
      if (!res?.ok) return S.toast(res?.error || 'Chưa xếp được việc');
      const idx = c.idx; trialReq = { d: r.d, idx };
      await loadPlan(r.d); repaint();
      return poll(r.d, 'trial', j => {
        const R = j.result; if (!R?.seq || trialReq?.d !== r.d) return;
        S.wipePlay?.({ idx, hash: R.hash, seq: R.seq, n0: R.n0, n1: R.n1, fps: R.fps, src: tr.seq });
        if (R.matched === 0) S.toast('Đoạn thử không có track nào đang chọn Xoá');
      });
    }
    if (a === 'full') {
      const vw = { d: r.d, a: BK.vwKey(act) }, probe = { ...o, bake: { ...(o.bake || {}), wipe: { mode: 'delogo', boxes: [], ...(o.bake?.wipe || {}), vw } } };
      const sp = BK.spec(probe, fps()); if (!sp) return;
      const res = await S.api('/api/wipe/full', { spec: { seq: sp.seq, fps: sp.fps, n0: sp.n0, n1: sp.n1, ops: sp.ops, hash: sp.hash }, actions: act }).catch(e2 => ({ error: e2.message }));
      if (!res?.ok) return S.toast(res?.error || 'Chưa xếp được việc');
      const idx = c.idx;
      const attach = () => {
        const oo = S.TL?.clips?.[idx]; if (!oo || rangeOf(oo)?.d !== r.d) return;
        S.pushUndo(); setAuto(oo, r.d, act); oo.bake.wipe.vw = vw; S.changed(true);
        S.bake?.run(idx); // chuỗi nướng đã có: /api/bake trả ready, gắn seq + hash
      };
      if (res.ready) return attach();
      await loadPlan(r.d); repaint();
      return poll(r.d, 'full', attach);
    }
  });
})();
