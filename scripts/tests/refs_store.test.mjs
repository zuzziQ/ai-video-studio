// S43 M285 / M287: Kênh tham khảo — link kênh, đọc kết quả yt-dlp, điểm nổi bật, video mới, kho refs.json (khoá, file hỏng),
// tham số job của queue.mjs, job scan / download thật với yt-dlp giả (scripts/tests/fixtures/fake_ytdlp.mjs). Không gọi mạng.
// Chạy: node --test scripts/tests/refs_store.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readSrc } from './_src.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), SKILL = path.resolve(HERE, '../..');
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-refs-')), KHO = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-refs-kho-'));
process.env.AVS_HOME = HOME; process.env.AVS_NO_NOTIFY = '1';
const R = await import('../refs.mjs');
const Q = await import('../queue.mjs');
const W = await import('../workspace.mjs');
after(() => { for (const d of [HOME, KHO]) fs.rmSync(d, { recursive: true, force: true }); });

test('normChannelUrl: kênh YouTube / TikTok / Facebook / Instagram, chống trùng, từ chối link video và site lạ', () => {
  const y = R.normChannelUrl('https://m.youtube.com/@KenhA/featured');
  assert.equal(y.platform, 'youtube'); assert.equal(y.url, 'https://www.youtube.com/@KenhA');
  assert.deepEqual(y.tabs, ['https://www.youtube.com/@KenhA/videos', 'https://www.youtube.com/@KenhA/shorts']);
  assert.equal(R.normChannelUrl('youtube.com/@kenha').key, y.key);
  assert.equal(R.normChannelUrl('@kenha').key, y.key);
  assert.deepEqual(R.normChannelUrl('https://www.youtube.com/@KenhA/shorts').tabs, ['https://www.youtube.com/@KenhA/shorts']);
  assert.equal(R.normChannelUrl('https://www.youtube.com/channel/UC123').url, 'https://www.youtube.com/channel/UC123');
  assert.equal(R.normChannelUrl('https://www.tiktok.com/@ten.kenh?lang=vi').url, 'https://www.tiktok.com/@ten.kenh');
  assert.equal(R.normChannelUrl('https://www.facebook.com/trang.abc/videos').tabs[0], 'https://www.facebook.com/trang.abc/videos');
  assert.equal(R.normChannelUrl('instagram.com/ten_kenh/').key, 'instagram:ten_kenh');
  for (const bad of ['', 'https://www.youtube.com/watch?v=abc', 'https://www.tiktok.com/@a/video/123', 'https://vimeo.com/x', 'javascript:alert(1)', 'https://www.instagram.com/reel/abc'])
    assert.throws(() => R.normChannelUrl(bad), e => e.status === 400, bad);
});

test('parseListing: đọc phòng vệ, link Shorts, bỏ video đang phát trực tiếp và id lạ', () => {
  const r = R.parseListing({ channel: 'Kênh A', uploader_id: '@a', channel_follower_count: 99, entries: [
    { id: 'abc', title: 'Một', duration: 61, view_count: 10, thumbnails: [{ url: 'https://i.ytimg.com/1.jpg', width: 120 }, { url: 'https://i.ytimg.com/2.jpg', width: 360 }] },
    { id: 'abc', title: 'trùng' }, { id: 'live1', live_status: 'is_live' }, { id: '../x' }, null, 'rác', { id: 'def', upload_date: '20261101', view_count: 'x' },
  ] }, { platform: 'youtube', tab: 'https://www.youtube.com/@a/shorts' });
  assert.equal(r.info.title, 'Kênh A'); assert.equal(r.info.subs, 99);
  assert.deepEqual(r.videos.map(v => v.id), ['abc', 'def']);
  assert.equal(r.videos[0].url, 'https://www.youtube.com/shorts/abc'); assert.equal(r.videos[0].thumb, 'https://i.ytimg.com/2.jpg');
  assert.equal(r.videos[1].date, '2026-11-01'); assert.equal(r.videos[1].views, null);
  assert.deepEqual(R.parseListing(null).videos, []);
});

test('scoreVideos / median: trung vị, kênh 1 video, lượt xem 0 hoặc thiếu', () => {
  assert.equal(R.median([3, 1, 2]), 2); assert.equal(R.median([4, 1, 2, 3]), 2.5); assert.equal(R.median([]), null);
  const vs = [{ views: 100 }, { views: 300 }, { views: 1000 }, { views: null }];
  assert.equal(R.scoreVideos(vs), 300); assert.deepEqual(vs.map(v => v.score), [0.3, 1, 3.3, null]);
  const one = [{ views: 50 }]; R.scoreVideos(one); assert.equal(one[0].score, 1);
  const zero = [{ views: 0 }, { views: 0 }]; R.scoreVideos(zero); assert.equal(zero[0].score, null);
});

test('mergeScan: lần đầu không đánh dấu mới, lần sau video chưa thấy là mới, giữ video đã tải và ngày thấy đầu', () => {
  const ch = { id: 'aaaaaaaa', videos: [], scanned: null };
  assert.deepEqual(R.mergeScan(ch, { title: 'K' }, [{ id: 'a', views: 1 }, { id: 'b', views: 2 }], 't1'), []);
  assert.equal(ch.newCount, 0); assert.equal(ch.title, 'K');
  ch.videos[1].dl = { file: 'x', at: 't1' };
  const fresh = R.mergeScan(ch, {}, [{ id: 'c', views: 9 }, { id: 'a', views: 5 }], 't2');
  assert.deepEqual(fresh.map(v => v.id), ['c']); assert.equal(ch.newCount, 1);
  assert.deepEqual(ch.videos.map(v => v.id), ['c', 'a', 'b']);
  assert.equal(ch.videos[1].first, 't1'); assert.equal(ch.videos[1].views, 5); assert.ok(ch.videos[2].dl);
  assert.equal(ch.title, 'K'); // lần quét không có tên kênh: giữ tên cũ
});

test('kho refs.json: thêm (chống trùng), theo dõi, tới lượt quét, bỏ dấu mới, xoá; file hỏng thì báo lỗi, không ghi đè', () => {
  const a = R.addChannel('https://www.youtube.com/@kenhtest', { brand: '' });
  assert.equal(a.existed, false); assert.ok(R.validChannelId(a.channel.id));
  assert.equal(R.addChannel('youtube.com/@KenhTest/videos').existed, true);
  assert.equal(R.loadRefs().channels.length, 1);
  R.updateChannel(a.channel.id, { watch: true, watchHours: 7 });
  const ch = R.findChannel(R.loadRefs(), a.channel.id);
  assert.equal(ch.watch, true); assert.equal(ch.watchHours, R.DEFAULT_WATCH_HOURS); // giờ lạ → mặc định
  assert.equal(R.dueChannels(R.loadRefs()).length, 1); // chưa quét lần nào
  R.mutateRefs(s => { s.channels[0].scanned = new Date().toISOString(); });
  assert.equal(R.dueChannels(R.loadRefs()).length, 0);
  assert.equal(R.dueChannels(R.loadRefs(), Date.now() + 7 * 3600e3).length, 1);
  assert.throws(() => R.updateChannel('00000000', { watch: true }), e => e.status === 404);
  assert.equal(R.removeChannel(a.channel.id), true); assert.equal(R.loadRefs().channels.length, 0);
  // file hỏng
  fs.writeFileSync(R.REFS_FILE(), '{ hỏng');
  assert.throws(() => R.loadRefs(), /bị hỏng/);
  assert.throws(() => R.addChannel('@khac'), /bị hỏng/);
  assert.equal(fs.readFileSync(R.REFS_FILE(), 'utf8'), '{ hỏng');
  assert.ok(fs.readdirSync(HOME).some(f => f.startsWith('refs.json.bad-')));
  fs.rmSync(R.REFS_FILE());
});

test('hai tiến trình cùng thêm kênh: không mất bản ghi (khoá refs.json.lock)', () => {
  const code = n => `import * as R from ${JSON.stringify(new URL('../refs.mjs', import.meta.url).href)}; for (let i = 0; i < 15; i++) R.addChannel('@p${n}k' + i);`;
  const ps = [1, 2].map(n => spawnSync(process.execPath, ['--input-type=module', '-e', code(n)], { env: process.env, encoding: 'utf8' }));
  for (const p of ps) assert.equal(p.status, 0, p.stderr);
  assert.equal(R.loadRefs().channels.length, 30);
  fs.rmSync(R.REFS_FILE());
});

test('queue.mjs: refscan / refdl có trong KINDS, tham số an toàn, tiêu đề tuỳ chọn', () => {
  assert.ok(Q.isKind('refscan') && Q.isKind('refdl'));
  assert.deepEqual(Q.argsFor({ kind: 'refscan', input: 'all', opts: { auto: true } }), ['scan', 'all', '--auto']);
  assert.deepEqual(Q.argsFor({ kind: 'refscan', input: '--rm', opts: {} }), ['scan', 'all']);
  assert.deepEqual(Q.argsFor({ kind: 'refdl', input: 'abcd1234', opts: { videos: ['v1', 'x y', '../z', 'ok-2'] } }), ['download', 'abcd1234', '--videos', 'v1,ok-2']);
  const it = Q.addItem({ kind: 'refscan', input: 'all', title: 'Mọi kênh tham khảo' });
  assert.equal(it.title, 'Mọi kênh tham khảo'); Q.removeItem(it.id);
});

test('Kho: Tham khao/ không vào lưới Kho và không chèn được làm media (M344)', () => {
  const ws = W.setWorkspace('', KHO);
  fs.mkdirSync(path.join(KHO, 'Tham khao', 'Kenh'), { recursive: true }); fs.writeFileSync(path.join(KHO, 'Tham khao', 'Kenh', 'a.mp4'), 'x');
  fs.mkdirSync(path.join(KHO, 'BRoll'), { recursive: true }); fs.writeFileSync(path.join(KHO, 'BRoll', 'b.mp4'), 'x');
  assert.deepEqual(W.listWorkspace(ws).map(f => f.rel), ['BRoll/b.mp4']);
});

const JOB = path.join(SKILL, 'scripts', 'refs_job.mjs'), FAKE = path.join(HERE, 'fixtures', 'fake_ytdlp.mjs'), NFILE = path.join(HOME, 'fake_n');
const job = (...a) => spawnSync(process.execPath, [JOB, ...a], { env: { ...process.env, AVS_FAKE_YTDLP: FAKE, FAKE_YT_N: NFILE }, encoding: 'utf8', timeout: 60e3 });
const result = out => JSON.parse((out.match(/^RESULT (.*)$/m) || [])[1] || 'null');

test('job scan + download với yt-dlp giả: đọc 2 tab, video mới ở lần quét sau, tải vào Tham khao/<kênh>/ kèm .json', () => {
  W.setWorkspace('', KHO);
  fs.writeFileSync(NFILE, '3');
  const { channel } = R.addChannel('https://www.youtube.com/@kenhgia');
  let r = job('scan', channel.id);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  let ch = R.findChannel(R.loadRefs(), channel.id);
  assert.equal(ch.title, 'Kênh Giả'); assert.equal(ch.subs, 12345); assert.equal(ch.videos.length, 6); assert.equal(ch.newCount, 0);
  assert.ok(ch.videos.find(v => v.id === 's1').url.includes('/shorts/'));
  assert.ok(ch.videos.find(v => v.id === 'v2').score >= 2, 'video 50 000 lượt xem nổi bật');
  fs.writeFileSync(NFILE, '5');
  r = job('scan', 'all');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(result(r.stdout).fresh, { [channel.id]: 4 }); // v4, v5, s4, s5
  ch = R.findChannel(R.loadRefs(), channel.id);
  assert.equal(ch.newCount, 4); assert.equal(R.markSeen(channel.id, ['v5']), 3);
  r = job('download', channel.id, '--videos', 'v5,v2');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const out = result(r.stdout).outputs;
  assert.equal(out.length, 2);
  for (const f of out) {
    assert.ok(f.startsWith(path.join(KHO, 'Tham khao', 'Kênh Giả')), f); assert.ok(fs.existsSync(f));
    const meta = JSON.parse(fs.readFileSync(f.replace(/\.mp4$/, '.json'), 'utf8'));
    assert.match(meta.source, /^https:\/\/www\.youtube\.com\/watch\?v=v/); assert.equal(meta.channel, 'Kênh Giả');
  }
  assert.match(path.basename(out[0]), /^Video số 5 \[v5\]\.mp4$/);
  assert.ok(!fs.readdirSync(path.dirname(out[0])).some(n => n.startsWith('.dl-')), 'không để thư mục tạm');
  ch = R.findChannel(R.loadRefs(), channel.id);
  assert.ok(ch.videos.find(v => v.id === 'v2').dl?.file);
  assert.equal(ch.newCount, 3); // v5 đã bỏ dấu mới; v4, s4, s5 còn mới; v2 không phải video mới
});

test('job: kênh lỗi ghi err vào kênh và báo LỖI; scan --auto không có kênh tới lượt thì xong ngay', () => {
  const { channel } = R.addChannel('https://www.tiktok.com/@failkenh');
  const r = job('scan', channel.id);
  assert.equal(r.status, 1); assert.match(r.stdout, /^LỖI: .*403/m);
  assert.match(R.findChannel(R.loadRefs(), channel.id).err, /403.*cập nhật yt-dlp/);
  const a = job('scan', 'all', '--auto');
  assert.equal(a.status, 0, a.stdout); assert.equal(result(a.stdout).scanned, 0);
  assert.equal(job('download', channel.id, '--videos', 'nope').status, 1);
});

test('Studio bản trước M275 (khoá không có kinds) giữ hàng đợi: refscan / refdl bị báo, không treo im ở queued', () => {
  process.env.AVS_NO_PORT_LOOKUP = '1';
  const old = { pid: process.ppid }; // tiến trình khác còn sống, khoá không có `kinds`
  assert.match(Q.holderLacks('refscan', old), /có thể chưa biết/);
  assert.match(Q.holderLacks('refdl', old), /có thể chưa biết/);
  assert.equal(Q.holderLacks('autopilot', old), '');
  assert.equal(Q.holderLacks('refdl', { pid: process.ppid, kinds: ['refdl'] }), '');
});

test('notifyDesktop (Windows): tiêu đề / nội dung đi qua biến môi trường, không ghép vào lệnh PowerShell (devmem 096)', () => {
  const src = readSrc('scripts/platform.mjs');
  const win = src.slice(src.indexOf('export function notifyDesktop'), src.indexOf('export function linkPath'));
  assert.match(win, /\$env:AVS_NOTIFY_TITLE,\$env:AVS_NOTIFY_MSG/);
  assert.doesNotMatch(win, /ShowBalloonTip\([^)]*\$\{/);
});
