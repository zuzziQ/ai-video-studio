// S45 M352 · Mép cắt theo tiếng thật sau mọi đường cắt trong Studio (lõi 97_cutedges.core.js, server studio/routes/97_cutedges.mjs).
//   Studio.cutEdges.snap(label?) → Promise<{ fixes, summary }>: lấy phân tích tiếng các file có tiếng trên timeline (track chính không
//     tắt tiếng + Voice off), nới mép cắt sát tiếng / cắt đuôi không lời dư / gỡ lặp tiếng qua trimClip (phụ đề, cảnh, nhạc dời theo).
//     Gọi ngay sau thao tác cắt đã pushUndo (cùng một bước hoàn tác): cắt lỗi nói / xoá chữ (20_ai.js cutRanges), Ghép cảnh / Dựng
//     theo kịch bản / Chèn (93_mergetakes.js), A-roll theo kịch bản (24_aroll.js), xoá clip. Timeline đổi trong lúc chờ thì bỏ qua.
//   S45 M353 · Studio.cutEdges.check(label?) → { issues, counts, line } | null: kiểm cắt ghép của timeline đang sửa (POST /api/cut/check,
//     scripts/cut_check.mjs: cắt sát tiếng, đuôi dư, lời lặp, mất tiếng, voice off đè tiếng); review(label) = snap rồi check, chạy sau AI
//     dựng (20_ai.js aiDone), Dựng theo kịch bản (93_mergetakes.js) và trước khi xuất (16_qc.js checkGate). line() → một dòng ở bước Dựng
//     (panel AI dựng, 20_ai.js renderAi): Xem = tua tới chỗ đầu tiên, Sửa mép = snap lại rồi kiểm lại.
(() => {
  const S = window.Studio, C = window.CutEdgesCore;
  if (!S || !C) return;
  const sig = () => JSON.stringify((S.TL.clips || []).map(c => [c.audio, c.in, c.out, c.mute ? 1 : 0])) + JSON.stringify((S.TL.audio?.tracks || []).map(t => (t.items || []).map(i => [i.file, i.t0, i.in, i.out])));
  const files = () => { const f = (S.TL.clips || []).map(C.keyOf).filter(Boolean); for (const t of S.TL.audio?.tracks || []) for (const i of t.items || []) if (i?.file) f.push(i.file); return [...new Set(f)]; };
  let busy = null;
  async function snap(label) {
    const F = files(); if (!F.length) return { fixes: [], summary: '' };
    const before = sig();
    let r; try { r = await S.api('/api/cut/edges', { files: F }); } catch { return { fixes: [], summary: '' }; }
    if (!r?.an || sig() !== before) return { fixes: [], summary: '' };
    const anOf = k => r.an[k] || null;
    const fixes = typeof trimClip === 'function' ? C.snapClips(S.TL.clips || [], anOf, (i, e, d) => trimClip(i, e, d)) : [];
    for (const t of S.TL.audio?.tracks || []) if (Array.isArray(t.items)) fixes.push(...C.snapVo(t.items, anOf));
    const summary = C.fixSummary(fixes);
    if (fixes.length) { S.build?.(); S.changed(true); S.toast(`${label ? label + ' · ' : ''}Mép cắt: ${summary}`); }
    return { fixes, summary };
  }
  let last = null;
  const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function line() {
    if (!last) return '';
    if (!last.line) return '<div class="help" id="cutck"><i class="ti ti-scissors"></i> Cắt ghép: không thấy chỗ cắt sát tiếng, lời lặp hay mất tiếng.</div>';
    const t = last.issues?.[0]?.t, tip = (last.issues || []).slice(0, 6).map(i => `${S.fmt ? S.fmt(i.t) : i.t + 's'} ${i.msg}`).join(String.fromCharCode(10));
    return `<div class="help" id="cutck" title="${esc(tip)}"><i class="ti ti-scissors"></i> Kiểm cắt: ${esc(last.line)}${t != null ? ` <button class="ai-lnk" data-cutck="go" data-t="${t}">Xem</button>` : ''}${(last.issues || []).some(i => i.fixable) ? ' <button class="ai-lnk" data-cutck="fix">Sửa mép</button>' : ''}</div>`;
  }
  const paint = () => { const el = document.getElementById('cutck'), h = line(); if (el) el.outerHTML = h || '<div id="cutck"></div>'; };
  async function check(label) {
    if (!(S.TL.clips || []).length && !(S.TL.audio?.tracks || []).length) return null;
    const caps = typeof CAP !== 'undefined' && Array.isArray(CAP) ? CAP : [];
    let r; try { r = await S.api('/api/cut/check', { tl: { fps: S.TL.fps, clips: S.TL.clips || [], audio: { tracks: S.TL.audio?.tracks || [] } }, caps }); } catch { return null; }
    if (!r || r.error) return null;
    last = { issues: r.issues || [], counts: r.counts || {}, line: r.line || '', at: Date.now() };
    if (last.line && label) S.toast(`${label} · Kiểm cắt: ${last.line}`);
    paint();
    return last;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest?.('[data-cutck]'); if (!b) return;
    if (b.dataset.cutck === 'go') S.setTime(+b.dataset.t);
    else { S.pushUndo(); S.cutEdges.snap('Sửa mép').then(r => { if (!r.fixes.length) S.undoDrop?.(); return check('Sau khi sửa'); }); }
  });
  S.cutEdges = {
    snap: label => (busy = (busy || Promise.resolve()).then(() => snap(label)).catch(() => ({ fixes: [], summary: '' }))),
    check, line, get last() { return last; },
    review: label => S.cutEdges.snap(label).then(() => check(label)),
  };
})();
