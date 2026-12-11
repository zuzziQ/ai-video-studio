// S31 M218: nút "Rã thành element" ở đầu Thuộc tính của scene module có bộ chuyển (engine/explode.js, window.EXPLODE).
// Bấm: thay scene bằng một nhóm element tại chỗ (cùng vị trí trong danh sách lớp), một bước hoàn tác (⌘Z), chọn luôn cả nhóm mới.
// Id nhóm đi qua GroupCore.remapGroups như mọi đường sinh scene từ bản sao (bài học M216). Đặt ở _itop (không phải một mục) để
// chế độ Cơ bản không thu nó sau "Thêm thuộc tính" (như 87_prodimg.js). Không gọi Claude.
'use strict';
(() => {
  const S = window.Studio, G = window.GroupCore, X = window.EXPLODE;
  if (!S?._itop || !G || !X) return;
  const target = (c = S.sel) => (c?.kind === 'scene' && c.obj && X.has(c.obj) ? c.obj : null);

  S._itop.push(c => {
    const o = target(c); if (!o) return '';
    return `<div class="xpl"><button data-xpl="go" class="primary" title="Thay khối này bằng một nhóm element (chữ, hộp, ảnh, icon) sửa được từng phần · ⌘Z để hoàn tác">
      <i class="ti ti-box-multiple"></i> Rã thành element</button>
      <div class="help">Mỗi dòng chữ, hộp, ảnh thành một element trong cùng nhóm: kéo to box, đổi cỡ ảnh, sửa chữ từng dòng (bấm đúp vào nhóm).</div></div>`;
  });
  const css = document.createElement('style');
  css.textContent = '.xpl { margin: 0 0 var(--space-3); } .xpl button { width: 100%; justify-content: center; }';
  document.head.appendChild(css);

  function explodeSel() {
    const o = target(); if (!o) return;
    if (o.locked) return S.toast('Mục đang khoá · ⌥⇧L để mở khoá');
    const TL = S.TL, scenes = TL.scenes || [], i = scenes.indexOf(o);
    if (i < 0) return;
    const r = X.explode(o, { brand: TL.brand || {}, title: TL.title || '', W: S.DW, H: S.DH, t: S.T, grp: G.newId(scenes), scenes });
    if (!r.ok || !r.elements.length) return S.toast('Chưa rã được khối này');
    const els = r.elements.map(e => { const x = { ...e }; delete x.cid; delete x._orig; return x; });
    G.remapGroups(els, scenes);
    S.pushUndo();
    scenes.splice(i, 1, ...els);
    S.build();
    const cs = S.comps.filter(k => els.includes(k.scene));
    S.changed(true);
    S.select(cs[0] || null);
    const n = els.filter(e => e.type !== o.type).length;
    S.toast(`Đã rã thành ${n} element${r.missing.length ? ` · lệch: ${r.missing[0]}` : ''} · bấm đúp để sửa từng phần, ⌘Z hoàn tác`);
  }
  S.$('#insp').addEventListener('click', e => { if (e.target.closest('.xpl [data-xpl="go"]')) explodeSel(); });
  S.explode = explodeSel;
})();
