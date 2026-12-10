// S49 M388: gộp Tự lái vào Dự án mới. Hộp sau khi thả có "Tôi tự dựng" | "AI làm hết"; hàng đợi + video chờ duyệt là một khối
// trên trang chủ, chỉ hiện khi có việc (studio/features/02_onboarding.js). Chạy: node --test scripts/tests/s49_m388.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readSrc } from './_src.mjs';

const js = readSrc('studio/features/02_onboarding.js');
const block = name => { const a = js.indexOf(`// <pure:${name}>`), b = js.indexOf(`// </pure:${name}>`); assert.ok(a > 0 && b > a, `thiếu khối pure:${name}`); return js.slice(a, b); };
const load = (name, expose) => { const ctx = {}; vm.runInNewContext(`${block(name)};this.api = { ${expose} };`, ctx); return ctx.api; };
const { npMode, npText } = load('npmode', 'npMode, npText');
const { homeQueue } = load('homeq', 'homeQueue');

test('lựa chọn nhớ lần trước; giá trị lạ hay chưa có thì "Tôi tự dựng"', () => {
  assert.equal(npMode('ai'), 'ai');
  for (const v of ['', 'self', 'x', null, undefined]) assert.equal(npMode(v), 'self', String(v));
  assert.match(js, /mode: npMode\(lsGet\('newMode'\)\)/);
  assert.match(js, /localStorage\.setItem\('avs\.newMode', NP\.mode\)/);
});

test('ghi rõ kết quả theo số video đang thả', () => {
  assert.equal(npText('self', 1).out, '1 video → 1 dự án');
  assert.equal(npText('self', 5).out, '5 video → 1 dự án');
  assert.equal(npText('ai', 1).out, '1 video → 1 thành phẩm');
  assert.equal(npText('ai', 5).out, '5 video → 5 thành phẩm riêng');
  assert.equal(npText('ai', 5).go, 'Thêm 5 video vào hàng đợi');
  assert.equal(npText('self', 5).go, 'Tạo và mở');
});

test('"AI làm hết": mỗi video đã chép thành một việc Tự lái, không tạo dự án, không chép lại lần hai', () => {
  const a = js.indexOf('async function queueProj('), b = js.indexOf('// ---------- S41 M265: Thương hiệu mới', a);
  const q = js.slice(a, b);
  assert.ok(a > 0 && b > a);
  assert.match(q, /for \(const input of paths\)[\s\S]*api\('\/api\/autopilot\/enqueue', \{ input, brand, source: 'upload' \}\)/);
  assert.match(q, /np\.brand \|\| '__none'/, 'không chọn thương hiệu = Kho Chung, không rơi về hồ sơ mặc định');
  assert.doesNotMatch(q, /\/api\/new|\/api\/autopilot\/upload|saveNow/);
  assert.match(js, /if \(NP\.mode === 'ai'\) return queueProj\(NP, NP\.file \? NP\.paths : \[video\], go\);/);
});

test('khối việc nền: ẩn khi không có gì', () => {
  const now = Date.parse('2026-12-10T12:00:00Z');
  assert.equal(homeQueue({ items: [], review: [], now }).show, false);
  assert.equal(homeQueue({ items: undefined, review: undefined, now }).show, false);
  const old = [{ state: 'done', kind: 'autopilot', finished: '2026-12-08T12:00:00Z' }, { state: 'cancelled' },
    { state: 'done', kind: 'autoscan', finished: '2026-12-10T11:00:00Z' }];
  assert.equal(homeQueue({ items: old, review: [], now }).show, false, 'việc xong quá 24 giờ, đã huỷ, lượt kiểm kênh');
});

test('khối việc nền: đếm việc chạy / chờ / lỗi / xong và video chờ duyệt; chạy trước', () => {
  const now = Date.parse('2026-12-10T12:00:00Z');
  const items = [{ state: 'done', kind: 'autopilot', title: 'd', finished: '2026-12-10T10:00:00Z' }, { state: 'queued', title: 'w' },
    { state: 'running', title: 'r', progress: .42 }, { state: 'error', title: 'e', error: 'hỏng' }, { state: 'paused', title: 'p' }];
  const q = homeQueue({ items, review: [{}, {}], now });
  assert.equal(q.show, true); assert.equal(q.busy, true); assert.equal(q.review, 2);
  assert.equal(q.summary, 'Đang chạy 1 việc · 2 việc chờ · 1 việc lỗi · 1 việc xong trong 24 giờ · 2 video chờ duyệt');
  assert.equal(q.rows.map(r => r.title).join(), 'r,w,p,e', 'tối đa 4 dòng');
  assert.equal(q.rows[0].text, 'Đang làm 42%');
  const r = homeQueue({ items: [], review: [{}], now });
  assert.equal(r.show, true); assert.equal(r.busy, false);
});

test('trang chủ: một ô thả video; khối việc nền mở được panel Tự lái và màn Chờ duyệt', () => {
  const home = js.slice(js.indexOf('async function openHome()'), js.indexOf('// S41 M265: ô Dự án mới'));
  assert.equal((home.match(/type="file"/g) || []).length, 1);
  assert.match(home, /id="onb-hq" hidden/);
  assert.match(js, /data-h="aq"[^\n]*Mở hàng đợi/);
  assert.match(js, /if \(a === 'review'\) return Studio\.autochan\?\.open\('review'\);/);
  assert.match(readSrc('studio/features/98_autochan.js'), /view: view === 'review' \? 'review' : 'list'/);
});
