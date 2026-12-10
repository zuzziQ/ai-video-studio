// S47 M366 · màn Kênh tự động (route studio/routes/98_autochan.mjs, lõi scripts/autochan.mjs). Bốn màn, không đi qua timeline:
//   Kênh (thêm, công tắc Báo video mới / Tự tải, thư mục tự động) · Video của một kênh (số liệu, lọc / sắp, tick "Tải về Kho" hoặc
//   "Tải và xử lý", Kiểm ngay, Xoá) · Mẫu xử lý (vùng xoá, góc logo, vị trí sub trên một khung) · Chờ duyệt.
// S49 M389: một loại kênh (gộp Kênh tham khảo). Màn nổi trên trang chủ, mở từ thanh bên. Studio.autochan: open('review'?), close(), paintHome().
'use strict';
(() => {
  const St = window.Studio; if (!St) return;
  const { esc } = St;
  const api = (u, b) => St.api(u, b).catch(e => ({ error: e.message }));
  const toast = m => St.toast?.(m);
  const CORNERS = [['tl', 'Trên trái'], ['tr', 'Trên phải'], ['bl', 'Dưới trái'], ['br', 'Dưới phải']];
  const MAX_BOXES = 8;
  const PAD_Y = 1.5, HEAD_SEC = 2; // vùng vừa vẽ nới thêm % chiều cao mỗi phía (sub cũ nhích lên xuống); số giây mặc định của "Chỉ N giây đầu"
  const when = b => (b.t1 == null ? '' : +b.t0 > 0 ? `giây ${+b.t0}–${+b.t1}` : `${+b.t1} giây đầu`);
  // view: list | videos | tpl | review. sig: dữ liệu đã vẽ (không đổi thì không vẽ lại: giữ chỗ cuộn, video đang phát, chữ đang gõ)
  const S = { sel: '', view: 'list', back: 'list', list: null, cid: '', ch: null, src: null, review: [], brands: [], pick: {}, sort: 'new', only: '', fresh: new Set(), form: { url: '', rights: false, brand: '' }, tpl: null, sig: '', timer: 0, busy: false };
  try { S.sort = localStorage.getItem('avs.autochanSort') || 'new'; } catch {}
  let root = null;

  const css = document.createElement('style');
  css.textContent = `
  #ac-root { position: fixed; inset: 0; z-index: 41; overflow-y: auto; overflow-x: hidden; background: rgb(var(--color-surface)); overscroll-behavior: contain; }
  #ac-root .ac-in { max-width: 1200px; margin: 0 auto; padding: var(--space-4) var(--space-4) var(--space-6); }
  .ac-hd, .ac-row { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; }
  .ac-hd { margin-bottom: var(--space-3); } .ac-hd.ac-flush { margin: 0; } .ac-hd h2 { margin: 0; font-size: var(--text-md); flex: 1; min-width: 140px; }
  .ac-card { background: rgb(var(--color-surface-raised)); border: 1px solid rgb(var(--color-line)); border-radius: var(--radius-control); padding: var(--space-3); margin-bottom: var(--space-3); min-width: 0; }
  .ac-add { display: grid; grid-template-columns: minmax(0,1fr) auto; gap: var(--space-2); } .ac-add input, .ac-add select { min-width: 0; width: 100%; } .ac-add .full { grid-column: 1 / -1; }
  #ac-root label.ac-ck { display: flex; gap: var(--space-2); align-items: center; font-size: var(--text-xs); } #ac-root label.ac-ck input { width: auto; flex: none; margin: 0; }
  .ac-title { display: block; font-size: var(--text-sm); font-weight: 700; overflow-wrap: anywhere; }
  .ac-mt { font-size: var(--text-2xs); color: rgb(var(--color-fg-subtle)); line-height: 1.5; overflow-wrap: anywhere; }
  .ac-err { font-size: var(--text-xs); color: rgb(var(--color-danger)); overflow-wrap: anywhere; margin: var(--space-2) 0 0; }
  .ac-row { margin-top: var(--space-2); } .ac-grow { flex: 1; min-width: 0; }
  .ac-new { font-size: var(--text-2xs); font-weight: 700; padding: 1px var(--space-2); border-radius: var(--radius-pill); background: rgb(var(--color-accent)); color: rgb(var(--color-white)); white-space: nowrap; }
  .ac-lcol { display: grid; grid-template-columns: minmax(0,1fr); gap: var(--space-3); align-content: start; min-width: 0; } .ac-lcol > * { margin: 0; }
  .ac-fold { display: flex; gap: var(--space-2); align-items: center; margin-top: var(--space-2); } .ac-fold span { flex: 1; min-width: 0; font-size: var(--text-2xs); overflow-wrap: anywhere; }
  .ac-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: var(--space-2); margin-bottom: var(--space-3); }
  .ac-stats div { background: rgb(var(--color-surface-raised)); border: 1px solid rgb(var(--color-line)); border-radius: var(--radius-control); padding: var(--space-2); min-width: 0; }
  .ac-stats b { display: block; font-size: var(--text-md); font-variant-numeric: tabular-nums; } .ac-stats small { font-size: var(--text-2xs); color: rgb(var(--color-fg-subtle)); }
  #ac-root .ac-tools { margin: 0 0 var(--space-2); } #ac-root .ac-tools .seg { margin: 0; } #ac-root .ac-tools select { width: auto; }
  .ac-v { display: grid; grid-template-columns: 18px 96px minmax(0,1fr); gap: var(--space-2); padding: var(--space-2) 0; border-top: 1px solid rgb(var(--color-line)); align-items: start; }
  #ac-root .ac-v input { width: auto; margin: var(--space-4) 0 0; }
  .ac-th { position: relative; width: 96px; aspect-ratio: 16 / 9; border-radius: var(--radius-control); background: rgb(var(--color-surface-hover)); overflow: hidden; display: block; }
  .ac-th.tall { aspect-ratio: 9 / 12; } .ac-th img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .ac-th span { position: absolute; right: 2px; bottom: 2px; font-size: 12px; padding: 0 3px; border-radius: 3px; background: rgb(var(--color-black) / .75); color: rgb(var(--color-white)); }
  .ac-vm { min-width: 0; overflow-wrap: anywhere; } .ac-vm a { font-size: var(--text-xs); font-weight: 600; color: inherit; text-decoration: none; } .ac-vm a:hover { text-decoration: underline; }
  .ac-vm .ac-mt, .ac-vm .ac-err { display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-2); align-items: center; margin-top: var(--space-1); }
  .ac-hot { font-weight: 700; color: rgb(var(--color-warning)); } .ac-ok { color: rgb(var(--color-success)); }
  .ac-foot { position: sticky; bottom: 0; display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; background: rgb(var(--color-surface)); border-top: 1px solid rgb(var(--color-line)); padding: var(--space-2) 0; }
  #ac-picked { flex: 1 1 120px; } .ac-foot .ac-hint { flex-basis: 100%; order: -1; }
  .ac-ed { display: grid; grid-template-columns: auto minmax(0,1fr); gap: var(--space-4); align-items: start; }
  .ac-frame { position: relative; width: min(360px, 100%, 36vh); width: min(360px, calc(100vw - 4 * var(--space-4)), calc(62vh * var(--ar))); aspect-ratio: var(--ar); background: rgb(var(--color-black)); border-radius: var(--radius-control); overflow: hidden; touch-action: none; user-select: none; cursor: crosshair; container-type: inline-size; }
  .ac-frame > img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; pointer-events: none; }
  .ac-box { position: absolute; box-sizing: border-box; border: 2px dashed rgb(var(--color-warning)); background: rgb(var(--color-warning) / .22); pointer-events: none; }
  .ac-box b { position: absolute; left: 0; top: 0; font-size: 12px; padding: 0 3px; background: rgb(var(--color-black) / .75); color: rgb(var(--color-white)); }
  .ac-logo { position: absolute; aspect-ratio: 1; display: grid; place-items: center; border: 1px dashed rgb(var(--color-white)); background: rgb(var(--color-black) / .45); color: rgb(var(--color-white)); font-size: 4cqw; pointer-events: none; }
  .ac-logo img { width: 100%; height: 100%; object-fit: contain; }
  #ac-boxes { flex-direction: column; align-items: stretch; } #ac-boxes .ac-row { margin: 0; } #ac-boxes input[type="number"] { width: 72px; flex: none; }
  .ac-sub { position: absolute; transform: translate(-50%, -50%); white-space: nowrap; font-weight: 800; font-size: 5.5cqw; padding: 1cqw 3cqw; border-radius: 2cqw; background: rgb(var(--color-black) / .72); color: rgb(var(--color-white)); text-shadow: 0 1px 3px rgb(var(--color-black)); cursor: ns-resize; }
  #ac-root .ac-seg { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-1); max-width: 260px; } #ac-root .ac-seg button.on { background: rgb(var(--color-accent)); color: rgb(var(--color-white)); }
  .ac-ed h3 { font-size: var(--text-xs); margin: var(--space-3) 0 var(--space-1); } .ac-ed h3:first-child { margin-top: 0; }
  .ac-rv { display: grid; grid-template-columns: minmax(0,1fr) minmax(0,1fr); gap: var(--space-3); align-items: start; margin-top: var(--space-2); }
  .ac-rv figure { margin: 0; min-width: 0; text-align: center; } .ac-rv video { max-width: 100%; max-height: 420px; background: rgb(var(--color-black)); border-radius: var(--radius-control); }
  .ac-shot { position: relative; display: inline-block; max-width: 100%; } .ac-shot img { display: block; max-width: 100%; max-height: 420px; border-radius: var(--radius-control); }
  .ac-empty { text-align: center; padding: var(--space-6) 0; }
  /* S48 M373 (L6): hai cột. Trái: thêm kênh (dính khi cuộn); phải: lưới kênh / video chờ duyệt. Hẹp hơn 900 px thì một cột. */
  .ac-lst { display: grid; grid-template-columns: minmax(300px, 360px) minmax(0, 1fr); gap: var(--space-3); align-items: start; }
  .ac-lst > .ac-lcol { position: sticky; top: var(--space-3); }
  .ac-vc .pc { cursor: default; } .ac-vc .pcx { display: block; width: 100%; } .ac-vc .ac-flat { border: 0; padding: 0 6px 6px; margin: 0; background: none; }
  .ac-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: var(--space-3); align-items: start; min-width: 0; }
  .ac-rvw { display: grid; grid-template-columns: minmax(260px, 360px) minmax(0, 1fr); gap: var(--space-4); align-items: start; min-width: 0; }
  .ac-rvl .pc { cursor: pointer; }
  .ac-rvw .ac-rvd { position: sticky; top: 0; min-width: 0; } .ac-rvw .ac-rvd > .ac-card { margin: 0; }
  @media (max-width: 900px) { .ac-rvw { grid-template-columns: minmax(0, 1fr); } .ac-rvw .ac-rvd { position: static; } }
  .ac-grid > .ac-card { margin: 0; } .ac-grid > .ac-empty { grid-column: 1 / -1; }
  .ac-first { grid-column: 1 / -1; text-align: left; padding: var(--space-4); border: 1px dashed rgb(var(--color-accent) / .5); border-radius: var(--radius-control); background: rgb(var(--color-accent) / .08); }
  .ac-first b { display: block; font-size: var(--text-sm); margin-bottom: var(--space-1); } .ac-rcol { min-width: 0; } .ac-first ul { margin: var(--space-2) 0 0; padding-left: var(--space-4); }
  @media (max-width: 900px) { .ac-lst { grid-template-columns: minmax(0, 1fr); } .ac-lst > .ac-lcol { position: static; } .ac-grid { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 640px) { .ac-ed, .ac-rv { grid-template-columns: minmax(0,1fr); } .ac-frame { justify-self: center; } .ac-add { grid-template-columns: minmax(0,1fr); } }`;
  document.head.appendChild(css);

  const running = j => j && ['queued', 'running', 'paused'].includes(j.state);
  const ago = t => { if (!t) return 'chưa kiểm'; const d = (Date.now() - Date.parse(t)) / 60e3; if (d < 1) return 'kiểm vừa xong'; if (d < 60) return `kiểm ${Math.round(d)} phút trước`; if (d < 1440) return `kiểm ${Math.round(d / 60)} giờ trước`; return `kiểm ${Math.round(d / 1440)} ngày trước`; };
  const brand = id => S.brands.find(b => b.id === id);
  const brName = id => (!id ? 'Không thương hiệu' : brand(id)?.name || brand(id)?.title || id);
  // img / video không gửi được header: gắn token qua avsUrl (studio.js)
  const fileUrl = (id, kind, video) => avsUrl(`/api/autochan/file?id=${encodeURIComponent(id)}&kind=${kind}${video ? `&video=${encodeURIComponent(video)}` : ''}`);
  const logoUrl = id => (brand(id)?.logoUrl ? avsUrl(brand(id).logoUrl) : '');
  const jobText = j => (running(j) ? `<div class="ac-mt"><i class="ti ti-loader-2 ti-spin"></i> ${esc(j.step || 'Đang chờ lượt')} · ${Math.round((j.progress || 0) * 100)}%</div>` : '');
  const picks = id => (S.pick[id] ||= new Set());
  const nameOf = c => c.title || c.url.replace(/^https:\/\/(www\.)?/, '');
  const big = v => { if (!Number.isFinite(v)) return '–'; if (v >= 1e9) return (v / 1e9).toFixed(1).replace('.0', '') + ' tỷ'; if (v >= 1e6) return (v / 1e6).toFixed(1).replace('.0', '') + ' tr'; if (v >= 1e3) return (v / 1e3).toFixed(1).replace('.0', '') + 'K'; return String(Math.round(v)); };
  const clock = s => { if (!Number.isFinite(s)) return ''; s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };

  // ---------- dữ liệu ----------
  async function load() {
    const [l, r, st] = await Promise.all([api('/api/autochan'), api('/api/autochan/review'), api('/api/autopilot/state')]);
    S.list = l.error ? { error: l.error, channels: [] } : l;
    S.review = r.videos || [];
    if (!st.error) S.src = { on: !!st.settings?.watch?.on, err: st.runner?.watchError || '', folders: [...(st.kho || []), ...(st.settings?.watch?.folders || [])].map(f => f.in).filter(Boolean) };
    if (S.view === 'videos') await loadChannel();
  }
  async function loadChannel() {
    const id = S.cid, r = await api('/api/autochan/channel?id=' + id);
    if (S.cid !== id) return;
    if (r.error) { toast(r.error); S.view = 'list'; return; }
    S.ch = r;
    const fresh = r.channel.list.filter(v => v.isNew);
    if (fresh.length) { fresh.forEach(v => S.fresh.add(id + ':' + v.id)); api('/api/autochan/seen', { id }); } // đã xem: bỏ dấu số, vẫn tô "mới" trong lần này
  }
  const signature = () => JSON.stringify(S.view === 'review' ? [S.view, S.review.map(v => [v.channel.id, v.id]), S.list?.totals?.review]
    : S.view === 'videos' ? [S.view, S.ch, ago(S.ch?.channel.scanned)]
    : [S.view, S.list, S.src, (S.list?.channels || []).map(c => ago(c.scanned))]);
  async function refresh(force) {
    if (!root) return;
    clearTimeout(S.timer);
    let wait = 60e3;
    if (S.view === 'tpl') wait = await pollFrame() ? 2000 : 60e3;
    else {
      await load();
      if (!root) return;
      if (force || signature() !== S.sig) render();
      const busy = S.view === 'videos' ? S.ch?.channel.counts.busy || running(S.ch?.jobs?.scan) : S.list.totals?.busy || running(S.list.jobs?.scan);
      if (busy) wait = 2000;
    }
    clearTimeout(S.timer);
    if (root) S.timer = setTimeout(refresh, wait);
  }

  // ---------- Kênh ----------
  const sw = (key, on, label) => `<label class="ac-ck"><input type="checkbox" role="switch" data-sw="${key}" ${on ? 'checked' : ''}> ${label}</label>`;
  function profile(c) {
    return `<div class="ac-card ac-flat" data-id="${esc(c.id)}">
      ${c.err ? `<p class="ac-err"><i class="ti ti-alert-triangle"></i> ${esc(c.err)}</p>` : ''}
      <div class="ac-row">${sw('watch', c.watch, 'Báo video mới')}${sw('auto', c.auto, 'Tự tải')}</div>
      ${c.auto && !c.template ? '<div class="ac-mt">Chưa đặt mẫu: video mới chỉ được tải về và báo.</div>' : ''}
      <div class="ac-row"><button class="primary" data-a="videos"><i class="ti ti-player-play"></i> Video${c.stats.videos ? ` (${c.stats.videos})` : ''}</button>
        <button data-a="tpl"><i class="ti ti-crop"></i> Mẫu xử lý</button></div>
    </div>`;
  }
  // Thẻ kênh dùng thẻ video chung (S48 M378): logo làm ảnh, nhãn trạng thái, lọc theo trạng thái; công tắc và nút nằm dưới thẻ.
  const chanItem = c => ({ i: c.id, name: nameOf(c), c, brand: c.brand || '', edited: c.scanned || '', aspect: 's',
    state: c.err ? 'err' : c.counts.busy ? 'run' : c.counts.fresh ? 'fresh' : 'idle',
    label: c.err ? 'Lỗi kiểm kênh' : c.counts.busy ? `Đang xử lý ${c.counts.busy}` : c.counts.fresh ? `${c.counts.fresh} video mới` : 'Ổn' });
  const chanCard = it => { const c = it.c, lg = logoUrl(c.brand);
    return Studio.vcard.card(it, { menu: false, thumb: lg ? `<img src="${esc(lg)}" alt="">` : '<i class="ti ti-brand-youtube"></i>',
      meta: `${ago(c.scanned)} · ${brName(c.brand)} · ${c.template ? 'đã đặt mẫu' : 'chưa đặt mẫu'}${c.qc ? ` · QC ${c.qc.n > 1 ? 'thấp nhất ' : ''}${c.qc.min}/100` : ''}`, extra: profile(c) }); };
  function mountChans() {
    const h = root?.querySelector('.ac-vc'); if (!h || !S.list) return;
    Studio.vcard.mount(h, { key: 'autochan', view: 'list', compact: true, items: () => S.list.channels.map(chanItem), card: chanCard,
      brands: S.brands.map(b => [b.id, brName(b.id)]), goneLabel: n => `${n} kênh` });
  }
  // Thư mục tự động của Tự lái: một nguồn video nữa (video thả vào được tự dựng); sửa thư mục ở panel Tự lái.
  function sourceCard() {
    const x = S.src; if (!x) return '';
    return `<section class="ac-card"><span class="ac-title"><i class="ti ti-folder-bolt"></i> Thư mục tự động</span>
      <div class="ac-mt">Video thả vào các thư mục này được tự dựng, hiện ở hàng đợi.</div>
      <div class="ac-row">${sw('folders', x.on, 'Đang canh thư mục')}</div>
      ${x.err ? `<p class="ac-err">${esc(x.err)}</p>` : ''}
      ${x.folders.map(f => `<div class="ac-fold"><span>${esc(f)}</span><button class="ghost icon" data-a="folder" data-p="${esc(f)}" title="Mở thư mục" aria-label="Mở thư mục ${esc(f)}"><i class="ti ti-folder-open"></i></button></div>`).join('') || '<div class="ac-mt">Chưa có thư mục nào: tạo Kho ở bước Chuẩn bị hoặc thêm thư mục riêng.</div>'}
      <div class="ac-row"><button data-a="autopilot"><i class="ti ti-settings"></i> Sửa thư mục, phong cách</button></div></section>`;
  }
  function listView() {
    const L = S.list; if (!L) return '<div class="ac-mt ac-empty">Đang tải…</div>';
    const f = S.form, scan = L.jobs?.scan;
    return `<div class="ac-lst"><div class="ac-lcol"><form class="ac-card ac-add" id="ac-add">
        <input id="ac-url" placeholder="Link kênh: youtube.com/@ten, tiktok.com/@ten…" aria-label="Link kênh" autocomplete="off" value="${esc(f.url)}">
        <button class="primary" type="submit"><i class="ti ti-plus"></i> Thêm kênh</button>
        <select id="ac-brand" class="full" aria-label="Thương hiệu (lấy logo)"><option value="">Không thương hiệu (không có logo)</option>${S.brands.map(b => `<option value="${esc(b.id)}" ${b.id === f.brand ? 'selected' : ''}>Logo của ${esc(brName(b.id))}</option>`).join('')}</select>
        <label class="ac-ck full"><input type="checkbox" id="ac-rights" ${f.rights ? 'checked' : ''}> Tôi có quyền lấy video của kênh này</label></form>${sourceCard()}</div>
      <div class="ac-rcol">${L.error ? `<p class="ac-err">${esc(L.error)}</p>` : ''}${L.migrateError ? `<p class="ac-err">${esc(L.migrateError)}</p>` : ''}${jobText(scan)}
      ${scan?.state === 'error' && Date.now() - Date.parse(scan.finished || 0) < 30 * 60e3 ? `<p class="ac-err">Kiểm kênh lỗi: ${esc(scan.error || '')}</p>` : ''}
      ${L.channels.length ? '<div class="ac-vc"></div>' : `<div class="ac-grid"><div class="ac-first"><b>Thêm kênh đầu tiên</b>Dán link một kênh vào ô thêm kênh, rồi bấm Thêm kênh. Ví dụ:<ul><li>youtube.com/@ten-kenh</li><li>tiktok.com/@ten-kenh</li></ul></div></div>`}</div></div>`;
  }

  // ---------- Video của một kênh ----------
  const STATE = { queued: 'Đang chờ', running: 'Đang làm', downloaded: 'Đã tải', review: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Đã bỏ', error: 'Lỗi', done: 'Đã xử lý' };
  const canPick = v => !v.state || v.state === 'new' || v.state === 'downloaded';
  const isNew = v => v.isNew || S.fresh.has(S.cid + ':' + v.id);
  function shown(list) {
    let a = list.slice();
    if (S.only === 'new') a = a.filter(isNew);
    if (S.only === 'hot') a = a.filter(v => v.score >= 2);
    if (S.only === 'nodl') a = a.filter(v => !v.dl);
    if (S.sort === 'hot') a.sort((x, y) => (y.score ?? -1) - (x.score ?? -1));
    else if (S.sort === 'views') a.sort((x, y) => (y.views ?? -1) - (x.views ?? -1));
    return a;
  }
  function videoRow(v, pick) {
    const st = v.state && v.state !== 'new' ? STATE[v.state] || v.state : '';
    return `<label class="ac-v"><input type="checkbox" data-v="${esc(v.id)}" ${pick.has(v.id) ? 'checked' : ''} ${canPick(v) ? '' : 'disabled'}>
      <span class="ac-th ${v.short ? 'tall' : ''}">${v.thumb ? `<img src="${esc(v.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}${v.dur ? `<span>${clock(v.dur)}</span>` : ''}</span>
      <span class="ac-vm"><a href="${esc(v.url || '')}" target="_blank" rel="noopener noreferrer" title="Mở video gốc">${esc(v.title)}</a>
        <span class="ac-mt">${isNew(v) ? '<span class="ac-new">mới</span>' : ''}${v.views != null ? `<span>${big(v.views)} lượt xem</span>` : ''}${v.score != null ? `<span class="${v.score >= 2 ? 'ac-hot' : ''}" title="Lượt xem so với trung vị của kênh">×${v.score}</span>` : ''}${v.date ? `<span>${esc(v.date)}</span>` : ''}${st ? `<span class="${v.state === 'approved' ? 'ac-ok' : ''}">${st}</span>` : ''}${v.dl && v.state !== 'downloaded' ? '<span class="ac-ok"><i class="ti ti-check"></i> đã tải</span>' : ''}</span>
        ${jobText(v.job)}${v.error ? `<span class="ac-err">${esc(v.error)}</span>` : ''}</span></label>`;
  }
  const footText = pick => (pick.size ? `Đã chọn ${pick.size}` : 'Tick video để chọn');
  function videosView() {
    const r = S.ch; if (!r || r.channel.id !== S.cid) return '<div class="ac-mt ac-empty">Đang tải…</div>';
    const c = r.channel, st = c.stats, vs = shown(c.list), pick = picks(c.id), scan = r.jobs?.scan;
    for (const id of pick) if (!c.list.some(v => v.id === id && canPick(v))) pick.delete(id);
    const stat = (v, l, t = '') => `<div title="${esc(t)}"><b>${v}</b><small>${l}</small></div>`;
    return `<div data-id="${esc(c.id)}">
      <div class="ac-card"><span class="ac-title">${esc(nameOf(c))}</span>
        <div class="ac-mt"><a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(c.url.replace(/^https:\/\/(www\.)?/, ''))}</a> · ${esc(ago(c.scanned))}${c.subs ? ` · ${big(c.subs)} người theo dõi` : ''}</div>
        <div class="ac-row"><button data-a="scan" ${running(scan) ? 'disabled' : ''}><i class="ti ti-refresh"></i> Kiểm ngay</button><button data-a="tpl"><i class="ti ti-crop"></i> Mẫu xử lý</button>
          <button class="ghost" data-a="reveal" title="Mở thư mục video đã tải của kênh"><i class="ti ti-folder-open"></i> Thư mục</button><span class="ac-grow"></span><button class="ghost" data-a="remove"><i class="ti ti-trash"></i> Xoá kênh</button></div>
        ${c.err ? `<p class="ac-err">${esc(c.err)}</p>` : ''}${jobText(scan)}${scan?.state === 'error' && !c.err ? `<p class="ac-err">${esc(scan.error || 'Kiểm kênh lỗi')}</p>` : ''}</div>
      <div class="ac-stats">${stat(st.videos, 'video đã đọc')}${stat(big(st.medianViews), 'lượt xem trung vị', 'Một nửa số video có nhiều hơn mức này')}${stat(st.hot, 'video nổi bật', 'Lượt xem ≥ 2 lần trung vị của kênh')}
        ${stat(st.perWeek ?? '–', 'video / tuần', 'Trong 90 ngày gần nhất (khi biết ngày đăng)')}${stat(clock(st.medianDur) || '–', 'thời lượng trung vị')}${stat(st.downloaded, 'đã tải về Kho')}</div>
      <div class="ac-row ac-tools"><div class="seg">${[['new', 'Mới'], ['hot', 'Nổi bật'], ['views', 'Lượt xem']].map(([k, l]) => `<button data-a="sort" data-s="${k}" class="${S.sort === k ? 'on' : ''}" aria-pressed="${S.sort === k}">${l}</button>`).join('')}</div>
        <select id="ac-only" aria-label="Lọc video"><option value="">Mọi video</option><option value="new" ${S.only === 'new' ? 'selected' : ''}>Chỉ video mới</option><option value="hot" ${S.only === 'hot' ? 'selected' : ''}>Chỉ nổi bật</option><option value="nodl" ${S.only === 'nodl' ? 'selected' : ''}>Chưa tải</option></select></div>
      ${vs.map(v => videoRow(v, pick)).join('') || `<div class="ac-mt ac-empty">${c.list.length ? 'Không có video khớp bộ lọc.' : c.scanned ? 'Kênh chưa có video nào.' : 'Chưa đọc kênh. Bấm Kiểm ngay.'}</div>`}
      <div class="ac-foot"><span class="ac-grow ac-mt" id="ac-picked">${footText(pick)}</span>${c.template ? '' : '<span class="ac-mt ac-hint">Đặt Mẫu xử lý để dùng "Tải và xử lý".</span>'}
        <button data-a="download" ${pick.size ? '' : 'disabled'}><i class="ti ti-download"></i> Tải về Kho</button>
        <button class="primary" data-a="process" ${pick.size && c.template ? '' : 'disabled'}><i class="ti ti-player-play"></i> Tải và xử lý</button></div></div>`;
  }

  // ---------- Đặt mẫu ----------
  async function openTpl(id) {
    // M367: ô chọn videowipe chỉ bật khi máy có lệnh (config.wipe.cmd hoặc PATH, như mục Xoá chữ / logo)
    const [r, vw] = await Promise.all([api('/api/autochan/channel?id=' + id), api('/api/wipe/status')]);
    if (r.error) return toast(r.error);
    S.vw = vw?.cmd ? vw : null;
    const c = r.channel, t = c.template;
    // khung: khung đã lấy riêng, không có thì khung kiểm của video đã xuất
    const done = (c.videos || []).find(v => v.check?.frame);
    S.tpl = { id, title: c.title || c.url, brand: c.brand, old: t, boxes: (t?.wipe?.boxes || []).map(b => ({ ...b })), engine: t?.wipe?.engine || 'ffmpeg', corner: t?.logo?.corner || 'tr', y: t?.sub?.y ?? 78,
      src: r.sample ? fileUrl(id, 'sample') : done ? fileUrl(id, 'frame', done.id) : '', ar: 9 / 16, job: r.jobs?.frame || null };
    S.back = S.view === 'videos' ? 'videos' : 'list'; S.view = 'tpl'; render(); root.scrollTop = 0; refresh();
  }
  async function pollFrame() {
    const t = S.tpl; if (!t || !running(t.job)) return false;
    const r = await api('/api/autochan/channel?id=' + t.id);
    if (S.tpl !== t || S.view !== 'tpl') return false;
    if (r.error) return true;
    t.job = r.jobs?.frame || null;
    if (!running(t.job) && r.sample && t.job?.state !== 'error') t.src = fileUrl(t.id, 'sample') + '&t=' + Date.now();
    render();
    return running(t.job);
  }
  function tplView() {
    const t = S.tpl;
    return `<div class="ac-card ac-ed">
      <div class="ac-frame" id="ac-frame">${t.src ? `<img id="ac-img" src="${esc(t.src)}" alt="Khung của một video trong kênh">` : ''}</div>
      <div><span class="ac-title">${esc(t.title)}</span>
        ${t.src ? '' : '<p class="ac-mt">Chưa có khung video của kênh. Lấy khung sẽ tải video mới nhất về tạm rồi bỏ.</p>'}
        <div class="ac-row"><button data-a="frame" class="${t.src ? 'ghost' : 'primary'}" ${running(t.job) ? 'disabled' : ''}><i class="ti ti-photo"></i> ${t.src ? 'Lấy lại khung' : 'Lấy khung từ video mới nhất'}</button></div>
        ${jobText(t.job)}${t.job?.state === 'error' ? `<p class="ac-err">${esc(t.job.error || 'Không lấy được khung')}</p>` : ''}
        <h3>Vùng xoá chữ cũ</h3><div class="ac-mt">Kéo trên khung để vẽ (tối đa ${MAX_BOXES} vùng).</div><div class="ac-row" id="ac-boxes"></div>
        <label class="ac-mt" for="ac-engine">Cách xoá</label>
        <select id="ac-engine"><option value="ffmpeg" ${t.engine === 'ffmpeg' ? 'selected' : ''}>ffmpeg (nhanh, lấp từ viền)</option>
          <option value="videowipe" ${t.engine === 'videowipe' ? 'selected' : ''} ${S.vw ? '' : 'disabled'}>videowipe (AI, sạch hơn)</option></select>
        <div class="ac-mt">${S.vw ? 'videowipe chậm hơn nhiều (vài phút mỗi phút video, mỗi lần một video); vùng "Chỉ N giây đầu" vẫn xoá bằng ffmpeg.'
          : t.engine === 'videowipe' ? '<span class="ac-err">Mẫu chọn videowipe nhưng máy không còn thấy lệnh videowipe: video sẽ lỗi. Chọn ffmpeg hoặc cài lại.</span>'
          : 'videowipe chưa cài (engine ngoài, tự cài; xem mục Xoá chữ / logo trong Thuộc tính clip).'}</div>
        <h3>Góc đặt logo</h3><div class="ac-seg">${CORNERS.map(([k, l]) => `<button data-a="corner" data-c="${k}" class="${t.corner === k ? 'on' : ''}" aria-pressed="${t.corner === k}">${l}</button>`).join('')}</div>
        ${brand(t.brand)?.logoUrl ? '' : '<div class="ac-mt">Kênh này chưa có logo thương hiệu nên video sẽ không được gắn logo.</div>'}
        <h3>Vị trí phụ đề</h3><div class="ac-mt">Kéo dòng chữ mẫu lên xuống (hoặc phím mũi tên).</div>
        <div class="ac-row"><button class="primary" data-a="save"><i class="ti ti-check"></i> Lưu mẫu</button><button class="ghost" data-a="back">Huỷ</button></div></div></div>`;
  }
  const place = (el, b) => Object.assign(el.style, { left: b.x + '%', top: b.y + '%', width: b.w + '%', height: b.h + '%' });
  const boxEl = (b, i) => { const d = document.createElement('div'); d.className = 'ac-box'; if (i != null) d.innerHTML = `<b>${i + 1}${b.t1 == null ? '' : ' · ' + when(b)}</b>`; place(d, b); return d; };
  // vẽ lại lớp phủ (vùng xoá, logo, sub) mà không dựng lại khung
  function paintTpl() {
    const t = S.tpl, fr = root?.querySelector('#ac-frame'); if (!fr) return;
    fr.querySelectorAll('.ac-box, .ac-logo, .ac-sub').forEach(x => x.remove());
    t.boxes.forEach((b, i) => fr.appendChild(boxEl(b, i)));
    // như applyTemplate: logo vuông rộng size% bề ngang, lề margin% bề ngang
    const size = t.old?.logo?.size ?? 16, m = t.old?.logo?.margin ?? 4, logo = document.createElement('div'), url = logoUrl(t.brand);
    logo.className = 'ac-logo'; logo.innerHTML = url ? `<img src="${esc(url)}" alt="Logo">` : 'Logo';
    Object.assign(logo.style, { width: size + '%', [t.corner[1] === 'l' ? 'left' : 'right']: m + '%', [t.corner[0] === 't' ? 'top' : 'bottom']: m * t.ar + '%' });
    const sb = document.createElement('div');
    sb.className = 'ac-sub'; sb.textContent = 'Phụ đề mẫu ở đây'; sb.tabIndex = 0; sb.setAttribute('role', 'slider');
    sb.setAttribute('aria-label', 'Vị trí phụ đề theo chiều dọc (%)'); sb.setAttribute('aria-valuemin', '5'); sb.setAttribute('aria-valuemax', '95'); sb.setAttribute('aria-valuenow', Math.round(t.y));
    Object.assign(sb.style, { left: (t.old?.sub?.x ?? 50) + '%', top: t.y + '%' });
    fr.append(logo, sb);
    root.querySelector('#ac-boxes').innerHTML = t.boxes.map((b, i) => `<div class="ac-row"><button data-a="rmbox" data-i="${i}" aria-label="Bỏ vùng ${i + 1}">Vùng ${i + 1} <i class="ti ti-x"></i></button>
      <label class="ac-ck"><input type="checkbox" data-head="${i}" ${b.t1 == null ? '' : 'checked'}> Chỉ N giây đầu</label>
      ${b.t1 == null ? '' : `<input type="number" data-sec="${i}" min="0.5" step="0.5" value="${+b.t1}" aria-label="Số giây đầu của vùng ${i + 1}">${+b.t0 > 0 ? `<span class="ac-mt">từ giây ${+b.t0}</span>` : ''}`}</div>`).join('') || '<span class="ac-mt">Chưa vẽ vùng nào: không xoá gì.</span>';
  }
  const setY = y => { S.tpl.y = Math.round(Math.min(95, Math.max(5, y)) * 10) / 10; const sb = root.querySelector('.ac-sub'); sb.style.top = S.tpl.y + '%'; sb.setAttribute('aria-valuenow', Math.round(S.tpl.y)); };
  function onPointer(e) {
    const fr = e.target.closest?.('#ac-frame'); if (!fr || e.button) return;
    const r = fr.getBoundingClientRect(), pct = v => Math.min(100, Math.max(0, v * 100));
    const pt = ev => ({ x: pct((ev.clientX - r.left) / r.width), y: pct((ev.clientY - r.top) / r.height) });
    const sub = !!e.target.closest('.ac-sub');
    if (!sub && S.tpl.boxes.length >= MAX_BOXES) return toast(`Tối đa ${MAX_BOXES} vùng`);
    e.preventDefault();
    const a = pt(e), r2 = n => Math.round(n * 100) / 100;
    const rect = b => ({ x: r2(Math.min(a.x, b.x)), y: r2(Math.min(a.y, b.y)), w: r2(Math.abs(a.x - b.x)), h: r2(Math.abs(a.y - b.y)) });
    const draft = sub ? null : fr.appendChild(boxEl(rect(a)));
    let last = a;
    const move = ev => { last = pt(ev); if (sub) setY(last.y); else place(draft, rect(last)); };
    const up = () => {
      fr.removeEventListener('pointermove', move); fr.removeEventListener('pointerup', up); fr.removeEventListener('pointercancel', up);
      if (sub) return;
      const b = rect(last); draft.remove();
      if (b.w < 1 || b.h < 1) return; // bấm nhầm, không kéo thì bỏ
      // chỉ nới lúc vẽ (mẫu đã lưu mở lại giữ nguyên), kẹp trong khung
      const top = Math.max(0, b.y - PAD_Y), bottom = Math.min(100, b.y + b.h + PAD_Y);
      // cạnh cách mép ngang dưới 4% thì kéo ra sát mép: câu phụ đề dài hơn khung mẫu không thò chữ ra hai bên
      const left = b.x < 4 ? 0 : b.x, right = b.x + b.w > 96 ? 100 : b.x + b.w;
      S.tpl.boxes.push({ ...b, x: r2(left), w: r2(right - left), y: r2(top), h: r2(bottom - top) }); paintTpl();
    };
    fr.setPointerCapture(e.pointerId);
    fr.addEventListener('pointermove', move); fr.addEventListener('pointerup', up); fr.addEventListener('pointercancel', up);
  }
  async function saveTpl() {
    const t = S.tpl;
    // giữ nguyên phần không có trên màn hình (chế độ xoá, cỡ logo, x / cỡ phụ đề, ngôn ngữ): cleanTemplate điền mặc định
    const template = { wipe: { mode: t.old?.wipe?.mode, engine: t.engine, boxes: t.boxes }, logo: { ...(t.old?.logo || {}), corner: t.corner }, sub: { ...(t.old?.sub || {}), y: t.y }, lang: t.old?.lang };
    const r = await api('/api/autochan/update', { id: t.id, template });
    if (r.error) return toast(r.error);
    toast('Đã lưu mẫu'); go(S.back);
  }

  // ---------- Chờ duyệt ----------
  // Chờ duyệt (S48 M383): danh sách thẻ video chung (lọc theo kênh / tìm / sắp xếp) + khung chi tiết của video đang chọn (xem, kiểm vùng xoá, Duyệt / Bỏ)
  const rvKey = v => `${v.channel.id}|${v.id}`;
  const rvSel = () => S.review.find(v => rvKey(v) === S.sel) || S.review[0] || null;
  function reviewDetail(v) {
    if (!v) return '';
    const c = v.channel;
    return `<section class="ac-card" data-id="${esc(c.id)}" data-vid="${esc(v.id)}"><span class="ac-title">${esc(v.title)}</span><div class="ac-mt">${esc(c.title)}</div>
        <div class="ac-rv"><figure><video controls playsinline preload="metadata" src="${fileUrl(c.id, 'output', v.id)}"></video><figcaption class="ac-mt">Video đã xuất</figcaption></figure>
          ${v.check?.frame ? `<figure><span class="ac-shot"><img src="${fileUrl(c.id, 'frame', v.id)}" alt="Khung gốc">${(v.check.boxes || []).map((b, i) => `<span class="ac-box" data-box="${[b.x, b.y, b.w, b.h].map(Number).join()}"><b>${i + 1}${b.t1 == null ? '' : ' · ' + when(b)}</b></span>`).join('')}</span>
            <figcaption class="ac-mt">Khung gốc và vùng xoá: kiểm vùng còn che đúng chữ cũ</figcaption></figure>` : ''}</div>
        ${v.qc ? `<p class="${v.qc.score < 80 || v.qc.issues ? 'ac-err' : 'ac-mt'}" title="Điểm kiểm lỗi tự động của video đã xuất">QC ${v.qc.score}/100${v.qc.issues ? ` · còn ${v.qc.issues} lỗi chưa tự sửa` : ''}</p>` : ''}
        ${(v.notes || []).map(n => `<p class="ac-err">${esc(n)}</p>`).join('')}
        <div class="ac-row"><button class="primary" data-a="approve"><i class="ti ti-check"></i> Duyệt</button><button data-a="reject"><i class="ti ti-x"></i> Bỏ</button><span class="ac-grow"></span>
          <button class="ghost" data-a="open" data-p="${esc(v.project || '')}"><i class="ti ti-external-link"></i> Mở trong Studio</button></div></section>`;
  }
  function reviewView() {
    if (!S.review.length) return `<div class="ac-grid"><div class="ac-mt ac-empty">Không có video nào chờ duyệt.</div></div>`;
    return `<div class="ac-rvw"><div class="ac-vc ac-rvl"></div><div class="ac-rvd">${reviewDetail(rvSel())}</div></div>`;
  }
  const rvItem = v => ({ i: rvKey(v), name: v.title, state: 'review', brand: v.channel.brand || '', edited: v.finished || v.reviewed || v.added || '', sel: rvKey(v) === (rvSel() && rvKey(rvSel())), v,
    kho: v.channel.title || '' });
  const rvCard = it => { const v = it.v;
    return Studio.vcard.card(it, { menu: false, thumb: v.check?.frame ? `<img src="${fileUrl(v.channel.id, 'frame', v.id)}" alt="">` : '<i class="ti ti-movie"></i>',
      meta: `${v.channel.title || ''}${v.qc ? ` · QC ${v.qc.score}/100${v.qc.issues ? ` · ${v.qc.issues} lỗi` : ''}` : ''}` }); };
  function mountReview() {
    const h = root?.querySelector('.ac-rvl'); if (!h) return;
    const vc = Studio.vcard.mount(h, { key: 'autochan-review', view: 'list', compact: true, items: () => S.review.map(rvItem), card: rvCard,
      brands: S.brands.map(b => [b.id, brName(b.id)]), goneLabel: n => `${n} video` });
    h.addEventListener('click', e => {
      const b = e.target.closest('.pc'); if (!b) return;
      S.sel = b.dataset.r; vc.refresh();
      const d = root.querySelector('.ac-rvd'); if (d) { d.innerHTML = reviewDetail(rvSel()); placeBoxes(); }
    });
  }
  const placeBoxes = () => root.querySelectorAll('[data-box]').forEach(el => { const [x, y, w, h] = el.dataset.box.split(',').map(Number); place(el, { x, y, w, h }); });

  // ---------- khung màn ----------
  function render() {
    if (!root) return;
    const v = S.view, focus = document.activeElement?.id, at = document.activeElement?.selectionStart;
    const n = S.list?.totals?.review || S.review.length;
    root.firstElementChild.innerHTML = `<div class="ac-hd"><button class="ghost icon" data-a="${v === 'list' ? 'close' : 'back'}" aria-label="Quay lại" title="Quay lại"><i class="ti ti-arrow-left"></i></button>
      <h2>${v === 'tpl' ? 'Mẫu xử lý' : v === 'review' ? 'Chờ duyệt' : v === 'videos' ? 'Video của kênh' : 'Kênh tự động'}</h2>
      ${v === 'list' ? `<button data-a="review"><i class="ti ti-eye-check"></i> Chờ duyệt${n ? ` <span class="ac-new">${n}</span>` : ''}</button>` : ''}</div>
      ${v === 'tpl' ? tplView() : v === 'review' ? reviewView() : v === 'videos' ? videosView() : listView()}`;
    S.sig = signature();
    if (v === 'list') mountChans();
    if (v === 'review') mountReview();
    if (focus === 'ac-url') { const el = root.querySelector('#ac-url'); el?.focus(); el?.setSelectionRange(at, at); }
    if (focus === 'ac-only') root.querySelector('#ac-only')?.focus();
    // vị trí là số liệu của từng video: đặt bằng JS, không viết style vào chuỗi HTML
    placeBoxes();
    if (v !== 'tpl') return;
    const t = S.tpl, img = root.querySelector('#ac-img');
    root.querySelector('#ac-frame').style.setProperty('--ar', t.ar);
    paintTpl();
    // tỉ lệ khung theo ảnh (dự án dọc 9:16 hoặc ngang 16:9)
    if (img) img.onload = () => { const ar = img.naturalWidth / img.naturalHeight; if (ar && S.tpl === t) { t.ar = ar; img.parentNode.style.setProperty('--ar', ar); paintTpl(); } };
  }
  function go(view) { S.view = view; S.tpl = null; S.sig = ''; render(); if (root) root.scrollTop = 0; refresh(true); }
  const goBack = () => go(S.view === 'tpl' ? S.back : 'list');

  async function act(a, el) {
    const card = el.closest('[data-id]'), id = card?.dataset.id;
    if (a === 'close') return close();
    if (a === 'list' || a === 'review') return go(a);
    if (a === 'back') return goBack();
    if (a === 'videos') { S.cid = id; S.ch = null; S.only = ''; S.fresh.clear(); return go('videos'); }
    if (a === 'sort') { S.sort = el.dataset.s; try { localStorage.setItem('avs.autochanSort', S.sort); } catch {} return render(); }
    if (a === 'autopilot') { close(); return St.openAutopilot?.(); }
    if (a === 'corner') { S.tpl.corner = el.dataset.c; root.querySelectorAll('[data-c]').forEach(b => { b.classList.toggle('on', b === el); b.setAttribute('aria-pressed', b === el); }); return paintTpl(); }
    if (a === 'rmbox') { S.tpl.boxes.splice(+el.dataset.i, 1); return paintTpl(); }
    if (a === 'tpl') return openTpl(id);
    if (S.busy) return;
    S.busy = true;
    const run = async (u, b, ok) => { const r = await api(u, b); if (r.error) { toast(r.error); return null; } if (ok) toast(ok); return r; };
    try {
      if (a === 'save') return await saveTpl();
      if (a === 'frame') { const t = S.tpl, r = await run('/api/autochan/frame', { id: t.id }); if (r && S.tpl === t) { t.job = r.item; render(); refresh(); } return; }
      if (a === 'scan') await run('/api/autochan/scan', { id }, 'Đang kiểm kênh');
      if (a === 'remove') {
        if (!confirm('Xoá kênh này? Video đã tải, dự án và video đã xuất vẫn giữ nguyên.')) return;
        if (await run('/api/autochan/remove', { id }, 'Đã xoá kênh')) return go('list');
        return;
      }
      if (a === 'reveal') return await run('/api/autochan/reveal', { id });
      if (a === 'folder') return await run('/api/autopilot/reveal', { path: el.dataset.p, create: true });
      if (a === 'process' || a === 'download') {
        const only = a === 'download', r = await run('/api/autochan/process', { id, videos: [...picks(id)], only });
        if (r) { picks(id).clear(); toast(r.errors?.[0]?.error || `Đã xếp ${only ? 'tải' : 'xử lý'} ${r.items.length} video, chạy nền`); }
      }
      if (a === 'approve' || a === 'reject') await run('/api/autochan/review', { id, video: card.dataset.vid, action: a }, a === 'approve' ? 'Đã duyệt' : 'Đã bỏ');
      if (a === 'open') {
        if (!el.dataset.p) return toast('Video này không còn dự án');
        // lưu dự án đang mở trước khi đổi (như mở dự án ở trang chủ)
        if (St.TL && !document.body.classList.contains('proj-busy')) { await St.saveNow().catch(() => {}); if (St.dirty) return toast('Chưa lưu được dự án đang mở'); }
        if (await run('/api/open', { path: el.dataset.p })) location.reload();
        return;
      }
      await refresh(true);
    } finally { S.busy = false; }
  }
  async function add(e) {
    e.preventDefault();
    const f = S.form, url = f.url.trim();
    if (!url) return toast('Dán link kênh trước');
    if (!f.rights) return toast('Tick "Tôi có quyền lấy video của kênh này" trước khi thêm');
    const r = await api('/api/autochan/add', { url, rights: true, brand: f.brand });
    if (r.error) return toast(r.error);
    toast(r.existed ? 'Kênh này đã thêm rồi' : 'Đã thêm kênh, đang đọc danh sách video');
    Object.assign(f, { url: '', rights: false });
    const el = root?.querySelector('#ac-url'); if (el) el.value = '';
    await refresh(true);
  }
  function onChange(e) {
    const t = e.target, id = t.closest('[data-id]')?.dataset.id;
    if (t.dataset.head) { const b = S.tpl.boxes[+t.dataset.head]; if (t.checked) Object.assign(b, { t0: 0, t1: HEAD_SEC }); else { delete b.t0; delete b.t1; } paintTpl(); }
    else if (t.dataset.sec) { const b = S.tpl.boxes[+t.dataset.sec]; if (+t.value > (+b.t0 || 0)) b.t1 = +t.value; else t.value = b.t1; }
    else if (t.id === 'ac-engine') S.tpl.engine = t.value;
    else if (t.id === 'ac-brand') S.form.brand = t.value;
    else if (t.id === 'ac-rights') S.form.rights = t.checked;
    else if (t.id === 'ac-only') { S.only = t.value; render(); }
    else if (t.dataset.v) { // chỉ sửa chân trang, không vẽ lại cả danh sách (giữ chỗ cuộn)
      const p = picks(id); t.checked ? p.add(t.dataset.v) : p.delete(t.dataset.v);
      root.querySelector('#ac-picked').textContent = footText(p);
      root.querySelector('[data-a="download"]').disabled = !p.size;
      root.querySelector('[data-a="process"]').disabled = !p.size || !S.ch?.channel.template;
    } else if (t.dataset.sw) {
      const k = t.dataset.sw, req = k === 'folders' ? api('/api/autopilot/settings', { watch: { on: t.checked } }) : api('/api/autochan/update', { id, [k]: t.checked });
      req.then(r => { if (r.error) toast(r.error); refresh(true); });
    }
  }
  // phím không lọt xuống trình dựng bên dưới (Space, Delete…); Esc quay lại
  function onKey(e) {
    if (!root || document.getElementById('modal')?.hidden === false) return;
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); return S.view === 'list' ? close() : goBack(); }
    if (S.view === 'tpl' && e.target.classList?.contains('ac-sub') && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); setY(S.tpl.y + (e.key === 'ArrowUp' ? -1 : 1)); }
  }

  async function open(view) {
    if (root) return;
    root = document.createElement('div'); root.id = 'ac-root';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Kênh tự động');
    root.innerHTML = '<div class="ac-in"></div>';
    root.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) { e.preventDefault(); act(b.dataset.a, b); } });
    root.addEventListener('change', onChange);
    root.addEventListener('input', e => {
      const t = e.target;
      if (t.id === 'ac-url') S.form.url = t.value;
      const b = t.dataset.sec && S.tpl?.boxes[+t.dataset.sec];
      if (b && +t.value > (+b.t0 || 0)) { b.t1 = +t.value; root.querySelectorAll('#ac-frame .ac-box b')[+t.dataset.sec].textContent = `${+t.dataset.sec + 1} · ${when(b)}`; }
    });
    root.addEventListener('submit', add);
    root.addEventListener('pointerdown', onPointer);
    for (const ev of ['dragover', 'drop']) root.addEventListener(ev, e => { e.preventDefault(); e.stopPropagation(); });
    document.body.appendChild(root);
    window.addEventListener('keydown', onKey, true);
    Object.assign(S, { view: view === 'review' ? 'review' : 'list', tpl: null, list: null, sig: '' });
    render();
    const b = await api('/api/brands'); S.brands = Array.isArray(b) ? b : [];
    await refresh(true);
  }
  function close() {
    clearTimeout(S.timer);
    window.removeEventListener('keydown', onKey, true);
    root?.remove(); root = null;
    St.homeQueueRefresh?.(); // S49 M388: khối chờ duyệt của trang chủ
    paintHome();
  }
  // dấu số video mới trên mục "Kênh tự động" ở thanh bên trang chủ (M389)
  async function paintHome() {
    const r = await api('/api/autochan'), n = r.totals?.fresh || 0;
    const el = document.querySelector('#onb-home [data-h="autochan"] .ac-new');
    if (el) { el.hidden = !n; el.textContent = `${n} mới`; }
  }
  St.autochan = { open, close, paintHome };
  setTimeout(paintHome, 1500); // trang chủ tự mở trước khi file này nạp xong
})();
