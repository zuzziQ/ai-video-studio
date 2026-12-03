// Dẫn đường cho người mới (S46 M362). Lõi thuần: 98_newflow.core.js.
//   Trang chủ: dự án đang tạo hiện thành thẻ có tiến độ ở "Dự án gần đây" (trước chỉ có % trên chuông nên trông như không chạy).
//   Nút Tiếp: chân ngăn thư viện; ngăn đang đóng (Cơ bản) thì nằm cuối thanh điều khiển dưới khung xem.
// Studio.newflow: { paintHome() } — 02_onboarding.js gọi mỗi lần dựng trang chủ.
(() => {
  const S = window.Studio, C = window.NewFlowCore, J = window.JobsCore, esc = S.esc, $ = S.$;
  if (!C || !J || !S.jobs) return;
  const st = document.createElement('style');
  st.textContent = `.nf-card { display: flex; align-items: center; gap: var(--space-3); margin-bottom: var(--space-3); padding: var(--space-3) var(--space-4); min-width: 0;
      background: rgb(var(--color-surface-raised)); border: 1px solid rgb(var(--color-accent-text) / .55); border-radius: var(--radius-card); color: rgb(var(--color-fg)); }
    .nf-card.is-err { border-color: rgb(var(--color-danger) / .6); background: rgb(var(--color-danger) / .1); }
    .nf-card > .ti { flex: none; font-size: var(--text-xl); color: rgb(var(--color-accent-text)); } .nf-card.is-err > .ti { color: rgb(var(--color-danger-text)); }
    .nf-b { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: var(--space-1); }
    .nf-b b { font-size: var(--text-sm); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .nf-b span { font-size: var(--text-xs); color: rgb(var(--color-fg-muted)); overflow-wrap: anywhere; }
    .nf-bar { height: var(--space-1); background: rgb(var(--color-surface-hover)); border-radius: var(--radius-pill); overflow: hidden; }
    .nf-bar i { display: block; height: 100%; width: var(--w, 0%); background: rgb(var(--color-accent-text)); transition: width .3s; }
    .nf-pct { flex: none; font-size: var(--text-sm); font-weight: 600; font-variant-numeric: tabular-nums; }
    .nf-foot { flex: none; display: flex; align-items: center; gap: var(--space-2); padding: var(--space-2) var(--space-3); border-top: 1px solid rgb(var(--color-line)); }
    .nf-foot[hidden], #nf-next[hidden] { display: none; }
    .nf-foot span { flex: 1; min-width: 0; font-size: var(--text-xs); color: rgb(var(--color-fg-muted)); }
    .nf-foot button, #nf-next { flex: none; height: var(--h-md); padding: 0 var(--space-3); gap: var(--space-1); font-size: var(--text-xs); white-space: nowrap; }
    body[data-lib="flyout"][data-libopen] #nf-next, body[data-lib]:not([data-lib="flyout"]) #nf-next { display: none; }
    @container ctl (max-width: 640px) { #nf-next { padding: 0 var(--space-1); } #nf-next span, #controls:has(#nf-next:not([hidden])) #aspect2 { display: none; } }`;
  document.head.appendChild(st);

  // ---------- trang chủ ----------
  let key = '';
  function paintHome() {
    const home = document.getElementById('onb-home'); if (!home) { key = ''; return; }
    const v = C.newCard(S.jobs.cards(), J.view), anchor = home.querySelector('.rhd');
    let el = home.querySelector('.nf-card');
    const empty = home.querySelector('.in > .empty:not(#onb-none)');
    if (empty) empty.hidden = !!v;
    if (!v || !anchor) { el?.remove(); key = ''; return; }
    const k = `${v.id}|${v.phase}`;
    if (!el || k !== key) {
      el?.remove(); key = k;
      el = document.createElement('div'); el.className = 'nf-card' + (v.phase === 'err' ? ' is-err' : ''); el.setAttribute('role', v.phase === 'err' ? 'alert' : 'status');
      el.innerHTML = `<i class="ti ${v.phase === 'err' ? 'ti-alert-triangle' : 'ti-loader-2 spin'}" aria-hidden="true"></i>
        <div class="nf-b"><b>${v.phase === 'err' ? 'Chưa tạo được' : 'Đang tạo'}: ${esc(v.name)}</b><span class="nf-l" aria-live="off"></span>${v.phase === 'run' ? '<div class="nf-bar" aria-hidden="true"><i></i></div><span>Xong sẽ tự mở dự án.</span>' : ''}</div>
        ${v.phase === 'run' ? '<span class="nf-pct" aria-live="off"></span>' : '<button data-nf="jobs"><i class="ti ti-list-details"></i> Xem chi tiết</button>'}`;
      el.querySelector('[data-nf=jobs]')?.addEventListener('click', e => { e.stopPropagation(); S.jobs.show(); });
      anchor.after(el);
      el.scrollIntoView({ block: 'nearest' });
    }
    el.querySelector('.nf-l').textContent = v.line;
    const p = el.querySelector('.nf-pct'); if (p) p.textContent = v.pct + '%';
    el.querySelector('.nf-bar i')?.style.setProperty('--w', v.pct + '%');
  }
  S.jobs.on(paintHome);

  // ---------- nút Tiếp ----------
  const foot = document.createElement('div'); foot.className = 'nf-foot'; foot.hidden = true;
  foot.innerHTML = '<span></span><button type="button"></button>';
  $('#lib')?.appendChild(foot);
  const bar = document.createElement('button'); bar.id = 'nf-next'; bar.type = 'button'; bar.className = 'sec'; bar.hidden = true;
  document.querySelector('#controls .cr')?.prepend(bar);
  const go = () => { const id = foot.dataset.next; if (id) S.workflow?.openStep(id); };
  foot.querySelector('button').addEventListener('click', go); bar.addEventListener('click', go);
  function paintNext() {
    const wf = S.workflow, cur = wf?.step;
    const left = S.TL && cur && S.nextStep?.state && wf.STEPS.some(s => s[0] === cur) ? (S.stepScore?.view(cur)?.fail || []).filter(f => !f.opt).length : 0;
    const n = S.TL ? C.nextStep(wf?.STEPS, cur, left) : null;
    foot.hidden = bar.hidden = !n;
    if (!n) return;
    foot.dataset.next = n.id;
    foot.querySelector('span').textContent = n.hint;
    const b = foot.querySelector('button'), h = `${esc(n.label)} <i class="ti ti-arrow-right" aria-hidden="true"></i>`;
    if (b.innerHTML !== h) b.innerHTML = h;
    b.className = n.ready ? 'primary' : 'sec';
    bar.innerHTML = `<span>${esc(n.label)}</span> <i class="ti ti-arrow-right" aria-hidden="true"></i>`;
    bar.title = `${n.label}. ${n.hint}`; bar.setAttribute('aria-label', n.label);
  }
  S._rail?.push(() => setTimeout(paintNext, 0)); // đổi bước / panel
  S.nextStep?._paint?.push(paintNext); // điểm bước vừa đọc lại
  S.onReady(paintNext);

  S.newflow = { paintHome };
})();
