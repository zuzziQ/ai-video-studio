// S31 M225: "Bám lời thoại" không khoá timeline suốt lúc Claude viết chữ / tìm ảnh.
// Pha 1 canh giờ rồi ghi timeline.json (onEarly → route nhả khoá); pha 2 không ghi đĩa, trả bản vá; trình duyệt gộp vào scene
// người dùng chưa sửa (studio/features/27_tplfit.core.js), nhóm grp gộp nguyên khối và không bị đổi grp / grp_name / xpl.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fitProject } from '../tpl_fit.mjs';

const C = createRequire(import.meta.url)('../../studio/features/27_tplfit.core.js');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-tfu-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const W = (s, t) => s.split(' ').map((w, i) => ({ w, s: +(t + i * .3).toFixed(2), e: +(t + i * .3 + .25).toFixed(2) }));
function project(scenes) {
  const dir = fs.mkdtempSync(path.join(TMP, 'p-'));
  fs.mkdirSync(path.join(dir, 'work'), { recursive: true });
  const caps = ['xin chào các bạn', 'hôm nay nói về giá nhà', 'cảm ơn đã xem'].map((s, k) => ({ t0: k * 3, t1: k * 3 + 1.5, words: W(s, k * 3) }));
  fs.writeFileSync(path.join(dir, 'work/captions.json'), JSON.stringify(caps));
  fs.writeFileSync(path.join(dir, 'timeline.json'), JSON.stringify({ duration: 9, captions: 'work/captions.json', scenes }));
  return dir;
}
const read = dir => JSON.parse(fs.readFileSync(path.join(dir, 'timeline.json'), 'utf8'));
const SCENES = () => [
  { type: 'title_card', t0: 0.5, t1: 2, title: 'Tiêu đề mẫu', _tpl: true },
  { type: 'lower_third', t0: 4.2, t1: 6, text: 'Ưu điểm thứ nhất', _tpl: true, grp: 'g1', grp_name: 'Nhóm', xpl: 'x' },
  { type: 'text', t0: 4.2, t1: 6, lines: [{ text: 'Chữ phụ mẫu' }], _tpl: true, grp: 'g1' },
  { type: 'title_card', t0: 7, t1: 8.5, question: 'Bạn thấy sao?', _tpl: true },
];

test('onEarly: canh giờ ghi đĩa trước, chữ chưa đổi; xong thì đĩa không bị ghi lại, chữ nằm trong bản vá', async () => {
  const dir = project(SCENES());
  let early = null;
  const sum = await fitProject(dir, { images: false, onEarly: () => { early = read(dir); } });
  assert.ok(early, 'onEarly được gọi');
  assert.equal(early.scenes[0].title, 'Tiêu đề mẫu', 'pha 1 chưa viết lại chữ');
  assert.deepEqual(read(dir), early, 'pha 2 không ghi lại timeline.json');
  assert.ok(Array.isArray(sum.patch?.scenes) && sum.patch.scenes.length === 4);
  for (const e of sum.patch.scenes) assert.equal(e.fp, C.fp(early.scenes[e.k]), 'dấu vân tay = scene lúc pha 1 ghi');
  assert.notEqual(sum.patch.scenes[0].scene.title, 'Tiêu đề mẫu', 'chữ mẫu được viết lại trong bản vá');
  // gộp vào timeline chưa sửa = như chạy một lần
  const tl = read(dir), r = C.merge(tl.scenes, [], sum.patch);
  assert.equal(r.applied, 4); assert.equal(r.skipped, 0);
  assert.equal(tl.scenes[1].grp, 'g1'); assert.equal(tl.scenes[1].grp_name, 'Nhóm'); assert.equal(tl.scenes[1].xpl, 'x');
  assert.equal(tl.scenes[1].t0, tl.scenes[2].t0, 'nhóm vẫn chung giờ');
});

test('không có onEarly (autopilot, CLI): ghi timeline một lần như trước, không trả bản vá', async () => {
  const dir = project(SCENES());
  const sum = await fitProject(dir, { images: false });
  assert.equal(sum.patch, undefined);
  assert.notEqual(read(dir).scenes[0].title, 'Tiêu đề mẫu');
});

test('merge: scene người dùng đã sửa thì bỏ; sửa một phần nhóm thì bỏ cả nhóm', () => {
  const base = SCENES(), scenes = JSON.parse(JSON.stringify(base));
  const patch = { scenes: base.map((s, k) => ({ k, fp: C.fp(s), scene: { ...s, title: s.title && 'MỚI', text: s.text && 'MỚI', question: s.question && 'MỚI', grp: s.grp && 'khác', xpl: undefined } })) };
  scenes[0].title = 'Người dùng gõ'; // sửa scene 0
  scenes[2].lines[0].text = 'Sửa phần nhóm'; // sửa một phần của nhóm g1
  const r = C.merge(scenes, [], patch);
  assert.deepEqual(r, { applied: 1, skipped: 3, hl: 0 });
  assert.equal(scenes[0].title, 'Người dùng gõ');
  assert.equal(scenes[1].text, 'Ưu điểm thứ nhất', 'phần còn lại của nhóm không bị gộp');
  assert.equal(scenes[3].question, 'MỚI');
});

test('merge: scene bị xoá phía trước thì tìm theo dấu vân tay; grp lấy từ scene đang có; cid không tính', () => {
  const base = SCENES(), scenes = JSON.parse(JSON.stringify(base)).slice(1);
  scenes.forEach((s, i) => { s.cid = 's' + i; });
  const patch = { scenes: base.map((s, k) => ({ k, fp: C.fp(s), scene: { ...s, text: s.text && 'MỚI', grp: s.grp && 'khác' } })), hl: [{ c: 0, w: 1, word: 'chào' }, { c: 0, w: 0, word: 'sai' }] };
  const caps = [{ words: [{ w: 'xin' }, { w: 'chào' }] }];
  const r = C.merge(scenes, caps, patch);
  assert.equal(r.applied, 3); assert.equal(r.skipped, 1); assert.equal(r.hl, 1);
  assert.equal(scenes[0].text, 'MỚI'); assert.equal(scenes[0].grp, 'g1'); assert.equal(scenes[0].xpl, 'x');
  assert.equal(caps[0].words[1].hl, true); assert.equal(caps[0].words[0].hl, undefined);
  assert.equal(scenes[0].cid, 's0', 'gộp tại chỗ: giữ object và cid');
});

test('JobsCore.locked: thẻ đã nhả khoá (job.unlocked) không khoá timeline nữa', () => {
  const J = createRequire(import.meta.url)('../../studio/features/05_jobs.core.js');
  assert.equal(J.locked([{ lock: true, job: { state: 'running' } }]), true);
  assert.equal(J.locked([{ lock: true, job: { state: 'running', unlocked: true } }]), false);
});
