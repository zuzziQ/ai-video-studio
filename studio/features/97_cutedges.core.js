// S45 M351: lõi thuần mép cắt theo tiếng thật, dùng chung cho mọi đường cắt (ghép take, dựng theo kịch bản, cắt lỗi nói, cắt im
// lặng, Cắt clip, cắt / xoá trong Studio) và cho bước kiểm cắt (scripts/cut_check.mjs). Không DOM, không ffmpeg: đo tiếng ở
// scripts/cut_edges.mjs (Node, cache .studio/cut_edges/). Chạy trong trình duyệt (window.CutEdgesCore) và Node (module.exports).
//
// Phân tích tiếng của một file nguồn: an = { voiced: [[a, b]] giây có tiếng, env: dB nguyên mỗi ENV_STEP s, dur, words? [{w,s,e}] }.
// voicedFromDb / envOf giống hệt 93_scriptcut.core.js (S41 M277, bài học ai-video-studio-089: whisper ghi giờ sớm 0,26–0,7 s, phải
// đối chiếu tiếng thật của chính file) để hai lõi cho cùng kết quả trên cùng dữ liệu.
//
//   snapSpan(span, an, lim, opt): mép rơi giữa tiếng → lùi ≤ BACK về đầu tiếng / tiến ≤ FWD tới cuối tiếng (chừa LEAD / TAIL); tiếng
//     liền kề là chữ bị bỏ, hoặc phía đó là phần cố ý cắt bỏ (lim.gapIn / gapOut), thì cắt ở điểm trũng gần nhất; đuôi / đầu không
//     lời dài hơn MAX_TAIL thì cắt bớt; không lấn lim.lo / lim.hi; mép còn tiếng thì fade FADE s.
//   edgeIssues(span, an): cut_tight (mép cắt ngang tiếng, không ở điểm trũng), tail_extra (đuôi / đầu không lời > MAX_TAIL).
//   snapClips(clips, anOf, trim): áp snapSpan cho track chính (clip có tiếng, tốc độ đều) qua trim(i, 'l' | 'r', d) = trimClip của
//     studio/clips.js để phụ đề / cảnh / nhạc dời theo; hai khúc kề cùng file nối liền nguồn thì không đụng mép nối.
//   snapVo(items, anOf): như trên cho track Voice off ({file, t0, in, out}); dời t0 theo mép vào để lời giữ đúng giờ.
'use strict';
(function (root) {
  const r2 = v => Math.round(v * 100) / 100;
  const K = {
    // giống 93_scriptcut.core.js (S41 M277)
    V_FLOOR: -50, V_RISE: 12, V_JOIN: 0.08, V_MIN: 0.05, ENV_STEP: 0.02,
    LEAD: 0.04, TAIL: 0.06, BACK: 0.3, FWD: 0.6,
    // S45: đuôi / đầu không lời dài hơn MAX_TAIL thì cắt còn KEEP_TAIL / KEEP_HEAD; khúc "có lời" khi tổng tiếng ≥ TALK s
    MAX_TAIL: 0.6, KEEP_TAIL: 0.3, KEEP_HEAD: 0.15, TALK: 0.3,
    // cắt giữa cụm nói liền: điểm trũng trong ± VALLEY s. Mép "sát" khi nằm trong tiếng (cách mép đoạn ≥ TIGHT_IN) và dB tại mép
    // cao hơn điểm trũng quanh đó > TIGHT_DB. SEAM: hai khúc cùng file cách nhau < SEAM s coi là nối liền nguồn (không phải chỗ cắt)
    VALLEY: 0.15, TIGHT_IN: 0.04, TIGHT_DB: 6, FADE: 0.03, DUP: 0.05, MIN_LEN: 0.1, SEAM: 0.02,
    // phía là phần cố ý cắt bỏ (khe giữa hai khúc cùng file): mép chỉ được lấn vào đó tối đa INTO s
    INTO: 0.05,
  };

  /** Dãy dB theo cửa sổ `step` giây → [[a, b]] giây có tiếng: ngưỡng = phân vị 10 % + V_RISE dB (tối thiểu V_FLOOR), gộp khe < V_JOIN, bỏ đoạn < V_MIN. */
  function voicedFromDb(db, step = 0.01) {
    const n = (db || []).length; if (!n) return [];
    const sorted = Float64Array.from(db).sort(), thr = Math.max(sorted[Math.floor(0.1 * (n - 1))] + K.V_RISE, K.V_FLOOR), segs = [];
    for (let i = 0; i < n; i++) {
      if (!(db[i] >= thr)) continue;
      const last = segs[segs.length - 1];
      if (last && i * step - last[1] < K.V_JOIN - 1e-9) last[1] = (i + 1) * step; else segs.push([i * step, (i + 1) * step]);
    }
    return segs.filter(([a, b]) => b - a >= K.V_MIN - 1e-9).map(([a, b]) => [r2(a), r2(b)]);
  }
  /** Dãy dB 10 ms → dB nguyên mỗi ENV_STEP (20 ms). */
  function envOf(db, step = 0.01) {
    const g = Math.max(1, Math.round(K.ENV_STEP / step)), out = [];
    for (let i = 0; i < (db || []).length; i += g) { let t = 0, n = 0; for (let k = i; k < Math.min(db.length, i + g); k++) { t += db[k]; n++; } out.push(Math.max(-100, Math.min(0, Math.round(t / n)))); }
    return out;
  }
  /** Giờ có năng lượng thấp nhất của env trong [a, b] (hoà thì lấy chỗ gần giữa); null khi không có env. */
  function valley(E, a, b) {
    if (!E || !E.length) return null;
    const i0 = Math.max(0, Math.ceil(a / K.ENV_STEP)), i1 = Math.min(E.length - 1, Math.floor(b / K.ENV_STEP)); if (i1 < i0) return null;
    const mid = (a + b) / 2, at = i => (i + 0.5) * K.ENV_STEP;
    let bi = i0; for (let i = i0; i <= i1; i++) if (E[i] < E[bi] || (E[i] === E[bi] && Math.abs(at(i) - mid) < Math.abs(at(bi) - mid))) bi = i;
    return r2(at(bi));
  }
  const dbAt = (E, t) => E[Math.max(0, Math.min(E.length - 1, Math.floor(t / K.ENV_STEP)))];
  /** Điểm trũng v thấp hơn tiếng tại mép t ≥ 3 dB (env phẳng thì không dời mép). */
  const lower = (E, v, t) => Math.abs(v - t) >= 0.01 && dbAt(E, v) <= dbAt(E, t) - 3;
  /** Tổng giây có tiếng của V trong [a, b]. */
  const vsum = (V, a, b) => { let n = 0; for (const [x, y] of V || []) { const o = Math.min(y, b) - Math.max(x, a); if (o > 0) n += o; } return n; };
  /** Đoạn có tiếng chứa t (cách hai mép đoạn > eps), null khi t ở chỗ lặng. */
  const inside = (V, t, eps = 0) => (V || []).find(([a, b]) => a + eps < t && t < b - eps) || null;
  const ok = an => !!(an && Array.isArray(an.voiced));
  /** Chữ whisper cuối kết thúc trước t / chữ đầu bắt đầu sau t (dung sai 0,05 s). */
  const wordBefore = (W, t) => { let r = null; for (const w of W || []) { if (+w.e <= t + 0.05) r = w; else break; } return r; };
  const wordAfter = (W, t) => (W || []).find(w => +w.s >= t - 0.05) || null;

  /**
   * Nới / sửa mép khúc [span.in, span.out] (giây của file nguồn). → { in, out, fi, fo, fix } với fix ⊂ 'in_back' | 'in_valley' |
   * 'out_fwd' | 'out_valley' | 'head_trim' | 'tail_trim'. lim = { lo, hi, gapIn, gapOut }; opt.trim = false: giữ đuôi / đầu không lời.
   */
  function snapSpan(span, an, lim = {}, opt = {}) {
    const a0 = +span.in, b0 = +span.out, res = { in: a0, out: b0, fi: 0, fo: 0, fix: [] };
    if (!ok(an) || !(b0 > a0)) return res;
    const V = an.voiced, E = an.env, W = Array.isArray(an.words) && an.words.length ? an.words : null, dur = +an.dur > 0 ? +an.dur : Infinity;
    const lo = Math.max(0, lim.lo != null ? +lim.lo : 0), hi = Math.min(dur, lim.hi != null ? +lim.hi : Infinity);
    let a = a0, b = b0;
    if (!lim.keepIn) {
      const g = inside(V, a, K.TIGHT_IN / 2);
      if (g) {
        const pw = W && wordBefore(W, a), joined = !!(pw && +pw.e > g[0] + 0.05); // tiếng trước mép là chữ bị bỏ, nói liền
        if (!lim.gapIn && !joined && a - g[0] <= K.BACK) { a = Math.max(lo, g[0] - K.LEAD); res.fix.push('in_back'); }
        else {
          const v = joined ? valley(E, Math.max(+pw.e - 0.1, a - K.BACK), a + 0.05) : lim.gapIn ? valley(E, a - K.INTO, a + K.VALLEY) : valley(E, a - K.VALLEY, a + K.VALLEY);
          if (v != null && lower(E, v, a) && v < b - K.MIN_LEN) { a = Math.max(lo, v); res.fix.push('in_valley'); }
        }
      }
    }
    if (!lim.keepOut) {
      const g = inside(V, b, K.TIGHT_IN / 2);
      if (g) {
        const nw = W && wordAfter(W, b), joined = !!(nw && +nw.s < g[1] - 0.05); // tiếng sau mép là chữ bị bỏ, nói liền
        if (!lim.gapOut && !joined && g[1] - b <= K.FWD) { b = Math.min(hi, g[1] + K.TAIL); res.fix.push('out_fwd'); }
        else {
          const v = joined ? valley(E, b - 0.05, Math.max(b + 0.05, +nw.s + K.BACK)) : lim.gapOut ? valley(E, b - K.VALLEY, b + K.INTO) : valley(E, b - K.VALLEY, b + K.VALLEY);
          if (v != null && lower(E, v, b) && v > a + K.MIN_LEN) { b = Math.min(hi, v); res.fix.push('out_valley'); }
        }
      }
    }
    if (opt.trim !== false && vsum(V, a, b) >= K.TALK) {
      const inS = V.filter(([x, y]) => y > a && x < b), le = Math.min(b, inS[inS.length - 1][1]), fs = Math.max(a, inS[0][0]);
      if (!lim.keepOut && b - le > K.MAX_TAIL) { b = le + K.KEEP_TAIL; res.fix.push('tail_trim'); }
      if (!lim.keepIn && fs - a > K.MAX_TAIL) { a = fs - K.KEEP_HEAD; res.fix.push('head_trim'); }
    }
    if (b - a < K.MIN_LEN) return { in: a0, out: b0, fi: 0, fo: 0, fix: [] };
    res.in = r2(a); res.out = r2(b);
    // mép còn tiếng (chặn bởi lim / cắt ở điểm trũng giữa câu): fade ngắn; mép nối liền nguồn thì không (tiếng liền, không có chỗ nối)
    if (!lim.keepIn && inside(V, res.in, 0.005)) res.fi = K.FADE;
    if (!lim.keepOut && inside(V, res.out, 0.005)) res.fo = K.FADE;
    return res;
  }

  /** Mép t cắt ngang tiếng (trong đoạn tiếng, không phải điểm trũng). */
  function tightAt(an, t) {
    if (!inside(an.voiced, t, K.TIGHT_IN)) return false;
    const E = an.env; if (!E || !E.length) return true;
    // ở điểm trũng thật (thấp hơn chỗ to nhất quanh đó ≥ TIGHT_DB và gần đáy) là cắt giữa câu đúng chỗ, không sát
    let mx = -Infinity; for (let x = t - K.VALLEY; x <= t + K.VALLEY; x += K.ENV_STEP) mx = Math.max(mx, dbAt(E, x));
    const lv = dbAt(E, valley(E, t - K.VALLEY, t + K.VALLEY));
    return !(mx - lv >= K.TIGHT_DB && dbAt(E, t) <= lv + 3);
  }
  /** Lỗi mép của một khúc: [{ kind: 'cut_tight' | 'tail_extra', side: 'in' | 'out', at, d? }]; opt.keepIn / keepOut bỏ qua mép nối liền. */
  function edgeIssues(span, an, opt = {}) {
    if (!ok(an)) return [];
    const V = an.voiced, a = +span.in, b = +span.out, out = [];
    if (!opt.keepIn && tightAt(an, a)) out.push({ kind: 'cut_tight', side: 'in', at: r2(a) });
    if (!opt.keepOut && tightAt(an, b)) out.push({ kind: 'cut_tight', side: 'out', at: r2(b) });
    if (opt.trim !== false && vsum(V, a, b) >= K.TALK) {
      const inS = V.filter(([x, y]) => y > a && x < b), le = Math.min(b, inS[inS.length - 1][1]), fs = Math.max(a, inS[0][0]);
      if (!opt.keepOut && b - le > K.MAX_TAIL + 0.01) out.push({ kind: 'tail_extra', side: 'out', at: r2(le), d: r2(b - le) });
      if (!opt.keepIn && fs - a > K.MAX_TAIL + 0.01) out.push({ kind: 'tail_extra', side: 'in', at: r2(a), d: r2(fs - a) });
    }
    return out;
  }

  // ---------- timeline ----------
  const keyOf = c => (c && !c.hidden && !c.mute && c.hold == null && typeof c.audio === 'string' && c.audio ? c.audio : null);
  const plain = c => !c.speedCurve && !c.reverse && c.hold == null;
  /**
   * Quan hệ của khúc L[i] với khúc liền kề cùng file (L lọc theo thứ tự phát, .i = chỉ số gốc; có khúc khác chen giữa thì không
   * coi là liền kề): mép nối liền nguồn (keep), khe cố ý cắt bỏ (gap + giới hạn), khúc sau chồng nguồn (keepOut, khúc sau gỡ).
   */
  function limOf(L, i) {
    const s = L[i], p0 = L[i - 1], n0 = L[i + 1], lim = {};
    const p = p0 && p0.i === s.i - 1 ? p0 : null, n = n0 && n0.i === s.i + 1 ? n0 : null;
    if (n0 && n0.key === s.key && +n0.in < +s.out - K.DUP && !n) lim.keepOut = true;
    if (p && p.key === s.key) {
      if (Math.abs(+p.out - +s.in) < K.SEAM) lim.keepIn = true;
      else if (+p.out < +s.in) { lim.lo = +p.out; lim.gapIn = true; }
    }
    if (n && n.key === s.key) {
      if (Math.abs(+n.in - +s.out) < K.SEAM) lim.keepOut = true;
      else if (+n.in > +s.out) { lim.hi = +n.in; lim.gapOut = true; }
      else lim.keepOut = true; // khúc sau chồng nguồn: khúc sau sẽ vào ở mép ra của khúc này (dup_trim)
    }
    return lim;
  }

  /** Mép đã qua lõi và chưa bị sửa tay từ đó (c._ce = [in, out] ghi sau lần snap trước) → giữ nguyên: snap lại không làm mép xê dịch dần
   *  (mỗi lần lấn thêm INTO vào phần đã cắt bỏ). Mép người dùng kéo lại (khác _ce) thì lõi xử lý lại. */
  function keepSnapped(c, lim) {
    const m = c && c._ce; if (!Array.isArray(m)) return lim;
    if (Math.abs((+c.in || 0) - m[0]) < 0.005) lim.keepIn = true;
    if (Math.abs(+c.out - m[1]) < 0.005) lim.keepOut = true;
    return lim;
  }
  /** Khúc s cùng file bắt đầu lại trong phần khúc liền trước p đã phát (p.in < s.in < p.out) = lặp tiếng; khúc đảo thứ tự (s.in ≤ p.in) không tính. */
  const dupOf = (p, s) => !!(p && p.key === s.key && s.in > p.in && s.in < p.out - K.DUP && s.out > p.out + K.MIN_LEN);
  /**
   * Track chính: clips = TL.clips, anOf(file) → phân tích | null, trim(i, 'l' | 'r', d) = trimClip (giây đầu ra, ripple).
   * Ghi c.afi / c.afo (fade tiếng, giây) khi mép còn tiếng. → [{ i, file, in0, out0, in, out, fix }] những khúc đã đổi.
   */
  function snapClips(clips, anOf, trim, opt = {}) {
    const L = []; (clips || []).forEach((c, i) => { const key = keyOf(c); if (key) L.push({ i, c, key, in: +c.in || 0, out: +c.out }); });
    const done = [];
    for (let x = 0; x < L.length; x++) {
      const s = L[x], an = anOf(s.key); if (!an || !plain(s.c) || !(s.out > s.in)) continue;
      const p = L[x - 1], lim = keepSnapped(s.c, limOf(L, x));
      if (dupOf(p, s)) { lim.lo = p.out; lim.gapIn = true; delete lim.keepIn; s.in = p.out; s._dup = true; } // lặp tiếng với khúc trước
      const r = snapSpan(s, an, lim, { trim: opt.trim !== false && s.c.trim !== false });
      if (s._dup) r.fix.unshift('dup_trim');
      const sp = +s.c.speed || 1, in0 = +s.c.in || 0, out0 = +s.c.out;
      if (Math.abs(r.out - out0) >= 0.005) trim(s.i, 'r', (r.out - out0) / sp);
      if (Math.abs(r.in - in0) >= 0.005) trim(s.i, 'l', (r.in - in0) / sp);
      s.in = +s.c.in || 0; s.out = +s.c.out;
      if (r.fi) s.c.afi = r.fi; else if (!lim.keepIn) delete s.c.afi;
      if (r.fo) s.c.afo = r.fo; else if (!lim.keepOut) delete s.c.afo;
      s.c._ce = [s.in, s.out];
      if (r.fix.length) done.push({ i: s.i, file: s.key, in0, out0, in: s.in, out: s.out, fix: r.fix });
    }
    return done;
  }

  /** Track Voice off: items [{ file, t0, in, out }] (sửa tại chỗ), không chồng giờ timeline với khúc trước. → [{ k, file, fix }]. */
  function snapVo(items, anOf, opt = {}) {
    const L = (items || []).map((it, k) => ({ k, i: k, it, key: it && it.file, in: +it.in || 0, out: +it.out })).filter(s => s.key);
    const done = [];
    for (let x = 0; x < L.length; x++) {
      const s = L[x], an = anOf(s.key); if (!an || !(s.out > s.in)) continue;
      const p = L[x - 1], lim = keepSnapped(s.it, limOf(L, x));
      if (dupOf(p, s)) { lim.lo = p.out; lim.gapIn = true; delete lim.keepIn; s.in = p.out; s._dup = true; }
      // mép ra nới thêm không được đè khúc voice off kế tiếp trên timeline (khác file hoặc không liền nguồn)
      const t0s = +s.it.t0 || 0, nx = Math.min(...L.map(q => +q.it.t0).filter(t => t > t0s + 1e-6));
      if (Number.isFinite(nx)) lim.hi = Math.min(lim.hi != null ? lim.hi : Infinity, (+s.it.in || 0) + nx - t0s);
      const r = snapSpan(s, an, lim, { trim: opt.trim !== false });
      if (s._dup) r.fix.unshift('dup_trim');
      const it = s.it, in0 = +it.in || 0, d = r.in - in0;
      // vào sớm hơn: t0 lùi theo nhưng không chồng khúc voice off trước trên timeline
      const pe = p ? +p.it.t0 + (+p.it.out - +p.it.in) : 0, t0 = Math.max(pe, +it.t0 + d), rin = r2(in0 + (t0 - +it.t0));
      if (!r.fix.length && Math.abs(r.out - +it.out) < 0.005) { it._ce = [+it.in || 0, +it.out]; continue; }
      it.t0 = r2(t0); it.in = rin; it.out = r.out; s.in = rin; s.out = r.out;
      if (r.fi && rin === r.in) it.afi = r.fi; else if (!lim.keepIn) delete it.afi;
      if (r.fo) it.afo = r.fo; else if (!lim.keepOut) delete it.afo;
      it._ce = [it.in, it.out];
      if (r.fix.length) done.push({ k: s.k, file: s.key, fix: r.fix });
    }
    return done;
  }

  /** Tóm tắt việc đã sửa → "nới 3 mép, cắt 2 đuôi dư, gỡ 1 chỗ lặp tiếng" (rỗng khi không sửa gì). */
  function fixSummary(list) {
    const n = { edge: 0, tail: 0, dup: 0 };
    for (const d of list || []) for (const f of d.fix || []) { if (f === 'dup_trim') n.dup++; else if (f === 'tail_trim' || f === 'head_trim') n.tail++; else n.edge++; }
    return [n.edge && `nới ${n.edge} mép cắt sát tiếng`, n.tail && `bỏ ${n.tail} đoạn không lời dư`, n.dup && `gỡ ${n.dup} chỗ lặp tiếng`].filter(Boolean).join(', ');
  }

  const T = { K, voicedFromDb, envOf, valley, vsum, inside, snapSpan, tightAt, edgeIssues, limOf, dupOf, keepSnapped, keyOf, snapClips, snapVo, fixSummary };
  if (typeof module === 'object' && module.exports) module.exports = T;
  else root.CutEdgesCore = T;
})(typeof window !== 'undefined' ? window : globalThis);
