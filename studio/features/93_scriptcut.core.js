// S41 M274: lõi thuần "Dựng theo kịch bản" của bảng Ghép cảnh quay (studio/features/93_mergetakes.js, job `merge_takes` mode
// `script` = scripts/merge_takes.mjs). Không DOM, không gọi Claude. Chạy trong trình duyệt (window.ScriptCutCore) và trong Node
// (module.exports) cho job và scripts/tests/s41_m274_scriptcut.test.mjs.
//
// Source gốc: nhiều đoạn không lời, nói hỏng rồi nói lại. Kịch bản (bảng Frame | VOICE OFF: <số> | SOURCE | TEXT | NOTE, đọc qua
// script_table.mjs → segments của script_doc.mjs) cho mỗi frame: lời (say), số file hình (SOURCE → broll[]), chữ (screen), ghi chú.
//   1. framesOf(segments, videos): frame → câu + video theo SOURCE (số trong tên file, "1280 - 1278" / "C0001 - C0003" là dải).
//   2. takesOf(câu, video): căn cục bộ (Smith-Waterman, khớp +2, sai / hở −1) trên lời đã chép, lặp lấy mọi lần nói (che vùng đã
//      lấy); mỗi lần nói = khúc giữ (bỏ run ≥ 3 chữ chèn = nói vấp, tách ở lặng > 0,35 s, chừa 0,08 s).
//   3. planScript: mỗi câu chọn lần cuối nói trọn (độ phủ ≥ 0,6) trong file SOURCE của frame (dẫn trực tiếp), không có thì file voice
//      off (tự nhận: file không frame nào dùng mà khớp nhiều câu nhất, hoặc số ghi trong kịch bản).
//   4. assemble(plan, videos): thứ tự frame → clips track chính (direct: hình + tiếng; voice off: hình SOURCE phần không nói, tắt
//      tiếng) + khúc lời voice off (track "Voice off") + lời theo giờ mới; phần source không dùng → fillers (B-roll trám).
// Một video = { id, name, file, seq, dur, words [{w,s,e}], voiced [[a,b]] (S41 M277, đoạn có tiếng, tuỳ chọn) } như 93_mergetakes.core.js.
'use strict';
(function (root) {
  const r2 = v => Math.round(v * 100) / 100;
  const fold = s => String(s == null ? '' : s).toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const norm = w => fold(w).replace(/[^a-z0-9]/g, '');
  const vdur = v => (+v.dur > 0 ? +v.dur : v.seq && v.seq.count && v.seq.fps ? v.seq.count / v.seq.fps : 0);
  const K = { MATCH: 2, FUZZY: 1.5, MISS: -1, GAP: -1, COVER: 0.6, LOOSE: 0.4, NEAR: 0.15, STUMBLE: 3, GAP_S: 0.35, PAD_IN: 0.12, PAD_OUT: 0.3, MIN_VIS: 0.8, FILL: 1.5, HEAD: 0.5, SPEECH_PAD: 0.3, EDGE: 0.4, LONG_W: 1.2, WORD_MAX: 0.45, CUT_MAX: 0.6,
    // S41 M277: mép khúc theo đoạn có tiếng (voiced): LEAD / TAIL chừa trước đầu / sau cuối tiếng, LIM chừa trước tiếng chữ kế, BACK / FWD
    // lùi / tiến tối đa tới đầu / cuối tiếng, MERGE gộp hai khúc cách < MERGE s; RS_* nhận ra nói lại từ đầu trong chữ dài; END_PAD giữ hình sau lời
    LEAD: 0.04, TAIL: 0.06, LIM: 0.03, BACK: 0.3, FWD: 0.6, MERGE: 0.15, ENV_STEP: 0.02, QUIET: 0.3, RS_GAP: 1.0, RS_MIN: 0.6, RS_RATIO: 0.6, END_PAD: 0.5, V_FLOOR: -50, V_RISE: 12, V_JOIN: 0.08, V_MIN: 0.05, VO_PAD: 0.5,
    // S41 M345: nới đầu / đuôi khúc qua chữ nói liền (EXT_MAX_S: tối đa giây nới ở đuôi, EXT_BASE: số chữ cộng thêm), LATE: đuôi đoạn tiếng còn lại sau đầu chữ coi là đuôi chữ trước
    EXT_MAX_S: 4, EXT_BASE: 3, EXT_MUL: 1.5, LATE: 0.25, AUDIT_GAP: 0.3, EXT_QUIET: 0.2,
    // S41 M280: hai video có tương quan chữ ký ảnh ≥ DUP coi là trùng cảnh (ORDER 3056: C0002/C0003 0,80, cảnh khác ≤ 0,67)
    DUP: 0.72 };

  // ---------- kịch bản → frame ----------
  /** Lời một frame → câu: tách ở . ! ? … và xuống dòng; bỏ ngoặc kép bao ngoài. */
  function sentences(say) {
    return String(say || '').replace(/\r/g, '').split(/(?<=[.!?…])\s+|\n+/).map(s => s.replace(/^[\s"“”'‘’]+|[\s"“”'‘’]+$/g, '').trim())
      .filter(s => toks(s).length).map(text => ({ text, toks: toks(text) }));
  }
  // S41 M275: chữ dài bất thường (> LONG_W) = whisper nuốt đoạn vấp / nói lại vào một chữ → chữ thật là WORD_MAX giây cuối
  const ws = w => (+w.e - +w.s > K.LONG_W ? r2(+w.e - K.WORD_MAX) : +w.s);
  // S41 M345: chữ thuộc khúc [a, b]: nằm trọn trong khúc, hoặc đầu chữ whisper ghi sớm (≤ FWD) trước mép vào mà chữ còn kéo qua mép (khúc vào ở đầu tiếng thật của chữ)
  const inSpan = (w, a, b) => (ws(w) >= a - .01 && +w.e <= b + .01) || (ws(w) < a - .01 && ws(w) >= a - K.FWD && +w.e <= b + .01 && +w.e > a + .1);
  const endsSent = w => /[.?!…]["')\]»”]*$/.test(String((w && w.w) || '').trim());
  // ---------- S41 M277: đoạn có tiếng (voiced) ----------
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
  /** Dãy dB 10 ms → đường năng lượng thưa: dB làm tròn số nguyên mỗi ENV_STEP (20 ms), để tìm điểm trũng giữa hai chữ nói liền. */
  function envOf(db, step = 0.01) {
    const g = Math.max(1, Math.round(K.ENV_STEP / step)), out = [];
    for (let i = 0; i < (db || []).length; i += g) { let t = 0, n = 0; for (let k = i; k < Math.min(db.length, i + g); k++) { t += db[k]; n++; } out.push(Math.max(-100, Math.min(0, Math.round(t / n)))); }
    return out;
  }
  /** Giờ có năng lượng thấp nhất của env trong [a, b] (null khi ngoài dữ liệu). */
  const valley = (E, a, b) => {
    const i0 = Math.max(0, Math.ceil(a / K.ENV_STEP)), i1 = Math.min(E.length - 1, Math.floor(b / K.ENV_STEP)); if (!E || i1 < i0) return null;
    let bi = i0; for (let i = i0; i <= i1; i++) if (E[i] < E[bi]) bi = i;
    return r2((bi + 0.5) * K.ENV_STEP);
  };
  const vsum = (V, a, b) => { let n = 0; for (const [x, y] of V || []) { const o = Math.min(y, b) - Math.max(x, a); if (o > 0) n += o; } return n; };
  /** Đoạn có tiếng chứa giờ t (dung sai 0,1 s phía trước, 0,02 s phía sau); nhiều đoạn thì lấy đoạn cuối. */
  const segOf = (V, t) => { let r = null; for (const g of V) if (g[0] <= t + 0.02 && g[1] >= t - 0.1) r = g; return r; };
  // S41 M277: tách ở mọi ký tự không phải chữ / số ("20-25" → 20, 25; "120.000mg" → 120, 000, mg; "25ml" → 25, ml) để khớp lời nói "20 đến 25".
  // Cả kịch bản lẫn chữ whisper đi qua đúng hàm này ("82X" và "82x" cùng ra 82, x); một chữ whisper có thể ra nhiều token cùng chỉ số chữ.
  const toks = text => String(text || '').split(/[^\p{L}\p{N}\p{M}]+|(?<=\d)(?=\p{L})/u).map(norm).filter(Boolean);
  /** Khoá tên file: các cụm chữ + số ("duy1268", "c0001") → [{ p: tiền tố chữ, n: số }]. */
  const keysOf = name => (fold(String(name || '').replace(/\.\w{2,4}$/, '')).match(/[a-z]*\d+/g) || []).map(t => { const m = /^([a-z]*)(\d+)$/.exec(t); return { p: m[1], n: +m[2] }; });
  const refKey = t => { const m = /^([a-z]*)(\d+)$/.exec(norm(t)); return m ? { p: m[1], n: +m[2], w: m[2].length } : null; };
  /**
   * Cột SOURCE (các dòng broll[] của đoạn) → danh sách id video theo thứ tự ghi, không trùng. "1268" khớp file có số 1268 (tiền tố
   * tuỳ ý); "C0001" cần cùng tiền tố; "1280 - 1278" / "C0001 - C0003" là dải (thiếu số nào bỏ số đó, tối đa 50).
   */
  function refsOf(lines, videos) {
    const V = videos || [], out = [];
    const hit = k => { for (const v of V) if (!out.includes(v.id) && keysOf(v.name || v.file).some(x => x.n === k.n && (!k.p || x.p.endsWith(k.p)) && (k.p || k.n >= 10))) out.push(v.id); };
    for (const line of lines || []) {
      for (const part of String(line).split(/[\n;/,|+&]+|\s+(?:và|and)\s+/i)) {
        const p = part.trim(); if (!p) continue;
        const rg = /^([a-z]*\d+)\s*(?:-|–|—|đến|to|~)\s*([a-z]*\d+)$/i.exec(fold(p).replace(/\s+/g, ' '));
        if (rg) {
          const a = refKey(rg[1]), b = refKey(rg[2]); if (!a || !b) continue;
          const pre = a.p || b.p, step = b.n >= a.n ? 1 : -1;
          if (Math.abs(b.n - a.n) <= 50) for (let n = a.n; step > 0 ? n <= b.n : n >= b.n; n += step) hit({ p: pre, n });
          continue;
        }
        for (const t of fold(p).match(/[a-z]*\d+/g) || []) { const k = refKey(t); if (k) hit(k); }
      }
    }
    return out;
  }
  /** Ghi chú → gợi ý cách dựng: 'direct' (dẫn trực tiếp), 'voice' (voice off), 'mixed' (cả hai), null. */
  function modeHint(notes) {
    const k = fold((notes || []).join(' ')), d = /dan truc tiep|truc tiep|noi truc tiep|dan chuyen/.test(k), v = /voice ?off|\bvo\b|long tieng|giong doc/.test(k);
    return d && v ? 'mixed' : d ? 'direct' : v ? 'voice' : null;
  }
  /** segments (script_doc) → frame [{ n, say, sents, refs (id video), src (chữ cột SOURCE), screen, note, hint }]; bỏ đoạn không lời. */
  function framesOf(segments, videos) {
    const out = [];
    for (const s of segments || []) {
      const sents = sentences(s.say); if (!sents.length) continue;
      out.push({ n: out.length + 1, say: String(s.say || ''), sents: sents.map(x => ({ text: x.text })), refs: refsOf(s.broll || [], videos), src: (s.broll || []).join(' / '), screen: (s.screen || []).map(x => (typeof x === 'string' ? x : x && x.text) || '').filter(Boolean), note: (s.note || []).join(' ').slice(0, 400), hint: modeHint(s.note) });
    }
    return out;
  }

  // ---------- căn câu với lời đã chép ----------
  function lev1(a, b) { // khoảng cách sửa ≤ 1 (lỗi chính tả / whisper nghe lệch một chữ cái)
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0, j = 0, e = 0;
    while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++e > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } }
    return e + (a.length - i) + (b.length - j) <= 1;
  }
  // S41 M277: khớp đúng chữ 2 điểm, khớp gần (lệch 1 chữ cái) 1,5 điểm: chữ "đang" không giành chỗ của "nàng" làm mất chữ "Nếu" đầu câu
  const sc = (x, y) => (x === y ? K.MATCH : same(x, y) ? K.FUZZY : K.MISS);
  const same = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && lev1(a, b));
  /** Lời đã chép → token có chỉ số chữ gốc (chữ chỉ có dấu câu bỏ). */
  function tokWords(words) { const t = [], wi = [], soft = []; (words || []).forEach((w, i) => { toks(w && w.w).forEach((k, x) => { t.push(k); wi.push(i); soft.push(x > 0); }); }); return { t, wi, soft }; }
  /** Token câu kèm cờ phụ: mảnh thứ 2 trở đi của mỗi chữ cách nhau bằng khoảng trắng. */
  function toksSoft(text) { const t = [], soft = []; for (const w of String(text || '').split(/\s+/)) toks(w).forEach((k, x) => { t.push(k); soft.push(x > 0); }); return { t, soft }; }
  /**
   * Smith-Waterman: câu a (token) với lời b (token), cột bị che (mask[j]) không khớp được. → { score, j0, j1, hit: Set(j khớp), n: số
   * token câu khớp, i0 / i1: khoảng token câu đã căn } hoặc null. sa / sb (tuỳ chọn): token phụ (mảnh thứ 2 trở đi của một chữ tách "82X" → 82, x) bỏ qua không mất điểm.
   */
  function align(a, b, mask, sa, sb) {
    const n = a.length, m = b.length; if (!n || !m) return null;
    const H = new Float64Array((n + 1) * (m + 1)), at = (i, j) => i * (m + 1) + j; let best = 0, bi = 0, bj = 0;
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
      if (mask && mask[j - 1]) { H[at(i, j)] = 0; continue; }
      const d = H[at(i - 1, j - 1)] + sc(a[i - 1], b[j - 1]), u = H[at(i - 1, j)] + (sa && sa[i - 1] ? 0 : K.GAP), l = H[at(i, j - 1)] + (sb && sb[j - 1] ? 0 : K.GAP);
      const h = Math.max(0, d, u, l); H[at(i, j)] = h;
      if (h > best) { best = h; bi = i; bj = j; }
    }
    if (!best) return null;
    const hit = new Set(); let i = bi, j = bj, j0 = bj - 1, cnt = 0, i0 = bi - 1;
    while (i > 0 && j > 0 && H[at(i, j)] > 0) {
      const h = H[at(i, j)], ok = same(a[i - 1], b[j - 1]);
      if (h === H[at(i - 1, j - 1)] + sc(a[i - 1], b[j - 1])) { if (ok) { hit.add(j - 1); cnt++; } j0 = j - 1; i0 = i - 1; i--; j--; }
      else if (h === H[at(i - 1, j)] + (sa && sa[i - 1] ? 0 : K.GAP)) i--;
      else { j0 = j - 1; j--; }
    }
    return { score: best, j0, j1: bj - 1, i0, i1: bi - 1, hit, n: cnt };
  }
  /**
   * S41 M283: chữ phụ đề theo kịch bản khi whisper nghe sai ("mướt" → "mứt"). Căn từng chữ câu kịch bản với chữ đã chép idx của lần
   * nói (Smith-Waterman mức chữ); cặp thay thế chỉ khác dấu hoặc một chữ cái (chữ không dấu ≥ 3 ký tự, chữ dài hơn ≥ 4: "thì" / "thử" là hai chữ thật, không thay), hai bên là chữ khớp đúng hoặc
   * mép lần căn → lấy chữ kịch bản. Chữ nói khác hẳn kịch bản (diễn giải) giữ lời thật. → Map(chỉ số chữ gốc → chữ kịch bản).
   */
  const bare = w => String(w == null ? '' : w).toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '');
  function scriptText(text, words, idx) {
    const fix = new Map(), A = String(text || '').split(/\s+/).filter(w => norm(w)), I = (idx || []).filter(i => words[i] && norm(words[i].w));
    const n = A.length, m = I.length; if (!n || !m) return fix;
    const a = A.map(norm), b = I.map(i => norm(words[i].w));
    const near = (x, y) => x === y || (Math.min(x.length, y.length) >= 3 && Math.max(x.length, y.length) >= 4 && lev1(x, y));
    const s = (i, j) => (a[i] === b[j] ? K.MATCH : near(a[i], b[j]) ? 1 : K.MISS);
    const H = new Float64Array((n + 1) * (m + 1)), at = (i, j) => i * (m + 1) + j; let best = 0, bi = 0, bj = 0;
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
      const h = Math.max(0, H[at(i - 1, j - 1)] + s(i - 1, j - 1), H[at(i - 1, j)] + K.GAP, H[at(i, j - 1)] + K.GAP); H[at(i, j)] = h;
      if (h > best) { best = h; bi = i; bj = j; }
    }
    const path = []; let i = bi, j = bj; // [i, j] cặp chéo hoặc null (khoảng trống)
    while (i > 0 && j > 0 && H[at(i, j)] > 0) {
      const h = H[at(i, j)];
      if (h === H[at(i - 1, j - 1)] + s(i - 1, j - 1)) { path.unshift([i - 1, j - 1]); i--; j--; } else { path.unshift(null); if (h === H[at(i - 1, j)] + K.GAP) i--; else j--; }
    }
    const ok = p => p === undefined || (p && a[p[0]] === b[p[1]]);
    path.forEach((p, k) => {
      if (!p) return; const [x, y] = p, w = words[I[y]].w;
      if (bare(A[x]) === bare(w) || !near(a[x], b[y]) || !ok(path[k - 1]) || !ok(path[k + 1])) return;
      fix.set(I[y], A[x]);
    });
    return fix;
  }
  /**
   * Khúc giữ của một lần nói: từ chữ khớp đầu tới chữ khớp cuối, bỏ run ≥ 3 chữ chèn không khớp (nói vấp / nói lại giữa câu), tách ở
   * lặng > 0,35 s. S41 M277: mép khúc theo tiếng thật `vx.voiced` ([[a, b]] giây; whisper báo chữ sớm hơn tiếng 0,15–0,3 s ở đầu, tiếng
   * kéo dài sau chữ 0,26–0,36 s ở cuối): in lùi về đầu đoạn tiếng (≤ BACK) − LEAD, out tiến tới cuối đoạn tiếng (≤ FWD) + TAIL, không
   * lấn tiếng chữ liền kề không thuộc khúc (giữa hai chữ nếu không rõ); không có voiced: PAD_IN / PAD_OUT. Chữ dài (> LONG_W) có lặng
   * ≥ RS_GAP rồi tiếng ≥ RS_MIN, tiếng sau ≥ RS_RATIO tiếng trước = nói lại từ đầu: bỏ lần trước, khúc bắt đầu ở đầu lần nói lại.
   * Hai khúc cách < MERGE gộp. → [{ in, out, w: [chỉ số chữ] }].
   */
  function piecesOf(words, wi, j0, j1, hit, vx) {
    const keep = [], tk = x => (vx && vx.t ? vx.t[x] : norm(words[wi[x]] && words[wi[x]].w));
    const V = vx && Array.isArray(vx.voiced) && vx.voiced.length ? vx.voiced : null, E = V && Array.isArray(vx.env) && vx.env.length ? vx.env : null, dur = vx && +vx.dur > 0 ? +vx.dur : 0;
    const S0 = new Map(); // chỉ số chữ gốc → giờ bắt đầu thật (đầu lần nói lại trong chữ dài)
    let js = j0, rsJ = -1;
    if (V) {
      const t0 = ws(words[wi[j0]]);
      for (let j = j0; j <= j1; j++) {
        const w = words[wi[j]]; if (!hit.has(j) || +w.e - +w.s <= K.LONG_W) continue;
        const segs = V.filter(([x, y]) => y > +w.s && x < +w.e), st = j === j0 ? +w.s : t0;
        for (let k = 0; k + 1 < segs.length; k++) {
          if (segs[k + 1][0] - segs[k][1] < K.RS_GAP) continue;
          const after = vsum(V, segs[k + 1][0], +w.e), before = vsum(V, st, segs[k][1]);
          if (after >= K.RS_MIN && after >= K.RS_RATIO * before) { js = j; rsJ = j; S0.clear(); S0.set(wi[j], segs[k + 1][0]); }
        }
      }
    }
    const st = i => (S0.has(i) ? S0.get(i) : ws(words[i]));
    // S41 M275: cụm chèn [j, k) lặp đúng cụm ngay sau (nói lại ngay) hoặc là đầu dở của chữ sau ("mu… mụn") → bỏ, giữ lần sau
    const again = (j, k) => { const L = k - j; if (k + L - 1 > j1) return false; for (let x = 0; x < L; x++) if (!same(tk(j + x), tk(k + x))) return L === 1 && tk(j).length >= 2 && tk(k).startsWith(tk(j)) && tk(j).length < tk(k).length; return true; };
    // cụm chèn [j, k) lặp đúng L chữ đã giữ ngay trước → bỏ lần trước (đã giữ), giữ cụm này
    const before = (j, k) => { const L = k - j, n = keep.length; if (n < L) return false; for (let x = 0; x < L; x++) { const y = keep[n - L + x]; if (y == null || y !== j - L + x || !same(tk(y), tk(j + x))) return false; } return true; };
    // S41 M277: cụm chèn [j, k) chỉ bị coi là nói vấp khi có lặng ≥ QUIET s ngay trước hoặc ngay sau (theo tiếng thật, không có thì theo giờ chữ)
    const quiet = (j, k) => {
      const f = words[wi[j]], l = words[wi[k - 1]], nx = k <= j1 ? words[wi[k]] : words[wi[k - 1] + 1], pv = words[wi[j] - 1];
      if (V) {
        const sa = segOf(V, +l.e), ye = sa ? sa[1] : +l.e, na = V.find(g => g[0] > ye + 1e-6), sb = segOf(V, ws(f) + 0.1), xs = sb ? sb[0] : ws(f), pb = [...V].reverse().find(g => g[1] < xs - 1e-6);
        return !!((na && na[0] - ye >= K.QUIET) || (pb && xs - pb[1] >= K.QUIET));
      }
      return !!((nx && ws(nx) - +l.e >= K.QUIET - 1e-9) || (pv && ws(f) - +pv.e >= K.QUIET - 1e-9));
    };
    for (let j = js; j <= j1;) {
      if (hit.has(j)) { keep.push(j); j++; continue; }
      let k = j; while (k <= j1 && !hit.has(k)) k++;
      if (k - j >= K.STUMBLE && quiet(j, k)) keep.push(null); // nói vấp (có lặng quanh cụm): cắt; không có bằng chứng thì giữ (diễn đạt khác kịch bản)
      else if (again(j, k)) keep.push(null); // nói lại ngay sau: bỏ lần này
      else if (before(j, k)) { keep.splice(keep.length - (k - j), k - j, null); for (let x = j; x < k; x++) keep.push(x); }
      else for (let x = j; x < k; x++) keep.push(x); // chèn ngắn (whisper nghe lệch, từ đệm): giữ cho liền câu
      j = k;
    }
    const out = []; let cur = null;
    for (const j of keep) {
      if (j == null) { cur = null; continue; }
      if (cur && wi[j] === cur.w[cur.w.length - 1]) continue; // nhiều token cùng một chữ
      if (cur && st(wi[j]) - +words[cur.w[cur.w.length - 1]].e <= K.GAP_S) cur.w.push(wi[j]);
      else { cur = { w: [wi[j]] }; out.push(cur); }
    }
    const P = out.map(p => {
      const ia = p.w[0], ib = p.w[p.w.length - 1], b = words[ib], prev = words[ia - 1], next = words[ib + 1], a0 = st(ia), be = +b.e;
      if (!V) {
        const lo = prev ? Math.min(a0, (+prev.e + a0) / 2) : 0, hi = next ? Math.max(be, (be + st(ib + 1)) / 2) : Infinity;
        return { in: r2(Math.max(0, lo, a0 - K.PAD_IN)), out: r2(Math.min(hi, be + K.PAD_OUT)), w: p.w };
      }
      const pg = prev && segOf(V, +prev.e), pe = prev ? (pg ? pg[1] + K.LIM : +prev.e) : 0;
      const vl = prev && pe >= a0 && E ? valley(E, a0 - 0.3, a0 + 0.05) : null; // nói liền với chữ trước bị bỏ: cắt ở chỗ trũng năng lượng
      const lo = !prev ? 0 : pe < a0 ? pe : vl != null ? Math.min(a0, vl) : Math.min(a0, (+prev.e + a0) / 2), sg = segOf(V, a0);
      // S41 M345: whisper ghi đầu chữ sớm 0,3–0,5 s; đoạn tiếng chứa a0 sắp hết (< 0,25 s) mà đoạn kế bắt đầu ngay sau thì chữ thật nằm ở đoạn kế (đoạn này là đuôi chữ trước): vào ở đầu đoạn kế
      const nsg = sg && sg[1] - a0 < K.LATE && V.find(g => g[0] > sg[1] + 1e-6 && g[0] - a0 <= K.FWD && g[0] < be);
      const cin = nsg ? nsg[0] - K.LEAD : sg && a0 - sg[0] <= K.BACK ? sg[0] - K.LEAD : a0 - K.PAD_IN;
      const eg = segOf(V, be), cout = eg ? (eg[1] - be <= K.FWD ? eg[1] : be + K.FWD) + K.TAIL : be + K.TAIL;
      let hi = Infinity;
      if (next) { // tiếng chữ liền kề (bị bỏ / không thuộc khúc): đoạn tiếng mới bắt đầu quanh giờ chữ đó
        const ns = st(ib + 1), g = V.find(([x]) => x >= ns - 0.05 && x > be);
        const vv = !(g && g[0] - ns <= 0.5) && E ? valley(E, Math.max(be, ns - 0.05), ns + 0.3) : null;
        hi = g && g[0] - ns <= 0.5 ? Math.max(be, g[0] - K.LIM) : vv != null ? Math.max(be, vv) : Math.max(be, (be + ns) / 2);
      }
      return { in: r2(Math.max(0, lo, cin)), out: r2(Math.max(be, Math.min(hi, cout, dur || Infinity))), w: p.w, ...(S0.has(ia) ? { rs: true } : {}) };
    });
    // S41 M281: whisper chỉ chép chữ của lần nói đầu (đã bỏ), lần nói lại bị nuốt vào chữ dài → gắn lại chữ lần đầu vào lần nói lại
    if (rsJ >= 0) { const rw = rewordRestart(words, wi[j0], wi[rsJ], S0.get(wi[rsJ]), V); const p = P.find(x => x.rs); if (p && rw.length) p.rw = rw; }
    const M = [];
    for (const p of P) { const l = M[M.length - 1]; if (l && p.in - l.out < K.MERGE) { l.out = Math.max(l.out, p.out); l.w = l.w.concat(p.w); l.rs = l.rs || p.rs; } else M.push({ ...p }); }
    return M.filter(p => p.out - p.in >= 0.1);
  }
  /**
   * S41 M281: chữ [i0, iL) (lần nói đầu, đã bỏ) chia lại vào lần nói lại [at, ws(chữ dài iL)]: theo thời gian có tiếng (voiced) trong
   * khoảng đó, tỉ lệ độ dài gốc từng chữ; chữ dài iL lấy phần còn lại tới cuối. Không có tiếng đủ dài thì chia đều theo giờ.
   * → [[chỉ số chữ, s, e]] (giờ của file).
   */
  function rewordRestart(words, i0, iL, at, V) {
    const L = words[iL]; if (!L || !(i0 < iL) || at == null) return [];
    const B = Math.max(at, ws(L)), d = []; for (let i = i0; i < iL; i++) d.push(Math.max(0.05, +words[i].e - +words[i].s));
    if (B - at < 0.05 * d.length) return [];
    let G = (V || []).map(([x, y]) => [Math.max(x, at), Math.min(y, B)]).filter(([x, y]) => y - x > 0.01);
    if (G.reduce((n, [x, y]) => n + y - x, 0) < 0.3 * (B - at)) G = [[at, B]];
    const Tv = G.reduce((n, [x, y]) => n + y - x, 0), D = d.reduce((n, x) => n + x, 0);
    const pos = u => { let left = u * Tv; for (const [x, y] of G) { if (left <= y - x + 1e-9) return x + left; left -= y - x; } return G[G.length - 1][1]; }; // phần u của thời gian có tiếng → giờ
    const out = []; let c = 0;
    for (let k = 0; k < d.length; k++) { const s = pos(c / D); c += d[k]; out.push([i0 + k, r2(s), r2(Math.max(s + 0.02, pos(c / D)))]); }
    out.push([iL, out[out.length - 1][2], r2(+L.e)]);
    return out;
  }
  /**
   * S41 M345: Smith-Waterman dừng ở chữ khớp cuối / đầu; người nói khác kịch bản ở mép câu thì mất đuôi / đầu câu. Nới al.j1 tới trước qua
   * chữ nói liền (khe ≤ GAP_S, chữ trước không kết câu), tối đa EXT_MUL × số token kịch bản chưa khớp ở đuôi + EXT_BASE chữ và ≤ EXT_MAX_S giây,
   * dừng ở chữ đã dùng, chữ dài (whisper nuốt), đầu câu kế (nextA) hoặc đầu chính câu này (nói lại). Nới al.j0 lùi: tối đa số token kịch bản chưa
   * khớp ở đầu (đầu đã khớp thì không nới). Chữ nới thêm vào al.hit.
   */
  function extendEdges(al, a, t, wi, words, mask, nextA, V) {
    // lặng thật (theo tiếng) ≥ EXT_QUIET giữa chữ pw và chữ w: người nói ngừng, chữ sau là ý khác
    const quietBetween = (pw, w) => !!(V && V.length && V.some((g, k) => k + 1 < V.length && g[1] >= +pw.e - 0.05 && g[1] <= +w.e && V[k + 1][0] <= +w.e - 0.1 && V[k + 1][0] - g[1] >= K.EXT_QUIET));
    const starts = (j, A) => !!(A && A.length >= 1 && j < t.length && same(t[j], A[0]) && (A.length < 2 || (j + 1 < t.length && same(t[j + 1], A[1]))));
    const rest = a.length - 1 - al.i1, lim = Math.ceil(K.EXT_MUL * rest) + K.EXT_BASE, e0 = +words[wi[al.j1]].e;
    if (rest > 0) for (let j = al.j1 + 1, c = 0; j < t.length && c < lim && !mask[j]; j++, c++) {
      if (wi[j] !== wi[j - 1]) {
        const w = words[wi[j]], pw = words[wi[j - 1]];
        if (endsSent(pw) || ws(w) - +pw.e > K.GAP_S || +w.e - +w.s > K.LONG_W || +w.e - e0 > K.EXT_MAX_S || starts(j, nextA) || starts(j, a) || quietBetween(pw, w)) break;
      }
      al.hit.add(j); al.j1 = j;
    }
    for (let j = al.j0 - 1, c = 0; j >= 0 && c < al.i0 && !mask[j]; j--, c++) {
      if (wi[j] !== wi[j + 1]) {
        const w = words[wi[j]], nw = words[wi[j + 1]];
        if (endsSent(w) || ws(nw) - +w.e > K.GAP_S || +w.e - +w.s > K.LONG_W || quietBetween(w, nw)) break;
      }
      al.hit.add(j); al.j0 = j;
    }
  }
  /** Mọi lần nói câu `sent` trong lời video v (che vùng đã lấy, used = Set chỉ số chữ đã dùng) → [{ vid, cov, s, e, pieces, text }] theo giờ. */
  function takesOf(sent, v, used, { max = 6, minCov = 0.35, next = null } = {}) {
    const { t: a, soft: sa } = toksSoft(sent.text), { t, wi, soft: sb } = tokWords(v.words); if (!a.length || !t.length) return [];
    const na = Math.max(1, a.length - sa.filter(Boolean).length); // số token chính của câu ("82X" tính một)
    const nextA = next && next.text ? toksSoft(next.text).t : null;
    const mask = new Uint8Array(t.length); if (used) t.forEach((_, j) => { if (used.has(wi[j])) mask[j] = 1; });
    const out = [];
    for (let k = 0; k < max * 2 && out.length < max; k++) {
      const al = align(a, t, mask, sa, sb); if (!al || al.score < Math.max(4, na * 0.6)) break;
      const cov = r2(Math.min(1, al.n / na));
      if (cov >= minCov) extendEdges(al, a, t, wi, v.words, mask, nextA, v.voiced);
      for (let j = al.j0; j <= al.j1; j++) mask[j] = 1;
      if (cov < minCov) continue;
      const pieces = piecesOf(v.words, wi, al.j0, al.j1, al.hit, { voiced: v.voiced, env: v.env, dur: vdur(v), t }); if (!pieces.length) continue;
      const text = pieces.flatMap(p => p.w.map(i => v.words[i].w)).join(' ');
      const rs = pieces.find(p => p.rs);
      out.push({ vid: v.id, cov, ...(rs ? { restart: rs.in } : {}), ...(rs && rs.rw ? { rw: rs.rw } : {}), ...(v.voiced && v.voiced.length ? { padded: true } : {}), s: pieces[0].in, e: pieces[pieces.length - 1].out, pieces: pieces.map(p => ({ in: p.in, out: p.out })), wi: [wi[al.j0], wi[al.j1]], text: text.slice(0, 400) });
    }
    return out.sort((x, y) => x.s - y.s);
  }
  /** Lần nói dùng: lần cuối có độ phủ ≥ 0,6 và không kém lần trọn nhất quá 0,15 (nói lại là để sửa) → chỉ số trong takes, -1 nếu không có. */
  function pickTake(takes) {
    const T = takes || [], best = Math.max(0, ...T.map(t => t.cov)); let k = -1;
    T.forEach((t, i) => { if (t.cov >= K.COVER && t.cov >= best - K.NEAR) k = i; });
    return k;
  }

  /** Dự phòng khi người nói diễn đạt khác kịch bản (không lần nào phủ ≥ 0,6): lần cuối phủ ≥ 0,4 và gần lần tốt nhất → chỉ số, -1. */
  function pickLoose(takes) {
    const T = takes || [], best = Math.max(0, ...T.map(t => t.cov)); let k = -1;
    if (best >= K.LOOSE) T.forEach((t, i) => { if (t.cov >= best - K.NEAR) k = i; });
    return k;
  }

  // ---------- kế hoạch ----------
  /** File voice off: hint (số / tên trong kịch bản) nếu khớp; không thì video không frame nào dùng mà nhiều câu khớp nhất (≥ 2 câu). */
  function voiceOf(frames, videos, hint) {
    const V = (videos || []).filter(v => (v.words || []).length >= 10);
    if (hint) { const r = refsOf([hint], videos)[0]; if (r) return r; }
    const refd = new Set(frames.flatMap(f => f.refs)); let best = null, bs = 0;
    for (const v of V) {
      if (refd.has(v.id)) continue;
      let n = 0; for (const f of frames) for (const s of f.sents) if (pickTake(takesOf(s, v, null, { max: 2 })) >= 0) n++;
      if (n > bs) { bs = n; best = v.id; }
    }
    return bs >= 2 ? best : null;
  }
  /**
   * frames + videos → kế hoạch { mode: 'script', by: 'script', voice, frames: [{ …frame, sents: [{ text, takes, take, on, kind }] }], warn }.
   * Mỗi câu: takes = lần nói trong file SOURCE (kind 'direct') rồi trong file voice off (kind 'voice'); take = lần chọn (-1: thiếu).
   */
  function planScript(frames, videos, { voiceHint } = {}) {
    const V = videos || [], voice = voiceOf(frames, V, voiceHint), vOf = id => V.find(v => v.id === id), used = new Map(), warn = [];
    const U = id => { if (!used.has(id)) used.set(id, new Set()); return used.get(id); };
    const F = frames.map(f => ({ ...f, refs: f.refs.filter(id => id !== voice), sents: [] }));
    frames.forEach((f, fi) => {
      for (const [si, s0] of f.sents.entries()) {
        const nx = f.sents[si + 1] || (frames[fi + 1] && frames[fi + 1].sents[0]) || null; // S41 M345: câu kế (kể cả câu đầu frame sau) để không nới đuôi sang đầu câu kế
        const direct = F[fi].refs.flatMap(id => (vOf(id) ? takesOf(s0, vOf(id), U(id), { next: nx }).map(t => ({ ...t, kind: 'direct' })) : []));
        let takes = direct, take = pickTake(direct);
        if (take >= 0) { // chọn trong các file SOURCE: lần cuối của file có lần nói trọn nhất
          const best = Math.max(...direct.map(t => t.cov)), cand = direct.map((t, i) => [t, i]).filter(([t]) => t.cov >= K.COVER && t.cov >= best - K.NEAR);
          take = cand[cand.length - 1][1];
        }
        if (voice && vOf(voice)) {
          const vt = takesOf(s0, vOf(voice), U(voice), { next: nx }).map(t => ({ ...t, kind: 'voice' }));
          takes = [...direct, ...vt];
          if (take < 0) { const k = pickTake(vt); if (k >= 0) take = direct.length + k; }
        }
        let weak = false;
        if (take < 0) { // lời khác kịch bản: lấy lần gần nhất (file SOURCE trước), đánh dấu để người dùng nghe lại
          const kd = pickLoose(direct), kv = kd < 0 ? pickLoose(takes.slice(direct.length)) : -1;
          take = kd >= 0 ? kd : kv >= 0 ? direct.length + kv : -1; weak = take >= 0;
        }
        const t = takes[take];
        if (t) { const w = vOf(t.vid).words; for (const p of t.pieces) w.forEach((x, i) => { if (inSpan(x, p.in, p.out)) U(t.vid).add(i); }); }
        const short = `“${s0.text.slice(0, 40)}${s0.text.length > 40 ? '…' : ''}”`;
        if (!t) warn.push(`Frame ${f.n}: chưa thấy lời ${short}`); else if (weak) warn.push(`Frame ${f.n}: lời nói khác kịch bản, nghe lại ${short}`);
        F[fi].sents.push({ text: s0.text, takes, take, on: take >= 0, kind: t ? t.kind : 'miss', ...(weak ? { weak: true } : {}) });
      }
    });
    if (!voice && F.some(f => f.hint === 'voice' || f.hint === 'mixed')) warn.push('Chưa nhận ra file voice off: thêm video thu lời vào dự án hoặc ghi số file ở tiêu đề cột (VOICE OFF: 1263)');
    trimOverlap(F);
    const au = audit({ frames: F, voice }, V).filter(x => x.kind !== 'missing');
    if (au.length) warn.push(`Kiểm lại: ${au.length} chỗ cần nghe (${au.slice(0, 6).map(x => `F${x.frame}@${x.at}`).join(', ')}${au.length > 6 ? '…' : ''})`);
    return { mode: 'script', by: 'script', voice, frames: F, warn, audit: au };
  }

  /**
   * S41 M345: lưới an toàn: hai khúc liền nhau cùng video và cùng loại (direct / voice off) mà chồng giờ thì cắt đầu khúc sau bằng cuối
   * khúc trước (tiếng không lặp). Sửa tại chỗ takes[take].pieces của frames. → [{ frame, vid, at, d }].
   */
  function trimOverlap(frames) {
    const last = new Map(), fx = [];
    for (const f of frames) for (const s of f.sents) {
      const t = s.on && s.takes && s.takes[s.take]; if (!t) continue;
      for (const p of t.pieces) {
        const key = t.vid + '|' + t.kind, a = last.get(key);
        if (a && p.in < a.out - 0.02 && p.out - a.out >= 0.1) { fx.push({ frame: f.n, vid: t.vid, at: p.in, d: r2(a.out - p.in) }); p.in = a.out; if (p === t.pieces[0]) t.s = p.in; }
        last.set(key, p);
      }
    }
    return fx;
  }
  /**
   * S41 M345: bước tự kiểm kế hoạch → [{ frame, kind: 'tail' | 'head' | 'overlap' | 'missing', at, note }]. tail / head: chữ ngay sau /
   * trước khúc là chữ của câu kịch bản chưa có trong khúc, nói liền (khe < AUDIT_GAP, chữ liền kề không kết câu) và không thuộc khúc nào khác
   * (nghi cụt đầu / đuôi); overlap: hai khúc liền nhau cùng video chồng giờ (tiếng lặp); missing: câu không có lần nói.
   */
  function audit(plan, videos) {
    const V = videos || [], out = [], used = new Map(), items = [];
    for (const f of (plan && plan.frames) || []) for (const s of f.sents) {
      const t = s.takes && s.takes[s.take];
      if (!t) { out.push({ frame: f.n, kind: 'missing', at: null, note: `chưa thấy lời “${String(s.text || '').slice(0, 40)}”` }); continue; }
      if (!s.on) continue;
      const v = V.find(x => x.id === t.vid); if (!v || !(v.words || []).length) continue;
      const u = used.get(t.vid) || used.set(t.vid, new Set()).get(t.vid);
      v.words.forEach((w, i) => { if (t.pieces.some(p => inSpan(w, p.in, p.out))) u.add(i); });
      items.push({ f, s, t, v });
    }
    for (const { f, s, t, v } of items) {
      const W = v.words, u = used.get(t.vid), mine = new Set(); W.forEach((w, i) => { if (t.pieces.some(p => inSpan(w, p.in, p.out))) mine.add(i); });
      const left = toks(s.text); for (const i of mine) for (const k of toks(W[i].w)) { const x = left.findIndex(y => same(y, k)); if (x >= 0) left.splice(x, 1); }
      const inLeft = w => toks(w.w).some(k => left.some(y => same(y, k)));
      const first = t.pieces[0], last = t.pieces[t.pieces.length - 1];
      const nk = W.findIndex(w => ws(w) >= last.out - 0.05), nx = W[nk], pn = W[nk - 1];
      if (nx && pn && !u.has(nk) && ws(nx) - +pn.e < K.AUDIT_GAP && !endsSent(pn) && inLeft(nx)) out.push({ frame: f.n, kind: 'tail', at: last.out, note: `đuôi có thể cụt: bỏ “${W.slice(nk, nk + 6).map(w => w.w).join(' ')}”` });
      let pk = -1; W.forEach((w, i) => { if (+w.e <= first.in + 0.05) pk = i; });
      const pv = W[pk], pnx = W[pk + 1];
      if (pv && pnx && !u.has(pk) && ws(pnx) - +pv.e < K.AUDIT_GAP && !endsSent(pv) && inLeft(pv)) out.push({ frame: f.n, kind: 'head', at: first.in, note: `đầu có thể cụt: bỏ “${W.slice(Math.max(0, pk - 4), pk + 1).map(w => w.w).join(' ')}”` });
    }
    const last = new Map();
    for (const { f, t } of items) for (const p of t.pieces) {
      const key = t.vid + '|' + t.kind, a = last.get(key);
      if (a && p.in < a.out - 0.02) out.push({ frame: f.n, kind: 'overlap', at: p.in, note: `lặp tiếng ${r2(a.out - p.in)} s với khúc trước` });
      last.set(key, p);
    }
    return out;
  }

  // ---------- S41 M280: video trùng cảnh ----------
  const unhex = h => { const a = []; for (let i = 0; i + 1 < String(h).length; i += 2) a.push(parseInt(h.slice(i, i + 2), 16)); const m = a.reduce((n, x) => n + x, 0) / (a.length || 1), sd = Math.sqrt(a.reduce((n, x) => n + (x - m) * (x - m), 0) / (a.length || 1)) || 1; return a.map(x => (x - m) / sd); };
  /** Độ giống hai chữ ký (mảng khung hex 8×8 xám): trung bình hai chiều của tương quan tốt nhất từng khung, −1…1; thiếu → 0. */
  function sigSim(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || !a.length || !b.length) return 0;
    const A = a.map(unhex), B = b.map(unhex), cor = (x, y) => x.length !== y.length || !x.length ? 0 : x.reduce((n, v, i) => n + v * y[i], 0) / x.length;
    const best = (P, Q) => P.map(x => Math.max(...Q.map(y => cor(x, y)))), q = [...best(A, B), ...best(B, A)];
    return q.reduce((n, x) => n + x, 0) / q.length;
  }
  /** Nhóm video trùng cảnh (bắc cầu, sim ≥ K.DUP) → Map id → id đại diện; video không có chữ ký là nhóm riêng. */
  function dupGroups(videos) {
    const V = (videos || []).filter(v => v && v.id), g = new Map(V.map(v => [v.id, v.id])), root = id => { while (g.get(id) !== id) id = g.get(id); return id; };
    for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) if (V[i].sig && V[j].sig && sigSim(V[i].sig, V[j].sig) >= K.DUP) { const a = root(V[i].id), b = root(V[j].id); if (a !== b) g.set(b, a); }
    return new Map(V.map(v => [v.id, root(v.id)]));
  }
  /**
   * Xếp lại các khúc hình của một khúc voice off để không hai khúc cùng nhóm liền nhau (kể cả khúc ngay trước / sau khúc voice off).
   * Tham lam: mỗi chỗ lấy khúc đầu tiên khác nhóm với khúc trước (chỗ cuối: khác cả khúc sau); không có thì giữ thứ tự.
   */
  function spread(vis, grp, prev, next) {
    const L = vis.slice(), out = []; let p = prev;
    while (L.length) {
      const last = L.length === 1, ok = x => grp(x.vid) !== p && (!last || next == null || grp(x.vid) !== next);
      let k = L.findIndex(ok); if (k < 0) k = L.findIndex(x => grp(x.vid) !== p); if (k < 0) k = 0;
      if (L.length === 2 && k === 0 && next != null && grp(L[1].vid) === next && grp(L[0].vid) !== next && grp(L[1].vid) !== p) k = 1;
      const [x] = L.splice(k, 1); out.push(x); p = grp(x.vid);
    }
    return out;
  }

  // ---------- dựng ----------
  /** Khoảng không lời của video (bỏ lời ± 0,3 s, 0,5 s đầu file và vùng đã dùng) → [[a, b]] theo giờ. */
  /**
   * S41 M277: hết vùng hình dùng được của video: bỏ EDGE cuối file (hạ máy); video có ≥ 3 chữ thì không lấy hình sau khi người nói
   * xong (cuối tiếng cuối + END_PAD, cuối tiếng = lớn hơn của voiced và chữ cuối).
   */
  function usableEnd(v) {
    const d = vdur(v); if (!(d > 0)) return d;
    let end = d - K.EDGE; const W = v.words || [];
    if (W.length >= 3) { const vo = v.voiced || [], last = Math.max(...W.map(w => +w.e), vo.length ? vo[vo.length - 1][1] : 0); end = Math.min(end, last + K.END_PAD); }
    return r2(end);
  }
  /** S41 M279: video có lời (≥ 3 chữ) → hình của nó là người đang nói; chỉ mượn phần không lời giữa các câu. */
  const talks = v => ((v && v.words) || []).length >= 3;
  /**
   * S41 M279: video có lời bỏ phần trước lời đầu, bỏ lời ± VO_PAD (0,5 s, miệng còn mấp máy); video không lời / ít chữ ± SPEECH_PAD.
   */
  function freeSpans(v, taken) {
    const d = vdur(v), W = v.words || [], tv = talks(v), pad = tv ? K.VO_PAD : K.SPEECH_PAD;
    let S = [[Math.max(Math.min(d, K.HEAD), tv ? Math.min(...W.map(w => +w.s)) : 0), usableEnd(v)]];
    const cut = (a, b) => { const n = []; for (const [x, y] of S) { if (b <= x || a >= y) { n.push([x, y]); continue; } if (a > x) n.push([x, a]); if (b < y) n.push([b, y]); } S = n; };
    for (const w of W) cut(+w.s - pad, +w.e + pad);
    for (const [a, b] of taken || []) cut(a, b);
    return S.filter(([a, b]) => b - a >= 0.2).map(([a, b]) => [r2(a), r2(b)]);
  }
  /**
   * Kế hoạch (đã chỉnh: sents[].on / take) → { clips: [{ vid, in, out, mute, frame }], voice: [{ t0, in, out }], words: [{w,s,e}]
   * theo giờ mới, duration, fillers: [{ vid, in, out }], warn }. Direct: hình + tiếng của chính file. Câu voice off liền nhau = một
   * khúc: lời nối liền ở track voice off, hình (S41 M279, không dùng lại khúc đã dùng) = phần không lời của file SOURCE của
   * frame (chia đều; mọi frame lấy SOURCE trước) → B-roll thuần → phần không lời của video có lời ở frame khác; hết hình thì
   * cảnh báo và lặp một khúc không lời (stretch). Phần không lời ≥ 1,5 s chưa dùng của mọi video (trừ file voice off) → fillers.
   */
  function assemble(plan, videos) {
    const V = videos || [], vOf = id => V.find(v => v.id === id), out = { clips: [], voice: [], words: [], fillers: [], warn: [], fixes: [] };
    const taken = new Map(), tk = id => { if (!taken.has(id)) taken.set(id, []); return taken.get(id); };
    // S41 M345: sao chép khúc rồi cắt chỗ chồng giờ giữa hai khúc liền nhau cùng video (không sửa kế hoạch gốc)
    const frames = ((plan && plan.frames) || []).map(f => ({ ...f, sents: f.sents.map(s => { const t = s.takes && s.takes[s.take]; if (!t) return s; const takes = s.takes.slice(); takes[s.take] = { ...t, pieces: t.pieces.map(p => ({ ...p })) }; return { ...s, takes }; }) }));
    for (const x of trimOverlap(frames)) out.fixes.push({ frame: x.frame, vid: x.vid, kind: 'overlap', at: x.at, note: `cắt đầu khúc ${x.d} s để không lặp tiếng` });
    for (const f of frames) for (const s of f.sents) { const t = s.on && s.takes[s.take]; if (t && t.kind === 'direct') for (const p of t.pieces) tk(t.vid).push([p.in, p.out]); }
    const spans = new Map(), sp = id => { if (!spans.has(id)) spans.set(id, vOf(id) ? freeSpans(vOf(id), tk(id)) : []); return spans.get(id); };
    // S41 M280: video trùng cảnh = một nhóm; khúc hình lấy ở một video thì các video cùng nhóm không lấy lại đoạn giờ đó
    const G = dupGroups(V), grp = id => G.get(id) || id, mates = id => V.filter(v => v.id !== id && grp(v.id) === grp(id)).map(v => v.id);
    const block = (id, a, b) => { for (const m of mates(id)) { const S = sp(m), n = []; for (const [x, y] of S) { if (b <= x || a >= y) { n.push([x, y]); continue; } if (a - x >= 0.2) n.push([x, r2(a)]); if (y - b >= 0.2) n.push([r2(b), y]); } S.splice(0, S.length, ...n); } };
    const grab = (id, want) => { // lấy tối đa `want` giây hình không lời đầu tiên còn lại của video id; _e = cuối vùng (kéo dài)
      const S = sp(id), got = [];
      while (want > 0.05 && S.length) {
        const [a, b] = S[0], len = Math.min(b - a, want);
        if (len < K.MIN_VIS && b - a >= K.MIN_VIS && want >= K.MIN_VIS) { S.shift(); continue; }
        got.push({ vid: id, in: r2(a), out: r2(a + len), _e: b }); want -= len; block(id, a, a + len);
        if (b - (a + len) < K.MIN_VIS) S.shift(); else { S[0] = [r2(a + len), b]; got[got.length - 1]._e = r2(a + len); }
      }
      return got;
    };
    const sum = g => g.reduce((n, x) => n + x.out - x.in, 0);
    // S41 M281: rw của lần nói (chữ lần đầu gắn lại vào lần nói lại) thay giờ chữ gốc
    const wAt = (id, rw) => { const R = new Map((rw || []).map(([i, s, e]) => [i, { s, e }])); return ((vOf(id) || {}).words || []).map((w0, i) => (R.has(i) ? { w: w0.w, ...R.get(i) } : w0)); };
    const inP = inSpan;
    const wordsIn = (id, a, b, t, rw, fx) => { wAt(id, rw).forEach((w, i) => { if (inP(w, a, b)) out.words.push({ w: fx && fx.has(i) ? fx.get(i) : w.w, s: r2(t + Math.max(ws(w), a) - a), e: r2(t + +w.e - a) }); }); };
    // S41 M283: chữ whisper nghe sai lệch dấu / một chữ cái so với câu kịch bản → phụ đề lấy chữ kịch bản
    const fxOf = (s, t) => { const W = wAt(t.vid, t.rw), idx = W.map((w, i) => i).filter(i => t.pieces.some(p => inP(W[i], p.in, p.out))), fx = scriptText(s.text, (vOf(t.vid) || {}).words || [], idx); if (fx.size) out.fixes.push({ frame: s._f, vid: t.vid, kind: 'text', n: fx.size, note: [...fx.entries()].map(([i, w]) => `${((vOf(t.vid) || {}).words || [])[i].w} → ${w}`).join(', ') }); return fx; };
    const refd = id => frames.some(f => f.refs.includes(id));
    // S41 M279: cảnh trám cho voice off: video không lời (không frame nào dùng trước) → phần không lời của video có lời ở frame khác
    const pool = R => { const free = V.filter(v => v.id !== plan.voice && !R.includes(v.id)), by = L => [...L.filter(v => !refd(v.id)), ...L.filter(v => refd(v.id))]; return [...by(free.filter(v => !talks(v))), ...by(free.filter(talks))].map(v => v.id); };
    let T = 0; const items = []; // { clips } (dẫn trực tiếp) | { run: { f, R, D, vis, left } } (voice off), theo thứ tự dựng
    for (const f of frames) {
      const S = f.sents.map(s => ({ s, t: s.on ? s.takes[s.take] : null })).filter(x => x.t);
      for (const { t } of S) { // S41 M277: ghi việc app tự sửa
        if (t.restart != null) out.fixes.push({ frame: f.n, vid: t.vid, kind: 'restart', at: t.restart, note: `bỏ lần nói trước, lấy lần nói lại từ ${r2(t.restart)} s` });
        if (t.padded) out.fixes.push({ frame: f.n, vid: t.vid, kind: 'pad', at: t.s, note: 'mép khúc nới theo tiếng thật' });
      }
      for (let i = 0; i < S.length;) {
        const t = S[i].t;
        if (t.kind === 'direct') { const cl = [], fx = fxOf({ text: S[i].s.text, _f: f.n }, t); for (const p of t.pieces) { cl.push({ vid: t.vid, in: p.in, out: p.out, frame: f.n }); wordsIn(t.vid, p.in, p.out, T, t.rw, fx); T = r2(T + p.out - p.in); } items.push({ clips: cl }); i++; continue; }
        let run = []; while (i < S.length && S[i].t.kind === 'voice') { const fx = fxOf({ text: S[i].s.text, _f: f.n }, S[i].t); run = run.concat(S[i].t.pieces.map(p => ({ ...p, vid: S[i].t.vid, rw: S[i].t.rw, fx }))); i++; }
        const D = r2(run.reduce((n, p) => n + p.out - p.in, 0)); let t0 = T;
        for (const p of run) { out.voice.push({ vid: p.vid, t0: r2(t0), in: p.in, out: p.out, frame: f.n }); wordsIn(p.vid, p.in, p.out, t0, p.rw, p.fx); t0 = r2(t0 + p.out - p.in); }
        // lượt 1: phần không lời của SOURCE của frame (chia đều, rồi phần còn lại)
        // S41 M280: SOURCE trùng cảnh (C0002 / C0003) chia như một video: mỗi nhóm một phần, lấy liền ở video đầu nhóm
        const R = f.refs.filter(id => vOf(id)), vis = []; let left = D;
        const U = []; for (const id of R) { const u = U.find(x => grp(x[0]) === grp(id)); if (u) u.push(id); else U.push([id]); }
        U.forEach((u, k) => { let want = Math.min(left, left / (U.length - k)); for (const id of u) if (want > 0.05) { const g = grab(id, want); vis.push(...g); want = r2(want - sum(g)); left = r2(left - sum(g)); } });
        for (const id of R) if (left > 0.05) { const g = grab(id, left); vis.push(...g); left = r2(left - sum(g)); }
        items.push({ run: { f, R, D, vis, left } });
        T = r2(Math.max(T + D, t0));
      }
    }
    // lượt 2 (sau khi mọi frame đã lấy SOURCE của mình): frame thiếu hình mượn cảnh trám, không lấy lại khúc đã dùng
    for (const { run: r } of items) {
      if (!r || r.left <= 0.05) continue;
      const { f, R, D, vis } = r;
      const used = () => new Set([...R, ...vis.map(x => x.vid)].map(grp)), P0 = pool(R); // S41 M280: mượn nhóm cảnh chưa có trong khúc trước
      const P = [...P0.filter(id => !used().has(grp(id))), ...P0.filter(id => used().has(grp(id)))];
      for (const id of P) if (r.left > 0.05) { const g = grab(id, r.left); vis.push(...g); r.left = r2(r.left - sum(g)); }
      if (r.left < D && vis.some(x => !R.includes(x.vid))) out.warn.push(`Frame ${f.n}: hình SOURCE thiếu, lấy thêm cảnh trám`);
      if (r.left > 0.05 && vis.length) { const L = vis[vis.length - 1], ext = Math.max(0, Math.min(r.left, (L._e != null ? L._e : L.out) - L.out)); L.out = r2(L.out + ext); r.left = r2(r.left - ext); }
      if (r.left > 0.05) { // hết hình chưa dùng: lặp một khúc không lời (ưu tiên video không lời), báo
        out.warn.push(`Frame ${f.n}: thiếu ${r.left.toFixed(1)} s hình cho voice off`);
        let src = null;
        for (const id of [...pool(R).filter(id => !talks(vOf(id))), ...R, ...pool(R).filter(id => talks(vOf(id)))]) { const sp0 = freeSpans(vOf(id), []).filter(([a, b]) => b - a >= K.MIN_VIS).sort((x, y) => (y[1] - y[0]) - (x[1] - x[0]))[0]; if (sp0) { src = { vid: id, a: sp0[0], b: sp0[1] }; break; } }
        if (src) while (r.left > 0.05) { const len = Math.min(src.b - src.a, r.left); vis.push({ vid: src.vid, in: src.a, out: r2(src.a + len), stretch: true }); r.left = r2(r.left - len); }
        else { const L = vis[vis.length - 1] || (R[0] && { vid: R[0], in: 0, out: 0 }); if (L) vis.push({ vid: L.vid, in: Math.max(0, r2(L.out - r.left)), out: r2(Math.max(L.out, r.left)), stretch: true }); }
      }
    }
    items.forEach((it, i) => { // S41 M280: không để hai khúc cùng nhóm cảnh liền nhau
      if (!it.run || it.run.vis.length < 2) return;
      const prevIt = items[i - 1], nextIt = items[i + 1];
      const prev = prevIt ? (prevIt.clips ? prevIt.clips[prevIt.clips.length - 1] : prevIt.run.vis[prevIt.run.vis.length - 1]) : null;
      const next = nextIt ? (nextIt.clips ? nextIt.clips[0] : nextIt.run.vis[0]) : null;
      it.run.vis = spread(it.run.vis, grp, prev ? grp(prev.vid) : null, next ? grp(next.vid) : null);
    });
    for (const it of items) {
      if (it.clips) { out.clips.push(...it.clips); continue; }
      for (const x of it.run.vis) { const c = { vid: x.vid, in: x.in, out: x.out, mute: true, frame: it.run.f.n }; if (x.stretch) c.stretch = true; out.clips.push(c); }
    }
    out.duration = T;
    const tailed = new Set(); // hình tắt tiếng lấy từ video có lời đã bị cắt đuôi (sau lời + END_PAD / EDGE cuối file)
    for (const c of out.clips) { const v = c.mute && vOf(c.vid), k = c.frame + ':' + c.vid; if (v && !tailed.has(k) && (v.words || []).length >= 3 && vdur(v) > 0 && usableEnd(v) < vdur(v) - K.EDGE - 0.01) { tailed.add(k); out.fixes.push({ frame: c.frame, vid: c.vid, kind: 'tail', at: usableEnd(v), note: `không lấy hình sau lời (từ ${usableEnd(v)} s)` }); } }
    // S41 M275: bỏ EDGE giây đầu / cuối file (bấm quay, hạ máy: hình rung), chỉ giữ khúc không lời còn ≥ FILL giây
    for (const v of V) if (v.id !== plan.voice) { const d = vdur(v); for (const [a0, b0] of sp(v.id)) { const a = r2(Math.max(a0, K.EDGE)), b = r2(d > 0 ? Math.min(b0, d - K.EDGE) : b0); if (b - a >= K.FILL) out.fillers.push({ vid: v.id, in: a, out: b }); } }
    out.words.sort((a, b) => a.s - b.s);
    return out;
  }
  /** S41 M277: fixes → một dòng "Tự sửa: N lần nói lại, M đuôi dư, K mép nới" ('' khi không có). */
  function fixSummary(fixes) {
    const n = k => (fixes || []).filter(f => f.kind === k).length, P = [[n('restart'), 'lần nói lại'], [n('tail'), 'đuôi dư'], [n('pad'), 'mép nới'], [(fixes || []).filter(f => f.kind === 'text').reduce((k, f) => k + (f.n || 1), 0), 'chữ phụ đề theo kịch bản']].filter(x => x[0]).map(x => `${x[0]} ${x[1]}`);
    return P.length ? 'Tự sửa: ' + P.join(', ') : '';
  }
  /** S50 M394: câu phải hỏi người dùng trước khi dựng: chưa có lần nói nào, hoặc đang dùng lần nói khác kịch bản mà chưa tự chọn. */
  function doubts(plan) {
    return ((plan && plan.frames) || []).flatMap(f => f.sents.map(s => {
      const miss = !s.takes[s.take], weak = !miss && s.on && s.weak && s.by !== 'tay';
      return (miss && !s.takes.length) || weak ? `Frame ${f.n}: ${weak ? 'lời nói khác kịch bản' : 'chưa thấy lời'} “${String(s.text).slice(0, 50)}”` : null;
    }).filter(Boolean));
  }
  /** Tóm tắt kế hoạch cho UI: số câu đã khớp / thiếu, số khúc direct / voice. */
  function stats(plan) {
    const S = ((plan && plan.frames) || []).flatMap(f => f.sents);
    return { sents: S.length, on: S.filter(s => s.on && s.takes[s.take]).length, miss: S.filter(s => !s.takes[s.take]).length, weak: S.filter(s => s.on && s.weak && s.takes[s.take]).length, direct: S.filter(s => s.on && (s.takes[s.take] || {}).kind === 'direct').length, voice: S.filter(s => s.on && (s.takes[s.take] || {}).kind === 'voice').length };
  }

  // ---------- Claude (robust-llm) ----------
  const pick = (o, keys) => { if (!o || typeof o !== 'object') return undefined; for (const k of keys) if (o[k] != null) return o[k]; return undefined; };
  const num = x => { const n = typeof x === 'string' ? parseInt(x, 10) : +x; return Number.isFinite(n) ? n : null; };
  /** Đề bài cho Claude: từng frame, câu, các lần nói (đánh số từ 1) kèm lời nghe được; Claude chọn lần nói cho từng câu. */
  // S41 M275: lời nghe của lần nói kèm giờ bắt đầu từng chữ ("chữ@giây"), chữ kéo dài ghi "chữ@a–b(kéo dài)", tối đa 80 chữ
  function timedOf(t, videos) {
    const v = (videos || []).find(x => x.id === t.vid); if (!v || !(v.words || []).length) return String(t.text || '').slice(0, 220);
    return v.words.filter(w => +w.e > t.s + .01 && +w.s < t.e - .01).slice(0, 80).map(w => (+w.e - +w.s > K.LONG_W ? `${w.w}@${r2(+w.s)}–${r2(+w.e)}(kéo dài)` : `${w.w}@${r2(+w.s)}`)).join(' ');
  }
  function prompt(plan, videos) {
    const name = id => ((videos || []).find(v => v.id === id) || {}).name || id;
    const body = plan.frames.map(f => `Frame ${f.n}${f.hint ? ` (${f.hint === 'direct' ? 'dẫn trực tiếp' : f.hint === 'voice' ? 'voice off' : 'trộn dẫn trực tiếp + voice off'})` : ''} · SOURCE ${f.src || '—'}${f.note ? ` · ghi chú: ${f.note.slice(0, 160)}` : ''}\n`
      + f.sents.map((s, i) => `  Câu ${i + 1}: "${s.text}"\n${s.takes.length ? s.takes.map((t, k) => `    lần ${k + 1}${k === s.take ? ' [luật chọn]' : ''}: ${t.kind === 'voice' ? 'voice off' : 'trực tiếp'} ${name(t.vid)} ${t.s}–${t.e}s · phủ ${Math.round(t.cov * 100)}% · nghe: "${timedOf(t, videos)}"`).join('\n') : '    (không thấy lần nói nào)'}`).join('\n')).join('\n');
    return `Bạn là dựng phim. Source gốc có nhiều đoạn nói hỏng rồi nói lại. Với từng câu kịch bản dưới đây, chọn lần nói dùng cho bản dựng: đủ câu, không vấp, đúng chữ kịch bản; nhiều lần ngang nhau thì lấy lần sau (nói lại để sửa). Frame dẫn trực tiếp ưu tiên lần nói "trực tiếp", frame voice off ưu tiên "voice off".\n`
      + 'Trong lần nói đã chọn mà người nói vấp, dừng rồi nói lại (cụm chữ lặp, câu bỏ dở, chữ "kéo dài" bất thường là chỗ whisper nuốt đoạn vấp) thì ghi "cut": các khoảng giây [từ, đến] cần bỏ, giữ lần nói lại cuối cùng. "chữ@giây" là giờ bắt đầu của chữ.\n\n'
      + `${body}\n\n`
      + 'Chỉ trả JSON, không giải thích ngoài JSON: {"picks":[{"frame":1,"sent":1,"take":2,"cut":[[8.6,12.0]],"why":"lần 1 vấp"}],"note":"một câu tóm tắt"}. take = số lần nói (từ 1), null = bỏ câu này; không có chỗ vấp thì bỏ "cut". Lý do ≤ 12 chữ tiếng Việt.';
  }
  /**
   * S41 M275: khúc cắt Claude ghi trong lần nói t ([[a, b]] giây) → pieces mới, hoặc null khi không có / không hợp lệ: khoảng phải
   * nằm trong lần nói, mỗi khoảng ≥ 0,1 s, tổng bỏ ≤ CUT_MAX lời của lần nói, còn lại ít nhất một khúc ≥ 0,1 s.
   */
  function cutPieces(t, cuts) {
    if (!Array.isArray(cuts) || !cuts.length) return null;
    const C = cuts.filter(c => c && typeof c === 'object').map(c => (Array.isArray(c) ? c : [c.from ?? c.s ?? c.in, c.to ?? c.e ?? c.out]).map(Number)).filter(c => c.length === 2 && c.every(Number.isFinite) && c[1] - c[0] >= 0.1 && c[0] >= t.s - .1 && c[1] <= t.e + .1);
    if (!C.length) return null;
    let P = t.pieces.map(p => ({ in: p.in, out: p.out }));
    for (const [a, b] of C) P = P.flatMap(p => (b <= p.in || a >= p.out ? [p] : [...(a > p.in ? [{ in: p.in, out: r2(a) }] : []), ...(b < p.out ? [{ in: r2(b), out: p.out }] : [])]));
    P = P.filter(p => p.out - p.in >= 0.1);
    const len = Q => Q.reduce((n, p) => n + p.out - p.in, 0);
    return P.length && len(t.pieces) - len(P) <= K.CUT_MAX * len(t.pieces) + .01 ? P : null;
  }
  /**
   * Văn bản Claude → kế hoạch mới (chỉ đổi take / on / cut của câu, kèm why, by 'claude'), hoặc ném lỗi (askJSON hỏi lại). Kiểm bằng luật:
   * lần nói Claude chọn phải phủ ≥ 0,5 câu (hoặc bằng lần luật chọn khi lời khác kịch bản), không thì giữ lần luật chọn; Claude bỏ câu mà luật thấy lần nói phủ ≥ 0,8 thì giữ.
   */
  function fromClaude(raw, plan, looseJSON) {
    const o = typeof raw === 'string' ? looseJSON(raw) : raw, list = Array.isArray(o) ? o : pick(o, ['picks', 'choices', 'items', 'sentences', 'chon']);
    if (!Array.isArray(list)) throw new Error('thiếu danh sách "picks"');
    const P = JSON.parse(JSON.stringify(plan)); let n = 0;
    for (const it of list) {
      const f = P.frames.find(x => x.n === num(pick(it, ['frame', 'f', 'khung']))), s = f && f.sents[(num(pick(it, ['sent', 'sentence', 's', 'cau'])) || 0) - 1];
      if (!s) continue;
      const tv = pick(it, ['take', 'lan', 'pick', 'choice']), why = String(pick(it, ['why', 'reason', 'ly_do']) || '').slice(0, 120);
      if (tv === null || tv === 'null' || tv === 0 || tv === false) {
        if (!(s.takes[s.take] && s.takes[s.take].cov >= 0.8)) { s.on = false; s.why = why || 'Claude bỏ câu này'; s.by = 'claude'; n++; }
        continue;
      }
      const k = (num(tv) || 0) - 1, t = s.takes[k];
      if (!t || t.cov < Math.min(0.5, s.takes[s.take] ? s.takes[s.take].cov : 0.5)) continue; // không kém 0,5 (hoặc lần luật chọn khi lời khác kịch bản)
      s.take = k; s.kind = t.kind; s.on = true; s.why = why; s.by = 'claude'; if (t.cov >= K.COVER) delete s.weak; else s.weak = true; n++;
      const cut = cutPieces(t, pick(it, ['cut', 'cuts', 'drop', 'bo'])); if (cut) { t.pieces = cut; t.s = cut[0].in; t.e = cut[cut.length - 1].out; t.cut = true; }
    }
    if (!n) throw new Error('danh sách "picks" không khớp câu nào (frame, sent, take)');
    return { ...P, by: 'claude', note: String(pick(o, ['note', 'summary', 'tom_tat']) || '').slice(0, 300) };
  }

  const T = { K, fold, norm, sentences, keysOf, refsOf, modeHint, framesOf, align, piecesOf, takesOf, pickTake, pickLoose, voiceOf, planScript, audit, trimOverlap, rewordRestart, freeSpans, usableEnd, voicedFromDb, envOf, fixSummary, scriptText, assemble, stats, doubts, sigSim, dupGroups, spread, prompt, fromClaude, cutPieces, ws };
  if (typeof module === 'object' && module.exports) module.exports = T;
  else root.ScriptCutCore = T;
})(typeof window !== 'undefined' ? window : globalThis);
