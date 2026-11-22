// S31 M226: rã module gói course (engine/explode/course.js): thanh tiến độ, giảng viên, CTA. Ca lấy từ recipe kh-bai-giang-xanh.
import { createRequire } from 'node:module';
import { structTest, framesTest, V, L } from './s31_frames.mjs';

const X = createRequire(import.meta.url)('../../engine/explode.js');
const CASES = [
  ['course_progress', V, { type: 'course_progress', t0: 0, t1: 12, idx: 1, total: 10, title: 'Làm quen với AI tạo sinh' }],
  ['course_progress ngang', L, { type: 'course_progress', t0: 0, t1: 10, idx: 3, total: 12, title: 'Viết prompt hiệu quả cho người mới' }],
  ['course_instructor', V, { type: 'course_instructor', t0: 1, t1: 5, name: 'Nguyễn Văn A', role: 'Giảng viên AI · 8 năm kinh nghiệm', avatar: '👨‍🏫' }],
  ['course_instructor logo', V, { type: 'course_instructor', t0: 1, t1: 5, name: 'Giảng viên', role: 'Chuyên gia đào tạo', logo: '🎓' }],
  ['course_cta', V, { type: 'course_cta', t0: 8, t1: 12, course: 'Làm chủ AI trong 30 ngày', old_price: '2.990.000đ', price: '1.490.000đ', countdown: 86352 }],
  ['course_cta ngang', L, { type: 'course_cta', t0: 8, t1: 12, course: 'Khoá học online', old_price: '1.990.000đ', price: '990.000đ', countdown: 86352, phone: '0900 000 000' }],
];
structTest('S31 M226: rã module course (tiến độ, giảng viên, CTA)', X, CASES);
framesTest('S31 M226: so khung course (tiến độ, giảng viên, CTA)', X, CASES);
