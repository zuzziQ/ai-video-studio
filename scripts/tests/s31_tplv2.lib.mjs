// S31 M219: tải applyTemplate (engine/packs/core.js) vào vm, không recipe (PACKS rỗng), để test mẫu bản 2 và so mẫu bản 1 từng byte
// với ảnh chụp trước khi sửa (scripts/tests/fixtures/s31_tplv1.json, sinh bằng `node scripts/tests/s31_tplv2.lib.mjs --snap`).
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { readSrc } from './_src.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const SNAP = path.join(ROOT, 'scripts', 'tests', 'fixtures', 's31_tplv1.json');
export const TPL_DIR = path.join(ROOT, 'templates');
export const sha = s => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);

export function loadApply() {
  const ctx = { window: {}, MODULES: {}, PACKS: [], BR: () => ({}), console };
  const src = readSrc(path.join(ROOT, 'engine', 'packs', 'core.js')), i = src.indexOf('// ---------- templates');
  vm.runInNewContext(src.slice(i) + ';this.applyTemplate = applyTemplate;', ctx);
  return ctx.applyTemplate;
}
export const templates = () => fs.readdirSync(TPL_DIR).filter(f => f.endsWith('.json') && f !== 'index.json').sort()
  .map(f => ({ f, raw: readSrc(path.join(TPL_DIR, f)) }));
// 6 lần áp mỗi mẫu: 15 / 60 / 120 s × dọc / ngang, có một scene người dùng giữ lại
export function outputs(apply, raw) {
  const out = [];
  for (const dur of [15, 60, 120]) for (const [width, height] of [[1080, 1920], [1920, 1080]]) {
    const tl = { duration: dur, width, height, scenes: [{ type: 'text', t0: 1, t1: 2, lines: [{ text: 'của tôi', t: 1 }] }] };
    out.push(JSON.stringify(apply(tl, JSON.parse(raw), [], 'Tiêu đề')));
  }
  return out.join('\n');
}

if (process.argv.includes('--snap')) {
  const apply = loadApply(), snap = {};
  for (const { f, raw } of templates()) snap[f] = { tpl: sha(raw), out: sha(outputs(apply, raw)) };
  fs.mkdirSync(path.dirname(SNAP), { recursive: true });
  fs.writeFileSync(SNAP, JSON.stringify(snap, null, 1) + '\n');
  console.log('snapshot', Object.keys(snap).length, 'mẫu →', path.relative(ROOT, SNAP));
}
