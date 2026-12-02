// S45 M352 · Mép cắt theo tiếng thật sau mọi đường cắt trong Studio (lõi 97_cutedges.core.js, server studio/routes/97_cutedges.mjs).
//   Studio.cutEdges.snap(label?) → Promise<{ fixes, summary }>: lấy phân tích tiếng các file có tiếng trên timeline (track chính không
//     tắt tiếng + Voice off), nới mép cắt sát tiếng / cắt đuôi không lời dư / gỡ lặp tiếng qua trimClip (phụ đề, cảnh, nhạc dời theo).
//     Gọi ngay sau thao tác cắt đã pushUndo (cùng một bước hoàn tác): cắt lỗi nói / xoá chữ (20_ai.js cutRanges), Ghép cảnh / Dựng
//     theo kịch bản / Chèn (93_mergetakes.js), A-roll theo kịch bản (24_aroll.js), xoá clip. Timeline đổi trong lúc chờ thì bỏ qua.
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
  S.cutEdges = { snap: label => (busy = (busy || Promise.resolve()).then(() => snap(label)).catch(() => ({ fixes: [], summary: '' }))) };
})();
