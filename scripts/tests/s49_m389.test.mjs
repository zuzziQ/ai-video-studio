// S49 M389: gộp Kênh tham khảo vào Kênh tự động. Chuyển refs.json một lần (Tự tải tắt, không sinh trùng, không sửa refs.json, file
// hỏng không ghi đè), danh sách video có số liệu, "Tải về Kho" (chỉ tải, kể cả video cũ), giao diện / thanh bên chỉ còn một lối vào.
// Chạy: node --test scripts/tests/s49_m389.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readSrc } from './_src.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), SKILL = path.resolve(HERE, '../..');
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-m389-')), KHO = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-m389-kho-'));
Object.assign(process.env, { AVS_HOME: HOME, AVS_NO_NOTIFY: '1', AVS_NO_AUTOCHAN_WATCH: '1', AVS_FAKE_YTDLP: path.join(HERE, 'fixtures', 'fake_ytdlp.mjs'), FAKE_YT_N: path.join(HOME, 'fake_n') });
const R = await import('../refs.mjs');
const A = await import('../autochan.mjs');
const J = await import('../autochan_job.mjs');
const Q = await import('../queue.mjs');
const W = await import('../workspace.mjs');
const JOB = path.join(SKILL, 'scripts', 'autochan_job.mjs');
const run = it => spawnSync(process.execPath, [JOB, ...Q.argsFor(it)], { env: process.env, encoding: 'utf8', timeout: 60e3 });
const clean = () => { for (const f of fs.readdirSync(HOME)) if (/^(refs|autochan|queue)\.json/.test(f)) fs.rmSync(path.join(HOME, f), { force: true }); };

const vid = (id, over = {}) => ({ id, title: 'Video ' + id, url: 'https://www.youtube.com/watch?v=' + id, views: 100, date: '2026-01-02', first: '2026-01-03T00:00:00.000Z', dl: null, isNew: false, ...over });
function oldRefs() {
  const a = R.addChannel('@cu', { brand: '' }).channel, b = R.addChannel('@chuaquet').channel;
  R.mutateRefs(s => {
    Object.assign(R.findChannel(s, a.id), { title: 'Kênh Cũ', watch: true, subs: 500, scanned: '2026-01-03T00:00:00.000Z',
      videos: [vid('n1', { isNew: true, views: 900 }), vid('o1'), vid('o2', { dl: { file: path.join(HOME, 'da_tai.mp4'), at: '2026-01-04' } })] });
    s.channels.push({ id: 'hong', url: 'khong phai link', videos: [] });
  });
  fs.writeFileSync(path.join(HOME, 'da_tai.mp4'), 'mp4');
  return { a, b };
}

test('chuyển refs.json: Tự tải tắt, chưa có mẫu, video đã biết không tính là mới, chạy hai lần không sinh trùng, refs.json giữ nguyên', () => {
  clean();
  const { a, b } = oldRefs();
  const before = fs.readFileSync(R.REFS_FILE(), 'utf8');
  const r = A.migrateRefs();
  assert.equal(r.moved, 2); assert.deepEqual(r.skipped, ['khong phai link']);
  const s = A.loadAuto(), ch = A.findProfile(s, a.id);
  assert.equal(ch.auto, false); assert.equal(ch.watch, true); assert.equal(ch.template, null); assert.equal(ch.rights.from, 'refs');
  assert.equal(A.findProfile(s, b.id).watch, false);
  assert.deepEqual(ch.videos.map(v => [v.id, v.state]), [['n1', 'new']]);
  assert.deepEqual([...ch.known].sort(), ['n1', 'o1', 'o2']);
  const sum = A.summary(ch);
  assert.equal(sum.list, undefined); assert.equal(sum.stats.videos, 3); assert.equal(sum.stats.downloaded, 1); assert.equal(sum.stats.hot, 1); assert.equal(sum.counts.fresh, 1);
  assert.deepEqual(A.migrateRefs(), { moved: 0, merged: 0, skipped: [] });
  assert.equal(A.loadAuto().channels.length, 2);
  assert.equal(fs.readFileSync(R.REFS_FILE(), 'utf8'), before);
  // xoá kênh đã chuyển thì không sống lại
  A.removeProfile(b.id); A.migrateRefs();
  assert.equal(A.loadAuto().channels.length, 1);
  // đọc lại kênh: video đã biết không thành video mới
  const fresh = A.mutateAuto(st => A.mergeFound(A.findProfile(st, a.id), {}, [vid('o1'), vid('n9', { date: '2099-01-01' })]));
  assert.deepEqual(fresh.map(v => v.id), ['n9']);
  A.markSeen(a.id);
  assert.equal(A.counts(A.findProfile(A.loadAuto(), a.id)).fresh, 0);
});

test('kênh đã có hồ sơ Kênh tự động: chỉ thêm danh sách video, giữ Tự tải và mẫu', () => {
  clean(); oldRefs();
  const mine = A.addProfile('@cu', { rights: true, auto: true }).channel;
  A.updateProfile(mine.id, { template: { sub: { y: 70 } } });
  const r = A.migrateRefs();
  assert.equal(r.merged, 1);
  const s = A.loadAuto(), ch = A.findProfile(s, mine.id);
  assert.equal(s.channels.filter(c => c.key === 'youtube:@cu').length, 1);
  assert.equal(ch.auto, true); assert.equal(ch.template.sub.y, 70); assert.equal(ch.list.length, 3); assert.deepEqual(ch.videos, []);
});

test('refs.json hoặc autochan.json hỏng: báo lỗi, không ghi đè, sửa xong thì chuyển được', () => {
  clean();
  fs.writeFileSync(R.REFS_FILE(), '{hỏng');
  assert.throws(() => A.migrateRefs(), /refs\.json/);
  assert.ok(!fs.existsSync(A.AUTO_FILE()));
  assert.equal(fs.readFileSync(R.REFS_FILE(), 'utf8'), '{hỏng');
  clean(); oldRefs();
  fs.writeFileSync(A.AUTO_FILE(), 'rác');
  assert.throws(() => A.migrateRefs(), /autochan\.json/);
  assert.equal(fs.readFileSync(A.AUTO_FILE(), 'utf8'), 'rác');
  fs.rmSync(A.AUTO_FILE());
  assert.equal(A.migrateRefs().moved, 2);
});

test('video đã tải không tải lại: hồ sơ gộp sẵn có video chưa có file, và video bị cắt khỏi hồ sơ khi quá giới hạn', () => {
  clean(); oldRefs();
  const mine = A.addProfile('@cu', { rights: true }).channel, file = path.join(HOME, 'da_tai.mp4');
  A.mutateAuto(s => { A.findProfile(s, mine.id).videos = [{ id: 'o2', title: 'Video o2', url: 'x', state: 'new' }]; });
  A.migrateRefs();
  assert.throws(() => A.claimVideo(mine.id, 'o2', { only: true }), /đã tải/);
  assert.equal(A.claimVideo(mine.id, 'o2'), 'new');
  assert.equal(A.findVideo(A.findProfile(A.loadAuto(), mine.id), 'o2').file, file);
  A.mutateAuto(s => {
    const c = A.findProfile(s, mine.id);
    c.based = '2026-01-01'; c.videos = [{ id: 'o1', title: 'Video o1', url: 'x', state: 'downloaded', file }];
    A.mergeFound(c, {}, Array.from({ length: A.MAX_VIDEOS }, (_, i) => vid('m' + i, { date: '2099-01-01' })));
  });
  assert.equal(A.findVideo(A.findProfile(A.loadAuto(), mine.id), 'o1'), null);
  assert.throws(() => A.claimVideo(mine.id, 'o1', { only: true }), /đã tải/);
});

test('Tải về Kho: video cũ trong danh sách chỉ được tải (không tạo dự án dù đã có mẫu), lỗi thì chọn lại được', () => {
  clean(); W.setWorkspace('', KHO);
  const ch = A.addProfile('@kenhgia', { rights: true }).channel;
  A.updateProfile(ch.id, { template: { sub: { y: 70 } } });
  fs.writeFileSync(path.join(HOME, 'fake_n'), '3');
  let r = spawnSync(process.execPath, [JOB, 'scan', ch.id], { env: process.env, encoding: 'utf8', timeout: 60e3 });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(A.listVideos(A.findProfile(A.loadAuto(), ch.id)).length, 6);
  const it = J.enqueueRun(ch.id, 'v3', { only: true });
  r = run(it);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  let v = A.findVideo(A.findProfile(A.loadAuto(), ch.id), 'v3');
  assert.equal(v.state, 'downloaded'); assert.equal(v.only, undefined); assert.ok(fs.existsSync(v.file)); assert.equal(v.project, undefined);
  assert.throws(() => A.claimVideo(ch.id, 'v3', { only: true }), /đã tải/);
  assert.equal(A.claimVideo(ch.id, 'v3'), 'downloaded', 'vẫn Tải và xử lý được sau đó');
  // tải lỗi: về 'new', không khoá video
  A.mutateAuto(s => { A.findProfile(s, ch.id).list.find(x => x.id === 'v2').url = 'https://www.youtube.com/watch?v=fail'; });
  r = run(J.enqueueRun(ch.id, 'v2', { only: true }));
  assert.equal(r.status, 1);
  v = A.findVideo(A.findProfile(A.loadAuto(), ch.id), 'v2');
  assert.equal(v.state, 'new'); assert.match(v.error, /403/);
  // huỷ việc chỉ tải: video về 'new'
  const s = A.loadAuto(), x = { id: 'z', state: 'queued', only: true, job: 'abcd1234' };
  s.channels[0].videos.push(x); A.reconcile(s, () => 'cancelled');
  assert.equal(x.state, 'new');
  // không xếp được việc: video chọn từ danh sách không nằm lại trong hồ sơ
  A.unclaimVideo(ch.id, 'v1', A.claimVideo(ch.id, 'v1'));
  assert.equal(A.findVideo(A.findProfile(A.loadAuto(), ch.id), 'v1'), null);
});

test('tắt cả Báo video mới lẫn Tự tải: không kiểm định kỳ', () => {
  clean();
  const ch = A.addProfile('@im', { rights: true }).channel;
  assert.equal(A.dueProfiles(A.loadAuto()).length, 1);
  A.updateProfile(ch.id, { watch: false });
  assert.equal(A.dueProfiles(A.loadAuto()).length, 0);
  A.updateProfile(ch.id, { auto: true });
  assert.equal(A.dueProfiles(A.loadAuto()).length, 1);
});

test('route: mở danh sách thì chuyển refs.json, trả list kèm số liệu; process only tối đa 50; seen', async () => {
  clean(); const { a } = oldRefs(); W.setWorkspace('', KHO);
  const route = (await import('../../studio/routes/98_autochan.mjs')).default;
  let out = null;
  const h = route({ json: (res, o, c = 200) => { out = { o, c }; }, body: async req => req.body });
  const call = async (method, p, body) => { const u = new URL('http://x' + p); await h({ method, body }, {}, u.pathname, u); return out; };
  const list = await call('GET', '/api/autochan');
  assert.equal(list.o.migrateError, null); assert.equal(list.o.channels.length, 2); assert.equal(list.o.totals.fresh, 1);
  const one = await call('GET', `/api/autochan/channel?id=${a.id}`);
  assert.deepEqual(one.o.channel.list.map(v => [v.id, v.state, v.dl]), [['n1', 'new', false], ['o1', null, false], ['o2', null, true]]);
  assert.equal((await call('POST', '/api/autochan/process', { id: a.id, only: true, videos: Array.from({ length: 51 }, (_, i) => 'x' + i) })).c, 400);
  const p = await call('POST', '/api/autochan/process', { id: a.id, only: true, videos: ['o1'] });
  assert.equal(p.c, 200); assert.equal(p.o.items[0].kind, 'autorun');
  await call('POST', '/api/autochan/seen', { id: a.id });
  assert.equal((await call('GET', '/api/autochan')).o.totals.fresh, 0);
});

test('một lối vào kênh: không còn panel / route Kênh tham khảo; thanh bên có Kênh tự động rồi nhóm Tạo từ', () => {
  assert.ok(!fs.existsSync(path.join(SKILL, 'studio/features/96_refs.js')));
  assert.ok(!fs.existsSync(path.join(SKILL, 'studio/routes/96_refs.mjs')));
  const home = readSrc(path.join(SKILL, 'studio/features/02_onboarding.js'));
  const nav = home.slice(home.indexOf('class="strip"'), home.indexOf('class="links"'));
  assert.deepEqual([...nav.matchAll(/chip\('(\w+)'/g)].map(m => m[1]), ['autochan', 'tpl', 'draft', 'long', 'batch']);
  assert.match(nav, /<p class="grp">Tạo từ<\/p>/);
  assert.ok(!home.includes('Studio.refs'));
});
