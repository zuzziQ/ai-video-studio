// Style Lab: "Neon hồng review AI" (clone từ video mw925p6l_snaptik.vn_7654196280331144455.mp4) — 2026-11-09. Spec: references/user/u_neon_hong_review_ai.md
// Pack "u_neon_hong_review_ai" — review công nghệ neon hồng kiểu nữ creator: tiêu đề nghiêng đậm glow hồng 2 tầng,
// chữ cong neon, nhãn hộp nâu sẫm, overlay camcorder VHS (CAM/SP + timecode amber), so sánh Trước/Sau 2 cột,
// chuyển cảnh xé giấy đen trắng, outro Follow sparkle. Phụ đề giữa-dưới chữ nghiêng đậm viền hồng, từ hl hồng viền trắng.
(() => {
  const P = 'u_neon_hong_review_ai';
  const DISP = "'Nunito','Be Vietnam Pro',system-ui,sans-serif";
  const SCRIPT = "'Pacifico','Nunito',cursive";
  const MONO = "'Courier New',monospace";
  const pal = () => {
    const b = BR() || {};
    return {
      pink: b.accent && b.accent !== '#FFD84A' ? b.accent : '#FF4FD8',
      purple: '#B14CFF', cyan: '#22E6FF', amber: '#FFC14A',
      ink: '#FFF6FB', box: '#2E0F1E', edge: '#30101F',
      font: b.font && b.font !== 'var(--sans)' ? b.font : DISP,
    };
  };
  const neon = (c, k = 1) => `0 0 ${Math.round(6 * k)}px ${c},0 0 ${Math.round(16 * k)}px ${c},0 0 ${Math.round(34 * k)}px ${c}`;
  const life = (s, t, a = .25, b = .3) => fadeIO(t, s.t0, s.keep ? null : s.t1, a, b);

  const M = {
    // Lớp màu toàn video: grade ấm rực hơn + vignette nâu + 2 quầng neon hồng/tím thở nhẹ ở góc trên.
    [`${P}_glow`](s, t, lt) {
      const a = s.amount ?? 1, pl = .5 + .5 * Math.sin(t * 1.6);
      return {
        back: `<div class="full"${cidOf(s)}>${arollImg(t, 'saturate(1.14) contrast(1.05) brightness(1.02)')}</div>`,
        front: `<div class="full" style="pointer-events:none">
          <div class="full" style="background:radial-gradient(ellipse 80% 58% at 50% 45%,rgba(0,0,0,0) 55%,rgba(24,7,18,${(.4 * a).toFixed(2)}) 100%)"></div>
          <div class="full" style="background:radial-gradient(ellipse 50% 32% at 10% 4%,rgba(255,79,216,${(.1 + .05 * pl).toFixed(3)}),rgba(0,0,0,0) 70%),radial-gradient(ellipse 50% 30% at 92% 8%,rgba(177,76,255,${(.09 + .04 * pl).toFixed(3)}),rgba(0,0,0,0) 70%);mix-blend-mode:screen"></div></div>`,
      };
    },

    // Tiêu đề neon 2 tầng: dòng nhỏ trắng trượt xuống + dòng to nghiêng -2° pop outBack, quầng hồng nhấp nháy.
    [`${P}_title`](s, t, lt) {
      const [W, H] = DIMS(), p = pal(), o = life(s, t, .2, .3);
      const x = s.x ?? W / 2, y = s.y ?? (VERT() ? 225 : 150), size = s.size || (VERT() ? 78 : 86);
      const col = s.color || p.pink;
      const k1 = E.outCubic(prog(lt, 0, .4)), k2 = E.outBack(prog(lt, .15, .5));
      const pl = .75 + .25 * Math.sin(t * 5.2);
      return { front: `<div class="abs"${cidOf(s)} style="left:${x}px;top:${y}px;transform:translate(-50%,-50%);text-align:center;opacity:${o.toFixed(3)};white-space:nowrap">
        ${s.kicker ? `<div style="font:italic 800 ${Math.round(size * .42)}px ${p.font};color:#fff;text-shadow:${strokeShadow(3, p.edge)},0 0 14px rgba(255,79,216,.5);transform:translateY(${((1 - k1) * -18).toFixed(1)}px);opacity:${k1.toFixed(3)}">${esc(s.kicker)}</div>` : ''}
        <div style="font:italic 900 ${size}px/1.08 ${p.font};color:#fff;letter-spacing:.01em;text-shadow:${strokeShadow(4, p.edge)},${neon(col, pl)};transform:scale(${k2.toFixed(3)}) rotate(-2deg)">${esc(s.title || 'Edit Video')}</div></div>` };
    },

    // Chữ cong neon: text theo cung SVG, hồng viền trắng, drop-shadow glow, pop + lắc nhẹ theo t.
    [`${P}_arc`](s, t, lt) {
      const [W, H] = DIMS(), p = pal(), o = life(s, t, .2, .3);
      const x = s.x ?? W / 2, y = s.y ?? (VERT() ? 260 : 130), size = s.size || (VERT() ? 60 : 56);
      const w = s.w || (VERT() ? 660 : 720), h = Math.round(w * .38), col = s.color || p.pink;
      const k = E.outBack(prog(lt, 0, .55)), wob = Math.sin(t * 2.4) * 2.5;
      const aid = 'arcp' + Math.round((s.t0 || 0) * 1000);
      return { front: `<div class="abs"${cidOf(s)} style="left:${x}px;top:${y}px;transform:translate(-50%,-50%) scale(${k.toFixed(3)}) rotate(${wob.toFixed(2)}deg);opacity:${o.toFixed(3)};filter:drop-shadow(0 0 10px ${col}) drop-shadow(0 0 26px ${col})">
        <svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="overflow:visible">
          <path id="${aid}" d="M 24,${h - 26} Q ${w / 2},${(-h * .25).toFixed(0)} ${w - 24},${h - 26}" fill="none"/>
          <text style="font:italic 900 ${size}px ${p.font};fill:${col};stroke:#fff;stroke-width:${Math.max(5, Math.round(size * .14))}px;paint-order:stroke" text-anchor="middle"><textPath href="#${aid}" startOffset="50%">${esc(s.text || 'Công nghệ AI')}</textPath></text>
        </svg></div>` };
    },

    // Nhãn hộp nhỏ nâu sẫm, chữ màu glow, xoay -4°, pop rồi bồng bềnh — chú thích cạnh khuôn mặt.
    [`${P}_label`](s, t, lt) {
      const [W, H] = DIMS(), p = pal(), o = life(s, t, .15, .25);
      const x = s.x ?? (VERT() ? 150 : 200), y = s.y ?? (VERT() ? 350 : 200), size = s.size || (VERT() ? 30 : 28);
      const col = s.color || p.pink;
      const k = E.outBack(prog(lt, 0, .4)), by = Math.sin(t * 2.6 + 1) * 4;
      return { front: `<div class="abs"${cidOf(s)} style="left:${x}px;top:${y}px;transform:translate(-50%,-50%) scale(${k.toFixed(3)}) rotate(-4deg) translateY(${by.toFixed(1)}px);opacity:${o.toFixed(3)};background:${p.box};padding:10px 22px;border-radius:14px;font:italic 800 ${size}px ${p.font};color:${col};text-shadow:0 0 12px ${col};box-shadow:0 0 22px rgba(255,79,216,.35),0 6px 18px rgba(0,0,0,.45);white-space:nowrap">${esc(s.text || 'Original')}</div>` };
    },

    // Overlay camcorder VHS: 4 góc ngoặc trắng, CAM + chấm REC nháy, SP ▶ + timecode đếm theo lt,
    // ngày và giờ amber kiểu máy quay cũ, scanline mờ toàn khung.
    [`${P}_cam`](s, t, lt) {
      const [W, H] = DIMS(), p = pal(), o = life(s, t, .2, .25);
      const m = VERT() ? 28 : 34, cs = VERT() ? 46 : 54, a = s.color || p.amber;
      const f = `700 ${VERT() ? 26 : 24}px ${MONO}`, gl = `0 0 10px rgba(255,170,60,.9),0 1px 2px rgba(0,0,0,.6)`;
      const mn = Math.floor(Math.max(0, lt) / 60), sx = String(Math.floor(Math.max(0, lt) % 60)).padStart(2, '0');
      const rec = Math.floor(t * 1.6) % 2 === 0;
      const bw = `3px solid rgba(255,255,255,.85)`;
      const cor = st => `<div class="abs" style="width:${cs}px;height:${cs}px;${st}"></div>`;
      return { front: `<div class="full"${cidOf(s)} style="pointer-events:none;opacity:${o.toFixed(3)}">
        <div class="full" style="background:repeating-linear-gradient(0deg,rgba(0,0,0,.07) 0 2px,rgba(0,0,0,0) 2px 5px);opacity:.55"></div>
        ${cor(`left:${m}px;top:${m}px;border-left:${bw};border-top:${bw}`)}
        ${cor(`right:${m}px;top:${m}px;border-right:${bw};border-top:${bw}`)}
        ${cor(`left:${m}px;bottom:${m}px;border-left:${bw};border-bottom:${bw}`)}
        ${cor(`right:${m}px;bottom:${m}px;border-right:${bw};border-bottom:${bw}`)}
        <div class="abs" style="left:${m + 18}px;top:${m + 14}px;font:${f};color:${a};text-shadow:${gl}">CAM <span style="color:#FF3B3B;opacity:${rec ? 1 : .15}">●</span></div>
        <div class="abs" style="right:${m + 18}px;top:${m + 14}px;font:${f};color:${a};text-shadow:${gl};text-align:right">SP ▶<br>-00:0${mn}:${sx}</div>
        <div class="abs" style="left:${m + 18}px;bottom:${m + 14}px;font:${f};color:${a};text-shadow:${gl}">${esc(s.date || 'FEB 02 2026')}</div>
        <div class="abs" style="right:${m + 18}px;bottom:${m + 14}px;font:${f};color:${a};text-shadow:${gl}">${esc(s.clock || 'PM 08:12')}</div></div>` };
    },

    // So sánh Trước/Sau: 2 cột cùng footage (crop giữa), trái đen trắng + nhãn amber, phải rực màu + nhãn hồng,
    // vạch trắng glow mọc từ trên xuống. cover:true — tự vẽ toàn khung.
    [`${P}_split`](s, t, lt) {
      const [W, H] = DIMS(), p = pal(), o = life(s, t, .2, .25);
      const k = E.outBack(prog(lt, .15, .45)), k2 = E.outBack(prog(lt, .3, .45)), gk = E.outCubic(prog(lt, 0, .4));
      const half = (x0, fl) => `<div class="abs" style="left:${x0}px;top:0;width:${W / 2}px;height:${H}px;overflow:hidden"><div class="abs" style="left:${-W / 4}px;top:0;width:${W}px;height:${H}px">${arollImg(t, fl)}</div></div>`;
      const pill = (x, txt, col, kk) => `<div class="abs" style="left:${x}px;top:${Math.round(H * .12)}px;transform:translate(-50%,-50%) scale(${kk.toFixed(3)}) rotate(-3deg);background:${p.box};padding:8px 20px;border-radius:12px;font:italic 800 ${VERT() ? 30 : 28}px ${p.font};color:${col};text-shadow:0 0 12px ${col};box-shadow:0 4px 18px rgba(0,0,0,.5)">${esc(txt)}</div>`;
      return {
        back: `<div class="full"${cidOf(s)}>${half(0, 'grayscale(1) contrast(1.08)')}${half(W / 2, 'saturate(1.25) contrast(1.08)')}</div>`,
        front: `<div class="abs" style="left:${W / 2 - 2}px;top:0;width:4px;height:${H}px;background:#fff;box-shadow:0 0 14px ${p.pink};transform:scaleY(${gk.toFixed(3)});transform-origin:50% 0;opacity:${o.toFixed(3)}"></div>
          <div class="full" style="pointer-events:none;opacity:${o.toFixed(3)}">${pill(W * .25, s.left || 'Trước', p.amber, k)}${pill(W * .75, s.right || 'Sau', p.pink, k2)}</div>`,
        cover: true,
      };
    },

    // Chuyển cảnh xé giấy: khung đóng băng đen trắng (tại t0) với mép răng cưa + viền giấy trắng quét sang trái lộ cảnh mới.
    [`${P}_rip`](s, t, lt) {
      const [W, H] = DIMS();
      const dur = Math.max(.3, s.t1 - s.t0), k = E.inOutSine(clamp(lt / dur));
      const sd = (s.seed ?? 5) | 0, ex = lerp(W * 1.3, -W * .35, k);
      const N = 9, pts = [], pts2 = [];
      for (let i = 0; i <= N; i++) {
        const y = (i / N * 100).toFixed(1), jx = (rnd(sd * 13 + i) - .5) * 90 + (i % 2 ? 34 : -26);
        pts.push(`${(ex + jx).toFixed(0)}px ${y}%`); pts2.push(`${(ex + jx + 18).toFixed(0)}px ${y}%`);
      }
      return { front: `<div class="full"${cidOf(s)} style="pointer-events:none">
        <div class="full" style="clip-path:polygon(0% 0%,${pts2.join(',')},0% 100%);background:#F2ECE4"></div>
        <div class="full" style="clip-path:polygon(0% 0%,${pts.join(',')},0% 100%)">${arollImg(s.t0 + .03, 'grayscale(1) contrast(1.15) brightness(1.06)')}</div></div>` };
    },

    // Outro Follow: wash tối phía dưới, "Follow" script hồng, tên kênh neon trắng pop, pill handle cyan, 2 sparkle bồng bềnh.
    [`${P}_outro`](s, t, lt) {
      const [W, H] = DIMS(), p = pal(), o = life(s, t, .35, .3), b = BR() || {};
      const x = s.x ?? W / 2, y = s.y ?? (VERT() ? 880 : H - 170), size = s.size || (VERT() ? 56 : 60);
      const k1 = E.outCubic(prog(lt, .1, .5)), k2 = E.outBack(prog(lt, .3, .55)), k3 = E.outCubic(prog(lt, .7, .5));
      const name = s.name || b.name || 'Kênh của bạn', handle = s.handle || b.handle || '';
      const sp = (dx, d) => `<div class="abs" style="left:${x + dx}px;top:${(y - 46 + Math.sin(t * 2 + d) * 10).toFixed(1)}px;font-size:34px;opacity:${(o * .9).toFixed(3)}">✨</div>`;
      return { front: `<div class="full" style="pointer-events:none;background:radial-gradient(ellipse 85% 45% at 50% ${(y / H * 100).toFixed(0)}%,rgba(26,6,20,${(.55 * o).toFixed(2)}),rgba(0,0,0,0) 70%)"></div>
        <div class="abs"${cidOf(s)} style="left:${x}px;top:${y}px;transform:translate(-50%,-50%);text-align:center;opacity:${o.toFixed(3)}">
          <div style="font:400 ${Math.round(size * .62)}px ${SCRIPT};color:${p.pink};text-shadow:0 0 16px ${p.pink};opacity:${k1.toFixed(3)}">${esc(s.cta || 'Follow')}</div>
          <div style="margin-top:6px;font:italic 900 ${size}px/1.1 ${p.font};color:#fff;text-shadow:${strokeShadow(4, p.edge)},${neon(p.pink, 1)};transform:scale(${k2.toFixed(3)});white-space:nowrap">${esc(name)}</div>
          ${handle ? `<div style="display:inline-block;margin-top:14px;background:${p.box};padding:6px 18px;border-radius:999px;font:700 ${Math.round(size * .42)}px ${p.font};color:${p.cyan};text-shadow:0 0 10px ${p.cyan};opacity:${k3.toFixed(3)}">${esc(handle)}</div>` : ''}</div>
        ${sp(-160, 0)}${sp(150, 2)}` };
    },
  };
  Object.assign(MODULES, M);

  // Phụ đề: giữa-dưới, Nunito nghiêng đậm, trắng viền tối + quầng hồng; từ hl hồng viền trắng glow mạnh; từng từ pop outBack theo w.s.
  CAPTION_STYLES[P] = (c, t) => {
    const [W, H] = DIMS(), p = pal(), v = VERT();
    const size = c.size || (v ? 36 : 30), wpx = v ? 620 : 920;
    const x = (c.x ?? W / 2) - wpx / 2, y = c.y ?? (v ? 856 : H - 140);
    const html = c.words.map(w => {
      const k = E.outBack(prog(t, w.s, .26));
      const hl = !!w.hl, col = hl ? (c.hl_color || p.pink) : (c.color || '#FFFFFF');
      const sh = hl ? `${strokeShadow(3, '#FFFFFF')},${neon(p.pink, .9)}` : `${strokeShadow(3, p.edge)},0 0 16px rgba(255,79,216,.5)`;
      return `<span style="display:inline-block;opacity:${k.toFixed(3)};transform:translateY(${((1 - k) * 10).toFixed(1)}px) scale(${(.6 + .4 * k).toFixed(3)});color:${col};text-shadow:${sh}">${esc(w.w)}</span>` + (w.br && v ? '<br>' : ' ');
    }).join('');
    return `<div id="cap"${cidOf(c)} style="top:${(+y).toFixed(1)}px;left:${x.toFixed(1)}px;right:auto;width:${wpx}px;text-align:center;font-family:${c.font || p.font};font-style:italic;font-weight:${c.weight || 900};font-size:${size}px;line-height:1.35">${html}</div>`;
  };

  const mk = (type, d, o) => T => ({ type: `${P}_${type}`, t0: T, t1: T + d, ...o });
  PACKS.push({
    id: P, name: 'Neon hồng review AI', icon: '💖',
    desc: 'Review công nghệ kiểu nữ creator: tiêu đề nghiêng đậm neon hồng 2 tầng, chữ cong, nhãn hộp nâu sẫm, overlay camcorder retro, so sánh Trước/Sau, chuyển cảnh xé giấy, outro Follow',
    caption: P,
    items: [
      { type: `${P}_glow`, label: 'Lớp màu + ánh neon (cả video)', make: T => ({ type: `${P}_glow`, t0: 0, t1: Math.max(T + 3, (typeof TL !== 'undefined' && TL && TL.duration) || T + 10) }) },
      { type: `${P}_title`, label: 'Tiêu đề neon 2 tầng', make: mk('title', 2.5, { kicker: 'Xu hướng', title: 'Edit Video' }) },
      { type: `${P}_arc`, label: 'Chữ cong neon', make: mk('arc', 2.5, { text: 'Công nghệ AI' }) },
      { type: `${P}_label`, label: 'Nhãn hộp nhỏ', make: mk('label', 2.5, { text: 'Mẹo hay' }) },
      { type: `${P}_cam`, label: 'Overlay camcorder retro', make: mk('cam', 3.5, { date: 'FEB 02 2026', clock: 'PM 08:12' }) },
      { type: `${P}_split`, label: 'So sánh Trước / Sau', make: mk('split', 3, { left: 'Trước', right: 'Sau' }) },
      { type: `${P}_rip`, label: 'Chuyển cảnh xé giấy', make: mk('rip', .7, { seed: 5 }) },
      { type: `${P}_outro`, label: 'Outro Follow', make: mk('outro', 3.5, { cta: 'Follow' }) },
    ],
    recipe: ctx => {
      const dur = Math.max(4, ctx.dur || 30), caps = ctx.captions || [], sc = [], fx = [];
      sc.push({ type: `${P}_glow`, t0: 0, t1: dur });
      // Intro: tách title thành kicker nhỏ + 2 từ cuối làm chữ to neon.
      const tw = String(ctx.title || 'Xu hướng Edit Video').trim().split(/\s+/);
      const big = tw.slice(-2).join(' ') || 'Edit Video', kick = tw.slice(0, -2).join(' ') || 'Xu hướng';
      const iEnd = +Math.max(1.2, Math.min(2.5, dur * .3)).toFixed(2);
      sc.push({ type: `${P}_title`, t0: .15, t1: iEnd, kicker: kick, title: big });
      fx.push({ t: .15, type: 'zoom_in' });
      const f1 = findWord(caps, ['ai', 'công nghệ', 'tool', 'ứng dụng', 'app', 'phần mềm'], iEnd + .5);
      const arcT = Math.min(dur - 3, f1 ?? dur * .2);
      if (arcT > 1.5) sc.push({ type: `${P}_arc`, t0: +arcT.toFixed(2), t1: +(arcT + 2.4).toFixed(2), text: 'Công nghệ AI' });
      const f2 = findWord(caps, ['mới', 'xu hướng', 'trend', 'hay', 'đỉnh', 'thích'], arcT + 3);
      const lbT = Math.min(dur - 3.2, f2 ?? dur * .42);
      if (lbT > arcT + 2.5) sc.push({ type: `${P}_label`, t0: +lbT.toFixed(2), t1: +(lbT + 2.4).toFixed(2), text: 'Xu hướng mới' });
      if (dur > 18) {
        const f3 = findWord(caps, ['quay', 'camera', 'cảnh', 'video'], lbT + 3);
        const camT = Math.min(dur - 5, f3 ?? dur * .52);
        if (camT > lbT + 2) sc.push({ type: `${P}_cam`, t0: +camT.toFixed(2), t1: +(camT + 3.2).toFixed(2) });
      }
      if (dur > 22) {
        const f4 = findWord(caps, ['trước', 'sau', 'so sánh', 'khác', 'thay'], dur * .55);
        const spT = Math.min(dur - 4.5, f4 ?? dur * .68);
        if (spT > 5) { sc.push({ type: `${P}_split`, t0: +spT.toFixed(2), t1: +(spT + 2.8).toFixed(2), left: 'Trước', right: 'Sau' }); fx.push({ t: +spT.toFixed(2), type: 'punch' }); }
      }
      // Xé giấy ở ~1/3 và ~3/4 thời lượng, kèm whip + flash.
      [dur * .33, dur * .74].forEach((T, i) => {
        if (dur > 12 && T > 3 && T < dur - 2.5) {
          sc.push({ type: `${P}_rip`, t0: +T.toFixed(2), t1: +(T + .7).toFixed(2), seed: 3 + i * 7 });
          fx.push({ t: +T.toFixed(2), type: 'whip' }); fx.push({ t: +(T + .4).toFixed(2), type: 'flash' });
        }
      });
      const oT = +Math.min(dur - 1.2, Math.max(iEnd + .3, dur - 3.2)).toFixed(2);
      sc.push({ type: `${P}_outro`, t0: oT, t1: dur, cta: 'Follow' });
      fx.push({ t: oT, type: 'punch' });
      // Nhịp cắt gốc ~16 cut/phút → punch/zoom xen kẽ mỗi 3.6s, tránh trùng các fx đã đặt.
      for (let T = 3.4; T < dur - 3.6; T += 3.6) {
        if (!fx.some(f => Math.abs(f.t - T) < 1.3)) fx.push({ t: +T.toFixed(2), type: Math.round(T) % 2 ? 'punch' : 'zoom_in' });
      }
      return { caption_style: P, music: 'tech', scenes: sc, fx };
    },
  });
})();
