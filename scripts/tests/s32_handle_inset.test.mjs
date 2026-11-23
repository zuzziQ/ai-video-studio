// S32 M232: tay nắm của khung chọn tràn mép preview dời vào trong để còn bấm được (studio/features/09_stage.core.js handleInset).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { readSrc } from './_src.mjs';

const C = createRequire(import.meta.url)('../../studio/features/09_stage.core.js');

test('khung nằm trong preview: không dời tay nắm nào', () => {
  assert.deepEqual(C.handleInset({ l: 50, t: 60, w: 100, h: 80 }, 400, 700), {});
});

test('khung đầy preview (pad 4 px ra ngoài): bốn góc dời vào trong m px, tâm tay nắm nằm trong preview', () => {
  const W = 413, H = 735, d = C.handleInset({ l: -4, t: -4, w: W + 8, h: H + 8 }, W, H);
  assert.deepEqual(d.nw, { dx: 11, dy: 11 });
  assert.deepEqual(d.se, { dx: -11, dy: -11 });
  assert.deepEqual(d.ne, { dx: -11, dy: 11 });
  assert.deepEqual(d.sw, { dx: 11, dy: -11 });
  assert.deepEqual(d.n, { dx: 0, dy: 11 }); // tay nắm cạnh chỉ dời theo trục bị cắt
  assert.deepEqual(d.e, { dx: -11, dy: 0 });
});

test('khung tràn một phía: chỉ tay nắm ở phía đó dời', () => {
  const d = C.handleInset({ l: 100, t: 300, w: 400, h: 100 }, 413, 735);
  assert.deepEqual(Object.keys(d).sort(), ['e', 'ne', 'se']);
  assert.deepEqual(d.se, { dx: -94, dy: 0 });
});

test('studio.js áp handleInset cho khung chọn chưa xoay sau khi vẽ overlay', () => {
  const src = readSrc(new URL('../../studio/studio.js', import.meta.url));
  assert.match(src, /\.selbox:not\(\[data-drot\]\)/);
  assert.match(src, /StageCore\?\.handleInset\(/);
});
