// S35 M239–M241: panel Graphic (nhóm chức năng của khối gói), tên kiểu phụ đề theo dáng, danh mục Sticker
// (studio/features/91_fxcat.core.js). Nạp engine thật vào vm để lấy PACKS và CAPTION_STYLES, không DOM.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import vm from 'node:vm';
import { readSrc } from './_src.mjs';

const req = createRequire(import.meta.url);
const C = req('../../studio/features/91_fxcat.core.js');
const root = new URL('../../engine/', import.meta.url);

function loadEngine() {
  const html = fs.readFileSync(new URL('index.html', root), 'utf8');
  const srcs = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1])
    .filter(s => /^(fx_registry|registry|fluent_index|modules|broll|vertical|slate|shape|celem|icon|packs\/|hf\/catalog|hf\/vi|fit|hf_seek|hf\.js)/.test(s));
  const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : noop), apply: () => noop, construct: () => noop });
  const win = { document: noop, navigator: { userAgent: '' }, console, location: { search: '', protocol: 'http:' } };
  win.window = win;
  const ctx = vm.createContext(win);
  for (const s of srcs) vm.runInContext(fs.readFileSync(new URL(s, root), 'utf8'), ctx, { filename: s });
  return { PACKS: vm.runInContext('PACKS', ctx), CS: ctx.CAPTION_STYLES };
}
const E = loadEngine();
const pk = id => E.PACKS.find(p => p.id === id);
const of = (packId, type) => C.catOf(pk(packId) || { id: packId }, { type, label: '' });

test('M239: có 13 nhóm, id không trùng, mỗi nhóm có tên và icon', () => {
  assert.equal(C.CATS.length, 13);
  assert.equal(new Set(C.CATS.map(c => c.id)).size, 13);
  for (const c of C.CATS) assert.ok(c.name && /^ti-/.test(c.icon), c.id);
});

test('M239: catOf — gói HyperFrames map thẳng, gói khác theo type', () => {
  assert.equal(of('hf_so', 'hf'), 'data');
  assert.equal(of('hf_sp', 'hf'), 'media');
  assert.equal(of('hf_tin', 'hf'), 'trust');
  assert.equal(of('hf_logo', 'hf'), 'title');
  assert.equal(of('hf_lt', 'hf'), 'name');
  assert.equal(of('hf_note', 'hf'), 'note');
  assert.equal(of('hf_ct', 'hf'), 'trans');
  assert.equal(of('hf_nen', 'hf'), 'bg');
  assert.equal(of('realestate', 're_price'), 'data');
  assert.equal(of('news', 'news_lowerthird'), 'name');
  assert.equal(of('cinema', 'cine_letterbox'), 'frame');
  assert.equal(of('luxury', 'luxury_dip'), 'trans');
  assert.equal(of('share', 'sh_quote'), 'quote');
  assert.equal(of('course', 'course_cta'), 'cta');
  assert.equal(of('glow', 'glow_scrim'), 'bg');
  assert.equal(of('neon', 'neon_emoji'), 'deco');
  assert.equal(of('x', 'khong_khop_gi'), 'deco');
  assert.equal(C.catOf(pk('slate'), { type: '???', label: 'Bảng số liệu stat' }), 'data'); // không khớp type → thử label
});

test('M239: mọi khối của mọi gói vào đúng một nhóm có thật, không nhóm nào quá ~35%', () => {
  const ids = new Set(C.CATS.map(c => c.id)), n = {};
  let total = 0;
  for (const p of E.PACKS) for (const it of p.items) { const c = C.catOf(p, it); assert.ok(ids.has(c), `${p.id}/${it.type}`); n[c] = (n[c] || 0) + 1; total++; }
  assert.ok(total >= 500, 'engine nạp đủ khối: ' + total);
  for (const c of C.CATS) { assert.ok(n[c.id] > 0, 'nhóm trống: ' + c.id); assert.ok(n[c.id] / total <= .35, `${c.id} ${n[c.id]}/${total}`); }
});

test('M240: mọi id kiểu phụ đề có tên tiếng Việt theo dáng, nhóm hợp lệ, tên không trùng, không lộ id gói', () => {
  const groups = new Set(C.CAP_GROUPS.map(g => g.id));
  const ids = [...new Set(['slate', 'tiktok', ...Object.keys(E.CS)])].filter(c => c !== 'none');
  assert.ok(ids.length >= 41, 'số kiểu: ' + ids.length);
  const names = new Map();
  for (const id of ids) {
    assert.ok(C.CAPS[id], 'thiếu tên: ' + id);
    const g = C.capGroup(id), nm = C.capName(id);
    assert.ok(groups.has(g) && g !== 'use', `${id} nhóm ${g}`);
    assert.ok(nm && nm !== id && !/^[a-z_]+$/.test(nm), `${id} tên ${nm}`);
    assert.ok(!names.has(nm), `tên trùng: ${nm} (${names.get(nm)} / ${id})`);
    names.set(nm, id);
  }
  for (const id of Object.keys(C.CAPS)) assert.ok(ids.includes(id), 'tên cho id không có thật: ' + id);
  assert.equal(C.CAP_GROUPS[0].id, 'use');
  assert.equal(C.CAP_GROUPS.length, 6);
});

test('M241: 10 danh mục Sticker phủ đủ emoji của library.js, mỗi emoji đúng một danh mục', () => {
  const src = readSrc(new URL('../../studio/library.js', import.meta.url));
  const STICKERS = src.match(/const STICKERS = '([^']+)'/)[1].split(' ');
  assert.ok(STICKERS.length >= 106);
  assert.equal(C.STK_CATS.length, 10);
  const vs = s => s.replace(/️/g, '');
  const seen = new Map();
  for (const c of C.STK_CATS) for (const ch of c.list) { assert.ok(!seen.has(vs(ch)), 'trùng emoji ' + ch); seen.set(vs(ch), c.id); }
  for (const ch of STICKERS) assert.equal(seen.get(vs(ch)), C.stkCat(ch), ch);
  assert.deepEqual([...seen.keys()].sort(), STICKERS.map(vs).sort(), 'danh mục phủ đúng bộ emoji cũ, không thừa không thiếu');
});
