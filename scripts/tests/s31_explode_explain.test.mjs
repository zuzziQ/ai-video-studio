// S31 M222: rã module gói explain (engine/explode/explain.js) + review còn thiếu (engine/explode/review.js) — cấu trúc nhóm + so khung (chạy tay S31_FRAMES=1).
// Tham số lấy từ scene thật của templates/kh-bang-ve-tay, kh-bo-the-buoc, kh-man-hinh-sau-lung, rv-trang-san-pham, ai-clean-os.
import { createRequire } from 'node:module';
import { structTest, framesTest, V } from './s31_frames.mjs';

const X = createRequire(import.meta.url)('../../engine/explode.js');
const T = { t0: 1, t1: 5 };
const CASES = [
  ['board_hook', V, { type: 'ex_board_hook', ...T, text: 'Vẽ ra thì *dễ hiểu*', y: 900 }],
  ['deck_title', V, { type: 'ex_deck_title', ...T, small: 'ba bước để', big: 'LÀM NHANH', sub: 'video ngắn (ví dụ)' }],
  ['deck_card', V, { type: 'ex_deck_card', ...T, look: 'navy', text: 'Dựng video mất *cả buổi?*', stagger: 0.24 }],
  ['deck_numeral', V, { type: 'ex_deck_numeral', ...T, num: 2, text: 'Để AI [cắt] lỗi' }],
  ['stan_hook', V, { type: 'ex_stan_hook', ...T, icons: ['video', 'doc', 'spark'], lines: ['hướng dẫn dựng video bằng AI', 'trong 3 phút (ví dụ)'] }],
  ['stan_step_icons', V, { type: 'ex_stan_step', ...T, num: 1, text: 'Kéo thả video vào công cụ', icons: ['video', 'folder'] }],
  ['stan_step', V, { type: 'ex_stan_step', ...T, num: 2, text: 'Chọn hiệu ứng' }],
  ['stan_cta', V, { type: 'ex_stan_cta', ...T, keyword: 'kịch bản', gift: 'bộ mẫu miễn phí (ví dụ)' }],
  ['pp_hook', V, { type: 'ex_pp_hook', ...T, name: 'Tên sản phẩm (ví dụ)', sub: 'Thương hiệu · 2026', icon: 'book', lines: ['Một thói quen', 'đổi cách tôi', '*dùng điện thoại*'] }],
  ['os_pen', V, { type: 'ex_os_pen', ...T, text: 'tự do' }],
  // gói review (engine/explode/review.js): templates/rv-danh-gia-chi-tiet, rv-dap-hop
  ['rv_proscons', V, { type: 'rv_proscons', ...T, x: 360, y: 470, size: 100, pros: ['Ưu điểm thứ nhất', 'Ưu điểm thứ hai', 'Ưu điểm thứ ba'], cons: ['Nhược điểm 1', 'Nhược điểm 2'] }],
  ['rv_unbox', V, { type: 'rv_unbox', ...T, x: 360, y: 460, size: 100, stagger: 0.25, items: [{ icon: '📦', text: 'Thân máy' }, { icon: '🔌', text: 'Cáp sạc' }, { icon: '🎧', text: 'Tai nghe' }, { icon: '📄', text: 'Sách hướng dẫn' }] }],
  ['rv_score', V, { type: 'rv_score', ...T, x: 360, y: 378, size: 88, score: 8.6, label: 'Rất đáng tiền' }],
];
structTest('S31 M222 explain: rã thành nhóm element hợp lệ', X, CASES);
framesTest('S31 M222 explain: khung rã gần module (k ≤ 0,45)', X, CASES);
