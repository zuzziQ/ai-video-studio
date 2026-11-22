// S31 M222: bộ chuyển khối HyperFrames (engine/explode/hf.js). Ca lấy từ scene thật của templates/*.json (t0 / t1 đổi về 1 / 5).
// Cấu trúc: node --test scripts/tests/s31_explode_hf.test.mjs; so khung (cần Chrome): S31_FRAMES=1 node --test …
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { structTest, framesTest, V, L } from './s31_frames.mjs';

const X = createRequire(import.meta.url)('../../engine/explode.js');
const hf = (block, o = {}) => ({ type: 'hf', block, t0: 1, t1: 5, hideCaptions: true, ...o });
const CASES = [
  ['hs bh-don-hang-do-ve', V, hf('headline-slam', { y: 640, size: 150, vars: { text: 'Đơn về liên tục', accent_word_index: 1 } })],
  ['hs bh-uu-dai-co-han', V, hf('headline-slam', { y: 640, size: 150 })],
  ['hs dn-ra-mat-ngang', L, hf('headline-slam', { vars: { text: 'Sản phẩm mới đã có mặt', accent_word_index: 1 } })],
  ['tc dn-gioi-thieu-cong-ty', V, hf('titlecard-lockup', { y: 640, vars: { wordmark: 'CÔNG TY ABC', label: 'ĐỒNG HÀNH CÙNG DOANH NGHIỆP VIỆT', kicker: 'XIN CHÀO' } }), 2.8],
  ['tc dn-keynote-ngang', L, hf('titlecard-lockup', { vars: { wordmark: 'CÔNG TY ABC', label: 'KẾ HOẠCH 2026', kicker: 'KEYNOTE' } }), 2.8],
  ['cu dn-bao-cao-ngang', L, hf('count-up', { vars: { end: 245, prefix: '+', suffix: '%' } })],
  ['cu dn-bao-cao-so-lieu', V, hf('count-up', { y: 640, vars: { end: 245, prefix: '+', suffix: '%' } })],
  ['sc bh-uu-dai-co-han', V, hf('success-check', { y: 1010 })],
  ['sc dn-quy-trinh-dich-vu', V, hf('success-check', { y: 640 })],
  ['sp bh-khach-hang-noi-gi', V, hf('social-proof-card', { y: 1010 })],
  ['sp dn-saas-ngang', L, hf('social-proof-card')],
  ['lt dn-ban-tin-doanh-nghiep', V, hf('lower-third-bild')],
  ['tp dn-demo-phan-mem', V, hf('typed-prompt', { y: 640, vars: { text: 'Quản lý bán hàng chỉ trong 1 app' } }), 3.6],
  ['sb dn-demo-phan-mem', V, hf('store-badge-lockup', { y: 640, vars: { headline: 'Tải app miễn phí' } })],
  ['cc bh-don-hang-do-ve', V, hf('cta-close', { y: 640, vars: { action_line: 'Chốt đơn ngay', button_label: 'Mua ngay' } })],
  ['cc bh-khach-hang-noi-gi', V, hf('cta-close', { y: 640 })],
  ['lb dn-gioi-thieu-cong-ty', V, hf('logo-brand-close', { y: 640, vars: { wordmark: 'CÔNG TY ABC', tagline: 'Chất lượng tạo niềm tin', url: 'congtyabc.vn' } }), 3],
  ['lb dn-keynote-ngang', L, hf('logo-brand-close', { vars: { wordmark: 'CÔNG TY ABC', tagline: 'Cùng nhau đi xa', url: 'congtyabc.vn' } }), 3],
];

structTest('S31 M222: khối HyperFrames rã thành nhóm element hợp lệ', X, CASES);

test('S31 M222: không giữ khối HF (iframe ở lớp #hfl che mọi element cùng nhóm), chữ của vars thành text element', () => {
  for (const [name, dim, s] of CASES) {
    const r = X.explode(s, { ...dim, grp: 'g1' }), texts = r.elements.map(e => (e.type === 'text' ? e.lines[0].text : e.type === 'celem' ? e.text : null)).filter(Boolean);
    assert.ok(!r.elements.some(e => e.type === 'hf'), `${name}: còn khối hf`);
    for (const v of Object.values(s.vars || {})) if (typeof v === 'string' && /\s/.test(v) && !/headline-slam/.test(s.block)) assert.ok(texts.some(t => t.includes(v) || v.toUpperCase() === t), `${name}: thiếu chữ ${v}`);
  }
  const hs = X.explode(CASES[0][2], { ...V }).elements.filter(e => e.type === 'text').map(e => e.lines[0].text);
  assert.deepEqual(hs, ['Đơn', 'về', 'liên tục']);
  assert.equal(X.explode(hf('cta-close'), V).elements.find(e => e.type === 'text').lines[0].text, 'Đặt hàng ngay'); // chữ mặc định tiếng Việt (vi.js)
});

framesTest('S31 M222: khối HyperFrames — khung nhóm rã gần khung khối (k ≤ 0,45)', X, CASES);
