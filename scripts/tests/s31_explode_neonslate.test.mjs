// S31 M222: rã module gói neon (engine/explode/neon.js) và slate (engine/explode/slate.js). Ca lấy từ mẫu thật:
// cs-neon-dem-khuya, ai-neon-cong-cu, cs-goc-nhin-slate, ai-tin-ai-slate, tt-tin-nhanh-slate. So khung: S31_FRAMES=1.
import { createRequire } from 'node:module';
import { structTest, framesTest, V } from './s31_frames.mjs';

const X = createRequire(import.meta.url)('../../engine/explode.js');
const CASES = [
  ['neon_bigtype', V, { type: 'neon_bigtype', t0: 1, t1: 5, text: 'SỰ THẬT', x: 360, y: 210, size: 104, color: '#FFFF6B' }],
  ['neon_bigtype 2 dòng', V, { type: 'neon_bigtype', t0: 1, t1: 5, text: 'BẠN NGHĨ\nSAO?', x: 360, y: 230, size: 84, color: '#FFBCFF', keep: true }],
  ['neon_counter', V, { type: 'neon_counter', t0: 1, t1: 5, from: 0, to: 90, unit: '%', icon: 'up', x: 360, y: 220, size: 86 }],
  ['neon_counter dài', V, { type: 'neon_counter', t0: 1, t1: 5, from: 0, to: 10, unit: 'X NHANH HƠN', icon: 'up', x: 360, y: 220, size: 80 }],
  ['neon_logochip', V, { type: 'neon_logochip', t0: 1, t1: 5, icon: 'si:openai', label: 'Công cụ 1', x: 250, y: 1010, size: 120, color: '#B388FF' }],
  ['led_text', V, { type: 'led_text', t0: 1, t1: 5, text: 'SỰ THẬT', y: 398, size: 74 }],
  ['led_text tin', V, { type: 'led_text', t0: 1, t1: 5, text: 'TIN NÓNG', y: 398, size: 74 }],
  ['neon_text', V, { type: 'neon_text', t0: 1, t1: 5, text: 'quá nhanh', y: 390, size: 84 }],
  ['media_card', V, { type: 'media_card', t0: 1, t1: 5, card: { x: 120, y: 372, w: 480, h: 270, r: 16 }, screen: { broll: { id: 'cong-nghe-moi--neural--ember' } },
    lines: [{ text: 'góc nhìn của mình', t: 1, style: 'clean', font: 'var(--sans)', italic: false, weight: 700, size: 24, y: 292 },
      { text: 'ĐIỀU ÍT AI NÓI', t: 1.5, style: 'grad_blue', font: 'var(--sans)', italic: false, weight: 900, size: 58, y: 336, anim: 'pop' }] }],
  ['title_card', V, { type: 'title_card', t0: 1, t1: 5, question: 'Bạn nghĩ sao?', keep: true }],
];
structTest('S31 M222: rã module neon / slate', X, CASES);
framesTest('S31 M222: so khung neon / slate', X, CASES);
