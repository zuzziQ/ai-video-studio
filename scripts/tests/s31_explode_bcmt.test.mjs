// S31 M222: bộ chuyển rã module gói broadcast (engine/explode/broadcast.js) và montage (engine/explode/montage.js).
// CI: cấu trúc nhóm rã. So khung (chạy tay, cần Chrome): S31_FRAMES=1 node --test scripts/tests/s31_explode_bcmt.test.mjs (k ≤ 0,45).
// Tham số lấy từ scene thật của templates/*.json (thời gian dời về t0 = 1; mốc tuyệt đối t của mục dời theo).
import { createRequire } from 'node:module';
import { structTest, framesTest, V } from './s31_frames.mjs';

const X = createRequire(import.meta.url)('../../engine/explode.js');
// dời scene về t0 = 1 (cả mốc t tuyệt đối của items)
const at1 = (s, t1) => { const d = 1 - s.t0, sh = o => (o && o.t != null ? { ...o, t: +(o.t + d).toFixed(2) } : o);
  return { ...s, t0: 1, t1: t1 ?? +(s.t1 + d).toFixed(2), ...(s.items ? { items: s.items.map(sh) } : {}) }; };

const CASES = [
  // ai-quet-hologram
  ['bc_holo_card', V, at1({ type: 'bc_holo_card', t0: 17.4, t1: 20.2, label: 'Kết quả', value: 'Sẵn sàng đăng', y: 800 })],
  // rv-ve-phan-tich
  ['bc_tele_rows', V, at1({ type: 'bc_tele_rows', t0: 15.2, t1: 18, cut: true, title: 'Cần làm gì (ví dụ)', items: [{ icon: 'cursor', text: 'Kéo thả video', t: 15.6 }, { icon: 'spark', text: 'Chọn hiệu ứng', t: 16.3 }, { icon: 'video', text: 'Xuất clip', t: 17 }] }), 2.5],
  // tt-phong-su-truyen-hinh
  ['bc_pkg_rundown', V, at1({ type: 'bc_pkg_rundown', t0: 2.3, t1: 5.6, cut: true, title: 'Trong bản tin này (ví dụ)', mono: 'MỘT CHỦ ĐỀ · BA Ý', items: [{ text: 'Mất nhiều giờ', tc: '00:06' }, { text: 'Công cụ AI', tc: '00:10' }, { text: 'Kéo thả là xong', tc: '00:15' }] })],
  ['bc_pkg_rundown recap', V, at1({ type: 'bc_pkg_rundown', t0: 17, t1: 20.2, keep: true, cut: true, recap: true, items: [{ text: 'Mất nhiều giờ', t: 17.8 }, { text: 'Công cụ AI', t: 18.4 }, { text: 'Kéo thả là xong', t: 19 }] }), 2.6],
  // tt-phu-de-ban-tin
  ['bc_capnews_list', V, at1({ type: 'bc_capnews_list', t0: 5.4, t1: 9, cut: true, title: 'Ba điều cần nhớ (ví dụ)', items: [{ text: 'Quay một lần', t: 5.8 }, { text: 'AI tự cắt ghép', t: 6.7 }, { text: 'Xuất trong vài phút', t: 7.6 }] }), 2.6],
  // cs-pov-hanh-trinh
  ['mt_pov_kinetic', V, at1({ type: 'mt_pov_kinetic', t0: 0, t1: 2.4, kicker: 'POV', lines: [{ text: '39 phút nữa', at: 0.15 }, { text: 'mà mình *vẫn trễ*', at: 0.7 }] }), 1.3],
  ['mt_pov_kinetic cuối', V, at1({ type: 'mt_pov_kinetic', t0: 17.6, t1: 20.2, kicker: 'còn bạn?', lines: [{ text: 'Bạn sẽ làm gì', at: 0.1 }, { text: '*nếu là mình?*', at: 0.55 }], keep: true })],
  // kh-hoat-hinh-giai-thich
  ['mt_vec_headline', V, at1({ type: 'mt_vec_headline', t0: 0.3, t1: 3, text: 'Cây mọc theo *hai hướng* cùng lúc', y: 220 })],
  ['mt_vec_headline 2', V, at1({ type: 'mt_vec_headline', t0: 9.6, t1: 12.6, text: 'Rồi một ngày, nó *vươn lên*', y: 220 })],
  ['mt_vec_label', V, at1({ type: 'mt_vec_label', t0: 13.7, t1: 15.9, text: 'thành quả', x: 430, y: 420, dx: 100, dy: -80 }), 1.5],
  ['mt_vec_label 2', V, at1({ type: 'mt_vec_label', t0: 14.1, t1: 16, text: 'công sức *thầm lặng*', x: 300, y: 880, dx: 120, dy: -50 }), 1.5],
];

structTest('S31 M222: rã module broadcast + montage', X, CASES);
framesTest('S31 M222: so khung module ↔ nhóm rã (broadcast + montage)', X, CASES);
