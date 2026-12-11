// S50 M393 · Bộ dự án mẫu (references/qc-variants.md mục 5): chạy bảng điểm cho từng dự án rồi so với mốc đã lưu, để biết
// một thay đổi (playbook, prompt, luật) làm kết quả tốt hơn hay kém đi. Không dựng lại video: dựng xong mới chạy.
//
//   node scripts/benchset.mjs <bộ.json> [--save] [--no-cut] [--json]
//   bộ.json: { "cases": [ { "name": "...", "dir": "<thư mục dự án>" } ] }   (dir tương đối tính từ thư mục chứa bộ.json)
//   --save  ghi kết quả lần này làm mốc vào <bộ>.baseline.json (chạy lần đầu, hoặc khi chấp nhận bản mới)
// Mã thoát: 0 không kém đi · 1 có ca kém đi hoặc lỗi · 2 sai cách dùng / chưa có mốc.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STAGES, scorecard } from './scorecard.mjs';

// Số càng nhỏ càng tốt; 'score' của QC thì ngược lại.
const LOWER = { take: ['missing', 'weak'], cat: ['cut_tight', 'tail_extra', 'dup_speech', 'voice_lost', 'vo_overlap', 'unread'], dung: ['issues', 'high'], qc: ['issues', 'high'], sua_tay: ['total'] };
const HIGHER = { qc: ['score'] };
const RANK = { ok: 0, warn: 1, fail: 2 };

/** So một ca → { worse: [], better: [] }. Khâu từng đo được mà nay mất số đo (none / stale) tính là kém đi. */
export function compareCard(base, now) {
  const worse = [], better = [], old = new Map((base?.stages || []).map(s => [s.stage, s]));
  for (const s of now.stages) {
    const b = old.get(s.stage), name = STAGES[s.stage];
    if (!b || b.status === 'none' || b.status === 'stale') continue;
    if (s.status === 'none' || s.status === 'stale') { worse.push(`${name}: mốc có số đo, lần này ${s.status === 'stale' ? 'kết quả cũ' : 'không có'}`); continue; }
    if (s.status in RANK && b.status in RANK && s.status !== b.status) (RANK[s.status] > RANK[b.status] ? worse : better).push(`${name}: ${b.status} → ${s.status}`);
    for (const [keys, sign] of [[LOWER[s.stage], 1], [HIGHER[s.stage], -1]]) {
      for (const k of keys || []) {
        const x = b.metrics?.[k], y = s.metrics?.[k];
        if (typeof x !== 'number' || typeof y !== 'number' || x === y) continue;
        ((y - x) * sign > 0 ? worse : better).push(`${name}: ${k} ${x} → ${y}`);
      }
    }
  }
  return { worse, better };
}

export const baselineFile = set => set.replace(/\.json$/i, '') + '.baseline.json';

export async function runSet(setFile, { cut = true } = {}) {
  const set = JSON.parse(fs.readFileSync(setFile, 'utf8'));
  if (!Array.isArray(set.cases) || !set.cases.length) throw new Error('Bộ mẫu không có "cases"');
  const names = set.cases.map(c => c?.name);
  if (set.cases.some(c => !c?.name || !c?.dir) || new Set(names).size !== names.length) throw new Error('Mỗi ca cần "name" (không trùng) và "dir"');
  const cases = [];
  for (const c of set.cases) {
    try { cases.push({ name: c.name, card: await scorecard(path.resolve(path.dirname(setFile), c.dir), { cut }) }); }
    catch (e) { cases.push({ name: c.name, error: e.message }); }
  }
  return cases;
}

/** Mốc + lần chạy → từng ca. Ca lỗi, hoặc ca có trong mốc mà bị rút khỏi bộ, đều tính là kém đi. */
export function compareSet(baseline, cases) {
  const old = new Map((baseline?.cases || []).map(c => [c.name, c]));
  const rows = cases.map(c => {
    if (c.error) return { name: c.name, worse: [c.error], better: [] };
    const b = old.get(c.name)?.card;
    return b ? { name: c.name, ...compareCard(b, c.card) } : { name: c.name, worse: [], better: [], fresh: true };
  });
  for (const name of old.keys()) if (!cases.some(c => c.name === name)) rows.push({ name, worse: ['ca bị rút khỏi bộ mẫu'], better: [] });
  return rows;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const a = process.argv.slice(2), set = a.find(x => !x.startsWith('--'));
  if (!set) { console.error('usage: node scripts/benchset.mjs <bộ.json> [--save] [--no-cut] [--json]'); process.exit(2); }
  process.env.AVS_CUT_NOCACHE = '1';
  try {
    const file = path.resolve(set), base = baselineFile(file);
    const cases = await runSet(file, { cut: !a.includes('--no-cut') });
    if (a.includes('--save')) {
      const bad = cases.filter(c => c.error);
      if (bad.length) throw new Error('Không lưu mốc, có ca lỗi: ' + bad.map(c => `${c.name} (${c.error})`).join('; '));
      fs.writeFileSync(base, JSON.stringify({ version: 1, at: new Date().toISOString(), cases }, null, 1));
      console.log(`Đã lưu mốc ${cases.length} ca: ${base}`);
    } else {
      if (!fs.existsSync(base)) { console.error('Chưa có mốc, chạy với --save trước: ' + base); process.exit(2); }
      const rows = compareSet(JSON.parse(fs.readFileSync(base, 'utf8')), cases), n = rows.filter(r => r.worse.length).length;
      if (a.includes('--json')) console.log(JSON.stringify(rows, null, 1));
      else {
        for (const r of rows) console.log([`${r.worse.length ? 'KÉM' : r.better.length ? 'TỐT HƠN' : r.fresh ? 'CA MỚI' : 'NHƯ CŨ'}  ${r.name}`, ...r.worse.map(x => '  - ' + x), ...r.better.map(x => '  + ' + x)].join('\n'));
        console.log(n ? `${n}/${rows.length} ca kém đi: không nhận bản mới.` : `Không ca nào kém đi (${rows.length} ca).`);
      }
      process.exitCode = n ? 1 : 0;
    }
  } catch (e) { console.error(e.message); process.exit(1); }
}
