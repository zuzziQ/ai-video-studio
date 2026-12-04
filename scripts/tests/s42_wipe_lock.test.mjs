// M364: Xuất (ensureWiped trong render.mjs) trùng lúc job bake cùng hash: chờ nhau, chỉ nướng một lần, không xoá tạm của bên kia.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { bake, ensureWiped, lockFile, readResult } from '../bake_job.mjs';
import { rmSync } from '../fs_rm.mjs';

const B = createRequire(import.meta.url)('../../engine/bake.js');
const JOB = pathToFileURL(path.resolve(import.meta.dirname, '../bake_job.mjs')).href;
const box = { x: 70, y: 5, w: 20, h: 6 };
const clip = () => ({ src: { seq: 'work/frames/%05d.jpg', fps: 30, count: 300 }, in: 1, out: 2, bake: { wipe: { mode: 'delogo', boxes: [box] } } });
// khung đầu: chỉ cần phần đầu JPEG (SOI + SOF0 1920×1080) để bake_job đọc cỡ khung
const SOF = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x04, 0x38, 0x07, 0x80, 0x03, 0, 0, 0, 0, 0, 0]);
const proj = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-wipelock-')), f = path.join(d, 'work/frames');
  fs.mkdirSync(f, { recursive: true }); fs.writeFileSync(path.join(f, String(B.spec(clip(), 30).n0).padStart(5, '0') + '.jpg'), SOF);
  return d;
};
// thay ffmpeg: ghi đủ khung vào thư mục tạm (đối số cuối là <tạm>/%05d.<ext>, -start_number đứng trước nó) sau ms
const fakeRun = (calls, ms = 150) => async (args, cwd) => {
  calls.push(args.at(-1));
  await new Promise(r => setTimeout(r, ms));
  const out = args.at(-1), n0 = +args[args.lastIndexOf('-start_number') + 1], tmp = path.join(cwd, path.dirname(out));
  const sp = B.spec(clip(), 30), want = sp.n1 - sp.n0 + 1;
  for (let i = 0; i < want; i++) fs.writeFileSync(path.join(tmp, String(n0 + i).padStart(5, '0') + path.extname(out)), 'x');
};
const deadPid = () => spawnSync(process.execPath, ['-e', '']).pid;

test('hai lời gọi nướng song song cùng hash: không lỗi, chỉ nướng một lần', async t => {
  const dir = proj(); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const sp = B.spec(clip(), 30), calls = [];
  const [a, b] = await Promise.all([bake(dir, sp, { run: fakeRun(calls) }), bake(dir, sp, { run: fakeRun(calls) })]);
  assert.equal(calls.length, 1, 'ffmpeg chỉ chạy một lần');
  assert.deepEqual(a, b);
  assert.equal(a.seq, sp.out);
  assert.ok(!fs.existsSync(lockFile(dir, sp.hash)), 'nhả khoá');
});

test('Xuất trùng lúc job bake ở tiến trình khác: chờ rồi dùng lại, không nướng lần hai', async t => {
  const dir = proj(); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const sp = B.spec(clip(), 30);
  // tiến trình con giả làm job bake của hàng đợi: giữ khoá, nướng chậm 1,2 s
  const child = spawn(process.execPath, ['--input-type=module', '-e', `
    import fs from 'node:fs'; import path from 'node:path';
    const { bake } = await import(${JSON.stringify(JOB)});
    const sp = JSON.parse(process.argv[1]), want = sp.n1 - sp.n0 + 1;
    await bake(process.argv[2], sp, { run: async (args, cwd) => {
      console.log('START'); await new Promise(r => setTimeout(r, 1200));
      const out = args.at(-1), tmp = path.join(cwd, path.dirname(out));
      for (let i = 0; i < want; i++) fs.writeFileSync(path.join(tmp, String(sp.n0 + i).padStart(5, '0') + path.extname(out)), 'x');
    } });
    console.log('DONE');`, JSON.stringify(sp), dir], { stdio: ['ignore', 'pipe', 'inherit'] });
  let out = ''; const closed = new Promise(r => child.on('close', r)); t.after(() => child.kill());
  await new Promise((ok, bad) => { child.stdout.on('data', d => { out += d; if (out.includes('START')) ok(); }); child.on('exit', c => bad(new Error('con thoát sớm ' + c))); });
  const tmpOther = fs.readdirSync(path.join(dir, B.DIR)).find(f => f.includes('.tmp-'));
  assert.ok(tmpOther, 'job kia đang có thư mục tạm');
  const calls = [], tl = { fps: 30, clips: [clip()] };
  const n = await ensureWiped(dir, tl, { bakeFn: (d, s) => bake(d, s, { run: fakeRun(calls) }) });
  await closed;
  assert.match(out, /DONE/, 'job kia không lỗi');
  assert.equal(calls.length, 0, 'lúc Xuất không nướng lại');
  assert.equal(n, 1);
  assert.equal(tl.clips[0].bake.seq, sp.out);
  assert.ok(readResult(dir, sp.hash));
});

test('khoá và thư mục tạm bỏ quên của tiến trình đã chết được dọn; tạm của tiến trình còn sống thì giữ', async t => {
  const dir = proj(); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const sp = B.spec(clip(), 30), root = path.join(dir, B.DIR), dead = deadPid();
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(lockFile(dir, sp.hash), JSON.stringify({ pid: dead, id: 'x' }));
  const live = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 20000)']);
  t.after(() => live.kill());
  fs.mkdirSync(path.join(root, `${sp.hash}.tmp-${dead}`));
  fs.mkdirSync(path.join(root, `${sp.hash}_540.tmp-${live.pid}`));
  const calls = [], r = await bake(dir, sp, { run: fakeRun(calls, 0) });
  assert.equal(r.seq, sp.out);
  assert.equal(calls.length, 1);
  assert.ok(!fs.existsSync(path.join(root, `${sp.hash}.tmp-${dead}`)));
  assert.ok(fs.existsSync(path.join(root, `${sp.hash}_540.tmp-${live.pid}`)));
});
