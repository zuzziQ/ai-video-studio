// S31 M222: bộ chuyển gói bubble, luxury, Hype Cam, podcast (engine/explode/{bubble,luxury,hypecam,podcast}.js).
// Ca lấy tham số từ scene thật của ai-bubble-prompt, bh-bubble-chot-don, cs-toi-gian-sang-trong, ai-hype-cam-ngang,
// khac-podcast-studio-vang (t0 / t1 dời về 1 / 5). So khung chạy tay: S31_FRAMES=1 node --test scripts/tests/s31_explode_misc.test.mjs
import { createRequire } from 'node:module';
import { structTest, framesTest, V, L } from './s31_frames.mjs';

const X = createRequire(import.meta.url)('../../engine/explode.js');
const CASES = [
  ['hook_card', V, { type: 'hook_card', t0: 1, t1: 5, screen: { broll: { template: 'ticker', pal: 'ember', items: ['SALE', 'DEAL', 'HÔM NAY'] } },
    lines: [{ text: 'DEAL HỜI', t: 1, style: 'white', size: 46, y: 548, anim: 'slide_l' }, { text: 'CHỈ HÔM NAY', t: 1.5, style: 'yellow', size: 46, y: 602, anim: 'fly', from_y: 712 }] }],
  ['spotlight', V, { type: 'spotlight', t0: 1, t1: 5, lines: [{ text: 'GIẢM 50%', t: 1.1, style: 'yellow', size: 84, y: 685, anim: 'tumble' }, { text: 'ĐƠN ĐẦU TIÊN', t: 1.5, style: 'white', size: 50, y: 610, anim: 'slide_r' }],
    sticker: { src: '⏰', t: 1.7, from: 'up', y: 960 } }],
  ['follow_cta', V, { type: 'follow_cta', t0: 1, t1: 5, keep: true, label: 'Follow', keyword: { text: 'PROMPT', t: 2.2 } }],
  ['luxury_callout', V, { type: 'luxury_callout', t0: 1, t1: 5, icon: 'warn', l1: 'ít hơn', l2: 'nhưng tốt hơn', l1_at: .55, l2_at: 1.1 }],
  ['luxury_diamonds', V, { type: 'luxury_diamonds', t0: 1, t1: 5, items: [{ text: 'tập trung', t: 1.07 }, { text: 'bền vững', t: 1.79 }] }],
  ['kinetic', L, { type: 'kinetic', t0: 1, t1: 5, x: 60, y: 400, label: 'Chỉ cần', label_words: [{ w: 'Chỉ', t: 1 }, { w: 'cần', t: 1.2 }], hero: '1 CÂU LỆNH', hero_t: 1.6, hero_size: 76, sub: 'là xong cả video', sub_t: 2.3 }],
  ['mega', L, { type: 'mega', t0: 1, t1: 5, text: 'THẬT <em>KHÔNG?</em>', align: 'center', y: 42, size: 120 }],
  ['stamp', L, { type: 'stamp', t0: 1, t1: 5, text: 'TỰ ĐỘNG 100%', x: 60, y: 420, rot: -8 }],
  ['checklist_panel', L, { type: 'checklist_panel', t0: 1, t1: 7, label: 'AI tự làm hết', hero: 'MỌI BƯỚC', items: [{ text: 'Cắt lặng', t: 1.6, win: { type: 'trim', from: 125, to: 71 } }, { text: 'Phụ đề', t: 2.8, win: { type: 'waves' } }] }],
  ['stickers', L, { type: 'stickers', t0: 1, t1: 4, items: [{ e: '🤖', x: 1080, y: 90, size: 95, t: 1.1 }, { e: '🎬', x: 1150, y: 330, size: 90, t: 1.3 }] }, 1.5],
  ['end_card', L, { type: 'end_card', t0: 1, t1: 5, label: 'Video này được edit', text: '100% BỞI AI', fade_out: .7 }],
  ['podcast_tag', V, { type: 'podcast_tag', t0: 1, t1: 5, text: 'Podcast · Tập mới', x: 360, y: 64, size: 18 }],
  ['podcast_chips', V, { type: 'podcast_chips', t0: 1, t1: 5, mode: 'flow', items: ['Ý một', 'Ý hai', 'Ý ba'], stagger: 1, x: 360, y: 800, size: 22 }, 2.8],
  ['podcast_chips q', V, { type: 'podcast_chips', t0: 1, t1: 5, mode: 'q', items: ['Bắt đầu', { text: 'Ở đâu', icon: 'clock' }], stagger: .5, size: 22 }],
  ['podcast_lockup', V, { type: 'podcast_lockup', t0: 1, t1: 5, l1: 'Chương trình', l2: 'TÊN PODCAST', l3: 'TẬP 01', rule: 210, x: 360, y: 230, size: 52 }],
  ['podcast_myth', V, { type: 'podcast_myth', t0: 1, t1: 5, text: 'Hiểu lầm phổ biến (ví dụ)', strike: .6, x: 360, y: 760, size: 26 }],
  ['podcast_bigtype', V, { type: 'podcast_bigtype', t0: 1, t1: 5, kicker: 'Điều quan trọng', big: 'Kiên trì', sub: 'hơn là |tài năng|', x: 360, y: 205, size: 92 }],
  ['podcast_cta', V, { type: 'podcast_cta', t0: 1, t1: 5, text: 'NGHE TẬP ĐẦY ĐỦ', sub: 'Link ở phần mô tả', x: 360, y: 830, size: 31, keep: true }],
];

structTest('S31 M222: rã module gói bubble / luxury / Hype Cam / podcast', X, CASES);
// spotlight, checklist_panel vẽ camera (TL.aroll) → khung so trống không có aroll thì lỗi; chỉ kiểm cấu trúc
framesTest('S31 M222: so khung bubble / luxury / Hype Cam / podcast', X, CASES.filter(c => !/^(spotlight|checklist_panel)$/.test(c[0])));
