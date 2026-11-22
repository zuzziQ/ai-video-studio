// "Bám lời thoại" (studio/routes/27_tplfit.mjs → scripts/tpl_fit.mjs): after "Dùng mẫu" every template scene is re-timed to the
// sentence it belongs to, its placeholder text rewritten from the speech, sample photos replaced by photos found for that
// sentence and caption keywords highlighted. Projects without captions get them first (whisper). library.js calls
// Studio.fitTemplate(tpl) right after applying a template; the project tab has a button to run it again. One ⌘Z undoes it
// together with the template.
'use strict';
(() => {
  const S = Studio, esc = S.esc;
  const css = document.createElement('style');
  css.textContent = `.tf-p { margin: 0 0 var(--space-2); } .tf-el { font-size: var(--text-2xs); margin-top: var(--space-1); }`;
  document.head.appendChild(css);
  let busy = false;
  // S26 M186: chạy nền trong khay việc, không hộp chờ giữa màn hình. S31 M225: chỉ khoá tới khi server canh giờ xong (vài giây, job.unlocked:
  // 05_jobs tải lại dự án rồi mở sửa). Chữ Claude + ảnh về sau trong job.out.patch: gộp vào timeline đang mở, chỉ scene người dùng chưa
  // sửa (TplFitCore.merge, nhóm grp gộp nguyên khối), rồi lưu. Server cũ không có bản vá thì tải lại từ đĩa như trước.
  // Xong thì thẻ ghi tóm tắt; còn lưu ý (Claude lỗi, thiếu key ảnh, chỗ lời thoại không nhắc tới) thì nút "Xem chi tiết" mở hộp.
  S.fitTemplate = async (tpl, o = {}) => {
    if (busy) return;
    busy = true;
    if (!await S.saveNow()) { busy = false; return; }
    const t = await S.jobs.start('/api/tplfit', { claude: o.claude !== false, images: o.images !== false }, { kind: 'tplfit',
      title: `Mẫu ${tpl?.name ? '“' + tpl.name + '” ' : ''}khớp lời thoại`, note: 'Canh graphic đúng lúc nói, viết lại chữ, thay ảnh mẫu theo lời nói, nhấn từ khoá phụ đề',
      onDone: done, onFail: fail });
    busy = false;
    return t;
  };
  const fail = j => ({ text: `${j.step || 'Chưa làm mẫu khớp lời thoại được'}. Mẫu đã được áp dụng nhưng chữ và ảnh vẫn là nội dung mẫu: kiểm tra video có tiếng nói rồi bấm “Bám lời thoại” ở tab Dự án để thử lại.` });
  // → số scene bỏ vì người dùng đã sửa trong lúc Claude chạy
  // S31 M225: nhận bản vá trước (POST /api/tplfit/claim) để server không gộp lần nữa. Server đã gộp vì nhận muộn (tab ẩn lâu): gộp
  // giống hệt trong bộ nhớ rồi lấy mốc lưu mới, nếu trang đang ở đúng bản trước lúc server ghi; khác thì tải lại từ đĩa.
  async function applyPatch(x) {
    if (!x.patch) return S.reload().then(() => 0);
    let c = { merge: 'client' };
    if (x.patchId) try { c = await S.api('/api/tplfit/claim', { id: x.patchId }); } catch { /* server cũ / mất kết nối: tự gộp */ }
    if (c.merge === 'other' || c.merge === 'stale') return S.reload().then(() => 0);
    const M = S.META;
    if (c.merge === 'server') {
      if (!M || typeof c.pre !== 'number' || Math.abs((M.saved || 0) - c.pre) > 1) return S.reload().then(() => c.skipped || 0);
      if (c.applied || c.hl) M.saved = c.saved;
    }
    const C = window.TplFitCore, tl = S.TL;
    if (!C || !tl) return 0;
    // thử trên bản sao: không có gì để gộp thì không đẩy bước hoàn tác, không đánh dấu chưa lưu
    const sc = JSON.parse(JSON.stringify(tl.scenes, (k, v) => (k === 'cid' ? undefined : v))), cap = JSON.parse(JSON.stringify(S.CAP || [], (k, v) => (k === 'cid' ? undefined : v)));
    const r = C.merge(sc, cap, x.patch);
    if (!r.applied && !r.hl) return r.skipped;
    S.pushUndo();
    C.merge(tl.scenes, S.CAP, x.patch);
    S.changed(true);
    await S.saveNow();
    return r.skipped;
  }
  // S31 M225: tab đóng giữa lúc Claude viết chữ thì server đã tự gộp; lần mở dự án sau báo một lần
  S.onReady(async () => {
    let n = null; try { n = await S.api('/api/tplfit/merged'); } catch { return; }
    // chờ toast lúc khởi động (toast mới xoá toast cũ) qua rồi mới báo
    if (n?.applied || n?.hl) setTimeout(() => S.toast(`Bám lời thoại đã xong sau khi bạn đóng tab: ${n.applied} cảnh nhận chữ Claude${n.skipped ? `, ${n.skipped} cảnh bạn đã sửa giữ nguyên` : ''} (quay lại bản trước: menu Lịch sử)`), 1500);
  });
  async function done(j) {
    const x = j.out || {}, miss = [...new Set(x.missing || [])];
    const kept = await applyPatch(x);
    // S32 M231: chữ đã về (độ dài mới) → graphic của mẫu né mặt và phụ đề (27_tplplace.js), sau khi thẻ này xong
    if (x.fit && S.placeTemplate) setTimeout(() => S.placeTemplate(), 0);
    if (kept) miss.unshift(`${kept} cảnh bạn đã sửa trong lúc chạy: giữ bản của bạn, không thay chữ / ảnh`);
    const tr = x.transcribed ? `Đã tạo lời thoại (${x.transcribed.words} từ). ` : '';
    // nothing from a template on the timeline: say so instead of "khớp: 0 chữ, 0 ảnh, 0 cảnh" (no model call happened)
    if (!x.fit) return { text: `${tr}Chưa có cảnh mẫu để bám lời thoại: chọn một mẫu ở panel Mẫu rồi bấm “Dùng mẫu”, mẫu sẽ tự bám lời thoại.`, toast: 'Chưa có cảnh mẫu để bám lời thoại' };
    // free libraries only (no Pexels/Pixabay key): photos that do not match are skipped, so suggest adding a key
    const key = x.noStockKey ? `<p class="muted"><i class="ti ti-key"></i> Ảnh chỉ tìm trong thư viện miễn phí (Openverse/Commons), ảnh không khớp lời thoại được bỏ qua. Thêm key Pexels hoặc Pixabay (panel <b>B-roll AI</b> → nút <b>⚙ Key</b>) để có ảnh khớp hơn.</p>` : '';
    const ai = x.claude && x.claude !== 'ok' ? `<p class="muted"><i class="ti ti-alert-triangle"></i> Không dùng được Claude (${esc(x.claude)}), chữ được lấy thẳng từ lời nói — nên đọc lại.</p>` : '';
    const sum = `${x.fit} cảnh canh theo câu nói · ${x.texts} chữ viết lại · ${x.images} ảnh theo lời thoại${x.hl ? ` · ${x.hl} từ khoá phụ đề` : ''}`;
    const acts = [{ label: 'Hoàn tác', icon: 'ti-arrow-back-up', on: () => { undo(); S.toast('Đã hoàn tác'); return 'close'; } }];
    if (miss.length || ai || key) acts.unshift({ label: 'Xem chi tiết', icon: 'ti-list-details', primary: true, on: () => S.modal(`<h3><i class="ti ti-check"></i> Mẫu đã khớp lời thoại</h3>
      <p>${esc(tr)}${sum}.</p>${ai}${key}
      ${miss.length ? `<p class="muted">Còn ${miss.length} chỗ lời thoại không nhắc tới, bạn tự sửa nhé: ${miss.slice(0, 8).map(esc).join(' · ')}</p>` : ''}
      <div class="actions"><button class="primary" onclick="closeModal()">OK</button></div>`) });
    return { text: tr + sum + (miss.length || ai || key ? ' · có lưu ý' : ''), toast: `Mẫu đã khớp lời thoại: ${x.texts} chữ, ${x.images} ảnh, ${x.fit} cảnh — ⌘Z để hoàn tác`, acts };
  }
  S.jobs.resumable('tplfit', () => ({ onDone: done, onFail: fail }));
  document.addEventListener('click', e => { if (e.target.closest('[data-pact="tplfit"]')) { S.pushUndo(); S.fitTemplate(); } });
})();
