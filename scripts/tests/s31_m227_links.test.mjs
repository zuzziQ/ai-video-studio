// S31 M227: các đường nối giữa mẫu, nhóm element (grp) và celem.
// 1. Bám lời thoại (tpl_fit textSlots / TplFitCore.merge) không cho Claude viết lại spec của celem; spec hỏng thì bỏ bản vá.
// 2–3. Hàng loạt (batch.mjs): targetsOf của mẫu bản 2 chỉ ra chữ thật + media; graphic recipe rã thành nhóm (explodeRecipeTl).
// 4. Lưu thành mẫu (TplSaveCore, script_draft toTemplate): bỏ cờ máy, giữ grp, v: 2; áp sang dự án mới, AI dựng giúp giữ cảnh mẫu.
// 5. tpl_v2 --user quét templates/user/. 6. Thay cảnh từ chi tiết thư viện giữ grp / grp_name.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { textSlots } from '../tpl_fit.mjs';
import { targetsOf, explodeRecipeTl } from '../batch.mjs';
import { toTemplate } from '../script_draft.mjs';
import { applyPlan } from '../ai_edit.mjs';
import { loadApply } from './s31_tplv2.lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const req = createRequire(import.meta.url);
const TplFitCore = req('../../studio/features/27_tplfit.core.js');
const SaveCore = req('../../studio/features/90_tplsave.core.js');
const CELEM = req('../../engine/celem.js');
const tpl = id => JSON.parse(fs.readFileSync(path.join(ROOT, 'templates', id + '.json'), 'utf8'));
const clone = o => JSON.parse(JSON.stringify(o));

// một celem thật của mẫu bản 2 có lớp chữ '{text}'
function celemOf(id) {
  const s = tpl(id).scenes.find(x => x.type === 'celem' && CELEM.hasText(x.spec));
  assert.ok(s, `${id} có celem chữ`);
  return clone(s);
}

test('1. textSlots của celem: chỉ s.text và chữ thật trong lớp text, không màu / khoá / tên / {text}', () => {
  const s = celemOf('bds-can-ho-ngang');
  const paths = textSlots(s).map(t => t.path.join('.'));
  for (const p of paths) assert.ok(p === 'text' || /^spec\.layers\.\d+\.text$/.test(p), `ô lạ ${p}`);
  for (const t of textSlots(s)) assert.ok(!/\{text\}|^@|^rgba/.test(t.ex), `ô rác ${t.ex}`);
  // mọi celem của mọi mẫu bản 2: không ô nào ngoài text
  for (const f of fs.readdirSync(path.join(ROOT, 'templates')).filter(f => f.endsWith('.json') && f !== 'index.json')) {
    const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'templates', f), 'utf8'));
    for (const c of (d.scenes || []).filter(x => x && x.type === 'celem'))
      for (const t of textSlots(c)) assert.ok(t.path.join('.') === 'text' || /^spec\.layers\.\d+\.text$/.test(t.path.join('.')), `${f}: ${t.path.join('.')}`);
  }
  // giá trị @accent / {text} không phải chữ ở scene khác
  assert.deepEqual(textSlots({ type: 'text', t0: 0, t1: 1, color: '@accent', lines: [{ text: '{text}' }, { text: 'Chữ thật' }] }).map(t => t.ex), ['Chữ thật']);
});

test('1. TplFitCore.merge bỏ bản vá làm hỏng spec celem hoặc mất lớp {text}; bản vá đúng thì gộp', () => {
  const cur = celemOf('bds-can-ho-ngang'), fp = TplFitCore.fp(cur);
  const bad = clone(cur); bad.spec.layers[0].k = 'Viết lại bởi Claude'; // khoá k lạ → CELEM.check trượt
  const lost = clone(cur); for (const L of lost.spec.layers) if (L.k === 'text') L.text = 'Chữ cứng'; // mất liên kết s.text
  const good = clone(cur); good.text = 'Căn hộ view sông';
  for (const [patch, want] of [[bad, 0], [lost, 0], [good, 1]]) {
    const scenes = [clone(cur)];
    const r = TplFitCore.merge(scenes, [], { scenes: [{ k: 0, fp, scene: patch }] });
    assert.equal(r.applied, want);
    assert.ok(CELEM.check(scenes[0].spec).ok, 'spec sau gộp vẫn qua cổng');
    if (want) assert.equal(scenes[0].text, 'Căn hộ view sông'); else assert.deepEqual(scenes[0].spec, cur.spec);
  }
  assert.equal(TplFitCore.celemOk({ type: 'celem', spec: { layers: 'x' } }), false);
});

test('2. targetsOf mẫu bản 2: chỉ chữ thật và media (không id nhóm, màu, khoá lớp, @accent, {text})', () => {
  for (const id of ['bds-can-ho-ngang', 'tt-tin-nong-kinetic', 'khac-meme-vui-nhon']) {
    const d = tpl(id); assert.equal(d.v, 2);
    const t = targetsOf(d), texts = t.filter(x => x.kind === 'text').map(x => x.sample);
    const grps = new Set(d.scenes.map(s => s.grp).filter(Boolean)), xpl = new Set(d.scenes.map(s => s.xpl).filter(Boolean));
    for (const v of texts) {
      assert.ok(!/^(rgba?|hsla?)\(|^@|^\{text\}$/.test(v), `${id}: ô rác ${v}`);
      assert.ok(!grps.has(v) && !xpl.has(v), `${id}: id nhóm / loại gốc ${v}`);
      assert.ok(!['rect', 'round', 'pill', 'line', 'text', 'fade', 'pop', 'wipe', 'grow_x', 'none', 'ember', 'red', 'bw'].includes(v), `${id}: khoá ${v}`);
    }
    if (id === 'bds-can-ho-ngang') {
      assert.ok(texts.length <= 40, `bds-can-ho-ngang ${texts.length} ô (trước 74)`);
      for (const v of ['CĂN HỘ 3PN', 'Tên môi giới', '4,6', '09xx xxx xxx']) assert.ok(texts.includes(v), v);
      assert.equal(t.filter(x => x.kind === 'media').length, 4);
    }
  }
});

test('3. hàng loạt: graphic recipe rã thành nhóm element như Studio / autopilot', () => {
  const tl = { width: 1080, height: 1920, duration: 10, scenes: [
    { type: 'kinetic_hook', t0: 1, t1: 5, text: 'Bạn đang gặp', text2: 'vấn đề này?', upper: true, _recipe: true },
    { type: 'kinetic_hook', t0: 6, t1: 9, text: 'Mẫu riêng', text2: 'không rã', _tpl: true },
  ] };
  const n = explodeRecipeTl(tl, { use_recipe: true });
  assert.equal(n, 1);
  const parts = tl.scenes.filter(s => s.xpl === 'kinetic_hook');
  assert.ok(parts.length >= 2 && parts.every(s => s._recipe && s.grp === parts[0].grp && s.grp));
  assert.equal(tl.scenes.filter(s => s._tpl).length, 1, 'scene của mẫu không rã lại');
  assert.equal(explodeRecipeTl({ scenes: [{ type: 'kinetic_hook', t0: 1, t1: 5, text: 'a', _recipe: true }] }, { use_recipe: false }), 0);
  assert.match(fs.readFileSync(path.join(ROOT, 'scripts', 'batch.mjs'), 'utf8'), /applyInEngine\([^\n]+\n\s+explodeRecipeTl\(tl, tpl\)/);
});

test('4. lưu thành mẫu: bỏ cờ máy, giữ nhóm, v: 2; áp sang dự án mới rồi AI dựng giúp không xoá cảnh mẫu', () => {
  const src = tpl('bds-can-ho-ngang');
  // timeline đã qua AI dựng / kịch bản / QC: mỗi scene mang cờ máy
  const scenes = src.scenes.map((s, i) => ({ ...clone(s), _ai: true, _sheet: i % 3, _script: { kind: 'line', id: 'x' + i }, _qc: 1, _auto: true, cid: 'c' + i }));
  const saved = SaveCore.finish({ name: 'Mẫu của tôi', aspect: '16:9', pack: src.pack, scenes, fx: [] });
  assert.equal(saved.v, 2);
  for (const s of saved.scenes) for (const k of ['_ai', '_sheet', '_script', '_qc', '_auto', 'cid']) assert.ok(!(k in s), k);
  assert.deepEqual(saved.scenes.map(s => s.grp || null), src.scenes.map(s => s.grp || null));
  assert.deepEqual(saved.scenes.map(s => s.xpl || null), src.scenes.map(s => s.xpl || null));
  // mẫu còn module ngoài element và không có phần rã → không ghi v
  assert.equal(SaveCore.finish({ scenes: [{ type: 'title_card', t0: 0, t1: 2 }] }).v, undefined);
  // nhóm chỉ còn một phần → bỏ grp
  assert.equal(SaveCore.finish({ scenes: [{ type: 'text', t0: 0, t1: 1, grp: 'g', grp_name: 'G' }] }).scenes[0].grp, undefined);

  // áp sang dự án mới (applyTemplate của engine) rồi AI dựng giúp
  const apply = loadApply();
  const tl = { width: 1920, height: 1080, duration: 30, scenes: [], fx: [], audio: {} };
  apply(tl, saved, [], 'Dự án mới');
  const own = tl.scenes.filter(s => s._tpl);
  assert.equal(own.length, saved.scenes.length);
  applyPlan(tl, [], { pack: src.pack, scenes: [{ type: 'lower_third', t0: 2, t1: 4, text: 'AI thêm', _ai: true }], sfx: [], captions: [], music: null });
  assert.equal(tl.scenes.filter(s => s._tpl).length, own.length, 'cảnh mẫu còn đủ sau AI dựng giúp');
  // đối chứng: giữ _ai như trước bản sửa thì AI dựng giúp xoá hết cảnh mẫu
  const tl2 = { width: 1920, height: 1080, duration: 30, scenes: [], fx: [], audio: {} };
  apply(tl2, { ...saved, scenes: saved.scenes.map(s => ({ ...s, _ai: true })) }, [], 'x');
  applyPlan(tl2, [], { pack: src.pack, scenes: [], sfx: [], captions: [], music: null });
  assert.ok(tl2.scenes.filter(s => s._tpl).length < own.length);

  // mẫu từ kịch bản: cùng lõi, giữ _script (thẻ mẫu đọc "Kịch bản: …")
  const t = toTemplate({ width: 1080, height: 1920, duration: 20, scenes: scenes.slice(0, 4), fx: [] }, { name: 'KB' });
  for (const s of t.scenes) { assert.ok(!('_ai' in s) && !('_sheet' in s) && !('_auto' in s) && !('cid' in s)); assert.ok(s._script); }
  assert.equal(t.v, 2);
  // Studio dùng cùng lõi
  const lib = fs.readFileSync(path.join(ROOT, 'studio', 'library.js'), 'utf8');
  assert.match(lib, /TplSaveCore/); assert.match(lib, /SC\.finish\(tpl\)/);
});

test('5. tpl_v2 --user quét templates/user/, báo rõ gói u_* chưa có bộ chuyển, không ghi', () => {
  const out = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'tpl_v2.mjs'), '--user'], { cwd: ROOT, encoding: 'utf8' });
  const users = fs.readdirSync(path.join(ROOT, 'templates', 'user')).filter(f => f.endsWith('.json'));
  assert.match(out, new RegExp(`${users.length} mẫu`));
  if (users.some(f => /^u_/.test(f))) assert.match(out, /gói người dùng \(u_\*\) giữ module/);
  assert.match(out, /chạy thử/);
  const all = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'tpl_v2.mjs'), '--all'], { cwd: ROOT, encoding: 'utf8' });
  assert.match(all, /\(user\)/);
});

test('6. thay cảnh từ chi tiết thư viện giữ grp / grp_name của cảnh cũ', () => {
  const src = fs.readFileSync(path.join(ROOT, 'studio', 'features', '69_libdetail.js'), 'utf8');
  const i = src.indexOf("if (d.replace === 'scene')"), body = src.slice(i, src.indexOf('S.TL.scenes[i] = s', i));
  assert.match(body, /\['grp', 'grp_name'\]/);
});

test('1b. trình duyệt: TplFitCore lấy CELEM từ iframe #frame (thử tay M227: bản vá hỏng lọt khi chỉ tìm biến win)', async () => {
  const vm = await import('node:vm');
  const src = fs.readFileSync(path.join(ROOT, 'studio', 'features', '27_tplfit.core.js'), 'utf8');
  const frame = { contentWindow: { CELEM } }, window = { document: { getElementById: id => (id === 'frame' ? frame : null) } };
  vm.runInNewContext(src, { window, globalThis: window, JSON, Math, Number, Array, Object, Set, Map, String });
  const C = window.TplFitCore;
  assert.ok(C, 'lõi gắn vào window');
  const cur = celemOf('bds-can-ho-ngang'), bad = clone(cur); bad.spec.layers[0].k = 'xx';
  assert.equal(C.celemOk(cur), true);
  assert.equal(C.celemOk(bad), false, 'spec hỏng bị chặn bằng CELEM.check của engine');
});
