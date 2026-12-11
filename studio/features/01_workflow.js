// AI Video Studio — bố cục theo 5 bước (M82, đợt S10 trong docs/ROADMAP.md).
// Thanh bước giữa header (Chuẩn bị → Nguồn → Dựng → Kiểm tra → Xuất và đăng) + trang Cài đặt; thanh trái chỉ hiện
// công cụ của bước đang mở (vừa chiều cao, thừa thì "Thêm…", S34 M235); menu ⋯ gom việc phụ; chế độ Cơ bản / Chuyên nghiệp lưu theo máy.
// Không bỏ tính năng nào: panel/nút chưa gắn bước rơi vào "Thêm…" của bước Dựng, nút trên header chưa gắn bước vào menu ⋯.
// Gắn bước/mức: Studio.addPanel(id, icon, name, fn, { step, level }) / Studio.addTopButton(html, fn, { step, level }),
// hoặc bảng PANELS / TOPS bên dưới cho panel có sẵn. M84: bảng GROUPS gộp việc trùng thành một mục có tab. Chỉ dùng biến CSS có sẵn (--bg*, --tx*, --acc*, --line*, --r, --rs).
'use strict';
(() => {
  const S = Studio, $ = s => document.querySelector(s), esc = S.esc;
  // S22 M151: bảng mục theo bước × chế độ, tab cột phải, mục Thuộc tính ở lõi features/01_level.core.js (window.LevelCore).
  // C13: chưa chọn chế độ thì người mới (chưa có onboarding.json) vào Cơ bản, người đang dùng giữ Chuyên nghiệp.
  const L = window.LevelCore;
  // S34 M235: số mục trên thanh trái tính theo chiều cao thật (LevelCore.railFit, thu nút trước khi gom vào Thêm…), thay MAX_RAIL = 8
  const STEPS = [['prep', 'Chuẩn bị', 'ti-briefcase'], ['source', 'Nguồn', 'ti-video'], ['build', 'Dựng', 'ti-layers-subtract'],
    ['check', 'Kiểm tra', 'ti-shield-check'], ['ship', 'Xuất và đăng', 'ti-send']];
  const SETTINGS = ['settings', 'Cài đặt', 'ti-settings'];
  // id panel -> [bước, thứ tự, mức]. Mức 'pro' bị ẩn ở chế độ Cơ bản; ở bước có bảng LevelCore.BASIC_RAIL chỉ panel trong bảng hiện.
  const PANELS = {
    // S12 (M97): Kho thay Media ở Chuẩn bị; Media (file của dự án đang mở) chuyển sang bước Dựng
    // S24 M174: Cài đặt dự án (wf-project) — trước ở tab Dự án của cột phải — ngay sau Thương hiệu
    brands: ['prep', 1], 'wf-project': ['prep', 1.5], products: ['prep', 2], kho: ['prep', 3], media: ['build', 2],
    // S13 (M107): Nguồn = video của dự án này (thẻ Video nguồn) + Lời thoại (tab Làm sạch lời nói); Cắt clip từ video dài chỉ
    // hiện trên thanh trái khi video nguồn > 5 phút, lúc nào cũng mở được từ menu ⋯
    // S27 M201: Kịch bản là mục riêng ngay dưới Video nguồn (thêm video → thêm kịch bản → bước Dựng hỏi cần làm gì)
    'wf-new': ['source', 1], 'wf-script': ['source', 1.5], words: ['source', 2], ai: ['source', 3], longform: ['source', 4],
    // S13 (M108): bước Dựng mở đầu bằng một nút "AI dựng" (wf-aihelp, kèm tuỳ chọn Thêm b-roll / Thêm âm thanh = Tự động chạy
    // nối sau); tab Tự động (tuỳ chỉnh b-roll + âm thanh) sang mục B-roll. C15: Tự lái không thuộc bước nào, mở từ nút trên thanh đầu.
    autopilot: ['queue', 1], 'wf-aihelp': ['build', 1], autofill: ['build', 2.3], comp: ['build', 2.5], tpl: ['build', 3], text: ['build', 4], audio: ['build', 5], audioplus: ['build', 5],
    aibroll: ['build', 2.1], 'wf-broll': ['build', 2.2], fx: ['build', 7], gfx: ['build', 7.5], sticker: ['build', 8], icons: ['build', 8.4], shapes: ['build', 8.5], celem: ['build', 8.6], trans: ['build', 9], filter: ['build', 10], dub: ['build', 4.1],
    // S20 M142: Thành phần (tab Lớp) là công cụ dựng như bảng Layers của CapCut / Canva — ở bước Dựng, mọi mức, ngay sau Media
    'wf-qc': ['check', 1],
    'wf-export': ['ship', 1], 'wf-publish': ['ship', 2], schedule: ['ship', 3], batch: ['ship', 4],
    'wf-mode': ['settings', 1], 'wf-engines': ['settings', 2], perf: ['settings', 3, 'pro'], agent: ['settings', 4, 'pro'], stylelab: ['settings', 5, 'pro'],
  };
  // nút header (id) -> 'park' (giấu, panel của bước làm thay) | 'menu' (vào ⋯) | 'bar' (giữ trên thanh đầu, cạnh ⋯). Nút không có ở đây và không có opts.step -> 'menu'.
  const TOPS = { 'ap-topbtn': 'bar', aibtn: 'park', 'pub-btn': 'park', newproj: 'park', aspect: 'park', 'eng-btn': 'menu', 'app-reveal': 'menu', 'bk-sw': 'menu', fitall: 'menu' };
  // M84: việc trùng gộp thành một mục trên thanh trái + dải tab trên panel. Panel thành viên vẫn mở được bằng id
  // (#rail [data-p=x] còn trong DOM, chỉ ẩn); mục trên thanh trái mở lại tab dùng gần nhất.
  const GROUPS = [
    { id: 'audio', name: 'Âm thanh', icon: 'ti-music', tabs: [['audio', 'Nhạc & SFX'], ['audioplus', 'Giọng & trộn']] },
    // M398: bớt mục thanh trái (học CapCut): B-roll vào Media, Dịch & lồng tiếng vào Chữ; AI dựng giữ riêng
    { id: 'media', name: 'Media', icon: 'ti-photo-video', tabs: [['media', 'Media'], ['aibroll', 'Stock & ảnh AI'], ['wf-broll', 'B-roll động'], ['autofill', 'Tự động']] },
    { id: 'text', name: 'Chữ', icon: 'ti-letter-t', tabs: [['text', 'Chữ & phụ đề'], ['dub', 'Dịch & lồng tiếng']] },
    { id: 'speech', name: 'Lời thoại', icon: 'ti-file-text', tabs: [['words', 'Lời thoại'], ['ai', 'Làm sạch lời nói']] },
    // S35 M239: tab Graphic (khối của gói chia theo chức năng) đứng đầu, Hiệu ứng chỉ còn hiệu ứng khung hình.
    // S34 M236: bốn mục chèn đồ hoạ và ba mục hiệu ứng hình gộp thành hai mục có tab (bước Dựng còn 9 mục thay vì 15)
    { id: 'gfx', name: 'Đồ hoạ', icon: 'ti-mood-smile-beam', tabs: [['gfx', 'Graphic'], ['sticker', 'Sticker'], ['icons', 'Icon'], ['shapes', 'Hình khối'], ['celem', 'Element Claude tạo']] },
    { id: 'look', name: 'Hiệu ứng', icon: 'ti-sparkles', tabs: [['fx', 'Hiệu ứng khung'], ['trans', 'Chuyển cảnh'], ['filter', 'Bộ lọc']] },
  ];
  // S34 M236: Thành phần (danh sách element) gộp vào tab Lớp của cột phải (67_layers.js: Tại playhead / Tất cả / Đã chỉnh); panel
  // vẫn mở được bằng id (⌘K, liên kết cũ), chỉ không có nút trên thanh trái
  const OFF_RAIL = new Set(['comp']);
  const SHORT = { longform: 'Tách clip' }; // nhãn thanh trái (60px) của panel tên dài
  const LONG_SRC = 300; // giây: video nguồn dài hơn thì gợi ý Cắt clip từ video dài
  const srcDur = () => (TL ? (META.frames ? META.frames / (TL.fps || 30) : TL.duration || 0) : 0);
  const groupOf = id => GROUPS.find(g => g.tabs.some(t => t[0] === id));

  const store = {
    get(k, d) { try { return localStorage.getItem('avs.' + k) || d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('avs.' + k, v); } catch {} },
  };
  const savedLevel = store.get('uiLevel', '');
  let level = L ? L.initialLevel(savedLevel, null) : savedLevel === 'basic' ? 'basic' : 'pro';
  let step = store.get('step', '');
  // 'queue' (C15): màn hàng đợi Tự lái, như Cài đặt không nằm trên thanh bước; mở bằng nút Tự lái, không mở lại khi vào Studio
  const stepIds = [...STEPS.map(s => s[0]), 'settings', 'queue'];
  if (!stepIds.includes(step) || step === 'queue') step = '';
  // S33 M234: Video mới vừa tạo xong (trang tải lại) mở bước Nguồn (OPEN_KEY trong sessionStorage, chỉ một lần), không mở lại
  // bước lưu lần trước (thường là Dựng): người dùng xem video nguồn, lời thoại rồi tự bấm sang Dựng
  const OPEN_KEY = 'avs-open-step';
  let opened = ''; try { opened = sessionStorage.getItem(OPEN_KEY) || ''; sessionStorage.removeItem(OPEN_KEY); } catch { /* không có sessionStorage */ }
  const want = stepIds.includes(opened) && opened !== 'queue' ? opened : step; // bước lần trước (lưu theo máy), mở lại khi dự án sẵn sàng; trước đó thanh trái đi theo panel mặc định
  // S33 M234: video mới đang làm theo bước (Video mới của thẻ thương hiệu trên trang chủ): { brand, title } tới khi hộp tạo dự án
  // chạy xong (trang tải lại), người dùng bấm Thôi, hoặc rời Chuẩn bị/Nguồn sang bước khác
  let NEW = null;

  const css = document.createElement('style');
  css.textContent = `
  #wf-steps { display: flex; align-items: center; gap: var(--space-050); flex: none; padding: var(--space-050); background: rgb(var(--color-surface-muted)); border: 1px solid rgb(var(--color-line)); border-radius: var(--radius-pill); }
  #wf-steps button { height: 32px; border-radius: var(--radius-pill); padding: 0 12px 0 6px; gap: 8px; background: transparent; border-color: transparent; color: var(--tx2); font-size: 12px; font-weight: 600; }
  #wf-steps button b { width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; background: var(--bg3); border: 1px solid var(--line2); color: var(--tx2); }
  #wf-steps button:hover { background: var(--color-hover); color: var(--tx); }
  /* bước đang chọn theo DESIGN.md quy tắc 2: số là nền đặc --color-accent + chữ --color-accent-fg (trước là navy-300 + chữ tối,
     trùng màu với vòng điểm nên vòng biến mất); nhãn và viền dùng --color-accent-text */
  #wf-steps button.on { background: var(--color-selected-bg); color: var(--color-selected-fg); border-color: var(--color-selected-line); }
  #wf-steps button.on span { color: var(--color-selected-fg); font-weight: 700; }
  #wf-steps button.on b { background: rgb(var(--color-accent)); border-color: rgb(var(--color-accent-text)); color: rgb(var(--color-accent-fg)); font-weight: 700; box-shadow: var(--shadow-accent); }
  #wf-steps button:focus-visible { outline: 2px solid rgb(var(--color-focus)); outline-offset: 2px; }
  #wf-steps .ln { display: none; }
  #wf-morebtn.on { background: var(--bg3); color: var(--tx); }
  /* S34 M235: cỡ nút thanh trái theo chiều cao (LevelCore.RAIL_SIZES 54 / 44 / 38 px); flex: none để nút không tự co lệch số đo */
  #rail > button { flex: none; }
  #rail[data-dense="1"] > button { height: auto; min-height: 44px; } #rail[data-dense="1"] > button .ti { font-size: 18px; }
  #rail[data-dense="2"] > button { height: auto; min-height: 38px; gap: 0; } #rail[data-dense="2"] > button .ti { font-size: 16px; }
  #rail[data-dense] > button { padding-top: var(--space-050); padding-bottom: var(--space-050); } #rail[data-dense="1"] > button .ti { height: 24px; } #rail[data-dense="2"] > button .ti { height: 20px; }
  #ap-topbtn.on { background: var(--acc-soft); border-color: var(--acc-line); color: var(--tx); }
  /* S19 M132: Tự lái thành chỉ báo việc nền nhỏ (biểu tượng + %), điểm bắt đầu ở trang chủ */
  #top > #ap-topbtn { font-size: 12px; gap: 4px; padding: 0 8px; }
  #wf-more { position: fixed; z-index: 60; min-width: 240px; padding: 4px; background: var(--bg2); border: 1px solid var(--line2); border-radius: var(--r); box-shadow: var(--shadow-raised); display: flex; flex-direction: column; gap: 4px; }
  #wf-more[hidden] { display: none; }
  #wf-more .wf-ver { padding: 2px 8px 4px; font-size: var(--text-2xs); color: rgb(var(--color-fg-subtle)); }
  #wf-more > button, #wf-more .selwrap select { width: 100%; justify-content: flex-start; height: 32px; padding: 0 8px; font-size: 13px; background: transparent; border-color: transparent; color: var(--tx); gap: 8px; }
  #wf-more > button:hover, #wf-more .selwrap select:hover { background: var(--bg3); }
  #wf-more .selwrap select { padding-left: 32px; }
  #wf-more .selwrap .ti { left: 8px; }
  #wf-more > button .pct { margin-left: auto; }
  #wf-more hr { border: 0; border-top: 1px solid var(--line); margin: 0 4px; width: calc(100% - 8px); }
  #wf-lvbar { flex: none; } #wf-lvbar button { gap: 4px; } #wf-lvbar .ti { font-size: 14px; }
  .wf-seg { display: inline-flex; background: rgb(var(--color-surface-muted)); border: 1px solid rgb(var(--color-line)); border-radius: var(--radius-pill); padding: var(--space-050); gap: var(--space-050); }
  .wf-seg button { height: 28px; border-radius: var(--radius-pill); padding: 0 8px; font-size: 12px; background: transparent; border-color: transparent; color: var(--tx2); }
  .wf-seg button.on { background: rgb(var(--color-surface)); color: var(--color-selected-fg); font-weight: 700; box-shadow: var(--shadow-xs); }
  #rail button[hidden], #wf-park { display: none; }
  #rail:not([data-dense]) button { height: auto; min-height: 48px; } /* 7 công cụ + "Thêm…" vừa khung ở màn cao 800; cỡ dày do [data-dense] quyết */
  #rail button[data-wf="more"] .ti { color: var(--tx3); }
  #wf-pop { position: fixed; z-index: 60; min-width: 200px; padding: 4px; background: var(--bg2); border: 1px solid var(--line2); border-radius: var(--r); box-shadow: var(--shadow-raised); display: flex; flex-direction: column; gap: 4px; }
  #wf-pop button { justify-content: flex-start; height: 32px; padding: 0 8px; font-size: 13px; background: transparent; border-color: transparent; gap: 8px; }
  #wf-pop button:hover, #wf-pop button.on { background: var(--bg3); }
  .wf-card { border: 1px solid var(--line); background: var(--bg2); border-radius: var(--r); padding: 12px; margin: 4px 0 12px; display: flex; flex-direction: column; gap: 8px; }
  .wf-card h4 { margin: 0; font-size: 13px; display: flex; align-items: center; gap: 8px; }
  .wf-card p { margin: 0; color: var(--tx2); font-size: 12px; line-height: 1.5; }
  .wf-card button { align-self: flex-start; }
  .wf-card.pick { cursor: pointer; } .wf-card.pick:hover { border-color: var(--line3); } .wf-card.pick.on { border-color: var(--acc-line); background: var(--acc-soft); }
  .wf-hint { color: var(--tx3); font-size: 12px; line-height: 1.5; margin: 0 0 8px; }
  .wf-src .wf-name { overflow-wrap: anywhere; min-width: 0; } .wf-src .wf-name .ti { flex: none; }
  .wf-src dl { margin: 0; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 12px; font-size: 12px; }
  .wf-src dt { color: var(--tx3); } .wf-src dd { margin: 0; color: var(--tx2); overflow-wrap: anywhere; min-width: 0; }
  .wf-st { display: flex; flex-direction: column; gap: 4px; margin: 0; padding: 0; list-style: none; font-size: 12px; color: var(--tx2); }
  .wf-st li { display: flex; align-items: center; gap: 8px; } .wf-st .ti { font-size: 16px; color: var(--tx3); } .wf-st .is-done .ti { color: var(--acc); }
  .wf-acts { display: flex; flex-wrap: wrap; gap: 8px; } .wf-card .wf-acts button { align-self: auto; }
  .wf-lnk { background: none; border: 0; padding: 0; height: auto; color: var(--acc); cursor: pointer; font-size: inherit; text-decoration: underline; }
  .wf-st .is-warn .ti { color: var(--warn); }
  /* M113: chỗ cần làm khi mở panel từ cột phải (Studio.workflow.focus) */
  .wf-flash { outline: 2px solid var(--acc); outline-offset: 2px; border-radius: var(--rs); animation: wf-flash 1.8s ease-out; }
  @keyframes wf-flash { 0%, 40% { box-shadow: 0 0 0 6px var(--acc-soft); } 100% { box-shadow: 0 0 0 0 transparent; } }
  @media (prefers-reduced-motion: reduce) { .wf-flash { animation: none; } }
  .wf-burn { display: flex; flex-direction: column; gap: 6px; padding: 8px 10px; border: 1px solid var(--line); border-radius: var(--rs); background: var(--bg2); }
  .wf-burn-opts { display: flex; flex-wrap: wrap; gap: 6px; } .wf-card .wf-burn-opts button { align-self: auto; min-width: 0; white-space: normal; text-align: left; height: auto; min-height: 28px; }
  .wf-burn-opts button.on { background: var(--acc-soft); border-color: var(--acc-line); color: var(--tx); }
  .wf-hint code, .wf-src code { font-size: 12px; color: var(--tx2); overflow-wrap: anywhere; }
  #wf-tabs { display: flex; gap: 4px; padding: 0 12px 8px; flex: none; overflow-x: auto; }
  #wf-tabs[hidden] { display: none; }
  #wf-tabs button { height: 28px; padding: 0 12px; font-size: 12px; background: transparent; border-color: var(--line); color: var(--tx2); white-space: nowrap; }
  #wf-tabs button:hover { background: var(--bg3); color: var(--tx); }
  #wf-tabs button.on { background: var(--acc-soft); border-color: var(--acc-line); color: var(--tx); }
  #libbody .seg [data-mtab="broll"] { display: none; } /* B-roll động đã có tab riêng trong mục B-roll */
  .wf-bq { display: flex; gap: 8px; margin-bottom: 8px; } .wf-bq input { flex: 1; min-width: 0; height: 32px; } .wf-bq button { height: 32px; }
  @media (max-width: 1180px) { #wf-lvbar button span { display: none; } }
  @media (max-width: 1439px) { #wf-steps button:not(.on) span { display: none; } #wf-steps button:not(.on) { padding: 0 6px; } #wf-lvbar button:nth-child(3) { display: none; } } /* M398: laptop chỉ ghi tên bước đang làm (rê chuột xem tên) */
  `;
  document.head.appendChild(css);
  document.body.classList.toggle('wf-basic', level === 'basic');

  // ---------- header: thanh bước, ⋯, chỗ giấu nút ----------
  const top = $('#top');
  const park = document.createElement('div'); park.id = 'wf-park'; document.body.appendChild(park);
  const nav = document.createElement('nav'); nav.id = 'wf-steps'; nav.setAttribute('aria-label', 'Các bước làm video');
  nav.innerHTML = STEPS.map(([k, l], i) => `${i ? '<span class="ln"></span>' : ''}<button data-step="${k}" title="Bước ${i + 1}: ${l}"><b>${i + 1}</b><span>${l}</span></button>`).join('');
  const grow = top.querySelector('.grow');
  grow.after(nav); const grow2 = document.createElement('div'); grow2.className = 'grow'; nav.after(grow2);
  const moreBtn = document.createElement('button'); moreBtn.id = 'wf-morebtn'; moreBtn.className = 'icon'; moreBtn.title = 'Thêm: lịch sử, thư mục, mô hình, cài đặt';
  moreBtn.innerHTML = '<i class="ti ti-dots"></i>'; $('#save').before(moreBtn);
  const more = document.createElement('div'); more.id = 'wf-more'; more.hidden = true;
  // S22 M151: công tắc Cơ bản | Chuyên nghiệp trên thanh đầu, ngay trước ⋯ (trước đây nằm trong menu ⋯)
  const lvBar = document.createElement('span'); lvBar.id = 'wf-lvbar'; lvBar.className = 'wf-seg'; lvBar.dataset.wf = 'lv';
  lvBar.setAttribute('role', 'group'); lvBar.setAttribute('aria-label', 'Chế độ giao diện'); moreBtn.before(lvBar);
  more.innerHTML = `<hr data-wf="tail">
    <button data-wf="longform"><i class="ti ti-scissors"></i> Tách từ video dài…</button>
    <button data-wf="settings"><i class="ti ti-settings"></i> Cài đặt…</button><hr>
    <div class="wf-ver">AI Video Studio <span data-wf="ver"></span></div>`;
  document.body.appendChild(more);
  const tail = more.querySelector('[data-wf="tail"]');
  const LABEL = { fitall: 'Vừa khung (⇧Z)', 'app-reveal': 'Mở thư mục dự án' };
  const toMenu = el => {
    tail.before(el);
    if (!el.textContent.trim() && el.tagName === 'BUTTON') el.insertAdjacentHTML('beforeend', `<span>${esc(LABEL[el.id] || el.title || '')}</span>`); el.addEventListener('click', () => { if (!el.matches('#bk-sw')) closeMore(); }); };
  const toPark = el => park.appendChild(el);
  function placeTop(el, opts) {
    const how = TOPS[el.id] || (opts.step ? 'step' : 'menu');
    if (how === 'park') return toPark(el);
    if (how === 'menu') return toMenu(el);
    if (how === 'bar') return lvBar.before(el);
    // nút mới gắn bước: giấu nút, thêm một mục trên thanh trái mở bằng nút đó
    toPark(el);
    const id = 'wf-btn-' + (el.id || Math.random().toString(36).slice(2, 8));
    PANELS[id] = [opts.step, 50, opts.level === 'pro' ? 'pro' : 'basic'];
    const ic = el.querySelector('.ti')?.className.split(' ').find(c => c.startsWith('ti-')) || 'ti-point';
    S.addPanel(id, ic, (el.textContent || el.title || 'Công cụ').trim().slice(0, 14), () => card(ic, el.textContent.trim() || el.title, el.title, 'Mở', () => el.click()));
  }
  S._top.push(placeTop);
  for (const id of ['newproj', 'aspect']) { const el = document.getElementById(id); if (el) toPark(el); }
  { const h = $('#history')?.closest('.selwrap'); if (h) toMenu(h); const f = $('#fitall'); if (f) toMenu(f); }
  // tính năng đã gọi addTopButton trước khi file này chạy (không có ở bản hiện tại, phòng khi đổi thứ tự)
  for (const el of [...top.children]) if (el.matches('button.ghost:not(#export):not(#save)')) placeTop(el, {});

  const CK = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘K' : 'Ctrl K';
  const LV_DIFF = `Cơ bản: ít công cụ, Claude dựng giúp (công cụ khác mở bằng ${CK}). Chuyên nghiệp: đủ công cụ chỉnh từng element. Đổi lúc nào cũng được.`;
  const LV_TIP = { basic: `Cơ bản: Claude lái, ít công cụ. Công cụ khác vẫn mở bằng ${CK}`, pro: 'Chuyên nghiệp: đủ công cụ từng element' };
  function renderLv() {
    for (const seg of document.querySelectorAll('[data-wf="lv"]'))
      seg.innerHTML = [['basic', 'Cơ bản', 'ti-user'], ['pro', 'Chuyên nghiệp', 'ti-user-star']].map(([k, l, ic]) => `<button data-lv="${k}" class="${level === k ? 'on' : ''}" aria-pressed="${level === k}" title="${esc(LV_TIP[k])}" aria-label="${l}"><i class="ti ${ic}"></i><span>${l}</span></button>`).join('')
        + (S.tip ? S.tip(LV_DIFF, 'Cơ bản khác Chuyên nghiệp thế nào') : ''); // S41 M265: một câu nói khác biệt, ngay tại công tắc
  }
  // Công tắc nằm trên thanh đầu từ S22 M151: vẽ ngay khi mở Studio. Trước đây chỉ vẽ trong setLevel / openMore, nên máy đã lưu
  // avs.uiLevel (không gọi setLevel lúc mở) thấy công tắc rỗng 10 px tới khi mở menu ⋯.
  renderLv();
  // quiet: đặt chế độ lúc mở Studio (C13), không báo toast
  function setLevel(v, quiet = false) {
    level = v === 'basic' ? 'basic' : 'pro'; store.set('uiLevel', level);
    document.body.classList.toggle('wf-basic', level === 'basic');
    renderLv();
    // panel đang mở chỉ có ở Chuyên nghiệp: về mục đầu của bước (panel vẫn mở được bằng ⌘K)
    if (level === 'basic' && panel && hidden(panel) && step && step !== 'queue') goStep(step); else renderRail();
    S.renderInspector?.();
    if (panel === 'wf-mode') renderPanel();
    if (!quiet) S.toast(level === 'basic' ? `Chế độ Cơ bản: Claude lái, công cụ khác mở bằng ${CK}` : 'Chế độ Chuyên nghiệp: hiện đủ công cụ');
  }
  const hidden = id => level === 'basic' && meta(id).level === 'pro';
  document.addEventListener('click', e => { const b = e.target.closest('[data-lv]'); if (b && b.closest('[data-wf="lv"]')) setLevel(b.dataset.lv); });

  function openMore() {
    renderLv(); more.hidden = false; moreBtn.classList.add('on');
    { const v = more.querySelector('[data-wf="ver"]'); if (v) v.textContent = S.META?.version || $('#ver')?.textContent || ''; }
    const r = moreBtn.getBoundingClientRect();
    more.style.top = r.bottom + 4 + 'px'; more.style.left = Math.max(8, Math.min(innerWidth - more.offsetWidth - 8, r.right - more.offsetWidth)) + 'px';
  }
  function closeMore() { more.hidden = true; moreBtn.classList.remove('on'); }
  moreBtn.addEventListener('click', () => (more.hidden ? openMore() : closeMore()));
  document.addEventListener('mousedown', e => {
    if (!more.hidden && !more.contains(e.target) && !moreBtn.contains(e.target) && !e.target.closest('#bk-menu')) closeMore();
    const pop = $('#wf-pop'); if (pop && !pop.contains(e.target) && !e.target.closest('[data-wf="more"]')) pop.remove();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeMore(); $('#wf-pop')?.remove(); } });
  more.querySelector('[data-wf="settings"]').addEventListener('click', () => { closeMore(); goStep('settings'); });
  more.querySelector('[data-wf="longform"]').addEventListener('click', () => { closeMore(); openPanel('longform'); });

  // ---------- thanh trái theo bước ----------
  const meta = id => {
    const o = S._popts[id] || {}, t = PANELS[id];
    const st = stepIds.includes(o.step) ? o.step : t ? t[0] : 'build';
    const opt = o.level || t?.[2];
    return { step: st, order: t ? t[1] : 100, level: L ? L.railLevel(id, st, opt) : opt === 'pro' ? 'pro' : 'basic', known: !!(t || stepIds.includes(o.step)) };
  };
  let overflow = [];
  function filterRail(rail) {
    if (!step) step = meta(panel).step;
    if (meta(panel).step !== step) step = meta(panel).step; // panel mở từ nơi khác (nút, liên kết): đi theo bước của panel
    store.set('step', step);
    if (NEW && !['prep', 'source', 'settings'].includes(step)) NEW = null; // sang Dựng/Kiểm tra/Xuất của dự án đang mở: thôi video mới
    const btns = [...rail.querySelectorAll('button[data-p]')];
    const lead = groupLeads(btns);
    const hideLong = srcDur() <= LONG_SRC && panel !== 'longform';
    for (const b of btns) { const sh = SHORT[b.dataset.p], sp = b.querySelector('span'); if (sh && sp) { b.title = sp.textContent; sp.textContent = sh; } }
    const mine = btns.filter(b => { const m = meta(b.dataset.p), g = groupOf(b.dataset.p); return m.step === step && (!g || lead[g.id] === b) && (!OFF_RAIL.has(b.dataset.p) || b.dataset.p === panel) && (level === 'pro' || m.level === 'basic' || b.dataset.p === panel) && !(hideLong && b.dataset.p === 'longform'); })
      .sort((a, b) => { const x = meta(a.dataset.p), y = meta(b.dataset.p); return (x.known === y.known ? 0 : x.known ? -1 : 1) || x.order - y.order; });
    for (const b of btns) b.hidden = true;
    const fit = railFit(rail, mine.length);
    // panel đang mở nằm trong phần gom: hiện riêng nó, nên chừa thêm một ô
    let n = fit.shown; if (n < mine.length && mine.slice(n).some(b => b.dataset.p === panel)) n = Math.max(1, n - 1);
    const shown = mine.slice(0, n); overflow = mine.slice(n);
    const cur = overflow.find(b => b.dataset.p === panel);
    for (const b of shown) { b.hidden = false; rail.appendChild(b); }
    if (cur) { cur.hidden = false; rail.appendChild(cur); }
    if (overflow.length) {
      const m = document.createElement('button'); m.dataset.wf = 'more'; m.title = 'Công cụ khác của bước này';
      m.innerHTML = `<i class="ti ti-dots-circle-horizontal"></i><span>Thêm…</span>`; rail.appendChild(m);
    }
    for (const b of nav.querySelectorAll('[data-step]')) { const on = b.dataset.step === step; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }
    $('#ap-topbtn')?.classList.toggle('on', step === 'queue');
    renderTabs();
  }
  S._rail.push(filterRail);
  // S34 M235: chiều cao dùng được của #rail (trừ padding) → LevelCore.railFit; đổi cỡ cửa sổ / kéo timeline thì vẽ lại khi số ô đổi
  let railKey = '';
  function railFit(rail, count) {
    const cs = getComputedStyle(rail), h = rail.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
    const f = L?.railFit ? L.railFit(count, h) : { dense: 0, shown: Math.min(count, 8), cap: 8 };
    if (f.dense) rail.dataset.dense = String(f.dense); else delete rail.dataset.dense;
    railKey = `${Math.round(h)}`; return f;
  }
  if (window.ResizeObserver) {
    let t = 0; const rail = $('#rail');
    new ResizeObserver(() => { clearTimeout(t); t = setTimeout(() => { const cs = getComputedStyle(rail); const h = rail.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0); if (`${Math.round(h)}` !== railKey && typeof renderRail === 'function') renderRail(); }, 80); }).observe(rail);
  }
  // mỗi nhóm: một nút đại diện (tab đang mở, hoặc tab dùng gần nhất), đổi nhãn/icon thành tên nhóm
  function groupLeads(btns) {
    const lead = {};
    for (const g of GROUPS) {
      const ids = g.tabs.map(t => t[0]).filter(id => btns.some(b => b.dataset.p === id));
      if (!ids.length) continue;
      const pick = ids.includes(panel) ? panel : ids.includes(store.get('grp.' + g.id, '')) ? store.get('grp.' + g.id, '') : ids[0];
      const b = btns.find(x => x.dataset.p === pick);
      b.innerHTML = `<i class="ti ${g.icon}"></i><span>${esc(g.short || g.name)}</span>`; b.title = g.name; b.classList.toggle('on', ids.includes(panel));
      lead[g.id] = b;
      for (const id of ids) PANEL_TITLE[id] = g.name;
    }
    return lead;
  }
  const tabsEl = document.createElement('div'); tabsEl.id = 'wf-tabs'; tabsEl.setAttribute('role', 'tablist'); tabsEl.hidden = true;
  $('#lib .libhead')?.after(tabsEl);
  function renderTabs() {
    const g = groupOf(panel);
    tabsEl.hidden = !g; if (!g) return;
    store.set('grp.' + g.id, panel);
    const have = new Set(RAIL.map(r => r[0]));
    tabsEl.innerHTML = g.tabs.filter(([id]) => have.has(id)).map(([id, l]) => `<button role="tab" aria-selected="${id === panel}" data-gt="${esc(id)}" class="${id === panel ? 'on' : ''}">${esc(l)}</button>`).join('');
  }
  tabsEl.addEventListener('click', e => { const b = e.target.closest('[data-gt]'); if (b && b.dataset.gt !== panel) openPanel(b.dataset.gt); });
  $('#rail').addEventListener('click', e => {
    const m = e.target.closest('[data-wf="more"]'); if (!m) return;
    if ($('#wf-pop')) return $('#wf-pop').remove();
    const pop = document.createElement('div'); pop.id = 'wf-pop';
    pop.innerHTML = overflow.map(b => `<button data-p="${esc(b.dataset.p)}" class="${b.dataset.p === panel ? 'on' : ''}">${b.querySelector('.ti').outerHTML}${esc(b.textContent.trim())}</button>`).join('');
    const r = m.getBoundingClientRect(); pop.style.left = r.right + 8 + 'px'; pop.style.top = Math.min(r.top, innerHeight - 44 * overflow.length - 16) + 'px';
    pop.onclick = ev => { const b = ev.target.closest('[data-p]'); if (b) { pop.remove(); openPanel(b.dataset.p); } };
    document.body.appendChild(pop);
  });
  function firstOf(st) {
    return RAIL.map(r => r[0]).filter(id => { const m = meta(id); return m.step === st && (level === 'pro' || m.level === 'basic'); })
      .sort((a, b) => meta(a).order - meta(b).order)[0];
  }
  function goStep(st) {
    step = st; let id = firstOf(st);
    const g = id && groupOf(id), last = g && store.get('grp.' + g.id, '');
    if (g) id = RAIL.some(r => r[0] === last) ? last : g.tabs.map(t => t[0]).find(x => RAIL.some(r => r[0] === x)) || id;
    if (id) openPanel(id); else renderRail();
  }
  // S46 M362: người dùng bấm bước (thanh bước, nút Tiếp) thì mở luôn nội dung: ở Cơ bản ngăn thư viện đang đóng nên trước đây chỉ đổi icon
  function openStep(st) { goStep(st); S.cols?.reveal(); S.stepScore?.hide(true); }
  nav.addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (b) openStep(b.dataset.step); });
  // S33 M234: Video mới theo bước: mở Chuẩn bị với thương hiệu chọn sẵn (51_brands.js vẽ thẻ "Video mới"), không mở hộp tạo dự án.
  // Nguồn (Video nguồn / Kịch bản) có thẻ Chọn video → hộp tạo dự án của thương hiệu đó; tạo xong mở lại ở Nguồn (OPEN_KEY).
  function startNew(brand, title) {
    NEW = { brand: typeof brand === 'string' ? brand : '', title: title || '' };
    if (!NEW.title && NEW.brand) S.api('/api/brands').then(r => {
      const b = Array.isArray(r) && r.find(x => x.id === NEW?.brand); if (!b || !NEW) return;
      NEW.title = b.title || b.name || b.id; if (['brands', 'wf-new', 'wf-script'].includes(panel)) S.renderPanel?.();
    }).catch(() => {});
    goStep('prep');
    const lb = $('#libbody'); if (lb) lb.scrollTop = 0; // thẻ "Video mới" ở đầu panel Thương hiệu, panel có thể còn cuộn từ lần trước
  }
  function setNewBrand(brand, title) { if (NEW) { NEW.brand = brand || ''; NEW.title = title || ''; } }
  function cancelNew() { NEW = null; S.renderPanel?.(); }
  const pickNew = () => (S.newProject ? S.newProject({ brand: NEW?.brand ?? undefined, openStep: 'source' }) : clickEl('newproj', 'Chưa có nút Video mới')());

  // ---------- panel do bước thêm: thẻ giải thích + nút làm việc ----------
  function card(ic, title, desc, label, fn) {
    $('#libbody').innerHTML = `<div class="wf-card"><h4><i class="ti ${ic}"></i>${esc(title)}</h4><p>${esc(desc || '')}</p>
      <button class="primary" data-wf="go"><i class="ti ${ic}"></i>${esc(label)}</button></div>`;
    $('#libbody [data-wf="go"]').onclick = fn;
  }
  const clickEl = (id, miss) => () => { const el = document.getElementById(id); if (el) el.click(); else S.toast(miss); };
  // S13 (M107): đã mở dự án → thẻ "Video nguồn" (GET /api/source, studio/routes/14_source.mjs); chưa có → bộ chọn như cũ.
  // C15: một dòng nhắc thả nhiều video vào Nguon/Tha vao day/ cho Tự lái (nút Tự lái trên thanh đầu, M108).
  let SRC = null, srcDir = null, burnBusy = false;
  // S13 M110: phụ đề cháy sẵn trong video gốc (POST /api/source/burnin dò, kết quả ở SRC.burnin); cách xử lý ghi TL.burnin.mode
  const BURN = { off: ['ti-message-off', 'Tắt phụ đề mới'], move: ['ti-arrows-vertical', 'Dời phụ đề mới'], mask: ['ti-blur', 'Che dải chữ cũ'] };
  function scanBurn() {
    if (burnBusy || !SRC?.canScan) return;
    burnBusy = true; const dir = srcDir;
    S.api('/api/source/burnin', {}).then(r => { if (srcDir !== dir) return; if (r?.burnin) SRC.burnin = r.burnin; else S.toast(r?.error || 'Không dò được phụ đề cháy sẵn'); })
      .catch(() => {}).finally(() => { burnBusy = false; if (srcDir === dir && panel === 'wf-new') renderSource(); });
  }
  const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const mb = b => (b >= 1e9 ? (b / 1e9).toFixed(1).replace('.', ',') + ' GB' : Math.max(1, Math.round(b / 1e6)) + ' MB');
  const newVideo = clickEl('newproj', 'Chưa có nút Video mới');
  // S33 M234: thẻ Chọn video của video mới theo bước (thương hiệu đã chọn ở Chuẩn bị); đang mở dự án thì có nút về dự án đó
  function renderNew() {
    const who = NEW.brand ? `thương hiệu <b>${esc(NEW.title || NEW.brand)}</b>` : '<b>không thương hiệu</b> (Kho Chung)';
    $('#libbody').innerHTML = `<div class="wf-card"><h4><i class="ti ti-video-plus"></i>Video mới: chọn video</h4>
      <p>Video mới của ${who}. Chọn video quay sẵn: Studio tách lời thoại, làm phụ đề nháp rồi mở dự án mới ở bước này. Xem lại xong thì bấm sang Dựng.</p>
      <div class="wf-acts"><button class="primary" data-wf="nw-pick"><i class="ti ti-video-plus"></i>Chọn video</button>
        <button data-wf="nw-prep"><i class="ti ti-briefcase"></i>Đổi thương hiệu</button>
        <button data-wf="nw-cancel"><i class="ti ti-x"></i>${TL ? 'Thôi, về dự án đang mở' : 'Thôi'}</button></div></div>`;
  }
  $('#libbody').addEventListener('click', e => {
    const b = e.target.closest('[data-wf^="nw-"]'); if (!b || !NEW) return;
    const a = b.dataset.wf;
    if (a === 'nw-pick') pickNew();
    if (a === 'nw-prep') goStep('prep');
    if (a === 'nw-cancel') cancelNew();
  });
  function renderSource() {
    if (NEW) return renderNew();
    if (!TL) return card('ti-video-plus', 'Tạo dự án từ video thô',
      'Chọn một video quay sẵn: Studio tách lời thoại, làm phụ đề và mở dự án mới để dựng.', 'Chọn video', newVideo);
    if (srcDir !== META.dir) {
      SRC = null; srcDir = META.dir;
      S.api('/api/source').then(r => {
        if (srcDir !== META.dir) return; SRC = r?.error ? { failed: true } : r;
        if (SRC.canScan && !SRC.burnin) scanBurn(); // dò một lần cho dự án chưa dò
        if (panel === 'wf-new') renderSource();
      }).catch(() => { SRC = { failed: true }; });
    }
    const d = srcDur(), cap = (CAP || []).length, capOn = cap > 0 && TL.caption_style !== 'none' && TL.burnin?.mode !== 'off';
    const faceT = TL.face_track?.keys?.length > 0, face = faceT || !!TL.face;
    const mute = !!TL.speech?.none; // S16 M119: transcribe.py không thấy lời thật (nhạc, tiếng ồn sự kiện)
    const st = (done, text) => `<li class="${done ? 'is-done' : ''}"><i class="ti ${done ? 'ti-circle-check' : 'ti-circle-dashed'}"></i>${text}</li>`;
    const where = !SRC ? 'Đang đọc…' : SRC.failed ? 'Không đọc được' : SRC.inKho ? `${esc(SRC.kho.title)} · <code>${esc(SRC.rel)}</code>${SRC.exists ? '' : ' (không còn file)'}`
      : SRC.name ? `Ngoài Kho${SRC.exists ? '' : ' (không còn file)'}` : 'Dự án cũ, chưa ghi video gốc';
    const B = SRC?.burnin, bm = B?.found && BURN[TL.burnin?.mode] ? TL.burnin.mode : null, pc = v => Math.round(v * 100) + '%';
    const burnLi = !SRC || SRC.failed ? '' : burnBusy ? '<li><i class="ti ti-loader-2"></i>Đang dò phụ đề cháy sẵn…</li>'
      : !B ? (SRC.canScan ? st(false, 'Chưa dò phụ đề cháy sẵn') : '')
      : !B.found ? st(true, 'Không thấy phụ đề cháy sẵn')
      : `<li class="${bm ? 'is-done' : 'is-warn'}"><i class="ti ${bm ? 'ti-circle-check' : 'ti-alert-triangle'}"></i>Video gốc có phụ đề cháy sẵn${bm ? ` · ${BURN[bm][1]}` : ''}</li>`;
    const low = B?.found && B.y0 + B.y1 > 1;
    const burnBox = B?.found && B.design ? `<div class="wf-burn"><p>Chữ cũ nằm ở dải ${pc(B.y0)}–${pc(B.y1)} chiều cao khung; phụ đề mới đặt ở đó sẽ chồng lên. Chọn một cách:</p>
        <div class="wf-burn-opts">${Object.entries(BURN).map(([k, [ic, lb]]) => `<button data-wf="src-burn-${k}" class="${bm === k ? 'on' : ''}" aria-pressed="${bm === k}"
          title="${k === 'move' ? `Phụ đề mới nằm ${low ? 'trên' : 'dưới'} dải chữ cũ` : k === 'mask' ? 'Làm mờ dải chữ cũ, phụ đề mới giữ nguyên chỗ' : 'Chỉ còn chữ cũ của video gốc'}"><i class="ti ${ic}"></i>${k === 'move' ? `Dời phụ đề ${low ? 'lên trên' : 'xuống dưới'}` : lb}</button>`).join('')}</div>
        <button class="wf-lnk" data-wf="src-burn-scan">Dò lại</button></div>` : '';
    // S41 M270: dự án tạo từ nhiều video, chưa ghép: không mời chép lời riêng video đầu; lời từng video chép ở Ghép cảnh quay (thẻ dưới)
    const takes = (TL._starter?.takes || 0) > 1 && (TL.clips || []).filter(c => !c.hidden).length <= 1;
    $('#libbody').innerHTML = `<div class="wf-card wf-src"><h4 class="wf-name"><i class="ti ti-movie"></i>${esc(SRC?.name || META.name || 'Dự án')}</h4>
      <dl><dt>Độ dài</dt><dd>${mmss(d)}${SRC?.size ? ` · ${mb(SRC.size)}` : ''}</dd>
        <dt>Vị trí</dt><dd>${where}${SRC?.inKho && SRC.exists ? ` <button class="wf-lnk" data-wf="src-reveal">Mở thư mục</button>` : ''}</dd></dl>
      <ul class="wf-st">${mute ? st(true, `Video không có lời nói${TL.speech.dropped ? ` · đã bỏ ${TL.speech.dropped} đoạn whisper nghe nhầm` : ''}: không phụ đề, giữ nguyên cả clip`) : st(cap, cap ? `Đã tách lời thoại (${cap} câu)` : 'Chưa tách lời thoại') + st(capOn, capOn ? 'Phụ đề đang bật' : cap ? 'Phụ đề đang tắt' : 'Chưa có phụ đề')}${st(face, faceT ? 'Đã dò mặt theo thời gian' : face ? 'Đã dò vị trí mặt' : 'Chưa dò mặt')}${burnLi}</ul>
      ${burnBox}
      <div class="wf-acts"><button data-wf="src-change" title="Chọn video khác: Studio tạo dự án mới, dự án này vẫn giữ trong Kho"><i class="ti ti-replace"></i>Đổi video</button>
        <button data-wf="src-new" title="Trang chủ: mẫu, video dài, hàng loạt, dự án gần đây"><i class="ti ti-plus"></i>Tạo dự án khác</button></div></div>
      ${cap || mute || takes || !S.ctaTranscribe ? '' : S.ctaTranscribe('')}
      <div class="wf-card"><h4><i class="ti ti-arrow-right"></i>Tiếp theo: kịch bản</h4><p>Có kịch bản thì thêm vào để phụ đề đúng chữ và AI dựng theo dấu. Không có thì bỏ qua, sang chọn việc cần làm.</p>
        <div class="wf-acts"><button class="primary" data-wf="src-next"><i class="ti ti-file-text"></i>Thêm kịch bản</button><button data-wf="src-skip"><i class="ti ti-list-check"></i>Bỏ qua, chọn việc cần làm</button></div></div>
      ${d > LONG_SRC ? `<div class="wf-card"><h4><i class="ti ti-scissors"></i>Video dài ${Math.round(d / 60)} phút</h4><p>Cắt thành nhiều clip ngắn: AI chọn đoạn hay, mỗi đoạn thành một dự án.</p>
        <button data-wf="src-long"><i class="ti ti-scissors"></i>Tách từ video dài</button></div>` : ''}
      ${S.mergeTakes?.card ? S.mergeTakes.card() : ''}
      <p class="wf-hint"><i class="ti ti-stack-2"></i> Nhiều video cho nhiều clip riêng? Thả vào <code>Nguon/Tha vao day/</code>${SRC?.kho ? ` trong Kho ${esc(SRC.kho.title)}` : ''} để Tự lái làm mỗi video một clip.</p>`;
  }
  // S27 M201: mục Kịch bản (trước là thẻ trong Video nguồn): ô kịch bản của 19_script.js + nút sang bước Dựng (Bạn muốn làm gì?)
  function renderScript() {
    if (NEW) return renderNew();
    if (!TL) return card('ti-video-plus', 'Thêm video trước', 'Kịch bản gắn với một dự án: chọn video quay sẵn ở mục Video nguồn trước.', 'Chọn video', newVideo);
    $('#libbody').innerHTML = `<p class="wf-hint"><i class="ti ti-info-circle"></i> Không bắt buộc. Dán chữ hoặc mở .txt, .docx, Excel; dấu như [B-ROLL: …] [NHẠC: …] để AI dựng làm theo.</p>
      <div class="wf-card"><h4><i class="ti ti-file-text"></i>Kịch bản</h4><div id="wf-script"></div></div>
      <div class="wf-card"><h4><i class="ti ti-arrow-right"></i>Tiếp theo: chọn việc cần làm</h4><p>Bước Dựng hỏi bạn cần gì: cắt nhịp, cố định mặt, A-roll, B-roll, nhạc… Studio chỉ làm việc bạn chọn.</p>
        <button class="primary" data-wf="scr-next"><i class="ti ti-list-check"></i>Chọn việc cần làm</button></div>`;
    S.scriptCard?.mount($('#wf-script')); // S17 M123: kịch bản có sẵn (studio/features/19_script.js)
  }
  $('#libbody').addEventListener('click', e => {
    if (panel !== 'wf-new') return;
    const b = e.target.closest('[data-wf^="src-"]'); if (!b) return;
    const a = b.dataset.wf;
    if (a === 'src-change') newVideo();
    if (a === 'src-new') (S.openHome || newVideo)();
    if (a === 'src-long') openPanel('longform');
    if (a === 'src-next') openPanel('wf-script');
    if (a === 'src-skip') goStep('build');
    if (a === 'src-reveal') S.api('/api/source/reveal', {}).then(r => { if (!r.ok) S.toast(r.error || 'Không mở được thư mục'); });
    if (a === 'src-burn-scan') { if (SRC) SRC.canScan = true; scanBurn(); renderSource(); }
    const m = a.startsWith('src-burn-') && a.slice(9), B = SRC?.burnin;
    if (m && BURN[m] && B?.design && S.TL) {
      S.pushUndo();
      if (S.TL.burnin?.mode === m) delete S.TL.burnin; else S.TL.burnin = { ...B.design, mode: m };
      S.changed(); renderSource();
    }
  });
  S.addPanel('wf-new', 'ti-video', 'Video nguồn', renderSource);
  S.addPanel('wf-script', 'ti-file-text', 'Kịch bản', renderScript);
  $('#libbody').addEventListener('click', e => { if (panel === 'wf-script' && e.target.closest('[data-wf="scr-next"]')) goStep('build'); });
  // trạng thái AI dựng giúp (kế hoạch, cảnh AI, QC nhanh) do 20_ai.js vẽ (S.ai.renderBuild); chưa có thì thẻ mở hộp như cũ
  S.addPanel('wf-aihelp', 'ti-wand', 'AI dựng', () => (S.ai?.renderBuild ? S.ai.renderBuild() : card('ti-wand', 'AI dựng',
    'Claude đọc lời thoại rồi đặt graphic, phụ đề, nhạc và hiệu ứng âm thanh. Bạn xem lại và sửa từng thứ sau.', 'AI dựng', clickEl('aibtn', 'Tính năng AI chưa sẵn sàng'))));
  // B-roll động (9.080 media_card, GET /api/broll) — cùng dữ liệu với tab "B-roll động" cũ của Media, nay nằm trong mục B-roll
  let bq = '', bres = [], bbusy = false;
  const r2 = v => Math.round(v * 100) / 100;
  function renderBroll() {
    $('#libbody').innerHTML = `<div class="wf-bq"><input id="wf-bq" placeholder="Chủ đề, ví dụ: tiền, AI, nhà đẹp" value="${esc(bq)}"><button data-wf="bq"><i class="ti ti-search"></i>Tìm</button></div>
      <p class="wf-hint">${bbusy ? 'Đang tìm…' : 'Chữ và hình hoạt hình dựng sẵn. Bấm một mục để chèn tại đầu phát.'}</p>
      <div class="bres">${bres.map((b, i) => `<div data-wfb="${i}"><i class="ti ti-movie"></i><div><b>${esc(b.text || b.id)}</b><small>${esc(b.template)} · ${esc(b.id)}</small></div><i class="ti ti-plus add"></i></div>`).join('')}</div>`;
    const inp = $('#wf-bq'); inp.onkeydown = e => { if (e.key === 'Enter') findBroll(); }; inp.oninput = () => (bq = inp.value);
  }
  async function findBroll() {
    if (!bq.trim()) return S.toast('Gõ chủ đề trước');
    bbusy = true; renderBroll();
    try { const r = await S.api('/api/broll?q=' + encodeURIComponent(bq.trim())); bres = Array.isArray(r) ? r : []; } catch { bres = []; }
    bbusy = false; if (panel === 'wf-broll') { renderBroll(); $('#wf-bq')?.focus(); }
    if (!bres.length) S.toast('Không thấy b-roll hợp chủ đề này');
  }
  $('#libbody').addEventListener('click', e => {
    if (panel !== 'wf-broll') return;
    if (e.target.closest('[data-wf="bq"]')) return findBroll();
    const b = e.target.closest('[data-wfb]'), it = b && bres[+b.dataset.wfb]; if (!it || !S.TL) return;
    S.pushUndo(); const T = S.T;
    const sc = { type: 'media_card', t0: r2(T), t1: r2(Math.min(S.TL.duration, T + 3)), screen: { broll: { id: it.id, ...(it.text ? { text: it.text } : {}) } } };
    S.TL.scenes.push(sc); S.changed(); S.select(S.compOf(sc));
  });
  S.addPanel('wf-broll', 'ti-movie', 'B-roll động', renderBroll);
  S.addPanel('wf-qc', 'ti-shield-check', 'Kiểm tra', () => {
    // thẻ "Kiểm tra chất lượng" và "Nhiều phiên bản" của 16_qc.js tự chèn vào panel có [data-ai="open"]
    $('#libbody').innerHTML = `<p class="wf-hint">Soi lỗi trước khi xuất: chữ tràn khung, graphic che mặt, phụ đề quá dài, đoạn trống, âm lượng.</p><span data-ai="open" hidden></span>`;
  });
  S.addPanel('wf-export', 'ti-upload', 'Xuất', () => (S.exports ? S.exports.render() : card('ti-upload', 'Xuất video', // M112: bản xuất + lịch sử ở 55_exports.js
    'Chọn khổ hình (9:16, 1:1, 16:9) và chất lượng, rồi dựng ra file MP4.', 'Xuất video', clickEl('export', 'Chưa có nút Xuất'))));
  // S41 M264: Đăng và Mô hình vẽ thẳng nội dung trong panel (52_publish.js / 28_engines.js), không còn thẻ bấm hộ nút trên thanh đầu
  S.addPanel('wf-publish', 'ti-send', 'Đăng', () => (S.publishPanel ? S.publishPanel($('#libbody')) : card('ti-send', 'Gói đăng mạng xã hội',
    'Caption, hashtag và ảnh bìa cho TikTok, YouTube, Facebook từ video vừa xuất.', 'Mở gói đăng', clickEl('pub-btn', 'Tính năng Đăng chưa sẵn sàng'))));
  S.addPanel('wf-engines', 'ti-cpu', 'Mô hình AI & giọng đọc', () => (S.enginesPanel ? S.enginesPanel($('#libbody')) : card('ti-cpu', 'Mô hình AI & giọng đọc',
    'Chọn mô hình viết chữ (Claude hoặc Ollama chạy trên máy) và giọng đọc VieNeu.', 'Mở cài đặt mô hình', clickEl('eng-btn', 'Tính năng Mô hình chưa sẵn sàng'))));
  S.addPanel('wf-mode', 'ti-adjustments', 'Giao diện', () => {
    const opt = (k, ic, t, d) => `<div class="wf-card pick ${level === k ? 'on' : ''}" data-lv="${k}"><h4><i class="ti ${ic}"></i>${t}</h4><p>${d}</p></div>`;
    $('#libbody').innerHTML = `<p class="wf-hint">Đổi lúc nào cũng được, lưu trên máy này.</p><div data-wf="lv">
      ${opt('basic', 'ti-user', 'Cơ bản', `Claude lái, bạn duyệt: mỗi bước vài công cụ chính, Thuộc tính gọn. Công cụ khác mở bằng ${CK}.`)}
      ${opt('pro', 'ti-user-star', 'Chuyên nghiệp', 'Hiện đủ mọi công cụ, tab Lớp và mọi mục Thuộc tính.')}</div>`;
  });

  // S24 M174 (C37): Cài đặt dự án của video đang mở (tên, khổ, thương hiệu riêng, gói style, phụ đề, ghi chú chung, vị trí mặt).
  // HTML + sự kiện ở studio.js (Studio.project, projectPanel cũ của tab Dự án); ở đây chỉ gắn vào bước Chuẩn bị.
  S.addPanel('wf-project', 'ti-settings', 'Dự án', () => {
    const body = $('#libbody');
    if (!TL || !S.project) { body.innerHTML = '<p class="wf-hint">Mở một dự án để chỉnh cài đặt của video.</p>'; return; }
    body.innerHTML = `<p class="wf-hint">Chỉ áp cho video này. Bộ thương hiệu dùng chung sửa ở mục Thương hiệu.</p>${S.project.html()}`;
    S.project.mount(body);
  });

  // ---------- inspector (S22 M151): ở body.wf-basic renderInspector thu mục phụ sau "Thêm thuộc tính" (LevelCore.splitSections) ----------

  // ---------- M113: mở đúng panel rồi tô sáng chỗ cần làm (cột phải 03_nextstep; nút sửa của M114) ----------
  // focus(id, sel): id panel (tra bước qua PANELS/meta, nhóm có tab thì mở đúng tab); sel = selector hoặc mảng selector thử
  // lần lượt trong #libbody (panel có thể vẽ muộn: thử lại tới ~2 s), không thấy thì tô thẻ đầu của panel.
  let flashT = 0;
  function focus(id, sel) {
    if (RAIL.some(r => r[0] === id)) { if (hidden(id)) setLevel('pro'); openPanel(id); }
    else if (stepIds.includes(id)) return goStep(id);
    else return S.toast('Chưa có công cụ này');
    const sels = (Array.isArray(sel) ? sel : sel ? [sel] : []).filter(Boolean);
    let n = 0; clearTimeout(flashT);
    const hit = () => {
      const root = $('#libbody'); if (!root || panel !== id) return;
      let el = null; for (const q of sels) { try { el = root.querySelector(q); } catch { el = null; } if (el) break; }
      if (!el && sels.length && n++ < 20) { flashT = setTimeout(hit, 100); return; }
      el = el || root.querySelector('.wf-card, .ai-card, .bk-card, .xp-it') || root.firstElementChild; if (!el) return;
      for (const o of document.querySelectorAll('.wf-flash')) o.classList.remove('wf-flash');
      el.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      void el.offsetWidth; el.classList.add('wf-flash');
      if (el.matches('button:not([disabled]), input, select, textarea')) el.focus({ preventScroll: true });
      // panel vẽ lại ngay sau đó (vd. panel Xuất đọc xong lịch sử): tô lại phần tử mới, tối đa 3 lần
      flashT = setTimeout(() => { if (!el.isConnected && redo++ < 3) { n = 0; hit(); } else flashT = setTimeout(() => el.classList.remove('wf-flash'), 1400); }, 600);
    };
    let redo = 0;
    requestAnimationFrame(hit);
  }

  // cho 03_nextstep / 04_cmdk: đổi bước, tra bước/nhóm của panel, mở panel + tô sáng (focus)
  S.workflow = { STEPS, SETTINGS, PANELS, goStep, openStep, focus, meta, groupOf, setLevel, hidden, get step() { return step; }, get level() { return level; }, openMore, closeMore,
    startNew, setNewBrand, cancelNew, get newFlow() { return NEW; }, OPEN_KEY };
  // C13: chưa từng chọn chế độ → hỏi trạng thái hướng dẫn; người mới (chưa có onboarding.json) vào Cơ bản, còn lại Chuyên nghiệp
  if (L && !L.LEVELS.includes(savedLevel)) S.api('/api/onboarding').then(r => {
    if (!r || r.error || store.get('uiLevel', '')) return; // lỗi đọc: giữ Chuyên nghiệp, hỏi lại lần sau; người dùng đã bấm công tắc trong lúc chờ
    setLevel(L.initialLevel('', !!r.isNew), true);
  }).catch(() => {});
  S.onReady(() => { if (want && meta(panel).step !== want) goStep(want); else renderRail(); if (opened) S.cols?.reveal(); }); // M362: dự án vừa tạo: mở sẵn nội dung bước
  renderRail();
})();
