// S45 M353 · Kiểm cắt ghép và tiếng (docs/plans/S45-cat-ghep-tieng.md). Hàm thuần cutIssues + phần Node checkProject; lõi mép cắt
// ở studio/features/97_cutedges.core.js, đo tiếng ở scripts/cut_edges.mjs. scripts/ai_qc.mjs gọi (kind riêng, tự sửa phần sửa được bằng
// snapTimeline), Studio gọi qua POST /api/cut/check (studio/routes/97_cutedges.mjs) sau AI dựng, Dựng theo kịch bản và trước khi xuất.
//
// Lỗi (t = giây đầu ra):
//   cut_tight   mép cắt ngang tiếng, không ở điểm trũng, mà lõi còn dời được (CE.edgeIssues + snapSpan)       · sửa được (snapTimeline)
//   tail_extra  đầu / đuôi không lời > 0,6 s trong khúc có lời                                              · sửa được
//   dup_speech  hai khúc liền nhau cùng file chồng nguồn có tiếng (sửa được), hoặc chuỗi ≥ 4 chữ phụ đề lặp lại trong 6 s (chỉ báo)
//   voice_lost  câu kịch bản đã chọn lần nói (.studio/merge/plan.json, mode script) mà tiếng của lần nói đó không còn ≥ 50 % trên
//               timeline; hoặc lỗ không lời > 1,2 s giữa lời ở chỗ nối / clip tắt tiếng                       · chỉ báo
//   vo_overlap  khúc Voice off có tiếng đè lên tiếng nói của track chính > 0,2 s                                · chỉ báo
//
// CLI: node scripts/cut_check.mjs <dự án> [--fix] [--write] → đếm từng loại trước (và sau khi áp lõi mép cắt, --fix); --write ghi
//      timeline.json (giữ .bak). Đo dự án chỉ đọc: AVS_CUT_NOCACHE=1, không --write.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { CE, analysesFor, audibleFiles, snapTimeline } from './cut_edges.mjs';

const SM = createRequire(import.meta.url)('../engine/speed.js');
const r2 = v => Math.round(v * 100) / 100;
const rd = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };

export const CUT_KINDS = { cut_tight: 'Cắt sát tiếng', tail_extra: 'Đuôi không lời dư', dup_speech: 'Lời bị lặp', voice_lost: 'Mất tiếng', vo_overlap: 'Voice off đè tiếng' };
export const CUT_FIXABLE = new Set(['cut_tight', 'tail_extra']); // + dup_speech có `fixable` (chồng nguồn)
export const CK = { GAP: 1.2, VO_OVER: 0.2, DUP_WORDS: 4, DUP_WIN: 6, DUP_MIN: 0.1, COVER: 0.5, MIN_SENT: 0.3 };

/** Khúc track chính theo thứ tự phát: { c, i, t0, t1, key } (key = file có tiếng, null khi tắt tiếng / ẩn / đứng hình). */
export function layout(tl) {
  let t = 0;
  return (tl?.clips || []).map((c, i) => { const d = c.hidden ? 0 : SM.dur(c, +tl.fps || 30); const k = { c, i, t0: t, t1: t + d, key: CE.keyOf(c) }; t += d; return k; });
}
const plainClip = c => !c.speedCurve && !c.reverse && c.hold == null;
/** Giây nguồn s của khúc k → giây đầu ra (tốc độ đều). */
const outOf = (k, s) => k.t0 + (s - (+k.c.in || 0)) / (+k.c.speed || 1);
const clipSpan = (a, b, x, y) => [Math.max(a, x), Math.min(b, y)];
/** Gộp [[a, b]] đã sắp xếp. */
function merge(R) {
  const out = [];
  for (const [a, b] of [...R].filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0])) { const m = out[out.length - 1]; if (m && a <= m[1] + 1e-6) m[1] = Math.max(m[1], b); else out.push([a, b]); }
  return out;
}
const sumOverlap = (A, B) => { let n = 0; for (const [a, b] of A) for (const [x, y] of B) { const o = Math.min(b, y) - Math.max(a, x); if (o > 0) n += o; } return n; };
/** Tiếng của file trong [a, b] giây nguồn. */
const voicedIn = (an, a, b) => (an?.voiced || []).map(([x, y]) => clipSpan(a, b, x, y)).filter(([x, y]) => y > x);
const norm = w => String(w || '').toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '');
const short = (s, n = 50) => (s.length > n ? s.slice(0, n) + '…' : s);
/** Mép sát tiếng mà lõi còn dời được (snapSpan đổi mép đó). Mép lõi đã đặt ở chỗ tốt nhất (cắt giữa cụm nói liền, không có điểm trũng sâu
 *  hơn, đã fade) không báo nữa, nên kiểm lại sau khi sửa luôn về 0. */
const movable = (e, s, an, lim, trim) => { if (e.kind !== 'cut_tight') return true; const r = CE.snapSpan(s, an, lim, { trim }); return e.side === 'in' ? Math.abs(r.in - s.in) >= 0.005 : Math.abs(r.out - s.out) >= 0.005; };

/** Tiếng nói theo giờ đầu ra: main = track chính (khúc không tắt tiếng), vo = mỗi khúc Voice off. */
export function voicedOut(tl, anOf) {
  const main = [], vo = [];
  for (const k of layout(tl)) {
    if (!k.key || !(k.t1 > k.t0)) continue;
    const an = anOf(k.key); if (!an) continue;
    for (const [a, b] of voicedIn(an, +k.c.in || 0, +k.c.out)) main.push(plainClip(k.c) ? [outOf(k, a), outOf(k, b)] : [k.t0, k.t1]);
  }
  for (const tr of tl?.audio?.tracks || []) for (const it of tr.items || []) {
    if (!it?.file || it.mute || tr.mute) continue;
    const an = anOf(it.file); if (!an) continue;
    const t0 = +it.t0 || 0, i0 = +it.in || 0;
    vo.push({ it, out: voicedIn(an, i0, +it.out).map(([a, b]) => [t0 + a - i0, t0 + b - i0]) });
  }
  return { main: merge(main), vo };
}

/**
 * Lỗi cắt ghép của timeline. anOf(file) → phân tích tiếng ({ voiced, env, dur, words? }) | null. opt = { caps, plan }.
 * → [{ t, kind, severity, msg, fixable?, file?, side? }] sắp theo t.
 */
export function cutIssues(tl, anOf, { caps = [], plan = null } = {}) {
  const out = [], L = layout(tl), A = L.filter(k => k.key && k.t1 > k.t0);
  const push = (o) => out.push({ ...o, t: r2(Math.max(0, o.t)) });
  // 1. mép khúc track chính (giống snapClips: mép nối liền nguồn bỏ qua, khúc chồng nguồn khúc trước → dup_speech, bỏ mép vào)
  const LL = A.map(k => ({ i: k.i, key: k.key, in: +k.c.in || 0, out: +k.c.out, k }));
  LL.forEach((s, x) => {
    const an = anOf(s.key); if (!an || !plainClip(s.k.c) || !(s.out > s.in)) return;
    const p = LL[x - 1], lim = CE.keepSnapped(s.k.c, CE.limOf(LL, x)), name = path.basename(s.key);
    if (p && p.k.i === s.i - 1 && CE.dupOf(p, s)) {
      const d = CE.vsum(an.voiced, s.in, Math.min(p.out, s.out));
      if (d >= CK.DUP_MIN) push({ t: s.k.t0, kind: 'dup_speech', severity: 'med', fixable: true, file: s.key, msg: `Lặp tiếng ${d.toFixed(2)}s ở chỗ nối ${name}: khúc sau bắt đầu lại phần lời khúc trước đã nói` });
      lim.keepIn = true;
    }
    for (const e of CE.edgeIssues(s, an, { keepIn: lim.keepIn, keepOut: lim.keepOut, trim: s.k.c.trim !== false })) {
      if (!movable(e, s, an, lim, s.k.c.trim !== false)) continue;
      const t = e.side === 'in' ? s.k.t0 : e.kind === 'tail_extra' ? outOf(s.k, e.at) : s.k.t1;
      push(e.kind === 'cut_tight'
        ? { t, kind: 'cut_tight', severity: 'med', fixable: true, file: s.key, side: e.side, msg: `Cắt sát tiếng ở ${e.side === 'in' ? 'đầu' : 'cuối'} khúc ${name}: mép rơi giữa lời, nghe cụt` }
        : { t, kind: 'tail_extra', severity: 'low', fixable: true, file: s.key, side: e.side, msg: `${e.side === 'in' ? 'Đầu' : 'Đuôi'} khúc ${name} không lời ${e.d.toFixed(1)}s` });
    }
  });
  // 2. Voice off: mép từng khúc + chồng nguồn với khúc trước cùng file
  for (const tr of tl?.audio?.tracks || []) {
    const V = (tr.items || []).map((it, k) => ({ k, i: k, it, key: it && it.file, in: +it?.in || 0, out: +it?.out })).filter(s => s.key);
    V.forEach((s, x) => {
      const an = anOf(s.key); if (!an || !(s.out > s.in)) return;
      const p = V[x - 1], lim = CE.keepSnapped(s.it, CE.limOf(V, x)), t0 = +s.it.t0 || 0, name = path.basename(s.key);
      if (CE.dupOf(p, s)) {
        const d = CE.vsum(an.voiced, s.in, Math.min(p.out, s.out));
        if (d >= CK.DUP_MIN) push({ t: t0, kind: 'dup_speech', severity: 'med', fixable: true, file: s.key, msg: `Voice off lặp tiếng ${d.toFixed(2)}s (${name}): khúc sau nói lại phần khúc trước đã có` });
        lim.keepIn = true;
      }
      for (const e of CE.edgeIssues(s, an, { keepIn: lim.keepIn, keepOut: lim.keepOut })) {
        if (!movable(e, s, an, lim, true)) continue;
        const t = e.side === 'in' ? t0 : e.kind === 'tail_extra' ? t0 + e.at - s.in : t0 + s.out - s.in;
        push(e.kind === 'cut_tight'
          ? { t, kind: 'cut_tight', severity: 'med', fixable: true, file: s.key, side: e.side, msg: `Voice off cắt sát tiếng ở ${e.side === 'in' ? 'đầu' : 'cuối'} khúc ${name}` }
          : { t, kind: 'tail_extra', severity: 'low', fixable: true, file: s.key, side: e.side, msg: `Voice off ${name}: ${e.side === 'in' ? 'đầu' : 'đuôi'} không lời ${e.d.toFixed(1)}s` });
      }
    });
  }
  // 3. chuỗi ≥ DUP_WORDS chữ phụ đề lặp lại trong DUP_WIN s (ghép hai lần nói của cùng một câu)
  const W = [];
  for (const c of caps || []) for (const w of c?.words || []) { const n = norm(w.w); if (n && Number.isFinite(+w.s)) W.push({ n, s: +w.s, e: +w.e, w: w.w }); }
  W.sort((a, b) => a.s - b.s);
  const seen = new Map(), N = CK.DUP_WORDS;
  for (let i = 0; i + N <= W.length; i++) {
    const key = W.slice(i, i + N).map(x => x.n).join(' '), p = seen.get(key);
    if (p != null && p + N <= i && W[i].s - W[p + N - 1].e <= CK.DUP_WIN && !out.some(o => o.kind === 'dup_speech' && Math.abs(o.t - W[i].s) < 1.5)) {
      push({ t: W[i].s, kind: 'dup_speech', severity: 'med', msg: `Lời lặp lại: “${short(W.slice(i, i + N).map(x => x.w).join(' '))}” đã nói ở ${W[p].s.toFixed(1)}s, nghe lại chỗ ghép` });
      seen.clear(); i += N - 1; continue;
    }
    seen.set(key, i);
  }
  // 4. mất tiếng: câu kịch bản đã chọn lần nói không còn trên timeline
  const { main, vo } = voicedOut(tl, anOf);
  if (plan?.mode === 'script' && Array.isArray(plan.frames) && (tl?.clips || []).some(c => c._mt)) {
    const fileOf = id => (plan.videos || []).find(v => v.id === id)?.file || null;
    const heard = f => merge([...A.filter(k => k.key === f).map(k => [+k.c.in || 0, +k.c.out]), ...(tl.audio?.tracks || []).flatMap(t => (t.mute ? [] : t.items || []).filter(it => it?.file === f && !it.mute).map(it => [+it.in || 0, +it.out]))]);
    let lastT = 0;
    for (const fr of plan.frames) for (const s of fr.sents || []) {
      if (s.on === false) continue;
      const tk = (s.takes || [])[+s.take || 0], f = tk && fileOf(tk.vid), an = f && anOf(f); if (!an) continue;
      const P = Array.isArray(tk.pieces) && tk.pieces.length ? tk.pieces.map(p => [+p.in, +p.out]) : [[+tk.s, +tk.e]];
      const V = merge(P.flatMap(([a, b]) => voicedIn(an, a, b))), tot = V.reduce((n, [a, b]) => n + b - a, 0); if (tot < CK.MIN_SENT) continue;
      const H = heard(f), got = sumOverlap(V, H);
      const k = A.find(k => k.key === f && sumOverlap(V, [[+k.c.in || 0, +k.c.out]]) > 0); if (k) lastT = k.t1;
      if (got / tot < CK.COVER) push({ t: lastT, kind: 'voice_lost', severity: 'high', file: f, msg: `Mất tiếng câu kịch bản “${short(String(s.text || fr.say || ''), 60)}”: còn ${Math.round(got / tot * 100)}% lời của lần nói đã chọn trên timeline` });
    }
  }
  // lỗ không lời > GAP giữa lời, ở chỗ nối hoặc clip tắt tiếng (nghỉ tự nhiên trong một khúc liền không tính)
  const all = merge([...main, ...vo.flatMap(v => v.out)]), cuts = L.slice(1).map(k => k.t0);
  for (let x = 1; x < all.length; x++) {
    const a = all[x - 1][1], b = all[x][0]; if (b - a <= CK.GAP) continue;
    const muted = L.find(k => k.t0 < b && k.t1 > a && !k.key && !k.c.hidden && typeof k.c.audio === 'string' && k.c.mute && CE.vsum(anOf(k.c.audio)?.voiced, +k.c.in || 0, +k.c.out) >= CK.MIN_SENT);
    if (cuts.some(t => t > a + 0.05 && t < b - 0.05) || muted) push({ t: a, kind: 'voice_lost', severity: 'med', msg: `Không có lời ${(b - a).toFixed(1)}s (${a.toFixed(1)}–${b.toFixed(1)}s) ${muted ? 'ở clip đang tắt tiếng' : 'ở chỗ nối'}: kiểm tra có mất câu không` });
  }
  // 5. Voice off đè tiếng nói của track chính
  for (const v of vo) {
    const o = sumOverlap(v.out, main); if (o <= CK.VO_OVER) continue;
    const first = v.out.find(([a, b]) => main.some(([x, y]) => Math.min(b, y) > Math.max(a, x)));
    push({ t: first ? first[0] : +v.it.t0 || 0, kind: 'vo_overlap', severity: 'med', file: v.it.file, msg: `Voice off ${path.basename(v.it.file)} đè lên tiếng nói của video ${o.toFixed(1)}s: tắt tiếng clip bên dưới hoặc dời voice off` });
  }
  return out.sort((a, b) => a.t - b.t);
}

/** Đếm theo loại → { cut_tight, tail_extra, dup_speech, voice_lost, vo_overlap }. */
export const countKinds = list => Object.fromEntries(Object.keys(CUT_KINDS).map(k => [k, (list || []).filter(i => i.kind === k).length]));
/** Một dòng cho bước Dựng / thông báo: "2 chỗ cắt sát tiếng · 1 chỗ lời lặp" (rỗng khi không có lỗi). */
export function cutLine(list) {
  const n = countKinds(list), W = { cut_tight: 'chỗ cắt sát tiếng', tail_extra: 'đuôi không lời dư', dup_speech: 'chỗ lời lặp', voice_lost: 'chỗ mất tiếng', vo_overlap: 'chỗ voice off đè tiếng' };
  return Object.keys(W).filter(k => n[k]).map(k => `${n[k]} ${W[k]}`).join(' · ');
}

const planOf = dir => rd(path.join(dir, '.studio', 'merge', 'plan.json'));
function planFiles(plan) {
  if (plan?.mode !== 'script') return [];
  const ids = new Set((plan.frames || []).flatMap(f => (f.sents || []).map(s => (s.takes || [])[+s.take || 0]?.vid)).filter(Boolean));
  return (plan.videos || []).filter(v => ids.has(v.id)).map(v => v.file).filter(Boolean);
}

/**
 * Kiểm dự án: { before, after?, fixes?, summary?, tl?, caps?, an, plan }. opt.tl / opt.caps: timeline đang sửa (mặc định đọc file);
 * opt.fix: áp lõi mép cắt (snapTimeline, không ghi đĩa) rồi kiểm lại.
 */
export async function checkProject(dir, { tl = null, caps = null, fix = false, an = null } = {}) {
  if (!tl) { tl = rd(path.join(dir, 'timeline.json')); if (!tl) throw new Error('Không đọc được timeline.json'); }
  if (!caps) caps = typeof tl.captions === 'string' ? rd(path.join(dir, tl.captions), []) : (Array.isArray(tl.captions) ? tl.captions : []);
  const plan = planOf(dir);
  const muted = (tl.clips || []).filter(c => c.mute && typeof c.audio === 'string').map(c => c.audio);
  const A = an || await analysesFor(dir, [...audibleFiles(tl), ...muted, ...planFiles(plan)]);
  const anOf = k => A.get(k) || null;
  const before = cutIssues(tl, anOf, { caps, plan });
  if (!fix) return { before, an: A, plan };
  const r = await snapTimeline(dir, tl, caps, { an: A });
  return { before, after: cutIssues(r.tl, anOf, { caps: r.caps, plan }), fixes: r.fixes, summary: r.summary, tl: r.tl, caps: r.caps, an: A, plan };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const dir = path.resolve(process.argv[2] || '.'), fix = process.argv.includes('--fix') || process.argv.includes('--write'), write = process.argv.includes('--write');
  const r = await checkProject(dir, { fix });
  if (write && r.fixes?.length) {
    const tlf = path.join(dir, 'timeline.json'), tl0 = rd(tlf);
    fs.copyFileSync(tlf, tlf + '.bak'); fs.writeFileSync(tlf, JSON.stringify(r.tl, null, 1));
    if (typeof tl0.captions === 'string') fs.writeFileSync(path.join(dir, tl0.captions), JSON.stringify(r.caps, null, 1));
  }
  const brief = L => L.map(i => ({ t: i.t, kind: i.kind, msg: i.msg }));
  console.log(JSON.stringify({ before: countKinds(r.before), ...(fix ? { after: countKinds(r.after), summary: r.summary } : {}), line: cutLine(fix ? r.after : r.before), issues: brief(fix ? r.after : r.before), ...(fix ? { issues_before: brief(r.before) } : {}) }, null, 1));
}
