// S50 M394 · Cổng kiểm của các khâu trước khi giao bản dựng (references/qc-variants.md mục 6). Hàm thuần: chỉ đọc, không sửa.
//   readGate(sc)       đọc kịch bản: dấu lạ, dấu bị đọc thành lời, dấu bị ghi đè trong một đoạn, đoạn chưa thấy trong lời nói
//   takeDoubts(plan)   chọn take (.studio/takes_plan.json): đoạn chưa có take, đoạn khớp thấp → Studio dừng và hỏi trước khi áp
//   unmetMarks(report) AI dựng: dấu của kịch bản chưa dựng được (plan.script của ai_edit.mjs)
import { fold, parseScript } from './script_doc.mjs';

export const LOW_RATIO = .6; // tạm: take khớp dưới mức này thì hỏi lại; chỉnh theo số đo của bộ video mẫu (S50 M393)

// "[CHỮ …" không đóng ngoặc, "[CHUA: x]" sai tên, "[B-ROLL xe]" thiếu ":" → thành lời nói và hiện lên phụ đề. "[cười]" thì không.
const LEFT = /\[\s*(?:\p{L}[^[\]:]{0,23}:[^[\]]*\]?|(?:b-?roll|a-?roll|sfx|mood)(?![\p{L}-])[^[\]]*\]?)/giu;
const short = (s, n = 60) => { s = String(s ?? '').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

export function readGate(sc) {
  const issues = [], add = (code, seg, msg) => issues.push({ code, seg, msg });
  if (!sc?.segments?.length) return { ok: false, issues: [{ code: 'empty', seg: null, msg: 'Kịch bản không có đoạn nào có lời' }] };
  parseScript(sc.text || '', { stats: true }).forEach((s, k) => {
    const at = `Đoạn ${k + 1}`;
    for (const x of s.raw || []) add('mark_unknown', k, `${at}: dấu chưa hiểu ${short(x)}`);
    for (const x of s.say.match(LEFT) || []) add('mark_spoken', k, `${at}: ${short(x)} không phải dấu đọc được, đang bị tính là lời nói`);
    for (const [n, name] of [[s.n?.mood, 'MOOD'], [s.n?.aroll, 'A-ROLL']]) if (n > 1) add('mark_lost', k, `${at}: ${n} dấu ${name} trong một đoạn, tách đoạn để không mất dấu`);
  });
  sc.segments.forEach((s, k) => { if (sc.align?.mode === 'whisper' && s.spoken === false) add('seg_unspoken', k, `Đoạn ${k + 1}: chưa thấy trong lời nói: “${short(s.say, 50)}”`); });
  return { ok: !issues.length, issues };
}

export function takeDoubts(plan) {
  const out = [];
  for (const p of plan?.picks || []) {
    if (p.skip) continue;
    const say = short(plan.segments?.[p.seg]?.say, 50);
    if (p.missing) out.push({ seg: p.seg, code: 'missing', msg: `Đoạn ${p.seg + 1}: chưa có take khớp “${say}”` });
    else if (p.by !== 'mark' && (+p.ratio || 0) < LOW_RATIO) out.push({ seg: p.seg, code: 'low', msg: `Đoạn ${p.seg + 1}: take khớp ${Math.round((+p.ratio || 0) * 100)}% “${say}”` });
  }
  return out;
}

/** Báo cáo theo kịch bản của ai_edit.mjs (có bảng dựng: `req`; không bảng: `missing`) → dòng "dấu nào chưa dựng, vì sao". */
export function unmetMarks(report) {
  if (Array.isArray(report?.req)) return report.req.filter(r => !r.ok).map(r => `Đoạn ${r.seg + 1} · ${r.kind} “${short(r.text, 40)}”: ${r.why}`);
  return (report?.missing || []).map(m => `@${m.t0}s · ${m.kind === 'broll' ? 'B-ROLL' : m.kind === 'screen' ? 'CHỮ' : m.kind.toUpperCase()} “${short(m.text, 40)}”: chưa có cảnh`);
}
