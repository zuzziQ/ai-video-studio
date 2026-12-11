// S50 M396 · Tín hiệu cắt ghép khi người dùng sửa: take bị đổi, điểm cắt bị dời, thứ tự clip bị xếp lại.
// Hàm thuần, observe() của profile.mjs gọi. Chỉ ghi nhận, chưa áp luật nào (M397 đọc).
//   điểm cắt / thứ tự: TL.clips của bản AI giao so với bản hiện tại, ghép theo nguồn + đoạn nguồn chồng nhau (giây nguồn).
//   take: kế hoạch máy chọn (.studio/takes_plan.json, .studio/merge/plan.json) so với bản hiện tại.
const MIN_D = 0.1, MAX_LIST = 20;
const r2 = v => Math.round(v * 100) / 100;
const srcOfClip = c => c?.audio || c?.src?.seq || (typeof c?.src === 'string' ? c.src : '');
const shown = tl => (tl?.clips || []).filter(c => !c.hidden && c.hold == null && srcOfClip(c) && +c.out > +(c.in || 0));
const overlap = (a, b, c, d) => Math.max(0, Math.min(b, d) - Math.max(a, c));

// mỗi clip hiện tại thuộc về clip bản giao cùng nguồn chồng nhiều nhất (cắt đôi = hai mảnh của một clip)
function match(before, after) {
  const B = shown(before), A = shown(after), pieces = B.map(() => []), order = [];
  A.forEach(a => {
    let bi = -1, best = 0;
    B.forEach((b, i) => { const o = srcOfClip(b) === srcOfClip(a) ? overlap(+b.in || 0, +b.out, +a.in || 0, +a.out) : 0; if (o > best) { best = o; bi = i; } });
    if (bi < 0) return;
    if (!pieces[bi].length) order.push(bi);
    pieces[bi].push([+a.in || 0, +a.out]);
  });
  return { B, pieces, order };
}

/** d = giây phim giữ lại thêm (+) hoặc bớt đi (−) ở mép đầu (in), mép cuối (out) hay khúc bị khoét giữa clip (mid). */
export function trimmed(before, after) {
  const { B, pieces } = match(before, after), list = [];
  const add = (edge, d) => { if (Math.abs(d) > MIN_D) list.push([edge, r2(d)]); };
  B.forEach((b, i) => {
    const P = pieces[i].sort((x, y) => x[0] - y[0]);
    if (!P.length) return; // bỏ cả clip: không phải dời điểm cắt
    add('in', (+b.in || 0) - P[0][0]);
    let end = P[0][1];
    for (const [a, z] of P.slice(1)) { if (a - end > MIN_D) add('mid', end - a); end = Math.max(end, z); }
    add('out', end - +b.out);
  });
  return list;
}

/** Số clip ít nhất phải dời để về lại thứ tự bản giao (n − dãy tăng dài nhất); thêm / xoá clip không tính. */
export function reordered(before, after) {
  const { order } = match(before, after), tails = [];
  for (const v of order) { const i = tails.findIndex(t => t > v); if (i < 0) tails.push(v); else tails[i] = v; }
  return order.length - tails.length;
}

// A-roll theo kịch bản: đoạn kịch bản (_sheet) đang dùng take khác take máy chọn
function arollTakes(plan, after) {
  if (!plan?.applied) return []; // kế hoạch chưa áp: timeline không phải từ nó
  const by = tl => (tl?.clips || []).filter(c => !c.hidden && c._take && c._sheet != null).reduce((m, c) => m.set(c._sheet, (m.get(c._sheet) || new Set()).add(c._take)), new Map());
  const now = by(after), out = [];
  for (const [seg, was] of by(plan)) {
    const got = [...(now.get(seg) || [])];
    if (got.length && !got.some(t => was.has(t))) out.push({ seg, from: [...was][0], to: got[0] });
  }
  return out;
}

// Dựng theo kịch bản (merge/plan.json mode script): câu mà lần nói máy chọn không còn trên timeline, lần nói khác thì có.
// Tiếng nằm ở clip không tắt tiếng và track Voice off; clip tắt tiếng chỉ là hình trám.
function scriptTakes(plan, after) {
  if (plan?.mode !== 'script' || !Array.isArray(plan.frames)) return [];
  const heard = [
    ...(after?.clips || []).filter(c => !c.hidden && !c.mute).map(c => [c._mt || c.audio, +c.in || 0, +c.out]),
    ...(after?.audio?.tracks || []).filter(t => t.id === 'vo').flatMap(t => t.items || []).map(x => [x.file, +x.in || 0, +x.out]),
  ];
  const file = new Map((plan.videos || []).map(v => [v.id, v.file || v.id]));
  const has = t => {
    const P = t.pieces?.length ? t.pieces : [{ in: t.s, out: t.e }], len = P.reduce((n, p) => n + p.out - p.in, 0);
    const kept = P.reduce((n, p) => n + Math.min(p.out - p.in, heard.reduce((k, [f, a, b]) => k + (f === file.get(t.vid) ? overlap(a, b, p.in, p.out) : 0), 0)), 0);
    return len > 0 ? kept / len : 0;
  };
  const out = [];
  let on = 0;
  for (const f of plan.frames) (f.sents || []).forEach((s, k) => {
    const pick = s.on && s.takes?.[s.take];
    if (!pick) return;
    on++;
    if (has(pick) >= .5) return;
    const to = s.takes.findIndex((t, i) => i !== s.take && has(t) >= .5);
    if (to >= 0) out.push({ frame: f.n, sent: k + 1, from: s.take + 1, to: to + 1 });
  });
  return on > 2 && out.length * 2 > on ? [] : out; // quá nửa số câu "đổi": kế hoạch không khớp timeline (chạy lại chưa dựng)
}

/**
 * plans: { aroll, merge }; since: giờ bản AI giao (ISO). Dựng lại track sau bản giao là máy viết lại hàng loạt, không phải người
 * dời điểm cắt: bỏ phần so với bản giao. → null khi không có tín hiệu.
 */
export function cutSignals(before, after, { plans = {}, since = '' } = {}) {
  const rebuilt = !!since && [plans.aroll?.applied, plans.merge?.at].some(t => t && t > since);
  const take = [...arollTakes(plans.aroll, after), ...scriptTakes(plans.merge, after)];
  const trim = rebuilt ? [] : trimmed(before, after), moved = rebuilt ? 0 : reordered(before, after);
  const out = {};
  if (take.length) out.take = take.slice(0, MAX_LIST);
  if (trim.length) out.trim = { n: trim.length, list: trim.slice(0, MAX_LIST) };
  if (moved) out.moved = moved;
  return Object.keys(out).length ? out : null;
}
