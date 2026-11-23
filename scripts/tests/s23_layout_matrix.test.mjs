// S23 M166: nghiệm thu bố cục — ma trận cửa sổ 1024 / 1440 / 1920 × khổ 9:16 / 1:1 / 16:9 (+ 4:5 ở ngưỡng) × Cơ bản / Chuyên nghiệp
// × 3 mức timeline, chạy trên lõi thuần studio/features/76_layout.core.js. Số đo Studio thật (khung, nút phát, tràn ngang, cuộn kép)
// ở docs/plans/S23-bo-cuc-theo-kho-video.md mục 8; test này giữ các bất biến mà lần đo đó dựa vào.
// S24 M170 (C34, C35): không còn askPos; cột phải (tab Thuộc tính · Lớp · Claude) ở mọi ô, Cơ bản như Chuyên nghiệp.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { readSrc } from './_src.mjs';

const req = createRequire(import.meta.url);
const L = req('../../studio/features/76_layout.core.js');
const read = f => readSrc(new URL('../../' + f, import.meta.url));

const VPS = [[1024, 768], [1440, 900], [1920, 1080]];
const RATIO = { '9:16': 9 / 16, '4:5': 0.8, '1:1': 1, '16:9': 16 / 9 };
const MODES = ['basic', 'pro'];

function* cells() {
  for (const [w, h] of VPS) for (const [asp, ratio] of Object.entries(RATIO)) for (const mode of MODES)
    for (const tl of [null, ...L.TLS]) yield { w, h, asp, ratio, mode, tl };
}

test('mọi ô: nút phát một dòng dưới khung, giá trị vùng hợp lệ', () => {
  let n = 0;
  for (const c of cells()) {
    const r = L.compute({ ratio: c.ratio, mode: c.mode, width: c.w, tl: c.tl });
    const at = `${c.asp} ${c.w} ${c.mode} ${c.tl}`;
    assert.equal(r.controls, 'row', at); // ai-video-studio-058: thanh nút phát không xếp dọc
    assert.equal(r.askPos, undefined, at);
    assert.ok(L.TLS.includes(r.tl), at);
    assert.ok(['panel', 'flyout', 'none'].includes(r.lib), at);
    assert.ok(['panel', 'none'].includes(r.right), at);
    n++;
  }
  assert.equal(n, VPS.length * 4 * 2 * 4);
});

test('cột phải có ở mọi khổ × chế độ × bề rộng; khổ không đổi chỗ của Claude (C34, C35)', () => {
  for (const c of cells()) {
    const r = L.compute({ ratio: c.ratio, mode: c.mode, width: c.w, tl: c.tl });
    assert.equal(r.right, 'panel', `${c.asp} ${c.w} ${c.mode}`);
    // cùng ô ở khổ khác: vùng giống hệt (tỉ lệ chỉ còn dùng cho khung xem)
    assert.deepEqual(r, L.compute({ ratio: 9 / 16, mode: c.mode, width: c.w, tl: c.tl }), `${c.asp} ${c.w} ${c.mode}`);
    assert.equal(r.lib, c.mode === 'pro' ? (c.w < 1280 ? 'none' : 'panel') : 'flyout'); // M168: Chuyên nghiệp hẹp tự gấp thư viện
  }
});

test('mức timeline mặc định theo chế độ, cửa sổ hẹp mặc định gọn (C29, C31)', () => {
  for (const [w] of VPS) for (const mode of MODES) {
    const r = L.compute({ ratio: 9 / 16, mode, width: w });
    assert.equal(r.tl, w < 1280 ? 'compact' : mode === 'basic' ? 'strip' : 'full', `${w} ${mode}`);
  }
});

test('timeline mọi mức chừa đủ chỗ cho thanh trên + khung + nút phát (không đè khung)', () => {
  for (const [, h] of VPS) for (const tl of L.TLS) for (const fullH of [L.FULL.min, L.FULL.def, 2000]) {
    const px = L.tlHeight(tl, fullH, h);
    assert.ok(px >= L.TL_H.strip, `${tl} ${h}`);
    assert.ok(h - px >= L.FULL.keep, `${tl} ${h}: còn ${h - px} px`); // 768 px cao: đầy đủ tối đa 448 px, còn 320 px
  }
  assert.equal(L.tlHeight('strip', 999, 768), 40);
  assert.equal(L.tlHeight('compact', 999, 768), 120);
});

test('gấp cột (M165) và ⤢ chỉ bớt cột, không đổi nút phát hay timeline; ] gấp cột phải ở cả Cơ bản (M170)', () => {
  for (const c of cells()) {
    const base = L.compute({ ratio: c.ratio, mode: c.mode, width: c.w, tl: c.tl });
    for (const o of [{ foldLib: true }, { foldRight: true }, { focus: true }]) {
      const r = L.compute({ ratio: c.ratio, mode: c.mode, width: c.w, tl: c.tl, ...o });
      assert.equal(r.controls, 'row'); assert.equal(r.tl, base.tl);
      if (o.foldLib && c.mode === 'basic') assert.equal(r.lib, 'flyout'); // Cơ bản: thư viện là ngăn trượt, [ mở / đóng ngăn
      if (o.foldRight) assert.equal(r.right, 'none'); // cả hai chế độ
      if (o.focus) { assert.equal(r.lib, 'none'); assert.equal(r.right, 'none'); }
    }
  }
});

test('bấm chỗ nối chuyển cảnh mở tab Thuộc tính khi cột phải đang ở Lớp / Dự án (M166)', () => {
  const src = read('studio/studio.js');
  const fn = src.match(/function openSect\(key\) \{[^\n]*\}/)?.[0] || '';
  assert.match(fn, /RT\.tab !== 'props' && sel\) showRightTab\('props'\)/);
  assert.match(src, /selectJoin\(i\); openSect\('trans'\)/); // S41 M264: chọn chỗ nối (chip "Chỗ nối i→i+1")
});
