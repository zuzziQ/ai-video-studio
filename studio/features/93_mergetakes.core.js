// S41 M266: lõi thuần của bảng Ghép cảnh quay (studio/features/93_mergetakes.js, route studio/routes/93_mergetakes.mjs,
// job nền `merge_takes` = scripts/merge_takes.mjs). Không DOM, không gọi Claude. Chạy trong trình duyệt (window.MergeTakesCore)
// và trong Node (module.exports) cho job và scripts/tests/s41_mergetakes.test.mjs.
//
// Một video = { id ('v1'…), name, file (đường dẫn trong dự án của file có tiếng), seq {seq,fps,count}, dur, shot (ISO giờ quay
// trong metadata, null nếu không có), words [{w,s,e}] (giờ của nguồn), scriptPos (đoạn kịch bản đầu tiên video khớp, null) }.
// Kế hoạch = { by: 'claude'|'script'|'speech'|'time'|'name', rows: [{ id, on, reason, trim: {in,out,why}|null, group, best }],
// groups: [{ id, ids, best, why }] }. Take còn lại trong nhóm: on = false (tắt, không xoá).
'use strict';
(function (root) {
  const r2 = v => Math.round(v * 100) / 100;
  const fold = s => String(s == null ? '' : s).toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const norm = w => fold(w).replace(/[^a-z0-9]/g, '');
  const toks = words => (words || []).map(w => norm(w && w.w != null ? w.w : w)).filter(Boolean);
  const FILLER = new Set(['o', 'a', 'um', 'uhm', 'uh', 'u', 'hmm', 'ah', 'eh', 'oi']); // ờ à ừm ừ ơ… sau khi bỏ dấu
  const natCmp = (a, b) => String(a || '').localeCompare(String(b || ''), 'vi', { numeric: true, sensitivity: 'base' });
  const shotMs = v => { const t = v && v.shot ? Date.parse(v.shot) : NaN; return Number.isFinite(t) ? t : null; };
  const vdur = v => (+v.dur > 0 ? +v.dur : v.seq && v.seq.count && v.seq.fps ? v.seq.count / v.seq.fps : 0);

  // ---------- sắp thứ tự không cần AI ----------
  /** Thứ tự id theo giờ quay (thiếu giờ thì xếp sau, theo tên file). */
  function byTime(videos) {
    return [...(videos || [])].sort((a, b) => {
      const x = shotMs(a), y = shotMs(b);
      if (x != null && y != null && x !== y) return x - y;
      if ((x == null) !== (y == null)) return x == null ? 1 : -1;
      return natCmp(a.name, b.name);
    }).map(v => v.id);
  }
  /** Thứ tự id theo tên file, số trong tên so như số (take 2 trước take 10). */
  const byName = videos => [...(videos || [])].sort((a, b) => natCmp(a.name, b.name) || natCmp(a.id, b.id)).map(v => v.id);
  /** Theo kịch bản: đoạn đầu tiên video khớp (scriptPos); video không khớp đoạn nào xếp cuối theo giờ quay. */
  function byScript(videos) {
    const t = byTime(videos), at = id => t.indexOf(id);
    return [...(videos || [])].sort((a, b) => {
      const x = Number.isFinite(a.scriptPos) ? a.scriptPos : null, y = Number.isFinite(b.scriptPos) ? b.scriptPos : null;
      if (x != null && y != null && x !== y) return x - y;
      if ((x == null) !== (y == null)) return x == null ? 1 : -1;
      return at(a.id) - at(b.id); // cùng đoạn (take nói lại) hoặc cùng không khớp: giờ quay
    }).map(v => v.id);
  }

  // ---------- gom take nói lại cùng câu ----------
  function lcsLen(a, b) {
    if (!a.length || !b.length) return 0;
    const A = a.slice(0, 400), B = b.slice(0, 400); let prev = new Array(B.length + 1).fill(0);
    for (let i = 1; i <= A.length; i++) {
      const cur = [0];
      for (let j = 1; j <= B.length; j++) cur[j] = A[i - 1] === B[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
      prev = cur;
    }
    return prev[B.length];
  }
  /** Độ giống lời của hai video: chữ khớp theo thứ tự / số chữ của video ngắn hơn (bỏ từ đệm). */
  function similarity(aw, bw) {
    const a = toks(aw).filter(t => !FILLER.has(t)), b = toks(bw).filter(t => !FILLER.has(t));
    if (a.length < 3 || b.length < 3) return 0;
    const n = lcsLen(a, b), lo = Math.min(a.length, b.length), hi = Math.max(a.length, b.length);
    if (lo / hi < 0.4) return r2(n / hi); // một video chỉ nói một mẩu của video kia: không phải nói lại cả câu
    return r2(n / lo);
  }
  /** Lỗi nói: từ đệm + chữ lặp liền nhau ("tôi tôi"). */
  function slips(words) {
    const t = toks(words); let n = 0;
    for (let i = 0; i < t.length; i++) if (FILLER.has(t[i]) || (i && t[i] === t[i - 1])) n++;
    return n;
  }
  /**
   * Nhóm các take nói lại cùng câu (độ giống ≥ min). Take tốt nhất: đủ câu nhất (nhiều chữ khớp với take khác), ít vấp; hoà thì take
   * quay sau (người ta thường quay lại vì lần trước hỏng). Trả [{ id: 'g1', ids, best, why }] (chỉ nhóm ≥ 2 video).
   */
  function groupTakes(videos, { min = 0.6 } = {}) {
    const V = (videos || []).filter(v => toks(v.words).length >= 3), par = V.map((_, i) => i);
    const find = i => (par[i] === i ? i : (par[i] = find(par[i])));
    for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) if (similarity(V[i].words, V[j].words) >= min) par[find(j)] = find(i);
    const G = new Map(); V.forEach((v, i) => { const k = find(i); if (!G.has(k)) G.set(k, []); G.get(k).push(v); });
    const time = byTime(videos), out = [];
    for (const list of G.values()) {
      if (list.length < 2) continue;
      list.sort((a, b) => time.indexOf(a.id) - time.indexOf(b.id));
      const score = v => { const t = toks(v.words).filter(x => !FILLER.has(x)).length; return t - 2 * slips(v.words); };
      let best = list[0];
      for (const v of list) if (score(v) >= score(best)) best = v; // hoà: take sau
      const s = slips(best.words);
      out.push({ id: 'g' + (out.length + 1), ids: list.map(v => v.id), best: best.id, why: `${list.length} lần nói cùng câu · giữ ${best.name || best.id}${s ? ` (vấp ${s} chỗ)` : ' (đủ câu, ít vấp nhất)'}` });
    }
    return out;
  }

  // ---------- đoạn hỏng đầu / cuối ----------
  /**
   * Đề xuất cắt khoảng lặng / quay thử ở đầu và cuối một video → { in, out, why } hoặc null.
   * Đầu: lặng > 1,2 s trước chữ đầu; hoặc một mẩu ngắn (≤ 4 chữ, "thử, một hai") rồi ngưng ≥ 2 s trong 30 % đầu.
   * Cuối: lặng > 1,5 s sau chữ cuối. Nới .15 s / .3 s để không mất âm đầu / cuối từ.
   */
  function trimFor(v) {
    const d = vdur(v), W = (v.words || []).filter(w => Number.isFinite(+w.s) && Number.isFinite(+w.e) && +w.e >= +w.s).sort((a, b) => a.s - b.s);
    if (!d || !W.length) return null;
    let a = 0, b = d; const why = [];
    let k = 0;
    for (let i = 1; i < Math.min(W.length, 6); i++) if (W[i].s - W[i - 1].e >= 2 && i <= 4 && W[i].s < d * 0.3 && W.length - i >= 3) { k = i; break; }
    if (k) { a = Math.max(0, W[k].s - 0.15); why.push(`bỏ ${k} chữ quay thử ở đầu`); }
    else if (W[0].s > 1.2) { a = Math.max(0, W[0].s - 0.15); why.push(`bỏ ${r2(a)}s lặng đầu`); }
    const last = W[W.length - 1].e;
    if (d - last > 1.5) { b = Math.min(d, last + 0.3); why.push(`bỏ ${r2(d - b)}s cuối`); }
    if (!why.length || b - a < 0.5) return null;
    return { in: r2(a), out: r2(b), why: why.join(', ') };
  }

  // ---------- kế hoạch không cần AI ----------
  const REASON = { script: 'theo kịch bản', time: 'theo giờ quay', name: 'theo tên file' };
  function orderBy(videos, by) { return by === 'script' ? byScript(videos) : by === 'name' ? byName(videos) : byTime(videos); }
  /** Cách sắp mặc định: có kịch bản và ≥ nửa video khớp → kịch bản; ≥ 2 video có giờ quay → giờ quay; còn lại tên file. */
  function autoBy(videos) {
    const V = videos || [];
    if (V.filter(v => Number.isFinite(v.scriptPos)).length * 2 >= V.length && V.some(v => Number.isFinite(v.scriptPos))) return 'script';
    if (V.filter(v => shotMs(v) != null).length >= 2) return 'time';
    return 'name';
  }
  function reasonOf(v, by) {
    if (by === 'script' && Number.isFinite(v.scriptPos)) return `đoạn ${v.scriptPos + 1} của kịch bản`;
    if (by === 'time' && shotMs(v) != null) { const d = new Date(shotMs(v)); return `quay lúc ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`; }
    if (by === 'name') return `tên file ${v.name || v.id}`;
    return REASON[by] || '';
  }
  /** Kế hoạch dựng không cần AI: thứ tự `by` (mặc định autoBy), nhóm take, đề xuất cắt đầu / cuối. */
  function heuristic(videos, { by } = {}) {
    const V = videos || [], mode = by || autoBy(V), order = orderBy(V, mode), groups = groupTakes(V);
    const gOf = id => groups.find(g => g.ids.includes(id));
    const rows = order.map(id => {
      const v = V.find(x => x.id === id), g = gOf(id);
      return { id, on: !g || g.best === id, reason: reasonOf(v, mode) + (g && g.best !== id ? ' · take nói lại, tắt' : ''), trim: trimFor(v), group: g ? g.id : null, best: !!g && g.best === id };
    });
    return { by: mode, rows, groups };
  }
  /** Sắp lại hàng theo `by` mà giữ trạng thái bật / tắt, cắt, nhóm người dùng đã chỉnh. */
  function resort(plan, videos, by) {
    const order = orderBy(videos, by), rows = [...(plan.rows || [])];
    rows.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    return { ...plan, by, rows: rows.map(r => ({ ...r, reason: reasonOf((videos || []).find(v => v.id === r.id) || {}, by) + (r.group && !r.best ? ' · take nói lại' : '') })) };
  }

  // ---------- kết quả Claude (robust-llm: parse lỏng, chuẩn hoá tên trường, có đường lui) ----------
  /** JSON lỏng: bỏ ```, lời dẫn trước / sau, dấu phẩy thừa, ngoặc kép cong, xuống dòng trong chuỗi. */
  function looseJSON(text) {
    const s = String(text == null ? '' : text).replace(/```(?:json)?/gi, '').trim();
    const starts = ['{', '['].map(c => s.indexOf(c)).filter(i => i >= 0);
    if (!starts.length) throw new Error('không có JSON');
    const a = Math.min(...starts), b = s.lastIndexOf(s[a] === '{' ? '}' : ']');
    if (b < a) throw new Error('JSON bị cắt cụt');
    const body = s.slice(a, b + 1), noComma = x => x.replace(/,\s*([}\]])/g, '$1');
    const tries = [body, noComma(body), noComma(body).replace(/[“”]/g, '"'), noComma(body).replace(/[“”]/g, '"').replace(/[\u0000-\u001F]/g, ' ')];
    let err; for (const t of tries) { try { return JSON.parse(t); } catch (e) { err = err || e; } }
    throw new Error('JSON lỗi: ' + err.message);
  }
  const pick = (o, keys) => { if (!o || typeof o !== 'object') return undefined; for (const k of keys) if (o[k] != null) return o[k]; return undefined; };
  const ID_KEYS = ['id', 'video', 'video_id', 'vid', 'v', 'file', 'name', 'ten', 'index', 'stt'];
  /** 'v3' | 3 (đếm từ 1) | 'V3' | tên file → id có trong videos, hoặc null. */
  function resolveId(x, videos) {
    if (x && typeof x === 'object') x = pick(x, ID_KEYS);
    if (x == null) return null;
    const V = videos || [], s = String(x).trim();
    const hit = V.find(v => v.id === s) || V.find(v => v.id.toLowerCase() === s.toLowerCase());
    if (hit) return hit.id;
    if (/^\d+$/.test(s)) { const n = +s; return V[n - 1] ? V[n - 1].id : null; }
    const m = /^v(?:ideo)?\s*[-_#]?\s*(\d+)$/i.exec(s); if (m && V.find(v => v.id === 'v' + m[1])) return 'v' + m[1];
    const f = fold(s).replace(/\.\w{2,4}$/, ''), byN = V.find(v => fold(v.name).replace(/\.\w{2,4}$/, '') === f);
    return byN ? byN.id : null;
  }
  const num = x => { const n = typeof x === 'string' ? parseFloat(x.replace(',', '.')) : +x; return Number.isFinite(n) ? n : null; };
  function trimOf(it, v) {
    const t = pick(it, ['trim', 'cut', 'cat', 'keep', 'giu']) || it, d = vdur(v);
    let a = num(pick(t, ['in', 'start', 'from', 'tu', 'keep_from'])), b = num(pick(t, ['out', 'end', 'to', 'den', 'keep_to']));
    const ch = num(pick(it, ['cut_head', 'head', 'cat_dau'])), ct = num(pick(it, ['cut_tail', 'tail', 'cat_cuoi']));
    if (a == null && ch != null) a = ch;
    if (b == null && ct != null && d) b = d - ct;
    if (a == null && b == null) return null;
    a = Math.max(0, a || 0); b = Math.min(d || Infinity, b == null ? d : b);
    if (!(b - a >= 0.5)) return null; // còn chưa tới nửa giây: Claude tính nhầm
    if (a < 0.05 && (!d || d - b < 0.05)) return false; // giữ nguyên cả video
    const why = pick(t, ['why', 'reason', 'ly_do']) || pick(it, ['trim_why', 'cut_why']);
    return { in: r2(a), out: r2(b), why: String(why || 'Claude đề xuất cắt đầu / cuối').slice(0, 120) };
  }
  /**
   * Văn bản Claude trả → kế hoạch hợp lệ, hoặc ném lỗi (askJSON hỏi lại). Nhận { order|rows|items|thu_tu: [...], groups|takes|nhom: [...] }
   * hoặc mảng trơn; id dạng 'v3' / 3 / tên file; trường lý do reason|why|ly_do. Video Claude bỏ sót xếp cuối theo `fallback`
   * (kế hoạch không AI), id lạ / trùng bỏ. Không còn hàng nào khớp → lỗi.
   */
  function fromClaude(raw, videos, fallback) {
    const o = typeof raw === 'string' ? looseJSON(raw) : raw, V = videos || [];
    const list = Array.isArray(o) ? o : pick(o, ['order', 'rows', 'items', 'videos', 'thu_tu', 'sequence', 'plan']);
    if (!Array.isArray(list)) throw new Error('thiếu danh sách "order"');
    const fb = fallback || heuristic(V), seen = new Set(), rows = [];
    for (const it of list) {
      const id = resolveId(it, V); if (!id || seen.has(id)) continue;
      seen.add(id);
      const v = V.find(x => x.id === id), on = pick(it, ['on', 'keep', 'use', 'dung', 'enabled']);
      const reason = pick(it, ['reason', 'why', 'ly_do', 'lydo', 'note', 'because']);
      rows.push({ id, on: on === false || on === 'false' || on === 0 ? false : true, reason: String(reason || '').slice(0, 160), trim: it && typeof it === 'object' ? trimOf(it, v) : null, group: null, best: false });
    }
    if (!rows.length) throw new Error('danh sách "order" không có id video nào khớp (v1, v2…)');
    for (const r of fb.rows) if (!seen.has(r.id)) rows.push({ ...r, reason: 'Claude bỏ sót, xếp cuối ' + (r.reason || '') });
    const G = pick(o, ['groups', 'takes', 'nhom', 'retakes', 'duplicates']) || [], groups = [];
    for (const g of Array.isArray(G) ? G : []) {
      const ids = [...new Set((Array.isArray(g) ? g : pick(g, ['ids', 'videos', 'takes', 'members', 'items']) || []).map(x => resolveId(x, V)).filter(Boolean))];
      if (ids.length < 2 || ids.some(id => groups.some(x => x.ids.includes(id)))) continue;
      let best = resolveId(pick(g, ['best', 'keep', 'chon', 'pick', 'winner']), V); if (!ids.includes(best)) best = ids[ids.length - 1];
      groups.push({ id: 'g' + (groups.length + 1), ids, best, why: String(pick(g, ['why', 'reason', 'ly_do']) || `${ids.length} lần nói cùng câu`).slice(0, 160) });
    }
    for (const g of groups) for (const r of rows) if (g.ids.includes(r.id)) { r.group = g.id; r.best = r.id === g.best; if (!r.best) r.on = false; }
    for (const r of rows) { // Claude không nói về cắt, hoặc cắt vô lý (null): giữ đề xuất của luật; Claude bảo giữ cả video (false): không cắt
      const keepAll = r.trim === false;
      if (keepAll) r.trim = null;
      else if (!r.trim) { const f = fb.rows.find(x => x.id === r.id); if (f && f.trim) r.trim = f.trim; }
    }
    return { by: 'claude', rows, groups, note: String(pick(o, ['note', 'summary', 'tom_tat']) || '').slice(0, 300) };
  }
  /** Chèn video mới vào track đã dựng: Claude trả { insert: [{ id, after: id|null, reason }] } → [{ id, after, reason }]. */
  function insertFromClaude(raw, videos, newIds) {
    const o = typeof raw === 'string' ? looseJSON(raw) : raw, list = Array.isArray(o) ? o : pick(o, ['insert', 'inserts', 'chen', 'items', 'order']);
    if (!Array.isArray(list)) throw new Error('thiếu danh sách "insert"');
    const out = [];
    for (const it of list) {
      const id = resolveId(it, videos); if (!id || !newIds.includes(id) || out.some(x => x.id === id)) continue;
      const af = pick(it, ['after', 'sau', 'after_id']), after = af == null || af === '' || af === 'start' || af === 0 ? null : resolveId(af, videos);
      out.push({ id, after, reason: String(pick(it, ['reason', 'why', 'ly_do']) || '').slice(0, 160) });
    }
    if (!out.length) throw new Error('danh sách "insert" không có video mới nào');
    return out;
  }

  // ---------- dựng ----------
  const KEEP = ['filter', 'fit', 'flip', 'volume', 'mute', 'zoom', 'ox', 'oy', 'anim'];
  /** Một video → clip track chính; giữ màu / khung / âm lượng của clip cũ cùng nguồn (base). */
  function clipOf(v, trim, base) {
    const c = {};
    if (base) for (const k of KEEP) if (base[k] != null) c[k] = JSON.parse(JSON.stringify(base[k]));
    return { ...c, src: { ...v.seq }, ...(v.file ? { audio: v.file } : {}), in: r2(trim ? trim.in : 0), out: r2(trim ? trim.out : vdur(v)), _mt: v.file || v.id };
  }
  /** Kế hoạch đã chốt → clips (theo thứ tự, bỏ hàng tắt). baseOf(v) → clip cũ cùng nguồn (nếu có). */
  function toClips(plan, videos, baseOf) {
    const out = [];
    for (const r of (plan && plan.rows) || []) {
      if (!r.on) continue;
      const v = (videos || []).find(x => x.id === r.id); if (!v || !v.seq) continue;
      const c = clipOf(v, r.trim, baseOf ? baseOf(v) : null);
      if (c.out - c.in >= 0.1) out.push(c);
    }
    return out;
  }
  /** Lời của các clip theo giờ timeline mới (clip nối liền, tốc độ 1). */
  function heardOf(clips, videos) {
    const out = []; let t = 0;
    for (const c of clips || []) {
      const v = (videos || []).find(x => (x.file || x.id) === c._mt);
      for (const w of (v && v.words) || []) if (+w.s >= c.in - 0.01 && +w.e <= c.out + 0.01) out.push({ w: w.w, s: r2(t + w.s - c.in), e: r2(t + w.e - c.in) });
      t += c.out - c.in;
    }
    return { words: out, duration: r2(t) };
  }
  /** Phụ đề nháp từ lời: tối đa `max` chữ một dòng, ngắt khi ngưng > .7 s hoặc gặp dấu câu (như captionsFrom của script_doc.mjs). */
  function capsFrom(words, { max = 4 } = {}) {
    const caps = []; let cur = [];
    const push = () => { const ws = cur.filter(x => String(x.w || '').trim()).map(x => ({ w: String(x.w).trim(), s: x.s, e: x.e })); if (ws.length) caps.push({ t0: ws[0].s, t1: ws[ws.length - 1].e, words: ws }); cur = []; };
    for (const x of [...(words || [])].sort((a, b) => a.s - b.s)) {
      const prev = cur[cur.length - 1];
      if (prev && x.s - prev.e > 0.7) push();
      cur.push(x);
      if (cur.length >= max || /[.,!?;:…]["”')]*$/.test(x.w)) push();
    }
    push();
    return caps;
  }
  /**
   * Video mới thêm sau khi đã dựng: chèn sau clip nào mà không đụng thứ tự cũ. Track hiện có (clips mang _mt = file) giữ nguyên;
   * mỗi video mới đứng sau clip cuối cùng có giờ quay ≤ giờ quay của nó (không có giờ: theo tên file; không so được: cuối track).
   * Trả [{ id, after: id video đứng trước | null (đầu track), at: chỉ số chèn trong clips, reason }].
   */
  function insertPlan(clips, videos, newIds) {
    const V = videos || [], vOf = c => V.find(x => (x.file || x.id) === (c && c._mt));
    const C = clips || [], out = [], want = new Set(newIds || []);
    for (const id of byTime(V.filter(v => want.has(v.id)))) { // video mới so với nhau cũng theo giờ quay
      const v = V.find(x => x.id === id); if (!v) continue;
      const t = shotMs(v); let at = C.length, why = 'cuối track (không so được giờ quay)';
      if (t != null) {
        let k = -1; C.forEach((c, i) => { const w = vOf(c), s = shotMs(w); if (s != null && s <= t) k = i; });
        at = k + 1; why = k < 0 ? 'đầu track: quay sớm nhất' : `sau ${vOf(C[k]).name}: quay sau đó`;
        if (k >= 0 && k + 1 < C.length && vOf(C[k + 1]) === vOf(C[k])) { while (at < C.length && vOf(C[at]) === vOf(C[k])) at++; } // không chen giữa hai mảnh của cùng video
      } else {
        let k = -1; C.forEach((c, i) => { const w = vOf(c); if (w && natCmp(w.name, v.name) <= 0) k = i; });
        if (C.some(vOf)) { at = k + 1; why = k < 0 ? 'đầu track theo tên file' : `sau ${vOf(C[k]).name} theo tên file`; }
      }
      out.push({ id, after: at > 0 && vOf(C[at - 1]) ? vOf(C[at - 1]).id : null, at, reason: why });
    }
    return out;
  }
  /** after (id video) → chỉ số chèn trong clips: sau mảnh cuối của video đó; null = đầu track; id không có trên track = cuối. */
  function atAfter(clips, videos, after) {
    if (after == null) return 0;
    const v = (videos || []).find(x => x.id === after), key = v && (v.file || v.id);
    let k = -1; (clips || []).forEach((c, i) => { if (key && c._mt === key) k = i; });
    return k < 0 ? (clips || []).length : k + 1;
  }

  const T = { fold, norm, natCmp, byTime, byName, byScript, similarity, slips, groupTakes, trimFor, autoBy, heuristic, resort, looseJSON, resolveId,
    fromClaude, insertFromClaude, clipOf, toClips, heardOf, capsFrom, insertPlan, atAfter };
  if (typeof module === 'object' && module.exports) module.exports = T;
  else root.MergeTakesCore = T;
})(typeof window !== 'undefined' ? window : globalThis);
