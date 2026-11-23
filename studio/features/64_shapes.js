// Hình khối (S20 M144, mở rộng S35 M242): panel "Hình khối" ở bước Dựng (4 nhóm: Cơ bản · Đường & mũi tên · Khung & nhấn · Nhãn & bong bóng; bấm = chèn cảnh
// `shape` giữa khung tại playhead) và tab inspector "Hình" (loại, màu nền một màu / chuyển màu, viền + kiểu nét + bo góc, số cạnh / cánh / độ lõm, đuôi bong bóng,
// đổ bóng, độ mờ, hoạt ảnh). Nét đứt / huy hiệu / gạch chân là preset (loại + trường). Engine: engine/shape.js. Kéo / tay nắm cạnh / ô Rộng–Cao chạy nhờ
// StageCore.GEO.shape = 'card' (09_stage.core.js). Không có route: mọi thứ nằm trong timeline.json.
(() => {
  const S = Studio, { $, sect } = S;
  const ST_ = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  // đa giác sao n cánh, bán kính trong k: toạ độ cho icon 24×24
  const starPts = (n, k) => Array.from({ length: n * 2 }, (_, i) => { const t = Math.PI * i / n, f = i % 2 ? k : 1; return `${(12 + 9.5 * f * Math.sin(t)).toFixed(1)},${(12 - 9.5 * f * Math.cos(t)).toFixed(1)}`; }).join(' ');
  // [id, nhãn, icon, preset]: preset = loại + trường (không có = chính loại đó). id là khoá của panel / Studio.libDetail "Thay element đang chọn".
  const GROUPS = [
    ['Cơ bản', [
      ['rect', 'Chữ nhật', '<rect x="3" y="6" width="18" height="12"/>'],
      ['rounded', 'Bo góc', '<rect x="3" y="6" width="18" height="12" rx="4"/>'],
      ['pill', 'Viên thuốc', '<rect x="2" y="8" width="20" height="8" rx="4"/>'],
      ['circle', 'Tròn / elip', '<ellipse cx="12" cy="12" rx="9" ry="7"/>'],
      ['triangle', 'Tam giác', '<polygon points="12,4 21.5,19.5 2.5,19.5"/>'],
      ['polygon', 'Đa giác', '<polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5"/>'],
      ['star', 'Sao', `<polygon points="${starPts(5, .5)}"/>`],
      ['badge', 'Huy hiệu', `<polygon points="${starPts(12, .85)}"/>`, { shape: 'star', points: 12, inner: .85 }],
    ]],
    ['Đường & mũi tên', [
      ['line', 'Đường', `<line x1="3" y1="12" x2="21" y2="12" ${ST_} stroke-width="2.4"/>`],
      ['dashed', 'Nét đứt', `<line x1="3" y1="12" x2="21" y2="12" ${ST_} stroke-width="2.4" stroke-dasharray="3.5 3.5"/>`, { shape: 'line', dash: 'dash' }],
      ['arrow', 'Mũi tên', '<line x1="3" y1="12" x2="16" y2="12" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><polygon points="21,12 15,7.5 15,16.5"/>'],
      ['arrow2', 'Mũi tên 2 đầu', '<line x1="8" y1="12" x2="16" y2="12" stroke="currentColor" stroke-width="2.4"/><polygon points="22,12 15,7.5 15,16.5"/><polygon points="2,12 9,7.5 9,16.5"/>'],
      ['divider', 'Vạch chia', `<line x1="2" y1="12" x2="22" y2="12" ${ST_} stroke-width="1.6" stroke-linecap="butt"/>`],
    ]],
    ['Khung & nhấn', [
      ['frame', 'Khung viền', `<rect x="3" y="5" width="18" height="14" rx="1.5" ${ST_}/>`],
      ['corners', 'Góc khung', `<path d="M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4" ${ST_}/>`],
      ['marker', 'Marker', '<polygon points="3,8.5 21,7.5 20.6,16 3,15" opacity=".85"/>'],
      ['underline', 'Gạch chân', `<line x1="4" y1="17" x2="20" y2="17" ${ST_} stroke-width="3.4"/>`, { shape: 'line', stroke_w: 12 }],
      ['circle_mark', 'Vòng khoanh', `<path d="M6 7.5C9 3.5 19 4.5 20.5 11c1.4 6.5-9 9.5-14.5 5.5C2 13 4.5 7 13 6.5" ${ST_}/>`],
    ]],
    ['Nhãn & bong bóng', [
      ['bubble', 'Bong bóng', '<path d="M5 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-4 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/>'],
      ['tag', 'Tag', '<path fill-rule="evenodd" d="M8 5h12a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H8l-5-7zM9.4 10.4a1.4 1.4 0 1 0 .01 0z"/>'],
    ]],
  ];
  // phẳng [id, nhãn, svg, preset] — Studio.SHAPE_KINDS (libDetail dùng [0] = id, [1] = nhãn, [2] = svg)
  const KINDS = GROUPS.flatMap(g => g[1]);
  const ENT = Object.fromEntries(KINDS.map(k => [k[0], k]));
  const presetOf = id => ENT[id]?.[3] || { shape: id };
  const ANIMS = [['fade', 'Mờ dần', 'ti-brightness-half'], ['pop', 'Bật lên', 'ti-sparkles'], ['wipe', 'Quét', 'ti-arrow-narrow-right']];
  const LINEY = new Set(['line', 'arrow', 'arrow2', 'divider']); // đường mỏng: hộp thấp, không nền
  const OUTL = new Set([...LINEY, 'frame', 'corners', 'circle_mark']); // chỉ có nét, không nền (màu chính = màu nét)
  const DSW = { line: 8, arrow: 8, arrow2: 8, divider: 4, frame: 6, corners: 6, circle_mark: 8 };
  const RADK = new Set(['rounded', 'frame', 'bubble', 'tag']); // loại có Bo góc
  const THIN_H = { line: 32, arrow: 64, arrow2: 64, divider: 24 };
  const r2 = v => Math.round(v * 100) / 100;
  const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : /^#[0-9a-f]{3}$/i.test(v || '') ? '#' + [...v.slice(1)].map(c => c + c).join('') : d);
  const DFILL = '#FFD84A', DSTROKE = '#FFFFFF', DTO = '#FF5A36', DSHADOW = '#000000'; // design-token-ok: màu mặc định của hình trong video (dữ liệu render), không phải màu giao diện
  const brand = () => S.TL?.brand || {};
  const isShape = c => c && c.kind === 'scene' && c.obj.type === 'shape';
  const isGrad = o => !!o.fill && typeof o.fill === 'object';
  // ô đang khớp với hình (tô sáng trong lưới): preset đầu tiên mà mọi trường đều bằng; không có thì chính loại
  const idOf = o => KINDS.find(k => k[3] && Object.entries(k[3]).every(([f, v]) => o[f] === v))?.[0] || (ENT[o.shape || 'rect'] && !ENT[o.shape || 'rect'][3] ? o.shape || 'rect' : 'rect');

  // Hộp mặc định theo loại, giữa khung thiết kế (720×1280 dọc, 1280×720 ngang). Tròn / elip chỉ ép w = h khi chèn mới.
  function dims(kind, id, m) {
    const sq = m * .4;
    const d = { rect: [m * .5, m * .34], rounded: [m * .5, m * .34], pill: [m * .5, m * .16], circle: [sq, sq], triangle: [sq, m * .36], polygon: [sq, sq], star: [sq, sq],
      line: [m * .56, 32], arrow: [m * .56, 64], arrow2: [m * .56, 64], divider: [m * .56, 24], frame: [m * .56, m * .34], corners: [m * .56, m * .34],
      marker: [m * .5, Math.max(40, m * .07)], circle_mark: [m * .5, m * .26], bubble: [m * .5, m * .28], tag: [m * .4, Math.max(64, m * .12)] }[kind];
    return id === 'underline' ? [d[0], 24] : d;
  }
  function make(id) {
    const pre = presetOf(id), kind = pre.shape;
    const DW = S.DW, DH = S.DH, m = Math.min(DW, DH);
    const [w, h] = dims(kind, id, m);
    const D = S.TL.duration || 0, T = S.T;
    let t1 = Math.min(D, T + 3), t0 = T;
    if (t1 - t0 < .5) t0 = Math.max(0, t1 - 3);
    const s = { type: 'shape', t0: r2(t0), t1: r2(t1), added: true,
      card: { x: Math.round((DW - w) / 2), y: Math.round((DH - h) / 2), w: Math.round(w), h: Math.round(h) }, opacity: 1, anim: 'fade', ...pre };
    if (OUTL.has(kind)) Object.assign(s, { stroke: hex(brand().accent, DSTROKE), stroke_w: pre.stroke_w ?? DSW[kind] });
    else Object.assign(s, { fill: hex(brand().accent, DFILL), stroke: DSTROKE, stroke_w: 0 }, kind === 'rounded' ? { radius: 32 } : {});
    if (kind === 'marker') s.opacity = .85;
    return s;
  }
  function add(id) {
    S.pushUndo();
    const s = make(ENT[id] ? id : 'rect');
    S.TL.scenes.push(s); S.changed();
    if (S.T < s.t0 + .4) S.setTime(Math.min(s.t1 - .05, s.t0 + .4)); // qua lúc hoạt ảnh vào để thấy hình ngay
    S.select(S.compOf(s));
    S.toast('Đã thêm hình — kéo trên khung để dời, tay nắm cạnh để giãn');
  }

  const cell = (attr, k, on = false) => `<button ${attr}="${k[0]}" class="${on ? 'on' : ''}" title="${k[1]}"><svg viewBox="0 0 24 24">${k[2]}</svg><small>${k[1]}</small></button>`;
  const grid = (attr, cur) => GROUPS.map(([t, ks]) => `<div class="shgrp">${t}</div><div class="shgrid">${ks.map(k => cell(attr, k, k[0] === cur)).join('')}</div>`).join('');
  function panel() {
    $('#libbody').innerHTML = `<div class="help">Bấm để xem chi tiết, bấm đúp để chèn tại playhead. ${Studio.tip('Bấm đúp hoặc nút Thêm tại playhead chèn hình vào giữa khung tại playhead (3 giây). Kéo trên preview để dời, tay nắm cạnh để giãn; màu, viền, đổ bóng, hoạt ảnh ở tab Hình bên phải.')}</div>${grid('data-shadd')}`;
  }
  S.addPanel('shapes', 'ti-shape', 'Hình khối', panel, { step: 'build', level: 'basic' });

  const UNIT = { opacity: '%', inner: '%', tail_at: '%', 'fill.angle': '°', sides: '', points: '' }, SCALE = { opacity: 100, inner: 100, tail_at: 100 };
  const unit = f => (f in UNIT ? UNIT[f] : 'px');
  const setPath = (o, path, v) => { const a = path.split('.'); let t = o; for (const k of a.slice(0, -1)) { if (!t[k] || typeof t[k] !== 'object') t[k] = {}; t = t[k]; } t[a[a.length - 1]] = v; };
  const rng = (f, v, a, b, st, l) => `<div class="slrow"><span>${l}</span><input type="range" data-shr="${f}" min="${a}" max="${b}" step="${st}" value="${v}"><b data-shv="${f}">${v}${unit(f)}</b></div>`;
  const seg = (attr, items, cur) => `<div class="seg3">${items.map(([v, l]) => `<button ${attr}="${v}" class="${cur === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  function tab(c) {
    if (!isShape(c)) return null;
    const o = c.obj, kind = o.shape || 'rect', outl = OUTL.has(kind), sw = o.stroke_w ?? (DSW[kind] ?? 0), grad = isGrad(o);
    const br = brand(), sws = [...new Set([br.primary, br.accent, br.dark, br.light].map(v => hex(v, '')).filter(Boolean))];
    const swatch = f => (sws.length ? `<div class="shsw">${sws.map(v => `<button data-shsw="${f}" data-v="${v}" title="Màu thương hiệu ${v}" style="background:${v}"></button>`).join('')}</div>` : ''); // design-token-ok: ô màu thương hiệu (màu của video)
    let h = sect('Loại hình', grid('data-shk', idOf(o)), 'ti-shape');
    if (!outl) {
      const g = grad ? o.fill : null;
      h += sect('Màu nền', seg('data-shfm', [['solid', 'Một màu'], ['grad', 'Chuyển màu']], grad ? 'grad' : 'solid') + (grad
        ? `<div class="row"><input type="color" data-shgc="from" value="${hex(g.from, DFILL)}" title="Màu đầu"><input type="color" data-shgc="to" value="${hex(g.to, DTO)}" title="Màu cuối"></div>${rng('fill.angle', Math.round(g.angle ?? 90), 0, 360, 1, 'Góc')}`
        : `<div class="row"><input type="color" data-shc="fill" value="${hex(o.fill, DFILL)}" ${o.fill === 'none' ? 'disabled' : ''}>
      <label class="check"><input type="checkbox" data-shnofill ${o.fill === 'none' ? 'checked' : ''}> Không nền</label></div>${swatch('fill')}`), 'ti-palette');
    }
    h += sect(outl ? 'Nét' : 'Viền', `<div class="row"><input type="color" data-shc="stroke" value="${hex(o.stroke, DSTROKE)}"></div>${swatch('stroke')}
      ${rng('stroke_w', sw, outl ? 1 : 0, 60, 1, 'Độ dày')}${seg('data-shd', [['solid', 'Liền'], ['dash', 'Đứt'], ['dot', 'Chấm']], o.dash || 'solid')}
      ${RADK.has(kind) ? rng('radius', o.radius ?? (kind === 'frame' ? 0 : kind === 'tag' ? 12 : kind === 'bubble' ? 28 : 32), 0, 300, 1, 'Bo góc') : ''}
      ${kind === 'polygon' ? rng('sides', o.sides ?? 6, 3, 12, 1, 'Số cạnh') : ''}${kind === 'star' ? rng('points', o.points ?? 5, 4, 12, 1, 'Số cánh') + rng('inner', Math.round((o.inner ?? .5) * 100), 20, 90, 1, 'Độ lõm') : ''}
      ${kind === 'bubble' ? `<div class="help">Đuôi</div>${seg('data-sht', [['left', 'Trái'], ['bottom', 'Dưới'], ['right', 'Phải']], o.tail || 'bottom')}${rng('tail_at', Math.round((o.tail_at ?? ((o.tail || 'bottom') === 'bottom' ? .1 : .85)) * 100), 0, 100, 1, 'Vị trí đuôi')}` : ''}`, 'ti-border-outer');
    const shd = o.shadow && typeof o.shadow === 'object' ? o.shadow : null;
    h += sect('Đổ bóng', `<label class="check"><input type="checkbox" data-shshadow ${shd ? 'checked' : ''}> Bật đổ bóng</label>` + (shd
      ? `${rng('shadow.x', shd.x ?? 0, -60, 60, 1, 'Lệch x')}${rng('shadow.y', shd.y ?? 8, -60, 60, 1, 'Lệch y')}${rng('shadow.blur', shd.blur ?? 16, 0, 100, 1, 'Độ mờ')}<div class="row"><input type="color" data-shc="shadow.color" value="${hex(shd.color, DSHADOW)}" title="Màu bóng"></div>` : ''), 'ti-shadow');
    h += sect('Hiển thị', rng('opacity', Math.round((o.opacity ?? (kind === 'marker' ? .85 : 1)) * 100), 0, 100, 1, 'Độ mờ'), 'ti-eye');
    // S28 M205: Vào / Ra / Lặp dùng chung (83_anim.js); fade / pop / wipe giữ hình cũ của engine/shape.js
    if (S.animPick) h += S.animPick(o, { def: 'fade', extra: ANIMS.map(([k, l]) => [k, l]) });
    return ['shape', 'Hình', `<div id="shpanel">${h}</div>`];
  }
  S.addInspectorTab(tab);

  const cur = () => (isShape(S.sel) ? S.sel : null);
  const set = (fn, key) => { const c = cur(); if (!c) return; S.pushUndo(key); fn(c.obj); S.changed(!key); };
  document.addEventListener('click', e => {
    let b;
    if ((b = e.target.closest('#libbody [data-shadd]'))) return add(b.dataset.shadd);
    if (!e.target.closest('#shpanel')) return;
    if ((b = e.target.closest('[data-shk]'))) return set(o => setKind(o, b.dataset.shk));
    if ((b = e.target.closest('[data-shsw]'))) return set(o => { o[b.dataset.shsw] = b.dataset.v; if (b.dataset.shsw === 'stroke' && !OUTL.has(o.shape) && !o.stroke_w) o.stroke_w = 6; });
    if ((b = e.target.closest('[data-shfm]'))) return set(o => { // Một màu <-> Chuyển màu: giữ màu đầu
      const was = isGrad(o);
      if (b.dataset.shfm === 'grad' && !was) { const from = hex(o.fill, DFILL), to = hex(brand().primary, DTO); o.fill = { from, to: to === from ? DSTROKE : to, angle: 90 }; }
      else if (b.dataset.shfm === 'solid' && was) o.fill = hex(o.fill.from, DFILL);
    });
    if ((b = e.target.closest('[data-shd]'))) return set(o => { if (b.dataset.shd === 'solid') delete o.dash; else { o.dash = b.dataset.shd; if (!o.stroke_w) o.stroke_w = 6; } });
    if ((b = e.target.closest('[data-sht]'))) return set(o => { o.tail = b.dataset.sht; });
  });
  // Đổi loại hình, giữ vị trí / màu / thời gian (tab Hình, và "Thay element đang chọn" của chi tiết thư viện, M147). id = khoá của lưới (có preset) hoặc tên loại.
  function setKind(o, id) {
    const pre = presetOf(id), k = pre.shape;
    const prev = ENT[idOf(o)]?.[3]; if (prev) for (const f of Object.keys(prev)) if (f !== 'shape') delete o[f]; // bỏ trường của preset cũ (vd nét đứt → đường liền)
    const wasO = OUTL.has(o.shape || 'rect'), nowO = OUTL.has(k), wasT = LINEY.has(o.shape || 'rect'), nowT = LINEY.has(k);
    o.shape = k;
    if (wasO !== nowO) { // đổi giữa hình kín (có nền) và loại chỉ có nét: giữ màu chính (nền <-> nét)
      const main = wasO ? o.stroke : isGrad(o) ? o.fill.from : o.fill;
      if (nowO) { o.stroke = hex(main, DSTROKE); o.stroke_w = Math.max(o.stroke_w || 0, DSW[k] ?? 6); delete o.fill; }
      else { o.fill = hex(main, DFILL); o.stroke = DSTROKE; o.stroke_w = 0; }
    }
    if (nowO && !o.stroke_w) o.stroke_w = DSW[k] ?? 6;
    if (wasT !== nowT && o.card) { // đường mỏng <-> hộp: đổi cao hộp cho hợp (tròn / elip: vuông khi từ đường sang)
      const w = o.card.w || 300;
      o.card = { ...o.card, h: nowT ? THIN_H[k] : Math.round(w * (k === 'circle' ? 1 : .68)) };
    } else if (nowT && o.card && (k === 'arrow' || k === 'arrow2') && o.card.h < 40) o.card.h = 64;
    if (k === 'rounded' && o.radius == null) o.radius = 32;
    const { shape, ...rest } = pre; Object.assign(o, rest); // trường của preset mới (dash, points…)
    if (id === 'underline' && o.card) o.card = { ...o.card, h: Math.min(o.card.h, 24) };
  }
  S.addShape = add; S.shapeKind = setKind; S.SHAPE_KINDS = KINDS;
  document.addEventListener('input', e => {
    const t = e.target; if (!t.closest?.('#shpanel')) return;
    if (t.dataset.shr) {
      const f = t.dataset.shr, v = +t.value, lab = document.querySelector(`#shpanel [data-shv="${f}"]`);
      if (lab) lab.textContent = v + unit(f);
      return set(o => setPath(o, f, v / (SCALE[f] || 1)), 'sh' + f);
    }
    if (t.dataset.shgc) return set(o => { if (isGrad(o)) o.fill[t.dataset.shgc] = t.value; }, 'shgc' + t.dataset.shgc);
    if (t.dataset.shc) return set(o => { setPath(o, t.dataset.shc, t.value); if (t.dataset.shc === 'stroke' && !OUTL.has(o.shape) && !o.stroke_w) { o.stroke_w = 6; } }, 'shc' + t.dataset.shc);
  });
  document.addEventListener('change', e => {
    const t = e.target; if (!t.closest?.('#shpanel')) return;
    if (t.dataset.shnofill != null) return set(o => { o.fill = t.checked ? 'none' : DFILL; });
    if (t.dataset.shshadow != null) return set(o => { if (t.checked) o.shadow = { x: 0, y: 8, blur: 16, color: DSHADOW }; else delete o.shadow; });
  });

  const st = document.createElement('style');
  st.textContent = `
.shgrp { margin-top:var(--space-2); font-size:var(--text-2xs); font-weight:600; color:rgb(var(--color-fg-muted)); }
.shgrp:first-child { margin-top:0; }
.shgrid { display:grid; grid-template-columns:repeat(auto-fill,minmax(52px,1fr)); gap:var(--space-2); margin-top:var(--space-2); }
.shgrid button { min-width:0; flex-direction:column; gap:var(--space-1); padding:var(--space-2) var(--space-050); font-size:var(--text-2xs); color:rgb(var(--color-fg-muted)); }
.shgrid small { max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.shgrid svg { width:28px; height:28px; fill:currentColor; opacity:.85; }
.shgrid button.on { background:rgb(var(--color-accent-soft) / .24); border-color:rgb(var(--color-accent-text) / .5); color:rgb(var(--color-fg)); }
#libbody .shgrid { grid-template-columns:repeat(auto-fill,minmax(76px,1fr)); }
#libbody .shgrid button { padding:var(--space-3) var(--space-1); }
#libbody .shgrid svg { width:40px; height:40px; }
#shpanel .seg3 { display:grid; grid-template-columns:repeat(auto-fit,minmax(0,1fr)); gap:var(--space-1); }
#shpanel .seg3 button { flex-direction:column; gap:var(--space-050); padding:var(--space-2) var(--space-050); font-size:var(--text-2xs); }
#shpanel .seg3 button.on { background:rgb(var(--color-accent-soft) / .24); border-color:rgb(var(--color-accent-text) / .5); }
#shpanel input[type=color] { width:44px; height:var(--h-md); padding:var(--space-050); }
#shpanel .row { align-items:center; gap:var(--space-2); }
#shpanel .seg3 { margin:var(--space-1) 0; }
#shpanel .shsw { display:flex; gap:var(--space-1); margin:var(--space-1) 0 var(--space-2); }
#shpanel .shsw button { width:22px; height:22px; min-height:0; padding:0; border-radius:var(--radius-control); }`;
  document.head.appendChild(st);
})();
