// S50 M395: luật nghề của prompt nằm trong playbook, không nằm trong code.
// Bản gốc: assets/playbooks/<khâu>.md (theo repo). Phần học: $AVS_HOME/playbooks/<khâu>.md (theo máy), cùng dạng, được NỐI vào sau
// mục cùng tên của bản gốc. Mỗi mục bắt đầu bằng dòng "## <khoá>"; chữ trước mục đầu tiên là ghi chú, không vào prompt.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'playbooks');
const learnedDir = () => path.join(process.env.AVS_HOME || path.join(os.homedir(), '.ai-video-studio'), 'playbooks');

export function sections(md) {
  const out = {};
  let key = null;
  for (const line of String(md).split(/\r?\n/)) {
    const h = line.match(/^## +(\S+)\s*$/);
    if (h) out[key = h[1]] = [];
    else if (key) out[key].push(line);
  }
  for (const k of Object.keys(out)) out[k] = out[k].join('\n').trim();
  return out;
}

/** → rule(khoá, biến): chữ của mục, `{{tên}}` thay bằng biến (chỉ ở bản gốc), rồi nối phần học. Thiếu mục hoặc biến thì báo lỗi. */
export function playbook(name) {
  const base = sections(fs.readFileSync(path.join(BASE, name + '.md'), 'utf8'));
  let learned = {};
  try { learned = sections(fs.readFileSync(path.join(learnedDir(), name + '.md'), 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') console.log(`Playbook ${name}: bỏ qua phần học (${e.message})`); }
  return (key, vars = {}) => {
    if (!base[key]) throw new Error(`Playbook ${name}: thiếu mục "${key}"`);
    const text = base[key].replace(/\{\{(\w+)\}\}/g, (m, v) => {
      if (vars[v] === undefined) throw new Error(`Playbook ${name}: mục "${key}" thiếu biến ${m}`);
      return String(vars[v]);
    });
    return learned[key] ? `${text}\n${learned[key]}` : text;
  };
}
