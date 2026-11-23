// S41 M266 · Ghép cảnh quay (server: studio/routes/93_mergetakes.mjs, job nền `merge_takes` = scripts/merge_takes.mjs,
// lõi thuần 93_mergetakes.core.js). Dựng thực tế thường có nhiều video quay: bảng này cho đưa nhiều video vào dự án, sắp thứ tự,
// gom take nói lại, cắt đầu / cuối hỏng, rồi dựng track chính (TL.clips) một bước hoàn tác.
//   Studio.mergeTakes.open(files?)  mở bảng; files (File[] / FileList) = video người dùng vừa thả: tải lên media/ của dự án đang mở
//                                   (/api/upload tách khung) rồi mở. Trang chủ (M265) gọi hook này khi thả nhiều video.
//   Studio.mergeTakes.card()        thẻ ở bước Nguồn (01_workflow.js renderSource): "N video · Ghép cảnh quay" + Thêm video.
//   Bảng: ảnh bìa đầu / cuối + thời lượng + giờ quay, kéo thả đổi thứ tự, bật / tắt từng video (take nói lại mặc định tắt, không xoá),
//   bật / tắt đề xuất cắt, nghe thử từng dòng. "Claude sắp xếp" / "Đọc lại (không AI)" chạy job nền (chép lời nếu thiếu, giờ quay,
//   kịch bản); "Theo giờ quay" / "Theo tên file" sắp ngay trên máy. Đã dựng rồi mà thêm video: đề xuất chỗ chèn từng video,
//   "Chèn" không xáo phần đã chỉnh tay (insertClipAt của studio/clips.js, ripple phụ đề / cảnh).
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
.mt-pv{width:100%;max-height:200px;background:rgb(var(--color-black));border-radius:var(--radius-control);margin-top:var(--space-1)}`;
  document.head.appendChild(css);
  const A = { st: null, plan: null, rows: null, by: null, timer: null, open: false, busy: false, pvEnd: null };
  const s1 = v => (+v || 0).toFixed(1).replace('.', ',');
  const hhmm = iso => { const d = iso ? new Date(iso) : null; return d && Number.isFinite(+d) ? `${d.getDate()}/${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : ''; };
  const box = () => $('#modalbox');
  // video hiện có + lời của kế hoạch (nếu kế hoạch còn khớp file); lời Video mới chưa cắt lấy từ phụ đề
  function videos() {
    const V = (A.st?.videos || []).map(v => ({ ...v })), P = A.plan?.videos || [];
    for (const v of V) {
      const p = P.find(x => x.file === v.file && x.seq?.seq === v.seq?.seq);
      if (p) Object.assign(v, { words: p.words || [], scriptPos: p.scriptPos ?? null, shot: v.shot || p.shot });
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
    if (A.st?.plan && (!A.plan || A.plan.at !== A.st.plan.at)) { try { const r = await S.api('/api/mergetakes/plan'); A.plan = r.plan || null; } catch { A.plan = null; } A.rows = null; }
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
  // ---------- nhiều video thả ở trang chủ (M265 gọi open(files, { brand })): dự án mới từ video đầu, các video còn lại chờ ----------
  // Video đầu đi qua luồng Dự án mới của trang chủ (thả lại đúng một file vào ô #onb-new, không sửa 02_onboarding.js); các video
  // còn lại cất vào IndexedDB (File giữ được qua lần tải lại trang). Dự án mới mở xong (dự án khác lúc cất, ≤ 1 clip, trong 30 phút)
  // thì hỏi rồi thêm chúng vào media/ và mở bảng. Không tạo dự án (huỷ hộp) thì lời hỏi không hiện ở dự án cũ.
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
    S.modal(`<h3><i class="ti ti-stack-2"></i> Còn ${files.length} video bạn thả ở trang chủ</h3><p class="muted">${files.map(f => esc(f.name)).join(' · ')}</p>
      <p>Thêm vào dự án này rồi mở bảng Ghép cảnh quay để sắp thứ tự?</p><div class="acts"><button class="primary" data-mtp="yes"><i class="ti ti-stack-2"></i> Thêm và ghép</button><button data-mtp="no">Bỏ</button></div>`);
    box().onclick = e => { const b = e.target.closest('[data-mtp]'); if (!b) return; box().onclick = null; if (b.dataset.mtp === 'yes') open(files); else S.closeModal(); };
  }
  async function fromHome(files) {
    const dz = document.querySelector('#onb-new');
    if (!dz || typeof DataTransfer !== 'function') { S.toast('Tạo dự án từ một video trước, rồi thêm các video còn lại ở bước Nguồn'); return; }
    try { await stash(files.slice(1)); } catch { S.toast(`Không giữ được ${files.length - 1} video còn lại: thêm lại ở bước Nguồn sau khi tạo dự án`); }
    const dt = new DataTransfer(); dt.items.add(files[0]);
    dz.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    S.toast(`Tạo dự án từ ${files[0].name}; ${files.length - 1} video còn lại được thêm khi dự án mở`);
  }
  async function open(files, opt) {
    const F = [...(files || [])];
    const home = !!document.querySelector('#onb-home:not([hidden])') && !!document.querySelector('#onb-new');
    if (F.length > 1 && (opt || !S.TL) && home) return fromHome(F); // trang chủ: dự án mới, không đổ vào dự án đang mở phía sau
    if (!S.TL) return S.toast('Mở hoặc tạo dự án trước rồi thêm video');
    if (F.length) { const n = await upload(F); if (n) S.toast(`Đã thêm ${n} video vào dự án`); }
    A.open = true; A.rows = null;
    S.modal('<h3><i class="ti ti-stack-2"></i> Ghép cảnh quay</h3><div class="loading"><i class="ti ti-loader-2 spin"></i> Đang đọc video…</div>');
    box().classList.add('mt-wide');
    await refresh(); render();
  }
  function close() { A.open = false; stopPv(); box().classList.remove('mt-wide'); box().onclick = null; S.closeModal(); }
  // ---------- bảng ----------
  function render() {
    if (!A.open) return;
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
  function stopPv() { const v = box()?.querySelector('.mt-pv'); if (v) { v.pause(); v.hidden = true; } A.pvEnd = null; }
  function preview(i) {
    const r = A.rows[i], v = videos().find(x => x.id === r.id), el = box().querySelector('.mt-pv'); if (!v?.file || !el) return;
    const a = r.trim && r.trimOn ? r.trim.in : 0, b = r.trim && r.trimOn ? r.trim.out : v.dur;
    el.hidden = false; el.src = S.purl(v.file); A.pvEnd = b;
    el.onloadedmetadata = () => { el.currentTime = a; el.play().catch(() => {}); };
    el.ontimeupdate = () => { if (A.pvEnd != null && el.currentTime >= A.pvEnd) { el.pause(); A.pvEnd = null; } };
  }
  async function start({ ai, mode }) {
    const r = await S.api('/api/mergetakes/run', { ai, ...(mode ? { mode } : {}) });
    if (r.error) return S.toast(r.error);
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
    const oldSpeech = (TL.scenes || []).filter(s => s.type === 'title_card' && s.t1 >= (TL.duration || 0) - .05).map(s => s.t0)[0] ?? TL.duration;
    const { words, duration } = C.heardOf(clips, V), noWords = clips.filter(c => !(V.find(v => v.file === c._mt)?.words || []).length).length;
    TL.clips = clips;
    const d = duration - oldSpeech, oldDur = TL.duration;
    for (const s of TL.scenes || []) if (s.type === 'title_card' && s.t0 >= oldSpeech - .05) { s.t0 = +(s.t0 + d).toFixed(2); s.t1 = +(s.t1 + d).toFixed(2); } // thẻ kết đi theo cuối lời
    const end = Math.max(duration, ...(TL.scenes || []).filter(s => !s.hidden && s.type === 'title_card' && s.t0 >= duration - .05).map(s => s.t1 || 0)); // chỉ thẻ kết nối đuôi; graphic khác theo giờ cũ, không kéo dài video thành đoạn đen
    for (const m of TL.audio?.music || []) if (m.t1 >= oldDur - .1) m.t1 = +end.toFixed(2); // nhạc nền phủ cả video: theo độ dài mới
    TL.duration = +end.toFixed(2);
    S.CAP = C.capsFrom(words);
    S.build?.(); S.changed(true);
    close();
    const nAi = (TL.scenes || []).filter(s => s.type !== 'title_card' && !s._base).length;
    S.toast(`Đã dựng ${clips.length} video thành track chính${nAi ? ' · graphic cũ giữ giờ cũ, bấm AI dựng lại nếu cần' : ''}${noWords ? ` · ${noWords} video chưa có lời: bấm Đọc lại để có phụ đề` : ''} (⌘Z để hoàn tác)`);
    S.saveNow?.(true, true); setTimeout(refresh, 800);
  }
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
  S.mergeTakes = { open, card, refresh, get state() { return { st: A.st, plan: A.plan, rows: A.rows, by: A.by }; } };
})();
