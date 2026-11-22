// S31 M226: rã module luxury_outro, luxury_labels, luxury_cutout (gói luxury), mc_names, mc_topic (gói multicam).
// Ca lấy tham số từ scene thật của templates/cs-toi-gian-sang-trong, bds-biet-thu-toi-gian và recipe gói multicam (t0 / t1 dời về 1 / 5).
// Bỏ: luxury_zoomblur, luxury_dip, mc_switch (không chữ, chỉ hiệu ứng / bố cục video), mc_reaction (PIP video).
// So khung (chạy tay, cần Chrome): S31_FRAMES=1 node --test scripts/tests/s31_explode_luxmc.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { structTest, framesTest, V, L } from './s31_frames.mjs';

const X = createRequire(import.meta.url)('../../engine/explode.js');

const CASES = [
  ['luxury_outro', V, { type: 'luxury_outro', t0: 1, t1: 5, cta: 'Theo dõi để xem phần tiếp' }],
  ['luxury_outro ngang', L, { type: 'luxury_outro', t0: 1, t1: 5, logo: 'Studio Mẫu', handle: '@studio.mau', cta: 'Liên hệ ngay' }],
  ['luxury_labels', V, { type: 'luxury_labels', t0: 1, t1: 5, dip: false, items: [{ x: 60, y: 680, l1: 'hồ bơi', l2: 'riêng', t: 1.3 }, { x: 660, y: 680, l1: 'bến du thuyền', l2: 'nội khu', t: 2.2 }] }],
  ['luxury_cutout', V, { type: 'luxury_cutout', t0: 1, t1: 5, bullets: ['tối giản', 'chủ động'], circle_at: .3, bullets_at: .6, shrink_at: 1.2, shrink_to: .7, title: 'Tên của bạn', title_at: 1.4, subtitle: 'một dòng giới thiệu', subtitle_at: 1.9 }],
  ['luxury_cutout không bullets', V, { type: 'luxury_cutout', t0: 1, t1: 5, shrink_at: false, title: 'Tên nhân vật', subtitle: 'giới thiệu', title_at: 1, subtitle_at: 1.5 }],
  ['mc_names', V, { type: 'mc_names', t0: 1, t1: 9, mode: 'first', hold: 3 }, 1.5],
  ['mc_names ngang', L, { type: 'mc_names', t0: 1, t1: 9, mode: 'first', hold: 3 }, 1.5],
  ['mc_topic', V, { type: 'mc_topic', t0: 1.2, t1: 9, episode: 'TẬP 12', chapters: [{ t: 1, title: 'AI có thay thế con người?' }, { t: 5, title: 'Lời khuyên cho người mới' }] }],
  ['mc_topic ngang', L, { type: 'mc_topic', t0: 1, t1: 9, episode: 'TẬP MỚI', chapters: [{ t: 1, title: 'Podcast hôm nay' }] }],
];

structTest('rã luxury_outro / labels / cutout, mc_names / topic', X, CASES);
framesTest('so khung luxury_outro / labels / cutout, mc_names / topic', X, CASES);

test('mc_names nhiều cú máy: mỗi cam một nhóm, tên đúng cam', () => {
  const s = { type: 'mc_names', t0: 0, t1: 12, mode: 'first', hold: 3, cams: [{ name: 'An', title: 'Host' }, { name: 'Bình', title: 'Khách' }], cuts: [{ t: 0, cam: 0 }, { t: 4, cam: 1 }, { t: 8, cam: 0 }] };
  const r = X.explode(s, { W: 720, H: 1280, grp: 'g1' }), tx = r.elements.filter(e => e.type === 'text').map(e => e.lines[0].text);
  assert.ok(tx.includes('An') && tx.includes('Bình') && tx.includes('Host'));
  assert.equal(tx.filter(t => t === 'An').length, 1);
});

test('mc_topic nhiều chương: mỗi chương một khoảng thời gian riêng', () => {
  const s = { type: 'mc_topic', t0: 0, t1: 10, chapters: [{ t: 0, title: 'A' }, { t: 4, title: 'B' }, { t: 7, title: 'C' }] };
  const r = X.explode(s, { W: 720, H: 1280, grp: 'g1' }), t = r.elements.filter(e => e.type === 'text' && ['A', 'B', 'C'].includes(e.lines[0].text));
  assert.deepEqual(t.map(e => [e.t0, e.t1]), [[0, 4], [4, 7], [7, 10]]);
});

test('luxury_labels / cutout giữ module không chữ (C44)', () => {
  const l = X.explode({ type: 'luxury_labels', t0: 1, t1: 5, items: [{ x: 60, y: 680, l1: 'a', l2: 'b' }] }, { W: 720, H: 1280, grp: 'g1' }).elements.find(e => e.type === 'luxury_labels');
  assert.deepEqual(l.items, []);
  const c = X.explode({ type: 'luxury_cutout', t0: 1, t1: 5, bullets: ['x'], title: 'T', subtitle: 'S' }, { W: 720, H: 1280, grp: 'g1' }).elements.find(e => e.type === 'luxury_cutout');
  assert.equal(c.title, ''); assert.equal(c.subtitle, ''); assert.deepEqual(c.bullets, []); assert.equal(c.x, 360 - 95);
});
