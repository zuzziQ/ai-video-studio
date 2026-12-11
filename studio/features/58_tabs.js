// S18 M129: dự án đang mở (kiểu tab timeline của Premiere / tab dự án của CapCut). S48 M370: gom thành nút "Dự án ▾" trên thanh
// trên (menu liệt kê dự án, đóng từng cái, dòng "n dự án không còn trên máy"); dải tab 32 px chỉ hiện khi dự án nằm trong một bộ clip. Bấm tab = lưu dự án đang sửa rồi mở tab kia trong cửa sổ này (trạng thái giao diện từng tab giữ ở
// Studio.saveTabUI); Ctrl/⌘ + bấm hoặc bấm chuột giữa = mở trong cửa sổ trình duyệt mới, sửa song song. × đóng tab (không xoá
// dự án). + mở trang chủ để mở thêm dự án. Kéo thả để đổi thứ tự. Chấm xoay = dự án đang chạy tác vụ (xuất, QC…).
// Clip cắt từ cùng một video dài là một NHÓM (kiểu nhóm tab của Chrome): nhãn màu "tên bộ n/N" có ‹ › sang clip trước / sau
// (thay tab đang xem tại chỗ, nhóm không phình ra) và mở danh sách cả bộ (57_clipset.js); tab của nhóm gạch chân cùng màu.
// Server: studio/routes/58_tabs.mjs + studio/tabs.mjs; mỗi request mang mã tab (studio/auth.js, X-AVS-Project).
'use strict';
(() => {
  const S = Studio, { esc, toast } = S;
  const api = (u, b) => S.api(u, b).catch(e => ({ error: e.message }));
  let TABS = [], moving = false, timer = null, dragId = null;

  const css = document.createElement('style');
  css.textContent = `
  #ptabs { position: absolute; top: var(--top-h); left: 0; right: 0; height: 32px; display: flex; align-items: stretch; gap: 2px; padding: 0 var(--space-3);
    background: rgb(var(--color-canvas)); border-bottom: 1px solid rgb(var(--color-line)); z-index: 4; overflow-x: auto; scrollbar-width: none; }
  #ptabs[hidden] { display: none; }
  body.has-ptabs main { top: calc(var(--top-h) + 32px); }
  .ptab { display: inline-flex; align-items: center; gap: var(--space-1); max-width: 220px; min-width: 0; flex: 0 1 auto; padding: 0 var(--space-1) 0 var(--space-3);
    border: 0; border-radius: var(--radius-control) var(--radius-control) 0 0; background: transparent; color: rgb(var(--color-fg-muted)); font-size: var(--text-2xs); cursor: pointer; }
  .ptab:hover { background: rgb(var(--color-surface-hover)); color: rgb(var(--color-fg)); }
  .ptab.on { background: rgb(var(--color-surface)); color: rgb(var(--color-fg)); box-shadow: inset 0 2px 0 rgb(var(--color-accent)); }
  .ptab.gone { opacity: .5; text-decoration: line-through; }
  .ptab.drop { box-shadow: inset 2px 0 0 rgb(var(--color-accent)); }
  .ptab .nm { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .ptab .x { flex: none; width: 18px; height: 18px; display: inline-flex; align-items: center; justify-content: center; border-radius: var(--radius-xs); opacity: .55; }
  .ptab .x:hover { opacity: 1; background: rgb(var(--color-surface-raised)); }
  .ptab .busy { flex: none; color: rgb(var(--color-accent-text)); }
  #ptabs .padd { flex: none; border: 0; background: transparent; color: rgb(var(--color-fg-subtle)); padding: 0 var(--space-2); cursor: pointer; }
  #ptabs .padd:hover { color: rgb(var(--color-fg)); }
  .pgrp { --g: var(--color-accent); flex: none; display: inline-flex; align-items: center; gap: 0; margin: 4px 2px 4px var(--space-2); padding: 0 2px; border-radius: var(--radius-pill);
    background: rgb(var(--g) / .16); color: rgb(var(--color-fg)); font-size: var(--text-2xs); }
  .pgrp:first-child { margin-left: 0; }
  .pgrp button { border: 0; background: transparent; color: inherit; height: 22px; padding: 0 var(--space-1); display: inline-flex; align-items: center; gap: var(--space-1); cursor: pointer; border-radius: var(--radius-pill); white-space: nowrap; }
  .pgrp button:hover:not(:disabled) { background: rgb(var(--g) / .22); }
  .pgrp button:disabled { opacity: .35; cursor: default; }
  .pgrp .gl { max-width: 160px; overflow: hidden; text-overflow: ellipsis; } .pgrp b { font-weight: 600; }
  .ptab.ing { box-shadow: inset 0 -2px 0 rgb(var(--g) / .7); }
  .ptab.ing.on { box-shadow: inset 0 2px 0 rgb(var(--color-accent)), inset 0 -2px 0 rgb(var(--g) / .7); }
  #ptsw { flex: none; display: inline-flex; align-items: center; gap: var(--space-1); height: 28px; padding: 0 var(--space-2); font-size: var(--text-xs); }
  #ptsw[hidden], #ptmenu[hidden] { display: none; }
  #ptmenu { position: fixed; z-index: 40; min-width: 240px; max-width: min(360px, calc(100vw - 16px)); max-height: 60vh; overflow: auto; padding: var(--space-1);
    background: rgb(var(--color-surface-raised)); border: 1px solid rgb(var(--color-line)); border-radius: var(--radius-control); box-shadow: var(--shadow-raised); }
  #ptmenu .pmi { display: flex; align-items: center; gap: var(--space-2); padding: 0 var(--space-1) 0 var(--space-2); height: 32px; border-radius: var(--radius-xs); cursor: pointer; font-size: var(--text-xs); color: rgb(var(--color-fg)); }
  #ptmenu .pmi:hover, #ptmenu .pmi:focus-visible { background: rgb(var(--color-surface-hover)); outline: none; }
  #ptmenu .pmi.on { color: rgb(var(--color-accent-text)); }
  #ptmenu .pmi .nm { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #ptmenu .pmi .x { flex: none; width: 24px; height: 24px; display: inline-flex; align-items: center; justify-content: center; border-radius: var(--radius-xs); opacity: .55; }
  #ptmenu .pmi .x:hover { opacity: 1; background: rgb(var(--color-surface)); }
  #ptmenu .pmi.add { color: rgb(var(--color-fg-muted)); border-top: 1px solid rgb(var(--color-line)); border-radius: 0 0 var(--radius-xs) var(--radius-xs); margin-top: var(--space-1); }
  #ptmenu .pmd { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); padding: var(--space-1) var(--space-2); font-size: var(--text-xs); color: rgb(var(--color-fg-subtle)); }
  #ptmenu .pmd button { border: 0; background: transparent; color: rgb(var(--color-accent-text)); cursor: pointer; font-size: var(--text-xs); }
  .g0 { --g: var(--color-accent); } .g1 { --g: var(--color-audio); } .g2 { --g: var(--color-success); } .g3 { --g: var(--color-warning); }`;
  document.head.appendChild(css);

  const bar = document.createElement('div');
  bar.id = 'ptabs'; bar.hidden = true; bar.setAttribute('role', 'tablist'); bar.setAttribute('aria-label', 'Dự án đang mở');
  document.querySelector('#top')?.after(bar);

  const me = () => window.avsProject?.id || S.META?.pid || '';
  // màu nhóm cố định theo mã bộ (4 màu token)
  const gcls = key => 'g' + (parseInt(String(key).slice(0, 6), 16) % 4);
  const tabHTML = (t, g) => `<div class="ptab ${t.id === me() ? 'on' : ''} ${t.exists ? '' : 'gone'} ${g ? 'ing ' + g : ''}" role="tab" tabindex="0" draggable="true"
        aria-selected="${t.id === me()}" data-id="${t.id}" title="${esc(t.name)} · ${esc(t.parent)}${t.busy ? `\nĐang chạy: ${esc(t.busy)}` : ''}${t.exists ? '\nCtrl/⌘ + bấm: mở trong cửa sổ mới' : '\nThư mục dự án không còn'}">
        ${t.busy ? '<i class="ti ti-loader-2 spin busy"></i>' : ''}<span class="nm">${esc(t.name)}</span>
        <span class="x" role="button" aria-label="Đóng tab ${esc(t.name)}" title="Đóng tab (dự án vẫn còn trên máy)"><i class="ti ti-x"></i></span></div>`;
  function groupHTML(set, tabs) {
    const g = gcls(set.key), here = tabs.some(t => t.id === me()), cs = here ? S.clipset?.set : null;
    const cur = cs ? cs.cur : set.cur, n = cs ? cs.n : set.n;
    const nav = d => here && S.clipset?.step(d);
    return `<div class="pgrp ${g}" data-key="${esc(set.key)}" role="group" aria-label="Bộ clip ${esc(set.name)}">
        ${here ? `<button data-g="prev" title="Clip trước trong bộ" aria-label="Clip trước" ${nav(-1) ? '' : 'disabled'}><i class="ti ti-chevron-left"></i></button>` : ''}
        <button data-g="list" aria-haspopup="dialog" title="${n} clip cắt từ “${esc(set.name)}”${here ? ' — bấm để xem cả bộ' : ' — bấm để mở'}"><i class="ti ti-stack-2"></i><span class="gl">${esc(set.name)}</span>
          <b>${here ? `${cur + 1}/${n}` : `${tabs.length}/${n}`}</b>${here ? '<i class="ti ti-chevron-down"></i>' : ''}</button>
        ${here ? `<button data-g="next" title="Clip sau trong bộ" aria-label="Clip sau" ${nav(1) ? '' : 'disabled'}><i class="ti ti-chevron-right"></i></button>` : ''}</div>`
      + tabs.map(t => tabHTML(t, g)).join('');
  }
  // S48 M370: dải tab 32 px chỉ còn khi dự án đang xem nằm trong một bộ clip (cần ‹ › và danh sách cả bộ). Còn lại, các dự án đang
  // mở gom vào nút "Dự án ▾" trên thanh trên; tab mà thư mục không còn gom thành một dòng "n dự án không còn" kèm nút đóng hết.
  const liveTabs = () => TABS.filter(t => t.exists !== false);
  const deadTabs = () => TABS.filter(t => t.exists === false);
  const swBtn = document.createElement('button');
  swBtn.id = 'ptsw'; swBtn.className = 'ghost'; swBtn.hidden = true; swBtn.setAttribute('aria-haspopup', 'menu'); swBtn.setAttribute('aria-expanded', 'false');
  document.querySelector('#top .proj')?.after(swBtn);
  const menu = document.createElement('div');
  menu.id = 'ptmenu'; menu.hidden = true; menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', 'Dự án đang mở');
  document.body.appendChild(menu);
  const menuHTML = () => {
    const live = liveTabs(), dead = deadTabs();
    const row = t => `<div class="pmi ${t.id === me() ? 'on' : ''}" role="menuitem" tabindex="0" data-id="${t.id}" title="${esc(t.parent || t.name)}${t.busy ? `\nĐang chạy: ${esc(t.busy)}` : ''}">
        ${t.busy ? '<i class="ti ti-loader-2 spin busy"></i>' : `<i class="ti ${t.id === me() ? 'ti-check' : 'ti-folder'}"></i>`}<span class="nm">${esc(t.name)}</span>
        <span class="x" role="button" aria-label="Đóng ${esc(t.name)}" title="Đóng (dự án vẫn còn trên máy)"><i class="ti ti-x"></i></span></div>`;
    return live.map(row).join('')
      + (dead.length ? `<div class="pmd"><span>${dead.length} dự án không còn trên máy</span><button data-a="clean">Đóng hết</button></div>` : '')
      + '<div class="pmi add" role="menuitem" tabindex="0" data-a="add"><i class="ti ti-plus"></i><span class="nm">Mở thêm dự án…</span></div>';
  };
  const closeMenu = () => { menu.hidden = true; swBtn.setAttribute('aria-expanded', 'false'); };
  function openMenu() {
    menu.innerHTML = menuHTML(); menu.hidden = false; swBtn.setAttribute('aria-expanded', 'true');
    const r = swBtn.getBoundingClientRect(); menu.style.left = Math.max(8, Math.min(r.left, innerWidth - menu.offsetWidth - 8)) + 'px'; menu.style.top = r.bottom + 4 + 'px';
    menu.querySelector('.pmi.on, .pmi')?.focus();
  }
  swBtn.addEventListener('click', () => (menu.hidden ? openMenu() : closeMenu()));
  document.addEventListener('mousedown', e => { if (!menu.hidden && !menu.contains(e.target) && !swBtn.contains(e.target)) closeMenu(); });
  menu.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeMenu(); swBtn.focus(); return; }
    const it = [...menu.querySelectorAll('.pmi')], i = it.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); it[(i + 1) % it.length]?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); it[(i + it.length - 1) % it.length]?.focus(); }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); document.activeElement?.click?.(); }
    if (e.key === 'Delete') { const id = document.activeElement?.dataset?.id; if (id) { closeMenu(); close(id); } }
  });
  menu.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'add') { closeMenu(); return S.openHome?.(); }
    if (a === 'clean') { for (const t of deadTabs()) await api('/api/tabs/close', { id: t.id }); closeMenu(); return refresh(); }
    const it = e.target.closest('.pmi[data-id]'); if (!it) return;
    closeMenu();
    if (e.target.closest('.x')) return close(it.dataset.id);
    go(it.dataset.id, e.ctrlKey || e.metaKey);
  });
  function paintSwitcher() {
    const live = liveTabs(), dead = deadTabs(), cur = live.find(t => t.id === me());
    const show = live.length >= 2 || dead.length > 0 || (live.length === 1 && !cur);
    swBtn.hidden = !show;
    if (show) {
      swBtn.innerHTML = `<i class="ti ti-layout-list"></i><span>${live.length}</span><i class="ti ti-chevron-down"></i>`;
      swBtn.title = `${live.length} dự án đang mở${dead.length ? ` · ${dead.length} không còn trên máy` : ''}`;
      swBtn.setAttribute('aria-label', swBtn.title);
    }
    if (!menu.hidden) { if (show) menu.innerHTML = menuHTML(); else closeMenu(); }
  }
  function paint() {
    const inSet = !!(S.clipset?.set) || TABS.some(t => t.id === me() && t.set);
    paintSwitcher();
    const show = inSet;
    bar.hidden = !show; document.body.classList.toggle('has-ptabs', show);
    if (!show) return requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    // tab liền nhau cùng bộ → một nhóm (server đã xếp chúng đứng cạnh nhau)
    let html = '';
    const tabs = liveTabs();
    for (let i = 0; i < tabs.length;) {
      const t = tabs[i];
      if (!t.set) { html += tabHTML(t, ''); i++; continue; }
      let j = i; while (j < tabs.length && tabs[j].set?.key === t.set.key) j++;
      html += groupHTML(t.set, tabs.slice(i, j)); i = j;
    }
    bar.innerHTML = html + '<button class="padd" title="Mở thêm dự án (trang chủ)" aria-label="Mở thêm dự án"><i class="ti ti-plus"></i></button>';
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize'))); // sân khấu / timeline đo lại khi thanh tab hiện / ẩn
  }
  async function refresh() {
    const r = await api('/api/tabs');
    if (!Array.isArray(r?.tabs)) return;
    TABS = r.tabs; paint();
    clearTimeout(timer); if (TABS.some(t => t.busy)) timer = setTimeout(refresh, 4000);
  }
  // lưu dự án đang sửa trước khi rời trang; lưu hỏng thì ở lại (không bỏ mất thay đổi)
  async function leaveOk() {
    if (S.TL && S.dirty) { await S.saveNow(); if (S.dirty) { toast('Chưa lưu được dự án đang sửa — chưa chuyển tab'); return false; } }
    S.saveTabUI?.(); return true;
  }
  async function go(id, newWin) {
    if (id === me() && !newWin) return;
    const url = window.avsProject.url(id);
    if (newWin) return void window.open(url, '_blank', 'noopener');
    if (moving) return; moving = true;
    try { if (await leaveOk()) location.href = url; } finally { moving = false; }
  }
  async function close(id) {
    const t = TABS.find(x => x.id === id); if (!t) return;
    const here = id === me();
    if (here && !(await leaveOk())) return;
    const r = await api('/api/tabs/close', { id });
    if (!r.ok) return toast(r.error || 'Không đóng được tab');
    const i = TABS.indexOf(t); TABS = TABS.filter(x => x !== t);
    if (!here) return paint();
    const next = TABS[i] || TABS[i - 1];
    if (next) location.href = window.avsProject.url(next.id);
    else { paint(); S.openHome?.(); } // không còn tab nào: về trang chủ
  }

  bar.addEventListener('click', e => {
    if (e.target.closest('.padd')) return S.openHome?.();
    const gb = e.target.closest('.pgrp [data-g]');
    if (gb) {
      const grp = gb.closest('.pgrp'), a = gb.dataset.g, mine = TABS.filter(t => t.set?.key === grp.dataset.key), here = mine.some(t => t.id === me());
      if (!here) return mine[0] && go(mine[0].id, e.ctrlKey || e.metaKey); // nhóm khác: sang tab đầu của nhóm
      if (a === 'list') return S.clipset?.open(grp);
      return S.clipset?.go(S.clipset.step(a === 'next' ? 1 : -1));
    }
    const tab = e.target.closest('.ptab'); if (!tab) return;
    if (e.target.closest('.x')) return close(tab.dataset.id);
    if (tab.classList.contains('gone')) return toast('Thư mục dự án này không còn trên máy — đóng tab đi');
    go(tab.dataset.id, e.ctrlKey || e.metaKey);
  });
  bar.addEventListener('auxclick', e => { const tab = e.target.closest('.ptab'); if (e.button === 1 && tab && !tab.classList.contains('gone')) { e.preventDefault(); go(tab.dataset.id, true); } });
  bar.addEventListener('keydown', e => {
    const tab = e.target.closest('.ptab'); if (!tab) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(tab.dataset.id, e.ctrlKey || e.metaKey); }
    if (e.key === 'Delete') close(tab.dataset.id);
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') (e.key === 'ArrowRight' ? tab.nextElementSibling : tab.previousElementSibling)?.focus?.();
  });
  // kéo thả đổi thứ tự
  bar.addEventListener('dragstart', e => { dragId = e.target.closest('.ptab')?.dataset.id || null; });
  bar.addEventListener('dragover', e => { const t = e.target.closest('.ptab'); if (!dragId || !t) return; e.preventDefault(); bar.querySelectorAll('.drop').forEach(x => x.classList.remove('drop')); t.classList.add('drop'); });
  bar.addEventListener('drop', e => {
    const t = e.target.closest('.ptab'); e.preventDefault(); bar.querySelectorAll('.drop').forEach(x => x.classList.remove('drop'));
    if (!dragId || !t || t.dataset.id === dragId) return;
    const ids = TABS.map(x => x.id).filter(x => x !== dragId); ids.splice(ids.indexOf(t.dataset.id), 0, dragId);
    TABS = ids.map(id => TABS.find(x => x.id === id)); paint(); api('/api/tabs/order', { ids }); dragId = null;
  });
  // phím tắt: Ctrl/⌘ + Alt + ← / → sang tab trước / sau
  document.addEventListener('keydown', e => {
    if (!(e.altKey && (e.ctrlKey || e.metaKey)) || !['ArrowLeft', 'ArrowRight'].includes(e.key) || liveTabs().length < 2) return;
    const L = liveTabs(), i = L.findIndex(x => x.id === me()), n = L[(i + (e.key === 'ArrowRight' ? 1 : L.length - 1)) % L.length];
    if (n) { e.preventDefault(); go(n.id); }
  });
  window.addEventListener('focus', refresh); // cửa sổ khác vừa mở / đóng tab
  S.tabs = { refresh, paint, get list() { return TABS; } };
  refresh();
  const wait = setInterval(() => { if (S.META?.pid) { clearInterval(wait); refresh(); } }, 300);
  setTimeout(() => clearInterval(wait), 30000);
})();
