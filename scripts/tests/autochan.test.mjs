// S47 M365: Kênh tự động — mẫu (vùng xoá, logo, sub), phát hiện video mới (chỉ từ lúc thêm hồ sơ), kho autochan.json, mỗi video xử lý
// một lần, tham số job của queue.mjs, job scan / run với yt-dlp giả (scripts/tests/fixtures/fake_ytdlp.mjs). Không gọi mạng, không whisper,
// không render: bước tạo dự án / nướng / xuất của runVideo là hàm giả.
// Chạy: node --test scripts/tests/autochan.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readSrc } from './_src.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), SKILL = path.resolve(HERE, '../..');
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-auto-')), KHO = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-auto-kho-'));
const FAKE = path.join(HERE, 'fixtures', 'fake_ytdlp.mjs'), NFILE = path.join(HOME, 'fake_n');
Object.assign(process.env, { AVS_HOME: HOME, AVS_NO_NOTIFY: '1', AVS_NO_PORT_LOOKUP: '1', AVS_FAKE_YTDLP: FAKE, FAKE_YT_N: NFILE });
const A = await import('../autochan.mjs');
const J = await import('../autochan_job.mjs');
const Q = await import('../queue.mjs');
const W = await import('../workspace.mjs');
after(() => { for (const d of [HOME, KHO]) fs.rmSync(d, { recursive: true, force: true }); });

const TPL = { wipe: { mode: 'soft', boxes: [{ x: 10, y: 80, w: 80, h: 8 }] }, logo: { corner: 'tr', size: 20, margin: 5 }, sub: { x: 50, y: 70 } };

test('cleanTemplate: kẹp số, mặc định soft / góc phải trên / sub 50,78; rỗng → null', () => {
  assert.equal(A.cleanTemplate(null), null);
  assert.equal(A.cleanTemplate({}), null, 'không có wipe / logo / sub = chưa đặt mẫu');
  assert.equal(A.cleanTemplate({ lang: 'en' }), null);
  assert.equal(A.cleanTemplate({ sub: {} }).sub.y, 78);
  const t = A.cleanTemplate({ wipe: { mode: 'xx', boxes: [{ x: -5, y: 50, w: 200, h: 3 }, { x: 1, y: 1, w: 0, h: 5 }, 'rác', ...Array(10).fill({ x: 1, y: 1, w: 2, h: 2 })] }, logo: { corner: 'zz', size: 99 }, sub: { y: 120 }, lang: 'xx' });
  assert.equal(t.wipe.mode, 'soft');
  assert.deepEqual(t.wipe.boxes[0], { x: 0, y: 50, w: 100, h: 3 });
  assert.ok(t.wipe.boxes.length <= 8);
  assert.deepEqual(t.logo, { corner: 'tr', size: 40, margin: 4 });
  assert.deepEqual(t.sub, { x: 50, y: 95 });
  assert.equal(t.lang, 'vi');
  assert.equal(A.cleanTemplate({ logo: { on: false } }).logo, null);
});

test('vùng theo giây: cleanTemplate giữ t0/t1 hợp lệ, applyTemplate đưa tới clip.bake.wipe.boxes', () => {
  const box = { x: 10, y: 5, w: 80, h: 8 };
  const boxes = [{ ...box, t0: 0, t1: 2 }, { ...box, t1: 3 }, { ...box, t0: 4, t1: 4 }, { ...box, t0: 1 }, { ...box, t1: 'x' }];
  const want = [{ ...box, t0: 0, t1: 2 }, { ...box, t0: 0, t1: 3 }, box, box, box];
  assert.deepEqual(A.cleanTemplate({ wipe: { boxes } }).wipe.boxes, want);
  const { tl } = A.applyTemplate(starter(), CAPS, { wipe: { boxes } }, { count: 300 });
  assert.deepEqual(tl.clips[0].bake.wipe.boxes, want);
});

const starter = () => ({
  width: 1080, height: 1920, fps: 30, duration: 12.5, pack: 'basic', _starter: { pack: 'basic' }, aroll: { frames: 'work/frames/%05d.jpg' },
  caption_style: 'none', caption_prev: 'slate', captions: 'work/captions.json', brand: { name: 'B', logo: 'media/brand_b.png' },
  scenes: [{ type: 'frame_grid', t0: 0, t1: 10 }, { type: 'title_card', t0: 10, t1: 12.5 }, { type: 'text', t0: 1, t1: 2 }],
  audio: { voice: 'work/aroll.mp4', mix: 'work/mix.wav', music: [{ t0: 0, t1: 12.5, mood: 'tech' }], sfx: [] },
});
const CAPS = [{ t0: 0, t1: 2, words: [{ w: 'xin', s: 0, e: .5 }] }, { t0: 2, t1: 4, words: [{ w: 'chào', s: 2, e: 2.5 }] }];

test('applyTemplate: một clip có wipe soft, logo là photo card suốt video ở góc, phụ đề glow + x/y mọi dòng, bỏ lưới / thẻ kết / nhạc / _starter', () => {
  const tl0 = starter(), { tl, caps, notes } = A.applyTemplate(tl0, CAPS, TPL, { count: 300, video: { profile: 'aaaaaaaa', video: 'v1' } });
  assert.equal(tl0.clips, undefined, 'không đổi đầu vào');
  assert.equal(tl.clips.length, 1);
  assert.deepEqual(tl.clips[0].src, { seq: 'work/frames/%05d.jpg', fps: 30, count: 300 });
  assert.equal(tl.clips[0].out, 10); assert.equal(tl.duration, 10); assert.equal(tl.clips[0].audio, 'work/aroll.mp4');
  assert.deepEqual(tl.clips[0].bake.wipe, { mode: 'soft', boxes: [{ x: 10, y: 80, w: 80, h: 8 }] });
  assert.deepEqual(tl.scenes.map(s => s.type), ['text', 'photo']);
  const logo = tl.scenes[1];
  assert.equal(logo.mode, 'card'); assert.equal(logo.media, 'media/brand_b.png'); assert.equal(logo.t0, 0); assert.equal(logo.t1, 10);
  assert.deepEqual(logo.card, { x: 720 - 36 - 144, y: 36, w: 144, h: 144, r: 0 });
  assert.equal(tl.caption_style, 'glow'); assert.notEqual(tl.caption_style, 'none'); assert.equal(tl.caption_prev, undefined);
  assert.ok(caps.every(c => c.x === 360 && c.y === 896), JSON.stringify(caps));
  assert.equal(CAPS[0].x, undefined);
  assert.deepEqual(tl.audio.music, []); assert.equal(tl._starter, undefined);
  assert.equal(tl._autochan.video, 'v1'); assert.deepEqual(notes, []);
  // ngang 16:9, góc trái dưới, không vùng xoá, logo si: → ghi chú, không gắn
  const h = { ...starter(), width: 1920, height: 1080, brand: { logo: 'si:youtube' } };
  const r = A.applyTemplate(h, CAPS, { ...TPL, wipe: { boxes: [] }, logo: { corner: 'bl' } }, { count: 30 });
  assert.equal(r.tl.clips[0].bake, undefined);
  assert.ok(!r.tl.scenes.some(s => s.type === 'photo'));
  assert.match(r.notes[0], /không phải file ảnh/);
  assert.equal(r.caps[0].x, 640); assert.equal(r.caps[0].y, 504);
  const bl = A.applyTemplate({ ...h, brand: { logo: 'media/l.png' } }, [], { logo: { corner: 'bl', size: 10, margin: 0 } }, { count: 30 });
  assert.deepEqual(bl.tl.scenes.find(s => s.type === 'photo').card, { x: 0, y: 720 - 128, w: 128, h: 128, r: 0 });
  assert.throws(() => A.applyTemplate(starter(), CAPS, null, { count: 30 }), /chưa đặt mẫu/);
  assert.throws(() => A.applyTemplate(starter(), CAPS, TPL, { count: 0 }), /khung hình/);
  assert.equal(A.logoFile('media/../x.png'), null);
});

test('mergeFound: lần đầu chỉ ghi nhận, lần sau video chưa biết là mới; video đăng trước ngày thêm hồ sơ không tính', () => {
  const ch = { id: 'aaaaaaaa', added: '2026-12-01T00:00:00Z', scanned: null, known: [], videos: [] };
  assert.deepEqual(A.mergeFound(ch, { title: 'K' }, [{ id: 'a' }, { id: 'b' }], 't1'), []);
  assert.equal(ch.title, 'K'); assert.deepEqual(ch.known, ['a', 'b']);
  const got = A.mergeFound(ch, {}, [{ id: 'c', title: 'C', date: '2026-12-05' }, { id: 'old', date: '2026-11-01' }, { id: 'a' }, { id: '../x' }], 't2');
  assert.deepEqual(got.map(v => v.id), ['c']);
  assert.equal(ch.videos[0].state, 'new'); assert.ok(ch.known.includes('old'));
  assert.deepEqual(A.mergeFound(ch, {}, [{ id: 'c' }, { id: 'old' }], 't3'), [], 'đã biết thì không mới lại');
  assert.deepEqual(A.counts(ch), { fresh: 1, busy: 0, review: 0, downloaded: 0, error: 0 });
});

test('mergeFound: lần đầu lỗi (cả kênh hoặc một tab) không đặt mốc; lần kiểm thành công sau mới ghi nhận, không coi cả kênh là mới', () => {
  const ch = { id: 'bbbbbbbb', added: '2026-12-01T00:00:00Z', scanned: '2026-12-02T00:00:00Z', known: [], videos: [] }; // lần đầu lỗi: chỉ có scanned
  assert.deepEqual(A.mergeFound(ch, {}, [{ id: 'a', date: '2026-12-05' }], 't1', { complete: false }), [], 'một tab lỗi ở lần đầu');
  assert.equal(ch.based, undefined); assert.deepEqual(ch.known, []); assert.match(ch.err, /chưa đọc đủ/);
  assert.deepEqual(A.mergeFound(ch, {}, [{ id: 'a', date: '2026-12-05' }, { id: 'b', date: '2026-12-05' }], 't2'), [], 'lần thành công đầu = ghi nhận');
  assert.equal(ch.based, 't2'); assert.equal(ch.err, null);
  assert.deepEqual(A.mergeFound(ch, {}, [{ id: 'c', date: '2026-12-06' }, { id: 'a' }], 't3', { complete: false }).map(v => v.id), ['c'], 'đã có mốc: tab lỗi không chặn video mới');
  assert.equal(ch.based, 't2');
});

test('kho: thêm hồ sơ bắt xác nhận quyền, Tự tải mặc định tắt; mỗi video giữ chỗ một lần; duyệt / bỏ; xoá bị chặn khi đang làm; reconcile', () => {
  assert.throws(() => A.addProfile('https://www.youtube.com/@kenhx'), e => e.status === 400 && /quyền/.test(e.message));
  const { channel } = A.addProfile('https://www.youtube.com/@kenhx', { rights: true, brand: 'b1' });
  assert.equal(channel.auto, false); assert.equal(channel.template, null); assert.ok(channel.rights.at);
  assert.equal(A.addProfile('youtube.com/@KenhX', { rights: true }).existed, true);
  assert.equal(A.updateProfile(channel.id, { auto: true, template: TPL }).template.wipe.mode, 'soft');
  A.mutateAuto(s => { A.findProfile(s, channel.id).videos = [{ id: 'v1', title: 'V1', state: 'new' }, { id: 'v2', title: 'V2', state: 'review' }]; });
  assert.equal(A.claimVideo(channel.id, 'v1'), 'new');
  assert.throws(() => A.claimVideo(channel.id, 'v1'), e => e.status === 409);
  assert.throws(() => A.claimVideo(channel.id, 'v2'), e => e.status === 409);
  assert.throws(() => A.removeProfile(channel.id), e => e.status === 409);
  assert.throws(() => A.reviewVideo(channel.id, 'v1', 'approve'), e => e.status === 409);
  assert.equal(A.reviewVideo(channel.id, 'v2', 'approve').state, 'approved');
  assert.equal(A.reviewVideo(channel.id, 'v2', 'reject').state, 'rejected');
  // việc của v1 đã bị huỷ trong hàng đợi → lỗi, không tự chạy lại
  A.patchVideo(channel.id, 'v1', { job: 'deadbeef' });
  assert.equal(A.mutateAuto(s => A.reconcile(s, id => (id === 'deadbeef' ? 'cancelled' : null))), 1);
  const v1 = A.findVideo(A.findProfile(A.loadAuto(), channel.id), 'v1');
  assert.equal(v1.state, 'error'); assert.equal(v1.error, 'Đã huỷ');
  assert.throws(() => A.claimVideo(channel.id, 'v1'), e => e.status === 409, 'lỗi thì không xử lý lại');
  assert.equal(A.removeProfile(channel.id), true);
  // file hỏng: báo lỗi, giữ bản .bad
  fs.writeFileSync(A.AUTO_FILE(), '{hỏng');
  assert.throws(() => A.loadAuto(), e => e.status === 500);
  assert.throws(() => A.addProfile('https://www.tiktok.com/@abc', { rights: true }), e => e.status === 500);
  assert.ok(fs.readdirSync(HOME).some(n => n.startsWith('autochan.json.bad-')));
  fs.rmSync(A.AUTO_FILE());
});

test('queue.mjs: autoscan / autorun là loại việc, tham số đã lọc, Studio bản trước M275 bị báo', () => {
  assert.ok(Q.isKind('autoscan') && Q.isKind('autorun'));
  assert.deepEqual(Q.argsFor({ kind: 'autoscan', input: 'all', opts: { auto: true } }), ['scan', 'all', '--auto']);
  assert.deepEqual(Q.argsFor({ kind: 'autoscan', input: 'abcdef12', opts: {} }), ['scan', 'abcdef12']);
  assert.deepEqual(Q.argsFor({ id: '11112222', kind: 'autorun', input: 'abcdef12', opts: { video: 'v-1' } }), ['run', 'abcdef12', '--video', 'v-1', '--job', '11112222']);
  assert.deepEqual(Q.argsFor({ id: 'x', kind: 'autorun', input: '../x', opts: { video: '; rm' } }).slice(0, 4), ['run', '-', '--video', '-']);
  assert.match(Q.holderLacks('autorun', { pid: process.ppid }), /có thể chưa biết/);
  const src = readSrc(path.join(SKILL, 'scripts/queue.mjs'));
  assert.match(src, /NO_RETRY_KINDS = new Set\(\[[^\]]*'autoscan', 'autorun'\]\)/);
});

const JOB = path.join(SKILL, 'scripts', 'autochan_job.mjs');
const job = (...a) => spawnSync(process.execPath, [JOB, ...a], { env: process.env, encoding: 'utf8', timeout: 60e3 });
const result = out => JSON.parse((out.match(/^RESULT (.*)$/m) || [])[1] || 'null');

test('job scan + run (yt-dlp giả): lần đầu không kéo cả kênh, video mới + Tự tải → xếp autorun; chưa có mẫu → chỉ tải vào Nguon/Kenh tu dong/', () => {
  W.setWorkspace('', KHO);
  fs.writeFileSync(NFILE, '3');
  const { channel } = A.addProfile('https://www.youtube.com/@kenhgia', { rights: true, auto: true });
  let r = job('scan', channel.id);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  let ch = A.findProfile(A.loadAuto(), channel.id);
  assert.equal(ch.title, 'Kênh Giả'); assert.equal(ch.videos.length, 0); assert.equal(ch.known.length, 6);
  fs.writeFileSync(NFILE, '5');
  r = job('scan', 'all');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const res = result(r.stdout);
  assert.deepEqual(res.fresh, { [channel.id]: 4 }); assert.equal(res.queued, 4);
  ch = A.findProfile(A.loadAuto(), channel.id);
  assert.ok(ch.videos.every(v => v.state === 'queued' && /^[0-9a-f]{8}$/.test(v.job)), JSON.stringify(ch.videos));
  const q = Q.loadQueue().items.filter(x => x.kind === 'autorun');
  assert.equal(q.length, 4); assert.ok(q.every(x => x.input === channel.id && x.source === 'watch'));
  // scan lần nữa: không có gì mới, không xếp thêm
  r = job('scan', 'all'); assert.equal(result(r.stdout).queued, 0);
  // chạy một việc như runner (argsFor) — chưa có mẫu: chỉ tải
  const it = q.find(x => x.opts.video === 'v5');
  r = spawnSync(process.execPath, [JOB, ...Q.argsFor(it)], { env: process.env, encoding: 'utf8', timeout: 60e3 });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const v5 = A.findVideo(A.findProfile(A.loadAuto(), channel.id), 'v5');
  assert.equal(v5.state, 'downloaded');
  assert.ok(v5.file.startsWith(path.join(KHO, 'Nguon', 'Kenh tu dong', 'Kênh Giả')), v5.file); assert.ok(fs.existsSync(v5.file));
  assert.match(JSON.parse(readSrc(v5.file.replace(/\.mp4$/, '.json'))).note, /có quyền/);
  assert.ok(!fs.existsSync(path.join(KHO, 'Tham khao')), 'không ghi vào Tham khao/ của Kênh tham khảo');
  // việc thứ hai cho cùng video (đã chạy) → từ chối
  r = spawnSync(process.execPath, [JOB, ...Q.argsFor(it)], { env: process.env, encoding: 'utf8', timeout: 60e3 });
  assert.equal(r.status, 1); assert.match(r.stdout, /^LỖI: .*một lần/m);
  // kênh lỗi: ghi err, có tính là đã kiểm
  const bad = A.addProfile('https://www.tiktok.com/@failkenh', { rights: true }).channel;
  r = job('scan', bad.id);
  assert.equal(r.status, 1); assert.match(A.findProfile(A.loadAuto(), bad.id).err, /403/);
  assert.ok(A.findProfile(A.loadAuto(), bad.id).scanned);
  assert.ok(!A.findProfile(A.loadAuto(), bad.id).based, 'lỗi không đặt mốc ghi nhận');
  // site hết chặn: lần kiểm thành công đầu tiên chỉ ghi nhận, không coi cả kênh là mới, không xếp việc
  A.updateProfile(bad.id, { auto: true });
  A.mutateAuto(s => { A.findProfile(s, bad.id).tabs = ['https://www.tiktok.com/@okkenh']; });
  r = job('scan', bad.id);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(result(r.stdout).queued, 0);
  const ok = A.findProfile(A.loadAuto(), bad.id);
  assert.equal(ok.videos.length, 0); assert.equal(ok.known.length, 5); assert.ok(ok.based);
  A.removeProfile(bad.id);
});

function fakeProject(dir) {
  fs.mkdirSync(path.join(dir, 'work/frames'), { recursive: true });
  for (let i = 1; i <= 60; i++) fs.writeFileSync(path.join(dir, 'work/frames', String(i).padStart(5, '0') + '.jpg'), 'x');
  fs.writeFileSync(path.join(dir, 'work/captions.json'), JSON.stringify(CAPS));
  fs.writeFileSync(path.join(dir, 'timeline.json'), JSON.stringify(starter()));
  return dir;
}

test('runVideo có mẫu: tải → dự án → áp mẫu → nướng → xuất → chờ duyệt; lỗi thì dừng ở video đó, không chạy lại', async () => {
  const id = A.loadAuto().channels.find(c => c.key === 'youtube:@kenhgia').id;
  A.updateProfile(id, { template: TPL });
  const calls = [];
  const deps = {
    newProject: async (o, env) => { calls.push(['new', o.pack, o.orient, o.lang, o.manual]); env.onStep('whisper', .5); return fakeProject(fs.mkdtempSync(path.join(KHO, 'p-'))); },
    bake: async (dir, tl) => { calls.push(['bake', tl.clips[0].bake.wipe.mode]); tl.clips[0].bake.seq = '.studio/bake/x/%05d.jpg'; },
    exportProject: async dir => { fs.mkdirSync(path.join(dir, 'out'), { recursive: true }); fs.writeFileSync(path.join(dir, 'out/a.mp4'), 'mp4'); return [{ aspect: '9:16', out: 'out/a.mp4' }]; },
  };
  const ok = A.findProfile(A.loadAuto(), id).videos.find(v => v.id === 'v4');
  assert.equal(await J.runVideo(id, ok.id, { job: ok.job, deps }), 'review');
  assert.deepEqual(calls.map(c => c[0]), ['new', 'bake']);
  assert.deepEqual(calls[0].slice(1, 5), ['basic', 'auto', 'vi', true], 'giữ nguyên cả video (manual: cut.py --keep)');
  const v = A.findVideo(A.findProfile(A.loadAuto(), id), 'v4');
  assert.equal(v.state, 'review'); assert.ok(fs.existsSync(v.output)); assert.ok(fs.existsSync(v.check.frame)); assert.deepEqual(v.check.boxes, TPL.wipe.boxes);
  const tl = JSON.parse(readSrc(path.join(v.project, 'timeline.json')));
  assert.equal(tl.clips[0].bake.seq, '.studio/bake/x/%05d.jpg', 'timeline lưu kết quả nướng');
  assert.ok(tl.scenes.some(s => s.type === 'photo' && s.mode === 'card' && s._auto === 'logo'));
  assert.ok(JSON.parse(readSrc(path.join(v.project, 'work/captions.json'))).every(c => c.x === 360 && c.y === 896));
  await assert.rejects(J.runVideo(id, 'v4', { deps }), /một lần/);
  // Studio tắt giữa chừng: hàng đợi xếp lại cùng việc khi video đang 'running' → không làm lại, ghi rõ lý do
  A.mutateAuto(s => { const x = A.findVideo(A.findProfile(s, id), 's4'); Object.assign(x, { state: 'running', job: 'abcd1234' }); });
  await assert.rejects(J.runVideo(id, 's4', { job: 'abcd1234', deps }), /dừng giữa chừng/);
  const s4 = A.findVideo(A.findProfile(A.loadAuto(), id), 's4');
  assert.equal(s4.state, 'error'); assert.match(s4.error, /Studio tắt.*không tự chạy lại/);
  // video đã tải (chưa có mẫu lúc đó): giờ có mẫu, xử lý được một lần, không tải lại
  J.enqueueRun(id, 'v5', {});
  const before = A.findVideo(A.findProfile(A.loadAuto(), id), 'v5').file;
  const bad = { ...deps, exportProject: async () => { throw new Error('render hỏng'); } };
  await assert.rejects(J.runVideo(id, 'v5', { deps: bad }), /render hỏng/);
  const v5 = A.findVideo(A.findProfile(A.loadAuto(), id), 'v5');
  assert.equal(v5.state, 'error'); assert.match(v5.error, /render hỏng/); assert.equal(v5.file, before);
  assert.throws(() => A.claimVideo(id, 'v5'), e => e.status === 409);
});

test('route 98_autochan: thêm thiếu xác nhận quyền → 400, danh sách, Tải và xử lý video đã làm → 409, duyệt, file chỉ theo hồ sơ', async () => {
  process.env.AVS_NO_AUTOCHAN_WATCH = '1';
  const route = (await import('../../studio/routes/98_autochan.mjs')).default;
  let out = null;
  const ctx = { json: (res, o, c = 200) => { out = { o, c }; }, body: async req => req.body, sendFile: (req, res, f) => { out = { file: f, c: 200 }; } };
  const h = route(ctx);
  const call = async (method, p, body) => { out = null; const u = new URL('http://x' + p); assert.equal(await h({ method, body }, {}, u.pathname, u), true); return out; };
  assert.equal(await h({ method: 'GET' }, {}, '/api/autochanx', new URL('http://x/api/autochanx')), false);
  assert.equal((await call('POST', '/api/autochan/add', { url: 'https://www.youtube.com/@moi' })).c, 400);
  const add = await call('POST', '/api/autochan/add', { url: 'https://www.youtube.com/@moi', rights: true, brand: '' });
  assert.equal(add.c, 200); assert.equal(add.o.channel.auto, false); assert.equal(add.o.item.kind, 'autoscan'); assert.equal(add.o.channel.known, undefined);
  const list = await call('GET', '/api/autochan');
  assert.ok(list.o.channels.length >= 2); assert.equal(list.o.checkHours, 6); assert.ok('review' in list.o.totals);
  const id = A.loadAuto().channels.find(c => c.key === 'youtube:@kenhgia').id;
  const p = await call('POST', '/api/autochan/process', { id, videos: ['v4'] });
  assert.equal(p.c, 409); assert.match(p.o.errors[0].error, /một lần/);
  assert.equal((await call('POST', '/api/autochan/process', { id, videos: Array.from({ length: 11 }, (_, i) => 'x' + i) })).c, 400);
  const rv = await call('GET', '/api/autochan/review');
  assert.deepEqual(rv.o.videos.map(v => v.id), ['v4']); assert.equal(rv.o.videos[0].channel.id, id);
  const f = await call('GET', `/api/autochan/file?id=${id}&video=v4&kind=output`);
  assert.ok(f.file.endsWith('a.mp4'));
  assert.equal((await call('GET', `/api/autochan/file?id=${id}&video=v4&kind=../../x`)).c, 404);
  assert.equal((await call('POST', '/api/autochan/review', { id, video: 'v4', action: 'approve' })).o.video.state, 'approved');
  const ch = await call('GET', `/api/autochan/channel?id=${id}`);
  assert.equal(ch.o.channel.videos.find(v => v.id === 'v4').state, 'approved');
  const up = await call('POST', '/api/autochan/update', { id, auto: false, template: null });
  assert.equal(up.o.channel.auto, false); assert.equal(up.o.channel.template, null);
  assert.equal((await call('POST', '/api/autochan/update', { id: 'zz' })).c, 400);
});

test('khung đặt mẫu (M366): kênh chưa có video đã tải thì tải tạm video mới nhất, không ghi vào hồ sơ; có file rồi thì không tải; job --frame', async () => {
  const ch = A.addProfile('https://www.youtube.com/@khungmau', { rights: true }).channel, seen = [];
  const extract = (file, out) => { seen.push(fs.readFileSync(file, 'utf8')); fs.writeFileSync(out, 'jpg'); };
  const out = await J.sampleFrame(ch.id, { deps: { extract } });
  assert.equal(out, J.sampleFile(ch.id)); assert.equal(fs.readFileSync(out, 'utf8'), 'jpg');
  assert.match(seen[0], /^fake mp4 /);
  assert.deepEqual(A.findProfile(A.loadAuto(), ch.id).videos, []);
  assert.deepEqual(fs.readdirSync(path.dirname(out)), [`${ch.id}.jpg`], 'dọn thư mục tạm');
  const local = path.join(HOME, 'co_san.mp4'); fs.writeFileSync(local, 'file đã tải');
  A.mutateAuto(s => { A.findProfile(s, ch.id).videos = [{ id: 'x', state: 'downloaded', file: local }]; });
  await J.sampleFrame(ch.id, { deps: { extract, ytdlp: () => { throw new Error('không được tải'); } } });
  assert.equal(seen[1], 'file đã tải');
  assert.match(readSrc('scripts/queue.mjs'), /o\.frame\) A\.push\('--frame'\)/);
  await assert.rejects(J.sampleFrame('ffffffff'), /Không thấy hồ sơ/);
});

