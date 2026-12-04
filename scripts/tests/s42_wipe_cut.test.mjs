// M363: cắt clip sau khi xoá chữ / logo vẫn dùng chuỗi đã xoá; render không lặng lẽ xuất khung gốc.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ensureWiped } from '../bake_job.mjs';
import { rmSync } from '../fs_rm.mjs';
import { readSrc } from './_src.mjs';

const B = createRequire(import.meta.url)('../../engine/bake.js');
const box = { x: 70, y: 5, w: 20, h: 6 };
const mk = (o = {}, wipe = { mode: 'delogo', boxes: [box] }) => ({ src: { seq: 'work/frames/%05d.jpg', fps: 30, count: 300 }, in: 1, out: 9, bake: { wipe }, ...o });
const bake = c => { const s = B.spec(c); Object.assign(c.bake, { seq: s.out, hash: s.hash, n0: s.n0, n1: s.n1 }); return c; };
const proj = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-wipecut-')); fs.mkdirSync(path.join(d, 'work/frames'), { recursive: true }); return d; };
const fake = calls => async (dir, sp) => { calls.push(sp); const d = path.join(dir, B.DIR, sp.hash); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, B.OK), JSON.stringify({ seq: sp.out, n: sp.n1 - sp.n0 + 1 })); return { seq: sp.out }; };

test('tách / cắt ngắn sau khi xoá: vẫn ready, đọc đoạn đã nướng', () => {
  const c = bake(mk());
  for (const [a, b] of [[1, 5], [5, 9], [2.015, 7.99]]) {
    const k = { ...structuredClone(c), in: a, out: b };
    assert.equal(B.state(k), 'ready', `${a}–${b}`);
    assert.deepEqual(B.active(k), { seq: c.bake.seq, n0: 31, n1: 271, p540: false });
  }
});
test('nới ra ngoài, đổi vùng, đổi nguồn hay clip cũ không có n0 / n1: stale', () => {
  const c = bake(mk()), x = o => ({ ...structuredClone(c), ...o });
  assert.equal(B.state(x({ in: 0.5 })), 'stale');
  assert.equal(B.state(x({ out: 9.5 })), 'stale');
  assert.equal(B.state(x({ src: { ...c.src, seq: 'media/a_frames/%05d.jpg' } })), 'stale');
  assert.equal(B.state(x({ in: 2, bake: { ...c.bake, wipe: { mode: 'soft', boxes: [box] } } })), 'stale');
  assert.equal(B.state(x({ in: 2, bake: { ...c.bake, n0: 1 } })), 'stale', 'n0 sai không khớp hash');
  const old = x({ in: 2 }); delete old.bake.n0; delete old.bake.n1;
  assert.equal(B.state(old), 'stale');
});
test('kết quả videowipe cũng giữ khi cắt ngắn', () => {
  const c = mk(); c.bake.wipe = { mode: 'delogo', boxes: [], vw: { d: B.vwRange(B.range(c)), a: 'a'.repeat(16) } };
  bake(c);
  assert.equal(B.state({ ...structuredClone(c), in: 3 }), 'ready');
});
test('ensureWiped: clip thiếu thì nướng, cùng đoạn nướng một lần, clip không xoá chữ bỏ qua', async () => {
  const dir = proj(), calls = [], tl = { fps: 30, clips: [mk(), mk(), mk({ bake: undefined }), { src: 'a.jpg' }] };
  assert.equal(await ensureWiped(dir, tl, { bakeFn: fake(calls) }), 1);
  assert.equal(calls.length, 1);
  assert.deepEqual(tl.clips.slice(0, 2).map(c => B.state(c)), ['ready', 'ready']);
  assert.equal(await ensureWiped(dir, tl, { bakeFn: fake(calls) }), 0, 'đã xong thì không nướng lại');
  rmSync(path.join(dir, B.DIR), { recursive: true, force: true });
  assert.equal(await ensureWiped(dir, tl, { bakeFn: fake(calls) }), 1, 'mất thư mục nướng: nướng lại');
  rmSync(dir, { recursive: true, force: true });
});
test('ensureWiped: lỗi nướng hoặc videowipe không khớp đoạn → ném lỗi nêu clip', async () => {
  const dir = proj();
  await assert.rejects(ensureWiped(dir, { clips: [mk()] }, { bakeFn: async () => { throw new Error('hỏng\ndòng 2'); } }), e => /Clip 1 chưa xoá được.*hỏng dòng 2.*Áp lại/.test(e.message) && !e.message.includes('\n'));
  await assert.rejects(ensureWiped(dir, { clips: [mk({ src: { fps: 30 } })] }, { bakeFn: fake([]) }), /Clip 1 .*không có đoạn khung hình/);
  for (const boxes of [[box], []]) {
    const vw = mk({}, { mode: 'delogo', boxes, vw: { d: '1'.repeat(16), a: '2'.repeat(16) } });
    await assert.rejects(ensureWiped(dir, { clips: [vw] }, { bakeFn: fake([]) }), /Clip 1 .*Tự tìm chữ/);
  }
  rmSync(dir, { recursive: true, force: true });
});
test('render.mjs gọi ensureWiped trước khi xuất', () => {
  const s = readSrc('scripts/render.mjs');
  assert.ok(s.includes('await ensureWiped(tlDir, tl)'));
});
test('86_bake gắn n0 / n1 và cờ p540 đều là lệnh chạy thật (không nằm trong comment)', () => {
  const line = readSrc('studio/features/86_bake.js').split('\n').find(l => l.includes('Object.assign(o.bake, { seq: r.seq')).split('//')[0];
  assert.ok(line.includes('n0: sp.n0, n1: sp.n1 }') && line.includes('if (r.p540) o.bake.p540 = true; else delete o.bake.p540;'));
});
