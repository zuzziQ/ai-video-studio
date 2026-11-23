// S31 M217: ô Thuộc tính cho các trường element mới (docs/plans/S31-mau-bang-element.md mục 3), để dựng thẻ mẫu từ element của kho.
//   Dòng chữ: mục "Hộp chữ" — rộng hộp (w, 0 = tự co một dòng), căn trái / giữa / phải, giãn dòng (lh), đếm số (count), màu / font
//   theo thương hiệu (@primary… / @font, @disp: đổi bộ thương hiệu là chữ đổi theo). Engine: engine/vertical.js textLine.
//   Ảnh / clip phủ: mục "Thẻ ảnh" — toàn màn / thẻ, bo góc, viền, bóng, khung cắt (fit + tâm), trễ vào. Engine: packs/core.js photo;
//   tay nắm Rộng / Cao nhờ StageCore.GEO_IF.photo (09_stage.core.js).
//   Icon đơn: panel "Icon" (bộ icon các gói đã đăng ký vào ICONSET của khung engine, engine/icon.js) + mục "Icon" (đổi icon, màu, nét).
// Trễ vào (anim_delay) của chữ / hình / element riêng / sticker / icon nằm trong khối Hoạt ảnh chung (83_anim.js).
'use strict';
(() => {
  const S = window.Studio; if (!S) return;
  const { $, sect, esc } = S;
  const r2 = v => Math.round(v * 100) / 100;
  const BRAND = [['primary', 'Chính'], ['accent', 'Nhấn'], ['dark', 'Tối'], ['light', 'Sáng'], ['muted', 'Dịu']];
  const engine = () => { try { return $('#frame')?.contentWindow || null; } catch { return null; } };
  const brand = () => ({ primary: '#FF5A36', accent: '#FFD84A', dark: '#111214', light: '#FFFFFF', muted: '#A7A9B0', ...(S.TL?.brand || {}) }); // design-token-ok: mặc định BR() của engine (màu video)
  const WHITE = '#ffffff'; // design-token-ok: màu trắng mặc định của viền thẻ ảnh / icon (màu video)
  const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : d);
  const rng = (f, v, a, b, st, l, show) => `<div class="slrow"><span>${l}</span><input type="range" data-elr="${f}" min="${a}" max="${b}" step="${st}" value="${v}" aria-label="${l}"><b data-elv="${f}">${show(v)}</b></div>`;
  const seg = (f, cur, opts) => `<div class="elseg">${opts.map(([v, l, ic]) => `<button data-els="${f}" data-v="${v}" class="${cur === v ? 'on' : ''}" aria-pressed="${cur === v}">${ic ? `<i class="ti ${ic}"></i>` : ''}${l}</button>`).join('')}</div>`;
  // ô màu thương hiệu: ghi '@khoá' (không ghi hex) để element theo bộ thương hiệu đang dùng
  const tokRow = (f, cur) => { const B = brand(); return `<div class="eltok">${BRAND.map(([k, l]) => `<button data-elt="${f}" data-v="@${k}" class="${cur === '@' + k ? 'on' : ''}" title="${l} (thương hiệu)"><i style="background:${esc(hex(B[k], '#888'))}"></i>${l}</button>`).join('')}</div>`; }; // design-token-ok: ô màu thương hiệu (màu của video)
  const secs = v => `${r2(+v)}s`;
  const SHOW = { ls: v => `${v}px`, w: v => (+v ? `${v}px` : 'Tự co'), lh: v => `${v}×`, count: v => (+v ? secs(v) : 'Tắt'), r: v => `${v}px`, border_w: v => `${v}px`, ox: v => `${v}%`, oy: v => `${v}%`, anim_delay: secs, sw: v => `${v}`, size: v => `${v}px` };

  // S39 M256: bóng chữ (L.shadow của engine/vertical.js textLine): hai kiểu dựng sẵn, bóng riêng (từ rã element riêng) giữ nguyên
  const SHADOWS = { drop: { x: 3, y: 4, blur: 0, color: 'rgba(0,0,0,.55)' }, glow: [{ x: 0, y: 0, blur: 8, color: '@accent' }, { x: 0, y: 0, blur: 24, color: '@accent' }] }; // design-token-ok: bóng chữ trong video (dữ liệu render), không phải màu giao diện
  const shadowKind = sh => (!sh ? '' : JSON.stringify(sh) === JSON.stringify(SHADOWS.drop) ? 'drop' : JSON.stringify(sh) === JSON.stringify(SHADOWS.glow) ? 'glow' : 'own');
  const isLine = c => c?.kind === 'line';
  const isPhoto = c => c?.kind === 'scene' && c.obj.type === 'photo';
  const isIcon = c => c?.kind === 'scene' && c.obj.type === 'icon';

  // ---------- Hộp chữ (dòng chữ) ----------
  function lineTab(o) {
    const w = +o.w > 0 ? Math.round(+o.w) : 0, cnt = o.count === true ? 1 : +o.count > 0 ? +o.count : 0;
    const h = sect('Hộp chữ', `${rng('w', w, 0, Math.round(S.DW || 720), 2, 'Rộng hộp', SHOW.w)}
      <span class="lbl">Căn chữ</span>${seg('align', o.align || 'center', [['left', 'Trái', 'ti-align-left'], ['center', 'Giữa', 'ti-align-center'], ['right', 'Phải', 'ti-align-right']])}
      ${rng('lh', +o.lh || 1.05, .7, 2.5, .05, 'Giãn dòng', SHOW.lh)}
      ${rng('ls', Number.isFinite(+o.ls) ? +o.ls : 0, -10, 40, 1, 'Giãn chữ', SHOW.ls)}
      <span class="lbl">Bóng chữ</span>${seg('tshadow', shadowKind(o.shadow), [['', 'Tắt'], ['drop', 'Đổ bóng'], ['glow', 'Phát sáng'], ...(shadowKind(o.shadow) === 'own' ? [['own', 'Riêng']] : [])])}
      <div class="help">Có rộng hộp thì chữ tự xuống dòng. ${S.tip('Enter ở ô Nội dung là xuống dòng. X là mép trái (căn trái), tâm (giữa) hoặc mép phải (căn phải).')}</div>`, 'ti-text-wrap') +
      sect('Màu và font thương hiệu', `${tokRow('color', o.color)}<span class="lbl">Font</span>${seg('font', o.font === '@font' || o.font === '@disp' ? o.font : '', [['@disp', 'Tiêu đề'], ['@font', 'Nội dung']])}
      <div class="help">Gắn với bộ thương hiệu: đổi màu, font của bộ là chữ đổi theo.</div>`, 'ti-palette') +
      sect('Đếm số', `${rng('count', cnt, 0, 5, .1, 'Thời gian đếm', SHOW.count)}<div class="help">Số đầu tiên trong chữ đếm từ 0 lên, giữ chữ quanh số (75 m², 2,5 tỷ).</div>`, 'ti-number');
    return ['elbox', 'Hộp chữ', `<div id="elpanel">${h}</div>`];
  }

  // ---------- Thẻ ảnh ----------
  function photoTab(o) {
    const card = o.mode === 'card', c = o.card || {}, bw = o.border_w ?? 3;
    let h = sect('Kiểu', seg('mode', card ? 'card' : 'full', [['full', 'Toàn màn', 'ti-maximize'], ['card', 'Thẻ', 'ti-photo']]), 'ti-layout');
    if (card) h += sect('Khung thẻ', `${rng('r', c.r ?? 22, 0, 400, 1, 'Bo góc', SHOW.r)}${rng('border_w', bw, 0, 40, 1, 'Viền', SHOW.border_w)}
      <div class="row"><input type="color" data-elc="border_color" value="${hex(o.border_color, WHITE)}" aria-label="Màu viền"></div>${tokRow('border_color', o.border_color)}
      <label class="check"><input type="checkbox" data-elk="shadow" ${o.shadow === false ? '' : 'checked'}> Bóng đổ</label>
      <div class="help">Kéo tay nắm cạnh trên khung để đổi riêng rộng / cao.</div>`, 'ti-border-radius'); // design-token-ok: viền trắng mặc định của thẻ ảnh (màu video)
    h += sect('Khung cắt', `${seg('fit', o.fit === 'contain' ? 'contain' : 'cover', [['cover', 'Lấp đầy', 'ti-arrows-maximize'], ['contain', 'Vừa khung', 'ti-box-padding']])}
      ${rng('ox', o.ox ?? 50, 0, 100, 1, 'Tâm X', SHOW.ox)}${rng('oy', o.oy ?? 45, 0, 100, 1, 'Tâm Y', SHOW.oy)}`, 'ti-crop');
    h += sect('Vào', rng('anim_delay', +o.anim_delay || 0, 0, 5, .05, 'Trễ vào', SHOW.anim_delay), 'ti-clock-play');
    return ['elphoto', 'Thẻ ảnh', `<div id="elpanel">${h}</div>`];
  }

  // ---------- Icon đơn ----------
  const sets = () => engine()?.ICONSET?.list() || [];
  const ico = (name, px, color = 'currentColor') => { try { return engine()?.ICONSET?.svg(name, px, color) || ''; } catch { return ''; } };
  // S35 M241: mỗi tên một lần, chia nhóm chức năng (engine ICONSET.groups); nút sáng khi o.icon cùng tên ('re:phone', 'pod:phone', 'phone')
  const grid = (attr, cur) => {
    const E = engine()?.ICONSET, gs = E?.groups ? E.groups(sets()) : [], cn = String(cur || '').replace(/^[a-z][a-z0-9_-]*:/, '');
    return gs.map(g => `<span class="lbl">${esc(g.title)}</span><div class="elico">${g.items.map(it =>
      `<button ${attr}="${esc(it.value)}" class="${cn === it.name ? 'on' : ''}" title="${esc(it.name)}">${ico(it.value, 26)}<small>${esc(it.name)}</small></button>`).join('')}</div>`).join('')
      || '<div class="help">Khung xem trước chưa tải xong bộ icon. Đợi một chút rồi mở lại.</div>';
  };
  function iconTab(o) {
    let h = sect('Icon', grid('data-elic', o.icon || ''), 'ti-icons') +
      sect('Màu và nét', `<div class="row"><input type="color" data-elc="color" value="${hex(o.color, WHITE)}" aria-label="Màu icon"></div>${tokRow('color', o.color)}
        ${rng('sw', o.sw ?? 1.6, .5, 4, .1, 'Độ dày nét', SHOW.sw)}`, 'ti-palette'); // design-token-ok: màu icon mặc định (màu video)
    if (S.animPick) h += S.animPick(o, { def: 'pop' });
    return ['elicon', 'Icon', `<div id="elpanel">${h}</div>`];
  }
  S.addInspectorTab(c => (isLine(c) ? lineTab(c.obj) : isPhoto(c) ? photoTab(c.obj) : isIcon(c) ? iconTab(c.obj) : null));

  function addIcon(name) {
    const DW = S.DW, DH = S.DH, D = S.TL.duration || 0, T = S.T;
    let t1 = Math.min(D, T + 3), t0 = T;
    if (t1 - t0 < .5) t0 = Math.max(0, t1 - 3);
    S.pushUndo();
    const s = { type: 'icon', icon: name, t0: r2(t0), t1: r2(t1), added: true, x: Math.round(DW / 2), y: Math.round(DH / 2), size: Math.round(Math.min(DW, DH) * .17), color: '@accent', anim: 'pop' };
    S.TL.scenes.push(s); S.changed();
    if (S.T < s.t0 + .3) S.setTime(Math.min(s.t1 - .05, s.t0 + .3));
    S.select(S.compOf(s));
    S.toast('Đã thêm icon — kéo để dời, tay nắm góc để phóng');
  }
  S.addIcon = addIcon;
  S.addPanel('icons', 'ti-icons', 'Icon', () => {
    $('#libbody').innerHTML = `<div class="help">Bấm để chèn icon vào giữa khung tại playhead (3 giây). Màu theo thương hiệu.</div><div id="elpanel">${grid('data-eladd', '')}</div>`;
  }, { step: 'build', level: 'basic' });

  // ---------- ghi trường ----------
  const cur = () => { const c = S.sel; return isLine(c) || isPhoto(c) || isIcon(c) ? c : null; };
  // key = gộp một bước hoàn tác cho cả lần kéo thanh trượt (touch → pushUndo(cid + key)); bấm nút thì mỗi lần một bước
  const set = (f, fn, key) => { const c = cur(); if (!c) return; S.touch(c.obj, key || ''); fn(c.obj); S.changed(!key); };
  const num = (o, f, v, keep0) => { if (v > 0 || (keep0 && v === 0)) o[f] = v; else delete o[f]; };
  document.addEventListener('click', e => {
    let b;
    if ((b = e.target.closest('#libbody [data-eladd]'))) return addIcon(b.dataset.eladd);
    if (!e.target.closest('#elpanel')) return;
    if ((b = e.target.closest('[data-els]'))) {
      const f = b.dataset.els, v = b.dataset.v;
      return set(f, o => {
        if (f === 'align') { if (v === 'center') delete o.align; else o.align = v; }
        else if (f === 'font') { if (o.font === v) delete o.font; else o.font = v; }
        else if (f === 'mode') {
          o.mode = v;
          if (v === 'card' && !o.card && window.StageCore) o.card = StageCore.cardOf(o, S.DW > S.DH);
        } else if (f === 'fit') { if (v === 'cover') delete o.fit; else o.fit = v; }
        else if (f === 'tshadow') { if (!v) delete o.shadow; else if (SHADOWS[v]) o.shadow = structuredClone(SHADOWS[v]); }
      });
    }
    if ((b = e.target.closest('[data-elt]'))) { const f = b.dataset.elt, v = b.dataset.v; return set(f, o => { if (o[f] === v) delete o[f]; else o[f] = v; if (f === 'border_color' && o.border_w == null) o.border_w = 3; }); }
    if ((b = e.target.closest('[data-elic]'))) return set('icon', o => { o.icon = b.dataset.elic; });
  });
  document.addEventListener('input', e => {
    const t = e.target; if (!t.closest?.('#elpanel')) return;
    if (t.dataset.elr) {
      const f = t.dataset.elr, v = +t.value, lab = t.parentElement.querySelector(`[data-elv="${f}"]`);
      if (lab) lab.textContent = (SHOW[f] || String)(v);
      return set(f, o => {
        if (f === 'r') o.card = { ...(o.card || StageCore.cardOf(o, S.DW > S.DH) || {}), r: v };
        else if (f === 'lh') { if (Math.abs(v - 1.05) < .001) delete o.lh; else o.lh = v; }
        else if (f === 'ls') { if (v === 0) delete o.ls; else o.ls = v; }
        else if (f === 'ox' || f === 'oy' || f === 'border_w' || f === 'sw') o[f] = v;
        else num(o, f, v);
      }, 'el' + f);
    }
    if (t.dataset.elc) { const f = t.dataset.elc; return set(f, o => { o[f] = t.value; if (f === 'border_color' && o.border_w == null) o.border_w = 3; }, 'elc' + f); }
  });
  document.addEventListener('change', e => {
    const t = e.target; if (!t.closest?.('#elpanel') || !t.dataset.elk) return;
    set(t.dataset.elk, o => { if (t.checked) delete o.shadow; else o.shadow = false; });
  });

  const st = document.createElement('style');
  st.textContent = `
#elpanel .elseg { display:grid; grid-template-columns:repeat(auto-fit,minmax(0,1fr)); gap:var(--space-1); margin-bottom:var(--space-2); }
#elpanel .elseg button { gap:var(--space-050); font-size:var(--text-xs); padding:var(--space-1) var(--space-050); }
#elpanel .elseg button.on, #elpanel .eltok button.on, .elico button.on { background:rgb(var(--color-accent-soft) / .24); border-color:rgb(var(--color-accent-text) / .5); color:rgb(var(--color-fg)); }
#elpanel .eltok { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:var(--space-1); margin:var(--space-1) 0 var(--space-2); }
#elpanel .eltok button { flex-direction:column; gap:var(--space-050); padding:var(--space-1) 0; font-size:var(--text-2xs); min-width:0; }
#elpanel .eltok i { width:18px; height:18px; border-radius:var(--radius-control); border:1px solid rgb(var(--color-border)); }
#elpanel input[type=color] { width:44px; height:var(--h-md); padding:var(--space-050); }
.elico { display:grid; grid-template-columns:repeat(auto-fill,minmax(56px,1fr)); gap:var(--space-1); margin:var(--space-1) 0 var(--space-2); }
.elico button { flex-direction:column; gap:var(--space-050); padding:var(--space-2) var(--space-050); font-size:var(--text-2xs); color:rgb(var(--color-fg-muted)); min-width:0; }
.elico button small { max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.elico svg { width:26px; height:26px; }`;
  document.head.appendChild(st);
})();
