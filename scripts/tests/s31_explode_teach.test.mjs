// S31 M222: bộ chuyển gói share, course, qa, screencast, split, glow, keynote (engine/explode/*.js). Cấu trúc ở CI; so khung chạy tay
// S31_FRAMES=1 node --test scripts/tests/s31_explode_teach.test.mjs (ngưỡng k ≤ 0,45, scripts/tests/s31_frames.mjs).
import { createRequire } from 'node:module';
import { structTest, framesTest, V, L } from './s31_frames.mjs';

const X = createRequire(import.meta.url)('../../engine/explode.js');
// tham số lấy từ scene thật của templates/*.json
const CASES = [
  ['sh_stat ngang', L, { type: 'sh_stat', t0: 1, t1: 5, value: '1.000+', kicker: 'Con số (ví dụ)', label: 'ngày kiên trì' }],
  ['sh_stat', V, { type: 'sh_stat', t0: 1, t1: 5, value: '80%', label: 'người bỏ cuộc ở tháng đầu (ví dụ)' }],
  ['sh_stat 3x', V, { type: 'sh_stat', t0: 1, t1: 5, value: '3×', label: 'doanh thu sau 6 tháng (ví dụ)' }],
  ['sh_quote', V, { type: 'sh_quote', t0: 1, t1: 5, text: 'Kỷ luật là *chọn điều mình muốn nhất* thay vì điều mình muốn ngay.', author: 'Câu nói mẫu' }, 3.5],
  ['sh_quote ngắn', V, { type: 'sh_quote', t0: 1, t1: 5, text: 'Đi chậm cũng được, miễn là *đừng dừng lại*.', author: 'Câu mình hay tự nhắc', wps: 8 }],
  ['course_keypoint', V, { type: 'course_keypoint', t0: 1, t1: 5, kind: 'remember', key_t: 1.05, text: 'Ý chính *quan trọng nhất* của bài' }],
  ['course_keypoint mẹo', V, { type: 'course_keypoint', t0: 1, t1: 5, kind: 'tip', key_t: 1.05, text: 'Thụt lề *4 dấu cách* trong thân vòng lặp' }],
  ['course_chapter', V, { type: 'course_chapter', t0: 1, t1: 5, num: 'BÀI 2', title: 'Vòng lặp *for*', subtitle: 'Khoá học Python cơ bản (ví dụ)' }, 1.6],
  ['course_chapter thẻ', V, { type: 'course_chapter', t0: 1, t1: 5, cover: false, num: 'BÀI 3', title: 'Hàm và *tham số*', subtitle: 'Phần 1' }],
  ['qa_question', V, { type: 'qa_question', t0: 1, t1: 5, text: 'Lương cao hay |công việc vui|?', num: 1 }],
  ['qa_question dài', V, { type: 'qa_question', t0: 1, t1: 5, text: 'Học bao lâu thì |làm được| việc?', num: 2 }],
  ['qa_comment_q', V, { type: 'qa_comment_q', t0: 1, t1: 5, user: '@hocvien.vidu', text: 'Người mới nên |bắt đầu| từ đâu ạ?' }],
  ['qa_comment_q ô nhập', V, { type: 'qa_comment_q', t0: 1, t1: 5, variant: 'input', text: 'Hỏi tiếp ở bình luận nhé 👇' }, 3.5],
  ['sc_keys', V, { type: 'sc_keys', t0: 1, t1: 5, keys: '⌘ + K', label: 'Mở bảng lệnh' }],
  ['sc_keys ngang', L, { type: 'sc_keys', t0: 1, t1: 5, keys: '⌘ + S', label: 'Lưu nhanh' }],
  ['split_label', V, { type: 'split_label', t0: 1, t1: 5, text: 'Bài 1 · Làm quen giao diện', x: 360, y: 170, size: 100, dot: true }],
  ['split_label icon', V, { type: 'split_label', t0: 1, t1: 5, text: 'Sản phẩm A vs Sản phẩm B', icon: '⚔️', x: 360, y: 170, size: 100 }],
  ['glow_title', V, { type: 'glow_title', t0: 1, t1: 5, big: 'AI', small: 'làm hộ bạn', x: 360, y: 170, size: 200 }],
  ['glow_title dưới', V, { type: 'glow_title', t0: 1, t1: 5, big: '3 bước', small: 'cực nhanh', x: 360, y: 960, size: 110, layout: 'below' }],
  ['keynote_bigtype', V, { type: 'keynote_bigtype', t0: 1, t1: 5, x: 360, y: 830, size: 96, kicker: 'Chỉ cần', big: '3 bước', sub: 'là bạn |nắm được bài|' }],
  ['keynote_bigtype lockup', V, { type: 'keynote_bigtype', t0: 1, t1: 5, x: 360, y: 165, size: 96, kicker: 'Lộ trình', big: '3 tuần', big2: 'THÀNH THẠO', rule: 220 }],
];
structTest('bộ chuyển share/course/qa/sc/split/glow/keynote ra nhóm element hợp lệ', X, CASES);
framesTest('so khung share/course/qa/sc/split/glow/keynote (S31_FRAMES=1)', X, CASES);
