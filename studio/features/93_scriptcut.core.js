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
// Một video = { id, name, file, seq, dur, words [{w,s,e}] } như 93_mergetakes.core.js.
'use strict';
(function (root) {
  const r2 = v => Math.round(v * 100) / 100;
  const fold = s => String(s == null ? '' : s).toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const norm = w => fold(w).replace(/[^a-z0-9]/g, '');
  const vdur = v => (+v.dur > 0 ? +v.dur : v.seq && v.seq.count && v.seq.fps ? v.seq.count / v.seq.fps : 0);
  const K = { MATCH: 2, MISS: -1, GAP: -1, COVER: 0.6, LOOSE: 0.4, NEAR: 0.15, STUMBLE: 3, GAP_S: 0.35, PAD: 0.08, MIN_VIS: 0.8, FILL: 1.5, HEAD: 0.5, SPEECH_PAD: 0.3, EDGE: 0.4, LONG_W: 1.2, WORD_MAX: 0.45, CUT_MAX: 0.6 };

  // ---------- kịch bản → frame ----------
  /** Lời một frame → câu: tách ở . ! ? … và xuống dòng; bỏ ngoặc kép bao ngoài. */
  function sentences(say) {
    return String(say || '').replace(/\r/g, '').split(/(?<=[.!?…])\s+|\n+/).map(s => s.replace(/^[\s"“”'‘’]+|[\s"“”'‘’]+$/g, '').trim())
      .filter(s => toks(s).length).map(text => ({ text, toks: toks(text) }));
  }
  // S41 M275: chữ dài bất thường (> LONG_W) = whisper nuốt đoạn vấp / nói lại vào một chữ → chữ thật là WORD_MAX giây cuối
  const ws = w => (+w.e - +w.s > K.LONG_W ? r2(+w.e - K.WORD_MAX) : +w.s);
  const toks = text => String(text || '').split(/\s+/).map(norm).filter(Boolean);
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
  const same = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && lev1(a, b));
  /** Lời đã chép → token có chỉ số chữ gốc (chữ chỉ có dấu câu bỏ). */
  function tokWords(words) { const t = [], wi = []; (words || []).forEach((w, i) => { const k = norm(w && w.w); if (k) { t.push(k); wi.push(i); } }); return { t, wi }; }
  /**
   * Smith-Waterman: câu a (token) với lời b (token), cột bị che (mask[j]) không khớp được. → { score, j0, j1, hit: Set(j khớp), n: số
   * token câu khớp } hoặc null.
   */
  function align(a, b, mask) {
    const n = a.length, m = b.length; if (!n || !m) return null;
    const H = new Float64Array((n + 1) * (m + 1)), at = (i, j) => i * (m + 1) + j; let best = 0, bi = 0, bj = 0;
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
      if (mask && mask[j - 1]) { H[at(i, j)] = 0; continue; }
      const d = H[at(i - 1, j - 1)] + (same(a[i - 1], b[j - 1]) ? K.MATCH : K.MISS), u = H[at(i - 1, j)] + K.GAP, l = H[at(i, j - 1)] + K.GAP;
      const h = Math.max(0, d, u, l); H[at(i, j)] = h;
      if (h > best) { best = h; bi = i; bj = j; }
    }
    if (!best) return null;
    const hit = new Set(); let i = bi, j = bj, j0 = bj - 1, cnt = 0;
    while (i > 0 && j > 0 && H[at(i, j)] > 0) {
      const h = H[at(i, j)], ok = same(a[i - 1], b[j - 1]);
      if (h === H[at(i - 1, j - 1)] + (ok ? K.MATCH : K.MISS)) { if (ok) { hit.add(j - 1); cnt++; } j0 = j - 1; i--; j--; }
      else if (h === H[at(i - 1, j)] + K.GAP) i--;
      else { j0 = j - 1; j--; }
    }
    return { score: best, j0, j1: bj - 1, hit, n: cnt };
  }
  /**
   * Khúc giữ của một lần nói: từ chữ khớp đầu tới chữ khớp cuối, bỏ run ≥ 3 chữ chèn không khớp (nói vấp / nói lại giữa câu), tách ở
   * lặng > 0,35 s; mỗi khúc chừa 0,08 s hai đầu nhưng không lấn chữ bên cạnh. → [{ in, out, w: [chỉ số chữ] }].
   */
  function piecesOf(words, wi, j0, j1, hit) {
    const keep = [], tk = x => norm(words[wi[x]] && words[wi[x]].w);
    // S41 M275: cụm chèn [j, k) lặp đúng cụm ngay sau (nói lại ngay) hoặc là đầu dở của chữ sau ("mu… mụn") → bỏ, giữ lần sau
    const again = (j, k) => { const L = k - j; if (k + L - 1 > j1) return false; for (let x = 0; x < L; x++) if (!same(tk(j + x), tk(k + x))) return L === 1 && tk(j).length >= 2 && tk(k).startsWith(tk(j)) && tk(j).length < tk(k).length; return true; };
    // cụm chèn [j, k) lặp đúng L chữ đã giữ ngay trước → bỏ lần trước (đã giữ), giữ cụm này
    const before = (j, k) => { const L = k - j, n = keep.length; if (n < L) return false; for (let x = 0; x < L; x++) { const y = keep[n - L + x]; if (y == null || y !== j - L + x || !same(tk(y), tk(j + x))) return false; } return true; };
    for (let j = j0; j <= j1;) {
      if (hit.has(j)) { keep.push(j); j++; continue; }
      let k = j; while (k <= j1 && !hit.has(k)) k++;
      if (k - j >= K.STUMBLE) keep.push(null); // nói vấp: cắt
      else if (again(j, k)) keep.push(null); // nói lại ngay sau: bỏ lần này
      else if (before(j, k)) { keep.splice(keep.length - (k - j), k - j, null); for (let x = j; x < k; x++) keep.push(x); }
      else for (let x = j; x < k; x++) keep.push(x); // chèn ngắn (whisper nghe lệch, từ đệm): giữ cho liền câu
      j = k;
    }
    const out = []; let cur = null;
    const W = i => words[wi[i]];
    for (const j of keep) {
      if (j == null) { cur = null; continue; }
      const w = W(j);
      if (cur && ws(w) - +words[cur.w[cur.w.length - 1]].e <= K.GAP_S) cur.w.push(wi[j]);
      else { cur = { w: [wi[j]] }; out.push(cur); }
    }
    return out.map(p => {
      const a = words[p.w[0]], b = words[p.w[p.w.length - 1]], prev = words[p.w[0] - 1], next = words[p.w[p.w.length - 1] + 1];
      const a0 = ws(a), lo = prev ? Math.min(a0, (+prev.e + a0) / 2) : 0, hi = next ? Math.max(+b.e, (+b.e + ws(next)) / 2) : Infinity;
      return { in: r2(Math.max(0, lo, a0 - K.PAD)), out: r2(Math.min(hi, +b.e + K.PAD)), w: p.w };
    }).filter(p => p.out - p.in >= 0.1);
  }
  /** Mọi lần nói câu `sent` trong lời video v (che vùng đã lấy, used = Set chỉ số chữ đã dùng) → [{ vid, cov, s, e, pieces, text }] theo giờ. */
  function takesOf(sent, v, used, { max = 6, minCov = 0.35 } = {}) {
    const a = toks(sent.text), { t, wi } = tokWords(v.words); if (!a.length || !t.length) return [];
    const mask = new Uint8Array(t.length); if (used) t.forEach((_, j) => { if (used.has(wi[j])) mask[j] = 1; });
    const out = [];
    for (let k = 0; k < max * 2 && out.length < max; k++) {
      const al = align(a, t, mask); if (!al || al.score < Math.max(4, a.length * 0.6)) break;
      for (let j = al.j0; j <= al.j1; j++) mask[j] = 1;
      const cov = r2(Math.min(1, al.n / a.length));
      if (cov < minCov) continue;
      const pieces = piecesOf(v.words, wi, al.j0, al.j1, al.hit); if (!pieces.length) continue;
      const text = pieces.flatMap(p => p.w.map(i => v.words[i].w)).join(' ');
      out.push({ vid: v.id, cov, s: pieces[0].in, e: pieces[pieces.length - 1].out, pieces: pieces.map(p => ({ in: p.in, out: p.out })), wi: [wi[al.j0], wi[al.j1]], text: text.slice(0, 400) });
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
      for (const s0 of f.sents) {
        const direct = F[fi].refs.flatMap(id => (vOf(id) ? takesOf(s0, vOf(id), U(id)).map(t => ({ ...t, kind: 'direct' })) : []));
        let takes = direct, take = pickTake(direct);
        if (take >= 0) { // chọn trong các file SOURCE: lần cuối của file có lần nói trọn nhất
          const best = Math.max(...direct.map(t => t.cov)), cand = direct.map((t, i) => [t, i]).filter(([t]) => t.cov >= K.COVER && t.cov >= best - K.NEAR);
          take = cand[cand.length - 1][1];
        }
        if (voice && vOf(voice)) {
          const vt = takesOf(s0, vOf(voice), U(voice)).map(t => ({ ...t, kind: 'voice' }));
          takes = [...direct, ...vt];
          if (take < 0) { const k = pickTake(vt); if (k >= 0) take = direct.length + k; }
        }
        let weak = false;
        if (take < 0) { // lời khác kịch bản: lấy lần gần nhất (file SOURCE trước), đánh dấu để người dùng nghe lại
          const kd = pickLoose(direct), kv = kd < 0 ? pickLoose(takes.slice(direct.length)) : -1;
          take = kd >= 0 ? kd : kv >= 0 ? direct.length + kv : -1; weak = take >= 0;
        }
        const t = takes[take];
        if (t) { const w = vOf(t.vid).words; for (const p of t.pieces) w.forEach((x, i) => { if (ws(x) >= p.in - .01 && +x.e <= p.out + .01) U(t.vid).add(i); }); }
        const short = `“${s0.text.slice(0, 40)}${s0.text.length > 40 ? '…' : ''}”`;
        if (!t) warn.push(`Frame ${f.n}: chưa thấy lời ${short}`); else if (weak) warn.push(`Frame ${f.n}: lời nói khác kịch bản, nghe lại ${short}`);
        F[fi].sents.push({ text: s0.text, takes, take, on: take >= 0, kind: t ? t.kind : 'miss', ...(weak ? { weak: true } : {}) });
      }
    });
    if (!voice && F.some(f => f.hint === 'voice' || f.hint === 'mixed')) warn.push('Chưa nhận ra file voice off: thêm video thu lời vào dự án hoặc ghi số file ở tiêu đề cột (VOICE OFF: 1263)');
    return { mode: 'script', by: 'script', voice, frames: F, warn };
  }

  // ---------- dựng ----------
  /** Khoảng không lời của video (bỏ lời ± 0,3 s, 0,5 s đầu file và vùng đã dùng) → [[a, b]] theo giờ. */
  function freeSpans(v, taken) {
    const d = vdur(v); let S = [[Math.min(d, K.HEAD), d]];
    const cut = (a, b) => { const n = []; for (const [x, y] of S) { if (b <= x || a >= y) { n.push([x, y]); continue; } if (a > x) n.push([x, a]); if (b < y) n.push([b, y]); } S = n; };
    for (const w of v.words || []) cut(+w.s - K.SPEECH_PAD, +w.e + K.SPEECH_PAD);
    for (const [a, b] of taken || []) cut(a, b);
    return S.filter(([a, b]) => b - a >= 0.2).map(([a, b]) => [r2(a), r2(b)]);
  }
  /**
   * Kế hoạch (đã chỉnh: sents[].on / take) → { clips: [{ vid, in, out, mute, frame }], voice: [{ t0, in, out }], words: [{w,s,e}]
   * theo giờ mới, duration, fillers: [{ vid, in, out }], warn }. Direct: hình + tiếng của chính file. Câu voice off liền nhau = một
   * khúc: lời nối liền ở track voice off, hình = file SOURCE của frame (chia đều, phần không nói), thiếu thì cảnh trám, hết thì giữ
   * khúc hình cuối kéo dài. Phần không lời ≥ 1,5 s chưa dùng của mọi video (trừ file voice off) → fillers.
   */
  function assemble(plan, videos) {
    const V = videos || [], vOf = id => V.find(v => v.id === id), out = { clips: [], voice: [], words: [], fillers: [], warn: [] };
    const taken = new Map(), tk = id => { if (!taken.has(id)) taken.set(id, []); return taken.get(id); };
    const frames = (plan && plan.frames) || [];
    for (const f of frames) for (const s of f.sents) { const t = s.on && s.takes[s.take]; if (t && t.kind === 'direct') for (const p of t.pieces) tk(t.vid).push([p.in, p.out]); }
    const spans = new Map(), sp = id => { if (!spans.has(id)) spans.set(id, vOf(id) ? freeSpans(vOf(id), tk(id)) : []); return spans.get(id); };
    const grab = (id, want) => { // lấy tối đa `want` giây hình không lời đầu tiên còn lại của video id
      const S = sp(id), got = [];
      while (want > 0.05 && S.length) {
        const [a, b] = S[0], len = Math.min(b - a, want);
        if (len < K.MIN_VIS && b - a >= K.MIN_VIS && want >= K.MIN_VIS) { S.shift(); continue; }
        got.push({ vid: id, in: r2(a), out: r2(a + len) }); want -= len;
        if (b - (a + len) < K.MIN_VIS) S.shift(); else S[0] = [r2(a + len), b];
      }
      return got;
    };
    const wordsIn = (id, a, b, t) => { for (const w of (vOf(id) || {}).words || []) if (ws(w) >= a - .01 && +w.e <= b + .01) out.words.push({ w: w.w, s: r2(t + Math.max(ws(w), a) - a), e: r2(t + +w.e - a) }); };
    let T = 0;
    const pool = R => { const free = V.filter(v => v.id !== plan.voice && !R.includes(v.id)), unref = free.filter(v => !frames.some(f => f.refs.includes(v.id))); return [...unref, ...free.filter(v => !unref.includes(v))].map(v => v.id); }; // source không frame nào dùng trước, rồi phần không lời của source khác
    for (const f of frames) {
      const S = f.sents.map(s => ({ s, t: s.on ? s.takes[s.take] : null })).filter(x => x.t);
      for (let i = 0; i < S.length;) {
        const t = S[i].t;
        if (t.kind === 'direct') { for (const p of t.pieces) { out.clips.push({ vid: t.vid, in: p.in, out: p.out, frame: f.n }); wordsIn(t.vid, p.in, p.out, T); T = r2(T + p.out - p.in); } i++; continue; }
        let run = []; while (i < S.length && S[i].t.kind === 'voice') { run = run.concat(S[i].t.pieces.map(p => ({ ...p, vid: S[i].t.vid }))); i++; }
        const D = r2(run.reduce((n, p) => n + p.out - p.in, 0)); let t0 = T;
        for (const p of run) { out.voice.push({ vid: p.vid, t0: r2(t0), in: p.in, out: p.out, frame: f.n }); wordsIn(p.vid, p.in, p.out, t0); t0 = r2(t0 + p.out - p.in); }
        const R = f.refs.filter(id => vOf(id)), vis = [];
        let left = D;
        R.forEach((id, k) => { const share = left / (R.length - k); const g = grab(id, Math.min(left, share)); vis.push(...g); left = r2(left - g.reduce((n, x) => n + x.out - x.in, 0)); });
        for (const id of R) if (left > 0.05) { const g = grab(id, left); vis.push(...g); left = r2(left - g.reduce((n, x) => n + x.out - x.in, 0)); }
        if (left > 0.05) { for (const id of pool(R)) if (left > 0.05) { const g = grab(id, left); vis.push(...g); left = r2(left - g.reduce((n, x) => n + x.out - x.in, 0)); } if (left < D) out.warn.push(`Frame ${f.n}: hình SOURCE thiếu, lấy thêm cảnh trám`); }
        if (left > 0.05) {
          if (vis.length) { const L = vis[vis.length - 1], d = vdur(vOf(L.vid)); const ext = Math.min(left, d - L.out); L.out = r2(L.out + ext); left = r2(left - ext); }
          if (left > 0.05) { out.warn.push(`Frame ${f.n}: thiếu ${left.toFixed(1)} s hình cho voice off`); const src = vis[vis.length - 1] || (R[0] && { vid: R[0], in: 0, out: 0 }); if (src) vis.push({ vid: src.vid, in: Math.max(0, r2(src.out - left)), out: r2(Math.max(src.out, left)) }); }
        }
        for (const x of vis) { out.clips.push({ ...x, mute: true, frame: f.n }); T = r2(T + x.out - x.in); }
        T = r2(Math.max(T, t0));
      }
    }
    out.duration = T;
    // S41 M275: bỏ EDGE giây đầu / cuối file (bấm quay, hạ máy: hình rung), chỉ giữ khúc không lời còn ≥ FILL giây
    for (const v of V) if (v.id !== plan.voice) { const d = vdur(v); for (const [a0, b0] of sp(v.id)) { const a = r2(Math.max(a0, K.EDGE)), b = r2(d > 0 ? Math.min(b0, d - K.EDGE) : b0); if (b - a >= K.FILL) out.fillers.push({ vid: v.id, in: a, out: b }); } }
    out.words.sort((a, b) => a.s - b.s);
    return out;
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

  const T = { K, fold, norm, sentences, keysOf, refsOf, modeHint, framesOf, align, piecesOf, takesOf, pickTake, pickLoose, voiceOf, planScript, freeSpans, assemble, stats, prompt, fromClaude, cutPieces, ws };
  if (typeof module === 'object' && module.exports) module.exports = T;
  else root.ScriptCutCore = T;
})(typeof window !== 'undefined' ? window : globalThis);
