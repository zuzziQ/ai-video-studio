// M399: AI dựng ổn định. A1 chặn kế hoạch rỗng và chữ mẫu; A2 đúng ý (phong cách thương hiệu, pack 'keep' giữ phụ đề + tiêu đề);
// A3 không mất việc (tải lại trang, server khởi động lại, Hoàn tác đúng bước).
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { readSrc } from './_src.mjs';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-m399-'));
process.env.AVS_HOME = TMP;
after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const E = await import('../ai_edit.mjs');
const { askJSON } = await import('../llm.mjs');
const read = f => readSrc(path.join(ROOT, f));

const CAPS = [{ t0: 0, t1: 4, words: ['Xin', 'chào'].map((w, i) => ({ w, s: i, e: i + .5 })) }];
const CARD = { type: 'title_card', t0: 0, t1: 2.5, question: 'Bạn thấy sao?' };
const STAT = { type: 'stat', t0: 0, t1: 2, eyebrow: 'ĐIỂM 01', items: ['Ý một'], lines: [{ text: 'CHỮ MỚI', style: 'yellow' }], pill: { icon: 'si:claude', text: 'Claude' }, anim: 'pop' };
const CAT = { captionStyles: ['slate', 'bold'], packs: [{ id: 'basic', name: 'Cơ bản', caption: 'bold', base: [], items: [{ type: 'title_card', ex: CARD }, { type: 'stat', ex: STAT }] }] };
const ctx = (tl, o = { pack: 'auto' }) => ({ tl: { width: 1080, height: 1920, duration: 12, ...tl }, caps: CAPS, cat: CAT, lib: { broll: [], sfx: [], music: [], tpls: [] }, o });
const raw = scenes => ({ pack: 'basic', hook: 'Hook mới', caption_style: 'bold', scenes });

test('A1a: trả {} hoặc scenes rỗng → hỏi lại rồi lỗi; validate lọc hết cảnh → lỗi', async () => {
  for (const bad of ['{}', '{"error":"x"}', '{"scenes":[]}']) {
    let n = 0; const check = E.planCheck(true);
    await assert.rejects(askJSON('p', { shape: 'object', retries: 1, validate: check, run: async () => { n++; return { text: bad }; } }));
    assert.equal(n, 2); assert.equal(check.failed, true);
  }
  assert.doesNotThrow(() => E.planCheck(false)({ scenes: [] })); // chỉ sửa phụ đề / nhạc
  assert.throws(() => E.planCheck(false)({}));
  const plan = E.validate(raw([{ type: 'khong-co', t0: 1 }]), ctx({}));
  assert.throws(() => E.assertScenes(plan), /Timeline giữ nguyên.*khong-co/);
  assert.doesNotThrow(() => E.assertScenes(plan, false));
});

test('A1c: chữ ví dụ của catalog không lọt vào cảnh khi Claude không điền', () => {
  const plan = E.validate(raw([{ type: 'stat', t0: 1, params: { eyebrow: 'Thật' } }, { type: 'title_card', t0: 8 }]), ctx({}));
  const [s, card] = plan.scenes;
  assert.equal(s.eyebrow, 'Thật'); assert.deepEqual(s.items, []); assert.deepEqual(s.lines, []);
  assert.equal(s.pill.text, ' '); assert.equal(s.pill.icon, 'si:claude'); assert.equal(s.anim, 'pop');
  assert.equal(card.question, ' '); assert.equal(card.pill, false);
});

// engine/slate.js trong sandbox như build_quality.test.mjs
function slate(TL) {
  const sandbox = { TL, CDN: '', MODULES: {}, CAPTION_STYLES: {}, TEXT_STYLE: {}, E: new Proxy({}, { get: () => () => 1 }), prog: () => 1, clamp: v => v, esc: v => String(v), cidAttr: () => '', icon: () => '', SLW: () => 720, SLH: () => 1280 };
  vm.runInNewContext(read('engine/slate.js'), sandbox);
  return sandbox.MODULES;
}

test('A1b: thẻ kết rã nhóm dùng hook / tiêu đề dự án; không có thì không hiện chữ mẫu', () => {
  const texts = (hook, tl) => {
    const plan = { hook, scenes: [{ ...CARD, t0: 8, t1: 11, question: ' ', pill: false, _ai: true }] };
    E.explodePlan(plan, { width: 1080, height: 1920, duration: 12, ...tl });
    return plan.scenes.map(s => (Array.isArray(s.title) ? s.title.map(p => p.text).join('') : s.type === 'text' ? JSON.stringify(s) : '')).join(' ');
  };
  assert.match(texts('Chốt đơn', {}), /CHỐT/);
  assert.match(texts('', { title: 'Nhà đẹp' }), /NHÀ/);
  assert.match(texts('Hook AI', { title: 'Tên tôi đặt' }), /HOOK/);
  assert.doesNotMatch(texts('', {}), /SKI|VIDEO/);
  for (const TL of [{ title: '' }, { scenes: [CARD] }]) assert.doesNotMatch(slate(TL).title_card({ t0: 0, t1: 3 }, 2, 2).front, /SKI|AI EDIT/);
});

function clientCtx({ TL, plan, job, api = {} }) {
  const calls = { api: [], toasts: [], undo: 0 }, stack = [], cards = [], resumers = {};
  const any = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : any()), apply: () => any(), set: () => true });
  const S = {
    TL, CAP: [], META: { dir: 'D:/a' }, addPanel() {}, changed() {}, toast: m => calls.toasts.push(m), esc: v => v, fmt: v => v, $: () => null, pushUndo: () => stack.push(`b${stack.length}`), undoMark: () => stack.at(-1) || null,
    saveNow: async () => true, closeModal() {}, modal() {},
    api: async (p, body) => { calls.api.push([p, body]); return p === '/api/ai/plan' ? JSON.parse(JSON.stringify(plan)) : api[p] || { ok: true }; },
    jobs: { resumable: (k, fn) => { resumers[k] = fn; }, track: o => { cards.push(o); return new Promise(() => {}); }, refuse() {} },
  };
  const sandbox = vm.createContext({ Studio: new Proxy(S, { get: (t, k) => (k in t ? t[k] : any()) }), TL, CAP: [], panel: '', document: any(), window: any(), console, setTimeout, addEventListener() {}, location: any(), localStorage: any(),
    $: any, undo: () => { calls.undo++; stack.pop(); } });
  vm.runInContext(read('studio/features/20_ai.js'), sandbox);
  return { S, calls, stack, cards, resume: () => resumers.ai(job).onDone(job) };
}
const PLAN = { pack: 'basic', caption_style: 'bold', hook: 'Hook mới', captions: [], scenes: [{ type: 'stat', t0: 1, t1: 2, _ai: true }], sfx: [], music: null };
const tl0 = extra => ({ duration: 12, pack: 'basic', caption_style: 'none', title: 'Tôi đặt', scenes: [], audio: { music: [], sfx: [] }, ...extra });

test("A2: pack 'keep' giữ kiểu phụ đề (kể cả none) và tiêu đề đã đặt, server = client", () => {
  const plan = E.validate(raw([{ type: 'stat', t0: 1 }]), ctx(tl0(), { pack: 'keep' }));
  assert.equal(plan.keep, true);
  const run = (extra, p) => {
    const server = tl0(extra), client = tl0(extra);
    E.applyPlan(server, [], structuredClone(p));
    clientCtx({ TL: client }).S.ai.applyPlan(structuredClone(p), { noUndo: true });
    assert.deepEqual([client.caption_style, client.title], [server.caption_style, server.title]);
    return [server.caption_style, server.title];
  };
  assert.deepEqual(run({}, { ...PLAN, keep: true }), ['none', 'Tôi đặt']);
  assert.deepEqual(run({ title: 'clip 01', _starter: { title_auto: true } }, { ...PLAN, keep: true }), ['none', 'Hook mới']);
  assert.deepEqual(run({}, PLAN), ['bold', 'Hook mới']);
});

test('A2: route lấy mục tiêu / giọng / mật độ / extra của phong cách khi client để trống; lựa chọn rõ thắng', async () => {
  const P = await import('../profile.mjs');
  const dir = fs.mkdtempSync(path.join(TMP, 'p-'));
  const call = async body => {
    let job;
    const route = (await import('../../studio/routes/20_ai.mjs')).default({
      SKILL: ROOT, project: { dir, tlFile: path.join(dir, 'timeline.json') }, P: r => path.join(dir, r), readProject: () => ({ timeline: {} }), body: async () => body, json() {},
      get job() { return job; }, run: async () => {}, startJob: (kind, fn) => { job = { kind }; fn(); return true; },
    });
    await route({ method: 'POST' }, {}, '/api/ai/edit');
    return { o: JSON.parse(fs.readFileSync(path.join(dir, '.studio/ai_opts.json'), 'utf8')), ui: job.ui };
  };
  const blank = { goal: '', tone: '', density: '', pack: 'keep' };
  assert.equal((await call({ ...blank, goal_hint: 'Bán hàng' })).o.goal, 'Bán hàng'); // phong cách chưa đổi: theo hướng dẫn đầu
  P.upsertProfile({ id: 'chung', goal: 'Khoá học', tone: 'Kịch tính', ai_density: 'day', extra: 'Xưng mình' });
  const a = await call({ ...blank, goal_hint: 'Bán hàng', extra: 'thêm', only: { caption: true }, after: 'sfx' });
  assert.deepEqual([a.o.goal, a.o.tone, a.o.density, a.o.extra], ['Khoá học', 'Kịch tính', 'day', 'Xưng mình thêm']);
  assert.deepEqual(a.ui, { only: { graphic: false, caption: true, music: false }, after: 'sfx', review: false });
  const b = await call({ goal: 'Review', tone: 'Vui nhộn', density: 'thua' });
  assert.deepEqual([b.o.goal, b.o.tone, b.o.density], ['Review', 'Vui nhộn', 'thua']);
});

test('A3a: tải lại trang giữa chừng áp đúng phần đã chọn; Hỏi Claude không tự áp; dự án khác không áp', async () => {
  const music = { ...PLAN, music: { t0: 0, t1: 12, mood: 'happy', _ai: true } };
  const only = clientCtx({ TL: tl0(), plan: music, job: { dir: 'D:/a', ui: { only: { caption: true }, after: '' } } });
  await only.resume();
  assert.deepEqual(only.S.TL.scenes, []); assert.deepEqual(only.S.TL.audio.music, []); assert.equal(only.S.TL.title, 'Tôi đặt');
  for (const job of [{ dir: 'D:/a', ui: { review: true } }, { dir: 'D:/khac', ui: {} }]) {
    const c = clientCtx({ TL: tl0(), plan: music, job });
    await c.resume();
    assert.deepEqual(c.S.TL.scenes, []); assert.equal(c.stack.length, 0);
  }
});

test('A3c: Hoàn tác trên thẻ kết quả chỉ chạy khi bước trên cùng đúng là bản AI', async () => {
  const c = clientCtx({ TL: tl0(), plan: PLAN, job: { dir: 'D:/a' } });
  const undoBtn = (await c.resume()).acts.find(a => a.label === 'Hoàn tác');
  c.S.pushUndo(); // người dùng sửa thêm
  assert.equal(undoBtn.on(), undefined); assert.equal(c.calls.undo, 0); assert.match(c.calls.toasts.at(-1), /sửa thêm/);
  c.stack.pop();
  assert.equal(undoBtn.on(), 'close'); assert.equal(c.calls.undo, 1);
});

test('A3b: server khởi động lại (null / job khác) thì thẻ lỗi và mở khoá; lỗi mạng thoáng qua vẫn thử lại', async () => {
  const run = async replies => {
    const any = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : any()), apply: () => any(), set: () => true });
    const S = { api: async () => { const r = replies.length > 1 ? replies.shift() : replies[0]; if (r instanceof Error) throw r; return r; }, toast() {} };
    const JobsCore = (await import('node:module')).createRequire(import.meta.url)('../../studio/features/05_jobs.core.js');
    const sandbox = vm.createContext({ window: { Studio: new Proxy(S, { get: (t, k) => (k in t ? t[k] : any()) }), JobsCore, addEventListener() {} }, document: any(), console, addEventListener() {}, localStorage: any(), MutationObserver: class { observe() {} },
      // nhịp hỏi job (700ms) phải giữ event loop (Node 22 huỷ test nếu mọi timer đều unref); timer khác thì không
      setTimeout: (fn, ms) => (ms === 700 ? setTimeout(fn, 0) : setTimeout(fn, 1e9).unref()), setInterval: () => 0, clearTimeout });
    vm.runInContext(read('studio/features/05_jobs.js'), sandbox);
    const r = await S.jobs.track({ kind: 'ai', title: 'AI', lock: true });
    return { r, locked: S.jobs.locked() };
  };
  const on = { state: 'running', started: 1 }, done = { state: 'done', started: 1 };
  for (const gone of [null, { state: 'done', started: 2 }]) {
    const { r, locked } = await run([on, gone]);
    assert.equal(r.ok, false); assert.match(r.job.step, /khởi động lại/); assert.equal(locked, false);
  }
  const blip = await run([on, new Error('mạng'), new Error('mạng'), new Error('mạng'), new Error('mạng'), null, null, on, done]);
  assert.equal(blip.r.ok, true);
});
