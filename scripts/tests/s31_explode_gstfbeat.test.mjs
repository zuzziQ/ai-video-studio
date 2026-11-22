// S31 M222: rã module gói greenscreen (gs_tweet, gs_pointer), transform (tf_stamp), beatslide (beat_intro, beat_text, beat_outro).
// Ca lấy tham số từ scene thật của templates/tt-phan-ung-bai-bao, bds-du-an-greenscreen, bds-noi-that-truoc-sau, bds-photo-tour-nhip,
// bh-san-pham-theo-nhip (t0 / t1 dời về 1 / 5). So khung (chạy tay, cần Chrome): S31_FRAMES=1 node --test scripts/tests/s31_explode_gstfbeat.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { structTest, framesTest, V, L } from './s31_frames.mjs';

const X = createRequire(import.meta.url)('../../engine/explode.js');

const CASES = [
  ['gs_tweet', V, { type: 'gs_tweet', t0: 1, t1: 5, name: 'Tài khoản mẫu', handle: '@taikhoan.mau', time: '2 giờ', avatar: 'media/gs_avatar.jpg',
    text: 'Nội dung bài đăng mẫu — thay bằng ảnh chụp bài đăng thật và ghi nguồn.', stats: { replies: 120, reposts: 340, likes: 2560, views: 120000 }, like_t: 2.4, x: 360, y: 360, size: 100 }],
  ['gs_pointer vòng', V, { type: 'gs_pointer', t0: 1, t1: 5, kind: 'circle', x: 360, y: 330, w: 520, h: 220, label: 'BẾP MỞ' }],
  ['gs_pointer mũi tên', V, { type: 'gs_pointer', t0: 1, t1: 5, kind: 'arrow', x: 360, y: 330, w: 560, h: 150, label: 'XEM KỸ CHỖ NÀY', from: { x: 400, y: 707.6 } }],
  ['tf_stamp', V, { type: 'tf_stamp', t0: 1, t1: 5, x: 360, y: 520, size: 100, text: 'HOÀN THIỆN', style: 'stamp', sub: 'Ảnh minh hoạ', keep: true }],
  ['tf_stamp wow', V, { type: 'tf_stamp', t0: 1, t1: 5, style: 'wow' }, 2.6],
  ['beat_intro', V, { type: 'beat_intro', t0: 1, t1: 4, bpm: 128, title: 'The *Riverside*', tag: 'GIỚI THIỆU', sub: 'Căn hộ view sông (ví dụ)', image: 'media/bedroom.jpg' }],
  ['beat_intro không ảnh', V, { type: 'beat_intro', t0: 1, t1: 4, bpm: 124, title: 'Bộ sưu tập *mới*', tag: 'RA MẮT', sub: 'Số lượng có hạn' }],
  ['beat_text', V, { type: 'beat_text', t0: 1, t1: 4, bpm: 128, words: ['SỐNG', '*XANH*', 'MỖI', 'NGÀY'], y: 560 }],
  ['beat_text hộp', V, { type: 'beat_text', t0: 1, t1: 4, bpm: 124, words: ['GIẢM', '*30%*', 'HÔM', 'NAY'], y: 560, box: true }],
  ['beat_outro', V, { type: 'beat_outro', t0: 1, t1: 5, bpm: 128, image: 'media/living.jpg', name: 'Liên hệ *xem nhà*', phone: '09xx xxx xxx', website: 'duan-vidu.vn', keep: true }],
  ['beat_outro CTA', V, { type: 'beat_outro', t0: 1, t1: 5, bpm: 124, image: 'media/gs_hero.jpg', name: 'Đặt *ngay*', cta: 'MUA NGAY', keep: true }],
];

structTest('M222: rã gs_* / tf_* / beat_* ra nhóm element hợp lệ', X, CASES);

test('M222: phần module giữ lại không còn chữ, bố cục giữ nguyên', () => {
  const rest = (s, dim = V) => X.explode(s, { ...dim, grp: 'g1' }).elements.find(e => e.type === s.type);
  const tw = rest(CASES[0][2]);
  assert.ok(tw && !/[^ \n]/.test(tw.text) && tw.name === ' ' && tw.handle === ' ' && tw.verified === false && tw.text_size === 26);
  const st = rest(CASES[3][2]);
  assert.ok(st && st.text === ' ' && st.sub === ' ' && st.font_size > 44);
  const pt = rest({ ...CASES[2][2], from: undefined });
  assert.ok(pt && pt.label === '' && pt.from && pt.from.y > 600, 'mũi tên giữ điểm đầu theo người nói');
  // beat_text: mỗi từ một khoảng nhịp nối tiếp, không chồng nhau
  const ws = X.explode(CASES[7][2], { ...V, grp: 'g1' }).elements;
  assert.equal(ws.length, 4);
  for (let i = 1; i < ws.length; i++) assert.ok(Math.abs(ws[i].t0 - ws[i - 1].t1) < 1e-6);
  assert.ok(!X.explode({ type: 'beat_intro', t0: 0, t1: 2 }, { ...V }).elements.some(e => e.type === 'beat_intro'), 'beat_intro không giữ module');
  assert.ok(!X.has({ type: 'gs_backdrop' }), 'gs_backdrop không có chữ: không rã');
});

test('M222: màu thương hiệu giữ dạng @khoá', () => {
  const r = X.explode(CASES[5][2], { ...V, grp: 'g1', brand: { accent: '#FFD84A', primary: '#FF5A36' } });
  assert.ok(JSON.stringify(r.elements).includes('@accent'));
  const L2 = X.explode(CASES[1][2], { ...L, grp: 'g1' });
  assert.ok(L2.ok && L2.elements.length >= 2);
});

framesTest('M222: so khung gs_* / tf_* / beat_*', X, CASES);
