// S31 M229: kéo trên preview mất mouseup (nhả ngoài cửa sổ, mouseup giả không nổi bọt) → drag treo, rê chuột không giữ nút
// dời cả nhóm trong bộ nhớ mà không "Chưa lưu". Lõi: StageCore.releaseLost; studio.js kết thúc kéo như mouseup.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';

const C = createRequire(import.meta.url)('../../studio/features/09_stage.core.js');
const src = fs.readFileSync(new URL('../../studio/studio.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const from = mark => { const i = src.indexOf(mark); assert.ok(i >= 0, 'không thấy: ' + mark); return src.slice(i); };

test('releaseLost: buttons 0 là đã nhả; còn giữ nút hoặc không có buttons thì không', () => {
  assert.equal(C.releaseLost({ buttons: 0 }), true);
  assert.equal(C.releaseLost({ buttons: 1 }), false);
  assert.equal(C.releaseLost({ buttons: 3 }), false);
  assert.equal(C.releaseLost({}), false);
  assert.equal(C.releaseLost(null), false);
});

test('studio.js: mousemove gặp nút đã nhả thì kết thúc kéo trước khi dời, mất focus cũng vậy', () => {
  const mv = from("window.addEventListener('mousemove', e => {\n  if (!drag) return;");
  const body = mv.slice(0, mv.indexOf('\n});'));
  const lost = body.indexOf('StageCore.releaseLost(e)'), move = body.indexOf('setPos(');
  assert.ok(lost > 0 && lost < move, 'phải kiểm releaseLost trước mọi setPos');
  assert.match(body, /releaseLost\(e\)\) return endDrag\(true\)/);
  assert.match(src, /window\.addEventListener\('mouseup', \(\) => endDrag\(\)\)/);
  assert.match(src, /window\.addEventListener\('blur', \(\) => \{ if \(drag\) endDrag\(true\); \}\)/);
});

test('studio.js: kết thúc kéo vì mất mouseup không đổi lớp (cyc) như một cú bấm', () => {
  const fn = from('function endDrag(lost');
  assert.match(fn.slice(0, fn.indexOf('\n}')), /!lost && d && !d\.moved && d\.cyc/);
});
