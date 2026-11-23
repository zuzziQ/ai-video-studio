// Auto-reframe ("Bám mặt" tab on clips), translate + dub panel ("Dịch & lồng tiếng"), styles for the multi-aspect export options.
// Engine: reframeCss / sub2HTML in engine.js. Server: studio/routes/40_reframe.mjs, scripts/face_track.py, dub.py, export_multi.mjs.
// Spec: references/reframe-dub.md.
(() => {
  const { $, esc, sect } = Studio;
  const LANGS = [['en', 'Tiếng Anh'], ['zh', 'Tiếng Trung'], ['ja', 'Tiếng Nhật'], ['ko', 'Tiếng Hàn'], ['th', 'Tiếng Thái'], ['vi', 'Tiếng Việt'], ['fr', 'Tiếng Pháp'],
    ['de', 'Tiếng Đức'], ['es', 'Tiếng Tây Ban Nha'], ['id', 'Tiếng Indonesia'], ['ru', 'Tiếng Nga'], ['it', 'Tiếng Ý'], ['pt', 'Tiếng Bồ Đào Nha']];
  const opt = (list, cur) => list.map(([v, l]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`).join('');
  // S26 M186: việc nền chạy trong khay việc (features/05_jobs.js), không hộp chờ giữa màn hình. done(out) → câu kết quả (thẻ + toast) hoặc {text, acts}
  const asRes = v => (typeof v === 'string' ? { text: v, toast: v } : v || { text: 'Xong' });
  // Dò mặt không khoá (kết quả áp vào clip lúc xong); dịch / lồng tiếng ghi lại captions + timeline nên khoá (kind 'dub', JobsCore.KINDS)
  const startJob = (path, body, kind, done, title) => Studio.jobs.start(path, body, { kind, title, onDone: async j => asRes(await done(j.out)) });

  // ---------- Bám mặt (clip inspector) ----------
  Studio.addInspectorTab(c => {
    if (c.kind !== 'clip') return null;
    const o = c.obj, still = typeof o.src === 'string', on = o.reframe?.length && !o.reframe_off, fa = Studio.DW / Studio.DH;
    let h;
    if (still) h = '<div class="help">Clip là ảnh tĩnh — chỉnh Tâm X/Y ở tab Cơ bản.</div>';
    else if (!o.reframe?.length) h = `<div class="acts"><button class="primary" data-rf="run"><i class="ti ti-face-id"></i> Bám mặt tự động</button></div>
      <div class="help">Cho <b>clip ngang trong video dọc</b> (và ngược lại). ${Studio.tip('Dò mặt người nói trên máy (YuNet, offline, vài giây cho mỗi phút video), làm mượt chống rung, giữ nguyên khi cắt cảnh, rồi tự dời khung cắt theo mặt. Clip được chuyển sang chế độ Lấp đầy.')}</div>`;
    else {
      const same = Math.abs((o.ar || 1.78) - fa) < .02;
      h = `<div class="rfstat ${on ? 'on' : ''}"><i class="ti ${on ? 'ti-face-id' : 'ti-face-id-error'}"></i><div><b>${on ? 'Đang bám mặt' : 'Đã tắt bám mặt'}</b>
        <small>${o.reframe.length} điểm · nguồn ${o.ar ? (o.ar > 1 ? 'ngang' : 'dọc') + ' ' + o.ar.toFixed(2) + ':1' : ''}</small></div></div>
        <div class="acts"><button data-rf="toggle" class="${on ? 'on' : ''}"><i class="ti ${on ? 'ti-toggle-right' : 'ti-toggle-left'}"></i> ${on ? 'Tắt' : 'Bật'}</button>
        <button data-rf="run"><i class="ti ti-refresh"></i> Dò lại</button><button data-rf="clear" class="danger"><i class="ti ti-trash"></i> Xoá</button></div>
        ${(o.fit || 'cover') !== 'cover' ? '<div class="help rf-warn">Bám mặt chỉ có tác dụng ở chế độ Lấp đầy (tab Cơ bản).</div>' : ''}
        <div class="help">${same ? `Nguồn cùng khổ khung: tăng <b>Phóng to</b> để zoom vào mặt. ${Studio.tip('Không cần dời khung. Phóng to ở tab Cơ bản; tâm zoom bám theo mặt.')}`
          : `Khung cắt tự dời theo mặt. ${Studio.tip('Tâm X/Y ở tab Cơ bản bị thay bằng vị trí mặt. Phóng to lớn hơn 1 sẽ zoom quanh mặt.')}`}</div>`;
    }
    // S17 M124: khung cắt chỉnh tay trên preview (kéo / tay nắm góc) đè bám mặt ở clip này
    if (o.crop_manual) h = `<div class="help rf-warn"><i class="ti ti-hand-move"></i> Khung cắt đang chỉnh tay: bám mặt bỏ qua ở clip này. ${Studio.tip(`Tâm ${o.ox ?? 50}% / ${o.oy ?? 45}%, zoom ${o.zoom || 1}×. Bám mặt và Tâm tự động không áp khi khung đã chỉnh tay.`)}</div>
      <div class="acts"><button data-rf="unmanual"><i class="ti ti-restore"></i> Bỏ chỉnh tay</button></div>` + h;
    return ['reframe', 'Bám mặt', `<div id="rfpanel">${h}</div>`];
  });
  const clipSel = () => (Studio.sel?.kind === 'clip' ? Studio.sel : null);
  function applyTrack(out, o) {
    const TL = Studio.TL; let n = 0;
    Studio.pushUndo();
    for (const k of TL.clips) {
      if (k !== o && k.src?.seq !== out.seq) continue;
      const a = (+k.in || 0) - .5, b = +(k.out ?? 3) + .5;
      k.reframe = out.keys.filter(x => x.t >= a && x.t <= b); k.ar = out.ar; k.fit = 'cover'; delete k.reframe_off; n++;
    }
    Studio.changed(true);
    return `Đã bám mặt ${n} clip · thấy mặt ở ${Math.round(out.found * 100)}% mẫu${out.cuts ? ` · ${out.cuts} chỗ cắt cảnh` : ''}`;
  }
  // S27 M201: "Cố định mặt" của bước Dựng (26_tasks.js): bám mặt cho nguồn video dài nhất của track chính (mọi clip cùng nguồn).
  // → Promise<{ text } | { error }> (chờ việc nền xong). Clip đã bám mặt hoặc chỉnh khung tay vẫn được dò lại: clip chỉnh tay bỏ qua bám mặt như cũ.
  async function runMain() {
    const dur = new Map(), pick = new Map();
    for (const k of Studio.TL?.clips || []) {
      if (!k.src || typeof k.src === 'string') continue;
      const id = k.src.seq ?? JSON.stringify(k.src); dur.set(id, (dur.get(id) || 0) + Math.max(0, (+k.out || 0) - (+k.in || 0))); if (!pick.has(id)) pick.set(id, k);
    }
    const best = [...dur].sort((a, b) => b[1] - a[1])[0];
    if (!best) return { error: 'Không có clip video để bám mặt' };
    const o = pick.get(best[0]);
    const t = await startJob('/api/reframe', { src: o.src }, 'reframe', out => applyTrack(out, o), 'Cố định mặt');
    return t?.ok ? { text: t.result?.text || 'Đã bám mặt' } : { error: t?.r?.error || t?.job?.step || 'Chưa bám mặt được' };
  }
  Studio.reframe = { runMain };
  document.addEventListener('click', e => {
    const b = e.target.closest('#rfpanel [data-rf]'); if (!b) return;
    const c = clipSel(); if (!c) return; const o = c.obj, a = b.dataset.rf;
    if (a === 'run') return startJob('/api/reframe', { src: o.src }, 'reframe', out => applyTrack(out, o));
    Studio.pushUndo();
    if (a === 'toggle') { if (o.reframe_off) delete o.reframe_off; else o.reframe_off = true; }
    if (a === 'clear') { delete o.reframe; delete o.reframe_off; }
    if (a === 'unmanual') { delete o.crop_manual; delete o.zoom; delete o.ox; delete o.oy; }
    Studio.changed(true);
  });

  // ---------- Dịch & lồng tiếng (left panel) ----------
  let VOICES = {}, ST = null;
  const state = () => {
    const TL = Studio.TL;
    ST = ST || { lang: TL.sub2?.lang || (TL.lang === 'en' ? 'vi' : 'en'), tts: TL.audio?.dub?.engine || Studio.ttsDefault || 'say', voice: TL.audio?.dub?.voice || '' };
    return ST;
  };
  async function loadVoices(lang) {
    if (VOICES[lang]) return;
    VOICES[lang] = await Studio.api('/api/dub/voices?lang=' + lang).catch(() => ({ say: [], edge: null }));
    if (document.querySelector('#dubp')) render();
  }
  function render() {
    const TL = Studio.TL, CAP = Studio.CAP || [], s = state(), S2 = TL.sub2 || {}, A = TL.audio || {}, V = VOICES[s.lang];
    if (!V) loadVoices(s.lang);
    const src = TL.lang || 'vi', nTr = CAP.filter(c => c.tr).length, dub = A.dub, trk = (A.tracks || []).find(t => t.id === 'dub');
    const vg = Math.round((A.voice_gain ?? 1) * 100);
    const voices = s.tts === 'edge' ? (V?.edge ? [[V.edge, V.edge + ' (online)']] : []) : s.tts === 'vieneu' ? [['', 'Giọng đã chọn (Mô hình & giọng)'], ...(V?.vieneu || []).map(v => [v, v])] : (V?.say || []).map(v => [v, v]);
    $('#libbody').innerHTML = `<div id="dubp">${CAP.length ? '' : Studio.ctaTranscribe('Dịch và lồng tiếng')}
      ${sect('Ngôn ngữ', `<div class="row"><div><span class="lbl">Gốc</span><select data-db="src">${opt(LANGS, src)}</select></div>
        <div><span class="lbl">Dịch sang</span><select data-db="lang">${opt(LANGS.filter(l => l[0] !== src), s.lang)}</select></div></div>
        <div class="help">Dịch bằng Claude trên máy. ${Studio.tip('Dùng lệnh claude trên máy, dịch theo từng câu rồi chia lại khớp từng đoạn phụ đề.')}</div>`, 'ti-language')}
      ${sect('Phụ đề song ngữ', `<label class="check"><input type="checkbox" data-db="on" ${S2.on ? 'checked' : ''} ${nTr ? '' : 'disabled'}> Hiện dòng dịch dưới phụ đề${S2.lang ? ` (${esc(S2.lang)})` : ''}</label>
        <span class="lbl">Kiểu</span><div class="seg3">${[['plain', 'Viền tối'], ['box', 'Nền đen'], ['yellow', 'Chữ vàng']].map(([k, l]) => `<button data-dbs="${k}" class="${(S2.style || 'plain') === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="slrow"><span>Cỡ chữ</span><input type="range" data-db="size" min="16" max="44" step="1" value="${S2.size || (Studio.DH > Studio.DW ? 27 : 25)}"><b>${S2.size || 'tự'}</b></div>
        <div class="acts"><button data-dba="translate" class="${nTr ? '' : 'primary'}"><i class="ti ti-language"></i> ${nTr ? 'Dịch lại' : 'Dịch phụ đề'}</button></div>
        <div class="help">${nTr ? `${nTr}/${CAP.length} đoạn đã có bản dịch.` : 'Chưa có bản dịch.'} ${Studio.tip('Sửa bản dịch trực tiếp ở danh sách dưới. Dòng dịch tự đặt ngay dưới phụ đề (hoặc trên nếu sát đáy), theo mọi kiểu phụ đề.')}</div>`, 'ti-badge-cc')}
      ${sect('Lồng tiếng', `<div class="row"><div><span class="lbl">Giọng đọc</span><select data-db="tts">${opt([['say', 'macOS (offline)'], ['edge', 'Microsoft Edge (cần mạng)'], ['vieneu', 'VieNeu trên máy (tiếng Việt)']], s.tts)}</select></div>
        <div><span class="lbl">Giọng</span><select data-db="voice">${voices.length ? opt(voices, s.voice || voices[0][0]) : '<option value="">(không có giọng)</option>'}</select></div></div>
        <div class="slrow"><span>Giọng gốc</span><input type="range" data-db="vg" min="0" max="100" step="5" value="${vg}"><b>${vg}%</b></div>
        <div class="acts"><button data-dba="dub" class="primary"><i class="ti ti-microphone-2"></i> Tạo lồng tiếng</button></div>
        ${dub ? `<div class="dubfile"><i class="ti ti-wave-sine"></i> ${esc(dub.file)} · ${esc(dub.voice || '')}${trk ? `<label class="check"><input type="checkbox" data-db="dubon" ${trk.mute ? '' : 'checked'}> Dùng khi xuất</label>` : ''}</div>
          <audio controls preload="none" src="${Studio.pbase}${esc(dub.file)}?${Studio.META?.saved || ''}"></audio>` : ''}
        <div class="help">${s.tts === 'say' || s.tts === 'vieneu' ? 'Giọng gốc giảm khi xuất; preview vẫn phát giọng gốc.' : '<i class="ti ti-lock"></i> edge-tts gửi câu chữ lên dịch vụ đọc của Microsoft.'}
        ${Studio.tip('Mỗi câu đọc riêng, nhanh lên tối đa 1,35× để khớp chỗ trống; câu quá dài sẽ lấn sang câu sau (có báo). Giọng lồng tiếng là một track âm thanh; giọng gốc giảm theo thanh trên khi xuất (preview vẫn phát giọng gốc, nghe thử bản lồng tiếng ở đây).' + (s.tts === 'say' ? ' Thêm giọng macOS: Cài đặt › Trợ năng › Nội dung được đọc.' : s.tts === 'vieneu' ? ' VieNeu chỉ đọc tiếng Việt; máy chủ không chạy hoặc dịch sang tiếng khác thì lùi về edge-tts (có báo).' : ''))}</div>`, 'ti-microphone-2')}
      ${nTr ? sect('Bản dịch', `<div class="trlist">${CAP.map((c, i) => c.hidden ? '' : `<div><small>${esc(c.words.map(w => w.w).join(' '))}</small><input data-tri="${i}" value="${esc(c.tr || '')}"></div>`).join('')}</div>`, 'ti-list') : ''}
    </div>`;
  }
  function setSub2(fn) { const TL = Studio.TL; Studio.pushUndo('sub2'); TL.sub2 = TL.sub2 || { style: 'plain', lang: state().lang }; fn(TL.sub2); Studio.changed(); }
  const dubDone = kind => async out => {
    await Studio.reload();
    const ov = out?.overruns?.length;
    Studio.renderPanel();
    return kind === 'dub' ? `Đã lồng tiếng ${out?.phrases || ''} câu${ov ? ` · ${ov} câu dài hơn chỗ trống (lấn nhẹ)` : ''}` : 'Đã dịch phụ đề';
  };
  Studio.jobs.resumable('dub', () => ({ onDone: async j => asRes(await dubDone(j.out?.phrases ? 'dub' : 'translate')(j.out)) }));
  async function run(kind) {
    const s = state(), TL = Studio.TL;
    if (!(Studio.CAP || []).length) return Studio.needCaptions(() => run(kind), 'Dịch và lồng tiếng');
    if (!await Studio.saveNow()) return;
    const body = { lang: s.lang, tts: s.tts, voice: s.voice || undefined, voice_gain: TL.audio?.voice_gain ?? .15,
      translate: kind === 'translate' || TL.sub2?.lang !== s.lang || !(Studio.CAP || []).some(c => c.tr), dub: kind === 'dub', force: kind === 'translate' };
    startJob('/api/dub', body, 'dub', dubDone(kind), kind === 'dub' ? 'Lồng tiếng' : 'Dịch phụ đề');
  }
  document.addEventListener('click', e => {
    if (!e.target.closest('#dubp')) return; let b;
    if ((b = e.target.closest('[data-dbs]'))) { setSub2(x => (x.style = b.dataset.dbs)); return render(); }
    if ((b = e.target.closest('[data-dba]'))) return run(b.dataset.dba);
  });
  document.addEventListener('input', e => {
    const t = e.target; if (!t.closest?.('#dubp')) return;
    if (t.dataset.db === 'size') { t.nextElementSibling.textContent = t.value; return setSub2(x => (x.size = +t.value)); }
    if (t.dataset.db === 'vg') { t.nextElementSibling.textContent = t.value + '%'; Studio.pushUndo('vg'); Studio.TL.audio = Studio.TL.audio || {}; Studio.TL.audio.voice_gain = +t.value / 100; return Studio.changed(); }
    if (t.dataset.tri != null) { const c = Studio.CAP[+t.dataset.tri]; Studio.pushUndo('tr' + t.dataset.tri); c.tr = t.value; return Studio.changed(); }
  });
  document.addEventListener('change', e => {
    const t = e.target; if (!t.closest?.('#dubp')) return; const s = state(), k = t.dataset.db;
    if (k === 'lang') { s.lang = t.value; s.voice = ''; return render(); }
    if (k === 'src') { Studio.pushUndo(); Studio.TL.lang = t.value; if (s.lang === t.value) s.lang = t.value === 'vi' ? 'en' : 'vi'; Studio.changed(); return render(); }
    if (k === 'tts') { s.tts = t.value; s.voice = ''; return render(); }
    if (k === 'voice') { s.voice = t.value; return; }
    if (k === 'on') { setSub2(x => (x.on = t.checked)); return; }
    if (k === 'dubon') { const trk = (Studio.TL.audio?.tracks || []).find(x => x.id === 'dub'); if (trk) { Studio.pushUndo(); trk.mute = !t.checked; Studio.changed(); } }
  });
  Studio.addPanel('dub', 'ti-language', 'Dịch & lồng tiếng', render);
  try { PANEL_TITLE.dub = 'Dịch & lồng tiếng'; } catch {}

  const st = document.createElement('style');
  st.textContent = `
#rfpanel .rfstat { display:flex; gap:var(--space-3); align-items:center; padding:var(--space-3); border:1px solid rgb(var(--color-line-strong)); border-radius:var(--radius-control); background:rgb(var(--color-surface-raised)); margin-top:var(--space-1); }
#rfpanel .rfstat i { font-size:var(--text-xl); color:rgb(var(--color-fg-subtle)); } #rfpanel .rfstat.on i { color:rgb(var(--color-success)); }
#rfpanel .rfstat small { display:block; color:rgb(var(--color-fg-subtle)); font-size:var(--text-2xs); }
#rfpanel button.on { background:rgb(var(--color-accent-soft) / .24); border-color:rgb(var(--color-accent-text) / .5); }
#rfpanel .help.rf-warn { color:rgb(var(--color-warning-text)); }
#dubp .seg3 { display:grid; grid-template-columns:repeat(3,1fr); gap:var(--space-1); }
#dubp .seg3 button.on { background:rgb(var(--color-accent-soft) / .24); border-color:rgb(var(--color-accent-text) / .5); }
#dubp .row { display:flex; gap:var(--space-2); } #dubp .row > div { flex:1; min-width:0; } #dubp select { width:100%; }
#dubp audio { width:100%; height:var(--h-md); margin-top:var(--space-2); }
#dubp .dubfile { font-size:var(--text-2xs); color:rgb(var(--color-fg-muted)); margin-top:var(--space-2); display:flex; flex-wrap:wrap; gap:var(--space-2); align-items:center; word-break:break-all; }
#dubp .trlist { display:flex; flex-direction:column; gap:var(--space-2); max-height:420px; overflow:auto; }
#dubp .trlist small { display:block; color:rgb(var(--color-fg-subtle)); font-size:var(--text-2xs); margin-bottom:var(--space-050); }
#dubp .trlist input { width:100%; }
.xasp { display:flex; flex-direction:column; gap:var(--space-1); margin:var(--space-1) 0 var(--space-050); }
.xasp label { display:flex; gap:var(--space-2); align-items:center; font-size:var(--text-xs); cursor:pointer; } .xasp small { color:rgb(var(--color-fg-subtle)); }
.xouts { display:flex; flex-direction:column; gap:var(--space-2); margin:var(--space-2) 0 var(--space-3); }
.xouts > div { padding:var(--space-2) var(--space-3); border:1px solid rgb(var(--color-line-strong)); border-radius:var(--radius-control); background:rgb(var(--color-surface-raised)); }
.xouts a { color:rgb(var(--color-accent-text)); margin-left:var(--space-2); } .xouts small { display:block; color:rgb(var(--color-fg-subtle)); margin-top:var(--space-1); }`;
  document.head.appendChild(st);
})();
