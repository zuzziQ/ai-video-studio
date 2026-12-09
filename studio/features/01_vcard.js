// Thẻ video dùng chung (S48 M368): lưới thumbnail theo khổ video, nhãn trạng thái màu, lọc / sắp xếp / lưới↔dòng, gom mục "không còn".
// Học Frame.io / Canva / Resolve / Final Cut (docs/plans/giao-dien-moi.md mục 2): trạng thái là nhãn màu trên ảnh, một nút chính, thao tác phụ ⋯.
// Studio.vcard: { card(item, o) → html, mount(host, o) → {refresh(), destroy()} }. Lõi thuần: 01_vcard.core.js (VCardCore).
// mount(host, {items: () => item[], card: item => html, brands: [[id, tên]], key: 'tên khoá lưu lựa chọn', emptyHtml, noneHtml,
//   view: 'grid'|'list' mặc định, compact: true cho panel hẹp, goneLabel: n => chữ, onClean: items => void}). Thẻ giữ tên lớp pcw / pc / th / nm / mt / bd / pm để trang chủ nối sự kiện như cũ.
(() => {
  const S = window.Studio, C = window.VCardCore, esc = S.esc;
  const st = document.createElement('style');
  st.textContent = `
  .vc { --vh: 150px; }
  .vc .vbar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 0 0 12px; }
  .vc .vbar input[type=search] { width: 200px; max-width: 100%; height: 32px; font-size: 12px; }
  .vc .vbar select { height: 32px; font-size: 12px; max-width: 170px; }
  .vc .vchips { display: flex; flex-wrap: wrap; gap: 4px; flex: 1; min-width: 0; }
  .vc .vchips button { height: 28px; padding: 0 10px; font-size: 12px; border-radius: 14px; background: var(--bg2); border: 1px solid var(--line); color: var(--tx2); cursor: pointer; }
  .vc .vchips button small { margin-left: 4px; color: var(--tx3); font-variant-numeric: tabular-nums; }
  .vc .vchips button:hover { border-color: var(--line2); color: var(--tx); }
  .vc .vchips button.on { background: var(--acc-soft); border-color: var(--acc-line); color: var(--tx); }
  .vc .vview { display: inline-flex; border: 1px solid var(--line); border-radius: var(--r); overflow: hidden; }
  .vc .vview button { width: 32px; height: 30px; padding: 0; border: 0; background: var(--bg2); color: var(--tx3); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
  .vc .vview button.on { background: var(--bg3); color: var(--tx); }
  .vc .vgrid { display: flex; flex-wrap: wrap; gap: 16px 12px; align-items: flex-start; }
  .vc .pcw { position: relative; min-width: 0; } .vc .pcw[hidden] { display: none; }
  .vc .pc { all: unset; box-sizing: border-box; cursor: pointer; display: flex; flex-direction: column; gap: 4px; min-width: 0; border-radius: var(--r); }
  .vc .pc .th { position: relative; display: block; height: var(--vh); aspect-ratio: 16 / 10; border-radius: var(--r); overflow: hidden; background: var(--bg3); border: 1px solid var(--line); }
  .vc .pc .th.v { aspect-ratio: 3 / 4; } .vc .pc .th.s { aspect-ratio: 1 / 1; }
  .vc .pc:hover .th, .vc .pc:focus-visible .th { border-color: var(--acc-line); } .vc .pc.cur .th { border-color: var(--acc); }
  .vc .pc .th img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .vc .pc .th > .ti { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 28px; color: var(--tx3); }
  .vc .pc .th.wait { animation: vc-pulse 1.4s ease-in-out infinite; } @keyframes vc-pulse { 50% { opacity: .55; } }
  .vc .pc .bd { position: absolute; display: flex; gap: 4px; align-items: center; padding: 2px 6px; border-radius: var(--rs); font-size: 12px; line-height: 16px; background: rgb(var(--color-scrim) / .72); color: rgb(var(--color-fg-on-media)); max-width: calc(100% - 12px); white-space: nowrap; overflow: hidden; }
  .vc .pc .bd.tl { top: 6px; left: 6px; } .vc .pc .bd.br { bottom: 6px; right: 6px; font-variant-numeric: tabular-nums; }
  .vc .pc .bd.st::before { content: ''; width: 7px; height: 7px; border-radius: 50%; background: var(--tx3); flex: none; }
  .vc .pc .bd.st-acc::before { background: var(--acc); } .vc .pc .bd.st-ok::before { background: var(--ok); }
  .vc .pc .bd.st-warn::before { background: rgb(var(--color-warning)); } .vc .pc .bd.st-bad::before { background: rgb(var(--color-danger)); }
  .vc .pc .nm { margin-top: 4px; padding-right: 26px; font-size: 13px; font-weight: 600; color: var(--tx); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .vc .pc small { display: block; padding-right: 26px; font-size: 12px; color: var(--tx3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .vc .pc small.set { color: var(--tx2); } .vc .pc small .ti { font-size: 12px; vertical-align: -2px; } .vc .pc.gone small.mt { color: rgb(var(--color-warning)); }
  .vc .pc.gone .th { opacity: .6; }
  .vc .vgrid:not(.list) .pc .nm, .vc .vgrid:not(.list) .pc small { width: 0; min-width: 100%; } /* bề rộng thẻ do ảnh quyết định, tên dài chỉ cắt bằng … */
  .vc .pm { position: absolute; right: 0; bottom: 2px; width: 24px; height: 24px; padding: 0; display: flex; align-items: center; justify-content: center; border-radius: var(--rs); color: var(--tx3); background: none; border: 0; cursor: pointer; }
  .vc .pm:hover, .vc .pm:focus-visible, .vc .pm.on { color: var(--tx); background: var(--bg3); }
  .vc .pcx { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; } .vc .pcx:empty { display: none; }
  .vc .vgrid.list .pcw { display: grid; grid-template-columns: minmax(0, 1fr); } .vc .vgrid.list .pcx { padding: 0 6px 6px; margin: 0; }
  .vc.cmp .vbar input[type=search] { width: 100%; } .vc.cmp .vbar select { flex: 1; max-width: none; }
  .vc .vgrid.list { display: grid; gap: 4px; }
  .vc .vgrid.list .pc { flex-direction: row; align-items: center; gap: 12px; padding: 6px 36px 6px 6px; border: 1px solid transparent; }
  .vc .vgrid.list .pc:hover, .vc .vgrid.list .pc:focus-visible { background: var(--bg2); border-color: var(--line); }
  .vc .vgrid.list .pc .th, .vc .vgrid.list .pc .th.v, .vc .vgrid.list .pc .th.s { width: 96px; height: 60px; aspect-ratio: auto; flex: none; }
  .vc .vgrid.list .pc .nm, .vc .vgrid.list .pc small { margin: 0; padding: 0; }
  .vc .vgrid.list .pc .nm { flex: 1 1 220px; min-width: 0; } .vc .vgrid.list .pc small { flex: 0 1 220px; min-width: 0; }
  .vc .vgrid.list .pm { right: 8px; bottom: 50%; transform: translateY(50%); }
  @media (hover: hover) { .vc .vgrid:not(.list) .pm { opacity: 0; } .vc .pcw:hover .pm, .vc .pm:focus-visible, .vc .pm.on { opacity: 1; } }
  .vc .vnone, .vc .vempty { font-size: 12px; color: var(--tx3); padding: 12px; border: 1px dashed var(--line2); border-radius: var(--r); }
  .vc .vnone[hidden] { display: none; }
  .vc .vgone { margin-top: 16px; border: 1px solid var(--line); border-radius: var(--r); background: var(--bg1, transparent); }
  .vc .vgone > summary { display: flex; gap: 8px; align-items: center; padding: 8px 12px; font-size: 12px; color: var(--tx2); cursor: pointer; list-style: none; }
  .vc .vgone > summary::-webkit-details-marker { display: none; } .vc .vgone > summary .go { flex: 1; }
  .vc .vgone > summary button { height: 26px; font-size: 12px; }
  .vc .vgone .vgrid { padding: 4px 12px 12px; }
  @media (max-width: 720px) { .vc .vbar input[type=search] { width: 100%; } .vc .vbar select { flex: 1; max-width: none; } .vc { --vh: 120px; } }
  .vc .pc .th .stp { position: absolute; inset: 0; background-repeat: no-repeat; background-size: 800% 100%; opacity: 0; pointer-events: none; transition: opacity var(--duration-fast) var(--ease-standard); }
  .vc .pc .th .stp.on { opacity: 1; }
  `;
  document.head.appendChild(st);

  // S48 M384: rê chuột ngang trên ảnh thẻ có data-strip thì lướt qua dải STRIP_N khung (tải một lần khi rê lần đầu; chạm / bàn phím không dùng).
  const STRIP_N = 8;
  const stripOf = th => {
    let el = th.querySelector(':scope > .stp'); if (el) return el;
    el = document.createElement('span'); el.className = 'stp'; th.appendChild(el);
    const im = new Image(); im.onload = () => { el.style.backgroundImage = `url("${th.dataset.strip}")`; el.dataset.ok = '1'; if (th.matches(':hover')) el.classList.add('on'); };
    im.onerror = () => { el.dataset.bad = '1'; }; im.src = th.dataset.strip;
    return el;
  };
  document.addEventListener('mousemove', e => {
    const th = e.target.closest?.('.vc .pc .th[data-strip]'); if (!th) return;
    const el = stripOf(th); if (el.dataset.bad) return;
    const r = th.getBoundingClientRect(), f = r.width ? Math.min(STRIP_N - 1, Math.max(0, Math.floor((e.clientX - r.left) / r.width * STRIP_N))) : 0;
    el.style.backgroundPosition = `${(f / (STRIP_N - 1)) * 100}% 50%`;
    if (el.dataset.ok) el.classList.add('on');
  });
  document.addEventListener('mouseout', e => { const th = e.target.closest?.('.vc .pc .th[data-strip]'); if (th && !th.contains(e.relatedTarget)) th.querySelector(':scope > .stp')?.classList.remove('on'); });

  // Thẻ một mục. o: {strip: url dải khung ngang STRIP_N khung (S48 M384: rê chuột lướt khung), extra: html thêm dưới thẻ (nút thao tác của nơi dùng, S48 M378), thumb: html ảnh (rỗng = biểu tượng theo trạng thái), meta: chuỗi dòng phụ, badge: html nhãn góc trên-phải thêm, menu: false để bỏ ⋯}
  function card(it, o = {}) {
    const si = C.statusInfo(it), cur = (si.id === 'edit' && it.current) || !!it.sel; // sel: mục đang chọn ở danh sách có khung chi tiết (S48 M383)
    const wait = !o.thumb && it.thumbPending;
    const img = o.thumb || (it.gone ? '<i class="ti ti-folder-off"></i>' : wait ? '' : '<i class="ti ti-movie"></i>');
    const meta = o.meta != null ? o.meta : it.gone ? 'Thư mục không còn trên máy' : [it.kho, it.when].filter(Boolean).join(' · ');
    const lbl = it.label || (it.current ? 'Đang sửa' : si.id === 'edit' && it.open ? 'Đang mở' : si.label);
    const q = C.fold(`${it.name || ''} ${it.set || ''} ${it.kho || ''}`);
    return `<div class="pcw" data-q="${esc(q)}" data-b="${esc(it.brand || '')}" data-st="${si.id}"><button class="pc${cur ? ' cur' : ''}${it.gone ? ' gone' : ''}" data-r="${esc(it.i)}" title="${esc(it.set ? `${it.set} · ${it.name}` : it.name)}">
      <span class="th${it.aspect === 'v' || it.aspect === 's' ? ' ' + it.aspect : ''}${wait ? ' wait' : ''}"${o.strip ? ` data-strip="${esc(o.strip)}"` : ''}>${img}
        <span class="bd tl st st-${si.tone}" title="${esc(si.label)}">${esc(lbl)}</span>${C.fmtDur(it.dur) ? `<span class="bd br">${C.fmtDur(it.dur)}</span>` : ''}</span>
      <span class="nm">${esc(it.name)}</span>
      ${it.set ? `<small class="set"><i class="ti ti-stack-2"></i> ${esc(it.set)}${it.more ? ` · +${it.more} clip` : ''}</small>` : ''}<small class="mt">${esc(meta)}</small></button>
      ${o.extra ? `<div class="pcx">${o.extra}</div>` : ''}${o.menu === false ? '' : `<button class="pm" data-m="${esc(it.i)}" title="Thao tác với ${esc(it.name)}" aria-label="Thao tác với ${esc(it.name)}" aria-haspopup="menu"><i class="ti ti-dots"></i></button>`}</div>`;
  }

  function mount(host, o) {
    const key = 'avs.vcard.' + (o.key || 'x');
    let P = C.prefs(localStorage.getItem(key), o.view ? { view: o.view } : {}), q = '', brand = '*';
    const save = () => { try { localStorage.setItem(key, JSON.stringify(P)); } catch { /* lưu lựa chọn là phụ */ } };
    host.classList.add('vc'); if (o.compact) host.classList.add('cmp');
    const all = () => o.items() || [];
    const brands = o.brands || [];
    host.innerHTML = `<div class="vbar">
        ${o.search === false ? '' : '<input type="search" class="vq" placeholder="Tìm theo tên" title="Gõ có dấu hay không dấu đều được" aria-label="Tìm theo tên">'}
        <div class="vchips" role="group" aria-label="Lọc theo trạng thái"></div>
        ${brands.length > 1 ? `<select class="vb" aria-label="Lọc theo thương hiệu"><option value="*">Mọi thương hiệu</option>${brands.map(([id, t]) => `<option value="${esc(id)}">${esc(t)}</option>`).join('')}</select>` : ''}
        <select class="vs" aria-label="Sắp xếp">${C.SORTS.map(([id, t]) => `<option value="${id}">${t}</option>`).join('')}</select>
        <span class="vview" role="group" aria-label="Kiểu hiển thị"><button type="button" data-v="grid" title="Lưới ảnh" aria-label="Lưới ảnh"><i class="ti ti-layout-grid"></i></button><button type="button" data-v="list" title="Danh sách" aria-label="Danh sách"><i class="ti ti-list"></i></button></span>
      </div>
      <div class="vlist"></div><div class="vnone" hidden>${o.noneHtml || 'Không có video khớp. Thử tên khác hoặc chọn Tất cả.'}</div><div class="vgonebox"></div>`;
    const $q = host.querySelector('.vq'), $chips = host.querySelector('.vchips'), $list = host.querySelector('.vlist'), $none = host.querySelector('.vnone'), $gone = host.querySelector('.vgonebox');
    host.querySelector('.vs').value = P.sort;

    function paint() {
      const items = all();
      if (!items.length) { host.querySelector('.vbar').hidden = true; $list.innerHTML = o.emptyHtml || '<div class="vempty">Chưa có video nào.</div>'; $none.hidden = true; $gone.innerHTML = ''; return; }
      host.querySelector('.vbar').hidden = false;
      const base = C.filter(items, { q, brand }), cs = C.counts(base);
      if (P.status !== '*' && !cs.some(c => c.id === P.status)) P.status = '*';
      $chips.innerHTML = [['*', 'Tất cả', base.length], ...cs.map(c => [c.id, c.label, c.n])]
        .map(([id, t, n]) => `<button type="button" data-s="${id}" class="${P.status === id ? 'on' : ''}" aria-pressed="${P.status === id}">${t}<small>${n}</small></button>`).join('');
      for (const b of host.querySelectorAll('.vview button')) b.classList.toggle('on', b.dataset.v === P.view);
      // mục "không còn" gom vào dải thu gọn bên dưới, trừ khi đang lọc đúng trạng thái đó
      const shown = C.sort(C.filter(items, { q, brand, status: P.status }), P.sort);
      const { live, gone } = P.status === 'gone' ? { live: shown, gone: [] } : C.partition(shown);
      $list.innerHTML = live.length ? `<div class="vgrid${P.view === 'list' ? ' list' : ''}">${live.map(o.card).join('')}</div>` : '';
      $none.hidden = !!(live.length || gone.length);
      $gone.innerHTML = gone.length ? `<details class="vgone"${gone.length <= 2 ? ' open' : ''}><summary><i class="ti ti-folder-off"></i><span class="go">${esc(o.goneLabel ? o.goneLabel(gone.length) : `${gone.length} mục không còn trên máy`)}</span>${o.onClean ? '<button type="button" class="ghost" data-clean>Gỡ hết khỏi danh sách</button>' : ''}</summary>
        <div class="vgrid${P.view === 'list' ? ' list' : ''}">${gone.map(o.card).join('')}</div></details>` : '';
    }
    host.addEventListener('input', e => { if ($q && e.target === $q) { q = $q.value; paint(); } });
    host.addEventListener('change', e => {
      if (e.target.classList.contains('vb')) { brand = e.target.value; paint(); }
      if (e.target.classList.contains('vs')) { P.sort = e.target.value; save(); paint(); }
    });
    host.addEventListener('click', e => {
      const s = e.target.closest('.vchips [data-s]'); if (s) { P.status = s.dataset.s; save(); return paint(); }
      const v = e.target.closest('.vview [data-v]'); if (v) { P.view = v.dataset.v; save(); return paint(); }
      if (e.target.closest('[data-clean]')) { e.preventDefault(); const g = all().filter(it => C.statusOf(it) === 'gone'); if (g.length) o.onClean(g); }
    });
    paint();
    return { refresh: paint, destroy() { host.classList.remove('vc'); host.innerHTML = ''; } };
  }

  S.vcard = { card, mount };
})();
