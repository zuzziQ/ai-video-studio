// S31 M226: bộ chuyển news (intro, live, breaking, map, ticker; engine/explode/news.js). Cấu trúc ở CI; so khung chạy tay
// S31_FRAMES=1 node --test scripts/tests/s31_explode_scnews.test.mjs (ngưỡng k ≤ 0,45, scripts/tests/s31_frames.mjs).
// Screencast (sc_screen, sc_click, sc_facecam, sc_highlight, sc_callout) không có bộ chuyển: xem ghi chú ở engine/explode/screencast.js.
import { createRequire } from 'node:module';
import { structTest, framesTest, V, L } from './s31_frames.mjs';

const X = createRequire(import.meta.url)('../../engine/explode.js');
// tham số lấy từ templates/bds-ban-tin-bds.json và recipe gói news
const TK = ['Dòng tin mẫu 1: nguồn cung căn hộ khu Đông', 'Dòng tin mẫu 2: lãi suất vay mua nhà', 'Dòng tin mẫu 3: hạ tầng mới khởi công'];
const CASES = [
  ['news_intro', V, { type: 'news_intro', t0: 0, t1: 2, channel: 'TIN BĐS', name: 'BẢN TIN NHÀ ĐẤT', sub: 'Số mới nhất (ví dụ)' }, 1.5],
  ['news_intro ngang', L, { type: 'news_intro', t0: 0, t1: 2, channel: 'TIN TỨC 24H', name: 'BẢN TIN 60 GIÂY', sub: '' }, 1.5],
  ['news_live', V, { type: 'news_live', t0: 2, t1: 20.2, label: 'CẬP NHẬT', clock: '08:00:00', place: 'TP.HCM', keep: true }],
  ['news_live ngang', L, { type: 'news_live', t0: 2, t1: 20.2, label: 'TRỰC TIẾP', clock: '20:15:00', place: 'HÀ NỘI', keep: true }],
  ['news_ticker', V, { type: 'news_ticker', t0: 2, t1: 20.2, label: 'THỊ TRƯỜNG', keep: true, speed: 100, items: TK }],
  ['news_ticker ngang', L, { type: 'news_ticker', t0: 2, t1: 20.2, label: 'TIN NÓNG', keep: true, speed: 110, right: 'TIN TỨC 24H', items: TK }],
  ['news_map', V, { type: 'news_map', t0: 10.6, t1: 14.4, place: 'Thủ Đức', sub: 'TP. Hồ Chí Minh', coord: '10.85°N · 106.77°E' }],
  ['news_map ngang', L, { type: 'news_map', t0: 1, t1: 5, place: 'San Francisco', sub: 'California, Hoa Kỳ', coord: '37.77°N · 122.42°W' }],
  ['news_breaking', V, { type: 'news_breaking', t0: 14.6, t1: 17.2, label: 'ĐIỂM NÓNG', sub: 'CẬP NHẬT', text: 'Nội dung điểm nóng (ví dụ)' }, 1.5],
  ['news_breaking ngang', L, { type: 'news_breaking', t0: 1, t1: 3.8, label: 'TIN NÓNG', sub: 'BREAKING NEWS', text: 'Nội dung tin nóng ngắn gọn' }, 1.5],
];
structTest('bộ chuyển news (intro, live, breaking, map, ticker) ra nhóm element hợp lệ', X, CASES);
framesTest('so khung news (S31_FRAMES=1)', X, CASES);
