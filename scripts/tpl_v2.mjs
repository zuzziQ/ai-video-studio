// S31 M219: chuyển mẫu (templates/*.json) sang bản 2 (v: 2): mỗi scene module có bộ chuyển (engine/explode.js) thành một nhóm
// element (grp + grp_name, mỗi phần mang xpl = loại module gốc). Scene chưa có bộ chuyển giữ nguyên, nên một mẫu có thể trộn
// module với nhóm element. Mặc định chạy thử (không ghi); --write ghi file; --report in thêm phần lệch / phần động theo loại.
//   node scripts/tpl_v2.mjs <id…|--all|--user> [--write] [--report]   (--all: templates/ + templates/user/; --user: chỉ user)
// Thư viện: convertTemplate(tpl) → { tpl, exploded, left, dyn, missing, full } (không sửa tpl gốc);
// groupAudit(tpl, appliedTl, dur) → [{ k: 'grp_skew', msg }]: nhóm có phần bị lệch thời gian sau applyTemplate
// (scripts/fx_audit.mjs và scripts/tests/s31_tplv2.test.mjs dùng). Spec: references/templates.md mục "Mẫu bản 2".
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const X = createRequire(import.meta.url)(path.join(ROOT, 'engine', 'explode.js'));
const ELEM = new Set(['text', 'shape', 'photo', 'sticker', 'celem', 'icon', 'emoji_pop']);
const nameOf = s => (s.type === 'hf' ? 'hf:' + (s.block || s.hf || '?') : s.type);
const inc = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };

export function convertTemplate(tpl0) {
  const tpl = JSON.parse(JSON.stringify(tpl0));
  const [W, H] = tpl.aspect === '16:9' ? [1280, 720] : [720, 1280];
  const left = {}, dyn = {}, missing = {}, scenes = [], used = new Set((tpl.scenes || []).map(s => s && s.grp).filter(Boolean));
  let exploded = 0;
  for (const s of tpl.scenes || []) {
    if (!s || s.xpl || s.grp || ELEM.has(s.type) || !X.has(s)) {
      if (s && !s.xpl && !s.grp && !ELEM.has(s.type)) inc(left, nameOf(s));
      scenes.push(s);
      continue;
    }
    let n = 1; while (used.has(`${s.type}_${n}`)) n++;
    const grp = `${s.type}_${n}`; used.add(grp);
    const r = X.explode(s, { brand: tpl.brand || {}, W, H, grp, scenes: tpl.scenes });
    // nhóm cần ≥ 2 phần (build_templates từ chối nhóm một phần): ra một phần thì giữ module
    if (!r.ok || r.elements.length < 2) { inc(left, nameOf(s)); scenes.push(s); continue; }
    exploded++;
    for (const e of r.elements) { if (e.type === s.type) inc(dyn, s.type); scenes.push({ ...e, xpl: s.type }); }
    for (const m of r.missing || []) (missing[s.type] = missing[s.type] || new Set()).add(m);
  }
  tpl.scenes = scenes;
  if (exploded || scenes.some(s => s && s.xpl)) {
    // v ngay sau id (dễ thấy khi mở file)
    const { id, v, ...rest } = tpl; // eslint-disable-line no-unused-vars
    return { tpl: { id, v: 2, ...rest }, exploded, left, dyn, missing: Object.fromEntries(Object.entries(missing).map(([k, v]) => [k, [...v]])), full: !Object.keys(left).length };
  }
  return { tpl, exploded, left, dyn, missing: {}, full: !!scenes.length && !Object.keys(left).length };
}

// Mỗi nhóm của mẫu sau khi áp: từ khung mới [A0, A1] của nhóm suy ra hệ số f, rồi kiểm từng phần theo luật đặt lại theo nhóm
// (điểm vào A0 + (t0 − T0)·min(1, f), điểm ra A0 + (t1 − T0)·f). Lệch > 0,05 s (thường do bị kẹp ở cuối video) = phần lệch.
export function groupAudit(tpl, tl, dur) {
  const src = tpl.scenes || [], own = (tl.scenes || []).filter(s => s._tpl), out = [];
  if (own.length !== src.length) return [{ k: 'grp_skew', msg: `số scene mẫu ${src.length} ≠ đã áp ${own.length}` }];
  const by = {};
  src.forEach((s, i) => { if (s && s.grp && s.t0 != null && s.t1 != null) (by[s.grp] = by[s.grp] || []).push(i); });
  for (const [g, idx] of Object.entries(by)) {
    if (idx.length < 2) continue;
    const T0 = Math.min(...idx.map(i => src[i].t0)), T1 = Math.max(...idx.map(i => src[i].t1));
    const A0 = Math.min(...idx.map(i => own[i].t0)), A1 = Math.max(...idx.map(i => own[i].t1));
    const f = (A1 - A0) / Math.max(.01, T1 - T0), gk = Math.min(1, f);
    const bad = idx.filter(i => Math.abs(own[i].t0 - (A0 + (src[i].t0 - T0) * gk)) > .05 || Math.abs(own[i].t1 - (A0 + (src[i].t1 - T0) * f)) > .05
      || new Set(idx.map(j => own[j].grp)).size !== 1);
    const nm = (src.find(s => s.grp === g && s.grp_name) || {}).grp_name || g;
    if (bad.length) out.push({ k: 'grp_skew', msg: `nhóm "${nm}" lệch thời gian giữa các phần (${bad.length}/${idx.length} phần, ${A0.toFixed(2)}–${A1.toFixed(2)} s trên video ${dur} s)` });
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const a = process.argv.slice(2), WRITE = a.includes('--write'), REPORT = a.includes('--report'), USER = a.includes('--user');
  const ids = a.filter(x => !x.startsWith('--')), dir = path.join(ROOT, 'templates');
  // S31 M227: mẫu người dùng (templates/user/, gồm mẫu của gói style u_*): --all quét cả hai thư mục, --user chỉ thư mục user
  const ls = d => { try { return fs.readdirSync(d).filter(f => f.endsWith('.json') && f !== 'index.json').sort().map(f => ({ f, d })); } catch { return []; } };
  const files = [...(USER ? [] : ls(dir)), ...ls(path.join(dir, 'user'))];
  if (!ids.length && !a.includes('--all') && !USER) { console.error('usage: node scripts/tpl_v2.mjs <id…|--all|--user> [--write] [--report]'); process.exit(1); }
  const todo = ids.length ? ids.map(i => files.find(x => x.f === i.replace(/\.json$/, '') + '.json') || { f: i, miss: true }) : files;
  const miss = todo.filter(x => x.miss).map(x => x.f);
  if (miss.length) { console.error('không có mẫu:', miss.join(', ')); process.exit(1); }
  const tot = { tpl: 0, exploded: 0, full: 0, left: {}, written: 0, nox: {} };
  for (const { f, d } of todo) {
    let t; try { t = JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')); } catch (e) { console.log(`${f.padEnd(30)} bỏ qua: JSON lỗi (${e.message.slice(0, 60)})`); continue; }
    const r = convertTemplate(t);
    if (d !== dir && /^u_/.test(String(t.pack || ''))) { // gói người dùng: chưa có bộ chuyển, module (scene riêng và recipe) giữ nguyên
      for (const k of Object.keys(r.left)) inc(tot.nox, k, r.left[k]);
      if (t.use_recipe !== false) inc(tot.nox, `recipe ${t.pack}`);
    }
    tot.tpl++; tot.exploded += r.exploded; if (r.full) tot.full++;
    for (const [k, n] of Object.entries(r.left)) inc(tot.left, k, n);
    const lf = Object.entries(r.left).map(([k, n]) => `${k}×${n}`).join(', ');
    console.log(`${String(t.id || f.replace(/\.json$/, '')).padEnd(30)}${d !== dir ? ' (user)' : ''} rã ${String(r.exploded).padStart(2)}${!(t.scenes || []).length ? ' · không có scene riêng (chỉ recipe)' : r.full ? ' · đã rã hết' : ` · còn module: ${lf}`}${t.v === 2 ? ' · (đã là bản 2)' : ''}`);
    if (REPORT) {
      for (const [k, v] of Object.entries(r.missing)) console.log(`   lệch ${k}: ${v.join('; ')}`);
      for (const [k, n] of Object.entries(r.dyn)) console.log(`   phần động giữ khối (C44): ${k}×${n}`);
    }
    if (WRITE && r.tpl.v === 2 && JSON.stringify(r.tpl) !== JSON.stringify(t)) { fs.writeFileSync(path.join(d, f), JSON.stringify(r.tpl, null, 1) + '\n'); tot.written++; }
  }
  const nx = Object.entries(tot.nox).map(([k, n]) => `${k}×${n}`).join(', ');
  if (nx) console.log(`
mẫu của gói người dùng (u_*) giữ module (chưa có bộ chuyển, mẫu không đổi): ${nx}`);
  const lt = Object.entries(tot.left).sort((p, q) => q[1] - p[1]).slice(0, REPORT ? 1e9 : 15).map(([k, n]) => `${k}×${n}`).join(', ');
  console.log(`\n${tot.tpl} mẫu · rã ${tot.exploded} scene · ${tot.full} mẫu đã rã hết${lt ? ` · còn nhiều nhất: ${lt}${!REPORT && Object.keys(tot.left).length > 15 ? ` … (${Object.keys(tot.left).length} loại, --report để xem hết)` : ''}` : ''}${WRITE ? ` · đã ghi ${tot.written} file` : ' · chạy thử (thêm --write để ghi)'}`);
}
