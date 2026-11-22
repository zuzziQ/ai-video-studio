// S31 M222: rã module gói điện ảnh (cine_*) và in ấn (print_*) thành nhóm element (engine/explode/cinema.js, engine/explode/print.js).
// Tham số lấy từ scene thật của templates cs-dien-anh(-film), cs-giay-thu-cong, cs-luoi-thuy-si, cs-phim-tai-lieu, dn-cau-chuyen-so-lieu,
// tt-ho-so-mat (t0 / t1 dời về 1 / 5). So khung: S31_FRAMES=1 node --test scripts/tests/s31_explode_cineprint.test.mjs (k ≤ 0,45).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { structTest, framesTest, V } from './s31_frames.mjs';

const X = createRequire(import.meta.url)('../../engine/explode.js');
const T = { t0: 1, t1: 5 };
const CASES = [
  ['cine_title film', V, { type: 'cine_title', ...T, kicker: 'CHƯƠNG I', title: 'Một ngày bình thường', sub: 'Câu chuyện mẫu' }],
  ['cine_title', V, { type: 'cine_title', ...T, kicker: 'CHƯƠNG I', title: 'Những ngày cũ', sub: 'Một câu chuyện có thật' }],
  ['cine_location', V, { type: 'cine_location', ...T, place: 'Đà Lạt, Việt Nam (ví dụ)', time: '05:40 · sáng sớm' }],
  ['cine_quote', V, { type: 'cine_quote', t0: 1, t1: 7, text: 'Có những ngày bình thường, sau này nhìn lại mới thấy là đẹp nhất.', author: 'Nhật ký', wps: 4 }, 4.7],
  ['cine_type', V, { type: 'cine_type', ...T, text: 'Năm ấy, mình chỉ có…' }],
  ['cine_credits', V, { type: 'cine_credits', ...T, title: 'Hết', lines: [{ role: 'Kể chuyện', name: 'Tên của bạn' }, { role: 'Dựng phim', name: 'AI Video Studio' }], thanks: 'Cảm ơn bạn đã xem' }, 2.8],
  ['print_paper_sheet', V, { type: 'print_paper_sheet', t0: 1, t1: 4.3, title: 'Thành phố đông người', head: 'Sống giữa đám đông (ví dụ)', body: ['Thành phố ngày càng đông đúc,', 'nhưng con người lại thấy', 'cô đơn hơn bao giờ hết.'], marks: [1], mark_at: 1.6, turn_out: true }],
  ['print_swiss_numeral', V, { type: 'print_swiss_numeral', ...T, num: 1, text: 'Bỏ bớt thứ không cần (ví dụ)', note: 'Chương một' }],
  ['print_kdoc_type', V, { type: 'print_kdoc_type', ...T, text: 'Thời gian là thứ duy nhất không mua lại được.', by: 'Câu nói (ví dụ)' }, 2.6],
  ['print_data_note', V, { type: 'print_data_note', ...T, text: 'Một con số đáng nhớ' }],
  ['print_data_note red', V, { type: 'print_data_note', ...T, text: 'khách cũ là vàng', red: true }],
  ['print_dossier_page', V, { type: 'print_dossier_page', ...T, title: 'Hồ sơ: thức khuya (ví dụ)', exhibit: 'HỒ SƠ MẬT', icon: '🗂️' }],
  ['print_dossier_page tang vat', V, { type: 'print_dossier_page', t0: 1, t1: 4.2, title: 'Tang vật', exhibit: 'TANG VẬT 01', num: '02', icon: '⏰', label: 'Ghi chú: 2 giờ sáng vẫn lướt (ví dụ)', stamp: 'ĐÁNG NGỜ', stamp_at: 2.3 }, 2.6],
];

structTest('S31 M222: rã cine_* / print_* ra nhóm element hợp lệ', X, CASES);

test('S31 M222: phần module giữ lại không mang chữ (C44)', () => {
  const keep = { cine_title: ['kicker', 'sub'], cine_quote: ['text', 'author'], print_swiss_numeral: ['note'], print_dossier_page: ['exhibit', 'label'], print_kdoc_type: ['by'] };
  const blank = { cine_title: ['title'], print_swiss_numeral: ['text'], print_dossier_page: ['title'], print_kdoc_type: ['text'], print_paper_sheet: ['title'] };
  for (const [name, dim, s] of CASES) {
    const m = X.explode(s, { ...dim, grp: 'g1' }).elements.find(e => e.type === s.type);
    if (!keep[s.type] && !blank[s.type]) { assert.equal(m, undefined, `${name}: không giữ module`); continue; }
    assert.ok(m, `${name}: giữ module`);
    for (const k of keep[s.type] || []) assert.equal(m[k], '', `${name}: ${k} rỗng`);
    // module dùng `||` → '' thành chữ mặc định, nên giữ ' ' (không chữ hiển thị)
    for (const k of blank[s.type] || []) assert.equal(String(m[k]).trim(), '', `${name}: ${k} trống`);
  }
});

test('S31 M222: cine_* đặt theo cửa sổ letterbox khi có ctx.scenes', () => {
  const s = { type: 'cine_location', ...T, place: 'Đà Lạt', time: '05:40' };
  const lb = { type: 'cine_letterbox', t0: 0, t1: 20, ratio: 2 };
  const y0 = X.explode(s, { ...V, grp: 'g1' }).elements.find(e => e.type === 'text').lines[0].y;
  const y1 = X.explode(s, { ...V, grp: 'g1', scenes: [lb, s] }).elements.find(e => e.type === 'text').lines[0].y;
  assert.ok(Math.abs(y0 - y1 - 250) < 1, `thanh dưới 250 px: ${y0} → ${y1}`);
});

test('S31 M222: print_paper_sheet turn_out tắt chữ trước lúc lật', () => {
  const s = CASES.find(c => c[0] === 'print_paper_sheet')[2];
  for (const e of X.explode(s, { ...V, grp: 'g1' }).elements.filter(e => e.type === 'text')) assert.ok(e.t1 <= s.t1 - .5, `t1 ${e.t1}`);
});

framesTest('S31 M222: khung module ↔ nhóm rã cine_* / print_* (k ≤ 0,45)', X, CASES);
