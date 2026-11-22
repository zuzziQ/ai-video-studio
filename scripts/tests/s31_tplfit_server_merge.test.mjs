// S31 M225 (vá tiếp): đóng tab giữa pha 2 của "Bám lời thoại" không mất chữ Claude. Job xong mà không trình duyệt nào nhận bản vá
// (POST /api/tplfit/claim) trong thời gian chờ thì server tự gộp vào timeline.json bằng cùng TplFitCore.merge (chỉ scene còn đúng
// dấu vân tay), ghi .studio/tplfit-merged.json để lần mở sau báo toast. Đã có trình duyệt nhận thì không gộp lần nữa.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fitProject, mergeOnDisk, settlePatch, claimPatch, takeMergeNote, MERGE_NOTE } from '../tpl_fit.mjs';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-tfm-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const W = (s, t) => s.split(' ').map((w, i) => ({ w, s: +(t + i * .3).toFixed(2), e: +(t + i * .3 + .25).toFixed(2) }));
function project() {
  const dir = fs.mkdtempSync(path.join(TMP, 'p-'));
  fs.mkdirSync(path.join(dir, 'work'), { recursive: true });
  const caps = ['xin chào các bạn', 'hôm nay nói về giá nhà', 'cảm ơn đã xem'].map((s, k) => ({ t0: k * 3, t1: k * 3 + 1.5, words: W(s, k * 3) }));
  fs.writeFileSync(path.join(dir, 'work/captions.json'), JSON.stringify(caps));
  fs.writeFileSync(path.join(dir, 'timeline.json'), JSON.stringify({ duration: 9, captions: 'work/captions.json', scenes: [
    { type: 'title_card', t0: 0.5, t1: 2, title: 'Tiêu đề mẫu', _tpl: true },
    { type: 'lower_third', t0: 4.2, t1: 6, text: 'Ưu điểm thứ nhất', _tpl: true, grp: 'g1', grp_name: 'Nhóm' },
    { type: 'text', t0: 4.2, t1: 6, lines: [{ text: 'Chữ phụ mẫu' }], _tpl: true, grp: 'g1' },
    { type: 'title_card', t0: 7, t1: 8.5, question: 'Bạn thấy sao?', _tpl: true },
  ] }));
  return dir;
}
const tlf = dir => path.join(dir, 'timeline.json');
const read = dir => JSON.parse(fs.readFileSync(tlf(dir), 'utf8'));
// bản vá thật từ pha 2 (không Claude: chữ lấy từ lời nói), gắn vào job giả như route 27_tplfit làm
async function run() {
  const dir = project();
  const sum = await fitProject(dir, { images: false, onEarly: () => {} });
  const job = { kind: 'tplfit', state: 'done', out: { ...sum, patchId: 'j1' } };
  job.patch = { id: 'j1', state: 'wait', tlFile: tlf(dir), dir };
  return { dir, sum, job };
}

test('không ai nhận bản vá: server gộp vào timeline.json và để lại ghi chú cho lần mở sau', async () => {
  const { dir, job } = await run();
  assert.equal(read(dir).scenes[0].title, 'Tiêu đề mẫu');
  settlePatch(job);
  const tl = read(dir);
  assert.notEqual(tl.scenes[0].title, 'Tiêu đề mẫu', 'chữ pha 2 đã vào đĩa');
  assert.equal(tl.scenes[1].grp, 'g1'); assert.equal(tl.scenes[1].grp_name, 'Nhóm'); assert.equal(tl.scenes[1].t0, tl.scenes[2].t0);
  assert.equal(job.patch.state, 'server');
  const note = takeMergeNote(dir);
  assert.equal(note.applied, 4); assert.equal(note.skipped, 0);
  assert.equal(takeMergeNote(dir), null, 'ghi chú chỉ báo một lần');
});

test('trình duyệt đã nhận: server không gộp, timeline.json giữ nguyên', async () => {
  const { dir, job } = await run();
  const before = fs.readFileSync(tlf(dir), 'utf8');
  assert.deepEqual(claimPatch(job, 'j1'), { merge: 'client' });
  settlePatch(job);
  assert.equal(fs.readFileSync(tlf(dir), 'utf8'), before);
  assert.equal(fs.existsSync(path.join(dir, MERGE_NOTE)), false);
  assert.deepEqual(claimPatch(job, 'j1'), { merge: 'other' }, 'tab thứ hai không gộp lần nữa');
  assert.deepEqual(claimPatch(job, 'sai'), { merge: 'stale' });
});

test('gộp idempotent: settle hai lần, gộp lại lần nữa không đổi gì; nhận muộn thì được kết quả server', async () => {
  const { dir, job, sum } = await run();
  settlePatch(job);
  const once = fs.readFileSync(tlf(dir), 'utf8'), capsOnce = fs.readFileSync(path.join(dir, 'work/captions.json'), 'utf8');
  settlePatch(job);
  const again = mergeOnDisk(tlf(dir), sum.patch);
  assert.equal(again.applied, 0, 'scene đã gộp không còn đúng dấu vân tay pha 1');
  assert.equal(fs.readFileSync(tlf(dir), 'utf8'), once);
  assert.equal(fs.readFileSync(path.join(dir, 'work/captions.json'), 'utf8'), capsOnce);
  const late = claimPatch(job, 'j1');
  assert.equal(late.merge, 'server'); assert.equal(late.applied, 4);
  assert.equal(typeof late.pre, 'number'); assert.equal(typeof late.saved, 'number');
  assert.equal(fs.existsSync(path.join(dir, MERGE_NOTE)), false, 'người dùng đang mở: không cần toast lần sau');
});

test('scene người dùng sửa (đã lưu) trước khi server gộp thì giữ bản người dùng; sửa một phần nhóm thì bỏ cả nhóm', async () => {
  const { dir, job } = await run();
  const tl = read(dir);
  tl.scenes[0].title = 'Người dùng gõ';
  tl.scenes[2].lines[0].text = 'Sửa phần nhóm';
  fs.writeFileSync(tlf(dir), JSON.stringify(tl, null, 1));
  settlePatch(job);
  const out = read(dir);
  assert.equal(out.scenes[0].title, 'Người dùng gõ');
  assert.equal(out.scenes[1].text, 'Ưu điểm thứ nhất');
  assert.equal(out.scenes[2].lines[0].text, 'Sửa phần nhóm');
  assert.notEqual(out.scenes[3].question, 'Bạn thấy sao?');
  const note = takeMergeNote(dir);
  assert.equal(note.applied, 1); assert.equal(note.skipped, 3);
});

test('nhận từ tab đang mở dự án khác thì không tính; ghi lỗi thì trả về chờ để thử lại', async () => {
  const { dir, job } = await run();
  assert.deepEqual(claimPatch(job, 'j1', path.join(TMP, 'khac')), { merge: 'stale' });
  assert.equal(job.patch.state, 'wait', 'không đổi trạng thái');
  const real = job.patch.tlFile;
  job.patch.tlFile = path.join(dir, 'khong-co.json');
  assert.ok(settlePatch(job).error);
  assert.equal(job.patch.state, 'wait'); assert.equal(job.patch.tries, 1);
  job.patch.tlFile = real;
  assert.equal(settlePatch(job).applied, 4, 'lần thử lại gộp được');
  assert.equal(claimPatch(job, 'j1', dir).merge, 'server');
});
