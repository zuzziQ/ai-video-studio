// S41 M277: mép khúc cắt theo đoạn có tiếng (voiced), nói lại từ đầu trong chữ dài, hình tắt tiếng không lấy sau lời
// (studio/features/93_scriptcut.core.js). Số đo từ ORDER 3056 (16 video). Dữ liệu giả, không ffmpeg, không Claude.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const C = createRequire(import.meta.url)('../../studio/features/93_scriptcut.core.js');
const mk = rows => rows.map(([w, s, e]) => ({ w, s, e }));
const V = (id, words, dur = 30, voiced) => ({ id, name: id + '.mp4', dur, words, ...(voiced ? { voiced } : {}) });
const take = (text, v) => C.takesOf({ text }, v, null)[0];
const near = (a, b, d = 0.011) => assert.ok(Math.abs(a - b) <= d, `${a} ≉ ${b}`);

test('mép nới theo tiếng thật: lùi về đầu đoạn tiếng, tiến tới cuối đoạn tiếng (tiếng kéo dài sau chữ 0,35 s)', () => {
  const words = mk([['xin', 1.0, 1.3], ['chào', 1.4, 1.7], ['bạn', 1.8, 2.0]]);
  const t = take('xin chào bạn', V('v1', words, 30, [[0.8, 2.35]]));
  assert.equal(t.pieces.length, 1);
  near(t.pieces[0].in, 0.76); // đầu tiếng 0,8 − LEAD 0,04
  near(t.pieces[0].out, 2.41); // cuối tiếng 2,35 + TAIL 0,06 (cũ: 2,08, mất 0,3 s tiếng)
});

test('không có voiced: dự phòng PAD_IN 0,12 / PAD_OUT 0,30, chặn ở giữa hai chữ như cũ', () => {
  const words = mk([['ờ', 0.2, 0.4], ['xin', 1.0, 1.3], ['chào', 1.4, 1.7], ['bạn', 1.8, 2.0], ['nhé', 2.2, 2.4]]);
  const t = take('xin chào bạn', V('v1', words));
  near(t.pieces[0].in, 0.88); // 1,0 − 0,12 (giữa "ờ" và "xin" là 0,7)
  near(t.pieces[0].out, 2.1); // chặn giữa "bạn" và "nhé" = 2,1 < 2,0 + 0,3
  const t2 = take('xin chào bạn', V('v2', mk([['xin', 1.0, 1.3], ['chào', 1.4, 1.7], ['bạn', 1.8, 2.0]]), 30, []));
  near(t2.pieces[0].out, 2.3); // voiced rỗng = không có
});

test('không lấn tiếng chữ liền kề không thuộc khúc: dừng trước đầu tiếng của chữ đó', () => {
  const words = mk([['collagen', 1.0, 1.3], ['dưới', 1.4, 1.7], ['da', 1.8, 2.1], ['ờ', 2.3, 2.5]]);
  const t = take('collagen dưới da', V('v1', words, 30, [[0.9, 2.3], [2.35, 2.8]]));
  near(t.pieces[0].out, 2.32); // đầu tiếng "ờ" 2,35 − LIM 0,03 (nếu không chặn: 2,3 + 0,06 = 2,36)
});

test('hai khúc nới ra cách < 0,15 s thì gộp; cách xa thì giữ tách', () => {
  const words = mk([['xin', 1.0, 1.3], ['chào', 1.7, 2.0]]);
  const near2 = take('xin chào', V('v1', words, 30, [[0.9, 1.4], [1.6, 2.2]]));
  assert.equal(near2.pieces.length, 1, JSON.stringify(near2.pieces));
  const far = take('xin chào', V('v1', mk([['xin', 1.0, 1.3], ['chào', 2.5, 2.8]]), 30, [[0.9, 1.4], [2.4, 2.9]]));
  assert.equal(far.pieces.length, 2);
});

const LAM = mk([['Da', 6.64, 7.04], ['đang', 7.04, 7.24], ['căng', 7.24, 7.42], ['mướt', 7.42, 7.6], ['thế', 7.6, 7.7], ['này', 7.7, 7.92],
  ['uống', 7.92, 8.22], ['collagen', 8.22, 8.54], ['làm', 8.54, 12.24], ['gì', 12.24, 12.44], ['cho', 12.44, 12.64], ['tốn', 12.64, 12.84], ['tiền?', 12.84, 13.1]]);
const SENT = 'Da đang căng mướt thế này, uống Collagen làm gì cho tốn tiền?';

test('nói lại từ đầu bị whisper nuốt vào chữ dài (Duy1268): bỏ lần 1, khúc bắt đầu ở đầu lần nói lại', () => {
  const v = V('v1', LAM, 30, [[6.9, 8.7], [10.25, 13.2]]), t = take(SENT, v);
  assert.equal(t.pieces.length, 1, JSON.stringify(t.pieces));
  near(t.pieces[0].in, 10.21); // đầu tiếng lần nói lại 10,25 − LEAD
  assert.ok(t.s > 10, 'không còn nửa đầu lần 1 (6,56–8,62)');
  near(t.pieces[0].out, 13.26);
  assert.ok(/làm/.test(t.text), 'giữ chữ "làm"');
});

test('chữ dài không có lặng (tiếng liền): giữ hành vi M275, hai khúc; lặng ngắn < 0,5 s cũng vậy', () => {
  for (const vo of [[[6.6, 13.2]], [[6.6, 9.0], [9.3, 13.2]]]) {
    const t = take(SENT, V('v1', LAM, 30, vo));
    assert.equal(t.pieces.length, 2, JSON.stringify(t.pieces));
    assert.ok(t.pieces[1].in >= 11.6 && t.pieces[1].in <= 11.8, 'khúc sau bắt đầu gần cuối chữ "làm": ' + t.pieces[1].in);
  }
  const noVo = take(SENT, V('v1', LAM)); // không voiced = M275
  assert.equal(noVo.pieces.length, 2);
});

test('hình tắt tiếng không lấy phần sau khi diễn viên nói xong; mọi video bỏ EDGE cuối file', () => {
  const words = mk([['một', 0.72, 1.0], ['hai', 1.2, 1.5], ['ba', 8.2, 8.72]]);
  const duy = V('duy1270', words, 11, [[0.7, 8.9]]);
  assert.equal(C.usableEnd(duy), 9.4); // 8,9 + END_PAD 0,5
  for (const [, b] of C.freeSpans(duy, [])) assert.ok(b <= 9.4 + 0.001, 'span tới ' + b);
  const noWords = V('c0001', [], 11);
  assert.equal(C.usableEnd(noWords), 10.6); // dur − EDGE
  const fs = C.freeSpans(noWords, []);
  assert.deepEqual(fs, [[0.5, 10.6]]);
  const a = C.assemble({ frames: [], voice: null }, [duy, noWords]);
  assert.ok(a.fillers.every(f => f.out <= (f.vid === 'duy1270' ? 9.4 : 10.6) + 0.001), JSON.stringify(a.fillers));
  assert.ok(a.fillers.some(f => f.vid === 'c0001'));
});

test('kéo dài khúc hình cuối (ext) không vượt vùng dùng được', () => {
  const voice = V('v1263', mk(Array.from({ length: 12 }, (_, i) => ['w' + i, 1 + i * 0.5, 1.3 + i * 0.5])), 20, [[0.9, 7.0]]);
  const src = V('s1', mk([['a', 0.5, 0.8], ['b', 1.0, 1.3], ['c', 1.5, 1.8]]), 11, [[0.4, 1.9]]);
  const frame = { n: 1, refs: ['s1'], sents: [{ text: 'w0 w1 w2 w3 w4 w5 w6 w7 w8 w9 w10 w11' }] };
  const plan = C.planScript([frame], [voice, src], { voiceHint: '1263' });
  const a = C.assemble(plan, [voice, src]);
  const muted = a.clips.filter(c => c.mute);
  assert.ok(muted.length, 'có hình tắt tiếng');
  for (const c of muted.filter(c => !c.stretch)) assert.ok(c.out <= 2.4 + 0.001, `hình lấy tới ${c.out} (lời src hết 1,8, tiếng 1,9 + 0,5)`); // S41 M279: hết hình → khúc lặp đánh dấu stretch
  assert.ok(a.warn.some(w => /thiếu/.test(w)), 'thiếu hình thì cảnh báo, không kéo sang phần sau lời: ' + a.warn);
});

test('voicedFromDb: ngưỡng phân vị 10 % + 12 dB, gộp khe < 0,08 s, bỏ đoạn < 0,05 s', () => {
  const db = new Array(400).fill(-70);
  for (let i = 100; i < 200; i++) db[i] = -30; // 1,0–2,0 s
  for (let i = 140; i < 145; i++) db[i] = -70; // khe 0,05 s: gộp
  for (let i = 250; i < 253; i++) db[i] = -30; // 0,03 s: bỏ
  for (let i = 300; i < 320; i++) db[i] = -30; // 3,0–3,2 s
  assert.deepEqual(C.voicedFromDb(db, 0.01), [[1, 2], [3, 3.2]]);
  assert.deepEqual(C.voicedFromDb([], 0.01), []);
  assert.deepEqual(C.voicedFromDb(new Array(50).fill(-90), 0.01), []); // im lặng hoàn toàn: sàn −50 dB
});

test('nói lại GIỮA câu (dữ liệu khác ORDER 3056, nền ồn hơn): bỏ lần nói trước, ghi fixes, tự sửa', () => {
  // câu: "mình dùng kem này ba tuần da sáng hẳn lên"; nói tới "ba" rồi dừng, nói lại từ "kem" (whisper nuốt vào chữ "tuần" 5,2 s)
  const words = mk([['mình', 2.0, 2.3], ['dùng', 2.4, 2.7], ['kem', 2.8, 3.1], ['này', 3.2, 3.5], ['ba', 3.6, 3.9], ['tuần', 4.0, 9.2], ['da', 9.3, 9.6], ['sáng', 9.7, 10.0], ['hẳn', 10.1, 10.4], ['lên', 10.5, 10.9]]);
  const voiced = [[1.9, 4.2], [6.8, 11.0]]; // lặng 2,6 s trong chữ "tuần", tiếng sau 3,6 s ≥ 0,6 × tiếng trước
  const v = V('x9', words, 14, voiced), t = take('mình dùng kem này ba tuần da sáng hẳn lên', v);
  assert.equal(t.pieces.length, 1, JSON.stringify(t.pieces));
  assert.ok(t.pieces[0].in >= 6.7 && t.pieces[0].in <= 6.8, 'bắt đầu ở đầu lần nói lại ' + t.pieces[0].in);
  assert.ok(t.restart != null);
  const plan = C.planScript([{ n: 1, refs: ['x9'], sents: [{ text: 'mình dùng kem này ba tuần da sáng hẳn lên' }] }], [v]);
  const a = C.assemble(plan, [v]);
  assert.ok(a.fixes.some(f => f.kind === 'restart' && f.vid === 'x9'), JSON.stringify(a.fixes));
  assert.match(C.fixSummary(a.fixes), /^Tự sửa: 1 lần nói lại/);
  // lặng ngắn trong cùng chữ + tiếng sau ngắn: không coi là nói lại
  const v2 = V('x9', words, 14, [[1.9, 4.2], [4.5, 6.0], [6.8, 7.1], [9.0, 11.0]]);
  assert.equal(take('mình dùng kem này ba tuần da sáng hẳn lên', v2).restart, undefined);
});

test('1a: "20-25" trong kịch bản khớp lời nói "20 đến 25" (tách ở ký tự không phải chữ / số)', () => {
  assert.deepEqual(C.sentences('tuổi 20-25 120.000mg')[0].toks, ['tuoi', '20', '25', '120', '000', 'mg']);
  const v = V('v1', mk([['Từ', 1.0, 1.2], ['tuổi', 1.25, 1.5], ['20', 1.55, 1.8], ['đến', 1.85, 2.0], ['25', 2.05, 2.4], ['là', 2.45, 2.6], ['sụt', 2.65, 2.9], ['giảm', 2.95, 3.3]]));
  const t = take('Từ tuổi 20-25 là sụt giảm', v);
  assert.equal(t.pieces.length, 1);
  assert.ok(/20 đến 25/.test(t.text) && t.cov >= 0.99, t.text + ' ' + t.cov);
});

test('1b: cụm chèn ≥ 3 chữ chỉ bị cắt khi có bằng chứng nói vấp (lặng ≥ 0,3 s quanh cụm); diễn đạt khác thì giữ', () => {
  const sd = 'xin chào các bạn';
  const keep = take(sd, V('v1', mk([['xin', 1.0, 1.3], ['chào', 1.35, 1.6], ['thưa', 1.65, 1.9], ['quý', 1.95, 2.2], ['vị', 2.25, 2.5], ['các', 2.55, 2.8], ['bạn', 2.85, 3.1]]), 30, [[0.9, 3.2]]));
  assert.ok(/thưa quý vị/.test(keep.text), 'diễn giải khác chữ kịch bản: giữ ' + keep.text);
  const cut = take(sd, V('v1', mk([['xin', 1.0, 1.3], ['chào', 1.35, 1.6], ['thưa', 1.65, 1.9], ['quý', 1.95, 2.2], ['vị', 2.25, 2.5], ['các', 3.2, 3.5], ['bạn', 3.55, 3.8]]), 30, [[0.9, 2.55], [3.1, 3.9]]));
  assert.ok(!/thưa/.test(cut.text), 'vấp rồi lặng rồi nói lại: cắt ' + cut.text);
  const cutNoVo = take(sd, V('v1', mk([['xin', 1.0, 1.3], ['chào', 1.35, 1.6], ['thưa', 1.65, 1.9], ['quý', 1.95, 2.2], ['vị', 2.25, 2.5], ['các', 3.2, 3.5], ['bạn', 3.55, 3.8]])));
  assert.ok(!/thưa/.test(cutNoVo.text), 'không voiced: dùng khe giữa các chữ');
  // lặp lại chữ liền kề vẫn cắt dù không có lặng
  const rep = take('mình dùng kem này rất tốt', V('v1', mk([['mình', 1.0, 1.2], ['dùng', 1.25, 1.5], ['mình', 1.55, 1.7], ['dùng', 1.75, 1.95], ['kem', 2.0, 2.2], ['này', 2.25, 2.4], ['rất', 2.45, 2.6], ['tốt', 2.65, 2.9]])));
  assert.equal((rep.text.match(/mình/g) || []).length, 1, rep.text);
});

test('1c: chữ đầu câu không rơi khỏi khúc vì khớp gần ("đang" ≈ "nàng") giành chỗ', () => {
  const v = V('v4', mk([['Nếu', 1.02, 1.46], ['nàng', 1.46, 1.66], ['vẫn', 1.66, 1.82], ['chưa', 1.82, 2.0], ['biết', 2.0, 2.16], ['chọn', 2.16, 2.38]]));
  const t = take('Nếu nàng vẫn đang phân vân chưa biết chọn', v);
  assert.ok(/^Nếu nàng/.test(t.text), t.text);
  assert.ok(t.pieces[0].in <= 1.02);
});

test('2: hai chữ nói liền, chữ kế bị bỏ: cắt ở điểm trũng năng lượng, không cụt âm tiết', () => {
  const dip = (n, at) => { const e = new Array(n).fill(-20); for (const i of at) e[i] = -60; return e; };
  // mép ra: "ờ" 1,75–2,0 bị bỏ, nói liền (voiced không có khe), chỗ trũng ở ~1,91
  const v = V('v1', mk([['xin', 1.0, 1.3], ['chào', 1.35, 1.7], ['ờ', 1.75, 2.0], ['nhé', 2.05, 2.3]]), 30, [[0.9, 2.5]]);
  v.env = dip(150, [95, 96]);
  const t = take('xin chào', v);
  near(t.pieces[0].out, 1.91, 0.03);
  const noEnv = take('xin chào', { ...v, env: undefined });
  assert.ok(noEnv.pieces[0].out < 1.8, 'không env: giữa hai chữ ' + noEnv.pieces[0].out);
  // mép vào đối xứng: "ờ" 0,5–0,8 bị bỏ trước, chỗ trũng ở ~0,83
  const w = V('v1', mk([['ờ', 0.5, 0.8], ['xin', 0.85, 1.15], ['chào', 1.2, 1.5]]), 30, [[0.4, 2.0]]);
  w.env = dip(100, [41]);
  near(take('xin chào', w).pieces[0].in, 0.83, 0.03);
});

test('tách token giống nhau hai phía: "82X", "25ml", "20-25", "120.000mg" khớp dù whisper ghi liền hoặc tách', () => {
  const SENT = 'Nhắn ngay 82X, uống 25ml tuổi 20-25 với 120.000mg collagen';
  const joined = mk([['Nhắn', 1.0, 1.2], ['ngay', 1.25, 1.5], ['82x', 1.55, 2.0], ['uống', 2.05, 2.3], ['25ml', 2.35, 2.9], ['tuổi', 2.95, 3.2], ['20', 3.25, 3.5], ['đến', 3.55, 3.7], ['25', 3.75, 4.0], ['với', 4.05, 4.3], ['120.000mg', 4.35, 5.2], ['collagen', 5.25, 5.7]]);
  const split = mk([['Nhắn', 1.0, 1.2], ['ngay', 1.25, 1.5], ['82', 1.55, 1.8], ['X', 1.8, 2.0], ['uống', 2.05, 2.3], ['25', 2.35, 2.6], ['mi-li', 2.6, 2.9], ['tuổi', 2.95, 3.2], ['20-25', 3.25, 4.0], ['với', 4.05, 4.3], ['120', 4.35, 4.8], ['000', 4.8, 5.0], ['mg', 5.0, 5.2], ['collagen', 5.25, 5.7]]);
  for (const [name, words] of [['liền', joined], ['tách', split]]) {
    const t = take(SENT, V('v1', words));
    assert.ok(t, name);
    assert.ok(t.cov >= 0.85, `${name}: cov ${t.cov}`);
    assert.equal(t.pieces.length, 1, name + JSON.stringify(t.pieces));
    for (const w of ['Nhắn', 'uống', 'collagen']) assert.ok(t.text.includes(w), `${name} mất ${w}: ${t.text}`);
    assert.ok(/82/.test(t.text) && /20/.test(t.text) && /120/.test(t.text), `${name}: ${t.text}`);
    assert.equal(new Set(t.text.split(' ')).size, t.text.split(' ').length, 'không lặp chữ do nhiều token cùng chỉ số: ' + t.text);
  }
});
