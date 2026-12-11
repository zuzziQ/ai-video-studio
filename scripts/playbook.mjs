// S50 M395: luật nghề của prompt nằm trong playbook, không nằm trong code.
// Bản gốc: assets/playbooks/<khâu>.md (theo repo). Phần học: $AVS_HOME/playbooks/<khâu>.md (theo máy), cùng dạng, được NỐI vào sau
// mục cùng tên của bản gốc. Mỗi mục bắt đầu bằng dòng "## <khoá>"; chữ trước mục đầu tiên là ghi chú, không vào prompt.
import fs from 'node:fs';
import os from 'node:os';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'playbooks');
export const learnedHome = () => path.join(process.env.AVS_HOME || path.join(os.homedir(), '.ai-video-studio'), 'playbooks');
// S50 M397: AVS_PLAYBOOK_TRIAL = thư mục bản thử → dựng bằng phần học đang chờ duyệt, bản đang dùng không đổi.
const learnedDir = () => process.env.AVS_PLAYBOOK_TRIAL || learnedHome();
const learnedText = name => {
  try { return fs.readFileSync(path.join(learnedDir(), name + '.md'), 'utf8'); }
  catch (e) { if (e.code !== 'ENOENT') console.log(`Playbook ${name}: bỏ qua phần học (${e.message})`); return ''; }
};
export function basePlaybook(name) {
  if (!/^\w+$/.test(name)) throw new Error('Tên playbook không hợp lệ: ' + name);
  return sections(fs.readFileSync(path.join(BASE, name + '.md'), 'utf8'));
}
/** Dấu của bản gốc + phần học (mặc định phần đang dùng): biết một dự án được dựng bằng playbook nào. */
export function playbookHash(name, learned = learnedText(name)) {
  return crypto.createHash('sha256').update(JSON.stringify([basePlaybook(name), sections(learned)])).digest('hex').slice(0, 16);
}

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
  const base = basePlaybook(name), learned = sections(learnedText(name));
  return (key, vars = {}) => {
    if (!base[key]) throw new Error(`Playbook ${name}: thiếu mục "${key}"`);
    const text = base[key].replace(/\{\{(\w+)\}\}/g, (m, v) => {
      if (vars[v] === undefined) throw new Error(`Playbook ${name}: mục "${key}" thiếu biến ${m}`);
      return String(vars[v]);
    });
    return learned[key] ? `${text}\n${learned[key]}` : text;
  };
}
