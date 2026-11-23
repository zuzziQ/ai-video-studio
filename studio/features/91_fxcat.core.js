// S35 M239–M241: lõi thuần của panel Graphic (nhóm chức năng của 500+ khối gói), bảng tên kiểu phụ đề theo dáng và danh mục Sticker.
// Không DOM: window.FxCatCore / Node (scripts/tests/s35_panels.test.mjs). Giao diện ở 91_fxcat.js.
//   CATS            [{ id, name, icon }]  13 nhóm chức năng, thứ tự hiện trên chip
//   catOf(pack, it) → id nhóm của một khối: gói HyperFrames (hf_*) map thẳng; còn lại theo bảng luật có thứ tự trên it.type
//                     (không khớp thì thử it.label, vẫn không khớp = 'deco')
//   CAPS            { id kiểu phụ đề: [nhóm, tên theo dáng] }; CAP_GROUPS [{ id, name }]; capName(id), capGroup(id)
//   STK_CATS        [{ id, name, list: [emoji] }] 10 danh mục Sticker; stkCat(ch) → id (bỏ dấu chọn biểu cảm FE0F khi so)
'use strict';
(function (root) {
  const CATS = [
    { id: 'title', name: 'Tiêu đề & logo', icon: 'ti-heading' },
    { id: 'name', name: 'Tên & nhãn', icon: 'ti-tag' },
    { id: 'data', name: 'Số liệu & biểu đồ', icon: 'ti-chart-bar' },
    { id: 'list', name: 'Danh sách & bước', icon: 'ti-list-numbers' },
    { id: 'quote', name: 'Trích dẫn & bình luận', icon: 'ti-quote' },
    { id: 'note', name: 'Chú thích & con trỏ', icon: 'ti-pointer' },
    { id: 'media', name: 'Ảnh, sản phẩm & màn hình', icon: 'ti-photo' },
    { id: 'frame', name: 'Khung & bố cục', icon: 'ti-frame' },
    { id: 'trust', name: 'Niềm tin & chốt đơn', icon: 'ti-shield-check' },
    { id: 'cta', name: 'Kêu gọi & kết', icon: 'ti-speakerphone' },
    { id: 'trans', name: 'Lớp phủ chớp / gạt', icon: 'ti-transition-right' },
    { id: 'bg', name: 'Nền & lớp phủ', icon: 'ti-texture' },
    { id: 'deco', name: 'Trang trí', icon: 'ti-confetti' },
  ];
  // 8 gói HyperFrames đã chia sẵn theo chức năng
  const HF = { hf_sp: 'media', hf_so: 'data', hf_tin: 'trust', hf_logo: 'title', hf_lt: 'name', hf_note: 'note', hf_ct: 'trans', hf_nen: 'bg' };
  // Luật có thứ tự: khớp ĐẦU TỪ của một đoạn trong type (tách bằng _): "luxury_dip" → dip, "re_price" → price. Luật trước thắng.
  const RULES = [
    ['trans', /(^|[_ ])(flash|dip|zoomblur|wipe|sting|rewind|freeze|turn|flap|zoomcut|blackout|iris|light|switch|slowmo)/],
    ['cta', /(^|[_ ])(cta|end|outro|follow|coupon|verdict|credits)/],
    ['bg', /(^|[_ ])(scrim|mood|bg|black|wave|pulse)/],
    ['frame', /(^|[_ ])(frame|letterbox|split|pip|grid|screen|chrome|backdrop|facecam|focus|window|zoomfocus|cutout)/],
    ['data', /(^|[_ ])(counter|stat|chart|bars|compare|score|price|progress|loan|data|poll|rating|timer|slider|cells|line|number|grade)/],
    ['list', /(^|[_ ])(list|steps?|keypoint|rows|checklist|amenities|specs|proscons|timeline|recap|podium|item|pillars|rundown|cards|board|chips|diagram|floorplan)/],
    ['quote', /(^|[_ ])(quote|comment|tweet|imessage|article|myth|question(?!_marks)|answer|term|code|lesson|memory|quiz|prompt|reveal)/],
    ['note', /(^|[_ ])(callout|pointer|cursor|click|highlight|annotate|marker|marks|arrows|keys|target|spotlight|ring|pen|mic|note|doodle)/],
    ['media', /(^|[_ ])(photo|gallery|polaroid|mosaic|slideshow|collage|shots|film|product|unbox|ui|phone|media|page|instructor|map|portrait|broll|agent|clips|world|sheet|doc|suspect|os|toggle|notifs|select|card)/],
    ['name', /(^|[_ ])(lowerthird|names|tag|label|labels|strap|badge|location|source|chip|logochip|pill|reaction|topic|live|ticker|slab)/],
    ['title', /(^|[_ ])(title|intro|hook|bigtype|headline|numeral|word|words|slam|kinetic|type|led|text|lockup|chapter|keyword|heavy|punch|breaking|logo)/],
    ['deco', /(^|[_ ])(emoji|sticker|stickers|stamp|diamonds|orbit|mega|tape|scatter|hud|waveform|decode|draw|rise)/],
  ];
  const test = s => { const t = String(s || '').toLowerCase(); for (const [id, re] of RULES) if (re.test(t)) return id; return ''; };
  function catOf(pack, it) {
    if (pack && HF[pack.id]) return HF[pack.id];
    return test(it && it.type) || test(it && it.label) || 'deco';
  }

  // ---------- M240: kiểu phụ đề theo dáng ----------
  const CAP_GROUPS = [
    { id: 'use', name: 'Hợp gói đang dùng' },
    { id: 'plain', name: 'Cơ bản (chữ nổi, không nền)' },
    { id: 'box', name: 'Có hộp nền' },
    { id: 'glow', name: 'Phát sáng / neon' },
    { id: 'press', name: 'Báo chí & tạp chí' },
    { id: 'anim', name: 'Hiệu ứng động' },
  ];
  // S35 M249: tên đặt lại sau khi áp từng kiểu lên dự án mẫu và xem ảnh dựng thật (màu là màu mặc định khi chưa có thương hiệu)
  const CAPS = {
    // Cơ bản
    slate: ['plain', 'Chữ trắng nhỏ, hiện dần từng từ'], tiktok: ['plain', 'Chữ đậm, từ đang đọc vàng'],
    review: ['plain', 'Chữ viền đen, từ đang đọc hộp xanh, từ khoá hộp vàng'], greenscreen: ['plain', 'Chữ viền dày, từ khoá hộp đỏ'],
    qa: ['plain', 'Chữ viền mực, từ đang đọc ô vàng'], luxury: ['plain', 'Chữ trắng nảy từng từ, số to'],
    kinetic: ['plain', 'Chữ đậm trồi từng từ'], cinema: ['plain', 'Chữ nhỏ mảnh, thanh lịch'],
    mt_seoul: ['plain', 'Chữ thường nhỏ mờ vào, nhấn serif nghiêng'], mt_vec: ['plain', 'Chữ thường trồi từ mờ, nhấn vàng nghiêng'],
    ex_os: ['plain', 'Chữ thường mờ vào, nhấn nghiêng'], ex_stan: ['plain', 'Chữ thường nhỏ, bóng nhẹ'],
    ex_deck: ['plain', 'Chữ nhỏ ở trên khung, mọc dần'], ex_pp: ['box', 'Thẻ tối mờ lớn, chữ trắng giữa'],
    mt_pov: ['plain', 'Chữ đậm, từ đang đọc khối xanh chanh'], print_kdoc: ['plain', 'Chữ nhỏ giãn cách'],
    beatslide: ['plain', 'CHỮ HOA ĐẬM, từ nảy theo nhịp'], topn: ['plain', 'CHỮ HOA, từ đang đọc khối vàng'],
    // Có hộp nền
    course: ['box', 'Viên tối mờ, từ đang đọc ô màu'], keynote: ['box', 'Hộp tối bo tròn, từ khoá vàng'],
    podcast: ['box', 'Hộp tối bo tròn, từ đang đọc chuyển vàng'], multicam: ['box', 'Hộp tối, nhãn người đang nói'],
    split: ['box', 'Thanh tối mờ, từ khoá ô vàng'], screencast: ['box', 'Hộp tối, thanh gạch dưới từ đang đọc'],
    realestate: ['box', 'Dải xanh đậm, từ khoá serif vàng'], ex_board: ['box', 'Viên trắng, quét vàng từ đang đọc'],
    mt_result: ['box', 'Thẻ xanh đậm, một từ to'], bc_tele: ['box', 'Thanh đen cạnh vàng, một dòng'],
    print_dossier: ['box', 'Viên xanh đen, bóng đổ hồng'], print_paper: ['box', 'Hộp đen chữ HOA, đổi theo cụm'],
    u_bds_den_gold: ['box', 'Hộp đen kẻ vàng, nhấn nghiêng ánh kim'], u_studio_luoi_ai: ['box', 'Hộp chọn nét đứt, từ khoá hộp vàng'],
    hf_pill_karaoke: ['box', 'Viên thuốc karaoke'], hf_highlight_sweep: ['box', 'Hộp đỏ quét theo từ'],
    // Phát sáng / neon
    neon: ['glow', 'Neon từng hàng, từ khoá vàng hồng'], glow: ['glow', 'Chữ trắng quầng vàng'],
    hf_neon_glow: ['glow', 'Neon phát sáng'], hf_neon_accent: ['glow', 'Neon nhấn màu'],
    // Báo chí & tạp chí
    news: ['press', 'Dải xanh navy, thẻ đỏ, từ gạch đỏ'], bc_capnews: ['press', 'Mỗi dòng một hộp đen'],
    share: ['press', 'Chữ kem mềm, nhấn serif nghiêng'], print_swiss: ['press', 'Thẻ giấy sáng, chữ đen căn trái'],
    print_data: ['press', 'Chú thích hình trên giấy, serif'], hf_editorial_emphasis: ['press', 'Chữ mảnh giãn cách kiểu tạp chí'],
    // Hiệu ứng động
    transform: ['anim', 'Từ đang đọc đổ màu hồng sang vàng'], bc_holo: ['anim', 'Bảng HUD, vạch giọng nhảy'],
    hf_kinetic_slam: ['anim', 'Một từ HOA to đập vào'], hf_gradient_fill: ['anim', 'Chữ chuyển màu hồng tím'], hf_emoji_pop: ['anim', 'Emoji bật trên chữ'],
    hf_glitch_rgb: ['anim', 'Chữ HOA hộp đen, nhiễu RGB'], hf_particle_burst: ['anim', 'Pháo hạt từ khoá'], hf_clip_wipe: ['anim', 'Khối màu lau qua chữ'],
    hf_matrix_decode: ['anim', 'Chữ HOA giải mã kiểu Matrix'], hf_blend_difference: ['anim', 'Đảo màu theo nền'], hf_weight_shift: ['anim', 'Từ đang đọc đậm lên'],
    hf_texture: ['anim', 'Chữ HOA vân lửa cam'], hf_parallax_layers: ['anim', 'Chữ HOA nhiều lớp bóng'],
  };
  const capName = id => (CAPS[id] ? CAPS[id][1] : id);
  const capGroup = id => (CAPS[id] ? CAPS[id][0] : 'plain');

  // ---------- M241: danh mục Sticker ----------
  const W = s => s.split(' ');
  const STK_CATS = [
    { id: 'face', name: 'Cảm xúc', list: W('😂 🤣 😍 🥰 🤩 🤯 😱 😎 🤔 🫣 😅 🥳 😭 😡 😴 🤑 ❤️ 🧡 💙 💚 💜') },
    { id: 'hand', name: 'Tay & người', list: W('👏 👍 👎 🙏 💪 🤝 👉 👀 🫶 🗣️ 🧠') },
    { id: 'sign', name: 'Dấu & biểu tượng', list: W('🔥 💯 ✨ ⭐ 🌟 💡 ⚡ ✅ ❌ ⚠️ ❓ ❗ 📍 🎯') },
    { id: 'biz', name: 'Tiền & kinh doanh', list: W('💎 📈 📉 💰 💸 🪙 🛒 🛍️ 🏷️ 📦') },
    { id: 'home', name: 'Nhà & địa điểm', list: W('🏠 🏡 🏢 🔑 🗺️') },
    { id: 'tech', name: 'Công nghệ', list: W('📱 💻 🖥️ 🤖 🔒 🔍 💬 🔔 🎮 🧩') },
    { id: 'event', name: 'Sự kiện & đồ vật', list: W('🚀 👑 🎉 🏆 🥇 🎁 📣 🎬 🎵 🎤 📸 ⏰ 📅 📝 📚 🎓 ✍️ 📌 💄 👗') },
    { id: 'food', name: 'Đồ ăn', list: W('☕ 🍕 🍔 🧋') },
    { id: 'nature', name: 'Thiên nhiên & động vật', list: W('☀️ 🌙 🌈 🍀 🌸 🐶 🐱') },
    { id: 'trip', name: 'Du lịch & thể thao', list: W('✈️ 🚗 🏖️ 🏋️ 🧘') },
  ];
  const vs = ch => String(ch).replace(/️/g, '');
  const STK_MAP = new Map(STK_CATS.flatMap(c => c.list.map(ch => [vs(ch), c.id])));
  const stkCat = ch => STK_MAP.get(vs(ch)) || 'event';

  const api = { CATS, HF, RULES, catOf, CAP_GROUPS, CAPS, capName, capGroup, STK_CATS, stkCat };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FxCatCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
