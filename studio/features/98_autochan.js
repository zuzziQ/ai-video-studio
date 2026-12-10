// S47 M366 · màn Kênh tự động (route studio/routes/98_autochan.mjs, lõi scripts/autochan.mjs). Ba màn, không đi qua timeline:
//   Hồ sơ kênh (thêm, Tự tải, Kiểm ngay, tick video "Tải và xử lý", Xoá, lỗi) · Đặt mẫu (vùng xoá, góc logo, vị trí sub trên một khung)
//   · Chờ duyệt (xem file xuất, khung gốc kèm vùng xoá, Duyệt / Bỏ / Mở trong Studio).
// Màn nổi trên trang chủ, chỉ mở khi bấm thẻ "Kênh tự động" (data-h="autochan" của 02_onboarding). Studio.autochan: open('review'?), close().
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
  // view: list | tpl | review. sig: dữ liệu đã vẽ (không đổi thì không vẽ lại: giữ chỗ cuộn, video đang phát, chữ đang gõ)
  const S = { sel: '', view: 'list', list: null, detail: {}, review: [], brands: [], pick: {}, form: { url: '', rights: false, brand: '' }, tpl: null, sig: '', timer: 0, busy: false };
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
  .ac-vids { max-height: 260px; overflow-y: auto; margin-top: var(--space-2); }
  .ac-vid { display: flex; gap: var(--space-2); align-items: flex-start; padding: var(--space-2) 0; border-top: 1px solid rgb(var(--color-line)); font-size: var(--text-xs); }
  #ac-root .ac-vid input { width: auto; flex: none; margin: 2px 0 0; } .ac-vid span { min-width: 0; overflow-wrap: anywhere; }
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
  .ac-lst > .ac-add { position: sticky; top: var(--space-3); margin: 0; }
  .ac-vc .pc { cursor: default; } .ac-vc .pcx { display: block; width: 100%; } .ac-vc .ac-flat { border: 0; padding: 0 6px 6px; margin: 0; background: none; }
  .ac-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: var(--space-3); align-items: start; min-width: 0; }
  .ac-rvw { display: grid; grid-template-columns: minmax(260px, 360px) minmax(0, 1fr); gap: var(--space-4); align-items: start; min-width: 0; }
  .ac-rvl .pc { cursor: pointer; }
  .ac-rvw .ac-rvd { position: sticky; top: 0; min-width: 0; } .ac-rvw .ac-rvd > .ac-card { margin: 0; }
  @media (max-width: 900px) { .ac-rvw { grid-template-columns: minmax(0, 1fr); } .ac-rvw .ac-rvd { position: static; } }
  .ac-grid > .ac-card { margin: 0; } .ac-grid > .ac-empty { grid-column: 1 / -1; }
  .ac-first { grid-column: 1 / -1; text-align: left; padding: var(--space-4); border: 1px dashed rgb(var(--color-accent) / .5); border-radius: var(--radius-control); background: rgb(var(--color-accent) / .08); }
  .ac-first b { display: block; font-size: var(--text-sm); margin-bottom: var(--space-1); } .ac-rcol { min-width: 0; } .ac-first ul { margin: var(--space-2) 0 0; padding-left: var(--space-4); }
  @media (max-width: 900px) { .ac-lst { grid-template-columns: minmax(0, 1fr); } .ac-lst > .ac-add { position: static; margin-bottom: var(--space-2); } .ac-grid { grid-template-columns: minmax(0, 1fr); } }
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

  // ---------- dữ liệu ----------
  async function load() {
    const [l, r] = await Promise.all([api('/api/autochan'), api('/api/autochan/review')]);
    S.list = l.error ? { error: l.error, channels: [] } : l;
    S.review = r.videos || [];
    const need = S.list.channels.filter(c => c.counts.fresh + c.counts.busy + c.counts.downloaded + c.counts.error);
    const got = await Promise.all(need.map(c => api('/api/autochan/channel?id=' + c.id)));
    S.detail = Object.fromEntries(need.map((c, i) => [c.id, got[i].channel]).filter(x => x[1]));
  }
  const signature = () => JSON.stringify(S.view === 'review' ? [S.view, S.review.map(v => [v.channel.id, v.id]), S.list?.totals?.review]
    : [S.view, S.list, S.detail, (S.list?.channels || []).map(c => ago(c.scanned))]);
  async function refresh(force) {
    if (!root) return;
    clearTimeout(S.timer);
    let wait = 60e3;
    if (S.view === 'tpl') wait = await pollFrame() ? 2000 : 60e3;
    else {
      await load();
      if (!root) return;
      if (force || signature() !== S.sig) render();
      if (S.list.totals?.busy || running(S.list.jobs?.scan)) wait = 2000;
    }
    clearTimeout(S.timer);
    if (root) S.timer = setTimeout(refresh, wait);
  }

  // ---------- Hồ sơ kênh ----------
  function profile(c) {
    const vs = S.detail[c.id]?.videos || [], can = vs.filter(v => v.state === 'new' || v.state === 'downloaded'), pick = picks(c.id);
    for (const id of pick) if (!can.some(v => v.id === id)) pick.delete(id);
    const busy = vs.filter(v => v.state === 'queued' || v.state === 'running'), bad = vs.filter(v => v.state === 'error').slice(0, 5);
    return `<div class="ac-card ac-flat" data-id="${esc(c.id)}">
      ${c.err ? `<p class="ac-err"><i class="ti ti-alert-triangle"></i> ${esc(c.err)}</p>` : ''}
      <div class="ac-row"><label class="ac-ck"><input type="checkbox" role="switch" data-auto ${c.auto ? 'checked' : ''}> Tự tải khi có video mới</label><span class="ac-grow"></span>
        <button data-a="scan"><i class="ti ti-refresh"></i> Kiểm ngay</button><button data-a="tpl" class="${c.template ? '' : 'primary'}"><i class="ti ti-crop"></i> Đặt mẫu</button>
        <button class="ghost" data-a="remove"><i class="ti ti-trash"></i> Xoá</button></div>
      ${c.auto && !c.template ? '<div class="ac-mt">Chưa đặt mẫu: video mới chỉ được tải về và báo.</div>' : ''}
      ${busy.map(v => `<div class="ac-vid"><span><b>${esc(v.title)}</b>${jobText(v.job) || '<div class="ac-mt">Đang chờ</div>'}</span></div>`).join('')}
      ${can.length ? `<div class="ac-vids">${can.map(v => `<label class="ac-vid"><input type="checkbox" data-v="${esc(v.id)}" ${pick.has(v.id) ? 'checked' : ''}><span>${esc(v.title)}
        <span class="ac-mt">${esc(v.date || '')}${v.state === 'downloaded' ? ' · đã tải' : ''}</span></span></label>`).join('')}</div>
        <div class="ac-row"><button class="primary" data-a="process" ${pick.size ? '' : 'disabled'}><i class="ti ti-download"></i> Tải và xử lý</button></div>` : ''}
      ${bad.map(v => `<p class="ac-err">${esc(v.title)}: ${esc(v.error || 'Lỗi')}</p>`).join('')}
    </div>`;
  }
  // Thẻ kênh dùng thẻ video chung (S48 M378): logo làm ảnh, nhãn trạng thái, lọc theo trạng thái; phần việc (Kiểm ngay, Đặt mẫu, chọn video) nằm dưới thẻ.
  const chanItem = c => ({ i: c.id, name: c.title || c.url.replace(/^https:\/\/(www\.)?/, ''), c, brand: c.brand || '', edited: c.scanned || '', aspect: 's',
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
  function listView() {
    const L = S.list; if (!L) return '<div class="ac-mt ac-empty">Đang tải…</div>';
    const f = S.form, scan = L.jobs?.scan;
    return `<div class="ac-lst"><form class="ac-card ac-add" id="ac-add">
        <input id="ac-url" placeholder="Link kênh: youtube.com/@ten, tiktok.com/@ten…" aria-label="Link kênh" autocomplete="off" value="${esc(f.url)}">
        <button class="primary" type="submit"><i class="ti ti-plus"></i> Thêm kênh</button>
        <select id="ac-brand" class="full" aria-label="Thương hiệu (lấy logo)"><option value="">Không thương hiệu (không có logo)</option>${S.brands.map(b => `<option value="${esc(b.id)}" ${b.id === f.brand ? 'selected' : ''}>Logo của ${esc(brName(b.id))}</option>`).join('')}</select>
        <label class="ac-ck full"><input type="checkbox" id="ac-rights" ${f.rights ? 'checked' : ''}> Tôi có quyền lấy video của kênh này</label></form>
      <div class="ac-rcol">${L.error ? `<p class="ac-err">${esc(L.error)}</p>` : ''}${jobText(scan)}
      ${scan?.state === 'error' && Date.now() - Date.parse(scan.finished || 0) < 30 * 60e3 ? `<p class="ac-err">Kiểm kênh lỗi: ${esc(scan.error || '')}</p>` : ''}
      ${L.channels.length ? '<div class="ac-vc"></div>' : `<div class="ac-grid"><div class="ac-first"><b>Thêm kênh đầu tiên</b>Dán link một kênh vào ô bên trái, rồi bấm Thêm kênh. Ví dụ:<ul><li>youtube.com/@ten-kenh</li><li>tiktok.com/@ten-kenh</li></ul></div></div>`}</div></div>`;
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
    S.view = 'tpl'; render(); root.scrollTop = 0; refresh();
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
        <div class="ac-row"><button class="primary" data-a="save"><i class="ti ti-check"></i> Lưu mẫu</button><button class="ghost" data-a="list">Huỷ</button></div></div></div>`;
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
    toast('Đã lưu mẫu'); go('list');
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
    root.firstElementChild.innerHTML = `<div class="ac-hd"><button class="ghost icon" data-a="${v === 'list' ? 'close' : 'list'}" aria-label="Quay lại" title="Quay lại"><i class="ti ti-arrow-left"></i></button>
      <h2>${v === 'tpl' ? 'Đặt mẫu' : v === 'review' ? 'Chờ duyệt' : 'Kênh tự động'}</h2>
      ${v === 'list' ? `<button data-a="review"><i class="ti ti-eye-check"></i> Chờ duyệt${n ? ` <span class="ac-new">${n}</span>` : ''}</button>` : ''}</div>
      ${v === 'tpl' ? tplView() : v === 'review' ? reviewView() : listView()}`;
    S.sig = signature();
    if (v === 'list') mountChans();
    if (v === 'review') mountReview();
    if (focus === 'ac-url') { const el = root.querySelector('#ac-url'); el?.focus(); el?.setSelectionRange(at, at); }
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

  async function act(a, el) {
    const card = el.closest('[data-id]'), id = card?.dataset.id;
    if (a === 'close') return close();
    if (a === 'list' || a === 'review') return go(a);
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
        if (!confirm('Xoá hồ sơ kênh này? Video đã tải, dự án và video đã xuất vẫn giữ nguyên.')) return;
        await run('/api/autochan/remove', { id }, 'Đã xoá hồ sơ');
      }
      if (a === 'process') {
        const r = await run('/api/autochan/process', { id, videos: [...picks(id)] });
        if (r) { picks(id).clear(); toast(r.errors?.[0]?.error || `Đã xếp ${r.items.length} video, chạy nền`); }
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
    toast(r.existed ? 'Kênh này đã có hồ sơ' : 'Đã thêm kênh. Video mới đăng từ giờ sẽ được báo.');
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
    else if (t.dataset.v) { const p = picks(id); t.checked ? p.add(t.dataset.v) : p.delete(t.dataset.v); t.closest('[data-id]').querySelector('[data-a="process"]').disabled = !p.size; }
    else if (t.hasAttribute('data-auto')) api('/api/autochan/update', { id, auto: t.checked }).then(r => { if (r.error) toast(r.error); refresh(true); });
  }
  // phím không lọt xuống trình dựng bên dưới (Space, Delete…); Esc quay lại
  function onKey(e) {
    if (!root || document.getElementById('modal')?.hidden === false) return;
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); return S.view === 'list' ? close() : go('list'); }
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
  }
  St.autochan = { open, close };
})();
