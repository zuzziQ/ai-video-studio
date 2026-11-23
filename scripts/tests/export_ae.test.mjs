// S40 M260: xuất gói After Effects — ánh xạ timeline → layer (export_ae_map.mjs) và build.jsx chạy trong vm với AE giả.
// Không mở Chrome / ffmpeg: phần bake và chép file của scripts/export_ae.mjs nghiệm thu trên máy.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { mapTimeline, parseColor, cssMatrix, svgToGroups, pathToShapes, fontOf, toSrt, bakeReason, capStyle } from '../export_ae_map.mjs';
import { buildJsx, asciiLiteral } from '../export_ae_jsx.mjs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const SHAPE = require('../../engine/shape.js');

// ---------- AE giả: ghi lại comp, layer, thuộc tính, keyframe ----------
function fakeAE() {
  const log = { comps: [], imports: [], errors: [] };
  const prop = name => {
    const p = {
      name, value: null, keys: null, children: {}, added: [],
      property(n) { if (!this.children[n]) this.children[n] = n === 'ADBE Text Document' ? textDoc() : prop(n); return this.children[n]; },
      addProperty(n) { const c = prop(n); this.added.push(c); if (!this.children[n]) this.children[n] = c; return c; },
      setValue(v) { if (v === undefined || (typeof v === 'number' && !Number.isFinite(v))) throw new Error(`${name}: giá trị lỗi ${v}`); this.value = v; },
      setValuesAtTimes(t, v) {
        if (!Array.isArray(t) || t.length !== v.length) throw new Error(`${name}: số mốc ≠ số giá trị`);
        for (let i = 1; i < t.length; i++) if (!(t[i] > t[i - 1])) throw new Error(`${name}: mốc không tăng ${t[i - 1]} → ${t[i]}`);
        if (v.some(x => (Array.isArray(x) ? x.some(y => !Number.isFinite(y)) : !Number.isFinite(x)))) throw new Error(`${name}: giá trị không phải số`);
        this.keys = { t, v };
      },
    };
    return p;
  };
  const textDoc = () => { const p = prop('ADBE Text Document'); p.value = { resetCharStyle() {}, resetParagraphStyle() {} }; return p; };
  const mkLayer = (kind, extra = {}) => {
    const L = prop('layer');
    Object.assign(L, { kind, startTime: 0, inPoint: 0, outPoint: 0, stretch: 100, audioEnabled: true, ...extra, sourceRectAtTime: () => ({ left: -50, top: -30, width: 100, height: 40 }) });
    return L;
  };
  const mkComp = (name, w, h, pa, dur, fps) => {
    if (![w, h].every(Number.isInteger) || w < 4 || h < 4) throw new Error(`addComp cỡ lỗi ${w}x${h}`);
    if (!(dur > 0) || !(fps > 0)) throw new Error(`addComp thời lượng lỗi ${dur}`);
    const c = { name, w, h, dur, fps, list: [], parentFolder: null, openInViewer() { c.opened = true; } };
    c.layers = {
      add(item) { if (!item) throw new Error('add(null)'); const L = mkLayer(item.isComp ? 'comp' : item.audioOnly ? 'audio' : 'footage', { source: item }); c.list.unshift(L); return L; },
      addText(t) { const L = mkLayer('text', { text: t }); c.list.unshift(L); return L; },
      addBoxText(sz, t) { if (!(sz[0] > 0 && sz[1] > 0)) throw new Error('addBoxText cỡ lỗi'); const L = mkLayer('boxtext', { text: t, box: sz }); c.list.unshift(L); return L; },
      addShape() { const L = mkLayer('shape'); c.list.unshift(L); return L; },
    };
    c.isComp = true; c.width = w; c.height = h;
    log.comps.push(c);
    return c;
  };
  class File { constructor(p) { this.path = p; this.fsName = p; this.exists = true; } get parent() { return { fsName: this.path.replace(/[\\/][^\\/]*$/, '') }; } }
  class ImportOptions { constructor(f) { this.file = f; this.sequence = false; } }
  class Shape { constructor() { this.vertices = []; this.inTangents = []; this.outTangents = []; this.closed = false; } }
  const app = {
    project: {
      items: { addFolder: n => ({ name: n }), addComp: mkComp },
      importFile: io => { log.imports.push(io.file.path); return { width: 1080, height: 1920, mainSource: {}, audioOnly: /\.(mp3|wav|flac|m4a)$/.test(io.file.path), parentFolder: null }; },
    },
    beginUndoGroup() {}, endUndoGroup() {},
  };
  const ctx = { app, File, ImportOptions, Shape, ParagraphJustification: { LEFT_JUSTIFY: 1, CENTER_JUSTIFY: 2, RIGHT_JUSTIFY: 3 }, $: { fileName: 'C:/goi/build.jsx' }, alert() {}, Math, RESULT: null };
  return { ctx, log };
}
const runJsx = src => { const ae = fakeAE(); vm.createContext(ae.ctx); vm.runInContext(src, ae.ctx); return { ...ae, result: ae.ctx.RESULT }; };

// ---------- timeline giả: chữ, hình, element riêng, nhóm, ảnh, icon (baked), phụ đề, âm thanh ----------
const TL = () => ({
  width: 1080, height: 1920, fps: 30, duration: 10,
  brand: { primary: '#031698', accent: '#E82229', light: '#FFFFFF', disp: '"Montserrat", sans-serif', font: '"Be Vietnam Pro", sans-serif', logo: 'media/logo.png' },
  clips: [{ src: { seq: 'work/frames/%05d.jpg', fps: 30, count: 300 }, audio: 'work/aroll.mp4', in: 0, out: 10 }],
  caption_style: 'tiktok',
  scenes: [
    { type: 'text', t0: 1, t1: 3, lines: [{ t: 1, text: 'Xin chào', x: 360, y: 400, size: 60, style: 'ink', anim: 'pop' }, { t: 1.2, text: 'dòng hai', x: 100, y: 500, align: 'left', italic: false, weight: 700, anim: 'slide_l' }] },
    { type: 'shape', t0: 2, t1: 5, shape: 'star', card: { x: 100, y: 100, w: 200, h: 200 }, fill: '@accent', anim: 'pop' },
    { type: 'shape', t0: 2, t1: 5, shape: 'line', card: { x: 300, y: 600, w: 100, h: 6 }, stroke: '#D9534A', stroke_w: 2.5, anim: 'wipe', rot: -4 },
    { type: 'celem', t0: 4, t1: 6, grp: 'g1', grp_name: 'Giá', card: { x: 0, y: 500, w: 720, h: 300 }, text: 'Giá 2 tỷ',
      spec: { v: 1, name: 'Thẻ giá', w: 720, h: 300, in: 'fade', layers: [
        { k: 'rect', x: 0, y: 0, w: 720, h: 300, fill: { from: 'rgba(2,11,76,0)', to: 'rgba(2,11,76,0.72)', angle: 180 } },
        { k: 'pill', x: 40, y: 40, w: 200, h: 60, fill: '@primary', in: 'pop', delay: .1 },
        { k: 'text', x: 40, y: 120, w: 640, h: 100, text: '{text}', size: 48, color: '@light', font: '@disp', weight: 800, in: 'slide_u' },
        { k: 'star', x: 600, y: 20, w: 80, h: 80, fill: '#FFD84A' },
        { k: 'image', x: 560, y: 200, w: 80, h: 80, src: '@logo' },
      ] } },
    { type: 'icon', t0: 4, t1: 6, grp: 'g1', icon: 're:pin', x: 100, y: 868, size: 26 },
    { type: 'photo', t0: 6, t1: 9, mode: 'card', src: 'media/a.jpg', card: { x: 300, y: 487, w: 120, h: 120, r: 60 }, border_w: 0, shadow: false },
    { type: 'photo', t0: 0, t1: 2, mode: 'full', src: 'media/b.jpg', kb: .1 },
    { type: 'shape', t0: 0, t1: 1, hidden: true },
  ],
  audio: { music: [{ t0: 0, t1: 10, mood: 'tech', gain: -20, fade_out: 1 }], sfx: [{ t: 2, name: 'pop', gain: -10 }], mix: 'work/mix.wav', duck: { on: true } },
});
const CAPS = [{ t0: .5, t1: 2, words: [{ w: 'xin' }, { w: 'chào' }] }, { t0: 3.2, t1: 4, words: [{ w: 'cuối' }] }];
const ENV = {
  exists: p => /^(work|media|\/lib)\//.test(p), seqExists: () => true, hasVideo: p => /\.mp4$/.test(p),
  probe: p => (/tech/.test(p) ? { dur: 4 } : /pop/.test(p) ? { dur: .5 } : { w: 1080, h: 1920, dur: 10 }), findLib: (k, n) => `/lib/${k}/${n}.mp3`,
};
const CSS = '#cap { position: absolute; top: 636px; font-weight: 600; font-size: 30px; }\n#cap.tiktok { top: 1010px; left: 40px; right: 40px; font-family: var(--disp); font-weight: 800; font-size: 40px; text-transform: none; }';
const map = () => mapTimeline(TL(), { captions: CAPS, css: CSS, env: ENV, name: 'Thử' });
const flat = d => d.comps.flatMap(c => c.layers.map(L => ({ ...L, comp: c.id })));

test('màu, transform CSS, font, SVG → đường AE', () => {
  assert.deepEqual(parseColor('#fff'), { c: [1, 1, 1], a: 1 });
  assert.deepEqual(parseColor('rgba(2,11,76,0.72)'), { c: [.008, .043, .298], a: .72 });
  assert.equal(parseColor('var(--x)'), null);
  const m = cssMatrix('translate(-50%,10px) scale(2) rotate(90deg)', 100, 40);
  assert.deepEqual(m.map(v => Math.round(v * 1000) / 1000), [0, 2, -2, 0, -50, 10]);
  assert.deepEqual(fontOf('var(--disp)', 900, true), { family: 'Montserrat', ps: 'Montserrat-BlackItalic', weight: 900, italic: true });
  assert.equal(fontOf('"Be Vietnam Pro", sans-serif', 400, false).ps, 'BeVietnamPro-Regular');
  const star = svgToGroups(SHAPE.geomSVG('star', 200, 200, { fill: '#fff', points: 5 }), 200, 200, 1.5);
  assert.equal(star.length, 1);
  assert.equal(star[0].paths[0].v.length, 10);
  assert.ok(star[0].paths[0].closed);
  // bong bóng: Q → cubic, đường kín, tiếp tuyến khác 0
  const bub = pathToShapes('M10 0L90 0Q100 0 100 10L100 90Q100 100 90 100L10 100Z');
  assert.equal(bub.length, 1);
  assert.ok(bub[0].closed);
  assert.ok(bub[0].o.some(q => q[0] || q[1]));
  const tag = svgToGroups(SHAPE.geomSVG('tag', 200, 80, { fill: '#fff' }), 200, 80);
  assert.ok(tag[0].evenodd && tag[0].paths.length === 2, 'nhãn tag: thân + lỗ tròn even-odd');
});

test('ánh xạ: chữ, hình, element riêng, nhóm, ảnh, baked', () => {
  const d = map(), all = flat(d), main = d.comps[0];
  assert.equal(d.k, 1.5);
  assert.deepEqual(d.design, [720, 1280]);
  // chữ: font, cỡ nhân k, viền kiểu ink, căn trái dời nửa bề rộng
  const t1 = all.find(L => L.type === 'text' && L.text === 'Xin chào');
  assert.equal(t1.font.ps, 'Montserrat-BlackItalic');
  assert.equal(t1.size, 90);
  assert.ok(t1.stroke && t1.stroke.w === 9);
  assert.equal(t1.in, 1);
  assert.ok(t1.anim.s.t && t1.anim.s.v[0][0] < 100, 'pop: scale có keyframe, bắt đầu nhỏ');
  assert.ok(t1.anim.o.t && t1.anim.o.v[0] < 1, 'phong bì + pop: mờ lúc vào');
  const t2 = all.find(L => L.text === 'dòng hai');
  assert.equal(t2.alignOff, .5);
  assert.equal(t2.font.ps, 'Montserrat-Bold');
  // hình: màu thương hiệu, pop; đường wipe có kênh lộ và xoay
  const star = all.find(L => L.name.includes('Hình star'));
  assert.deepEqual(star.groups[0].fill.c, parseColor('#E82229').c);
  const line = all.find(L => L.name.includes('Hình line'));
  assert.ok(line.anim.rev?.t, 'wipe → kênh lộ');
  assert.equal(line.anim.r, -4);
  // nhóm grp = pre-comp chứa element riêng (pre-comp cỡ hộp) + icon baked
  const grp = main.layers.find(L => L.group === 'g1');
  assert.ok(grp && grp.type === 'comp' && grp.start === 4);
  const gc = d.comps.find(c => c.id === grp.comp);
  assert.deepEqual(gc.layers.map(L => L.type), ['baked', 'comp']);
  assert.equal(gc.layers[1].in, 0, 'giờ trong nhóm tính từ đầu nhóm');
  const cel = d.comps.find(c => c.id === gc.layers[1].comp);
  assert.deepEqual([cel.w, cel.h], [1080, 450]);
  assert.deepEqual(cel.layers.map(L => L.type), ['footage', 'shape', 'text', 'shape', 'shape']);
  assert.equal(cel.layers[2].text, 'Giá 2 tỷ');
  assert.ok(cel.layers[4].fx.some(f => f.type === 'ramp') && cel.layers[4].fx.some(f => f.type === 'wipe'), 'chuyển màu alpha → ramp + wipe');
  // ảnh thẻ = pre-comp có mặt nạ bo góc; ảnh toàn khung có Ken Burns
  const card = main.layers.find(L => L.name.includes('Thẻ ảnh'));
  assert.deepEqual(card.mask, { w: 180, h: 180, r: 90 });
  const full = main.layers.find(L => L.name === '#7 Ảnh');
  assert.ok(full.anim.s.t && full.anim.s.v.at(-1)[0] > full.anim.s.v[0][0]);
  // baked: icon có lý do; cảnh ẩn bỏ qua
  assert.equal(d.bakes.length, 1);
  assert.match(d.bakes[0].reason, /icon/);
  assert.equal(bakeReason({ type: 'text', lines: [{ text: 'a', kf: [{ t: 0 }] }] }), 'keyframe dòng chữ');
  assert.ok(!d.manifest.some(x => x.name.startsWith('#9')));
});

test('ánh xạ: clip, phụ đề tránh cảnh chữ, âm thanh lặp và dB', () => {
  const d = map(), main = d.comps[0];
  const clip = main.layers.at(-1);
  assert.equal(clip.name, 'Clip 1');
  assert.deepEqual(clip.anim.s, [100, 100]);
  assert.equal(d.footage.find(f => f.id === clip.src).kind, 'seq');
  // phụ đề 0.5–2 bị cảnh chữ 1–3 cắt còn 0.5–1; phụ đề 3.2–4 nguyên
  const capc = d.comps.find(c => c.name === 'Phụ đề');
  assert.deepEqual(capc.layers.map(L => [L.in, L.out]).sort((a, b) => a[0] - b[0]), [[.5, 1], [3.2, 4]]);
  assert.equal(capc.layers[0].font.ps, 'Montserrat-ExtraBold');
  assert.equal(capStyle(CSS, 'tiktok', true).top, 1010);
  const au = main.audio;
  const music = au.filter(L => L.name.startsWith('Nhạc'));
  assert.equal(music.length, 3, 'nhạc 4 s lặp phủ 10 s');
  assert.deepEqual([music[0].db.v[0], music[0].db.v[1]], [-60, -20], 'fade vào tối thiểu 0.12 s như mix_audio.py');
  assert.equal(music.at(-1).db.v.at(-1), -60, 'fade_out cuối');
  assert.ok(au.some(L => L.name === 'Giọng clip 1'));
  assert.equal(au.find(L => L.name.startsWith('Bản mix')).enabled, false);
  assert.equal(d.manifest.find(x => x.name === 'Nhạc 1').mode, 'approx', 'duck → gần đúng');
  assert.equal(toSrt(CAPS), '1\n00:00:00,500 --> 00:00:02,000\nxin chào\n\n2\n00:00:03,200 --> 00:00:04,000\ncuối\n');
});

test('build.jsx: chỉ ASCII, ES3, chạy với AE giả ra đúng layer', () => {
  const d = map();
  d.bakes[0].file = 'assets/b1_icon.mov';
  const src = buildJsx(d, { quiet: true });
  assert.ok(!/[^\x00-\x7e]/.test(src), 'chỉ ASCII');
  assert.equal(asciiLiteral('Ạ'), '"\\u1ea0"');
  const code = src.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/\/\/.*$/gm, '');
  for (const bad of [/=>/, /\blet\s/, /\bconst\s/, /`/, /\.forEach\(/, /\.map\(/, /\.filter\(/, /JSON\./, /\.trim\(/, /\.\.\./]) assert.ok(!bad.test(code), `không ES3: ${bad}`);
  const { log, result } = runJsx(src);
  assert.deepEqual([...result.warn], []);
  assert.equal(log.comps.length, d.comps.length);
  const main = log.comps[0];
  assert.ok(main.opened);
  const kinds = c => c.list.map(L => L.kind);
  // AE: index 1 = trên cùng; comp chính: phụ đề, ảnh, thẻ ảnh, nhóm, hình, chữ…, clip; âm thanh thêm sau cùng (lên trên)
  const vis = main.list.slice(d.comps[0].audio.length);
  assert.equal(vis.at(-1).name, 'Clip 1');
  assert.equal(vis[0].name, 'Phụ đề');
  assert.equal(d.comps[0].audio.length, 6);
  const all = log.comps.flatMap(kinds);
  assert.equal(all.filter(k => k === 'text').length, 2);
  assert.equal(all.filter(k => k === 'boxtext').length, 3); // dòng chữ element riêng + 2 phụ đề
  assert.equal(all.filter(k => k === 'shape').length, 5);
  assert.equal(all.filter(k => k === 'comp').length, 4); // layer pre-comp: nhóm, element riêng, thẻ ảnh, phụ đề
  // keyframe thật: chữ pop có scale nhiều mốc; nhạc có Audio Levels dB
  const t1 = log.comps.flatMap(c => c.list).find(L => L.name === '#1.1 Xin chào');
  const sc = t1.property('ADBE Transform Group').property('ADBE Scale').keys;
  assert.ok(sc.t.length > 2 && sc.v[0][0] < 100);
  const td = t1.property('ADBE Text Properties').property('ADBE Text Document').value;
  assert.equal(td.font, 'Montserrat-BlackItalic');
  assert.equal(td.fontSize, 90);
  const mu = main.list.find(L => L.name === 'Nh\u1ea1c 1');
  assert.deepEqual([...mu.property('ADBE Audio Group').property('ADBE Audio Levels').keys.v[1]], [-20, -20]);
  const ref = main.list.find(L => /^B\u1ea3n mix/.test(L.name));
  assert.equal(ref.audioEnabled, false);
  // hình sao: một nhóm vector có path + fill; footage nhập từ assets/ cạnh build.jsx
  const star = log.comps.flatMap(c => c.list).find(L => /star/.test(L.name));
  const g = star.property('ADBE Root Vectors Group').added[0].property('ADBE Vectors Group');
  assert.deepEqual(g.added.map(p => p.name), ['ADBE Vector Shape - Group', 'ADBE Vector Graphic - Fill']);
  assert.ok(log.imports.every(p => p.startsWith('C:/goi/assets/')));
  assert.ok(log.imports.includes('C:/goi/assets/b1_icon.mov'));
});

test('dự án mẫu sample/clip-mau: chỉ clip + phụ đề + nhạc, build.jsx chạy sạch', async () => {
  const fs = await import('node:fs'), path = await import('node:path');
  const dir = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '../../sample/clip-mau');
  const tl = JSON.parse(fs.readFileSync(path.join(dir, 'timeline.json'), 'utf8'));
  const caps = JSON.parse(fs.readFileSync(path.join(dir, tl.captions), 'utf8'));
  const d = mapTimeline(tl, { captions: caps, env: { ...ENV, seqExists: () => false } });
  assert.equal(d.bakes.length, 0);
  assert.equal(d.manifest.find(x => x.name === 'Clip 1').mode, 'native');
  assert.match(d.manifest.find(x => x.name === 'Clip 1').note, /clip\.audio/);
  const { result } = runJsx(buildJsx(d, { quiet: true }));
  assert.deepEqual([...result.warn], []);
});
