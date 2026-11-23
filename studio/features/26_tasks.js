// S27 M201: "Bạn muốn làm gì?" — đầu panel AI dựng của bước Dựng (20_ai.js renderAi gọi Studio.tasks.html()). Chủ repo 2026-11-20:
// các bước rõ ràng: thêm video (Nguồn → Video nguồn) → thêm kịch bản (Nguồn → Kịch bản, mục riêng ngay dưới) → hỏi cần làm gì. Mỗi việc
// một ô chọn, không tick sẵn; Studio chỉ làm việc đã chọn, lần lượt trong khay việc nền, mỗi việc một bước hoàn tác. Chỉ Tự lái làm hết.
// Danh sách, điều kiện, thứ tự chạy: lõi 26_tasks.core.js (window.TasksCore). Việc gọi công cụ có sẵn, không thêm route:
//   wipe    Studio.wipeAll.run() (95_wipeall.js, S42 M276): một bộ vùng cho mọi clip cùng khổ, job bake từng clip
//   cut     Studio.ai.detect() → danh sách chỗ cắt ở panel Làm sạch lời nói (bạn tự chọn rồi Cắt)
//   face    Studio.reframe.runMain() (40_reframe.js, POST /api/reframe)
//   graphic / caption (+ music khi có lượt Claude)  Studio.ai.runParts({ only }) → applyPlan chỉ áp phần đã chọn
//   broll   Studio.autofill.run('broll') · music (không có lượt Claude) Studio.autofill.run('sfx', { opts: { music: true } })
//   aroll   Studio.aroll.refresh() → dòng "đoạn nói ngoài kịch bản · Xem để cắt" / take (24_aroll.js)
//   look    mở Bộ lọc (Studio.workflow.focus, bài học ai-video-studio-062)
'use strict';
(() => {
  const S = Studio, C = window.TasksCore, esc = S.esc, $ = s => document.querySelector(s);
  if (!C) return;
  const css = document.createElement('style');
  css.textContent = `
  .bt { background: rgb(var(--color-surface-raised)); border: 1px solid rgb(var(--color-line)); border-radius: var(--radius-control); padding: var(--space-3); margin: 0 0 var(--space-2); display: flex; flex-direction: column; gap: var(--space-2); }
  .bt h4 { margin: 0; font-size: var(--text-sm); display: flex; gap: var(--space-2); align-items: center; }
  .bt p { margin: 0; color: rgb(var(--color-fg-muted)); font-size: var(--text-2xs); line-height: 1.5; }
  .bt-list { display: flex; flex-direction: column; gap: var(--space-1); }
  .bt-it { display: grid; grid-template-columns: auto auto minmax(0, 1fr); gap: var(--space-2); align-items: center; padding: var(--space-2); border: 1px solid rgb(var(--color-line-strong));
    border-radius: var(--radius-control); background: rgb(var(--color-surface)); cursor: pointer; transition: border-color var(--duration-fast) var(--ease-standard); }
  .bt-it:has(input:checked) { border-color: rgb(var(--color-accent-text) / .5); background: rgb(var(--color-accent-soft) / .24); }
  .bt-it.is-off { cursor: default; opacity: .6; }
  .bt-it > .ti { font-size: 16px; color: rgb(var(--color-fg-muted)); }
  .bt-it b { display: block; font-size: var(--text-xs); font-weight: 600; color: rgb(var(--color-fg)); }
  .bt-it small { display: block; font-size: var(--text-2xs); color: rgb(var(--color-fg-subtle)); line-height: 1.4; overflow-wrap: anywhere; }
  .bt-it small.bt-st { color: rgb(var(--color-fg-muted)); } .bt-it small.is-ok { color: rgb(var(--color-success)); } .bt-it small.is-err { color: rgb(var(--color-warning)); }
  .bt-it .ai-lnk, .bt-it .wf-lnk { font-size: var(--text-2xs); }
  .bt textarea { width: 100%; min-height: 48px; box-sizing: border-box; font-size: var(--text-xs); }
  .bt-auto { font-size: var(--text-2xs); color: rgb(var(--color-fg-subtle)); }
  /* S34 M237: Tài nguyên của AI dựng (mỗi dòng: trạng thái + nút tới đúng chỗ bổ sung) */
  .bt-res { display: flex; flex-direction: column; gap: var(--space-1); margin: 0; padding: 0; list-style: none; }
  .bt-res li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: var(--space-2); align-items: center; font-size: var(--text-2xs); line-height: 1.4; }
  .bt-res li > .ti { font-size: 14px; } .bt-res li.is-ok > .ti { color: rgb(var(--color-success)); } .bt-res li.is-miss > .ti { color: rgb(var(--color-warning)); } .bt-res li.is-opt > .ti { color: rgb(var(--color-fg-subtle)); }
  .bt-res b { font-weight: 600; color: rgb(var(--color-fg)); } .bt-res span { color: rgb(var(--color-fg-muted)); overflow-wrap: anywhere; min-width: 0; }
  .bt-res .wf-lnk, .bt-it .bt-fix { font-size: var(--text-2xs); white-space: nowrap; }
  .bt-ap { flex-direction: row; align-items: center; gap: var(--space-2); }
  .bt-ap > .ti { font-size: 18px; color: rgb(var(--color-accent-text)); flex: none; } .bt-ap > div { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: var(--space-1); }
  .bt-ap button { flex: none; }
  `;
  document.head.appendChild(css);

  // trạng thái theo dự án: chọn gì, kết quả từng việc ({ st: 'run'|'ok'|'err', text, go }) — không lưu: mỗi lần mở dự án chọn lại
  let P = { dir: null };
  const fresh = () => { const dir = S.META?.dir || ''; if (P.dir !== dir) P = { dir, sel: new Set(), res: {}, busy: false, extra: '', script: null, claude: null, keys: null, asked: false }; return P; };
  const onPanel = () => typeof panel !== 'undefined' && panel === 'wf-aihelp';
  const redraw = () => { if (onPanel()) S.ai?.renderBuild?.(); };
  function ask() { // kịch bản đã lưu? Claude sẵn sàng? (một lần mỗi dự án; chưa biết thì vẫn cho chọn, server từ chối thì báo lúc chạy)
    if (P.asked) return; P.asked = true; const dir = P.dir;
    S.api('/api/script').then(r => { if (P.dir === dir) { P.script = !!r?.script; redraw(); } }).catch(() => {});
    S.api('/api/setup/check').then(r => { const c = r?.items?.find(i => i.id === 'claude'); if (P.dir === dir && c) { P.claude = c.status === 'ok'; redraw(); } }).catch(() => {});
    S.api('/api/broll/meta').then(m => { if (P.dir === dir && m?.keys) { P.keys = m.keys; redraw(); } }).catch(() => {}); // S34 M237: key video stock / ảnh AI
  }
  // S34 M237: AI dựng hỏi tài nguyên còn thiếu ngay trong panel. Mỗi dòng: [icon, nhãn, chi tiết, 'ok'|'miss'|'opt', panel bổ sung, nhãn nút].
  // 'miss' = việc cần nó không chọn được; 'opt' = không bắt buộc, có thì kết quả tốt hơn. Nút mở đúng panel (Studio.workflow.focus).
  const FIX = { captions: ['words', 'Tạo phụ đề'], script: ['wf-script', 'Thêm kịch bản'], video: ['wf-new', 'Thêm video'], claude: ['wf-engines', 'Cài đặt'] };
  function brollText(k) {
    if (!k) return ['Ảnh stock miễn phí', 'opt'];
    const have = ['Ảnh stock miễn phí', k.stockvid && 'video stock', k.aiimg && 'ảnh AI'].filter(Boolean).join(', ');
    const lack = [!k.stockvid && 'video stock', !k.aiimg && 'ảnh AI'].filter(Boolean).join(', ');
    return [lack ? `${have}; thêm key để có ${lack}` : have, lack ? 'opt' : 'ok'];
  }
  function resources(c) {
    const TL = S.TL || {}, br = TL.brand || {}, music = (TL.audio?.music || []).length, [bt, bst] = brollText(P.keys);
    const rows = [
      ['ti-video', 'Video nguồn', c.video ? 'Đã có' : 'Chưa có clip video', c.video ? 'ok' : 'miss', 'wf-new', c.video ? '' : 'Thêm video'],
      ['ti-file-text', 'Lời thoại', c.captions ? `${(S.CAP || []).length} dòng phụ đề` : 'Chưa có: cắt chỗ thừa, B-roll, graphic đều cần', c.captions ? 'ok' : 'miss', 'words', c.captions ? '' : 'Tạo phụ đề'],
      ['ti-script', 'Kịch bản', c.script ? 'Đã có' : 'Không bắt buộc; cần cho A-roll theo kịch bản', c.script ? 'ok' : 'opt', 'wf-script', c.script ? '' : 'Thêm'],
      ['ti-briefcase', 'Thương hiệu', br.name ? `${br.name}: logo, màu, outro` : 'Chưa gắn: dùng màu và chữ mặc định', br.name ? 'ok' : 'opt', 'brands', br.name ? 'Đổi' : 'Chọn'],
      ['ti-music', 'Nhạc', music ? `${music} đoạn nhạc trên timeline` : 'Dùng thư viện nhạc có sẵn, hoặc tải nhạc của bạn', music ? 'ok' : 'opt', 'audio', music ? '' : 'Mở'],
      ['ti-movie', 'Nguồn B-roll', bt, bst, 'aibroll', bst === 'ok' ? '' : 'Thêm key'],
      ['ti-sparkles', 'Claude', c.claude === false ? 'Chưa có Claude Code trên máy: graphic, sửa phụ đề cần nó' : c.claude ? 'Sẵn sàng' : 'Đang kiểm…', c.claude === false ? 'miss' : 'ok', 'wf-engines', c.claude === false ? 'Cài đặt' : ''],
    ];
    const ic = { ok: 'ti-circle-check', miss: 'ti-alert-triangle', opt: 'ti-circle-dashed' };
    const miss = rows.filter(r => r[3] === 'miss').length;
    return `<div class="bt" id="bt-res"><h4><i class="ti ti-package"></i> Tài nguyên${miss ? ` <span class="muted">· thiếu ${miss}</span>` : ''}</h4>
      <ul class="bt-res">${rows.map(([i, l, d, st, go, gl]) => `<li class="is-${st}"><i class="ti ${ic[st]}" aria-hidden="true"></i><span><b>${esc(l)}</b> · ${esc(d)}</span>${gl ? `<button class="wf-lnk" data-bt-go="${esc(go)}">${esc(gl)}</button>` : '<span></span>'}</li>`).join('')}</ul></div>`;
  }
  // S34 M238 (C47): Tự lái ở đầu AI dựng: chọn từng việc bên dưới, hoặc giao cả dự án này cho hàng đợi nền (15_autopilot.js;
  // Studio.autopilotOpen điền sẵn thư mục dự án + thương hiệu, người dùng bấm Thêm ở panel Tự lái mới chạy)
  const apCard = () => `<div class="bt bt-ap"><i class="ti ti-rocket" aria-hidden="true"></i><div><h4>Hoặc để Tự lái làm hết</h4>
      <p>Tự lái dựng cả dự án này trong nền theo mẫu của thương hiệu (cắt, phụ đề, graphic, b-roll, nhạc, kiểm tra), lưu bản trước mỗi bước. Lưu thay đổi trước khi gửi.</p></div>
      <button class="mini" data-bt-ap ${S.autopilotOpen && S.META?.dir ? '' : 'disabled'}>Tự lái</button></div>`;
  const ctx = () => ({ captions: (S.CAP || []).length > 0, script: !!P.script || !!S.aroll?.state?.script,
    video: (S.TL?.clips || []).some(k => k.src && typeof k.src !== 'string'), claude: P.claude, subsOn: !!S.TL && S.TL.caption_style !== 'none' });

  function stLine(id) {
    const r = P.res[id]; if (!r) return '';
    if (r.st === 'run') return '<small class="bt-st"><i class="ti ti-loader-2 spin"></i> Đang làm…</small>';
    if (r.st === 'wait') return '<small class="bt-st"><i class="ti ti-clock"></i> Chờ việc trước xong</small>';
    const go = r.go ? ` <button class="wf-lnk" data-bt-go="${esc(r.go)}">${esc(r.goLabel || 'Mở')}</button>` : '';
    return `<small class="${r.st === 'ok' ? 'is-ok' : 'is-err'}"><i class="ti ${r.st === 'ok' ? 'ti-circle-check' : 'ti-alert-triangle'}"></i> ${esc(r.text || '')}${go}</small>`;
  }
  function html() {
    fresh(); ask();
    const c = ctx();
    for (const id of [...P.sel]) if (!C.avail(id, c).ok) P.sel.delete(id); // điều kiện mất (xoá kịch bản…): bỏ chọn
    const items = C.TASKS.map(t => {
      const a = C.avail(t.id, c), on = P.sel.has(t.id);
      // S34 M237: việc thiếu tài nguyên có nút tới chỗ bổ sung; B-roll đã chọn mà chưa có key video stock thì nói trước
      const need = !a.ok && (t.claude && c.claude === false ? 'claude' : t.need && !c[t.need] ? t.need : null), fx = need && FIX[need]; // M267: việc đã xong sẵn không có nút bổ sung
      const fix = fx ? ` <button class="wf-lnk bt-fix" data-bt-go="${fx[0]}">${esc(fx[1])}</button>` : '';
      const warn = on && t.id === 'broll' && P.keys && !P.keys.stockvid ? '<small class="bt-st"><i class="ti ti-info-circle"></i> Chưa có key video stock: chỉ chèn ảnh, chữ, graphic <button class="wf-lnk bt-fix" data-bt-go="aibroll">Thêm key</button></small>' : '';
      return `<label class="bt-it ${a.ok ? '' : 'is-off'}" title="${esc(a.ok ? t.hint : a.why)}"><input type="checkbox" data-bt="${t.id}" ${on ? 'checked' : ''} ${a.ok && !P.busy ? '' : 'disabled'}>
        <i class="ti ${t.icon}"></i><span><b>${esc(t.label)}${t.claude ? ' <span class="muted">· Claude</span>' : ''}</b><small>${esc(a.ok ? t.hint : a.why)}${fix}</small>${warn}${stLine(t.id)}</span></label>`
        + (t.id === 'wipe' && on && a.ok && S.wipeAll ? S.wipeAll.html() : ''); // S42 M276: vẽ vùng, chế độ, Thử 3 giây ngay dưới ô (95_wipeall.js)
    }).join('');
    const n = P.sel.size, needClaude = [...P.sel].some(id => C.byId(id)?.claude);
    const aroll = P.res.aroll?.st === 'ok' ? (S.aroll?.line() || '') : '';
    return resources(c) + apCard() + `<div class="bt" id="bt-box"><h4><i class="ti ti-list-check"></i> Bạn muốn làm gì?</h4>
      <p>Chọn việc cần làm cho video này. Studio chỉ làm việc bạn chọn, lần lượt, mỗi việc hoàn tác được (⌘Z).</p>
      <div class="bt-list">${items}</div>
      ${needClaude ? `<textarea id="bt-extra" placeholder="Chú thích cho Claude (không bắt buộc): vd. nhấn mạnh giá, giọng vui" ${P.busy ? 'disabled' : ''}>${esc(P.extra)}</textarea>` : ''}
      <button class="wide primary" data-bt-run ${n && !P.busy ? '' : 'disabled'}>${P.busy ? '<i class="ti ti-loader-2 spin"></i> Đang làm…' : `<i class="ti ti-player-play"></i> ${n ? `Làm ${n} việc đã chọn` : 'Chọn ít nhất một việc'}`}</button>
      ${aroll}</div>`;
  }

  const ok = (text, extra) => ({ st: 'ok', text, ...extra }), err = text => ({ st: 'err', text });
  async function runStep(s, extra) {
    if (s.step === 'wipe') { // S42 M276 (C55): gắn bộ vùng cho mọi clip cùng khổ (một bước hoàn tác), nướng lần lượt, có Huỷ
      if (!S.wipeAll) return { wipe: err('Chưa có công cụ xoá chữ') };
      return { wipe: await S.wipeAll.run() };
    }
    if (s.step === 'cut') {
      if (!S.ai?.detect) return { cut: err('Chưa có công cụ cắt lỗi nói') };
      await S.ai.detect();
      const f = S.ai.fillers;
      if (!f) return { cut: err('Chưa dò được lỗi nói') };
      return { cut: ok(f.cuts.length ? `${f.cuts.length} chỗ nên cắt: xem, bỏ chọn chỗ muốn giữ rồi Cắt` : 'Không thấy lỗi nói nào', f.cuts.length ? { go: 'ai', goLabel: 'Xem chỗ cắt' } : {}) };
    }
    if (s.step === 'face') {
      if (!S.reframe?.runMain) return { face: err('Chưa có công cụ bám mặt') };
      const r = await S.reframe.runMain();
      return { face: r.error ? err(r.error) : ok(r.text) };
    }
    if (s.step === 'subs') { // S41 M267: bật phụ đề (kiểu đã nhớ lúc tạo dự án, không có thì slate), một bước hoàn tác
      const TL = S.TL; if (!TL) return { subs: err('Chưa mở dự án') };
      if (TL.caption_style !== 'none') return { subs: ok('Phụ đề đang hiện') };
      S.pushUndo?.(); TL.caption_style = TL.caption_prev && TL.caption_prev !== 'none' ? TL.caption_prev : 'slate'; delete TL.caption_prev;
      S.build?.(); S.changed?.(true);
      return { subs: ok(`Đã hiện ${(S.CAP || []).length} dòng phụ đề: sửa chữ ở Lời thoại, đổi kiểu ở Chữ`, { go: 'words', goLabel: 'Sửa chữ' }) };
    }
    if (s.step === 'claude') {
      const r = S.ai?.runParts ? await S.ai.runParts({ only: C.onlyOf(s.parts), extra }) : { error: 'Chưa có AI dựng' };
      const p = r.plan, out = {};
      for (const k of s.parts) {
        if (r.error) { out[k] = err(r.error); continue; }
        out[k] = ok(k === 'graphic' ? `${(p.scenes || []).filter(x => !x._base).length} graphic · gói ${p.pack || ''}`
          : k === 'caption' ? `Sửa ${p._applied ?? (p.captions || []).length} dòng phụ đề` : `Nhạc và ${(p.sfx || []).length} SFX theo cảnh`);
      }
      return out;
    }
    if (s.step === 'broll' || s.step === 'music') {
      if (!S.autofill) return { [s.step]: err('Chưa có công cụ Tự động') };
      const o = await (s.step === 'broll' ? S.autofill.run('broll') : S.autofill.run('sfx', { opts: { music: true } }));
      if (!o) return { [s.step]: err('Chưa xong: xem chuông việc nền') };
      return { [s.step]: s.step === 'broll' ? ok(`Thêm ${o.broll?.added ?? 0} b-roll`) : ok(o.sfx ? String(o.sfx).replace(/^level \d: /, '') : 'Đã đặt nhạc và SFX') };
    }
    if (s.step === 'aroll') {
      if (!S.aroll) return { aroll: err('Chưa có công cụ A-roll') };
      await S.aroll.refresh();
      const st = S.aroll.state || {}, off = (st.offscript || []).length, takes = (st.takes || []).length;
      return { aroll: ok([off ? `${off} đoạn nói ngoài kịch bản` : 'Lời nói khớp kịch bản', takes >= 2 ? `${takes} take` : ''].filter(Boolean).join(' · ') + (off || takes >= 2 ? ': xem bên dưới' : '')) };
    }
    if (s.step === 'look') { setTimeout(() => S.workflow?.focus('filter'), 0); return { look: ok('Đã mở Bộ lọc') }; }
    return {};
  }
  async function run() {
    fresh();
    const list = C.steps(P.sel); if (!list.length || P.busy) return;
    P.busy = true; P.extra = ($('#bt-extra')?.value || P.extra).trim();
    const ids = s => (s.step === 'claude' ? s.parts : [s.step]);
    P.res = {}; for (const s of list) for (const id of ids(s)) P.res[id] = { st: 'wait' };
    const dir = P.dir;
    for (const s of list) {
      if (P.dir !== dir) return; // đổi dự án giữa chừng: dừng
      for (const id of ids(s)) P.res[id] = { st: 'run' };
      redraw();
      let out;
      try { out = await runStep(s, P.extra); } catch (e) { console.error(e); out = Object.fromEntries(ids(s).map(id => [id, err(e.message)])); }
      if (P.dir !== dir) return;
      Object.assign(P.res, out);
    }
    P.busy = false; P.sel.clear(); redraw();
    const bad = Object.values(P.res).filter(r => r.st === 'err').length;
    S.toast(bad ? `Xong, ${bad} việc chưa làm được: xem panel AI dựng` : 'Đã làm xong các việc đã chọn');
  }

  document.addEventListener('change', e => {
    const t = e.target.closest?.('#bt-box [data-bt]'); if (!t) return;
    fresh(); if (t.checked) P.sel.add(t.dataset.bt); else P.sel.delete(t.dataset.bt);
    const x = $('#bt-extra'); if (x) P.extra = x.value;
    redraw();
  });
  document.addEventListener('input', e => { if (e.target.id === 'bt-extra') fresh().extra = e.target.value; });
  document.addEventListener('click', e => {
    const r = e.target.closest('#bt-box [data-bt-run]'); if (r) return run();
    const g = e.target.closest('#bt-box [data-bt-go], #bt-res [data-bt-go]'); if (g) { e.preventDefault(); S.workflow?.focus(g.dataset.btGo); return; }
    if (e.target.closest('[data-bt-ap]')) S.autopilotOpen?.({ path: S.META?.dir || '', brand: S.TL?.brand?.kit || S.META?.kho?.brand || '' });
  });
  S.tasks = { html, run, get state() { return fresh(); } };
})();
