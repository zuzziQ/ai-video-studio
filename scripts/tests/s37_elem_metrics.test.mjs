// S37: thước đo "Claude copy element" (scripts/elem_metrics.mjs) — IoU, ΔE, SSIM, ghép phần mẫu ↔ lớp, serif / sans.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as X from '../elem_metrics.mjs';

const solid = (w, h, [r, g, b]) => { const a = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) a.set([r, g, b, 255], i * 4); return a; };

test('IoU hộp: trùng = 1, rời = 0, lệch nửa = 1/3', () => {
  const a = { x: 0, y: 0, w: 10, h: 10 };
  assert.equal(X.iou(a, a), 1);
  assert.equal(X.iou(a, { x: 20, y: 0, w: 10, h: 10 }), 0);
  assert.ok(Math.abs(X.iou(a, { x: 5, y: 0, w: 10, h: 10 }) - 1 / 3) < 1e-9);
});

test('ΔE76: cùng màu = 0, trắng ↔ đen ≈ 100; SSIM: cùng ảnh = 1, khác hẳn < 0,1', () => {
  const W = solid(16, 16, [255, 255, 255]), K = solid(16, 16, [0, 0, 0]);
  assert.equal(X.deltaE(W, W), 0);
  assert.ok(Math.abs(X.deltaE(W, K) - 100) < 0.5);
  assert.ok(Math.abs(X.ssim(W, W, 16, 16) - 1) < 1e-9);
  assert.ok(X.ssim(W, K, 16, 16) < 0.1);
});

test('ghép phần: chữ chỉ ghép lớp chữ, hộp nhận rect/round/pill, ảnh người tròn nhận image; serif theo tên họ font', () => {
  const parts = [
    { kind: 'round', box: { x: 0, y: 0, w: 100, h: 50 } },
    { kind: 'text', font: 'serif', box: { x: 10, y: 10, w: 80, h: 30 } },
    { kind: 'ellipse', box: { x: 0, y: 60, w: 40, h: 40 } },
  ];
  const layers = [
    { kind: 'rect', box: { x: 0, y: 0, w: 100, h: 50 } },
    { kind: 'text', font: "'Playfair Display', sans-serif", box: { x: 10, y: 10, w: 80, h: 30 } },
    { kind: 'image', box: { x: 0, y: 60, w: 40, h: 40 } },
  ];
  const m = X.matchParts(parts, layers);
  assert.equal(m.kind, 1); assert.equal(m.font, 1); assert.ok(m.iou > 0.99);
  const sans = X.matchParts(parts, layers.map(L => (L.kind === 'text' ? { ...L, font: "'Bungee', sans-serif" } : L)));
  assert.equal(sans.font, 0);
  assert.equal(X.matchParts(parts, [layers[1]]).kind, 1 / 3); // thiếu hộp và ảnh: chỉ phần chữ đúng loại
});

test('bộ ảnh mẫu cố định: 12 file HTML tự dựng (S39 thêm 8), mỗi file một [data-elem] có phần đánh dấu, không tải ảnh ngoài', () => {
  const dir = path.join(import.meta.dirname, 'fixtures/elem_refs'), files = fs.readdirSync(dir).filter(f => f.endsWith('.html'));
  assert.deepEqual(files.sort(), ['banner_serie.html', 'bong_bong.html', 'hop_xanh.html', 'huy_hieu_motion.html', 'khung_transition.html', 'kinh_mo.html',
    'lens_flare.html', 'lower_third.html', 'neon_chu.html', 'sticker_tudo.html', 'vien_gradient.html', 'vote_now.html']);
  for (const f of files) {
    const h = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.equal((h.match(/<div data-elem\b/g) || []).length, 1, f);
    assert.ok((h.match(/data-part="/g) || []).length >= 2, f);
    assert.doesNotMatch(h, /<img\b|url\(\s*['"]?http/i, f);
  }
});
