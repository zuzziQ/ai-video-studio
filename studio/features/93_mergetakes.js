// S41 M266 · Ghép cảnh quay (server: studio/routes/93_mergetakes.mjs, job nền `merge_takes` = scripts/merge_takes.mjs,
// lõi thuần 93_mergetakes.core.js). Dựng thực tế thường có nhiều video quay: bảng này cho đưa nhiều video vào dự án, sắp thứ tự,
// gom take nói lại, cắt đầu / cuối hỏng, rồi dựng track chính (TL.clips) một bước hoàn tác.
//   Studio.mergeTakes.open(files?)  mở bảng; files (File[] / FileList) = video người dùng vừa thả: tải lên media/ của dự án đang mở
//                                   (/api/upload tách khung) rồi mở.
//   Studio.mergeTakes.pend(files)   S41 M267: trang chủ cất video còn lại khi tạo dự án từ nhiều video; dự án mới mở thì tự thêm.
//   Studio.mergeTakes.card()        thẻ ở bước Nguồn (01_workflow.js renderSource): "N video · Ghép cảnh quay" + Thêm video.
//   Bảng: ảnh bìa đầu / cuối + thời lượng + giờ quay, kéo thả đổi thứ tự, bật / tắt từng video (take nói lại mặc định tắt, không xoá),
//   bật / tắt đề xuất cắt, nghe thử từng dòng. "Claude sắp xếp" / "Đọc lại (không AI)" chạy job nền (chép lời nếu thiếu, giờ quay,
//   kịch bản); "Theo giờ quay" / "Theo tên file" sắp ngay trên máy. Đã dựng rồi mà thêm video: đề xuất chỗ chèn từng video,
//   "Chèn" không xáo phần đã chỉnh tay (insertClipAt của studio/clips.js, ripple phụ đề / cảnh).
//   S41 M274 "Theo kịch bản" (khi dự án có kịch bản, lõi 93_scriptcut.core.js, job mode `script`): bảng theo frame kịch bản, mỗi câu
//   một lần nói (luật / Claude chọn lần nói trọn cuối; đổi lần nói, bật / tắt, nghe thử), dẫn trực tiếp = hình + tiếng của clip,
//   voice off = lời ở track "Voice off" + hình theo cột SOURCE (tắt tiếng); source không dùng = B-roll trám (chèn ở đầu xem).
//   S41 M275: Dựng lưu B-roll trám vào .studio/merge/broll.json; Media › Dự án này hiện nhóm "B-roll trám" (Studio.mergeTakes.broll(),
//   .insertBroll(i)) để chèn làm lớp phủ toàn khung ở đầu xem.
//   "Dựng" thay track chính + track Voice off + phụ đề, một bước hoàn tác.
(() => {
  const S = window.Studio, { $, esc } = S, C = window.MergeTakesCore;
  if (!C) return;
  const css = document.createElement('style');
  css.textContent = `#modalbox.mt-wide{width:min(900px,96vw)}
.mt-bar{display:flex;flex-wrap:wrap;gap:var(--space-1);align-items:center;margin:var(--space-2) 0}
.mt-bar .sp{flex:1}
.mt-list{max-height:56vh;overflow:auto;display:flex;flex-direction:column;gap:var(--space-1)}
.mt-row{display:grid;grid-template-columns:auto auto auto minmax(0,1fr) auto;gap:var(--space-2);align-items:center;padding:var(--space-1) var(--space-2);border:1px solid var(--color-line-strong);border-radius:var(--radius-control);background:var(--color-bg)}
.mt-row.off{opacity:.55}.mt-row.drag{outline:2px dashed var(--color-accent)}.mt-row.over{border-color:var(--color-accent)}
.mt-row .hd{cursor:grab;color:var(--color-fg-muted)}
.mt-th{display:flex;gap:2px}.mt-th img{width:44px;height:44px;object-fit:cover;border-radius:4px;background:var(--color-line)}
.mt-tx{min-width:0;font-size:var(--text-xs);color:var(--color-fg-muted);display:flex;flex-direction:column;gap:2px}
.mt-tx b{color:var(--color-fg);font-size:var(--text-sm);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mt-tx .why{overflow-wrap:anywhere}.mt-tag{display:inline-flex;gap:4px;align-items:center;flex-wrap:wrap}
.mt-tag span{border:1px solid var(--color-line-strong);border-radius:999px;padding:0 6px}
.mt-tag .best{border-color:var(--color-success);color:var(--color-success)}
.mt-trim{cursor:pointer}.mt-trim input{margin:0 4px 0 0;vertical-align:-2px}
.mt-ins{margin-top:var(--space-2);padding:var(--space-2);border:1px dashed var(--color-line-strong);border-radius:var(--radius-control);font-size:var(--text-xs)}
.mt-ins li{margin:2px 0}.mt-msg{font-size:var(--text-xs);color:var(--color-fg-muted);margin:var(--space-1) 0}.mt-msg.warn{color:var(--color-warning)}
.mt-k{border:1px solid rgb(var(--color-line-strong));border-radius:var(--radius-pill);padding:0 6px;font-size:var(--text-2xs);font-weight:400;color:rgb(var(--color-fg-muted));white-space:nowrap}
.mt-k.voice{border-color:rgb(var(--color-accent-text) / .6);color:rgb(var(--color-accent-text))}
.mt-pv{width:100%;max-height:200px;background:rgb(var(--color-black));border-radius:var(--radius-control);margin-top:var(--space-1)}
/* S41 M282: Dựng theo kịch bản. Hộp cột dọc: đầu (nút, chip) · danh sách cuộn · chân luôn hiện */
#modalbox.mt-sc{display:flex;flex-direction:column;overflow:hidden;width:min(960px,96vw);padding:var(--space-4) var(--space-5)}
#modalbox.mt-sc h3{margin-bottom:var(--space-2)}
.mt-sc .mt-bar{margin:0 0 var(--space-2)}
.mt-sc .mt-list{flex:1 1 auto;min-height:120px;max-height:none;gap:var(--space-2);overscroll-behavior:contain}
.mt-chips{display:flex;flex-wrap:wrap;gap:var(--space-1);align-items:center;margin-bottom:var(--space-2)}
.mt-c{display:inline-flex;align-items:center;gap:var(--space-050);min-height:24px;max-width:100%;min-width:0;padding:0 var(--space-2);border:1px solid rgb(var(--color-line-strong));border-radius:var(--radius-pill);background:rgb(var(--color-surface-muted));font-size:var(--text-xs);color:rgb(var(--color-fg-muted));white-space:nowrap}
.mt-c b{color:rgb(var(--color-fg));font-weight:600;overflow:hidden;text-overflow:ellipsis;min-width:0}
.mt-c.ell{overflow:hidden;text-overflow:ellipsis;display:inline-block;line-height:22px}
.mt-c.warn{border-color:rgb(var(--color-warning) / .5);color:rgb(var(--color-warning-text))}
button.mt-c{cursor:pointer;font:inherit;font-size:var(--text-xs)}button.mt-c:hover{background:rgb(var(--color-surface-hover))}
.mt-c .ui-mono,.mt-se .ui-mono{font-family:var(--font-mono)}
.mt-warns{list-style:none;margin:0 0 var(--space-2);padding:var(--space-1);max-height:132px;overflow:auto;border:1px solid rgb(var(--color-warning) / .35);border-radius:var(--radius-control);background:rgb(var(--color-warning) / .06)}
.mt-warns li{margin:0}.mt-warns button span{min-width:0;overflow-wrap:anywhere}.mt-warns button,.mt-warns li>span{display:flex;gap:var(--space-2);width:100%;text-align:left;padding:var(--space-050) var(--space-2);border:0;background:none;font-size:var(--text-xs);color:rgb(var(--color-fg-muted));border-radius:var(--radius-xs)}
.mt-warns button{cursor:pointer;white-space:normal;height:auto}.mt-warns button:hover{background:rgb(var(--color-surface-hover));color:rgb(var(--color-fg))}.mt-warns b{color:rgb(var(--color-warning-text));white-space:nowrap}
.mt-fr{border:1px solid rgb(var(--color-line-strong));border-radius:var(--radius-control);background:rgb(var(--color-surface))}
.mt-fr.hl{border-color:rgb(var(--color-accent-text))}
.mt-fr h5{position:sticky;top:0;z-index:2;margin:0;padding:var(--space-1) var(--space-2);min-height:var(--h-md);font-size:var(--text-sm);display:flex;gap:var(--space-2);align-items:center;background:rgb(var(--color-surface-muted));border-bottom:1px solid rgb(var(--color-line));border-radius:var(--radius-control) var(--radius-control) 0 0;min-width:0}
.mt-fr h5 .src{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:var(--text-xs);font-weight:400;color:rgb(var(--color-fg-muted))}
.mt-fr h5 .cnt{font-size:var(--text-2xs);font-weight:400;color:rgb(var(--color-fg-subtle));white-space:nowrap}
.mt-fr .bd{padding:var(--space-1) var(--space-2) var(--space-2);display:flex;flex-direction:column;gap:2px}
.mt-note,.mt-scr{display:flex;gap:var(--space-1);align-items:flex-start;font-size:var(--text-xs);color:rgb(var(--color-fg-muted));min-width:0}
.mt-note .t,.mt-scr .t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mt-note.open .t{white-space:normal;overflow-wrap:anywhere}
.mt-note a{color:rgb(var(--color-accent-text))}
.mt-more{flex:none;border:0;background:none;padding:0 var(--space-050);font-size:var(--text-xs);color:rgb(var(--color-accent-text));cursor:pointer}.mt-more[hidden]{display:none}
.mt-se{display:grid;grid-template-columns:auto auto minmax(0,1fr) auto;gap:0 var(--space-2);align-items:center;min-height:40px;padding:var(--space-050) var(--space-1);border-radius:var(--radius-xs);font-size:var(--text-xs)}
.mt-se:hover{background:rgb(var(--color-surface-hover) / .5)}
.mt-se + .mt-se{border-top:1px solid rgb(var(--color-line) / .6)}
.mt-se.off .mt-st,.mt-se.off .mt-take{opacity:.5}
.mt-se.weak{box-shadow:inset 2px 0 0 rgb(var(--color-warning))}
.mt-se input{margin:0}
.mt-ib{width:var(--h-sm);height:var(--h-sm);padding:0;display:inline-flex;align-items:center;justify-content:center}
.mt-st{min-width:0;display:flex;flex-direction:column;gap:1px;cursor:pointer;line-height:1.4}
.mt-st .sc{color:rgb(var(--color-fg));display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.mt-st .said{color:rgb(var(--color-fg-subtle));overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mt-st.two .sc{-webkit-line-clamp:1}
.mt-st.open .sc,.mt-st.open .said{display:block;-webkit-line-clamp:unset;white-space:normal;overflow-wrap:anywhere}
.mt-st mark{background:rgb(var(--color-warning) / .2);color:rgb(var(--color-warning-text));border-radius:2px;padding:0 1px}
.mt-sx{position:relative;display:flex;gap:var(--space-1);align-items:center;justify-content:flex-end;min-width:0}
.mt-flag{display:inline-flex;align-items:center;gap:2px;padding:0 6px;min-height:20px;border-radius:var(--radius-pill);font-size:var(--text-2xs);white-space:nowrap;background:rgb(var(--color-warning) / .16);color:rgb(var(--color-warning-text))}
.mt-flag.bad{background:rgb(var(--color-danger) / .16);color:rgb(var(--color-danger-text))}
.mt-take{display:inline-flex;align-items:center;gap:var(--space-1);height:var(--h-sm);max-width:260px;min-width:0;padding:0 var(--space-2);border-radius:var(--radius-pill);font-size:var(--text-xs)}
.mt-take .l{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.mt-take.voice{border-color:rgb(var(--color-accent-text) / .55)}.mt-take .ti{flex:none}
.mt-take[aria-expanded="true"]{border-color:rgb(var(--color-accent-text))}
.mt-pop{position:absolute;right:0;top:calc(100% + 4px);z-index:5;width:min(420px,80vw);max-height:240px;overflow:auto;padding:var(--space-1);background:rgb(var(--color-surface-raised));border:1px solid rgb(var(--color-line-strong));border-radius:var(--radius-control);box-shadow:var(--shadow-overlay);display:flex;flex-direction:column;gap:2px}
.mt-opt{display:grid;grid-template-columns:auto minmax(0,1fr);gap:var(--space-2);align-items:center;padding:var(--space-050) var(--space-1);border-radius:var(--radius-xs)}
.mt-opt[aria-selected="true"]{background:var(--color-selected-bg)}
.mt-opt .pk{border:0;background:none;padding:var(--space-050) 0;text-align:left;font-size:var(--text-xs);color:rgb(var(--color-fg));cursor:pointer;min-width:0;overflow-wrap:anywhere;white-space:normal;height:auto}
.mt-opt .pk small{display:block;color:rgb(var(--color-fg-subtle))}
.mt-foot{flex:none;align-items:center;border-top:1px solid rgb(var(--color-line));margin-top:var(--space-2);padding-top:var(--space-2)}
.mt-foot .sum{font-size:var(--text-xs);color:rgb(var(--color-fg-muted));min-width:0}.mt-foot .sp{flex:1}
@media (max-width:640px){
  #modalbox.mt-sc{padding:var(--space-3)}
  .mt-se{grid-template-columns:auto auto minmax(0,1fr);padding:var(--space-1)}
  .mt-sx{grid-column:3;justify-content:flex-start;flex-wrap:wrap;margin-top:2px}
  .mt-take{max-width:100%}
  .mt-pop{left:0;right:0;width:auto}
}`;
  document.head.appendChild(css);
  const A = { st: null, plan: null, rows: null, by: null, timer: null, open: false, busy: false, pvEnd: null, view: 'order', sp: null };
  const SC = () => window.ScriptCutCore; // nạp sau file này (thứ tự tên file): đọc lúc dùng
  const s1 = v => (+v || 0).toFixed(1).replace('.', ',');
  const hhmm = iso => { const d = iso ? new Date(iso) : null; return d && Number.isFinite(+d) ? `${d.getDate()}/${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : ''; };
  const box = () => $('#modalbox');
  // video hiện có + lời của kế hoạch (nếu kế hoạch còn khớp file); lời Video mới chưa cắt lấy từ phụ đề
  function videos() {
    const V = (A.st?.videos || []).map(v => ({ ...v })), P = A.plan?.videos || [];
    for (const v of V) {
      const p = P.find(x => x.file === v.file && x.seq?.seq === v.seq?.seq);
      if (p) Object.assign(v, { words: p.words || [], ...(p.voiced ? { voiced: p.voiced } : {}), ...(p.env ? { env: p.env } : {}), scriptPos: p.scriptPos ?? null, shot: v.shot || p.shot });
    }
    const TL = S.TL, track = (TL?.clips || []).filter(c => !c.hidden);
    if (track.length === 1 && !(+track[0].in > .01)) {
      const v = V.find(x => x.file && x.file === track[0].audio);
      if (v && !v.words?.length) v.words = (S.CAP || []).flatMap(c => c.words || []).map(w => ({ w: w.w, s: w.s, e: w.e }));
    }
    return V;
  }
  // kế hoạch còn dùng được khi cùng bộ video (theo file) với danh sách hiện tại
  const planFits = (pl, V) => pl?.rows && pl.mode !== 'insert' && pl.videos?.length === V.length && V.every(v => pl.videos.some(p => p.file === v.file));
  function rowsFrom(V) {
    if (planFits(A.plan, V)) {
      const map = new Map(A.plan.videos.map(p => [p.id, V.find(v => v.file === p.file)?.id]));
      return { by: A.plan.by, rows: A.plan.rows.map(r => ({ ...r, id: map.get(r.id), trimOn: !!r.trim })).filter(r => r.id), groups: (A.plan.groups || []).map(g => ({ ...g, ids: g.ids.map(i => map.get(i)).filter(Boolean), best: map.get(g.best) })) };
    }
    const h = C.heuristic(V); return { by: h.by, rows: h.rows.map(r => ({ ...r, trimOn: !!r.trim })), groups: h.groups };
  }
  async function refresh() {
    try { const r = await S.api('/api/mergetakes'); if (!r.error) A.st = r; } catch { /* server cũ */ }
    if (A.st?.plan && (!A.plan || A.plan.at !== A.st.plan.at)) { try { const r = await S.api('/api/mergetakes/plan'); A.plan = r.plan || null; } catch { A.plan = null; } A.rows = null; A.sp = null; if (A.plan?.mode === 'script') A.view = 'script'; }
    fillCard();
    const j = A.st?.job;
    clearTimeout(A.timer);
    if (j && ['queued', 'running'].includes(j.state)) A.timer = setTimeout(refresh, 2000);
    if (A.open) render();
  }
  const newOnes = () => (A.st?.videos || []).filter(v => !v.onTrack);
  // ---------- thẻ ở bước Nguồn ----------
  function card() { setTimeout(refresh, 0); return '<div id="mt-card"></div>'; }
  function fillCard() {
    const el = $('#mt-card'); if (!el) return;
    const V = A.st?.videos || [], n = V.length, nw = newOnes().length, built = A.st?.built;
    el.innerHTML = `<div class="wf-card"><h4><i class="ti ti-stack-2"></i>Nhiều video quay</h4>
      <p>${n >= 2 ? `Dự án có <b>${n} video</b>${built && nw ? `, ${nw} video chưa có trên track chính` : ''}. Sắp thứ tự, bỏ take nói lại rồi dựng track chính.` : 'Quay nhiều lần, nhiều đoạn? Thêm các video còn lại: Studio (và Claude nếu muốn) sắp đúng thứ tự, gom take nói lại, cắt đầu / cuối hỏng.'}</p>
      <div class="wf-acts">${n >= 2 ? `<button class="primary" data-mt="open"><i class="ti ti-arrows-sort"></i>Ghép cảnh quay</button>` : ''}
        <button data-mt="addmore"><i class="ti ti-video-plus"></i>Thêm video<input type="file" data-mt="add" accept="video/*" multiple hidden></button></div></div>`;
  }
  // ---------- tải video lên dự án ----------
  async function upload(files) {
    const F = [...(files || [])].filter(f => /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name));
    if (!F.length) return 0;
    if (!S.TL) { S.toast('Mở hoặc tạo dự án trước rồi thêm video'); return 0; }
    let ok = 0;
    for (let i = 0; i < F.length; i++) {
      S.toast(`Đang thêm video ${i + 1}/${F.length}: ${F[i].name} (tách khung hình)…`);
      try { const r = await fetch('/api/upload?name=' + encodeURIComponent(F[i].name), { method: 'POST', body: F[i] }); if (r.ok) ok++; else S.toast(`Không thêm được ${F[i].name}`); }
      catch { S.toast(`Không thêm được ${F[i].name}`); }
    }
    try { if (typeof MEDIA !== 'undefined') MEDIA = await S.api('/api/media'); } catch { /* panel Media đọc lại khi mở */ } // eslint-disable-line no-global-assign
    return ok;
  }
  // ---------- nhiều video thả ở trang chủ: dự án mới từ video đầu, các video còn lại chờ ----------
  // S41 M267: hộp Dự án mới của trang chủ (02_onboarding.js) liệt kê đủ video, tạo dự án từ video đầu rồi gọi pend(còn lại): cất vào
  // IndexedDB (File giữ được qua lần tải lại trang). Dự án mới mở xong (dự án khác lúc cất, ≤ 1 clip, trong 30 phút) thì tự thêm vào
  // media/, không hỏi, không mở bảng, không dựng: người dùng đi lần lượt Chuẩn bị → Nguồn (Kịch bản, Ghép cảnh quay) → Dựng.
  const PKEY = 'avs-mt-pending', DB = 'avs-mergetakes';
  const idb = () => new Promise((ok, bad) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
  const tx = async (mode, fn) => { const db = await idb(); return new Promise((ok, bad) => { const t = db.transaction('files', mode), st = t.objectStore('files'), r = fn(st); t.oncomplete = () => { db.close(); ok(r?.result); }; t.onerror = () => { db.close(); bad(t.error); }; }); };
  async function stash(files) {
    await tx('readwrite', st => { st.clear(); files.forEach((f, i) => st.put(f, i)); });
    try { sessionStorage.setItem(PKEY, JSON.stringify({ at: Date.now(), from: S.META?.dir || '', n: files.length })); } catch { /* không có sessionStorage */ }
  }
  async function takePending() {
    let p = null; try { p = JSON.parse(sessionStorage.getItem(PKEY) || 'null'); } catch { /* hỏng: bỏ */ }
    if (!p || !S.TL) return;
    const fresh = Date.now() - p.at < 30 * 60e3, isNew = S.META?.dir && S.META.dir !== p.from && (S.TL.clips || []).length <= 1;
    if (fresh && !isNew) return; // vẫn ở dự án cũ (đang tạo, hoặc đã huỷ): để lần mở dự án sau
    try { sessionStorage.removeItem(PKEY); } catch { /* bỏ qua */ }
    let files = []; try { files = (await tx('readonly', st => st.getAll())) || []; await tx('readwrite', st => st.clear()); } catch { return; }
    if (!fresh || !files.length) return;
    const n = await upload(files); A.rows = null; await refresh();
    S.toast(n ? `Đã thêm ${n} video vào dự án. Làm lần lượt: Chuẩn bị (sản phẩm) → Nguồn (Kịch bản, Ghép cảnh quay) → Dựng.` : 'Chưa thêm được video còn lại: thêm lại ở bước Nguồn');
  }
  async function open(files) {
    const F = [...(files || [])];
    if (!S.TL) return S.toast('Mở hoặc tạo dự án trước rồi thêm video');
    if (F.length) { const n = await upload(F); if (n) S.toast(`Đã thêm ${n} video vào dự án`); }
    A.open = true; A.rows = null;
    S.modal('<h3><i class="ti ti-stack-2"></i> Ghép cảnh quay</h3><div class="loading"><i class="ti ti-loader-2 spin"></i> Đang đọc video…</div>');
    box().classList.add('mt-wide');
    await refresh(); render();
  }
  function close() { A.open = false; A.pop = null; stopPv(); box().classList.remove('mt-wide', 'mt-sc'); box().onclick = null; box().onchange = null; box().onkeydown = null; S.closeModal(); }
  // ---------- bảng ----------
  function render() {
    if (!A.open) return;
    box().classList.toggle('mt-sc', A.view === 'script');
    if (A.view === 'script') return renderScript();
    const V = videos(); if (!A.rows) { const r = rowsFrom(V); A.rows = r.rows; A.by = r.by; A.groups = r.groups; }
    const j = A.st?.job, run = j && ['queued', 'running'].includes(j.state), pl = A.plan, nw = newOnes(), built = A.st?.built && nw.length;
    const vOf = id => V.find(v => v.id === id) || {}, gOf = id => (A.groups || []).find(g => g.ids.includes(id));
    const row = (r, i) => {
      const v = vOf(r.id), g = gOf(r.id), tr = r.trim;
      return `<div class="mt-row${r.on ? '' : ' off'}" draggable="true" data-mi="${i}">
        <i class="ti ti-grip-vertical hd" title="Kéo để đổi thứ tự"></i>
        <input type="checkbox" data-mon="${i}" ${r.on ? 'checked' : ''} title="Dùng video này">
        <span class="mt-th"><img src="${esc(S.purl(v.thumb || ''))}" alt="" loading="lazy"><img src="${esc(S.purl(v.thumbEnd || v.thumb || ''))}" alt="" loading="lazy"></span>
        <span class="mt-tx"><b title="${esc(v.file || '')}">${i + 1}. ${esc(v.name || r.id)}</b>
          <span>${s1(v.dur)}s${v.shot ? ` · quay ${hhmm(v.shot)}` : ''}${r.reason ? ` · <span class="why">${esc(r.reason)}</span>` : ''}</span>
          ${g || tr ? `<span class="mt-tag">${g ? `<span class="${g.best === r.id ? 'best' : ''}" title="${esc(g.why || '')}">${g.best === r.id ? 'take tốt nhất' : 'take nói lại'} · nhóm ${esc(g.id.replace('g', ''))}</span>` : ''}
            ${tr ? `<label class="mt-trim" title="${esc(tr.why || '')}"><input type="checkbox" data-mtr="${i}" ${r.trimOn ? 'checked' : ''}>cắt, giữ ${s1(tr.in)}–${s1(tr.out)}s${tr.why ? ` (${esc(tr.why)})` : ''}</label>` : ''}</span>` : ''}</span>
        <button class="mini" data-mpv="${i}" title="Nghe thử" ${v.file ? '' : 'disabled'}><i class="ti ti-player-play"></i></button></div>`;
    };
    const on = A.rows.filter(r => r.on).length;
    const msg = run ? `<p class="mt-msg"><i class="ti ti-loader-2 spin"></i> ${esc(j.step || 'Đang chờ')}${j.progress ? ` ${Math.round(j.progress * 100)}%` : ''}</p>`
      : j?.state === 'error' ? `<p class="mt-msg warn"><i class="ti ti-alert-triangle"></i> Lần đọc trước lỗi: ${esc(String(j.error || '').slice(0, 160))}</p>`
      : pl?.aiError && planFits(pl, V) ? `<p class="mt-msg warn"><i class="ti ti-alert-triangle"></i> Claude không trả lời được (${esc(pl.aiError.slice(0, 120))}): đang dùng thứ tự ${pl.by === 'script' ? 'theo kịch bản' : pl.by === 'name' ? 'theo tên file' : 'theo giờ quay'}.</p>`
      : planFits(pl, V) ? `<p class="mt-msg">${pl.by === 'claude' ? `<i class="ti ti-sparkles"></i> Claude đề xuất${pl.note ? `: ${esc(pl.note)}` : ''}` : '<i class="ti ti-list-check"></i> Đã đọc lời, giờ quay'}${A.by !== pl.by ? ` · đang sắp ${A.by === 'name' ? 'theo tên file' : A.by === 'time' ? 'theo giờ quay' : 'tay'}` : ''}</p>`
      : `<p class="mt-msg">Chưa đọc lời từng video: thứ tự ${A.by === 'name' ? 'theo tên file' : 'theo giờ quay'}. Bấm <b>Claude sắp xếp</b> để Claude nghe lời, gom take nói lại, đề xuất cắt.</p>`;
    const ins = built ? insertBox(V) : '';
    box().innerHTML = `<h3><i class="ti ti-stack-2"></i> Ghép cảnh quay</h3>
      <div class="mt-bar"><button data-mt="ai" ${run ? 'disabled' : ''}><i class="ti ti-sparkles"></i> Claude sắp xếp</button>
        <button data-mt="noai" ${run ? 'disabled' : ''} title="Chép lời, đọc giờ quay, gom take bằng luật, không gọi Claude"><i class="ti ti-list-search"></i> Đọc lại (không AI)</button>
        ${A.st?.script ? `<button data-mt="script" ${run ? 'disabled' : ''} title="Cắt lặng, câu nói hỏng; mỗi câu lấy lần nói trọn cuối; dẫn trực tiếp / voice off theo kịch bản"><i class="ti ti-script"></i> Theo kịch bản</button>` : ''}
        <span class="sp"></span><button data-mt="time"><i class="ti ti-clock"></i> Theo giờ quay</button><button data-mt="name"><i class="ti ti-sort-ascending-letters"></i> Theo tên file</button></div>
      ${msg}<div class="mt-list">${A.rows.map(row).join('')}</div><video class="mt-pv" hidden playsinline></video>${ins}
      <div class="acts"><button class="primary" data-mt="build" ${on ? '' : 'disabled'}><i class="ti ti-layers-subtract"></i> Dựng ${on} video${A.st?.built ? ' (thay track chính)' : ''}</button>
        <button data-mt="addmore"><i class="ti ti-video-plus"></i> Thêm video<input type="file" data-mt="add" accept="video/*" multiple hidden></button><button data-mt="close">Đóng</button></div>`;
    wire();
  }
  // đã dựng rồi mà thêm video: chỗ chèn (Claude nếu kế hoạch chèn còn khớp, không thì luật theo giờ quay / tên file)
  function insertSugg(V) {
    const nw = newOnes().map(v => V.find(x => x.file === v.file)).filter(Boolean), track = S.TL.clips || []; // cả clip ẩn: chỉ số khớp clipLayout()
    const clips = track.map(c => ({ ...c, _mt: c._mt || V.find(v => v.seq?.seq === c.src?.seq)?.file || c.audio }));
    let out = C.insertPlan(clips, V, nw.map(v => v.id));
    const pi = A.plan?.mode === 'insert' && A.plan.insert;
    if (pi) out = out.map(x => { const v = V.find(y => y.id === x.id), p = pi.find(y => A.plan.videos.find(z => z.id === y.id)?.file === v.file); if (!p?.by) return x; const af = p.after && V.find(y => y.file === A.plan.videos.find(z => z.id === p.after)?.file); return { ...x, after: af ? af.id : null, at: C.atAfter(clips, V, af ? af.id : null), reason: p.reason || x.reason, by: 'claude' }; });
    return { out, clips };
  }
  function insertBox(V) {
    const { out } = insertSugg(V), name = id => esc(V.find(v => v.id === id)?.name || id);
    return `<div class="mt-ins"><b><i class="ti ti-row-insert-bottom"></i> Video mới, chèn vào track đã dựng (giữ nguyên phần đã chỉnh tay)</b>
      <ul>${out.map(x => `<li>${name(x.id)} → ${x.after ? `sau ${name(x.after)}` : 'đầu track'}${x.reason ? ` <span class="muted">(${x.by === 'claude' ? 'Claude: ' : ''}${esc(x.reason)})</span>` : ''}</li>`).join('')}</ul>
      ${out.some(x => !V.find(v => v.id === x.id)?.words?.length) ? '<p class="mt-msg warn"><i class="ti ti-alert-triangle"></i> Video mới chưa đọc lời: chèn bây giờ thì phần đó chưa có phụ đề. Bấm Đọc lời hoặc Hỏi Claude trước.</p>' : ''}
      <div class="mt-bar"><button class="primary" data-mt="insert"><i class="ti ti-row-insert-bottom"></i> Chèn ${out.length} video</button><button data-mt="insnoai"><i class="ti ti-list-search"></i> Đọc lời (không AI)</button><button data-mt="insai"><i class="ti ti-sparkles"></i> Hỏi Claude chỗ chèn</button></div></div>`;
  }
  function wire() {
    const b0 = box(); let drag = null;
    b0.onclick = e => {
      const t = e.target, on = t.closest('[data-mon]'), tr = t.closest('[data-mtr]'), pv = t.closest('[data-mpv]'), b = t.closest('[data-mt]');
      if (on) { A.rows[+on.dataset.mon].on = on.checked; A.by = 'tay'; return render(); }
      if (tr) { A.rows[+tr.dataset.mtr].trimOn = tr.checked; return; }
      if (pv) return preview(+pv.dataset.mpv);
      if (!b) return;
      const a = b.dataset.mt;
      if (a === 'close') return close();
      if (a === 'addmore') { if (t.tagName !== 'INPUT') b.querySelector('input')?.click(); return; }
      if (a === 'time' || a === 'name') { const p = C.resort({ rows: A.rows }, videos(), a); A.rows = p.rows; A.by = a; return render(); }
      if (a === 'ai' || a === 'noai') return start({ ai: a === 'ai' });
      if (a === 'script') { A.view = 'script'; if (A.plan?.mode !== 'script') return start({ ai: true, mode: 'script' }); return render(); }
      if (a === 'insai' || a === 'insnoai') return start({ ai: a === 'insai', mode: 'insert' });
      if (a === 'build') return build();
      if (a === 'insert') return insert();
    };
    b0.onchange = async e => { const f = e.target.closest('input[data-mt="add"]'); if (!f || !f.files.length) return; const n = await upload(f.files); if (n) { S.toast(`Đã thêm ${n} video`); A.rows = null; await refresh(); } };
    b0.querySelectorAll('.mt-row').forEach(el => {
      el.ondragstart = e => { drag = +el.dataset.mi; el.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', String(drag)); } catch { /* Safari cũ */ } };
      el.ondragend = () => el.classList.remove('drag');
      el.ondragover = e => { e.preventDefault(); el.classList.add('over'); };
      el.ondragleave = () => el.classList.remove('over');
      el.ondrop = e => { e.preventDefault(); const to = +el.dataset.mi; if (drag == null || drag === to) return; const [r] = A.rows.splice(drag, 1); A.rows.splice(to, 0, r); A.by = 'tay'; drag = null; render(); };
    });
  }
  // ---------- nghe thử ----------
  function play(file, a, b) {
    const el = box().querySelector('.mt-pv'); if (!file || !el) return;
    el.hidden = false; el.src = S.purl(file); A.pvEnd = b;
    el.onloadedmetadata = () => { el.currentTime = a; el.play().catch(() => {}); };
    el.ontimeupdate = () => { if (A.pvEnd != null && el.currentTime >= A.pvEnd) { el.pause(); A.pvEnd = null; } };
  }
  function stopPv() { const v = box()?.querySelector('.mt-pv'); if (v) { v.pause(); v.hidden = true; } A.pvEnd = null; }
  function preview(i) {
    const r = A.rows[i], v = videos().find(x => x.id === r.id), el = box().querySelector('.mt-pv'); if (!v?.file || !el) return;
    play(v.file, r.trim && r.trimOn ? r.trim.in : 0, r.trim && r.trimOn ? r.trim.out : v.dur);
  }
  async function start({ ai, mode }) {
    const r = await S.api('/api/mergetakes/run', { ai, ...(mode ? { mode } : {}) });
    if (r.error) return S.toast(r.error);
    if (mode === 'script') { S.toast(ai ? 'Claude đang chọn lần nói từng câu theo kịch bản (chạy nền)' : 'Đang tìm lần nói từng câu theo kịch bản (chạy nền)'); return refresh(); }
    S.toast(ai ? 'Claude đang nghe từng video (chạy nền: chép lời nếu thiếu, lần sau dùng lại)' : 'Đang đọc lời và giờ quay từng video (chạy nền)');
    refresh();
  }
  // ---------- dựng ----------
  const baseOf = v => (S.TL.clips || []).find(c => c.src?.seq === v.seq?.seq) || null;
  function build() {
    const V = videos(), rows = A.rows.map(r => ({ ...r, trim: r.trimOn ? r.trim : null }));
    const clips = C.toClips({ rows }, V, baseOf); if (!clips.length) return S.toast('Chưa chọn video nào');
    const TL = S.TL;
    S.pushUndo();
    const { words, duration } = C.heardOf(clips, V), noWords = clips.filter(c => !(V.find(v => v.file === c._mt)?.words || []).length).length;
    const nAi = applyTrack(clips, words, duration);
    close();
    S.cutEdges?.snap('Đã dựng'); // S45 M352: mép cắt theo tiếng thật
    S.toast(`Đã dựng ${clips.length} video thành track chính${nAi ? ' · graphic cũ giữ giờ cũ, bấm AI dựng lại nếu cần' : ''}${noWords ? ` · ${noWords} video chưa có lời: bấm Đọc lại để có phụ đề` : ''}${TL.caption_style === 'none' ? ' · Tiếp: bước Dựng → Thêm phụ đề lên video' : ''} (⌘Z để hoàn tác)`);
    S.saveNow?.(true, true); setTimeout(refresh, 800);
  }
  // track chính mới (đã pushUndo): thẻ kết / nhạc nền theo độ dài mới, phụ đề từ lời → số graphic cũ giữ giờ cũ
  function applyTrack(clips, words, duration) {
    const TL = S.TL, oldSpeech = (TL.scenes || []).filter(s => s.type === 'title_card' && s.t1 >= (TL.duration || 0) - .05).map(s => s.t0)[0] ?? TL.duration;
    TL.clips = clips;
    const d = duration - oldSpeech, oldDur = TL.duration;
    for (const s of TL.scenes || []) if (s.type === 'title_card' && s.t0 >= oldSpeech - .05) { s.t0 = +(s.t0 + d).toFixed(2); s.t1 = +(s.t1 + d).toFixed(2); } // thẻ kết đi theo cuối lời
    const end = Math.max(duration, ...(TL.scenes || []).filter(s => !s.hidden && s.type === 'title_card' && s.t0 >= duration - .05).map(s => s.t1 || 0)); // chỉ thẻ kết nối đuôi; graphic khác theo giờ cũ, không kéo dài video thành đoạn đen
    for (const m of TL.audio?.music || []) if (m.t1 >= oldDur - .1) m.t1 = +end.toFixed(2); // nhạc nền phủ cả video: theo độ dài mới
    TL.duration = +end.toFixed(2);
    S.CAP = C.capsFrom(words);
    S.build?.(); S.changed(true);
    return (TL.scenes || []).filter(s => s.type !== 'title_card' && !s._base).length;
  }
  // ---------- S41 M274: theo kịch bản (S41 M282: hàng câu gọn, chip lần nói + popover, chip cảnh báo, tiêu đề frame dính) ----------
  const KIND = { direct: 'dẫn trực tiếp', voice: 'voice off', mixed: 'trực tiếp + voice off' };
  // video của kế hoạch (kèm lời) còn trong dự án
  function scVideos() { const cur = A.st?.videos || []; return (A.plan?.videos || []).filter(p => cur.some(v => v.file === p.file)); }
  const stem = n => String(n || '').replace(/\.[a-z0-9]{2,4}$/i, '');
  const shortUrl = u => { try { const x = new URL(u); return x.hostname.replace(/^www\./, '') + (x.pathname.length > 1 ? '/…' : ''); } catch { return u.slice(0, 24) + '…'; } };
  // ghi chú dẫn dựng: chữ + link rút gọn (chỉ http/https)
  const noteHtml = t => String(t || '').split(/(https?:\/\/[^\s"'<>]+)/g).map((p, i) => (i % 2 ? `<a href="${esc(p)}" target="_blank" rel="noopener noreferrer" title="${esc(p)}">${esc(shortUrl(p))}</a>` : esc(p))).join('');
  // lời thực nói so với chữ kịch bản: tô từ nói khác; n = số từ khác (nói thêm + kịch bản có mà không nói)
  function saidDiff(script, said) {
    const K = SC(), tk = w => String(w || '').split(/[^\p{L}\p{N}\p{M}]+/u).map(K.norm).filter(Boolean), want = new Set(tk(script));
    const got = String(said || '').split(/\s+/).filter(Boolean), have = new Set(tk(said));
    let n = 0;
    const html = got.map(w => { const k = tk(w); if (k.length && !k.some(x => want.has(x))) { n++; return `<mark>${esc(w)}</mark>`; } return esc(w); }).join(' ');
    for (const k of want) if (!have.has(k)) n++;
    return { n, html };
  }
  // cảnh báo: "Frame 9: …" → { n: 9, t: '…' }; cảnh báo chung n = null
  const warnOf = w => { const m = /^Frame (\d+):\s*(.*)$/.exec(String(w)); return m ? { n: +m[1], t: m[2] } : { n: null, t: String(w) }; };
  function renderScript() {
    const j = A.st?.job, run = j && ['queued', 'running'].includes(j.state), pl = A.plan?.mode === 'script' ? A.plan : null, K = SC();
    const keep = box().querySelector('.mt-list')?.scrollTop || 0;
    const bar = `<div class="mt-bar"><button data-mt="order"><i class="ti ti-arrow-left"></i> Ghép theo thứ tự</button><span class="sp"></span>
        <button data-mt="scai" ${run ? 'disabled' : ''}><i class="ti ti-sparkles"></i> Claude chọn lại</button>
        <button data-mt="scnoai" ${run ? 'disabled' : ''} title="Chỉ dùng luật: lần nói trọn cuối của từng câu"><i class="ti ti-list-search"></i> Đọc lại (không AI)</button></div>`;
    const msg = run ? `<p class="mt-msg"><i class="ti ti-loader-2 spin"></i> ${esc(j.step || 'Đang chờ')}${j.progress ? ` ${Math.round(j.progress * 100)}%` : ''}</p>`
      : j?.state === 'error' ? `<p class="mt-msg warn"><i class="ti ti-alert-triangle"></i> Lần đọc trước lỗi: ${esc(String(j.error || '').slice(0, 160))}</p>` : '';
    if (!pl || !K) {
      box().innerHTML = `<h3><i class="ti ti-script"></i> Dựng theo kịch bản</h3>${bar}${msg || '<p class="mt-msg">Chưa đọc kịch bản với lời từng video. Bấm <b>Claude chọn lại</b> hoặc <b>Đọc lại (không AI)</b>.</p>'}<div class="acts mt-foot"><span class="sp"></span><button data-mt="close">Đóng</button></div>`;
      return wireScript();
    }
    if (!A.sp) A.sp = JSON.parse(JSON.stringify(pl));
    const PV = scVideos(), name = id => (PV.find(v => v.id === id) || pl.videos.find(v => v.id === id) || {}).name || id, st = K.stats(A.sp), asm = K.assemble(A.sp, PV);
    const lost = pl.videos.length - PV.length;
    const warn = [...(A.sp.warn || []), ...asm.warn].map(warnOf), fw = n => warn.filter(w => w.n === n);
    const takeLbl = x => `Lần ${x.n + 1} · ${esc(stem(name(x.vid)))} · <span class="ui-mono">${s1(x.s)}–${s1(x.e)}s</span> · ${Math.round(x.cov * 100)}%`;
    const takeTip = (x, s) => `Lần ${x.n + 1} · ${x.kind === 'voice' ? 'voice off' : 'trực tiếp'} · ${name(x.vid)} ${s1(x.s)}–${s1(x.e)}s · phủ ${Math.round(x.cov * 100)}%${x.pieces.length > 1 ? ` · ${x.pieces.length} khúc` : ''}${s?.why ? `\n${s.by === 'claude' ? 'Claude: ' : ''}${s.why}` : ''}\nBấm để đổi lần nói`;
    let nWeak = 0;
    const sent = (f, s, i) => {
      const t = s.takes[s.take], k = `${f.n}:${i}`, on = !!(s.on && t), weak = !!(s.weak && s.on && t), d = t?.text ? saidDiff(s.text, t.text) : { n: 0 };
      if (weak || (s.on && !t)) nWeak++;
      const flag = !s.takes.length ? '<span class="mt-flag bad" title="Không thấy lần nói nào trong file SOURCE / voice off"><i class="ti ti-alert-circle"></i> Thiếu lần nói</span>'
        : weak ? '<span class="mt-flag" title="Người nói diễn đạt khác chữ kịch bản: nghe lại lần nói này"><i class="ti ti-headphones"></i> Nghe lại</span>' : '';
      const chip = t ? `<button class="mt-take${t.kind === 'voice' ? ' voice' : ''}" data-scpop="${k}" aria-haspopup="listbox" aria-expanded="false" title="${esc(takeTip({ ...t, n: s.take }, s))}"><i class="ti ${t.kind === 'voice' ? 'ti-microphone' : 'ti-video'}"></i><span class="l">${takeLbl({ ...t, n: s.take })}</span><i class="ti ti-chevron-down"></i></button>`
        : s.takes.length ? `<button class="mt-take" data-scpop="${k}" aria-haspopup="listbox" aria-expanded="false"><span class="l">Chọn lần nói (${s.takes.length})</span><i class="ti ti-chevron-down"></i></button>` : '';
      return `<div class="mt-se${on ? '' : ' off'}${weak ? ' weak' : ''}">
        <input type="checkbox" data-sco="${k}" ${on ? 'checked' : ''} ${s.takes.length ? '' : 'disabled'} title="Dùng câu này" aria-label="Dùng câu: ${esc(s.text.slice(0, 60))}">
        <button class="mt-ib" data-scp="${k}" title="Nghe thử lần nói này" aria-label="Nghe thử lần nói này" ${t ? '' : 'disabled'}><i class="ti ti-player-play"></i></button>
        <div class="mt-st${d.n ? ' two' : ''}" data-scx title="Bấm để xem đủ"><span class="sc">${esc(s.text)}</span>${d.n ? `<span class="said"><i class="ti ti-microphone"></i> ${d.html}</span>` : ''}</div>
        <div class="mt-sx">${flag}${chip}</div></div>`;
    };
    const fr = f => {
      const W = fw(f.n).filter(w => !/^(lời nói khác kịch bản|chưa thấy lời)/.test(w.t)), on = f.sents.filter(s => s.on && s.takes[s.take]).length;
      const src = `SOURCE ${f.src || '—'}${f.refs.length ? ` (${f.refs.map(name).join(', ')})` : f.src ? ' · không thấy file' : ''}`;
      return `<section class="mt-fr" id="mt-fr-${f.n}"><h5><span>Frame ${f.n}</span>${f.hint ? `<span class="mt-k${f.hint === 'voice' ? ' voice' : ''}">${KIND[f.hint]}</span>` : ''}<span class="src" title="${esc(src)}">${esc(src)}</span>${W.length ? `<span class="mt-flag" title="${esc(W.map(w => w.t).join('\n'))}"><i class="ti ti-alert-triangle"></i> ${W.length}</span>` : ''}<span class="cnt">${on}/${f.sents.length} câu</span></h5>
      <div class="bd">${f.note ? `<div class="mt-note${A.notes?.has(f.n) ? ' open' : ''}"><i class="ti ti-note"></i><span class="t">${noteHtml(f.note)}</span><button class="mt-more" data-scmore="${f.n}" hidden>${A.notes?.has(f.n) ? 'Thu gọn' : 'Xem thêm'}</button></div>` : ''}${f.screen?.length ? `<div class="mt-scr"><i class="ti ti-typography"></i><span class="t" title="${esc(f.screen.join(' / '))}">${esc(f.screen.join(' / '))}</span></div>` : ''}
      ${f.sents.map((s, i) => sent(f, s, i)).join('')}</div></section>`;
    };
    const list = A.sp.frames.map(fr).join('');
    const fill = asm.fillers.slice(0, 40).map((x, i) => `<li>${esc(name(x.vid))} ${s1(x.in)}–${s1(x.out)}s <button class="mini" data-scf="${i}" title="Nghe thử"><i class="ti ti-player-play"></i></button> <button class="mini" data-scb="${i}" title="Chèn làm B-roll toàn khung ở đầu xem (sau khi dựng)"><i class="ti ti-photo-plus"></i></button></li>`).join('');
    const fix = K.fixSummary(asm.fixes);
    const how = A.sp.by === 'claude' ? `<span class="mt-c" title="${esc(A.sp.note || 'Claude chọn lần nói')}"><i class="ti ti-sparkles"></i> Claude chọn</span>` : '<span class="mt-c" title="Luật chọn lần nói trọn cuối của từng câu"><i class="ti ti-list-check"></i> Luật</span>';
    const chips = `<div class="mt-chips">${how}
      <span class="mt-c"><b>${st.on}/${st.sents}</b> câu</span>
      <span class="mt-c" title="Dẫn trực tiếp: hình + tiếng của clip"><i class="ti ti-video"></i> <b>${st.direct}</b> trực tiếp</span>
      <span class="mt-c" title="Voice off: lời ở track Voice off, hình tắt tiếng"><i class="ti ti-microphone"></i> <b>${st.voice}</b> voice off</span>
      <span class="mt-c"><i class="ti ti-clock"></i> <b class="ui-mono">${s1(asm.duration)}s</b></span>
      ${A.sp.voice ? `<span class="mt-c" title="File voice off: ${esc(name(A.sp.voice))}"><i class="ti ti-file-music"></i> <b>${esc(name(A.sp.voice))}</b></span>` : ''}
      ${fix ? `<span class="mt-c ell" title="${esc(fix)}"><i class="ti ti-wand"></i> ${esc(fix)}</span>` : ''}
      ${warn.length ? `<button class="mt-c warn" data-scwarn aria-expanded="${A.warnOpen ? 'true' : 'false'}"><i class="ti ti-alert-triangle"></i> ${warn.length} cảnh báo <i class="ti ti-chevron-${A.warnOpen ? 'up' : 'down'}"></i></button>` : ''}</div>`;
    const warns = warn.length && A.warnOpen ? `<ul class="mt-warns">${warn.map(w => `<li>${w.n != null ? `<button data-scgo="${w.n}"><b>Frame ${w.n}</b><span>${esc(w.t)}</span></button>` : `<span>${esc(w.t)}</span>`}</li>`).join('')}</ul>` : '';
    box().innerHTML = `<h3><i class="ti ti-script"></i> Dựng theo kịch bản</h3>${bar}${msg}${chips}${warns}
      ${pl.aiError ? `<p class="mt-msg warn"><i class="ti ti-alert-triangle"></i> Claude không trả lời được (${esc(pl.aiError.slice(0, 120))}): đang dùng lựa chọn theo luật.</p>` : ''}
      ${lost ? `<p class="mt-msg warn"><i class="ti ti-alert-triangle"></i> ${lost} video của lần đọc đã không còn trong dự án: bấm Đọc lại.</p>` : ''}
      <div class="mt-list">${list}
        ${fill ? `<div class="mt-ins"><b><i class="ti ti-movie"></i> B-roll trám: phần source không dùng (${asm.fillers.length} khúc)</b><ul>${fill}</ul></div>` : ''}</div>
      <video class="mt-pv" hidden playsinline></video>
      <div class="acts mt-foot"><span class="sum">${st.on}/${st.sents} câu · ${s1(asm.duration)}s${nWeak ? ` · <span class="mt-flag"><i class="ti ti-headphones"></i> ${nWeak} cần nghe lại</span>` : ''}</span><span class="sp"></span><button class="primary" data-mt="scbuild" ${st.on ? '' : 'disabled'}><i class="ti ti-layers-subtract"></i> Dựng ${A.sp.frames.length} frame (thay track chính)</button><button data-mt="close">Đóng</button></div>`;
    const L = box().querySelector('.mt-list'); if (L) L.scrollTop = keep;
    // "Xem thêm" chỉ hiện khi ghi chú bị cắt
    box().querySelectorAll('.mt-note').forEach(n => { const t = n.querySelector('.t'), b = n.querySelector('.mt-more'); if (b) b.hidden = !n.classList.contains('open') && t.scrollWidth <= t.clientWidth + 1; });
    wireScript(asm, PV);
  }
  function wireScript(asm, PV) {
    const b0 = box(), sOf = k => { const [n, i] = String(k).split(':').map(Number); return A.sp?.frames.find(f => f.n === n)?.sents[i]; };
    const fileOf = id => PV?.find(v => v.id === id)?.file;
    const popClose = () => { b0.querySelector('.mt-pop')?.remove(); b0.querySelectorAll('[data-scpop][aria-expanded="true"]').forEach(x => x.setAttribute('aria-expanded', 'false')); A.pop = null; };
    const popOpen = btn => {
      const k = btn.dataset.scpop, s = sOf(k); if (!s) return;
      popClose(); A.pop = k; btn.setAttribute('aria-expanded', 'true');
      const name = id => (PV?.find(v => v.id === id) || A.plan?.videos?.find(v => v.id === id) || {}).name || id;
      const el = document.createElement('div'); el.className = 'mt-pop'; el.setAttribute('role', 'listbox'); el.setAttribute('aria-label', 'Chọn lần nói');
      el.innerHTML = s.takes.map((x, n) => `<div class="mt-opt" role="option" aria-selected="${n === s.take && s.on ? 'true' : 'false'}">
        <button class="mt-ib" data-scpp="${k}:${n}" title="Nghe thử lần nói này" aria-label="Nghe thử lần ${n + 1}"><i class="ti ti-player-play"></i></button>
        <button class="pk" data-scpick="${k}:${n}">Lần ${n + 1} · ${x.kind === 'voice' ? 'voice off' : 'trực tiếp'} · ${esc(name(x.vid))} <span class="ui-mono">${s1(x.s)}–${s1(x.e)}s</span> · phủ ${Math.round(x.cov * 100)}%${x.pieces.length > 1 ? ` · ${x.pieces.length} khúc` : ''}${x.text ? `<small>${esc(x.text.slice(0, 140))}</small>` : ''}</button></div>`).join('');
      btn.parentElement.appendChild(el);
      el.querySelector('[aria-selected="true"] .pk, .pk')?.focus();
    };
    const takeAt = k => { const p = String(k).split(':').map(Number), s = sOf(`${p[0]}:${p[1]}`); return { s, n: p[2] }; };
    b0.onchange = e => {
      const o = e.target.closest('[data-sco]');
      if (o) { const s = sOf(o.dataset.sco); if (s) { s.on = o.checked; s.by = 'tay'; } return render(); }
    };
    b0.onkeydown = e => { if (e.key === 'Escape' && A.pop) { const k = A.pop; popClose(); b0.querySelector(`[data-scpop="${k}"]`)?.focus(); e.stopPropagation(); e.preventDefault(); } };
    b0.onclick = e => {
      const t = e.target, p = t.closest('[data-scp]'), f = t.closest('[data-scf]'), bi = t.closest('[data-scb]'), b = t.closest('[data-mt]');
      const pop = t.closest('[data-scpop]'), pp = t.closest('[data-scpp]'), pick = t.closest('[data-scpick]'), go = t.closest('[data-scgo]'), more = t.closest('[data-scmore]'), wb = t.closest('[data-scwarn]'), sx = t.closest('[data-scx]');
      if (A.pop && !t.closest('.mt-pop') && !pop) popClose();
      if (pop) { if (A.pop === pop.dataset.scpop) return popClose(); return popOpen(pop); }
      if (pp) { const { s, n } = takeAt(pp.dataset.scpp), x = s?.takes[n]; if (x) play(fileOf(x.vid), x.s, x.e); return; }
      if (pick) { const { s, n } = takeAt(pick.dataset.scpick); if (s && s.takes[n]) { s.take = n; s.kind = s.takes[n].kind || 'miss'; s.on = true; s.by = 'tay'; s.why = ''; } A.pop = null; return render(); }
      if (p) { const s = sOf(p.dataset.scp), x = s?.takes[s.take]; if (x) play(fileOf(x.vid), x.s, x.e); return; }
      if (sx) { sx.classList.toggle('open'); return; }
      if (more) { const n = +more.dataset.scmore, A0 = A.notes || (A.notes = new Set()), box0 = more.closest('.mt-note'); if (A0.has(n)) A0.delete(n); else A0.add(n); box0.classList.toggle('open', A0.has(n)); more.textContent = A0.has(n) ? 'Thu gọn' : 'Xem thêm'; return; }
      if (wb) { A.warnOpen = !A.warnOpen; return render(); }
      if (go) {
        const el = b0.querySelector(`#mt-fr-${go.dataset.scgo}`), L = b0.querySelector('.mt-list'); if (!el || !L) return;
        L.scrollTo({ top: L.scrollTop + el.getBoundingClientRect().top - L.getBoundingClientRect().top, behavior: 'smooth' });
        b0.querySelectorAll('.mt-fr.hl').forEach(x => x.classList.remove('hl')); el.classList.add('hl'); setTimeout(() => el.classList.remove('hl'), 1600);
        return;
      }
      if (f) { const x = asm?.fillers[+f.dataset.scf]; if (x) play(fileOf(x.vid), x.in, x.out); return; }
      if (bi) { const x = asm?.fillers[+bi.dataset.scb], v = x && PV?.find(y => y.id === x.vid); return v && insertFiller({ ...x, name: v.name, seq: v.seq }); }
      if (!b) return;
      const a = b.dataset.mt;
      if (a === 'close') return close();
      if (a === 'order') { A.view = 'order'; return render(); }
      if (a === 'scai' || a === 'scnoai') return start({ ai: a === 'scai', mode: 'script' });
      if (a === 'scbuild') return buildScript();
    };
    if (A.pop) { const btn = b0.querySelector(`[data-scpop="${A.pop}"]`); if (btn) popOpen(btn); else A.pop = null; }
  }
  // B-roll trám: cảnh photo toàn khung từ chuỗi khung của source, ở đầu xem (như 62_broll.js insertMedia)
  function insertFiller(v) { // v: { name, seq, in, out }
    if (!v?.seq) return;
    const x = v, TL = S.TL, t0 = +Math.max(0, Math.min(S.T || 0, (TL.duration || 0) - .5)).toFixed(2), len = Math.min(x.out - x.in, 4, (TL.duration || 0) - t0);
    if (!(len >= .5)) return S.toast('Đầu xem ở cuối video: kéo đầu xem về chỗ cần chèn');
    S.pushUndo();
    (TL.scenes || (TL.scenes = [])).push({ type: 'photo', t0, t1: +(t0 + len).toFixed(2), mode: 'full', media: { ...v.seq, t0: +(t0 - x.in).toFixed(2) } });
    S.build?.(); S.changed(true); S.toast(`Đã chèn B-roll ${v.name} ${s1(len)}s ở ${s1(t0)}s (⌘Z để hoàn tác)`);
  }
  // Dựng theo kịch bản, một bước hoàn tác: track chính (hình + tiếng / hình tắt tiếng), track "Voice off", phụ đề từ lời theo giờ mới
  function buildScript() {
    const K = SC(), PV = scVideos(); if (!K || !A.sp) return;
    const asm = K.assemble(A.sp, PV);
    const cur = A.st?.videos || [], live = id => { const p = PV.find(v => v.id === id); return p && { ...p, seq: cur.find(v => v.file === p.file)?.seq || p.seq }; };
    const clips = asm.clips.map(c => { const v = live(c.vid); if (!v) return null; const x = C.clipOf(v, { in: c.in, out: c.out }, baseOf(v)); if (c.mute) x.mute = true; else delete x.mute; return x; }).filter(c => c && c.out - c.in >= .05);
    if (!clips.length) return S.toast('Chưa có câu nào để dựng');
    const ask = K.doubts(A.sp); // S50 M394: thiếu / khớp thấp thì dừng và hỏi
    if (ask.length && !confirm(`${ask.length} câu cần xem trước khi dựng:\n${ask.slice(0, 8).map(d => '• ' + d).join('\n')}${ask.length > 8 ? '\n…' : ''}\n\nVẫn dựng? (hoàn tác được)`)) return;
    const TL = S.TL;
    S.pushUndo();
    const A0 = TL.audio || (TL.audio = {}), tr = (A0.tracks || []).filter(t => t.id !== 'vo');
    const items = asm.voice.map(x => ({ file: live(x.vid)?.file, t0: x.t0, in: x.in, out: x.out })).filter(x => x.file);
    if (items.length) tr.unshift({ id: 'vo', name: 'Voice off', gain: 0, items });
    A0.tracks = tr;
    const nAi = applyTrack(clips, asm.words, asm.duration);
    saveBroll(asm.fillers.map(x => ({ file: live(x.vid)?.file, in: x.in, out: x.out })).filter(x => x.file));
    close();
    S.toast(`Đã dựng theo kịch bản: ${A.sp.frames.length} frame, ${clips.length} khúc hình${items.length ? `, ${items.length} khúc voice off` : ''} · ${s1(asm.duration)}s${nAi ? ' · graphic cũ giữ giờ cũ' : ''} (⌘Z để hoàn tác)`);
    S.saveNow?.(true, true); setTimeout(refresh, 800);
    deliver('Đã dựng theo kịch bản');
  }
  // S45 M352–M353: lưới an toàn mép cắt (lặp tiếng, đuôi dư) rồi kiểm cắt. S50: lưu bản giao SAU khi máy chỉnh mép, để
  // "Học từ chỉnh sửa" không tính phần đó là người dùng sửa
  async function deliver(label) {
    await S.cutEdges?.snap(label);
    try { if (await S.saveNow(true, true)) await S.api('/api/ai/delivered', { source: 'script' }); } catch { /* không học được lần này, không chặn */ }
    S.cutEdges?.check(label);
  }
  // S41 M275: phần source không dùng → nhóm "B-roll trám" ở Media › Dự án này (server lưu, đọc lại khi mở dự án)
  async function saveBroll(items) {
    try { const r = await S.api('/api/mergetakes/broll', { items }); if (r?.broll && A.st) A.st.broll = r.broll; } catch { /* server cũ: chỉ còn ở bảng */ }
    S.renderPanel?.();
  }
  const broll = () => A.st?.broll || []; // Media gọi refresh() khi nạp media (library.js MEDIA_LOAD)
  function insertBroll(i) { const x = (A.st?.broll || [])[i]; if (x) insertFiller(x); }
  function insert() {
    const V = videos(), { out } = insertSugg(V); if (!out.length) return;
    if (typeof insertClipAt !== 'function' || typeof clipLayout !== 'function') return S.toast('Bản Studio này chưa chèn được clip');
    S.pushUndo();
    for (const x of out.map((x, k) => ({ ...x, k })).sort((a, b) => b.at - a.at || b.k - a.k)) { // chèn từ cuối lên (cùng chỗ: video sau trước) để chỉ số phía trước không đổi và giữ thứ tự
      const v = V.find(y => y.id === x.id); if (!v) continue;
      const tr = C.trimFor(v), clip = C.clipOf(v, tr, baseOf(v)), L = clipLayout(), t = x.at <= 0 ? 0 : L[Math.min(x.at, L.length) - 1].t1;
      const at = insertClipAt(clip, t); // ripple: phụ đề / cảnh / nhạc sau chỗ chèn dời theo
      const ws = (v.words || []).filter(w => w.s >= clip.in - .01 && w.e <= clip.out + .01).map(w => ({ w: w.w, s: +(at + w.s - clip.in).toFixed(2), e: +(at + w.e - clip.in).toFixed(2) }));
      if (ws.length) S.CAP = [...(S.CAP || []), ...C.capsFrom(ws)].sort((a, b) => a.t0 - b.t0);
    }
    S.build?.(); S.changed(true);
    close(); S.toast(`Đã chèn ${out.length} video, phần còn lại giữ nguyên (⌘Z để hoàn tác)`);
    S.cutEdges?.snap('Đã chèn'); // S45 M352
    S.saveNow?.(true, true); setTimeout(refresh, 800);
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('#libbody [data-mt="open"], #libbody [data-mt-open]'); if (b) return open();
    const m = e.target.closest('#libbody [data-mt="addmore"]'); if (m && e.target.tagName !== 'INPUT') m.querySelector('input')?.click();
  });
  document.addEventListener('change', async e => {
    const f = e.target.closest('#libbody input[data-mt="add"]'); if (!f || !f.files.length) return;
    const files = [...f.files]; f.value = ''; open(files);
  });
  S.onReady?.(() => setTimeout(takePending, 1500));
  S.mergeTakes = { open, card, refresh, pend: stash, broll, insertBroll, get state() { return { st: A.st, plan: A.plan, rows: A.rows, by: A.by }; } };
})();
