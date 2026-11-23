// S35 M239–M241: nối lõi nhóm chức năng (91_fxcat.core.js, FxCatCore) vào Studio để library.js dùng:
//   Studio.fxcat = { CATS, catOf(pack, item), CAPS, capName, capGroup, CAP_GROUPS, STK_CATS, stkCat }
//   panel Graphic ('gfx', library.js panelGfx): khối của gói chia 13 nhóm chức năng; panel Hiệu ứng ('fx') chỉ còn hiệu ứng khung hình;
//   panel Chữ (panelText) tên kiểu phụ đề theo dáng; panel Sticker (panelSticker) 10 danh mục.
// Không thêm vùng thả file mới (kéo thả khối vẫn qua data-fx của library.js, 65_drop.core.js).
'use strict';
(() => {
  const S = window.Studio, C = window.FxCatCore;
  if (!S || !C) return;
  S.fxcat = C;
})();
