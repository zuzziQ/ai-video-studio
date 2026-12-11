// Lượt dựng cũ còn chờ ảnh không được ghi đè khung của lượt mới hơn (xem thử khi rê chuột vừa dừng).
import test from 'node:test';
import assert from 'node:assert';
import { readSrc } from './_src.mjs';

const src = readSrc('engine/engine.js');
const from = src.indexOf('let FRAME_GEN'), to = src.indexOf('\n};', from) + 3;

test('renderFrame: lượt cũ xong muộn không ghi đè khung mới', async () => {
  const stage = { innerHTML: '', querySelectorAll: () => [] };
  let release;
  const slow = new Promise(r => { release = r; });
  const window = {};
  new Function('window', 'document', 'compose', 'preload', 'placeSub2', 'placeBurn', 'fixReframe', 'KF_LINES', 'ROT', src.slice(from, to))(
    window, { getElementById: () => stage, fonts: { ready: Promise.resolve() } },
    t => 'khung ' + t, html => (html === 'khung 1' ? slow : Promise.resolve()), () => {}, () => {}, () => {}, [], []);
  const old = window.renderFrame(1);
  await window.renderFrame(2);
  release();
  await old;
  assert.strictEqual(stage.innerHTML, 'khung 2');
});
