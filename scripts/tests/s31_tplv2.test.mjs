// S31 M219: mẫu bản 2 (v: 2, nhóm element) trong applyTemplate (engine/packs/core.js) và lệnh chuyển scripts/tpl_v2.mjs.
// Ca: nhóm dời cùng nhau trên video 15 / 60 / 120 s, đổi hướng giữ hình nhóm, mẫu bản 1 trùng từng byte với trước khi sửa,
// áp hai lần không chồng, đổi id nhóm, lệnh chuyển báo đúng scene đã rã / còn lại.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadApply, templates, outputs, sha, SNAP } from './s31_tplv2.lib.mjs';
import { convertTemplate, groupAudit } from '../tpl_v2.mjs';

const apply = loadApply();
const near = (a, b, e = 0.011) => assert.ok(Math.abs(a - b) <= e, `${a} ≉ ${b}`);
const plain = o => JSON.parse(JSON.stringify(o)); // vm trả object khác realm: deepEqual cần object thường
const run = (tpl, dur, [width, height] = [1080, 1920], scenes = []) =>
  plain(apply({ duration: dur, width, height, scenes: JSON.parse(JSON.stringify(scenes)) }, JSON.parse(JSON.stringify(tpl)), [], 'T'));
const own = tl => tl.scenes.filter(s => s._tpl);

// thẻ thông số: nền, tiêu đề vào sau 0,3 s, icon trễ 0,2 s, ra sớm hơn 0,5 s
const CARD = [
  { type: 'shape', grp: 'specs', grp_name: 'Thẻ', t0: 8, t1: 11, shape: 'rounded', card: { x: 100, y: 600, w: 520, h: 300 } },
  { type: 'text', grp: 'specs', t0: 8.3, t1: 11, lines: [{ text: 'Thông tin', t: 8.3, x: 360, y: 660, size: 40, w: 400 }] },
  { type: 'icon', grp: 'specs', t0: 8, t1: 10.5, icon: 're:area', x: 200, y: 780, size: 60, anim_delay: 0.2 },
];
const V2 = { id: 'x', v: 2, aspect: '9:16', base_dur: 20.2, use_recipe: false, scenes: [
  ...CARD,
  { type: 'shape', grp: 'intro', t0: 0.4, t1: 2.6, card: { x: 0, y: 0, w: 720, h: 200 } },
  { type: 'text', grp: 'intro', t0: 0.6, t1: 2.6, lines: [{ text: 'Mở', t: 0.6, x: 360, y: 100, size: 60 }] },
  { type: 'shape', grp: 'cta', t0: 17.4, t1: 20.2, card: { x: 60, y: 1000, w: 600, h: 160 } },
  { type: 'text', grp: 'cta', t0: 17.6, t1: 20.2, lines: [{ text: 'Gọi ngay', t: 17.6, x: 360, y: 1080, size: 50 }] },
  { type: 'top_title', t0: 5, t1: 7 },
] };

test('mẫu bản 1 cho ra timeline trùng từng byte với trước khi sửa (ảnh chụp fixtures/s31_tplv1.json)', () => {
  const snap = JSON.parse(fs.readFileSync(SNAP, 'utf8'));
  let n = 0, v1 = 0;
  for (const { f, raw } of templates()) {
    if (snap[f] && JSON.parse(raw).v !== 2) v1++;
    const s = snap[f]; if (!s || s.tpl !== sha(raw)) continue; // mẫu đã đổi (đã chuyển sang bản 2) thì bỏ
    assert.equal(sha(outputs(apply, raw)), s.out, f); n++;
  }
  // M220–M222 chuyển dần mẫu sang bản 2: so mọi mẫu còn bản 1 (không sót mẫu bản 1 nào bị sửa ngoài ý muốn)
  assert.ok(n >= v1 && v1 >= 1, `chỉ so được ${n} / ${v1} mẫu bản 1`);
});

for (const dur of [15, 60, 120]) {
  test(`nhóm dời cùng nhau trên video ${dur} s: một độ lệch, một hệ số, anim_delay giữ`, () => {
    const out = own(run(V2, dur)), [bg, ti, ic] = out, k = dur / 20.2;
    for (const s of out) { assert.ok(s.t0 >= 0 && s.t1 <= dur && s.t1 > s.t0, JSON.stringify(s)); }
    assert.equal(ic.anim_delay, 0.2);
    // cả nhóm cùng điểm bắt đầu như scene đơn theo luật cũ (giữa video nhân k), độ dài giãn tối đa 25 %
    near(bg.t0, Math.round(8 * k * 100) / 100);
    const f = (bg.t1 - bg.t0) / 3;
    assert.ok(f <= 1.25 + 1e-9, 'giãn quá 25 %');
    // khoảng cách giữa các phần: giữ nguyên khi video dài hơn, co cùng hệ số khi ngắn hơn
    const g = Math.min(1, f);
    near(ti.t0 - bg.t0, 0.3 * g);
    near(ti.lines[0].t, ti.t0);
    near(bg.t1 - ic.t1, 0.5 * f);
    near(ti.t1, bg.t1);
    // intro giữ, CTA neo cuối, cả nhóm
    const [i0, i1, c0, c1] = out.slice(3, 7);
    assert.equal(i0.t0, 0.4); near(i1.t0 - i0.t0, 0.2 * Math.min(1, (i0.t1 - i0.t0) / 2.2));
    near(c0.t0, 17.4 + dur - 20.2); near(c1.t0 - c0.t0, 0.2 * Math.min(1, (c0.t1 - c0.t0) / 2.8)); assert.equal(c1.t1, c0.t1);
    assert.deepEqual(groupAudit(V2, run(V2, dur), dur), []);
  });
}

test('scene không nhóm trong mẫu bản 2 đặt lại như bản 1', () => {
  const v1 = { ...V2, v: undefined, scenes: [V2.scenes.at(-1)] };
  assert.deepEqual(own(run(V2, 60)).at(-1), own(run(v1, 60))[0]);
});

test('đổi hướng 16:9 → 9:16 theo hộp bao của nhóm: dời cả nhóm, co cùng tỉ lệ, giữ hình', () => {
  const land = { id: 'l', v: 2, aspect: '16:9', base_dur: 20.2, use_recipe: false, scenes: [
    { type: 'shape', grp: 'a', t0: 5, t1: 8, card: { x: 700, y: 300, w: 900, h: 300, r: 20 } },
    { type: 'text', grp: 'a', t0: 5, t1: 8, lines: [{ text: 'Tiêu đề', t: 5, x: 1150, y: 360, size: 48, w: 800 }] },
    { type: 'icon', grp: 'a', t0: 5, t1: 8, icon: 're:bed', x: 760, y: 520, size: 60 },
    { type: 'rv_coupon', t0: 9, t1: 10, x: 900, y: 360 }] };
  const out = own(run(land, 20.2)), [bg, tx, ic] = out;
  const s = bg.card.w / 900;
  assert.ok(s < 1 && s > 0.5, 'co để vừa khung dọc');
  near(bg.card.h, 300 * s); near(bg.card.r, 20 * s); near(tx.lines[0].size, 48 * s); near(tx.lines[0].w, 800 * s); near(ic.size, 60 * s);
  // hình nhóm giữ: vị trí tương đối nhân cùng s
  near(tx.lines[0].x - bg.card.x, (1150 - 700) * s, 0.06); near(tx.lines[0].y - bg.card.y, (360 - 300) * s, 0.06);
  near(ic.x - bg.card.x, (760 - 700) * s, 0.06); near(ic.y - bg.card.y, (520 - 300) * s, 0.06);
  // về giữa khung ngang, nằm trong khung dọc, y theo tỉ lệ khung
  near(bg.card.x + bg.card.w / 2, 360, 0.06);
  assert.ok(bg.card.x >= 0 && bg.card.x + bg.card.w <= 720);
  near(bg.card.y + bg.card.h / 2, 450 * 1280 / 720, 0.06);
  // scene không nhóm theo luật cũ (bỏ x, y theo tỉ lệ)
  assert.equal(out[3].x, undefined); assert.equal(out[3].y, 640);
  // cùng hướng thì không đổi
  assert.deepEqual(own(run(land, 20.2, [1920, 1080]))[0].card, land.scenes[0].card);
});

test('áp hai lần không chồng, id nhóm đổi mới và không trùng nhóm của người dùng', () => {
  const mine = [{ type: 'text', grp: 'g1', t0: 1, t1: 2, lines: [{ text: 'a', t: 1 }] }, { type: 'shape', grp: 'g1', t0: 1, t1: 2 }];
  const solo = { ...V2, scenes: [...V2.scenes, { type: 'text', grp: 'le', t0: 3, t1: 4, lines: [{ text: 'lẻ', t: 3 }] }] };
  const a = run(solo, 30, undefined, mine), n = a.scenes.length, ids1 = own(a).map(s => s.grp);
  const b = plain(apply(a, JSON.parse(JSON.stringify(solo)), [], 'T'));
  assert.equal(b.scenes.length, n);
  assert.deepEqual(own(b).map(s => s.grp), ids1, 'áp lại cùng mẫu ra cùng id');
  assert.equal(b.scenes.length, mine.length + solo.scenes.length);
  const ids = own(b).map(s => s.grp).filter(Boolean);
  assert.ok(!ids.includes('g1') && !ids.includes('specs'));
  assert.equal(new Set(ids).size, 3);
  assert.equal(own(b).at(-1).grp, undefined, 'nhóm chỉ còn một phần thì bỏ');
  assert.deepEqual(b.scenes.slice(0, 2).map(s => s.grp), ['g1', 'g1']);
});

test('tpl_v2: rã scene có bộ chuyển, giữ scene chưa có, báo theo loại, đánh dấu phần đã rã', () => {
  const tpl = { id: 't', aspect: '9:16', base_dur: 20.2, brand: {}, scenes: [
    { type: 'top_title', t0: 0, t1: 2.5, text: 'TOP 5' },
    { type: 'top_item', t0: 3, t1: 6, rank: 1, name: 'Mục một', reason: 'Vì hay' },
    { type: 'top_item', t0: 7, t1: 10, rank: 2, name: 'Mục hai' },
    { type: 'top_recap', t0: 17, t1: 20.2 }] };
  const r = convertTemplate(tpl);
  assert.equal(r.exploded, 2);
  assert.deepEqual(r.left, { top_title: 1, top_recap: 1 });
  assert.equal(r.full, false);
  assert.equal(r.tpl.v, 2);
  assert.equal(r.tpl.scenes[0].type, 'top_title');
  assert.equal(r.tpl.scenes.at(-1).type, 'top_recap');
  const parts = r.tpl.scenes.filter(s => s.xpl);
  assert.ok(parts.length > 4 && parts.every(s => s.xpl === 'top_item' && s.grp));
  assert.equal(new Set(parts.map(s => s.grp)).size, 2);
  assert.ok(convertTemplate({ ...tpl, scenes: tpl.scenes.slice(1, 3) }).full);
  assert.equal(tpl.v, undefined, 'không sửa mẫu gốc');
  // rồi áp được: mọi nhóm dời cùng nhau
  for (const d of [15, 60]) assert.deepEqual(groupAudit(r.tpl, run(r.tpl, d), d), []);
});

test('groupAudit báo nhóm lệch thời gian giữa các phần', () => {
  const tl = run(V2, 60);
  own(tl)[1].t0 += 2; own(tl)[1].t1 += 2;
  const iss = groupAudit(V2, tl, 60);
  assert.equal(iss.length, 1);
  assert.match(iss[0].msg, /Thẻ/);
});

test('M222: không rã ra nhóm một phần; mega tách hàng theo <br>', () => {
  const r = convertTemplate({ id: 'x', aspect: '9:16', scenes: [
    { type: 'mega', t0: 0, t1: 2, text: 'HOT<br><em>TREND</em>', align: 'center', y: 16, size: 130 },
    { type: 'mega', t0: 3, t1: 4, text: '<em>-30%</em>', align: 'center', y: 18, size: 150 }] });
  const by = {};
  for (const s of r.tpl.scenes) if (s.grp) (by[s.grp] = by[s.grp] || []).push(s);
  for (const [g, a] of Object.entries(by)) assert.ok(a.length >= 2, `nhóm ${g} một phần`);
  assert.equal(r.tpl.scenes.filter(s => s.type === 'mega').length, 1, 'mega một chữ giữ module');
  const ys = r.tpl.scenes.filter(s => s.xpl === 'mega').map(s => s.lines[0].y);
  assert.equal(new Set(ys).size, 2, 'HOT và TREND hai hàng');
  for (const s of r.tpl.scenes.filter(s => s.xpl === 'mega')) assert.ok(s.lines[0].x >= 0, 'chữ trong khung');
});
