// S37: Claude copy element chính xác hơn + rã element riêng thành nhóm element chuẩn.
//   chép theo ảnh (brand_first mặc định tắt, prompt nền trong suốt / serif) · vòng tự sửa (refineRound, route) · ảnh giữ chỗ '@ph' · 20 lớp
//   · rã celem (engine/explode/celem.js): hình → shape, chữ → text, '@ph' → photo chưa có ảnh; explodeAll không tự rã celem.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import * as M from '../elem_make.mjs';
import { readSrc } from './_src.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const req = createRequire(import.meta.url);
const C = req('../../engine/celem.js'), XP = req('../../engine/explode.js'), G = req('../../studio/features/88_group.core.js');
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 1)]);
const durl = buf => `data:image/png;base64,${buf.toString('base64')}`;
// bảng VOTE NOW thu gọn: khung trong suốt viền xanh ngọc, tiêu đề serif, ảnh người tròn giữ chỗ, nút pill
const VOTE = () => ({ v: 1, name: 'Bảng VOTE NOW', w: 600, h: 640, in: 'fade', layers: [
  { k: 'round', x: 0, y: 0, w: 600, h: 640, r: 24, fill: 'transparent', stroke: '#19C3B1', sw: 4 },
  { k: 'text', x: 0, y: 28, w: 600, h: 70, text: 'Bảng xếp hạng', font: 'Playfair Display', size: 50, weight: 700, color: '#FFFFFF' },
  { k: 'image', src: '@ph', x: 44, y: 150, w: 80, h: 80, r: 40 },
  { k: 'text', x: 144, y: 160, w: 260, h: 60, text: '{text}', font: 'Be Vietnam Pro', size: 32, align: 'left', color: '#FFFFFF' },
  { k: 'pill', x: 210, y: 500, w: 340, h: 72, fill: '#19C3B1', in: 'pop', delay: 0.3 },
  { k: 'line', x: 60, y: 110, w: 480, h: 6, stroke: '#19C3B1', sw: 3 }] });

test('celem: tối đa 20 lớp (trước 12), ảnh giữ chỗ @ph vẽ khung xám có bo góc, src lạ vẫn bị chặn', () => {
  const L = n => Array.from({ length: n }, (_, i) => ({ k: 'rect', x: i, y: 0, w: 10, h: 10, fill: '#123456' }));
  assert.equal(C.MAX_LAYERS, 20);
  assert.ok(C.check({ v: 1, name: 'a', w: 100, h: 100, layers: L(20) }).ok);
  assert.ok(!C.check({ v: 1, name: 'a', w: 100, h: 100, layers: L(21) }).ok);
  assert.ok(!C.check({ v: 1, name: 'a', w: 100, h: 100, layers: [{ k: 'image', src: 'https://x/y.png' }] }).ok);
  const h = C.render({ spec: VOTE(), card: { x: 60, y: 300, w: 600, h: 640 } }, 1, 1, { brand: {} }).front;
  assert.match(h, /border-radius:40px;overflow:hidden;background:linear-gradient\(135deg,#2b2f3a,#555b6e\)/);
});

test('chép theo ảnh: brand_first mặc định tắt; prompt dặn nền trong suốt, serif, ảnh giữ chỗ, không ép màu thương hiệu', () => {
  const brand = { primary: '#E53935', accent: '#FFC107', font: 'Be Vietnam Pro' };
  const inp = M.checkMakeInput({ ask: 'giống ảnh', brand, refs: [durl(PNG)] });
  assert.equal(inp.brandFirst, false); assert.equal(inp.refine, true);
  const p = M.makePrompt({ ...inp, files: ['ref_1.png'] });
  assert.match(p, /"fill":"transparent"/); assert.match(p, /serif/); assert.match(p, /"src":"@ph"/); assert.match(p, /≤ 20 lớp/);
  assert.match(p, /KHÔNG dùng "@primary"/); assert.doesNotMatch(p, /Ưu tiên "@primary"/);
  assert.match(p, /phương án 1 chép SÁT ảnh/);
  // tick "Màu theo thương hiệu" (brand_first true) hoặc không có ảnh: như cũ, ưu tiên màu thương hiệu
  const bf = M.checkMakeInput({ ask: 'giống ảnh', brand, refs: [durl(PNG)], brand_first: true });
  assert.match(M.makePrompt({ ...bf, files: ['ref_1.png'] }), /Ưu tiên "@primary"/);
  assert.match(M.makePrompt(M.checkMakeInput({ ask: 'box giá', brand })), /Ưu tiên "@primary"/);
  assert.equal(M.checkMakeInput({ ask: 'x', refine: false }).refine, false);
});

test('refineRound: dựng thử ghi dung_N.png rồi hỏi lại; lỗi dựng / lỗi hỏi thì giữ bản đầu kèm cảnh báo; không ảnh thì bỏ qua', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-s37-'));
  try {
    const input = { ...M.checkMakeInput({ ask: 'giống ảnh', refs: [durl(PNG)] }), files: ['ref_1.png'] };
    const first = { variants: [{ name: 'A', text: 'Minh Anh', spec: C.check(VOTE()).spec }], warnings: [] };
    let prompt = '';
    const fixed = await M.refineRound(input, first, { dir, shoot: async v => v.map(() => PNG),
      ask: async p => { prompt = p; return { variants: [{ ...first.variants[0], name: 'B' }], warnings: [] }; } });
    assert.equal(fixed.refined, true); assert.equal(fixed.variants[0].name, 'B'); assert.equal(fixed.first[0].name, 'A');
    assert.ok(fs.existsSync(path.join(dir, 'dung_1.png'))); assert.match(prompt, /ref_1\.png/); assert.match(prompt, /dung_1\.png/);
    const bad = await M.refineRound(input, first, { dir, shoot: async () => { throw new Error('no chrome'); }, ask: async () => assert.fail() });
    assert.equal(bad.variants[0].name, 'A'); assert.match(bad.warnings[0], /dựng thử/);
    const bad2 = await M.refineRound(input, first, { dir, shoot: async v => v.map(() => PNG), ask: async () => { throw new Error('x'); } });
    assert.equal(bad2.variants[0].name, 'A'); assert.match(bad2.warnings[0], /giữ bản đầu/);
    assert.equal(await M.refineRound({ ...input, files: [] }, first, { dir, shoot: () => assert.fail(), ask: () => assert.fail() }), first);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('route: có ảnh thì hai lượt Claude — lượt hai thấy ref_1 và dung_1 trong cùng thư mục làm việc', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'avs-s37r-')), old = process.env.AVS_HOME;
  process.env.AVS_HOME = home;
  try {
    const calls = [];
    const { default: route } = await import('../../studio/routes/72_celem.mjs?s37');
    const h = route({ SKILL: ROOT, json: (res, o, c = 200) => { res.code = c; res.out = o; }, body: async r => r.body,
      celemShoot: async v => v.map(() => PNG),
      celemRun: async (p, o) => { calls.push({ files: fs.readdirSync(o.cwd).sort(), refine: /ảnh dựng thử/.test(p) }); return { text: JSON.stringify({ variants: [{ name: calls.length === 1 ? 'A' : 'B', spec: VOTE() }] }) }; } });
    const call = async (method, p, body) => { const res = {}; await h({ method, body }, res, p, new URL('http://x' + p)); return res; };
    assert.equal((await call('POST', '/api/elem/make', { ask: 'giống ảnh', refs: [durl(PNG)] })).out.ok, true);
    let st; for (let i = 0; i < 100; i++) { st = (await call('GET', '/api/elem/make')).out; if (st.state !== 'running') break; await new Promise(f => setTimeout(f, 20)); }
    assert.equal(st.state, 'done', st.error); assert.equal(st.refined, true); assert.equal(st.variants[0].name, 'B');
    assert.deepEqual(calls.map(c => c.refine), [false, true]);
    assert.deepEqual(calls[1].files, ['dung_1.png', 'ref_1.png']);
  } finally { if (old == null) delete process.env.AVS_HOME; else process.env.AVS_HOME = old; fs.rmSync(home, { recursive: true, force: true }); }
});

test('rã celem: mỗi lớp thành một element cùng nhóm, đúng toạ độ theo card, khung trong suốt giữ nền trong suốt', () => {
  const s = { type: 'celem', t0: 1, t1: 5, card: { x: 60, y: 300, w: 300, h: 320 }, spec: VOTE(), text: 'Minh Anh' };
  assert.ok(XP.has(s)); assert.ok(!XP.has({ ...s, grp: 'g9' }));
  assert.ok(!XP.has({ ...s, spec: { ...VOTE(), layers: VOTE().layers.slice(0, 1) } })); // 1 lớp: không rã (dev-memory 076)
  const r = XP.explode(s, { W: 720, H: 1280, brand: {}, grp: 'g1' });
  assert.ok(r.ok); assert.equal(r.elements.length, 6);
  assert.ok(r.elements.every(e => e.grp === 'g1' && e.grp_name === 'Bảng VOTE NOW' && e.t0 === 1 && e.t1 === 5));
  assert.deepEqual(r.missing, []); // S39 M256: rã không mất gì
  const [frame, title, ph, name, pill, line] = r.elements;
  // S39 M256 (C52): hình → element riêng 1 lớp (vẽ bằng engine/celem.js, y hệt), màu thành biến, pivot = khối gốc
  assert.equal(frame.type, 'celem'); assert.equal(frame.spec.layers.length, 1); assert.ok(C.check(frame.spec).ok);
  assert.deepEqual(frame.card, { x: 60, y: 300, w: 300, h: 320 }); assert.deepEqual(frame.spec.pivot, { x: 0, y: 0, w: VOTE().w, h: VOTE().h });
  assert.equal(frame.spec.vars.vien, '#19C3B1'); assert.equal(frame.spec.layers[0].stroke, '$vien');
  assert.equal(title.type, 'text'); const T = title.lines[0];
  assert.equal(T.text, 'Bảng xếp hạng'); assert.equal(T.font, "'Playfair Display',serif"); assert.equal(T.size, 25); assert.equal(T.x, 210); assert.equal(T.y, 331.5);
  assert.equal(name.lines[0].text, 'Minh Anh'); assert.equal(name.lines[0].align, 'left'); assert.equal(name.lines[0].x, 132);
  assert.equal(ph.type, 'photo'); assert.equal(ph.src, undefined); assert.equal(ph.card.r, 20);
  assert.equal(pill.type, 'celem'); assert.equal(pill.spec.layers[0].k, 'pill'); assert.equal(pill.spec.layers[0].in, 'pop'); assert.equal(pill.spec.layers[0].delay, 0.3);
  assert.equal(line.type, 'celem'); assert.equal(line.spec.layers[0].k, 'line'); assert.ok(line.spec.h >= 20 && C.check(line.spec).ok);
  // chữ có hoạt ảnh không diễn tả đúng bằng chữ chuẩn (trượt) → element riêng 1 lớp gắn '{text}', chữ ở s.text
  const sp2 = { v: 1, name: 'T', w: 400, h: 200, in: 'slide_l', out: 'fade', layers: [{ k: 'rect', fill: '#111' }, { k: 'text', text: 'SALE', ls: 4, shadow: { x: 2, y: 2, blur: 0, color: '#fff' } }] };
  const r2 = XP.explode({ type: 'celem', t0: 0, t1: 3, card: { x: 0, y: 0, w: 400, h: 200 }, spec: sp2 }, { W: 720, H: 1280, brand: {}, grp: 'g1' });
  assert.deepEqual(r2.missing, []); assert.equal(r2.elements[1].type, 'celem'); assert.equal(r2.elements[1].text, 'SALE'); assert.equal(r2.elements[1].spec.layers[0].text, '{text}');
  // chữ tĩnh / mờ dần → chữ chuẩn, giữ giãn chữ và bóng chữ
  const r3 = XP.explode({ type: 'celem', t0: 0, t1: 3, card: { x: 0, y: 0, w: 400, h: 200 }, spec: { ...sp2, in: 'fade' } }, { W: 720, H: 1280, brand: {}, grp: 'g1' });
  const L3 = r3.elements[1].lines[0]; assert.equal(L3.ls, 4); assert.deepEqual(L3.shadow, { x: 2, y: 2, blur: 0, color: '#fff' }); assert.equal(L3.anim, 'fade'); assert.deepEqual(L3.anim_out, { type: 'fade', dur: 0.4 });
  // không có ls → ghi ls 0 (textLine mặc định -.01em, celem 0): chữ rã ra không co lại so với element
  const r4 = XP.explode({ type: 'celem', t0: 0, t1: 3, card: { x: 0, y: 0, w: 400, h: 200 }, spec: { ...sp2, in: 'fade', layers: [sp2.layers[0], { k: 'text', text: 'SALE' }] } }, { W: 720, H: 1280, brand: {}, grp: 'g1' });
  assert.equal(r4.elements[1].lines[0].ls, 0);
  // đi qua remapGroups như nút Rã (89_explode.js): id nhóm mới, không trùng nhóm đang có
  const els = r.elements.map(e => ({ ...e })); G.remapGroups(els, [{ grp: 'g1' }]);
  assert.ok(els.every(e => e.grp && e.grp !== 'g1'));
});

test('explodeAll (mẫu, Claude sửa video) không tự rã celem; Studio nạp engine/celem.js trước bộ rã celem', () => {
  const s = { type: 'celem', t0: 0, t1: 3, card: { x: 0, y: 0, w: 300, h: 320 }, spec: VOTE(), _ai: true };
  const r = G.explodeAll([s], XP, { W: 720, H: 1280, brand: {} });
  assert.equal(r.n, 0); assert.equal(r.scenes[0], s);
  const html = readSrc(path.join(ROOT, 'studio/index.html'));
  assert.ok(html.indexOf('/engine/celem.js') > 0 && html.indexOf('/engine/celem.js') < html.indexOf('/engine/explode/celem.js'));
});
