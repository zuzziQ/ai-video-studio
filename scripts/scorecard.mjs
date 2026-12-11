// S50 M392 · Bảng điểm chất lượng một dự án (references/qc-variants.md mục 4). Chỉ GOM kết quả các bước kiểm đang có,
// không dựng, không sửa, không gọi AI. Khâu chưa chạy = 'none', kết quả của bản dựng cũ = 'stale': cả hai không tính là đạt.
//
//   node scripts/scorecard.mjs <thư mục dự án> [--json] [--write] [--no-cut]
//   --write  thêm vào <dự án>/.studio/scorecard.json (giữ HISTORY lần gần nhất); không có thì không ghi gì vào dự án
//   --no-cut bỏ bước đo cắt ghép (bước duy nhất phải đọc tiếng bằng ffmpeg)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { checkProject, countKinds, cutLine } from './cut_check.mjs';
import { audibleFiles } from './cut_edges.mjs';
import { gateOf, qcHash } from './export_gate.mjs';
import { observe, plansOf } from './profile.mjs';
import { takeDoubts } from './stage_gates.mjs';

const SC = createRequire(import.meta.url)('../studio/features/93_scriptcut.core.js');

export const HISTORY = 50;
export const STAGES = { take: 'Chọn take', cat: 'Cắt ghép', dung: 'AI dựng (hình)', qc: 'QC đầy đủ', sua_tay: 'Sửa tay sau AI' };
const WORD = { ok: 'đạt', warn: 'cần xem', fail: 'không đạt', stale: 'kết quả cũ', none: 'chưa có', info: 'số đo' };

const readJ = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const capsOf = (dir, tl) => {
  const c = typeof tl.captions === 'string' ? readJ(path.join(dir, tl.captions)) : tl.captions;
  return Array.isArray(c) ? c : [];
};
const row = (stage, status, line, metrics = {}) => ({ stage, status, line, metrics });

// Dựng theo kịch bản (.studio/merge/plan.json): chấm theo câu. 'weak' = lời nói khác kịch bản, phải nghe lại.
function scriptStage(plan) {
  const st = SC.stats(plan), m = { segments: st.sents, missing: st.miss, weak: st.weak };
  if (!st.sents) return row('take', 'none', 'kế hoạch dựng theo kịch bản không có câu nào', m);
  const bad = [st.miss && `${st.miss}/${st.sents} câu chưa có lời`, st.weak && `${st.weak} câu cần nghe lại`].filter(Boolean);
  return row('take', bad.length ? 'warn' : 'ok', bad.length ? bad.join(', ') : `${st.sents} câu đều khớp kịch bản`, m);
}

export function takeStage(plan, merge) {
  if (!Array.isArray(plan?.picks) && merge?.mode === 'script' && Array.isArray(merge.frames)) return scriptStage(merge);
  if (!Array.isArray(plan?.picks)) return row('take', 'none', 'dự án không dựng nhiều take theo kịch bản');
  const picks = plan.picks.filter(p => !p.skip), missing = picks.filter(p => p.missing).length;
  const m = { segments: picks.length, missing, minRatio: Math.min(1, ...picks.filter(p => !p.missing).map(p => +p.ratio || 0)) };
  if (!picks.length) return row('take', 'none', 'kế hoạch chọn take không có đoạn nào', m);
  m.low = takeDoubts(plan).filter(d => d.code === 'low').length; // M394: cùng ngưỡng với hộp hỏi của Studio
  const bad = [missing && `${missing}/${picks.length} đoạn chưa có take khớp`, m.low && `${m.low} đoạn take khớp thấp`].filter(Boolean);
  return row('take', bad.length ? 'warn' : 'ok', bad.length ? bad.join(', ') : `${picks.length} đoạn đều có take`, m);
}

// r: kết quả checkProject; unread: số file tiếng không đo được (thiếu file / ffmpeg lỗi) → không được báo "đạt".
export function cutStage(r, { files = 0, unread = 0 } = {}) {
  if (!r) return row('cat', 'none', 'chưa đo');
  const list = r.before || [], m = { ...countKinds(list), files, unread };
  if (list.length) return row('cat', 'warn', cutLine(list), m);
  if (!files) return row('cat', 'none', 'không có tiếng để đo', m);
  if (unread) return row('cat', 'none', `không đo được ${unread}/${files} file tiếng`, m);
  return row('cat', 'ok', 'không thấy lỗi cắt', m);
}

const open = issues => (issues || []).filter(i => !i.fixed);
const sev = issues => ({ issues: issues.length, high: issues.filter(i => i.severity === 'high').length });

export function quickStage(q, hash) {
  if (!q) return row('dung', 'none', 'chưa chạy QC nhanh');
  const m = { ...sev(open(q.issues)), fixed: +q.fixed || 0 };
  if (q.hash !== hash) return row('dung', 'stale', 'timeline đã đổi sau lần QC nhanh', m);
  return row('dung', m.high ? 'fail' : m.issues ? 'warn' : 'ok', m.issues ? `còn ${m.issues} vấn đề hình (${m.high} mức cao)` : 'không thấy vấn đề hình', m);
}

export function fullStage(qc, hash) {
  if (!qc) return row('qc', 'none', 'chưa chạy Kiểm tra chất lượng');
  const g = gateOf(qc, { hashNow: hash });
  const m = { score: qc.score ?? null, ...sev(open(qc.issues)), claude: !!qc.claude?.used, blocked: g.blocked };
  if ((qc.hash_now ?? qc.hash) !== hash) return row('qc', 'stale', 'timeline đã đổi sau lần kiểm tra', m);
  const line = `điểm ${m.score ?? '?'}, còn ${m.issues} vấn đề (${m.high} mức cao)${m.claude ? '' : ', Claude chưa chấm'}${g.blocked ? ', đang chặn xuất' : ''}`;
  return row('qc', g.blocked || m.high ? 'fail' : m.issues || !m.claude ? 'warn' : 'ok', line, m);
}

// Số chỗ người dùng sửa so với bản AI giao: khối / SFX bị bỏ, khối chỉnh tay, dòng chữ phụ đề, kiểu phụ đề, gói.
export function editStage(delivered, tl, caps, plans) {
  if (!delivered?.timeline) return row('sua_tay', 'none', 'dự án chưa có bản AI giao');
  const o = observe(delivered.timeline, tl, { capsBefore: delivered.captions, capsAfter: caps, plans, since: delivered.at });
  const dropped = pairs => Object.values(pairs || {}).reduce((n, [a, b]) => n + Math.max(0, a - b), 0);
  const m = { blocksRemoved: dropped(o.types), sfxRemoved: dropped(o.sfxs), blocksEdited: o.touched || 0, wordsFixed: o.words?.length || 0,
    styleChanged: ['caption_style', 'pack'].filter(k => k in o).length,
    takesChanged: o.cuts?.take?.length || 0, cutsMoved: o.cuts?.trim?.n || 0, clipsMoved: o.cuts?.moved || 0 };
  m.total = m.blocksRemoved + m.sfxRemoved + m.blocksEdited + m.wordsFixed + m.styleChanged + m.takesChanged + m.cutsMoved + m.clipsMoved;
  return row('sua_tay', 'info', `${m.total} chỗ sửa (bỏ ${m.blocksRemoved} khối, ${m.sfxRemoved} SFX; chỉnh ${m.blocksEdited} khối; ${m.wordsFixed} chữ phụ đề; đổi ${m.takesChanged} take, dời ${m.cutsMoved} điểm cắt, xếp lại ${m.clipsMoved} clip)`, m);
}

export async function scorecard(dir, { cut = true } = {}) {
  const tl = readJ(path.join(dir, 'timeline.json'));
  if (!tl) throw new Error('Không đọc được timeline.json trong ' + dir);
  const st = path.join(dir, '.studio'), caps = capsOf(dir, tl), hash = qcHash(tl, caps);
  let cutRow = row('cat', 'none', 'bỏ qua (--no-cut)');
  if (cut) {
    try {
      const r = await checkProject(dir, { tl, caps }), files = audibleFiles(tl);
      cutRow = cutStage(r, { files: files.length, unread: files.filter(f => !r.an.get(f)).length });
    } catch (e) { cutRow = row('cat', 'none', 'không đo được: ' + e.message); }
  }
  const stages = [
    takeStage(readJ(path.join(st, 'takes_plan.json')), readJ(path.join(st, 'merge', 'plan.json'))),
    cutRow,
    quickStage(readJ(path.join(st, 'qc_quick.json')), hash),
    fullStage(readJ(path.join(st, 'qc.json')), hash),
    editStage(readJ(path.join(st, 'ai_result.json')), tl, caps, plansOf(dir)),
  ];
  const counts = {};
  for (const s of stages) counts[s.status] = (counts[s.status] || 0) + 1;
  return { version: 1, at: new Date().toISOString(), hash, counts, stages };
}

export function saveScorecard(dir, card) {
  const f = path.join(dir, '.studio', 'scorecard.json'), old = readJ(f);
  if (fs.existsSync(f) && !Array.isArray(old?.history)) throw new Error('scorecard.json hỏng, không ghi đè: ' + f);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify({ version: 1, history: [...(old?.history || []), card].slice(-HISTORY) }, null, 1));
  return f;
}

export const cardText = card => card.stages.map(s => `${STAGES[s.stage].padEnd(15)} ${WORD[s.status].padEnd(10)} ${s.line}`).join('\n');

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const a = process.argv.slice(2), dir = a.find(x => !x.startsWith('--'));
  if (!dir) { console.error('usage: node scripts/scorecard.mjs <thư mục dự án> [--json] [--write] [--no-cut]'); process.exit(2); }
  process.env.AVS_CUT_NOCACHE = '1'; // đo cắt ghép không ghi cache vào dự án
  try {
    const card = await scorecard(path.resolve(dir), { cut: !a.includes('--no-cut') });
    if (a.includes('--write')) saveScorecard(path.resolve(dir), card);
    console.log(a.includes('--json') ? JSON.stringify(card, null, 1) : cardText(card));
  } catch (e) { console.error(e.message); process.exit(1); }
}
