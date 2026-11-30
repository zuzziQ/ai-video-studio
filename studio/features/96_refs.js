// S43 M285 / M287 · panel Kênh tham khảo (route studio/routes/96_refs.mjs, lõi scripts/refs.mjs, job refscan / refdl):
//   lưu kênh (link YouTube / TikTok / Facebook / Instagram + thương hiệu) → job quét danh sách video;
//   nghiên cứu kênh: số video, trung vị lượt xem, video nổi bật (lượt xem ≥ 2 × trung vị), nhịp đăng, thời lượng, tỉ lệ Shorts;
//   lưới video sắp theo Mới / Nổi bật / Lượt xem, lọc Chỉ video mới / Chưa tải, tick để tải về Kho/<thương hiệu>/Tham khao/<kênh>/;
//   Theo dõi kênh: server quét lại theo giờ (3/6/12/24 h), có video mới thì báo trên máy + dấu số ở trang chủ và thanh trái.
// Mở từ trang chủ (thẻ "Kênh tham khảo", data-h="refs") hoặc thanh trái. Studio.refs: open(id?), paintHome(el), refresh().
'use strict';
(() => {
  const St = window.Studio; if (!St) return;
  const { $, esc } = St;
  const api = (u, b) => St.api(u, b).catch(e => ({ error: e.message }));
  const toast = m => St.toast?.(m);
  const S = { list: null, sel: null, ch: null, sort: 'new', only: '', pick: new Set(), fresh: new Set(), brands: null, brand: '', busy: false, poll: null, lastNew: null };
  try { S.brand = localStorage.getItem('avs.refsBrand') || ''; S.sort = localStorage.getItem('avs.refsSort') || 'new'; } catch {}
  const PL = { youtube: ['YouTube', 'ti-brand-youtube'], tiktok: ['TikTok', 'ti-brand-tiktok'], facebook: ['Facebook', 'ti-brand-facebook'], instagram: ['Instagram', 'ti-brand-instagram'] };
  const css = document.createElement('style');
  css.textContent = `
  .rf-help { font-size: var(--text-2xs); color: rgb(var(--color-fg-subtle)); line-height: 1.5; margin: 0 0 var(--space-2); }
  .rf-add { display: grid; grid-template-columns: minmax(0,1fr) auto; gap: var(--space-1) var(--space-2); margin-bottom: var(--space-2); }
  .rf-add input, .rf-add select { min-width: 0; width: 100%; }
  .rf-add .full { grid-column: 1 / 3; }
  .rf-job { font-size: var(--text-2xs); padding: var(--space-2); border: 1px solid rgb(var(--color-line)); border-radius: var(--radius-control); margin: var(--space-2) 0; display: flex; gap: var(--space-2); align-items: center; }
  .rf-job .grow { flex: 1; min-width: 0; } .rf-job progress { display: block; width: 100%; height: 3px; margin-top: var(--space-1); border: 0; border-radius: 2px; overflow: hidden; appearance: none; background: rgb(var(--color-surface-hover)); }
  .rf-job progress::-webkit-progress-bar { background: rgb(var(--color-surface-hover)); } .rf-job progress::-webkit-progress-value { background: rgb(var(--color-accent)); }
  .rf-job progress::-moz-progress-bar { background: rgb(var(--color-accent)); }
  .rf-mn { min-width: 0; } .rf-lab { display: flex; gap: var(--space-1); align-items: center; } .rf-lab input { width: auto; }
  .rf-job.err { border-color: rgb(var(--color-danger) / .6); color: rgb(var(--color-danger)); }
  .rf-ch { display: grid; grid-template-columns: 40px minmax(0,1fr) auto; gap: var(--space-2); align-items: center; width: 100%; text-align: left; padding: var(--space-2); margin: 0 0 var(--space-1);
    background: rgb(var(--color-surface-raised)); border: 1px solid rgb(var(--color-line)); border-radius: var(--radius-control); cursor: pointer; color: inherit; font: inherit; }
  .rf-ch:hover { background: rgb(var(--color-surface-hover)); }
  .rf-av { width: 40px; height: 40px; border-radius: 50%; background: rgb(var(--color-surface-hover)); display: grid; place-items: center; overflow: hidden; font-weight: 700; }
  .rf-av img { width: 100%; height: 100%; object-fit: cover; }
  .rf-ch b { display: block; font-size: var(--text-xs); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rf-ch small, .rf-sub { display: block; font-size: var(--text-2xs); color: rgb(var(--color-fg-subtle)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rf-ch .e { color: rgb(var(--color-danger)); white-space: normal; }
  .rf-new { font-size: var(--text-2xs); font-weight: 700; padding: 1px var(--space-2); border-radius: var(--radius-pill); background: rgb(var(--color-accent)); color: rgb(var(--color-white)); white-space: nowrap; }
  .rf-eye { font-size: var(--text-2xs); color: rgb(var(--color-success)); }
  .rf-hd { display: flex; gap: var(--space-2); align-items: center; margin-bottom: var(--space-2); }
  .rf-hd .grow { flex: 1; min-width: 0; } .rf-hd b { font-size: var(--text-sm); display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rf-row { display: flex; flex-wrap: wrap; gap: var(--space-1); margin: var(--space-1) 0 var(--space-2); align-items: center; }
  .rf-row button, .rf-row select { font-size: var(--text-2xs); }
  .rf-stats { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: var(--space-1); margin: var(--space-2) 0; }
  .rf-stats div { background: rgb(var(--color-surface-raised)); border: 1px solid rgb(var(--color-line)); border-radius: var(--radius-control); padding: var(--space-1) var(--space-2); min-width: 0; }
  .rf-stats b { display: block; font-size: var(--text-sm); font-variant-numeric: tabular-nums; } .rf-stats small { font-size: var(--text-2xs); color: rgb(var(--color-fg-subtle)); }
  .rf-vid { display: grid; grid-template-columns: 18px 96px minmax(0,1fr); gap: var(--space-2); padding: var(--space-2) 0; border-top: 1px solid rgb(var(--color-line)); align-items: start; }
  .rf-vid input { margin-top: var(--space-4); width: auto; }
  .rf-th { position: relative; width: 96px; aspect-ratio: 16 / 9; border-radius: var(--radius-control); background: rgb(var(--color-surface-hover)); overflow: hidden; display: block; }
  .rf-th.v { aspect-ratio: 9 / 12; } .rf-th img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .rf-th span { position: absolute; right: 2px; bottom: 2px; font-size: 10px; padding: 0 3px; border-radius: 3px; background: rgb(var(--color-black) / .75); color: rgb(var(--color-white)); }
  .rf-vid .tt { font-size: var(--text-xs); line-height: 1.35; font-weight: 600; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; color: inherit; text-decoration: none; }
  .rf-vid .tt:hover { text-decoration: underline; }
  .rf-vid .mt { font-size: var(--text-2xs); color: rgb(var(--color-fg-subtle)); display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-2); margin-top: var(--space-1); align-items: center; }
  .rf-sc { font-weight: 700; padding: 0 var(--space-1); border-radius: var(--radius-pill); background: rgb(var(--color-accent-soft) / .24); color: rgb(var(--color-accent-text-strong)); }
  .rf-sc.hot { background: rgb(var(--color-warning) / .25); color: rgb(var(--color-warning)); }
  .rf-ok { color: rgb(var(--color-success)); }
  .rf-foot { position: sticky; bottom: 0; background: rgb(var(--color-surface)); padding: var(--space-2) 0; border-top: 1px solid rgb(var(--color-line)); display: flex; gap: var(--space-2); align-items: center; }
  .rf-foot .grow { flex: 1; font-size: var(--text-2xs); color: rgb(var(--color-fg-subtle)); }
  .rf-empty { font-size: var(--text-xs); color: rgb(var(--color-fg-subtle)); padding: var(--space-3) 0; text-align: center; line-height: 1.5; }
  #onb-home .chip .rf-new { margin-left: var(--space-1); }
  #rail [data-p="refs"] { position: relative; } #rail [data-p="refs"] .rf-dot { position: absolute; top: 4px; right: 8px; min-width: 14px; height: 14px; padding: 0 3px; border-radius: 7px;
    background: rgb(var(--color-accent)); color: rgb(var(--color-white)); font-size: 9px; line-height: 14px; font-weight: 700; text-align: center; }`;
  document.head.appendChild(css);

  const active = () => document.querySelector('#rail .on')?.dataset.p === 'refs';
  const n0 = v => (Number.isFinite(v) ? v : null);
  const big = v => { v = n0(v); if (v == null) return '–'; if (v >= 1e9) return (v / 1e9).toFixed(1).replace('.0', '') + ' tỷ'; if (v >= 1e6) return (v / 1e6).toFixed(1).replace('.0', '') + ' tr'; if (v >= 1e3) return (v / 1e3).toFixed(1).replace('.0', '') + 'K'; return String(Math.round(v)); };
  const dur = s => { s = n0(s); if (s == null) return ''; s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
  const ago = t => { if (!t) return 'chưa quét'; const d = (Date.now() - Date.parse(t)) / 60e3; if (d < 1) return 'vừa quét'; if (d < 60) return `quét ${Math.round(d)} phút trước`; if (d < 1440) return `quét ${Math.round(d / 60)} giờ trước`; return `quét ${Math.round(d / 1440)} ngày trước`; };
  const brName = id => { if (!id) return 'Chung'; const b = (S.brands || []).find(x => x.id === id); return b ? (b.title || b.name || b.id) : id; };
  const running = j => j && ['queued', 'running', 'paused'].includes(j.state);

  // ---------- dữ liệu ----------
  async function loadList() {
    const r = await api('/api/refs');
    if (r.error) { S.list = { error: r.error, channels: [] }; return S.list; }
    S.list = r; paintBadges(); return r;
  }
  async function loadChannel(id) {
    const r = await api('/api/refs/channel?id=' + encodeURIComponent(id));
    if (r.error) { toast(r.error); S.sel = null; S.ch = null; return null; }
    S.ch = r;
    const fresh = r.channel.videos.filter(v => v.isNew).map(v => v.id);
    if (fresh.length) { fresh.forEach(v => S.fresh.add(id + ':' + v)); api('/api/refs/seen', { id }).then(() => loadList()); } // đã mở xem: bỏ dấu số, vẫn tô "mới" trong lần xem này
    return r;
  }
  async function refresh() {
    if (!S.brands) { const b = await api('/api/brands'); S.brands = Array.isArray(b) ? b : []; if (S.brand && !S.brands.some(x => x.id === S.brand)) S.brand = ''; }
    await loadList();
    if (S.sel) await loadChannel(S.sel);
    if (active()) render();
    schedulePoll();
  }
  // đang có job quét / tải: hỏi lại mỗi 2 s; không thì mỗi 5 phút (bắt video mới của kênh đang theo dõi)
  function schedulePoll() {
    clearTimeout(S.poll);
    const jobs = [S.list?.jobs?.scan, S.list?.jobs?.dl, S.ch?.jobs?.scan, S.ch?.jobs?.dl];
    S.poll = setTimeout(async () => {
      const was = jobs.filter(running).map(j => j.id);
      await loadList();
      if (S.sel && (active() || was.length)) await loadChannel(S.sel);
      const now = [S.list?.jobs?.scan, S.list?.jobs?.dl].filter(Boolean);
      for (const j of now) if (was.includes(j.id) && !running(j)) {
        if (j.state === 'done' && j.kind === 'refdl') toast(`Đã tải ${(j.result?.outputs || []).length} video vào Kho › Tham khao`);
        else if (j.state === 'error') toast(j.error || 'Việc lỗi');
      }
      if (active()) render();
      schedulePoll();
    }, jobs.some(running) ? 2000 : 5 * 60e3);
  }

  // ---------- dấu số video mới (trang chủ, thanh trái) + báo một lần khi số tăng ----------
  function paintBadges() {
    const n = S.list?.newTotal || 0;
    const rail = document.querySelector('#rail [data-p="refs"]');
    if (rail) { let d = rail.querySelector('.rf-dot'); if (n && !d) { d = document.createElement('span'); d.className = 'rf-dot'; rail.appendChild(d); } if (d) { d.hidden = !n; d.textContent = n > 99 ? '99+' : n; } }
    const h = document.querySelector('#onb-home [data-h="refs"] .rf-new');
    if (h) { h.hidden = !n; h.textContent = `${n} mới`; }
    if (S.lastNew != null && n > S.lastNew) toast(`Kênh tham khảo có ${n} video mới. Mở Kênh tham khảo để xem và tải.`);
    S.lastNew = n;
  }

  // ---------- giao diện ----------
  function jobLine(j, what) {
    if (!j) return '';
    if (running(j)) return `<div class="rf-job"><i class="ti ti-loader-2 ti-spin"></i><div class="grow">${esc(what)}: ${esc(j.step || 'Đang chờ')}<progress max="100" value="${Math.round((j.progress || 0) * 100)}"></progress></div>
      <button class="ghost" data-a="cancel" data-j="${esc(j.id)}">Huỷ</button></div>`;
    if (j.state === 'error' && Date.now() - Date.parse(j.finished || 0) < 30 * 60e3) return `<div class="rf-job err"><i class="ti ti-alert-triangle"></i><div class="grow">${esc(what)} lỗi: ${esc(j.error || '')}</div></div>`;
    return '';
  }
  function avatar(c) {
    return `<span class="rf-av">${c.avatar ? `<img src="${esc(c.avatar)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : esc((c.title || c.handle || '?').replace(/^@/, '').charAt(0).toUpperCase())}</span>`;
  }
  function renderList(body) {
    const L = S.list || { channels: [] }, chs = L.channels || [];
    const brands = S.brands || [];
    body.innerHTML = `<p class="rf-help">Lưu kênh để xem video nổi bật, tải về Kho làm tài liệu tham khảo và được báo khi kênh có video mới. Video tải về chỉ để học cách làm, không đưa hình hay tiếng của người khác vào video của bạn.</p>
      <form class="rf-add" id="rf-add"><input id="rf-url" placeholder="Link kênh: youtube.com/@ten, tiktok.com/@ten…" aria-label="Link kênh" autocomplete="off">
        <button class="primary" type="submit"><i class="ti ti-plus"></i> Lưu kênh</button>
        <select id="rf-brand" class="full" aria-label="Thương hiệu (Kho lưu video tải về)"><option value="">Kho Chung (không thương hiệu)</option>${brands.map(b => `<option value="${esc(b.id)}" ${b.id === S.brand ? 'selected' : ''}>Kho: ${esc(b.title || b.name || b.id)}</option>`).join('')}</select></form>
      ${L.error ? `<div class="rf-job err">${esc(L.error)}</div>` : ''}
      ${jobLine(L.jobs?.scan, 'Quét kênh')}${jobLine(L.jobs?.dl, 'Tải video')}
      ${chs.length ? `<div class="rf-row"><span class="grow rf-sub">${chs.length} kênh · ${L.watching || 0} đang theo dõi</span><button class="ghost" data-a="scanall" ${running(L.jobs?.scan) ? 'disabled' : ''}><i class="ti ti-refresh"></i> Làm mới tất cả</button></div>` : ''}
      ${chs.map(c => `<button class="rf-ch" data-ch="${esc(c.id)}">${avatar(c)}<span class="rf-mn"><b>${esc(c.title || c.url.replace(/^https:\/\/(www\.)?/, ''))}</b>
          <small><i class="ti ${PL[c.platform]?.[1] || 'ti-world'}"></i> ${esc(PL[c.platform]?.[0] || c.platform)} · ${c.stats.videos} video${c.subs ? ` · ${big(c.subs)} người theo dõi` : ''} · Kho ${esc(brName(c.brand))}</small>
          <small>${c.watch ? `<span class="rf-eye"><i class="ti ti-eye"></i> theo dõi ${c.watchHours} giờ/lần</span> · ` : ''}${esc(ago(c.scanned))}${c.stats.hot ? ` · ${c.stats.hot} video nổi bật` : ''}</small>
          ${c.err ? `<small class="e">${esc(c.err)}</small>` : ''}</span>${c.newCount ? `<span class="rf-new">${c.newCount} mới</span>` : '<i class="ti ti-chevron-right"></i>'}</button>`).join('')}
      ${chs.length ? '' : '<div class="rf-empty"><i class="ti ti-radar"></i><br>Chưa lưu kênh nào. Dán link kênh ở trên rồi bấm Lưu kênh.</div>'}`;
  }
  function sorted(vs) {
    let a = vs.slice();
    if (S.only === 'new') a = a.filter(v => v.isNew || S.fresh.has(S.sel + ':' + v.id));
    if (S.only === 'nodl') a = a.filter(v => !v.dl?.ok);
    if (S.only === 'hot') a = a.filter(v => v.score >= 2);
    if (S.sort === 'hot') a.sort((x, y) => (y.score ?? -1) - (x.score ?? -1));
    else if (S.sort === 'views') a.sort((x, y) => (y.views ?? -1) - (x.views ?? -1));
    return a;
  }
  function renderChannel(body) {
    const r = S.ch; if (!r) { body.innerHTML = '<div class="rf-empty">Đang tải…</div>'; return; }
    const c = r.channel, st = r.stats, vs = sorted(c.videos), scanning = running(r.jobs?.scan), dl = r.jobs?.dl;
    const stat = (v, l, t = '') => `<div title="${esc(t)}"><b>${v}</b><small>${l}</small></div>`;
    body.innerHTML = `<div class="rf-hd"><button class="ghost icon" data-a="back" title="Về danh sách kênh" aria-label="Về danh sách kênh"><i class="ti ti-arrow-left"></i></button>${avatar(c)}
        <div class="grow"><b>${esc(c.title || c.url)}</b><span class="rf-sub"><a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(c.url.replace(/^https:\/\/(www\.)?/, ''))}</a> · ${esc(ago(c.scanned))}</span></div></div>
      <div class="rf-row"><button data-a="scan" ${scanning ? 'disabled' : ''}><i class="ti ti-refresh"></i> Làm mới</button>
        <label class="rf-sub rf-lab"><input type="checkbox" id="rf-watch" ${c.watch ? 'checked' : ''}> Theo dõi</label>
        <select id="rf-hours" aria-label="Kiểm tra video mới mỗi" ${c.watch ? '' : 'disabled'}>${[3, 6, 12, 24].map(h => `<option value="${h}" ${h === c.watchHours ? 'selected' : ''}>${h} giờ/lần</option>`).join('')}</select>
        <button class="ghost" data-a="reveal" title="Mở thư mục Tham khao của kênh trong Kho"><i class="ti ti-folder-open"></i></button>
        <button class="ghost" data-a="remove" title="Bỏ lưu kênh (video đã tải vẫn còn trong Kho)"><i class="ti ti-trash"></i></button></div>
      ${c.err ? `<div class="rf-job err">${esc(c.err)}</div>` : ''}${jobLine(r.jobs?.scan, 'Quét kênh')}${jobLine(dl, 'Tải video')}
      <div class="rf-stats">${stat(st.videos, 'video đã đọc')}${stat(big(st.medianViews), 'lượt xem trung vị', 'Một nửa số video có nhiều hơn mức này')}${stat(st.hot, 'video nổi bật', 'Lượt xem ≥ 2 lần trung vị của kênh')}
        ${stat(st.perWeek != null ? st.perWeek : '–', 'video / tuần', 'Trong 90 ngày gần nhất (khi biết ngày đăng)')}${stat(dur(st.medianDur) || '–', 'thời lượng trung vị')}${stat(st.downloaded, 'đã tải về Kho')}</div>
      <div class="rf-row"><div class="seg" id="rf-sort">${[['new', 'Mới'], ['hot', 'Nổi bật'], ['views', 'Lượt xem']].map(([k, l]) => `<button data-s="${k}" class="${S.sort === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <select id="rf-only" aria-label="Lọc video"><option value="">Mọi video</option><option value="new" ${S.only === 'new' ? 'selected' : ''}>Chỉ video mới</option><option value="hot" ${S.only === 'hot' ? 'selected' : ''}>Chỉ nổi bật</option><option value="nodl" ${S.only === 'nodl' ? 'selected' : ''}>Chưa tải</option></select></div>
      ${vs.length ? vs.map(v => { const nw = v.isNew || S.fresh.has(S.sel + ':' + v.id);
        return `<label class="rf-vid"><input type="checkbox" data-v="${esc(v.id)}" ${S.pick.has(v.id) ? 'checked' : ''} ${v.dl?.ok ? 'title="Đã tải, tick để tải lại"' : ''}>
        <span class="rf-th ${v.short ? 'v' : ''}">${v.thumb ? `<img src="${esc(v.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}${v.dur ? `<span>${dur(v.dur)}</span>` : ''}</span>
        <span class="rf-mn"><a class="tt" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer" title="Mở video gốc">${esc(v.title)}</a>
          <span class="mt">${nw ? '<span class="rf-new">mới</span>' : ''}<span>${big(v.views)} lượt xem</span>${v.score != null ? `<span class="rf-sc ${v.score >= 2 ? 'hot' : ''}" title="Lượt xem so với trung vị của kênh">×${v.score}</span>` : ''}${v.date ? `<span>${esc(v.date)}</span>` : ''}${v.short ? '<span>Shorts</span>' : ''}${v.dl?.ok ? '<span class="rf-ok"><i class="ti ti-check"></i> đã tải</span>' : ''}</span></span></label>`; }).join('')
        : `<div class="rf-empty">${c.scanned ? 'Không có video khớp bộ lọc.' : 'Đang đọc danh sách video của kênh…'}</div>`}
      <div class="rf-foot"><span class="grow">${S.pick.size ? `Đã chọn ${S.pick.size}` : 'Tick để chọn'}</span>
        <button class="ghost" data-a="pickhot" ${st.hot ? '' : 'disabled'} title="Chọn các video nổi bật chưa tải">Chọn nổi bật</button>
        <button class="primary" data-a="dl" ${S.pick.size && !running(dl) ? '' : 'disabled'}><i class="ti ti-download"></i> Tải về Kho</button></div>`;
  }
  function render() {
    const body = $('#libbody'); if (!body) return;
    if (S.sel) renderChannel(body); else renderList(body);
  }

  // ---------- thao tác ----------
  async function act(a, el) {
    if (S.busy) return;
    const id = S.sel;
    const run = async (u, b, ok) => { S.busy = true; try { const r = await api(u, b); if (r.error) { toast(r.error); return null; } ok && toast(ok); return r; } finally { S.busy = false; } };
    if (a === 'back') { S.sel = null; S.ch = null; S.pick.clear(); await loadList(); return render(); }
    if (a === 'cancel') { await run('/api/autopilot/item', { id: el.dataset.j, action: 'cancel' }, 'Đã huỷ'); return refresh(); }
    if (a === 'scanall') { await run('/api/refs/scan', { id: 'all' }, 'Đang quét lại mọi kênh'); return refresh(); }
    if (a === 'scan') { await run('/api/refs/scan', { id }, 'Đang quét lại kênh'); return refresh(); }
    if (a === 'reveal') return run('/api/refs/reveal', { id });
    if (a === 'remove') {
      if (!confirm('Bỏ lưu kênh này? Video đã tải vẫn còn trong Kho › Tham khao.')) return;
      if (await run('/api/refs/remove', { id }, 'Đã bỏ lưu kênh')) { S.sel = null; S.ch = null; S.pick.clear(); return refresh(); }
      return;
    }
    if (a === 'pickhot') { for (const v of S.ch?.channel.videos || []) if (v.score >= 2 && !v.dl?.ok) S.pick.add(v.id); return render(); }
    if (a === 'dl') {
      const r = await run('/api/refs/download', { id, videos: [...S.pick] }, `Đã xếp tải ${S.pick.size} video (chạy nền, xem ở Hàng đợi)`);
      if (r) { S.pick.clear(); return refresh(); }
    }
  }
  function onClick(e) {
    if (!active()) return;
    const ch = e.target.closest('[data-ch]');
    if (ch) { S.sel = ch.dataset.ch; S.ch = null; S.pick.clear(); S.only = ''; render(); loadChannel(S.sel).then(() => { if (active()) render(); schedulePoll(); }); return; }
    const s = e.target.closest('#rf-sort [data-s]');
    if (s) { S.sort = s.dataset.s; try { localStorage.setItem('avs.refsSort', S.sort); } catch {} return render(); }
    const b = e.target.closest('[data-a]'); if (b && !b.disabled) { e.preventDefault(); act(b.dataset.a, b); }
  }
  async function onChange(e) {
    if (!active()) return;
    const t = e.target;
    if (t.matches('[data-v]')) { // chỉ vẽ lại dòng dưới, không vẽ lại cả lưới (giữ chỗ cuộn)
      t.checked ? S.pick.add(t.dataset.v) : S.pick.delete(t.dataset.v);
      const g = $('#libbody .rf-foot .grow'), d = $('#libbody .rf-foot [data-a="dl"]');
      if (g) g.textContent = S.pick.size ? `Đã chọn ${S.pick.size}` : 'Tick để chọn';
      if (d) d.disabled = !S.pick.size || running(S.ch?.jobs?.dl);
      return;
    }
    if (t.id === 'rf-brand') { S.brand = t.value; try { localStorage.setItem('avs.refsBrand', S.brand); } catch {} return; }
    if (t.id === 'rf-only') { S.only = t.value; return render(); }
    if (t.id === 'rf-watch' || t.id === 'rf-hours') {
      const watch = $('#rf-watch')?.checked, hours = +($('#rf-hours')?.value || 6);
      const r = await api('/api/refs/update', { id: S.sel, watch, watchHours: hours });
      if (r.error) toast(r.error); else toast(watch ? `Đang theo dõi: kiểm tra video mới ${hours} giờ/lần, có video mới sẽ báo trên máy` : 'Đã tắt theo dõi kênh');
      await loadChannel(S.sel); await loadList(); render();
    }
  }
  async function onSubmit(e) {
    if (e.target.id !== 'rf-add') return;
    e.preventDefault();
    const url = $('#rf-url')?.value.trim(); if (!url) return toast('Dán link kênh trước');
    const r = await api('/api/refs/add', { url, brand: S.brand });
    if (r.error) return toast(r.error);
    toast(r.existed ? 'Kênh này đã lưu' : 'Đã lưu kênh, đang đọc danh sách video');
    S.sel = r.channel.id; S.ch = null; S.pick.clear(); S.only = '';
    await refresh();
  }
  document.addEventListener('click', e => e.target.closest('#libbody') && onClick(e));
  document.addEventListener('change', e => e.target.closest('#libbody') && onChange(e));
  document.addEventListener('submit', e => e.target.closest('#libbody') && onSubmit(e));

  St.addPanel('refs', 'ti-radar', 'Kênh tham khảo', () => { render(); refresh(); }, { step: 'prep', level: 'basic' });
  St.refs = {
    refresh,
    open(id) { if (id) { S.sel = id; S.ch = null; } const b = document.querySelector('#rail [data-p="refs"]'); if (St.workflow?.focus) St.workflow.focus('refs'); else b?.click(); },
    // 02_onboarding gọi sau khi vẽ trang chủ: dấu số video mới trên thẻ "Kênh tham khảo"
    paintHome() { if (S.list) paintBadges(); else loadList().then(schedulePoll); },
  };
  // nạp sớm để có dấu số ở thanh trái / trang chủ và báo video mới khi Studio đang mở
  setTimeout(() => loadList().then(schedulePoll), 1500);
  window.addEventListener('focus', () => loadList()); // quay lại cửa sổ Studio: cập nhật dấu số ngay, không chờ lượt 5 phút
})();
