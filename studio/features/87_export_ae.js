// S40 M262: mục "Gói After Effects / Premiere" trong hộp Xuất (studio.js #export). Xếp job nền `export_ae` của scripts/queue.mjs
// (route studio/routes/87_export_ae.mjs → scripts/export_ae_job.mjs): chọn After Effects, Premiere hoặc cả hai, tuỳ chọn không dựng
// cảnh baked. Tiến độ + Huỷ ngay trong mục (việc nằm trong hàng đợi, Huỷ = /api/autopilot/item cancel); xong thì tóm tắt manifest
// (native / gần đúng / baked / bỏ) và nút Mở thư mục gói. Gói ở <dự án>/out/<slug>_ae/; không ghi .aep/.prproj (C53).
'use strict';
(() => {
  const S = window.Studio;
  if (!S) return;
  const { $, esc, api, toast } = S;
  const css = document.createElement('style');
  css.textContent = `#modalbox .xae { margin:var(--space-3) 0; border:1px solid rgb(var(--color-line)); border-radius:var(--radius-sm); padding:var(--space-2) var(--space-3); }
#modalbox .xae summary { cursor:pointer; font-weight:600; }
#modalbox .xae .xae-row { display:flex; gap:var(--space-3); align-items:center; flex-wrap:wrap; margin-top:var(--space-2); }
#modalbox .xae .xae-row label { display:flex; gap:var(--space-1); align-items:center; }
#modalbox .xae .xae-st { display:flex; gap:var(--space-2); align-items:center; font-size:var(--text-xs); color:rgb(var(--color-fg-muted)); margin-top:var(--space-2); min-width:0; }
#modalbox .xae .xae-st span { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
#modalbox .xae .xae-st .bar { flex:1; min-width:60px; height:4px; border-radius:var(--radius-pill); background:rgb(var(--color-line)); overflow:hidden; }
#modalbox .xae .xae-st .bar i { display:block; height:100%; width:var(--w, 0%); background:rgb(var(--color-accent-text)); }
#modalbox .xae .xae-st.err { color:rgb(var(--color-danger-text)); }
#modalbox .xae .xae-sum { font-size:var(--text-xs); margin-top:var(--space-2); }
#modalbox .xae .xae-sum ul { margin:var(--space-1) 0 0; padding-left:var(--space-4); color:rgb(var(--color-fg-muted)); }`;
  document.head.appendChild(css);

  let timer = null, open = false;
  const box = () => $('#modalbox')?.querySelector('.xae');
  const SUM = s => s ? `${s.native} native · ${s.approx} gần đúng · ${s.baked} baked · ${s.skip} bỏ` : '';

  function paint(st) {
    const el = box(); if (!el) return;
    const j = st?.job, pk = st?.pack, run = j && ['queued', 'running', 'paused'].includes(j.state);
    el.querySelector('#xae-go').disabled = !!run;
    const line = el.querySelector('.xae-st');
    if (run) line.innerHTML = `<span>${esc(j.step || 'Đang chờ')}</span><div class="bar"><i></i></div><button class="sm" id="xae-x">Huỷ</button>`;
    if (run) line.querySelector('.bar')?.style.setProperty('--w', `${Math.round((j.progress || 0) * 100)}%`);
    else if (j?.state === 'error') line.innerHTML = `<span title="${esc(j.error || '')}">Lỗi: ${esc(j.error || 'không rõ')}</span>`;
    else if (j?.state === 'cancelled') line.innerHTML = '<span>Đã huỷ</span>';
    else line.innerHTML = '';
    line.classList.toggle('err', j?.state === 'error');
    const sum = el.querySelector('.xae-sum');
    if (pk && !run) {
      const what = [pk.ae && 'build.jsx (After Effects)', pk.premiere && 'premiere.xml (Premiere)'].filter(Boolean).join(' + ');
      sum.innerHTML = `<div><b>${esc(pk.name)}</b>: ${esc(what)}${pk.summary ? ` — ${esc(SUM(pk.summary))}` : ''}${pk.codec === null && pk.summary ? ' · không dựng cảnh baked' : ''}</div>
        ${pk.fonts.length ? `<div class="muted">Font cần cài: ${esc(pk.fonts.join(', '))}</div>` : ''}
        ${pk.notes.length ? `<ul>${pk.notes.map(n => `<li>${n.mode === 'skip' ? 'Bỏ' : 'Gần đúng'}: ${esc(n.name)}${n.note ? ` — ${esc(n.note)}` : ''}</li>`).join('')}</ul>` : ''}
        <div class="xae-row"><button class="sm" id="xae-open"><i class="ti ti-folder-open"></i> Mở thư mục gói</button></div>`;
    } else sum.innerHTML = '';
    clearTimeout(timer); timer = null;
    if (run && open) timer = setTimeout(load, 1500);
  }
  async function load() {
    if (!box()) { open = false; return; }
    const st = await api('/api/export-ae').catch(() => null);
    // một lượt hỏi lỗi (mạng, server bận): giữ tiến độ + nút Huỷ đang hiện, hỏi lại sau
    if (!st || st.error) { clearTimeout(timer); timer = open ? setTimeout(load, 3000) : null; return; }
    paint(st);
  }

  async function go() {
    const el = box(), ae = el.querySelector('#xae-ae').checked, pr = el.querySelector('#xae-pr').checked;
    if (!ae && !pr) return toast('Chọn After Effects, Premiere hoặc cả hai');
    if (S.dirty) { await S.saveNow(); if (S.dirty) return toast('Chưa lưu được dự án'); }
    const r = await api('/api/export-ae', { ae, premiere: pr, bake: el.querySelector('#xae-bk').checked });
    if (r?.error) return toast('Lỗi: ' + r.error);
    toast(r.already ? 'Gói đang xuất, chờ việc trước xong' : 'Đã xếp việc xuất gói vào hàng đợi');
    load();
  }

  function mount() {
    const mb = $('#modalbox'); if (!mb || !$('#xgo') || mb.querySelector('.xae')) return;
    const el = document.createElement('details'); el.className = 'xae';
    el.innerHTML = `<summary><i class="ti ti-stack-2"></i> Gói After Effects / Premiere (giữ layer)</summary>
      <div class="xae-row"><label><input type="checkbox" id="xae-ae" checked> After Effects <small class="muted">build.jsx</small></label>
        <label><input type="checkbox" id="xae-pr"> Premiere <small class="muted">XML FCP7</small></label></div>
      <div class="xae-row"><label title="Cảnh không dịch được sang layer được dựng bằng engine thành video có nền trong suốt (ProRes 4444); tắt thì nhanh nhưng các cảnh đó trống"><input type="checkbox" id="xae-bk" checked> Dựng sẵn cảnh không dịch được <small class="muted">ProRes alpha, chậm hơn</small></label></div>
      <div class="xae-row"><button id="xae-go"><i class="ti ti-package-export"></i> Xuất gói</button><small class="muted">ra out/&lt;tên&gt;_ae/, không ghi .aep / .prproj</small></div>
      <div class="xae-st"></div><div class="xae-sum"></div>`;
    (mb.querySelector('.actions') || mb.lastElementChild)?.before(el);
    el.addEventListener('click', async e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.id === 'xae-go') go();
      else if (t.id === 'xae-open') { const r = await api('/api/export-ae/open', {}); if (r?.error) toast(r.error); }
      else if (t.id === 'xae-x') { const j = (await api('/api/export-ae'))?.job; if (j) await api('/api/autopilot/item', { id: j.id, action: 'cancel' }); toast('Đang huỷ…'); load(); }
    });
    el.addEventListener('toggle', () => { open = el.open; if (open) load(); });
    // đang có việc / gói cũ: mở sẵn mục để thấy tiến độ, tóm tắt
    api('/api/export-ae').then(st => { if (st?.job && ['queued', 'running'].includes(st.job.state)) el.open = true; paint(st); }).catch(() => {});
  }
  S.onReady?.(() => $('#export')?.addEventListener('click', () => setTimeout(mount, 0)));
})();
