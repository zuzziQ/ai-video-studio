// S35 M242 / M243: bộ hình cơ bản của engine/shape.js (geomSVG, chuyển màu, nét đứt, đổ bóng) và lớp hình của element riêng (engine/celem.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { readSrc } from './_src.mjs';

const req = createRequire(import.meta.url);
const SH = req('../../engine/shape.js');
const CE = req('../../engine/celem.js');
const SNAP = JSON.parse(fs.readFileSync(new URL('./s35_shapes.snap.json', import.meta.url), 'utf8')); // chụp từ engine trước S35
const NEW = ['pill', 'triangle', 'polygon', 'star', 'arrow2', 'divider', 'frame', 'corners', 'marker', 'circle_mark', 'bubble', 'tag'];

test('cảnh cũ (rect/rounded/circle/line/arrow) ra chuỗi y hệt trước S35', () => {
  assert.equal(SNAP.svg.length, 60);
  for (const c of SNAP.svg) assert.equal(SH.shapeSVG(SH.shapeProps(c.s), c.w, c.h), c.svg, JSON.stringify(c.s) + ` ${c.w}x${c.h}`);
  globalThis.STAGE_WH = [720, 1280];
  for (const c of SNAP.scenes) assert.equal(SH.shape(c.s, c.t, c.lt).front, c.front, JSON.stringify(c.s));
  delete globalThis.STAGE_WH;
  // bộ khoá shapeProps của cảnh cũ không thêm trường mới
  assert.deepEqual(Object.keys(SH.shapeProps({ shape: 'rounded' })), ['kind', 'fill', 'stroke', 'sw', 'radius', 'opacity', 'anim']);
});

test('mọi loại mới ra SVG hợp lệ: có viewBox, không NaN / undefined, thẻ cân', () => {
  for (const k of SH.KINDS) for (const [w, h] of [[300, 200], [400, 64], [120, 120], [10, 6]]) for (const extra of [{}, { stroke_w: 12, stroke: '#000', dash: 'dash' }, { stroke_w: 4, dash: 'dot' }, { fill: { from: '#fff', to: '#000', angle: 45 } }]) {
    const svg = SH.shapeSVG(SH.shapeProps({ shape: k, ...extra }), w, h, 'gx');
    assert.match(svg, new RegExp(`^<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"`), k);
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/, `${k} ${w}x${h} ${JSON.stringify(extra)}`);
    assert.equal((svg.match(/</g) || []).length, (svg.match(/>/g) || []).length);
  }
  assert.ok(NEW.every(k => SH.KINDS.includes(k)) && SH.KINDS.slice(0, 5).join() === 'rect,rounded,circle,line,arrow');
  assert.match(SH.shapeSVG(SH.shapeProps({ shape: 'circle' }), 200, 100), /<ellipse cx="100" cy="50" rx="100" ry="50"/, 'tròn = elip theo hộp');
});

test('tham số hình: đa giác, sao, bong bóng, góc khung, marker, nét đứt', () => {
  const P = o => SH.shapeProps(o), n = svg => (svg.match(/points="([^"]+)"/)[1].split(' ').length);
  assert.equal(n(SH.shapeSVG(P({ shape: 'polygon', sides: 8 }), 100, 100)), 8);
  assert.equal(n(SH.shapeSVG(P({ shape: 'polygon', sides: 99 }), 100, 100)), 12, 'kẹp 3–12');
  assert.equal(n(SH.shapeSVG(P({ shape: 'star', points: 7 }), 100, 100)), 14);
  assert.equal(n(SH.shapeSVG(P({ shape: 'star', points: 1 }), 100, 100)), 8, 'tối thiểu 4 cánh');
  assert.equal(P({ shape: 'star', inner: 5 }).inner, .9);
  const bd = t => SH.shapeSVG(P({ shape: 'bubble', tail: t }), 300, 160);
  assert.notEqual(bd('left'), bd('right')); assert.notEqual(bd('bottom'), bd('right'));
  assert.equal(P({ shape: 'bubble', tail: 'up' }).tail, 'bottom');
  // S39 M258: đuôi trái / phải sâu theo cạnh ngắn (hộp 560×200 → 0,22·200 = 44 px), tail_at dời mũi đuôi
  const xy = svg => svg.match(/ d="([^"]+)"/)[1].match(/-?[\d.]+/g).map(Number).reduce((a, v, i, s) => (i % 2 ? a : [...a, [v, s[i + 1]]]), []);
  const L = xy(SH.shapeSVG(P({ shape: 'bubble', tail: 'left' }), 560, 200)), xs = [...new Set(L.map(p => p[0]))].sort((a, b) => a - b);
  assert.equal(xs[0], 0, 'mũi đuôi chạm mép trái'); assert.ok(Math.abs(xs[1] - 44) < 1, `thân bắt đầu ở x≈44, được ${xs[1]}`);
  const tipY = at => xy(SH.shapeSVG(P({ shape: 'bubble', tail: 'left', tail_at: at }), 560, 200)).find(p => p[0] === 0)[1];
  assert.ok(tipY(.2) < tipY(.8), 'tail_at lớn = đuôi thấp hơn'); assert.ok(Math.abs(tipY(.5) - 100) < 2, `giữa cạnh: ${tipY(.5)}`);
  const tipX = at => xy(SH.shapeSVG(P({ shape: 'bubble', tail: 'bottom', tail_at: at }), 400, 200)).reduce((m, p) => (p[1] > m[1] ? p : m))[0];
  assert.ok(Math.abs(tipX(.5) - 200) < 2 && tipX(.9) > tipX(.5), `đuôi dưới: ${tipX(.5)} ${tipX(.9)}`);
  assert.equal(P({ shape: 'bubble', tail_at: 3 }).tail_at, 1); assert.equal('tail_at' in P({ shape: 'bubble' }), false, 'không ghi khi không đặt');
  assert.equal(SH.shapeSVG(P({ shape: 'bubble', tail: 'left' }), 300, 160), bd('left'), 'không tail_at = như cũ');
  assert.equal((SH.shapeSVG(P({ shape: 'corners' }), 200, 120).match(/M/g) || []).length, 4, '4 góc');
  assert.equal(P({ shape: 'marker' }).opacity, .85); assert.equal(P({ shape: 'marker', opacity: 1 }).opacity, 1);
  assert.match(SH.shapeSVG(P({ shape: 'rect', stroke_w: 6, dash: 'dash' }), 100, 60), /stroke-dasharray="12 13.2"/);
  assert.match(SH.shapeSVG(P({ shape: 'line', dash: 'dot' }), 100, 30), /stroke-dasharray="0 16"/);
  assert.doesNotMatch(SH.shapeSVG(P({ shape: 'line', dash: 'solid' }), 100, 30), /dasharray/);
  assert.equal(SH.shapeSVG(P({ shape: 'circle_mark' }), 200, 100), SH.shapeSVG(P({ shape: 'circle_mark' }), 200, 100), 'vòng khoanh xác định');
  assert.match(SH.shapeSVG(P({ shape: 'frame', radius: 20 }), 200, 100), /fill="none"/);
});

test('chuyển màu: id duy nhất giữa hai cảnh, shadow là CSS drop-shadow không url()', () => {
  const g = { from: '#ff0000', to: '#0000ff', angle: 90 };
  const mk = cid => SH.shape({ type: 'shape', shape: 'star', cid, card: { x: 0, y: 0, w: 100, h: 100 }, fill: g, shadow: { x: 2, y: 6, blur: 12, color: '#000000' } }, 1, 1).front;
  const a = mk('s1'), b = mk('s1'), c = mk('s2'), id = h => h.match(/<linearGradient id="([^"]+)"/)[1];
  assert.notEqual(id(a), id(b), 'cùng cid vẫn khác id (bộ đếm)'); assert.notEqual(id(a), id(c));
  assert.match(a, new RegExp(`fill="url\\(#${id(a)}\\)"`));
  assert.match(a, /stop-color="#ff0000"/); assert.match(a, /filter:drop-shadow\(2px 6px 12px #000000\)/);
  assert.doesNotMatch(a, /filter:url/);
  const p = SH.shapeProps({ shape: 'rect', fill: { from: 'bad"', to: '#00f', angle: 900 } });
  assert.equal(p.grad.angle, 360); assert.match(p.grad.from, /^#/);
  assert.equal(SH.shapeProps({ shape: 'frame', fill: g }).fill, 'none');
});

const L = o => ({ v: 1, name: 't', w: 300, h: 200, layers: [{ x: 0, y: 0, w: 100, h: 80, ...o }] });
test('celem: lớp hình mới qua check(), chặn giá trị sai, vẽ bằng SHAPE.geomSVG', () => {
  const good = [{ k: 'ellipse', fill: '#fff' }, { k: 'tri', fill: { from: '#fff', to: '@primary', angle: 30 } }, { k: 'poly', sides: 6, fill: '@accent' }, { k: 'star', points: 12, inner: .85, fill: '#f00' },
    { k: 'arrow', stroke: '#fff', sw: 8, dash: true }, { k: 'arrow2', stroke: '#fff' }, { k: 'bubble', tail: 'left', r: 20, fill: '#fff', shadow: { x: 0, y: 4, blur: 8, color: '#000' } },
    { k: 'bracket', stroke: '#fff' }, { k: 'marker', fill: '#ff0', opacity: .8, rot: 3 }, { k: 'tag', fill: '#0f0' }];
  for (const l of good) {
    const r = CE.check(L(l)); assert.ok(r.ok, l.k + ' ' + r.errors);
    const html = CE.render({ spec: r.spec, card: { x: 0, y: 0, w: 300, h: 200 }, t0: 0, t1: 5 }, 1, 1, { brand: {}, stage: [720, 1280] }).front;
    assert.match(html, /<svg width="[\d.]+" height="[\d.]+" viewBox=/, l.k); assert.doesNotMatch(html, /NaN|undefined/, l.k);
  }
  // số ngoài khoảng bị kẹp (quy ước của cổng), giá trị lạ / sai loại / không phải số thì lỗi
  const clamp = (l, f) => CE.check(L(l)).spec.layers[0][f];
  assert.equal(clamp({ k: 'poly', sides: 2 }, 'sides'), 3); assert.equal(clamp({ k: 'poly', sides: 13 }, 'sides'), 12);
  assert.equal(clamp({ k: 'star', points: 3 }, 'points'), 4); assert.equal(clamp({ k: 'star', inner: .1 }, 'inner'), .2); assert.equal(clamp({ k: 'star', inner: 1 }, 'inner'), .9);
  const bad = [{ k: 'poly', sides: '6' }, { k: 'star', points: NaN }, { k: 'bubble', tail: 'up' }, { k: 'rect', sides: 6 }, { k: 'poly', points: 6 }, { k: 'tri', tail: 'left' },
    { k: 'star', sides: 5 }, { k: 'tri', fill: 'url(http://x)' }, { k: 'tag', stroke: 'red" onload="x' }, { k: 'blob' }, { k: 'ellipse', shadow: { x: 0, color: 'javascript:1' } }];
  for (const l of bad) assert.equal(CE.check(L(l)).ok, false, JSON.stringify(l));
  // hai lớp chuyển màu trong một element: id khác nhau
  const g = { from: '#f00', to: '#00f', angle: 0 }, r = CE.check({ v: 1, name: 't', w: 300, h: 200, layers: [{ k: 'ellipse', x: 0, y: 0, w: 90, h: 90, fill: g }, { k: 'tri', x: 100, y: 0, w: 90, h: 90, fill: g }] });
  const html = CE.render({ spec: r.spec, card: { x: 0, y: 0, w: 300, h: 200 } }, 1, 1, { brand: {}, stage: [720, 1280] }).front, ids = [...html.matchAll(/<linearGradient id="([^"]+)"/g)].map(m => m[1]);
  assert.equal(ids.length, 2); assert.notEqual(ids[0], ids[1]);
});

test('nối: prompt element liệt kê lớp mới, Studio có 4 nhóm + preset + nút chụp khung', () => {
  const rd = f => readSrc(new URL('../../' + f, import.meta.url));
  const mk = rd('scripts/elem_make.mjs');
  for (const k of ['ellipse', 'tri', 'poly', 'star', 'arrow2', 'bubble', 'bracket', 'marker', 'tag']) assert.ok(mk.includes(`"k":"${k}"`), k);
  assert.match(mk, /không xấp xỉ bằng hộp/);
  const f = rd('studio/features/64_shapes.js');
  for (const t of ['Cơ bản', 'Đường & mũi tên', 'Khung & nhấn', 'Nhãn & bong bóng', 'Chuyển màu', 'Đổ bóng', 'Số cạnh', 'Độ lõm']) assert.ok(f.includes(t), t);
  assert.match(f, /S\.SHAPE_KINDS = KINDS/);
  assert.match(rd('studio/features/72_celem.js'), /data-ce="shotref"[^>]*>[\s\S]*Chụp khung đang xem/);
  const html = rd('engine/index.html');
  assert.ok(html.indexOf('src="shape.js"') < html.indexOf('src="celem.js"'));
});
