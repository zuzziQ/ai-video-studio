// S31 M216: Thuộc tính của nhóm element (khi cả nhóm đang chọn): tên, vị trí (tâm hộp bao), cỡ % (phóng quanh tâm), thời gian
// (bắt đầu, độ dài), Sửa từng phần / Nhân bản / Bỏ nhóm / Xoá. Chọn, kéo, phóng, Ctrl G, bấm đúp, Esc, dời trên timeline nằm trong
// studio/studio.js (Studio.grp); lõi thuần 88_group.core.js (window.GroupCore). Bảng Lớp gom nhóm ở 67_layers.js.
'use strict';
(() => {
  const S = window.Studio, G = window.GroupCore;
  if (!S || !G || !S.grp) return;
  const { esc, fmt } = S;
  const r1 = v => Math.round(v * 10) / 10;
  const num = (f, v, step = 1, ro = false) => `<input type="number" data-gf="${f}" value="${v ?? ''}" step="${step}"${ro ? ' readonly tabindex="-1"' : ''}>`;

  function insp(el) {
    const gid = S.grp.sel(), list = S.grp.list(), r = S.grp.rect(), sp = G.span(list), name = G.nameOf(S.TL.scenes || [], gid);
    const lk = list.some(c => c.obj.locked), n = G.scenesOf(list).length;
    el.innerHTML = `<div class="itop">${S.scopeChip ? S.scopeChip(S.scopeInfo(null, n)) : ''}<div class="ihead"><span class="iic"><i class="ti ti-box-multiple"></i></span><div class="it"><h3>${esc(name)}</h3>
        <div class="sub"><span class="pill">Nhóm · ${n} element</span><a class="time" data-gact="seek"><i class="ti ti-clock-play"></i> ${fmt(sp.t0)} – ${fmt(sp.t1)}</a></div></div>
        <div class="ihbtn"><button class="icon" data-gact="desel" title="Bỏ chọn (Esc)" aria-label="Bỏ chọn"><i class="ti ti-x"></i></button></div></div></div>
      <div class="ibody ginsp">
        ${S.sect('Nhóm', `<span class="lbl">Tên nhóm</span><input data-gf="name" value="${esc(name)}">
          <div class="help">Bấm một phần trên khung là chọn cả nhóm. Bấm đúp để sửa riêng từng phần (chữ, cỡ ảnh, box), Esc để ra ngoài nhóm.</div>
          ${lk ? '<div class="warn"><i class="ti ti-lock"></i> Có phần đang khoá: phần khoá không dời, không phóng.</div>' : ''}`, 'ti-box-multiple')}
        ${r ? S.sect('Vị trí và cỡ', `<div class="row"><div><span class="lbl">X</span>${num('x', Math.round(r.x + r.w / 2))}</div><div><span class="lbl">Y</span>${num('y', Math.round(r.y + r.h / 2))}</div><div><span class="lbl">Cỡ %</span>${num('pct', 100, 5)}</div></div>
          <div class="row"><div><span class="lbl">Rộng</span>${num('w', Math.round(r.w), 1, true)}</div><div><span class="lbl">Cao</span>${num('h', Math.round(r.h), 1, true)}</div></div>
          <div class="help">X / Y là tâm hộp bao. Cỡ % phóng cả nhóm quanh tâm (kéo góc khung nhóm trên preview cũng vậy).</div>`, 'ti-arrows-move') : ''}
        ${S.sect('Thời gian', `<div class="row"><div><span class="lbl">Bắt đầu (s)</span>${num('t0', r1(sp.t0), .1)}</div><div><span class="lbl">Độ dài (s)</span>${num('dur', r1(sp.t1 - sp.t0), .1)}</div></div>
          <div class="help">Dời hoặc kéo mép một khối của nhóm trên timeline cũng dời / cắt cả nhóm.</div>`, 'ti-clock')}
        <div class="acts"><button data-gact="enter"><i class="ti ti-pointer"></i> Sửa từng phần</button><button data-gact="dup"><i class="ti ti-copy"></i> Nhân bản</button>
          <button data-gact="ungroup"><i class="ti ti-box-off"></i> Bỏ nhóm</button><button data-gact="del" class="danger"><i class="ti ti-trash"></i> Xoá nhóm</button></div>
      </div>`;
  }
  S.grp.insp = insp;
  S._tip.push(c => { const g = G.gidOf(c); return g ? ` · Nhóm: ${G.nameOf(S.TL.scenes || [], g)}` : ''; }); // tooltip khối timeline

  const body = S.$('#insp');
  const later = () => setTimeout(() => { if (S.grp.sel()) S.renderInspector(); }, 160); // hộp bao đo trên preview sau khi vẽ lại
  body.addEventListener('change', e => {
    const i = e.target.closest('.ginsp [data-gf]'); if (!i || !S.grp.sel()) return;
    const f = i.dataset.gf, v = f === 'name' ? i.value.trim() : +i.value, r = S.grp.rect(), sp = G.span(S.grp.list());
    if (f === 'name') { if (!v) return S.renderInspector(); S.pushUndo(); G.rename(S.TL.scenes, S.grp.sel(), v); return S.changed(true); }
    if (!Number.isFinite(v)) return S.renderInspector();
    if (f === 'x' && r) { S.grp.move(Math.round(v - (r.x + r.w / 2)), 0); return later(); }
    if (f === 'y' && r) { S.grp.move(0, Math.round(v - (r.y + r.h / 2))); return later(); }
    if (f === 'pct' && v > 0) { S.grp.scale(v / 100); return later(); }
    if (f === 't0') return S.grp.retime({ dt: v - sp.t0 });
    if (f === 'dur' && v > 0) return S.grp.retime({ edge: 'r', d: v - (sp.t1 - sp.t0) });
  });
  body.addEventListener('click', e => {
    const b = e.target.closest('.ginsp [data-gact], .itop [data-gact]'); if (!b || !S.grp.sel()) return;
    const a = b.dataset.gact, list = S.grp.list();
    if (a === 'desel') return S.select(null);
    if (a === 'seek') return S.setTime(G.span(list).t0);
    if (a === 'enter') return S.grp.enter(list[0]);
    if (a === 'dup') return S.grp.dup();
    if (a === 'ungroup') return S.grp.unmake();
    if (a === 'del') return S.removeSel();
  });
})();
