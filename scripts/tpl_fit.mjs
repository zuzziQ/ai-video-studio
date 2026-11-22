// "Bám lời thoại": after a template is applied, fit its scenes to what is actually said in the clip (spec: references/tpl-fit.md).
//   node scripts/tpl_fit.mjs <project_dir | timeline.json> [--claude] [--model sonnet] [--no-images] [--dry]
// Template scenes (_tpl / _recipe, not edited by hand = no _orig) get:
//   1. timing — each starts on the sentence where the speaker talks about it (Claude picks the word; offline: nearest sentence start),
//   2. text — every placeholder ("Tên sản phẩm", "Ưu điểm thứ nhất", HyperFrames vars/texts…) rewritten from the speech,
//   3. images — template sample photos (examples/media) replaced by stock photos found for that sentence (needs internet),
//   4. captions — 1–2 keywords per line highlighted (Claude only).
// Full-length frames/backgrounds and scenes marked keep:true keep their timing. Writes timeline.json in place (+ .bak) and prints
// "@@ p step" progress lines and a final JSON summary line {fit, texts, images, hl, claude, missing[]}.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadProject, callClaude, parseJson } from './ai_edit.mjs';
import { sentences, search as stockSearch, fetchMedia } from './ai_broll.mjs';
import { keywordsOf, queriesOf, rankImages, slotOrientation, mediaHashes, fileHash, dropMedia } from './fit_images.mjs';
import { readScript, scriptMarks, scriptPrompt } from './script_doc.mjs';
import { createRequire } from 'node:module';
import { rmSync } from './fs_rm.mjs';

const TplFitCore = createRequire(import.meta.url)('../studio/features/27_tplfit.core.js'); // S31 M225: dấu vân tay scene cho bản vá

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const r2 = v => Math.round(v * 100) / 100;
const fold = s => String(s).toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[̀-ͯ]/g, '');

// ---------- text slots of a scene ----------
const NONTEXT = new Set(['type', 'id', 'style', 'anim', 'from', 'to', 'icon', 'icons', 'enter', 'color', 'align', 'mode', 'bg', 'kind', 'gradient',
  'glow', 'glow2', 'frame', 'media', 'trans', 'template', 'pal', 'block', 'fit', 'grade', 'side', 'font', 'theme', 'preset', 'hl', 'variant',
  'speaker_pos', 'seq', 'corner', 'screen', 'layout', 'better', 'win', 'tier', 'verdict', 'avatar', 'tiles', 'images', 'image', 'logo', 'emoji',
  'emojis', 'burst', 'e', 'role', 'src', 'url', 'clock', 'coord', 'broll', 'cid', 'note', '_orig', '_tpl', '_recipe', '_auto', '_ai', 'placeholder',
  'grp', 'grp_name', 'xpl', 'spec', 'fill', 'stroke', 'name', 'k', 'card']); // S31 M223: id / tên nhóm, loại gốc của phần rã: Claude viết lại thì nhóm vỡ (id khác nhau giữa các phần)
const EMOJI_KEYS = new Set(['icon', 'emoji', 'e', 'burst', 'src', 'logo']);
const isEmoji = v => typeof v === 'string' && v.length <= 8 && /\p{Extended_Pictographic}/u.test(v) && !/\p{L}/u.test(v);
const IMG_KEYS = new Set(['image', 'media', 'bg', 'before', 'after', 'tiles', 'images', 'avatar', 'src']);
const isImg = v => typeof v === 'string' && /^media\/[^%]+\.(?:jpe?g|png|webp)$/i.test(v);
const isText = v => typeof v === 'string' && /\p{L}/u.test(v) && !/^(#|si:|var\(|https?:|media\/|broll\/|assets\/)/.test(v) && !/\.(jpe?g|png|webp|mp4|svg)$/i.test(v)
  && !/^[a-z_]{1,8}$/.test(v) && !/^@[a-z]/.test(v) && !/\{[a-z_]+\}/.test(v); // S31 M227: @primary / @accent, chỗ giữ {text}

let HF = null;
function hfCatalog() {
  if (HF) return HF;
  const win = {};
  for (const f of ['engine/hf/catalog.js', 'engine/hf/vi.js']) {
    try { vm.runInNewContext(fs.readFileSync(path.join(SKILL, f), 'utf8'), { window: win }); } catch { /* engine without HyperFrames */ }
  }
  return (HF = win.HF_CATALOG || {});
}
// [{path:[…keys], ex:"current text"}] — path is relative to the scene; hf scenes expose vars.<id> and texts.<i>.
export function textSlots(s) {
  const out = [];
  if (s.type === 'hf') {
    const b = hfCatalog()[s.block]; if (!b) return out;
    for (const v of b.vars || []) if (v.type === 'string') {
      const cur = s.vars?.[v.id] ?? b.vi?.[v.id] ?? v.def;
      if (isText(String(cur ?? ''))) out.push({ path: ['vars', v.id], ex: String(cur), label: v.label });
    }
    for (const t of b.texts || []) {
      const cur = s.texts?.[t.i] ?? b.vit?.[t.i] ?? t.def;
      if (cur && isText(String(cur))) out.push({ path: ['texts', String(t.i)], ex: String(cur) });
    }
    return out;
  }
  // S31 M227: celem (spec khai báo) chỉ có ô s.text và chữ thật trong lớp text (không phải chỗ giữ '{text}'): Claude không đụng
  // màu, khoá k, tên… của spec, nếu không spec trượt CELEM.check hoặc lớp chữ mất liên kết với s.text
  if (s.type === 'celem') {
    if (isText(s.text)) out.push({ path: ['text'], ex: s.text });
    (Array.isArray(s.spec?.layers) ? s.spec.layers : []).forEach((L, i) => {
      if (L && L.k === 'text' && isText(L.text)) out.push({ path: ['spec', 'layers', i, 'text'], ex: L.text });
    });
    return out;
  }
  const walk = (o, p) => {
    if (Array.isArray(o)) return o.forEach((x, i) => walk(x, [...p, i]));
    if (o && typeof o === 'object') {
      for (const [k, v] of Object.entries(o)) {
        if (EMOJI_KEYS.has(k) && isEmoji(v)) out.push({ path: [...p, k], ex: v, emoji: true });
        else if (!NONTEXT.has(k) && !(p.length === 0 && /^(t|t0|t1)$/.test(k))) walk(v, [...p, k]);
      }
      return;
    }
    if (isText(o)) out.push({ path: p, ex: o });
  };
  walk(s, []);
  return out;
}
function imageSlots(s, samples) {
  const out = [];
  const walk = (o, p, key) => {
    if (Array.isArray(o)) return o.forEach((x, i) => walk(x, [...p, i], key));
    if (o && typeof o === 'object') { for (const [k, v] of Object.entries(o)) if (k !== 'seq') walk(v, [...p, k], k); return; }
    if (IMG_KEYS.has(key) && isImg(o) && samples.has(o)) out.push({ path: p, ex: o });
  };
  walk(s, [], '');
  return out;
}
const getP = (o, p) => p.reduce((a, k) => (a == null ? a : a[k]), o);
function setP(o, p, v) {
  let a = o;
  for (let i = 0; i < p.length - 1; i++) { if (a[p[i]] == null || typeof a[p[i]] !== 'object') a[p[i]] = typeof p[i + 1] === 'number' ? [] : {}; a = a[p[i]]; }
  a[p[p.length - 1]] = v;
}
const key = p => p.join('.');

// ---------- offline text: words from the sentence(s) being said ----------
const STOP = new Set(('la va thi ma cua cac nhung mot cai nay do day kia roi da se dang co duoc bi cho voi de tu den o tren duoi trong ngoai ban ' +
  'chung ta toi minh em anh chi no ho nguoi ai gi sao nao the vay nhe a ah oi u um nhu khi neu vi nen cung con van can phai lam di ' +
  'bay gio hien nay luc sau truoc nua hay hoac rat qua nhieu it moi tung ca hon nhat dau thoi ha ak uh ok oke').split(' '));
// Also used by the "Ngắn hơn" text assistant (scripts/assist.mjs) as its offline fallback, with an explicit max length.
export function phrase(text, ex, maxLen) {
  const ws = String(text).replace(/[.,!?…:;"“”()]/g, ' ').split(/\s+/).filter(Boolean);
  const content = ws.map(w => ({ w, stop: STOP.has(fold(w)) }));
  while (content.length && content[0].stop) content.shift();
  while (content.length && content[content.length - 1].stop) content.pop();
  const max = maxLen || Math.max(10, Math.round(ex.length * 1.25));  // ex padded by callers that already cut to length
  let s = '';
  for (const { w } of content) { if ((s + ' ' + w).trim().length > max) break; s = (s + ' ' + w).trim(); }
  if (!s) return null;
  if (ex === ex.toUpperCase() && /\p{Lu}/u.test(ex)) return s.toUpperCase();
  return s[0].toUpperCase() + s.slice(1);
}
// Graphics are laid out for the sample text: longer text is cut by the box (tpl_text_audit.mjs: at 1.4× the sample 41/90
// templates clip). Short fields get a few spare characters, longer ones ~15 %.
export const maxLen = ex => { const n = [...String(ex)].length; return n <= 12 ? n + 4 : Math.ceil(n * 1.15); };
// Cut at a word boundary (per line for multi-line fields), dropping a dangling joiner word / punctuation.
export function clampLen(v, max) {
  if ([...v].length <= max) return v;
  let s = [...v].slice(0, max + 1).join('');
  s = s.includes(' ') ? s.replace(/\s+\S*$/, '') : [...s].slice(0, max).join('');
  return s.replace(/[\s,;:–-]+$/, '').replace(/\s+(và|của|cho|với|là|để|thì|mà|các|những)$/i, '') || [...v].slice(0, max).join('');
}
const NUM = /\d+(?:[.,]\d+)?\s*(?:%|tỷ|triệu|nghìn|k|đ|m²|năm|ngày|giờ|phút)?/i;

// ---------- timing ----------
const FRAME = (s, dur) => s.keep || s.t1 - s.t0 >= dur * .4;
function mine(s) { return (s._tpl || s._recipe) && !s._orig && !s._auto; }

// onProc / cancelled: from a Studio job, so 'Dừng' stops the model call and does not fall back to the automatic fit.
// S31 M225 onEarly (Studio, route 27_tplfit): chạy hai pha để không khoá timeline suốt lúc Claude viết chữ / tìm ảnh. Pha 1 canh giờ
// (tự động, không Claude) rồi ghi timeline.json và gọi onEarly() (route nhả khoá). Pha 2 làm như cũ trên bản trong bộ nhớ nhưng KHÔNG
// ghi timeline.json / captions nữa: sum.patch = { scenes: [{ k, fp, scene }], hl: [{ c, w, word }] } để trình duyệt gộp vào scene
// còn y như pha 1 (studio/features/27_tplfit.core.js merge). Không có onEarly (autopilot, CLI) thì ghi một lần lúc xong như trước.
export async function fitProject(src, { claude = false, model = 'sonnet', images = true, dry = false, say = () => {}, onProc, cancelled = () => false, onEarly = null } = {}) {
  const { dir, tlFile, tl, caps } = loadProject(src);
  if (!caps.length) throw new Error('Dự án chưa có lời thoại (phụ đề) — cần tạo lời thoại trước.');
  const dur = tl.duration, sents = sentences(caps);
  const samples = new Set();
  const ex = path.join(SKILL, 'examples/media');
  if (fs.existsSync(ex)) for (const f of fs.readdirSync(ex)) samples.add('media/' + f);
  // every template scene gets speech text; only the ones that are not full-length frames / keep:true are re-timed
  const scenes = (tl.scenes || []).filter(mine).sort((a, b) => a.t0 - b.t0);
  const sum = { fit: scenes.length, texts: 0, images: 0, hl: 0, claude: null, missing: [], picks: [], script: 0 };
  const sc0 = readScript(dir), script = sc0?.align ? sc0 : null, marks = script ? scriptMarks(script) : []; // S17 M123
  if (!scenes.length) { say(1, 'Không có cảnh mẫu cần bám lời thoại'); return sum; }
  const info = scenes.map((s, i) => ({ i, s, fixed: FRAME(s, dur), texts: textSlots(s), imgs: images ? imageSlots(s, samples) : [] })).filter(x => !x.fixed || x.texts.length || x.imgs.length);
  const wordT = (c, w) => { const cap = caps[+c]; if (!cap) return null; const ws = cap.words; return (ws[Math.min(ws.length - 1, Math.max(0, +w || 0))] || {}).s ?? cap.t0; };

  // 0. (S31 M225) pha 1: canh giờ tự động trên một bản sao, ghi đĩa, nhả khoá. Chỉ dời t0/t1 (nhóm grp chung một ánh xạ, fitTimes).
  let fpA = null;
  if (onEarly && !dry) {
    const tlA = JSON.parse(JSON.stringify(tl)), scA = (tlA.scenes || []).filter(mine).sort((a, b) => a.t0 - b.t0);
    say(.05, 'Canh thời điểm từng cảnh theo câu nói');
    fitTimes(scA, info.map(x => ({ ...x, s: scA[x.i] })), { starts: sents.map(s => s.t0), dur, wordT });
    fs.copyFileSync(tlFile, tlFile + '.bak');
    fs.writeFileSync(tlFile, JSON.stringify(tlA, null, 1));
    fpA = tlA.scenes.map(TplFitCore.fp);
    await onEarly();
  }

  // 1. ask Claude (optional) ------------------------------------------------------------
  let plan = null;
  if (claude) {
    const transcript = caps.map((c, i) => `C${i} [${c.t0.toFixed(2)}–${c.t1.toFixed(2)}] ` + c.words.map((w, j) => `${j}:${w.w}`).join(' ')).join('\n');
    const fixedOf = i => info.find(x => x.i === i)?.fixed;
    const list = info.map(({ i, s, texts, imgs }) => {
      const b = s.type === 'hf' ? hfCatalog()[s.block] : null;
      return `S${i} type=${s.type}${b ? ` (${b.label})` : ''} hiện tại ${s.t0.toFixed(1)}–${s.t1.toFixed(1)}s, dài ${(s.t1 - s.t0).toFixed(1)}s${fixedOf(i) ? ' (khung/kết cố định — chỉ viết chữ, bỏ qua c/w)' : ''}\n` +
        texts.map(t => `  - "${key(t.path)}": ${JSON.stringify(t.ex)} (${t.emoji ? 'một emoji, đổi cho hợp nội dung' : `${t.ex.length} ký tự, TỐI ĐA ${maxLen(t.ex)}`}${t.label ? ', ' + t.label : ''})`).join('\n') +
        (imgs.length ? '\n' + imgs.map(m => `  - ẢNH "${key(m.path)}": ${m.ex}`).join('\n') : '');
    }).join('\n');
    const prompt = `Bạn là editor video tiếng Việt. Người dùng vừa chọn một mẫu dựng sẵn cho clip người nói dài ${dur}s. Các cảnh của mẫu đang chứa chữ và ảnh GIỮ CHỖ. Hãy làm cho TOÀN BỘ graphic khớp với lời thoại thật của clip.

# Lời thoại (C<chỉ số dòng> [giây], từng từ <chỉ số>:<từ>; nhận dạng tự động nên có thể sai chính tả)
${transcript}

# Các cảnh của mẫu (giữ thứ tự xuất hiện), các trường chữ cần viết lại và ảnh cần thay
${list}

${script ? `# Kịch bản của người dùng (phụ đề đã đúng nguyên văn; giờ đã khớp lời nói)
${scriptPrompt(script)}
LUẬT KỊCH BẢN: mẫu quyết định giao diện, kịch bản quyết định nội dung. Ô chữ của cảnh nằm trong khoảng giờ có dấu [HOOK] / CHỮ / [CTA] ghi đúng chữ đó; ảnh của cảnh trong khoảng giờ có B-ROLL tả đúng mô tả đó. Không tự nghĩ nội dung khác cho chỗ đã có dấu.

` : ''}# Việc cần làm
1. Mỗi cảnh S<i>: chọn thời điểm bắt đầu "c","w" = dòng/từ mà người nói bắt đầu nói tới nội dung của cảnh (cảnh mở đầu đặt ở câu đầu, cảnh kêu gọi/kết ở câu cuối). Giữ đúng thứ tự cảnh, không chồng nhau, "dur" 1.5–8 giây (gợi ý giữ gần độ dài hiện tại, cảnh cuối có thể kéo tới hết video).
2. "texts": viết lại MỌI trường chữ bằng nội dung lấy từ lời thoại (tên sản phẩm, con số, ưu/nhược điểm, giá, lời kêu gọi… đúng như người nói nói; sửa lỗi chính tả). KHÔNG vượt số ký tự TỐI ĐA của trường (graphic thiết kế cho độ dài chữ mẫu, dài hơn sẽ bị cắt mất chữ) — thà viết gọn hơn mẫu, giữ kiểu viết HOA nếu mẫu viết hoa, giữ định dạng (dấu phẩy ngăn các mục, *nhấn*, \\n xuống dòng). Nếu lời thoại không nhắc tới thông tin đó thì viết nội dung chung hợp với chủ đề clip — KHÔNG để lại chữ mẫu như "Tên sản phẩm", "ví dụ", "mẫu".
3. "images": với mỗi ẢNH, cho 2–4 từ khoá TIẾNG ANH để tìm ảnh stock minh hoạ đúng câu đang nói lúc đó. Từ khoá phải tả thứ CHỤP ĐƯỢC: người đang làm gì, đồ vật, nơi chốn (vd "woman editing video laptop", "hands typing keyboard", "office desk clock"); KHÔNG dùng từ trừu tượng hay khái niệm ("AI", "artificial intelligence", "success", "productivity", "growth") — muốn nói về AI thì tả cảnh như "robot hand laptop"; từ quan trọng nhất đặt trước. Ảnh không khớp sẽ bị bỏ, giữ ảnh mẫu.
4. "hl": với các dòng phụ đề có từ khoá quan trọng, chỉ số 1–2 từ cần nhấn (không phải dòng nào cũng cần).

Chỉ trả về DUY NHẤT một object JSON:
{"scenes":[{"i":0,"c":0,"w":0,"dur":3,"texts":{"<trường>":"…"},"images":{"<trường ảnh>":"english keywords"}}],"hl":[{"c":0,"w":[2]}]}`;
    fs.mkdirSync(path.join(dir, '.studio'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.studio/tplfit_prompt.txt'), prompt);
    const t0 = Date.now();
    say(.15, `Claude đang đọc lời thoại và viết lại ${info.reduce((n, x) => n + x.texts.filter(t => !t.emoji).length, 0)} chữ của mẫu`);
    try {
      for (let a = 0; a < 2 && !plan; a++) {
        const res = await callClaude(a ? prompt + '\n\nLần trước không phải JSON hợp lệ. Chỉ trả về JSON.' : prompt, model,
          () => say(Math.min(.7, .15 + .55 * (1 - Math.exp(-(Date.now() - t0) / 40000))), `Claude đang viết lại chữ theo lời thoại… ${Math.round((Date.now() - t0) / 1000)}s`), { onProc });
        fs.writeFileSync(path.join(dir, '.studio/tplfit_raw.txt'), res);
        try { plan = parseJson(res); } catch { plan = null; }
      }
      sum.claude = plan ? 'ok' : 'Claude không trả JSON hợp lệ — dùng cách tự động';
    } catch (e) { if (cancelled()) throw e; sum.claude = e.message; }
  }
  const byI = new Map((Array.isArray(plan?.scenes) ? plan.scenes : []).map(x => [+x.i, x]));

  // 2. timing ------------------------------------------------------------------------------
  say(.75, 'Canh thời điểm từng cảnh theo câu nói');
  fitTimes(scenes, info, { starts: sents.map(s => s.t0), dur, byI, wordT });

  // 2b. dấu kịch bản → cảnh của mẫu (S17 M123): [HOOK] vào cảnh mở đầu, [CTA] vào cảnh cuối, CHỮ / B-ROLL vào cảnh trùng giờ nhiều nhất.
  //     Chữ theo kịch bản, kiểu theo mẫu: chữ dấu thay ô chữ đầu tiên (các ô sau theo thứ tự), vẫn cắt theo độ dài ô.
  const forced = new Map(), brollQ = new Map();
  if (marks.length) {
    const withText = info.filter(x => x.texts.some(t => !t.emoji)).sort((a, b) => a.s.t0 - b.s.t0), withImg = info.filter(x => x.imgs.length);
    const ov = (x, m) => Math.min(x.s.t1, m.t1 + .5) - Math.max(x.s.t0, m.t0 - .5);
    const best = (pool, m) => pool.reduce((a, x) => (ov(x, m) > (a ? ov(a, m) : 0) ? x : a), null);
    const add = (x, text) => { if (x) forced.set(x.i, [...(forced.get(x.i) || []), text]); };
    for (const m of marks) {
      if (m.kind === 'hook') add(withText.find(x => !x.fixed) || withText[0], m.text);
      else if (m.kind === 'cta') add(withText[withText.length - 1], m.text);
      else if (m.kind === 'screen') add(best(withText.filter(x => x !== withText[withText.length - 1] || !marks.some(k => k.kind === 'cta')), m), m.text);
      else if (m.kind === 'broll') { const x = best(withImg.filter(y => !brollQ.has(y.i)), m); if (x) brollQ.set(x.i, m.text); }
    }
  }

  // 3. texts ------------------------------------------------------------------------------
  say(.8, 'Viết lại chữ của mẫu theo lời thoại');
  const sentAt = t => sents.find(x => x.t1 > t + .05) || sents[sents.length - 1];
  // Offline: the words said from the scene's start on, handed out in order so every field gets a different piece of speech.
  const wordsFrom = t => caps.flatMap(c => c.words.filter(w => (w.s ?? c.t0) >= t - .05).map(w => w.w));
  const taken = (ws, ex) => {
    while (ws.length && STOP.has(fold(ws[0]))) ws.shift();
    const max = Math.max(8, Math.round(ex.length * 1.15)), out = [];
    while (ws.length && (out.join(' ') + ' ' + ws[0]).trim().length <= max) out.push(ws.shift());
    if (!out.length && ws.length) out.push(ws.shift());
    while (out.length > 1 && STOP.has(fold(out[out.length - 1]))) ws.unshift(out.pop());
    return out.length ? phrase(out.join(' '), ex + ' '.repeat(10)) : null;
  };
  for (const { i, s, texts } of info) {
    const p = byI.get(i), given = p?.texts && typeof p.texts === 'object' ? p.texts : {};
    const pool = sents.filter(x => x.t1 > s.t0 && x.t0 < s.t1);
    let ws = wordsFrom(s.t0);
    if (ws.length < 6) ws = caps.flatMap(c => c.words.map(w => w.w)).slice(-40);
    const mk = [...(forced.get(i) || [])];
    const spec0 = s.type === 'celem' ? JSON.stringify(s.spec) : null; // S31 M227: spec hỏng sau khi viết chữ thì trả lại
    for (const t of texts) {
      let v = given[key(t.path)];
      if (!t.emoji && mk.length) { v = mk.shift(); sum.script++; } // S17 M123: chữ của dấu kịch bản thắng chữ Claude / tự động
      if (t.emoji) { if (isEmoji(v)) { setP(s, t.path, v); sum.texts++; } continue; } // offline: emojis stay
      if (typeof v !== 'string' || !v.trim()) {
        const money = /đ|tr|tỷ|k\b|\$/i.test(t.ex), pct = /%/.test(t.ex);
        if (/^\s*[\d.,+%-]+/.test(t.ex) || (/\d/.test(t.ex) && t.ex.length <= 14)) {
          // numbers only when the speech says one of the same kind (a price needs a currency word, a percentage needs %)
          const m = (pool.length ? pool : sents).map(x => NUM.exec(x.text)).find(m => m && (!money || /tỷ|triệu|nghìn|k|đ/i.test(m[0])) && (!pct || /%/.test(m[0])));
          v = m ? m[0].trim() : null;
        } else if (t.ex.includes(',') && t.path[0] === 'vars') {
          const parts = t.ex.split(','); v = parts.map(x => taken(ws, x)).filter(Boolean).join(',') || null;
        } else v = taken(ws, t.ex);
        if (!v) { sum.missing.push(t.ex); continue; }
      }
      v = String(v).trim();
      v = clampLen(v, maxLen(t.ex));
      if (t.path[0] === 'vars' && s.type === 'hf') { s.vars = s.vars || {}; s.vars[t.path[1]] = v; }
      else if (t.path[0] === 'texts' && s.type === 'hf') { s.texts = s.texts || {}; s.texts[t.path[1]] = v; }
      else setP(s, t.path, v);
      sum.texts++;
    }
    if (spec0 != null && !TplFitCore.celemOk(s)) { s.spec = JSON.parse(spec0); sum.missing.push('element riêng: chữ mới làm hỏng spec, giữ chữ mẫu'); }
    for (const m of mk) sum.missing.push(`dấu kịch bản “${String(m).slice(0, 40)}” (cảnh mẫu hết ô chữ)`); // S17 M123
  }

  // 4. images ----------------------------------------------------------------------------
  // A photo replaces a sample only when its title/tags contain the keywords (fit_images.mjs); otherwise the sample stays.
  const want = info.flatMap(({ i, s, imgs }) => imgs.map((m, k) => ({ s, m, q: (!k && brollQ.get(i)) || byI.get(i)?.images?.[key(m.path)] || sentAt(s.t0)?.text || '' })));
  if (want.length && !dry) {
    const vertical = (tl.height || 1920) > (tl.width || 1080), used = new Set(), hashes = mediaHashes(dir);
    let n = 0;
    for (const { s, m, q } of want) {
      say(.82 + .15 * (n++ / want.length), `Tìm ảnh theo lời thoại: ${String(q).slice(0, 40)}`);
      const orient = slotOrientation(m.path, m.ex, { vertical, skill: SKILL });
      let put = null;
      try {
        // Vietnamese (no Claude) is translated by search(); keywords then come from the English it searched with.
        // Tries: all keywords, then the first 2 — never a single word (fit_images.queriesOf).
        const find = async (qq, en) => {
          const r = await stockSearch(qq, { kind: 'photo', n: 20, en });
          if (r.missing?.length) sum.noStockKey = true;
          return r;
        };
        let kws = /^[\x00-\x7F]+$/.test(q) ? keywordsOf(q) : null, cands = [], tries = kws ? queriesOf(kws) : [];
        if (!kws) {
          const r = await find(q);
          kws = keywordsOf(r.en); cands = rankImages(r.items, kws, { want: orient, usedUrls: used });
          tries = queriesOf(kws).slice(1);
        }
        for (const qq of tries) {
          if (cands.length) break;
          cands = rankImages((await find(qq, qq)).items, kws, { want: orient, usedUrls: used });
        }
        // a downloaded picture identical to one already in the project (same bytes) is dropped for the next candidate
        for (const c of cands.slice(0, 3)) {
          const h = c.item; used.add(h.url);
          let f; try { f = await fetchMedia(h.url, dir, { kind: 'photo', name: 'fit-' + String(q).slice(0, 20), vertical,
            meta: { provider: h.provider, author: h.author, license: h.license, page: h.page, query: q } }); } catch { continue; }
          const hx = fileHash(path.join(dir, f.path));
          if (hashes.has(hx)) { dropMedia(dir, f.path); continue; }
          hashes.add(hx); put = { f, c }; break;
        }
      } catch { /* network */ }
      if (put) { setP(s, m.path, put.f.path); sum.images++; sum.picks.push({ q, file: put.f.path, title: put.c.item.title, score: put.c.score }); }
      else sum.missing.push('ảnh ' + m.ex.replace(/^media\//, '') + (q ? ` (không thấy ảnh khớp “${String(q).slice(0, 40)}”)` : ''));
    }
  }

  // 5. caption keywords --------------------------------------------------------------------
  const newHl = []; // S31 M225: chỉ từ pha 2 mới nhấn (từ người dùng vừa bỏ nhấn không bị nhấn lại)
  for (const h of Array.isArray(plan?.hl) ? plan.hl : []) {
    const c = caps[+h.c]; if (!c) continue;
    for (const w of (Array.isArray(h.w) ? h.w : [h.w]).slice(0, 2)) if (c.words[+w]) { if (!c.words[+w].hl) newHl.push({ c: +h.c, w: +w, word: c.words[+w].w }); c.words[+w].hl = true; sum.hl++; }
  }

  for (const s of scenes) s._fit = true;
  if (fpA) {
    // pha 2 không ghi đĩa: bản vá cho trình duyệt (người dùng có thể đang sửa timeline)
    sum.patch = { scenes: scenes.map(s => { const k = tl.scenes.indexOf(s); return { k, fp: fpA[k], scene: s }; }), hl: newHl };
  } else if (!dry) {
    fs.copyFileSync(tlFile, tlFile + '.bak');
    if (sum.hl) { const capFile = typeof tl.captions === 'string' ? tl.captions : 'work/captions.json'; fs.mkdirSync(path.dirname(path.join(dir, capFile)), { recursive: true }); fs.writeFileSync(path.join(dir, capFile), JSON.stringify(caps, null, 1)); tl.captions = capFile; }
    fs.writeFileSync(tlFile, JSON.stringify(tl, null, 1));
  }
  say(1, 'Xong');
  return sum;
}

// Bước 2 (canh giờ): cảnh không cố định nối nhau theo câu nói, không chồng lên nhau. S31 M216: các phần của một nhóm element
// (trường grp, ≥ 2 phần) canh như MỘT đơn vị theo hộp thời gian của cả nhóm và dời chung một ánh xạ, nếu không các phần vốn hiện
// cùng lúc bị xếp nối tiếp (bấm số hạng trên preview không ra nhóm vì phần còn lại chưa hiện). Kế hoạch của Claude (byI) cho
// bất kỳ phần nào của nhóm dùng làm điểm vào của cả nhóm.
export function fitTimes(scenes, info, { starts, dur, byI = new Map(), wordT = () => null }) {
  const cnt = {}; for (const s of scenes) if (s.grp) cnt[s.grp] = (cnt[s.grp] || 0) + 1;
  const units = [], seen = new Set();
  for (const x of info) {
    if (x.fixed) continue;
    const g = cnt[x.s.grp] > 1 ? x.s.grp : null;
    if (!g) { units.push({ s: x.s, mem: null, p: byI.get(x.i) }); continue; }
    if (seen.has(g)) continue;
    seen.add(g);
    const idx = scenes.map((s, i) => (s.grp === g ? i : -1)).filter(i => i >= 0), mem = idx.map(i => scenes[i]);
    units.push({ s: { t0: Math.min(...mem.map(m => m.t0)), t1: Math.max(...mem.map(m => m.t1)) }, mem, p: idx.map(i => byI.get(i)).find(Boolean) });
  }
  let prevEnd = 0;
  units.forEach(({ s, mem, p }, n) => {
    const len = s.t1 - s.t0, last = n === units.length - 1;
    const atStart = s.t0 < .5, atEnd = s.t1 >= dur - .3;
    let t0 = p ? wordT(p.c, p.w) : null;
    if (t0 == null) {
      if (atStart) t0 = s.t0;
      else {
        const cand = starts.filter(t => t >= prevEnd - .01 && t <= dur - .8);
        t0 = cand.length ? cand.reduce((a, b) => (Math.abs(b - s.t0) < Math.abs(a - s.t0) ? b : a)) : s.t0;
        if (Math.abs(t0 - s.t0) > 3) t0 = s.t0;
      }
    } else t0 = Math.max(0, t0 - .05);
    t0 = r2(Math.max(prevEnd, Math.min(dur - .8, t0)));
    const d = p && +p.dur > 0 && !mem ? Math.min(8, Math.max(1.2, +p.dur)) : len;
    let t1 = atEnd || (last && p && t0 + d > dur - 1) ? dur : t0 + d;
    const next = units[n + 1];
    if (next && !next.p) t1 = Math.min(t1, Math.max(t0 + 1.2, next.s.t0));
    t1 = r2(Math.min(dur, Math.max(t0 + .8, t1)));
    if (mem) for (const m of mem) shift(m, t0, t1, s.t0, s.t1); else shift(s, t0, t1);
    prevEnd = t1;
  });
}

// Move a scene to [t0,t1]: every absolute time inside (t, reveal_t, items[].t …) moves with it, scaled to the new length.
const TKEY = /^(t|out|strike_at|[a-z0-9_]*_t)$/;
// a0 / a1 (S31 M216): khung gốc của cả nhóm khi s là một phần của nhóm, để mọi phần dời cùng một ánh xạ.
function shift(s, t0, t1, a0 = s.t0, a1 = s.t1) {
  const k = (t1 - t0) / Math.max(.01, a1 - a0);
  const walk = o => {
    if (Array.isArray(o)) return o.forEach(walk);
    if (!o || typeof o !== 'object') return;
    for (const [kk, v] of Object.entries(o)) {
      if (TKEY.test(kk) && typeof v === 'number' && v >= a0 - .01 && v <= a1 + .01) o[kk] = r2(t0 + (v - a0) * k);
      else if (v && typeof v === 'object' && kk !== 'vars' && kk !== 'texts') walk(v);
    }
  };
  const m0 = r2(t0 + (s.t0 - a0) * k), m1 = r2(t0 + (s.t1 - a0) * k);
  walk(s);
  s.t0 = m0; s.t1 = m1;
}

// ---------- S31 M225: gộp bản vá pha 2 trên server khi không trình duyệt nào nhận (đóng tab giữa chừng) ----------
// Route 27_tplfit gắn job.patch = { id, state: 'wait', tlFile, dir } khi pha 2 xong. Trình duyệt đang theo dõi gọi claimPatch trước
// khi gộp trong bộ nhớ; hết thời gian chờ mà chưa ai nhận thì settlePatch gộp vào đĩa. Chỉ một bên gộp (state đổi một lần).
export const MERGE_NOTE = '.studio/tplfit-merged.json';
const writeAtomic = (f, data) => { const t = `${f}.${process.pid}.tmp`; fs.writeFileSync(t, data); fs.renameSync(t, f); };

// Đọc → gộp → ghi đồng bộ (không await ở giữa): trong tiến trình Studio không request lưu nào chen vào được, nên không đè bản người
// dùng vừa lưu. Chỉ scene còn đúng dấu vân tay pha 1 (TplFitCore.merge), nhóm grp nguyên khối. → { applied, skipped, hl, pre, saved }
export function mergeOnDisk(tlFile, patch) {
  const { dir, tl, caps } = loadProject(tlFile);
  const pre = fs.statSync(tlFile).mtimeMs;
  const r = TplFitCore.merge(tl.scenes, caps, patch);
  if (r.applied || r.hl) {
    fs.copyFileSync(tlFile, tlFile + '.bak');
    if (r.hl && typeof tl.captions === 'string') writeAtomic(path.join(dir, tl.captions), JSON.stringify(caps, null, 1));
    writeAtomic(tlFile, JSON.stringify(tl, null, 1));
  }
  return { ...r, pre, saved: fs.statSync(tlFile).mtimeMs };
}

// Hết giờ chờ: chưa ai nhận thì server gộp, để ghi chú cho lần mở dự án sau (takeMergeNote). Gọi lại nhiều lần không sao.
export function settlePatch(job) {
  const p = job?.patch;
  if (!p || p.state !== 'wait') return null;
  p.state = 'server';
  // ghi lỗi (vd. EBUSY lúc đổi tên trên Windows): trả về 'wait' để route thử lại / tab nhận muộn vẫn tự gộp được
  try { p.res = mergeOnDisk(p.tlFile, job.out?.patch); } catch (e) { p.state = 'wait'; p.tries = (p.tries || 0) + 1; return { error: e.message }; }
  if (p.res.applied || p.res.hl) {
    const f = path.join(p.dir, MERGE_NOTE);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    writeAtomic(f, JSON.stringify({ at: Date.now(), applied: p.res.applied, skipped: p.res.skipped, hl: p.res.hl }));
  }
  return p.res;
}

// Trình duyệt nhận bản vá. → { merge: 'client' } tự gộp · 'server' đã gộp trên đĩa (kèm pre / saved: mtime trước / sau) ·
// 'other' tab khác đã nhận · 'stale' không phải job này, hoặc tab đang mở dự án khác (dir) thì không nhận thay.
export function claimPatch(job, id, dir) {
  const p = job?.patch, k = d => path.resolve(String(d)).toLowerCase();
  if (!p || id == null || String(id) !== p.id) return { merge: 'stale' };
  if (dir != null && k(dir) !== k(p.dir)) return { merge: 'stale' };
  if (p.state === 'wait') { p.state = 'client'; return { merge: 'client' }; }
  if (p.state === 'server') { rmSync(path.join(p.dir, MERGE_NOTE), { force: true }); return { merge: 'server', ...p.res }; }
  return { merge: 'other' };
}

// Lần mở dự án sau: đọc rồi xoá ghi chú (báo một lần). → { at, applied, skipped, hl } | null
export function takeMergeNote(dir) {
  const f = path.join(dir, MERGE_NOTE);
  let n = null; try { n = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; }
  rmSync(f, { force: true });
  return n;
}

// ---------- CLI ----------
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(path.resolve(process.argv[1]))).href) {
  const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
  const src = a.find(x => !x.startsWith('--') && a[a.indexOf(x) - 1] !== '--model');
  if (!src) { console.error('usage: node scripts/tpl_fit.mjs <project_dir|timeline.json> [--claude] [--model sonnet] [--no-images] [--dry]'); process.exit(2); }
  fitProject(src, { claude: a.includes('--claude'), model: opt('--model', 'sonnet'), images: !a.includes('--no-images'), dry: a.includes('--dry'),
    say: (p, s) => console.log(`@@ ${p.toFixed(2)} ${s}`) })
    .then(r => console.log(JSON.stringify(r)))
    .catch(e => { console.error('LỖI: ' + e.message); process.exit(1); });
}
