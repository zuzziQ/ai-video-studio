// S36 M246: nút của timeline gọn trên thanh công cụ timeline: "Hàng gọn" (hàng 18 px, video 40 px, track rỗng 16 px) và dãy lọc theo
// loại (chỉ ẩn hàng trên timeline, không ẩn trên preview; video chính luôn hiện). Cả hai nhớ theo máy (Studio.tlv.setView).
// Thu / mở nhóm, kéo, cắt, nam châm của khối nhóm nằm trong studio/studio.js (renderTimeline, grpDragMove, splitGrp); lõi 92_tlgroup.core.js.
'use strict';
(() => {
  const S = window.Studio, C = window.TlGroupCore;
  if (!S || !C || !S.tlv) return;
  const tools = S.$('#tlhead .tools'), info = S.$('#tlinfo');
  if (!tools || !info) return;
  const wrap = document.createElement('span');
  wrap.className = 'tlview';
  wrap.innerHTML = `<button class="icon tog" id="tdense" title="Hàng gọn: hàng thấp hơn, thấy nhiều track hơn" aria-pressed="false"><i class="ti ti-layout-rows"></i></button>
    <span class="tlfilt" role="group" aria-label="Lọc track theo loại">${C.FILTERS.map(([k, n]) => `<button data-tlf="${k}" aria-pressed="false">${S.esc(n)}</button>`).join('')}</span>`;
  info.before(wrap);
  const sync = () => {
    const v = S.tlv.view();
    const d = wrap.querySelector('#tdense'); d.classList.toggle('on', v.dense); d.setAttribute('aria-pressed', String(v.dense));
    for (const b of wrap.querySelectorAll('[data-tlf]')) { const on = b.dataset.tlf === v.filter; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
  };
  wrap.addEventListener('click', e => {
    const d = e.target.closest('#tdense'), f = e.target.closest('[data-tlf]');
    if (d) { S.tlv.setView({ dense: !S.tlv.view().dense }); sync(); }
    if (f) {
      const k = f.dataset.tlf, v = S.tlv.view().filter === k && k !== 'all' ? 'all' : k; // bấm lại bộ lọc đang bật = về Tất cả
      S.tlv.setView({ filter: v }); sync();
      if (v !== 'all') S.toast(`Timeline chỉ hiện: ${C.FILTERS.find(x => x[0] === v)[1]} (preview vẫn đủ)`);
    }
  });
  sync();
  S.renderTimeline();
})();
