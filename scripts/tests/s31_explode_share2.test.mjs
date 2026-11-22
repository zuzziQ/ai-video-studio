// S31 M226: bộ chuyển sh_chapter, sh_lesson, sh_cta, sh_list, sh_timeline, sh_poll, sh_source (engine/explode/share.js).
// Cấu trúc ở CI; so khung chạy tay S31_FRAMES=1 node --test scripts/tests/s31_explode_share2.test.mjs (ngưỡng k ≤ 0,45).
import { createRequire } from 'node:module';
import { structTest, framesTest, V, L } from './s31_frames.mjs';

const X = createRequire(import.meta.url)('../../engine/explode.js');
// tham số lấy từ scene thật của templates/*.json
const CASES = [
  ['sh_chapter full', V, { type: 'sh_chapter', t0: 1, t1: 5, mode: 'full', num: 'PHẦN 1', title: 'Hành trình *3 năm*', sub: 'Câu chuyện của mình' }],
  ['sh_chapter full ngang', L, { type: 'sh_chapter', t0: 1, t1: 5, mode: 'full', num: 'PHẦN 1', title: 'Điều *không ai nói*' }],
  ['sh_chapter overlay', V, { type: 'sh_chapter', t0: 1, t1: 5, mode: 'overlay', num: 'CÂU CHUYỆN', title: 'Điều mình ước biết sớm hơn' }],
  ['sh_chapter mặc định', V, { type: 'sh_chapter', t0: 1, t1: 5, num: 'PHẦN 2', title: 'Làm *ngay hôm nay*' }],
  ['sh_lesson', V, { type: 'sh_lesson', t0: 1, t1: 5, text: 'Bán *giá trị*, đừng bán giá rẻ.', note: 'ý chính' }],
  ['sh_lesson không từ khoá', V, { type: 'sh_lesson', t0: 1, t1: 5, text: 'Đi chậm cũng được, miễn là đừng dừng lại.' }, 3.5],
  ['sh_cta', V, { type: 'sh_cta', t0: 1, t1: 5, keep: true }],
  ['sh_cta lưu nhanh', V, { type: 'sh_cta', t0: 1, t1: 5, save_at: 0.8, share_at: 1.1, keep: true }],
  ['sh_cta ngang', L, { type: 'sh_cta', t0: 1, t1: 5, handle: '@kenh.vidu' }],
  ['sh_list', V, { type: 'sh_list', t0: 1, t1: 6, title: '3 điều mình *ước biết sớm hơn*', items: [{ text: 'Bài học thứ nhất', t: 1.4 }, { text: 'Bài học thứ hai', t: 2.2 }, { text: 'Bài học thứ ba', t: 3 }] }, 3.6],
  ['sh_timeline', V, { type: 'sh_timeline', t0: 1, t1: 6, title: 'Hành trình', items: [{ year: 'Năm 1', text: 'Bắt đầu từ con số 0', t: 1.3 }, { year: 'Năm 2', text: 'Thất bại đầu tiên', t: 2 }, { year: 'Năm 3', text: 'Làm lại, lớn hơn', t: 2.7 }] }, 3.6],
  ['sh_timeline ngang', L, { type: 'sh_timeline', t0: 1, t1: 7, title: 'Hành trình', items: [{ year: 'Năm 1', text: 'Bắt đầu từ con số 0', t: 1.3 }, { year: 'Năm 2', text: 'Thất bại đầu tiên', t: 2 }, { year: 'Năm 3', text: 'Làm lại, lớn hơn', t: 2.7 }] }, 3.6],
  ['sh_poll', V, { type: 'sh_poll', t0: 1, t1: 5, question: 'Bạn chọn *an toàn* hay *mạo hiểm*?', options: [{ text: 'An toàn', pct: 45 }, { text: 'Mạo hiểm', pct: 55 }], note: 'Kết quả mẫu', count: 0.8 }, 3.2],
  ['sh_source', V, { type: 'sh_source', t0: 1, t1: 5, title: 'Tên cuốn sách', author: 'Tác giả', note: 'Cuốn sách đổi cách mình nghĩ' }],
];
structTest('bộ chuyển share (chương, bài học, CTA, danh sách, thời gian, bình chọn, nguồn) ra nhóm element hợp lệ', X, CASES);
framesTest('so khung share2 (S31_FRAMES=1)', X, CASES);
