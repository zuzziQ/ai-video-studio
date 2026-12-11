// Lần đầu mở Studio (ROADMAP M83, references/studio.md): hướng dẫn 3 bước + trang chủ khi chưa mở dự án.
// - Hướng dẫn mở SAU màn Kiểm tra máy (01_setup.js, Studio.setupGate) khi $AVS_HOME/onboarding.json chưa done/skipped.
//   (a) Thương hiệu → /api/brands/save + /api/brands/logo (51_brands); (b) Kho → /api/kho/create|set|pick-folder|upload (12_workspace,
//   S12/M97: Kho của thương hiệu vừa lưu, không cần dự án đang mở)
//   + /api/products/save (53_products); (c) Mục đích → /api/onboarding (02_onboarding.mjs).
//   Bước (a) có "Gợi ý bằng AI" (trợ lý brand), bước (b) có "Điền bằng AI" (trợ lý product): 05_assist.js, M91. Chỉ ghi khi bấm Nhận.
// - Trang chủ (#onb-home): các cách bắt đầu, mỗi thẻ mở đúng luồng có sẵn (Video mới, Mẫu, Cắt clip từ video dài, Hàng loạt, Kênh tự động)
//   + dự án gần đây. Tự hiện khi chưa mở dự án; nút nhà trên thanh trên mở lại. Studio.openOnboarding() / Studio.openHome().
//   S49 M388: một ô thả video duy nhất; hộp Dự án mới chọn "Tôi tự dựng" (N video → 1 dự án) hoặc "AI làm hết" (N video → N
//   thành phẩm, /api/autopilot/enqueue). Hàng đợi + video kênh chờ duyệt là một khối chỉ hiện khi có việc; thanh trên có chỉ báo
//   việc nền (15_autopilot.js). S19 M136: dự án gần đây là lưới thẻ có ảnh bìa (/api/onboarding/thumb?i=, tạo nền ở
//   scripts/home_cards.mjs), thời lượng, Kho, sửa lần cuối, đã xuất, dấu đang mở trên thanh tab; tìm theo tên, lọc theo thương hiệu.
// - S26 M188: đã có thương hiệu thì hướng dẫn không tự mở nữa; trang chủ có mục Thương hiệu: mỗi thương hiệu một thẻ (Video mới chọn
//   sẵn thương hiệu đó, Dự án lọc dự án gần đây, Mẫu mở thư viện mẫu của thương hiệu (S27 M189), Sửa), thẻ "Thương hiệu mới" mở hướng dẫn trống. Tạo / sửa từ thẻ chỉ có 2 bước (Thương hiệu, Kho).
// - S17 M125: Studio mở không kèm dự án (không còn dự án mẫu tự tạo). Chưa có thương hiệu: trang chủ nhắc bước Chuẩn bị và tự mở
//   hướng dẫn ở bước Thương hiệu (một lần mỗi phiên trình duyệt); "Xem thử dự án mẫu" chép sample/clip-mau rồi mở (/api/onboarding/sample).
// - S41 M265 (docs/plans/S41-gon-ro-de-dung.md): trang chủ kiểu CapCut: bộ chọn thương hiệu + "Thương hiệu mới" (hộp nhỏ, chỉ ghi khi
//   bấm Tạo) ở đầu; hàng đầu "Dự án mới" (thả / chọn một hay nhiều video → hộp khổ + thương hiệu → màn dựng; nhiều video đi bảng Ghép
//   cảnh quay Studio.mergeTakes của M266 nếu có) + "Mở thư mục…"; dải thẻ nhỏ cho cách khác (Dựng theo mẫu = chọn mẫu trước,
//   Dựng trước khi quay, Tách từ video dài, Hàng loạt); ngay dưới là Dự án gần đây (⋯ Mở thư mục / Gỡ khỏi danh sách). Hộp hướng dẫn
//   không tự mở nữa, có X; mở lại không ghi skipped, "Tiếp" chỉ lưu khi có thay đổi ("Lưu và tiếp"). Lần đầu vào màn dựng: 4 coachmark
//   không chặn (02_tour.core.js), nhớ ở onboarding.json (tour), "Xem lại hướng dẫn" ở menu ⋯.
'use strict';
(() => {
  const { esc, api, toast } = Studio;
  const PURPOSES = [
    ['bds', 'ti-building-estate', 'Bất động sản', 'BĐS'], ['khoahoc', 'ti-school', 'Khoá học', 'Khoá học'],
    ['banhang', 'ti-shopping-bag', 'Bán hàng', 'Bán hàng'], ['review', 'ti-star', 'Review', 'Review'],
    ['chiase', 'ti-message-circle', 'Chia sẻ kinh nghiệm', 'Chia sẻ'], ['tintuc', 'ti-news', 'Tin tức', 'Tin tức'],
    ['doanhnghiep', 'ti-building', 'Doanh nghiệp', 'Doanh nghiệp'], ['khac', 'ti-dots', 'Việc khác', 'Khác']];
  // M167 (C33): chỉ hai khổ soạn; vuông 1:1 là bản xuất thêm (Xuất → Xuất thêm khổ), không còn là khổ của dự án
  const ASPECTS = [['9:16', 'Dọc 9:16', 'TikTok, Reels, Shorts'], ['16:9', 'Ngang 16:9', 'YouTube, Facebook']];
  const PLATFORMS = [['tiktok', 'ti-brand-tiktok', 'TikTok'], ['youtube', 'ti-brand-youtube', 'YouTube'], ['facebook', 'ti-brand-facebook', 'Facebook'],
    ['instagram', 'ti-brand-instagram', 'Instagram'], ['zalo', 'ti-message-dots', 'Zalo']];
  const STEPS = ['Thương hiệu', 'Kho', 'Mục đích'];
  let ST = null, W = null, HOME = null, TPLS = null;

  const css = document.createElement('style');
  css.textContent = `
  .onb-ov { position: fixed; inset: 0; z-index: 9000; display: flex; align-items: center; justify-content: center; padding: 16px;
    background: color-mix(in srgb, var(--bg0) 72%, transparent); backdrop-filter: blur(4px); }
  .onb-card { width: min(640px, 100%); max-height: calc(100vh - 32px); display: flex; flex-direction: column; background: var(--bg2); border: 1px solid var(--line2); border-radius: var(--r); overflow: hidden; }
  .onb-head { padding: 20px 24px 12px; }
  .onb-prog { display: flex; gap: 4px; margin-bottom: 12px; } .onb-prog i { flex: 1; height: 4px; border-radius: 4px; background: var(--bg4); } .onb-prog i.on { background: var(--acc); }
  .onb-kick { font-size: 12px; color: var(--tx3); margin: 0 0 4px; }
  .onb-head h2 { margin: 0; font-size: 22px; line-height: 1.3; } .onb-head p { margin: 4px 0 0; font-size: 13px; color: var(--tx2); }
  .onb-body { padding: 8px 24px 16px; overflow-y: auto; font-size: 13px; }
  .onb-foot { display: flex; gap: 8px; align-items: center; padding: 12px 24px; border-top: 1px solid var(--line); background: var(--bg1); }
  .onb-foot button { font-size: 13px; padding: 8px 16px; } .onb-foot .grow { flex: 1; }
  .onb-f { margin: 12px 0 0; } .onb-f > label { display: block; font-size: 12px; font-weight: 600; color: var(--tx); margin-bottom: 4px; }
  .onb-f > label em { font-style: normal; color: var(--tx3); font-weight: 400; }
  .onb-f input:not([type=color]), .onb-f textarea { width: 100%; padding: 8px 12px; font-size: 13px; background: var(--bg1); border: 1px solid var(--line2); border-radius: var(--r); }
  .onb-f textarea { min-height: 64px; resize: vertical; }
  .onb-f input:focus, .onb-f textarea:focus { outline: none; border-color: var(--acc-line); }
  .onb-hint { margin: 4px 0 0; font-size: 12px; color: var(--tx3); line-height: 1.4; } .onb-lead { margin: 0 0 8px; }
  .onb-tip { display: inline-flex; vertical-align: -2px; margin-left: 4px; color: var(--tx3); cursor: help; border-radius: 50%; } .onb-tip:hover, .onb-tip:focus-visible { color: var(--tx); outline: none; }
  .onb-tip .ti { font-size: 14px; }
  .onb-err { margin: 12px 0 0; font-size: 12px; color: var(--bad); display: flex; gap: 4px; align-items: center; } .onb-err:empty { display: none; }
  .onb-kit { margin-top: 12px; padding-top: 4px; border-top: 1px solid var(--line2); } .onb-kit-h { margin: 8px 0 0; font-size: 12px; font-weight: 700; color: var(--tx2); }
  .onb-kit input[type=color] { width: 100%; height: 32px; padding: 2px; background: var(--bg1); border: 1px solid var(--line2); border-radius: var(--r); }
  .onb-g2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 12px; } .onb-g3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0 12px; }
  .onb-drop { display: flex; align-items: center; gap: 12px; padding: 12px; border: 1px dashed var(--line3); border-radius: var(--r); background: var(--bg1); cursor: pointer; color: var(--tx2); font-size: 13px; }
  .onb-drop:hover, .onb-drop.over { border-color: var(--acc); color: var(--tx); } .onb-drop.off { opacity: .5; cursor: default; pointer-events: none; }
  .onb-drop > .ti { font-size: 22px; color: var(--tx3); } .onb-drop b { display: block; color: var(--tx); font-size: 13px; font-weight: 600; } .onb-drop span { font-size: 12px; color: var(--tx3); }
  .onb-logo { width: 56px; height: 56px; flex: none; border-radius: var(--r); background: var(--bg3); display: flex; align-items: center; justify-content: center; overflow: hidden; }
  .onb-logo img { width: 100%; height: 100%; object-fit: contain; }
  .onb-sw { display: flex; gap: 8px; align-items: center; } .onb-sw input[type=color] { width: 40px; height: 32px; padding: 0; border: 1px solid var(--line2); border-radius: var(--r); background: none; cursor: pointer; }
  .onb-nosw { width: 40px; height: 32px; border: 1px dashed var(--line3); border-radius: var(--r); background: var(--bg1); }
  .onb-kho { cursor: default; } .onb-kho:hover { border-color: var(--line3); color: var(--tx2); } .onb-kp { min-width: 0; flex: 1; } .onb-kp b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .onb-kacts { margin-top: 8px; } .onb-sw #onb-kdir { flex: 1; min-width: 0; }
  .onb-files { list-style: none; margin: 8px 0 0; padding: 0; font-size: 12px; } .onb-files li { display: flex; gap: 8px; align-items: center; padding: 4px 0; color: var(--tx2); }
  .onb-files li .nm { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .onb-files .ok { color: var(--ok); } .onb-files .bad { color: var(--bad); }
  .onb-pick { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .onb-pick button, .onb-seg button, .onb-chips button { flex-direction: column; justify-content: center; gap: 4px; padding: 12px 8px; font-size: 12px; border-radius: var(--r); background: var(--bg1); color: var(--tx2); text-align: center; }
  .onb-pick button .ti { font-size: 22px; } .onb-pick button.on, .onb-seg button.on, .onb-chips button.on { border-color: var(--acc); color: var(--tx); background: var(--acc-soft); }
  .onb-seg { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; } .onb-seg small { font-size: 12px; color: var(--tx3); }
  .onb-seg.onb-mode { grid-template-columns: repeat(2, minmax(0, 1fr)); } .onb-mode small { white-space: normal; }
  .onb-qlink { margin-top: 4px; }
  .onb-chips { display: flex; flex-wrap: wrap; gap: 8px; } .onb-chips button { flex-direction: row; padding: 8px 12px; }
  .onb-note { margin: 16px 0 0; padding: 12px; border-radius: var(--r); background: var(--bg1); border: 1px solid var(--line); font-size: 12px; color: var(--tx2); display: flex; gap: 8px; line-height: 1.5; }
  .onb-note .ti { color: var(--tx3); }
  .onb-saved { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
  .onb-saved li { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: var(--r); background: var(--bg1); border: 1px solid var(--line); font-size: 13px; line-height: 1.45; }
  .onb-saved li > div { flex: 1; min-width: 0; overflow-wrap: anywhere; } .onb-saved small { display: block; color: var(--tx3); font-size: 12px; margin-top: 2px; }
  .onb-saved .ti { color: rgb(var(--color-success)); margin-top: 2px; } .onb-saved li.warn .ti { color: rgb(var(--color-warning)); }
  /* Trang chủ theo khung New LC (D:/ai/New-LC-Management/DESIGN.md mục 3): nền canvas, một app-shell bo 24 px gồm thanh bên
     (bộ chuyển thương hiệu, menu cách bắt đầu) và phần chính (đầu trang, hero-banner navy, khối bo 16 px). Màu lấy từ token nên theo cả nền sáng lẫn tối. */
  /* thanh trên của editor nằm khuất dưới trang chủ: không cho nó kéo rộng trang trên điện thoại */
  body:has(#onb-home) #top { min-width: 0; overflow: hidden; }
  #onb-home { position: fixed; inset: 0; z-index: 40; overflow-y: auto; background: var(--bg0); padding: 16px; box-sizing: border-box; }
  #onb-home .in { max-width: 1680px; box-sizing: border-box; display: grid; grid-template-columns: 248px minmax(0, 1fr); min-height: 100%; margin: 0 auto; background: var(--bg1); border: 1px solid var(--line); border-radius: var(--radius-shell); box-shadow: var(--shadow-raised); }
  #onb-home .hside { display: flex; flex-direction: column; gap: 16px; min-width: 0; padding: 16px 12px; border-right: 1px solid var(--line); }
  #onb-home .hmain { display: flex; flex-direction: column; gap: 16px; min-width: 0; padding: 20px 24px 24px; }
  #onb-home .brsel { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 8px; align-items: center; padding: 12px; border: 1px solid var(--line); border-radius: var(--radius-card); font-size: 12px; color: var(--tx2); }
  #onb-home .brsel label { order: -1; grid-column: 1 / -1; font-weight: 700; color: var(--tx3); }
  #onb-home .brsel select { grid-column: 2; min-width: 0; width: 100%; height: 32px; font-size: 13px; border-radius: var(--radius-control); }
  #onb-home .brsel .lg { grid-column: 1; width: 32px; height: 32px; border-radius: var(--radius-control); background: var(--bg3); overflow: hidden; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; color: rgb(var(--color-fg-on-media)); }
  #onb-home .brsel .lg[hidden] ~ select { grid-column: 1 / 3; }
  #onb-home .brsel .lg img { width: 100%; height: 100%; object-fit: contain; background: var(--bg1); }
  #onb-home .brsel [data-h="bedit"] { grid-column: 3; height: 32px; }
  #onb-home .brsel [data-h="bnew"] { grid-column: 1 / -1; height: 32px; justify-content: center; font-size: 12px; border-radius: var(--radius-control); }
  #onb-home .brsel [hidden] { display: none; }
  #onb-home .strip, #onb-home .links { display: flex; flex-direction: column; gap: 2px; }
  #onb-home .links { margin-top: auto; padding-top: 12px; border-top: 1px solid var(--line); }
  #onb-home .grp { margin: 12px 12px 4px; font-size: 12px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: var(--tx3); }
  #onb-home .chip, #onb-home .navon, #onb-home .links button { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 10px; min-height: 36px; padding: 6px 12px; border-radius: var(--radius-control); font-size: 13px; font-weight: 500; color: var(--tx2); }
  #onb-home .chip, #onb-home .links button { cursor: pointer; }
  #onb-home .chip:not(.on):hover, #onb-home .links button:hover { background: var(--color-hover); color: var(--tx); }
  #onb-home .chip:focus-visible, #onb-home .links button:focus-visible { outline: 2px solid rgb(var(--color-focus)); outline-offset: -2px; }
  #onb-home .chip.on { background: var(--color-selected-bg); color: var(--color-selected-fg); font-weight: 700; }
  #onb-home .navon { background: var(--color-selected-bg); color: var(--color-selected-fg); font-weight: 700; }
  #onb-home .chip .ti, #onb-home .navon .ti, #onb-home .links .ti { flex: none; font-size: 18px; }
  #onb-home .hd { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding-bottom: 16px; border-bottom: 1px solid var(--line); } #onb-home .hd .grow { flex: 1; min-width: 200px; }
  #onb-home h1 { margin: 0; font-size: var(--text-xl); font-weight: 700; letter-spacing: -.01em; } #onb-home .sub { margin: 2px 0 0; color: var(--tx2); font-size: 12px; }
  #onb-home .hd button { height: 36px; font-size: 13px; border-radius: var(--radius-control); } #onb-home .hopen.busy { pointer-events: none; opacity: .7; }
  #onb-home .hnew { box-sizing: border-box; cursor: pointer; display: flex; align-items: center; gap: 20px; flex-wrap: wrap; min-height: 160px; padding: 24px 28px; border-radius: var(--radius-card); border: 2px dashed transparent; color: rgb(var(--color-accent-fg)); background-color: rgb(var(--navy-700)); background-image: radial-gradient(circle at 80% 15%, rgb(var(--navy-400) / .55) 0%, transparent 55%); box-shadow: var(--shadow-accent); }
  #onb-home .hnew:hover, #onb-home .hnew.over, #onb-home .hnew:focus-visible { border-color: rgb(var(--color-accent-fg) / .7); outline: none; }
  #onb-home .hnew .ic { width: 56px; height: 56px; flex: none; border-radius: var(--radius-card); display: flex; align-items: center; justify-content: center; background: rgb(var(--color-white) / .16); border: 1px solid rgb(var(--color-white) / .35); }
  #onb-home .hnew .ic .ti { font-size: 28px; }
  #onb-home .hnew .htx { flex: 1; min-width: 220px; } #onb-home .hnew b { display: block; font-size: 22px; margin-bottom: 4px; } #onb-home .hnew p { margin: 0; font-size: 13px; line-height: 1.5; max-width: 60ch; }
  #onb-home .hnew .hacts { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 14px; }
  #onb-home .hnew .go, #onb-home .hnew .alt { box-sizing: border-box; display: inline-flex; align-items: center; gap: 8px; min-height: 36px; padding: 6px 16px; border-radius: var(--radius-control); font-size: 13px; font-weight: 700; cursor: pointer; }
  #onb-home .hnew .go { background: rgb(var(--color-white)); color: rgb(var(--navy-700)); }
  #onb-home .hnew .alt { background: rgb(var(--color-white) / .12); border: 1px solid rgb(var(--color-white) / .4); color: rgb(var(--color-white)); }
  #onb-home .hnew .alt:hover { background: rgb(var(--color-white) / .22); }
  #onb-home .strip .ac-new[hidden] { display: none; } #onb-home .strip .ac-new { margin-left: auto; padding: 1px var(--space-2); border-radius: var(--radius-pill); background: rgb(var(--color-accent)); color: rgb(var(--color-white)); font-size: var(--text-2xs); font-weight: 700; white-space: nowrap; }
  #onb-home h3 { margin: 0; font-size: 15px; color: var(--tx); font-weight: 700; }
  /* S49 M388: khối việc nền (hàng đợi Tự lái + video kênh chờ duyệt), chỉ hiện khi có việc */
  #onb-home .hq[hidden], #onb-home .hq [hidden] { display: none; }
  #onb-home .hq-hd { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; } #onb-home .hq-hd .hq-t { flex: 1; min-width: 200px; }
  #onb-home .hq-sum { margin: 2px 0 0; font-size: 12px; color: var(--tx2); }
  #onb-home .hq-hd button { height: 32px; font-size: 12px; border-radius: var(--radius-control); }
  #onb-home .hq-list { list-style: none; margin: 8px 0 0; padding: 0; font-size: 12px; }
  #onb-home .hq-list li { display: flex; align-items: center; gap: 8px; padding: 8px 0 0; color: var(--tx2); }
  #onb-home .hq-list .ti { flex: none; font-size: 16px; color: var(--tx3); }
  #onb-home .hq-list .hq-run .ti { color: var(--acc); } #onb-home .hq-list .hq-done .ti { color: var(--ok); } #onb-home .hq-list .hq-err .ti { color: var(--bad); }
  #onb-home .hq-nm { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--tx); font-weight: 600; }
  #onb-home .hq-st { flex: none; max-width: 50%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* S19 M136: dự án gần đây thành lưới thẻ có ảnh bìa (như màn dự án của CapCut / Premiere), tìm theo tên, lọc theo thương hiệu */
  /* S48 M368: lưới dự án gần đây dùng thẻ video chung (features/01_vcard.js, kiểu dáng ở đó); ở đây chỉ đổi khung và chip đang chọn cho khớp New LC */
  #onb-home .hblk { min-width: 0; padding: 16px; border: 1px solid var(--line); border-radius: var(--radius-card); box-shadow: var(--shadow-card); }
  #onb-home .rhd { display: flex; align-items: center; margin: 0 0 12px; } #onb-home .rhd h3 { flex: 1; min-width: 120px; }
  #onb-home .vc { --vh: 184px; }
  #onb-home .vc .vbar input[type=search] { background: var(--bg1); border: 1px solid rgb(var(--color-control-border)); border-radius: var(--radius-control); color: var(--tx); padding: 0 12px; }
  #onb-home .vc .vbar select { background-color: var(--bg1); border-radius: var(--radius-control); }
  #onb-home .vc .vchips button.on { background: var(--acc2); border-color: transparent; color: rgb(var(--color-accent-fg)); }
  #onb-home .vc .vchips button.on small { color: inherit; }
  #onb-home .empty { font-size: 12px; color: var(--tx3); padding: 12px; border: 1px dashed var(--line2); border-radius: var(--radius-control); }
  #onb-home .prep { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; padding: 12px 16px; border-radius: var(--radius-card); background: var(--acc-soft); border: 1px solid var(--acc-line); font-size: 13px; color: var(--tx); }
  #onb-home .prep .ti { font-size: 20px; color: var(--acc); flex: none; } #onb-home .prep div { flex: 1; min-width: 200px; } #onb-home .prep small { display: block; color: var(--tx2); font-size: 12px; margin-top: 2px; }
  #onb-home .prep button { flex: none; font-size: 12px; }
  .onb-menu { position: fixed; z-index: 9100; min-width: 180px; padding: 4px; background: var(--bg2); border: 1px solid var(--line2); border-radius: var(--r); box-shadow: var(--shadow-overlay); }
  .onb-menu button { all: unset; box-sizing: border-box; display: flex; gap: 8px; align-items: center; width: 100%; padding: 6px 8px; border-radius: var(--rs); font-size: 12px; color: var(--tx); cursor: pointer; }
  .onb-menu button:hover, .onb-menu button:focus-visible { background: var(--bg3); } .onb-menu .ti { font-size: 14px; color: var(--tx3); }
  /* hẹp: thanh bên thành dải trên, menu xuống dòng */
  @media (max-width: 900px) { #onb-home .in { grid-template-columns: minmax(0, 1fr); align-content: start; } #onb-home .hside { border-right: 0; border-bottom: 1px solid var(--line); gap: 12px; }
    #onb-home .strip, #onb-home .links { flex-direction: row; flex-wrap: wrap; } #onb-home .links { margin-top: 0; padding-top: 8px; } #onb-home .grp { display: none; } #onb-home .navon { display: none; } }
  @media (max-width: 420px) { #onb-home { padding: 0; } #onb-home .in { border-radius: 0; border: 0; } #onb-home .hmain { padding: 16px 12px; } #onb-home .hnew { padding: 20px 16px; } }
  /* S41 M265: hộp nhỏ (Dự án mới, Thương hiệu mới) có nút X; coachmark không chặn */
  .onb-card { position: relative; } .onb-card.sm { width: min(480px, 100%); }
  .onb-x { position: absolute; top: 12px; right: 12px; width: 32px; height: 32px; padding: 0; justify-content: center; }
  .onb-head.x { padding-right: 56px; }
  .onb-nv { display: flex; gap: 8px; align-items: center; padding: 8px 12px; border-radius: var(--r); background: var(--bg1); border: 1px solid var(--line); font-size: 12px; color: var(--tx2); }
  .onb-nv .ti { font-size: 18px; color: var(--tx3); } .onb-nv b { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--tx); font-weight: 600; }
  .onb-more { margin-top: 4px; } .onb-more > span { flex: 1; min-width: 0; } .onb-more b { flex: none; }
  .onb-more small { display: block; margin-top: 2px; color: var(--tx3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .onb-f select { width: 100%; height: 32px; font-size: 13px; }
  .onb-tour { position: fixed; z-index: 8500; box-sizing: border-box; width: 260px; padding: 12px; background: var(--bg2); border: 1px solid var(--acc-line); border-radius: var(--r); box-shadow: var(--shadow-overlay); font-size: 12px; color: var(--tx2); line-height: 1.5; }
  .onb-tour b { display: block; font-size: 13px; color: var(--tx); margin-bottom: 2px; } .onb-tour .ta { display: flex; gap: 8px; align-items: center; margin-top: 8px; }
  .onb-tour .ta .grow { flex: 1; } .onb-tour .ta small { color: var(--tx3); font-variant-numeric: tabular-nums; } .onb-tour button { font-size: 12px; height: 28px; }
  .onb-ring { position: fixed; z-index: 8400; pointer-events: none; box-sizing: border-box; border: 2px solid var(--acc); border-radius: var(--r); }
  @media (max-width: 720px) { .onb-g2, .onb-g3 { grid-template-columns: minmax(0, 1fr); } .onb-pick { grid-template-columns: repeat(2, minmax(0, 1fr)); } }`;
  document.head.appendChild(css);

  const loadState = async () => { const r = await api('/api/onboarding'); if (r && !r.error) ST = r; return ST; };
  const saveState = async patch => { const r = await api('/api/onboarding', patch); if (r.error) throw new Error(r.error); ST = r; return r; };
  const templates = async () => TPLS || (TPLS = await api('/api/templates').then(t => (Array.isArray(t) ? t : [])).catch(() => []));
  const fmtDay = t => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }); };
  const purpose = id => PURPOSES.find(p => p[0] === id);
  // Drop zones stop the event so the editor's window-level drop handler does not also upload the file into the project.
  function dropzone(el, onFiles) {
    el.addEventListener('dragover', e => { e.preventDefault(); e.stopPropagation(); el.classList.add('over'); });
    el.addEventListener('dragleave', () => el.classList.remove('over'));
    el.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); el.classList.remove('over'); if (e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]); });
    const inp = el.querySelector('input[type=file]');
    el.addEventListener('click', e => { if (e.target !== inp) inp.click(); });
    inp.addEventListener('change', () => { if (inp.files.length) onFiles([...inp.files]); inp.value = ''; });
  }

  // Two dominant colours of a logo: 64×64 canvas, 12-bit colour bins, near-white/black and transparent pixels barely count.
  async function logoColors(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('Không đọc được ảnh logo')); i.src = url; });
      const n = 64, c = document.createElement('canvas'); c.width = c.height = n;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, n, n);
      const d = g.getImageData(0, 0, n, n).data, bins = new Map();
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 128) continue;
        const r = d[i], gr = d[i + 1], b = d[i + 2], mx = Math.max(r, gr, b), sat = mx ? (mx - Math.min(r, gr, b)) / mx : 0;
        const w = sat < 0.15 && (mx > 235 || mx < 25) ? 0.05 : 1 + sat;
        const k = ((r >> 4) << 8) | ((gr >> 4) << 4) | (b >> 4), e = bins.get(k) || { w: 0, r: 0, g: 0, b: 0 };
        e.w += w; e.r += r * w; e.g += gr * w; e.b += b * w; bins.set(k, e);
      }
      const out = [];
      for (const e of [...bins.values()].sort((a, b) => b.w - a.w)) {
        const c3 = [e.r / e.w, e.g / e.w, e.b / e.w];
        if (out.every(o => Math.hypot(o[0] - c3[0], o[1] - c3[1], o[2] - c3[2]) > 60)) out.push(c3);
        if (out.length === 2) break;
      }
      return out.map(c3 => '#' + c3.map(v => Math.round(v).toString(16).padStart(2, '0')).join(''));
    } finally { URL.revokeObjectURL(url); }
  }

  // ---------- wizard ----------
  // opt.fresh: tạo thương hiệu mới (ô trống); opt.brand: sửa thương hiệu đó. Hai cách này mở từ trang chủ, chỉ 2 bước, không đụng trạng thái hướng dẫn.
  async function openWizard(step, opt = {}) {
    closeWizard();
    await loadState();
    const brands = await api('/api/brands').catch(() => []);
    const want = opt.fresh ? null : opt.brand || ST?.brand;
    const kit = (Array.isArray(brands) ? brands : []).find(b => b.id === want) || null;
    const mode = opt.fresh ? 'new' : opt.brand && kit ? 'edit' : '';
    W = { step: Math.min(step ?? ST?.step ?? 0, mode ? 1 : 2), mode, last: mode ? 1 : 2, kit, logoFile: null, logoUrl: kit?.logoUrl ? avsUrl(kit.logoUrl) : '', colors: [kit?.primary || '', kit?.accent || ''],
      name: kit?.title || kit?.name || '', phone: kit?.phone || '', website: kit?.website || '', handle: kit?.handle || '',
      files: [], uploading: 0, kho: null, product: { name: '', price: '', strengths: '', faq: [], industry: '' }, extra: kitExtra(kit), pImage: null, pUrl: '', bAi: null, pAi: null,
      purpose: ST?.purpose || '', aspect: ST?.aspect === '16:9' ? '16:9' : '9:16', platforms: [...(ST?.platforms || [])], busy: false,
      // S41 M265: mở lại (đã xong / đã bỏ qua, hoặc "Hướng dẫn chuẩn bị" ở trang chủ): nút là Đóng, không ghi skipped hay bước
      replay: !mode && !!(opt.replay || ST?.done || ST?.skipped) };
    W.snap = brandSnap();
    const ov = document.createElement('div');
    ov.className = 'onb-ov'; ov.id = 'onb-wiz';
    ov.innerHTML = '<div class="onb-card" role="dialog" aria-modal="true" aria-labelledby="onb-title"></div>';
    for (const ev of ['dragover', 'drop']) ov.addEventListener(ev, e => { e.preventDefault(); e.stopPropagation(); });
    ov.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); closeOnly(); } });
    ov.firstElementChild.addEventListener('input', () => setTimeout(relabel)); // nhãn nút chính đổi theo có gì cần lưu
    document.body.appendChild(ov);
    render();
  }
  function closeWizard() { document.getElementById('onb-wiz')?.remove(); W = null; }
  // X / Esc / Đóng khi mở lại: chỉ đóng, không ghi gì
  function closeOnly() { closeWizard(); if (HOME) openHome(); }
  // <pure:onbdirty> S41 M265: "Tiếp" chỉ lưu khi có thay đổi; nút ghi rõ "Lưu và tiếp". test scripts/tests/onboarding_flow.test.mjs
  const nextLabel = (s, last, brandDirty, productNamed) => (s === last ? 'Xong' : (s === 0 && brandDirty) || (s === 1 && productNamed) ? 'Lưu và tiếp' : 'Tiếp');
  // </pure:onbdirty>
  const brandSnap = () => JSON.stringify([W.name.trim(), W.colors, W.phone.trim(), W.website.trim(), W.handle.trim(), W.extra, !!W.logoFile]);
  const wantSave = s => (s === 0 ? brandSnap() !== W.snap : s === 1 ? !!W.product.name.trim() : true);
  const nextHtml = s => { const l = nextLabel(s, W.last, wantSave(0), wantSave(1)); return l === 'Xong' ? '<i class="ti ti-check"></i> Xong' : l === 'Tiếp' ? 'Tiếp <i class="ti ti-arrow-right"></i>' : '<i class="ti ti-device-floppy"></i> Lưu và tiếp'; };
  function relabel() { const b = document.querySelector('#onb-wiz [data-o=next]'); if (b && W && !W.busy && !W.done) b.innerHTML = nextHtml(W.step); }

  function render() {
    const box = document.querySelector('#onb-wiz .onb-card'); if (!box || !W) return;
    if (W.done) return renderDone(box);
    const s = W.step, n = W.last + 1, heads = [
      W.mode === 'new' ? ['Thương hiệu mới', 'Mỗi thương hiệu có tên, logo, màu và Kho riêng. Màu chủ đạo tự lấy từ logo.']
        : W.mode === 'edit' ? ['Sửa thương hiệu', 'Đổi tên, logo, màu hay thông tin liên hệ; video mới của thương hiệu này dùng bản đã lưu.']
          : ['Thương hiệu của bạn', 'Tên và logo sẽ hiện trên mọi video. Màu chủ đạo tự lấy từ logo.'],
      ['Kho của thương hiệu', 'Một thư mục trên máy chứa video quay, ảnh, nhạc và logo; mọi video sau lấy file từ đây. Bước này không bắt buộc.'],
      ['Bạn làm video để làm gì?', 'Studio gợi ý gói style, mẫu và khổ hình hợp với bạn.']];
    box.innerHTML = `<div class="onb-head x"><div class="onb-prog">${STEPS.slice(0, n).map((_, i) => `<i class="${i <= s ? 'on' : ''}"></i>`).join('')}</div>
      <p class="onb-kick">Bước ${s + 1}/${n} · ${STEPS[s]}</p><h2 id="onb-title">${heads[s][0]}</h2><p>${heads[s][1]}</p></div>${xBtn}
      <div class="onb-body">${[stepBrand, stepAssets, stepPurpose][s]()}<p class="onb-err" id="onb-err"></p></div>
      <div class="onb-foot"><button class="ghost" data-o="skip">${W.mode || W.replay ? 'Đóng' : 'Bỏ qua hướng dẫn'}</button><span class="grow"></span>
        ${s ? '<button data-o="back"><i class="ti ti-arrow-left"></i> Quay lại</button>' : ''}
        <button class="primary" data-o="next" ${W.busy ? 'disabled' : ''}>${W.busy ? '<i class="ti ti-loader-2 spin"></i> Đang lưu…' : nextHtml(s)}</button></div>`;
    box.querySelector('[data-o=x]').onclick = closeOnly;
    box.querySelector('[data-o=skip]').onclick = skip;
    box.querySelector('[data-o=back]')?.addEventListener('click', () => { W.step--; render(); });
    box.querySelector('[data-o=next]').onclick = next;
    [wireBrand, wireAssets, wirePurpose][s](box);
  }
  // <pure:onbsaved> màn kết thúc: mỗi dòng = đã lưu gì + xem lại ở đâu (panel của bước Chuẩn bị). test scripts/tests/onboarding_saved.test.mjs
  // o = { brand, applied, product: {name, attached, other} | null, kho: {exists, root} | null, project: dự án đang mở }
  function savedRows(o) {
    const rows = [], at = (label, panel) => ({ where: `Chuẩn bị → ${label}`, panel: o.project ? panel : '' });
    if (o.brand) rows.push({ icon: 'ti-briefcase', ok: true, text: `Thương hiệu “${o.brand}” đã lưu${o.applied ? ', áp vào dự án đang mở' : ''}.`, ...at('Thương hiệu', 'brands') });
    const p = o.product;
    if (p) rows.push({ icon: 'ti-package', ok: true, ...at('Sản phẩm', 'products'),
      text: `Sản phẩm “${p.name}” đã lưu${p.attached ? ', dự án đang mở dùng hồ sơ này khi Kiểm tra chất lượng' : p.other ? '. Dự án đang mở trỏ hồ sơ khác: đổi bằng “Dùng cho dự án”' : o.project ? '' : '. Mở một dự án rồi bấm “Dùng cho dự án”'}.` });
    if (o.kho?.exists) rows.push({ icon: 'ti-folder', ok: true, text: `Kho: ${o.kho.root}`, ...at('Kho', 'kho') });
    else if (o.brand) rows.push({ icon: 'ti-folder-off', ok: false, lead: 'Tạo ở', ...(o.project ? at('Kho', 'kho') : { where: 'Trang chủ → thẻ thương hiệu → Sửa', panel: '' }),
      text: 'Chưa tạo Kho: thư mục chứa video, ảnh, nhạc của thương hiệu chưa có trên máy.' });
    return rows;
  }
  // </pure:onbsaved>
  function renderDone(box) {
    const project = !!(Studio.TL && Studio._isReady && Studio.workflow?.focus);
    const rows = savedRows({ brand: W.kit?.title || W.name, applied: W.applied, product: W.saved?.product || null, kho: W.kho?.ws || null, project });
    box.innerHTML = `<div class="onb-head"><p class="onb-kick">Đã lưu</p><h2 id="onb-title">Xong phần chuẩn bị</h2><p>Mọi thứ dưới đây đã ghi trên máy. Xem lại hay sửa bất cứ lúc nào.</p></div>
      <div class="onb-body"><ul class="onb-saved">${rows.map(r => `<li class="${r.ok ? '' : 'warn'}"><i class="ti ${r.icon}"></i><div><span>${esc(r.text)}</span>
        <small>${r.lead || 'Xem lại ở'} ${esc(r.where)}</small></div>${r.panel ? `<button class="mini" data-go="${r.panel}">Mở</button>` : ''}</li>`).join('')}</ul></div>
      <div class="onb-foot"><span class="grow"></span><button class="primary" data-o="next"><i class="ti ti-check"></i> Xong</button></div>`;
    box.querySelector('[data-o=next]').onclick = next;
    box.querySelectorAll('[data-go]').forEach(b => (b.onclick = () => {
      const id = b.dataset.go; closeWizard(); hideHome(); Studio.workflow.focus(id);
    }));
  }
  const err = m => { const e = document.getElementById('onb-err'); if (e) e.innerHTML = m ? `<i class="ti ti-alert-circle"></i> ${esc(m)}` : ''; };
  // S22 M156 (C26): ô của hướng dẫn chỉ còn nhãn + placeholder; lời giải thích vào (i) cạnh nhãn (Studio.tip của M155 nếu đã có).
  const tip = h => (!h ? '' : Studio.tip ? Studio.tip(h) : `<span class="onb-tip" tabindex="0" role="img" title="${esc(h)}" aria-label="${esc(h)}"><i class="ti ti-info-circle" aria-hidden="true"></i></span>`);
  const field = (id, label, hint, input) => `<div class="onb-f"><label for="${id}">${label}${tip(hint)}</label>${input}</div>`;
  const text = (id, val, ph, type = 'text') => `<input id="${id}" type="${type}" value="${esc(val)}" placeholder="${esc(ph)}">`;

  const stepBrand = () => field('onb-name', 'Tên thương hiệu', 'Tên hiện trên video: phần giới thiệu và lời kêu gọi cuối video.', text('onb-name', W.name, 'Ví dụ: Nhà Đẹp Sài Gòn')) +
    `<div class="onb-f"><label>Logo${tip('Logo nền trong suốt (PNG) hiện đẹp nhất trên video.')}</label><div class="onb-drop" id="onb-logo-drop" role="button" tabindex="0"><div class="onb-logo">${W.logoUrl ? `<img src="${esc(W.logoUrl)}" alt="Logo">` : '<i class="ti ti-photo"></i>'}</div>
      <div><b>${W.logoUrl ? 'Đổi logo' : 'Kéo thả logo vào đây'}</b><span>hoặc bấm để chọn ảnh PNG, JPG, WebP, SVG</span></div><input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden></div>
      </div>` +
    `<div class="onb-f"><label>Màu chủ đạo${tip(W.colors[0] ? 'Lấy từ logo. Bấm vào ô màu để đổi.' : 'Tự lấy sau khi có logo.')}</label><div class="onb-sw">${W.colors[0] ? `<input type="color" id="onb-c1" value="${esc(W.colors[0])}" aria-label="Màu chính">
      <input type="color" id="onb-c2" value="${esc(W.colors[1] || W.colors[0])}" aria-label="Màu nhấn">` : '<span class="onb-nosw"></span><span class="onb-nosw"></span>'}</div>
      </div>` +
    (Studio.assistPanel ? '<div id="onb-ai-brand"></div>' : '') + stepKit() +
    `<div class="onb-g3">${field('onb-phone', 'Số điện thoại <em>(không bắt buộc)</em>', 'Hiện ở lời kêu gọi cuối video.', text('onb-phone', W.phone, '0901 234 567', 'tel'))}
      ${field('onb-web', 'Website <em>(không bắt buộc)</em>', '', text('onb-web', W.website, 'nhadep.vn'))}
      ${field('onb-handle', 'Tên kênh <em>(không bắt buộc)</em>', '', text('onb-handle', W.handle, '@nhadep'))}</div>`;
  // Bộ nhận diện đã có (Nhận từ AI hoặc lưu trước đó): hiện để xem và sửa; chưa có gì thì ẩn cho hướng dẫn gọn.
  function stepKit() {
    const x = W.extra; if (!BRAND_EXTRA.some(k => k in x)) return '';
    const col = (k, l) => `<div class="onb-f"><label for="onb-x-${k}">${l}</label><input type="color" id="onb-x-${k}" data-x="${k}" value="${esc(/^#[0-9a-f]{6}$/i.test(x[k] || '') ? x[k] : k === 'dark' ? '#111214' : '#ffffff')}"></div>`; // design-token-ok: màu mặc định của brand kit là dữ liệu video
    const t = (k, l, ph, v = x[k]) => field(`onb-x-${k}`, l, '', `<input id="onb-x-${k}" data-x="${k}" value="${esc(v || '')}" placeholder="${esc(ph)}">`);
    return `<div class="onb-kit"><p class="onb-kit-h">Bộ nhận diện${tip('Đã lưu cùng thương hiệu. Sửa thêm ở Chuẩn bị → Thương hiệu.')}</p>
      <div class="onb-g2">${col('dark', 'Nền tối')}${col('light', 'Chữ sáng')}</div>
      <div class="onb-g2">${t('font', 'Font chữ', 'Mặc định của gói', fontLabel(x.font))}${t('disp', 'Font tiêu đề', 'Mặc định của gói', fontLabel(x.disp))}</div>
      ${t('voice', 'Giọng văn', 'thân thiện, rõ ràng, tin cậy')}
      <div class="onb-g2">${t('slogan', 'Slogan', 'Nhà đẹp, giá thật')}${t('cta', 'Lời kêu gọi ngắn', 'Gọi ngay')}</div>
      ${t('outro', 'Chữ màn kết', 'Follow để xem thêm!')}</div>`;
  }
  function wireBrand(box) {
    // box (.onb-card) sống qua mọi bước, listener cộng dồn: chỉ đọc ô khi đang ở bước này
    const sync = () => { if (W?.step !== 0 || !box.querySelector('#onb-name')) return; W.name = box.querySelector('#onb-name').value; W.phone = box.querySelector('#onb-phone').value; W.website = box.querySelector('#onb-web').value; W.handle = box.querySelector('#onb-handle').value;
      const c1 = box.querySelector('#onb-c1'), c2 = box.querySelector('#onb-c2'); if (c1) W.colors[0] = c1.value; if (c2) W.colors[1] = c2.value;
      box.querySelectorAll('[data-x]').forEach(i => { const k = i.dataset.x; if (i.type === 'color' && !(k in W.extra) && i.value === i.defaultValue) return; W.extra[k] = k === 'font' || k === 'disp' ? fontValue(i.value, W.extra[k]) : i.value; }); };
    box.addEventListener('input', sync);
    mountBrandAi(box, sync);
    const dz = box.querySelector('#onb-logo-drop');
    dz.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); dz.querySelector('input').click(); } });
    dropzone(dz, async files => {
      const f = files.find(x => /^image\//.test(x.type)); if (!f) return err('Logo phải là ảnh (PNG, JPG, WebP hoặc SVG).');
      if (f.size > 10 * 1024 * 1024) return err('Logo lớn quá 10 MB, chọn ảnh nhỏ hơn.');
      sync(); W.logoFile = f; if (W.logoUrl.startsWith('blob:')) URL.revokeObjectURL(W.logoUrl); W.logoUrl = URL.createObjectURL(f);
      try { const c = await logoColors(f); if (c[0]) W.colors = [c[0], c[1] || c[0]]; } catch { /* màu để trống: gói style dùng màu mặc định */ }
      render();
    });
  }
  // M91: trợ lý Thương hiệu. Màu chính/nhấn vào hai ô màu; nền tối, chữ sáng, font, giọng văn, slogan, CTA, chữ màn kết lưu cùng bộ nhận diện.
  const AI_COLOR = { primary: 0, accent: 1 };
  // <pure:onbkit> phần bộ nhận diện ngoài tên/logo/màu chính (AI gợi ý hoặc sửa ở panel Thương hiệu). test scripts/tests/onboarding_kit.test.mjs
  // Sửa thương hiệu: dựng lại từ kit đã lưu để hiện và sửa được; chỉ khoá kit có giá trị, khoá vắng không gửi lên nên server giữ nguyên.
  const BRAND_EXTRA = ['dark', 'light', 'font', 'disp', 'voice', 'slogan', 'cta', 'outro'];
  const kitExtra = kit => Object.fromEntries(BRAND_EXTRA.filter(k => kit && kit[k] != null && kit[k] !== '').map(k => [k, String(kit[k])]));
  const fontLabel = v => String(v || '').split(',')[0].replace(/"/g, '').trim();
  // ô font hiện tên; giữ nguyên chuỗi CSS cũ khi tên không đổi, tên mới thành "Tên", sans-serif, ô trống = bỏ (về font của gói)
  const fontValue = (label, prev) => { const t = String(label || '').replace(/["<>;{}]/g, '').trim(); return !t ? '' : t === fontLabel(prev) ? prev : `"${t}", sans-serif`; };
  // </pure:onbkit>
  function mountBrandAi(box, sync) {
    const host = box.querySelector('#onb-ai-brand'); if (!host) return;
    W.bAi ||= Studio.assistPanel({
      name: 'brand', label: 'Gợi ý bằng AI', hint: 'AI xem logo (và website nếu có) rồi đề xuất vai trò màu, font tiếng Việt, giọng văn, slogan, CTA, chữ màn kết.',
      async input() {
        sync();
        const inp = { name: W.name.trim(), website: W.website.trim(), colors: W.colors.filter(Boolean) };
        const src = W.logoFile || (W.kit?.logoUrl ? await fetch(avsUrl(W.kit.logoUrl)).then(r => r.blob()) : null);
        if (src) inp.image = await Studio.imagePayload(src);
        inp.industry = purpose(ST?.purpose)?.[2] || '';
        if (!inp.image && !inp.website && !inp.name) throw new Error('Thêm logo, tên hoặc website trước khi hỏi AI.');
        return inp;
      },
      current: f => (f.key in AI_COLOR ? W.colors[AI_COLOR[f.key]] : f.kind === 'font' ? fontLabel(W.extra[f.key]) : W.extra[f.key]) || '',
      onAccept: f => {
        if (f.key in AI_COLOR) { const i = AI_COLOR[f.key]; W.colors[i] = f.value; if (!W.colors[1 - i]) W.colors[1 - i] = f.value; }
        else W.extra[f.key] = f.value;
        render();
      },
    });
    W.bAi.mount(host);
  }
  async function saveBrand() {
    if (!W.name.trim()) throw new Error('Nhập tên thương hiệu.');
    const brand = { title: W.name.trim(), name: W.name.trim(), phone: W.phone.trim(), website: W.website.trim(), handle: W.handle.trim() };
    if (W.kit) brand.id = W.kit.id;
    if (W.colors[0]) { brand.primary = W.colors[0]; brand.accent = W.colors[1] || W.colors[0]; }
    Object.assign(brand, W.extra); // đề xuất AI đã Nhận (dark, light, font, disp, voice, slogan, cta, outro)
    let b = await api('/api/brands/save', { brand });
    if (b.error) throw new Error(b.error);
    if (W.logoFile) {
      const r = await fetch(`/api/brands/logo?id=${encodeURIComponent(b.id)}&name=${encodeURIComponent(W.logoFile.name)}`, { method: 'POST', body: W.logoFile });
      b = await r.json(); if (!r.ok || b.error) throw new Error(b.error || 'Không tải được logo lên');
      W.logoFile = null;
    }
    if (W.kit?.id !== b.id) W.kho = null; // Kho theo thương hiệu: đổi thương hiệu thì đọc lại
    W.kit = b;
    await saveState(W.mode || W.replay ? { brand: b.id } : { brand: b.id, step: 1 });
    W.snap = brandSnap(); // đã lưu: quay lại bước 1 rồi Tiếp không lưu lần nữa
    // "Đang dùng": with a project open, apply the kit to it the same way the Thương hiệu panel does (undoable).
    if (Studio.TL && Studio._isReady) {
      const r = await api('/api/brands/apply', { id: b.id });
      if (!r.error) { Studio.pushUndo('brandkit'); Studio.TL.brand = { ...(Studio.TL.brand || {}), ...r.brand }; Studio.changed(); W.applied = true; }
    }
  }

  // S12 (M97): Kho của thương hiệu vừa lưu: tạo thư mục mặc định, hoặc chọn thư mục có sẵn (dán đường dẫn / hộp chọn thư mục), rồi tải lên.
  const khoBrand = () => W.kit?.id || '';
  const stepKho = () => {
    const K = W.kho;
    if (!K) return '<div class="onb-f"><label>Kho</label><p class="onb-hint"><i class="ti ti-loader-2 spin"></i> Đang mở Kho…</p></div>';
    if (K.error) return `<div class="onb-f"><label>Kho</label><p class="onb-err"><i class="ti ti-alert-circle"></i> ${esc(K.error)}</p></div>`;
    const ws = K.ws, st = { up: '<i class="ti ti-loader-2 spin"></i>', ok: '<i class="ti ti-circle-check ok"></i>', bad: '<i class="ti ti-alert-circle bad"></i>' };
    const pick = `<div class="onb-f"><label for="onb-kdir">Thư mục có sẵn${tip('Studio chỉ đọc và phân nhóm file theo đuôi, không chép, không đòi đúng cấu trúc thư mục con.')}</label><div class="onb-sw"><input id="onb-kdir" value="${esc(K.dir ?? (ws.custom ? ws.root : ''))}" placeholder="Ví dụ D:\\Videos\\Nha Dep" spellcheck="false">
        <button type="button" id="onb-kpick"><i class="ti ti-folder-search"></i> Chọn…</button><button type="button" class="primary" id="onb-kset" ${K.busy ? 'disabled' : ''}>Dùng</button></div></div>`;
    return `<div class="onb-f"><label>Thư mục Kho${ws.exists ? '' : ' <em>(chưa tạo)</em>'}</label><div class="onb-drop onb-kho" title="${esc(ws.root)}"><i class="ti ti-folder"></i><div class="onb-kp"><b>${esc(ws.root)}</b>
        <span>${ws.exists ? (ws.custom ? 'Thư mục bạn chọn' : 'Thư mục mặc định') : 'Sẽ tạo sẵn Nguon, Anh, BRoll, Nhac, Thuong hieu'}</span></div></div>
        ${K.warning ? `<p class="onb-hint">${esc(K.warning)}</p>` : ''}
        <div class="onb-chips onb-kacts">${ws.exists ? '' : `<button type="button" class="primary" id="onb-kcreate" ${K.busy ? 'disabled' : ''}><i class="ti ti-folder-plus"></i> Tạo Kho mặc định</button>`}
        <button type="button" id="onb-kedit"><i class="ti ti-folder-cog"></i> ${ws.exists ? 'Đổi thư mục' : 'Chọn thư mục có sẵn'}</button></div></div>
      ${K.editing ? pick : ''}
      <div class="onb-f"><label>Tải file vào Kho${tip('Chỉ dùng nhạc bạn có quyền dùng.' + (ws.exists ? '' : ' Chưa có Kho thì Studio tạo thư mục mặc định ở trên khi bạn thả file.'))}</label><div class="onb-drop" id="onb-kup" role="button" tabindex="0"><i class="ti ti-cloud-upload"></i>
        <div><b>Kéo thả video, ảnh, nhạc vào đây</b><span>hoặc bấm để chọn nhiều file. Video vào Nguon, ảnh vào Anh, nhạc vào Nhac.</span></div><input type="file" accept="video/*,image/*,audio/*" multiple hidden></div></div>
      ${W.files.length ? `<ul class="onb-files">${W.files.map(f => `<li>${st[f.st]}<span class="nm">${esc(f.name)}</span>${f.msg ? `<small class="bad">${esc(f.msg)}</small>` : f.rel ? `<small>${esc(f.rel.split('/')[0])}</small>` : ''}</li>`).join('')}</ul>` : ''}`;
  };
  const stepAssets = () => `${stepKho()}
      <div class="onb-f"><label>Một sản phẩm <em>(không bắt buộc)</em>${tip('AI dùng hồ sơ này khi viết lời và soát quảng cáo. Thêm sản phẩm khác ở mục Sản phẩm.')}</label></div>
      <div class="onb-g2">${field('onb-pname', 'Tên sản phẩm', '', text('onb-pname', W.product.name, 'Ví dụ: Căn hộ 2 phòng ngủ Quận 7'))}
      ${field('onb-price', 'Giá', 'Ghi như bạn muốn hiện trên video.', text('onb-price', W.product.price, '2,9 tỷ'))}</div>
      ${field('onb-strong', 'Điểm mạnh', 'Mỗi dòng một ý. Studio lưu ở trạng thái chờ duyệt, chưa dùng trong quảng cáo cho tới khi bạn duyệt.', `<textarea id="onb-strong" placeholder="View sông&#10;Sổ hồng riêng">${esc(W.product.strengths)}</textarea>`)}
      ${W.product.faq.length ? `<p class="onb-hint">Kèm ${W.product.faq.length} câu hỏi thường gặp do AI đề xuất (lưu cùng sản phẩm).</p>` : ''}
      ${Studio.assistPanel ? `<div class="onb-g2">${field('onb-purl', 'Link sản phẩm <em>(không bắt buộc)</em>', 'Trang bán hàng công khai: AI đọc tên, giá, điểm mạnh.', text('onb-purl', W.pUrl, 'https://…'))}
        <div class="onb-f"><label>Ảnh sản phẩm <em>(cho AI)</em>${tip('Ảnh chụp sản phẩm hoặc bao bì.')}</label><button id="onb-pimg-btn" type="button"><i class="ti ti-photo"></i> ${W.pImage ? 'Đổi ảnh' : 'Chọn ảnh'}</button><input type="file" id="onb-pimg" accept="image/*" hidden>
        ${W.pImage ? `<p class="onb-hint">${esc(W.pImage.name)}</p>` : ''}</div></div><div id="onb-ai-prod"></div>` : ''}`;
  function wireAssets(box) {
    const psync = () => { if (W?.step !== 1 || !box.querySelector('#onb-pname')) return; W.product = { ...W.product, name: box.querySelector('#onb-pname').value, price: box.querySelector('#onb-price').value, strengths: box.querySelector('#onb-strong').value }; const u = box.querySelector('#onb-purl'); if (u) W.pUrl = u.value; };
    box.addEventListener('input', psync);
    mountProductAi(box, psync);
    wireKho(box);
  }
  const khoLoad = async () => {
    const want = khoBrand(), r = await api('/api/kho?brand=' + encodeURIComponent(want)).catch(e => ({ error: e.message }));
    if (!W || want !== khoBrand()) return; // đổi thương hiệu trong lúc chờ: bỏ kết quả cũ
    W.kho = r.error ? { error: r.error } : { ws: r.ws, warning: r.warning, editing: false, dir: null };
    if (W.step === 1) render();
  };
  async function khoDo(path, body, ok) {
    const K = W.kho; K.busy = true; render();
    const r = await api(path, body).catch(e => ({ error: e.message }));
    if (!W) return null;
    K.busy = false;
    if (r.error) { render(); err(r.error); return null; }
    W.kho = { ws: r.ws, warning: null, editing: false, dir: null }; render(); if (ok) toast(ok);
    return r;
  }
  function wireKho(box) {
    if (!W.kho) { khoLoad(); return; }
    if (W.kho.error) return;
    const K = W.kho, $k = s => box.querySelector(s);
    $k('#onb-kcreate')?.addEventListener('click', () => khoDo('/api/kho/create', { brand: khoBrand() }, 'Đã tạo Kho'));
    $k('#onb-kedit')?.addEventListener('click', () => { K.editing = !K.editing; render(); box.querySelector('#onb-kdir')?.focus(); });
    $k('#onb-kdir')?.addEventListener('input', e => (K.dir = e.target.value));
    $k('#onb-kdir')?.addEventListener('keydown', e => { if (e.key === 'Enter') $k('#onb-kset').click(); });
    $k('#onb-kset')?.addEventListener('click', () => khoDo('/api/kho/set', { brand: khoBrand(), dir: ($k('#onb-kdir').value || '').trim() }, 'Đã chọn thư mục Kho'));
    $k('#onb-kpick')?.addEventListener('click', async e => {
      e.currentTarget.disabled = true;
      const r = await api('/api/kho/pick-folder', {}).catch(() => ({ error: 'Không mở được hộp chọn thư mục' }));
      if (!W) return;
      if (r.error) err(r.error);
      else if (r.unsupported) err('Máy này không mở được hộp chọn thư mục: dán đường dẫn vào ô bên cạnh.');
      else if (r.path) K.dir = r.path;
      render();
    });
    const up = async files => {
      // Kho chưa có: tạo thư mục mặc định trước (ghi đường dẫn vào brand kit), như bấm "Tạo Kho mặc định"
      if (!W.kho.ws.exists && !(await khoDo('/api/kho/create', { brand: khoBrand() }))) return;
      for (const f of files) {
        const it = { name: f.name, st: 'up' }; W.files.push(it); W.uploading++; render();
        try {
          const r = await fetch(`/api/kho/upload?brand=${encodeURIComponent(khoBrand())}&name=${encodeURIComponent(f.name)}`, { method: 'POST', body: f });
          const j = await r.json().catch(() => ({ error: r.status === 413 ? 'File quá lớn' : `Lỗi ${r.status}` }));
          if (!r.ok || j.error) throw new Error(j.error || 'lỗi'); it.st = 'ok'; it.rel = j.rel;
        } catch (e) { it.st = 'bad'; it.msg = e.message; }
        if (!W) return;
        W.uploading--; render();
      }
    };
    dropzone(box.querySelector('#onb-kup'), fs => up(fs.filter(f => /^(image|video|audio)\//.test(f.type) || /\.(mts|mkv|heic|ttf|otf)$/i.test(f.name))));
  }
  // M91: trợ lý Sản phẩm (ảnh và/hoặc link). Claim AI đề xuất vào ô Điểm mạnh, lưu ở trạng thái chờ duyệt như mọi điểm mạnh.
  function mountProductAi(box, psync) {
    const host = box.querySelector('#onb-ai-prod'); if (!host) return;
    const pick = box.querySelector('#onb-pimg');
    box.querySelector('#onb-pimg-btn').onclick = () => pick.click();
    pick.onchange = () => { const f = pick.files[0]; if (f && /^image\//.test(f.type)) { psync(); W.pImage = f; render(); } };
    W.pAi ||= Studio.assistPanel({
      name: 'product', label: 'Điền bằng AI', hint: 'Từ ảnh và/hoặc link: tên, giá (giữ nguyên như nguồn), điểm mạnh, FAQ. Claim luôn ở trạng thái chờ duyệt.',
      async input() {
        psync();
        const inp = { url: W.pUrl.trim(), name: W.product.name.trim(), brand: W.kit?.title || W.name || '' };
        if (W.pImage) inp.image = await Studio.imagePayload(W.pImage, { max: 1024, type: 'image/jpeg', quality: 0.88 });
        if (!inp.image && !inp.url) throw new Error('Chọn ảnh sản phẩm hoặc dán link trước khi hỏi AI.');
        return inp;
      },
      current: f => ({ name: W.product.name, price: W.product.price }[f.key] || ''),
      onAccept: f => {
        const p = W.product;
        if (f.key === 'name' || f.key === 'price' || f.key === 'industry') p[f.key] = f.value;
        else if (f.kind === 'claim') p.strengths = [p.strengths.trim(), f.value.text].filter(Boolean).join('\n');
        else if (f.kind === 'faq') p.faq.push(f.value);
        render();
      },
    });
    W.pAi.mount(host);
  }
  async function saveAssets() {
    if (W.uploading) throw new Error('Đợi tải lên xong rồi bấm Tiếp.');
    const p = W.product;
    if (p.name.trim()) {
      const claims = p.strengths.split('\n').map(t => t.trim()).filter(Boolean).map(t => ({ text: t, status: 'pending' }));
      const r = await api('/api/products/save', { product: { name: p.name.trim(), brand: W.kit?.title || '', claims, price: p.price.trim(), faq: p.faq, industry: p.industry, notes: p.price.trim() ? `Giá: ${p.price.trim()}` : '' } });
      if (r.error) throw new Error(r.error);
      W.product = { name: '', price: '', strengths: '', faq: [], industry: '' }; W.pImage = null; W.pUrl = ''; W.pAi = null;
      // dự án đang mở chưa trỏ hồ sơ nào: dùng hồ sơ vừa lưu (như "Dùng cho dự án" của panel Sản phẩm, hoàn tác được)
      const open = !!(Studio.TL && Studio._isReady), other = open && Studio.TL.ads?.product && Studio.TL.ads.product !== r.id;
      const attached = open && !other && (Studio.TL.ads?.product === r.id || !!Studio.products?.attach?.(r));
      W.saved = { ...W.saved, product: { id: r.id, name: r.name, attached, other: !!other } };
      Studio.products?.reload?.();
      toast(attached ? `Đã lưu sản phẩm “${r.name}” và dùng cho dự án đang mở` : `Đã lưu sản phẩm “${r.name}”`);
    } else if (p.price.trim() || p.strengths.trim()) throw new Error('Nhập tên sản phẩm, hoặc xoá giá và điểm mạnh để bỏ qua.');
    if (!W.mode && !W.replay) await saveState({ step: 2 });
  }

  const stepPurpose = () => `<div class="onb-f"><label>Lĩnh vực</label><div class="onb-pick">${PURPOSES.map(([id, ic, name]) => `<button data-pp="${id}" class="${W.purpose === id ? 'on' : ''}" aria-pressed="${W.purpose === id}"><i class="ti ${ic}"></i>${name}</button>`).join('')}</div>
      <p class="onb-hint" id="onb-sug">${W.purpose ? 'Đang tìm mẫu hợp…' : 'Chọn một lĩnh vực để xem gợi ý.'}</p></div>
    <div class="onb-f"><label>Khổ hình hay dùng${tip('Khổ soạn của video mới. Bản vuông 1:1 cho bài đăng Facebook, Instagram: chọn thêm khi xuất.')}</label><div class="onb-seg">${ASPECTS.map(([id, name, sub]) => `<button data-as="${id}" class="${W.aspect === id ? 'on' : ''}" aria-pressed="${W.aspect === id}">${name}<small>${sub}</small></button>`).join('')}</div></div>
    <div class="onb-f"><label>Nền tảng đăng${tip('Chọn nhiều nơi được. Studio gợi ý khổ và độ dài theo nơi đăng.')}</label><div class="onb-chips">${PLATFORMS.map(([id, ic, name]) => `<button data-pf="${id}" class="${W.platforms.includes(id) ? 'on' : ''}" aria-pressed="${W.platforms.includes(id)}"><i class="ti ${ic}"></i>${name}</button>`).join('')}</div></div>
    <div class="onb-note"><i class="ti ti-settings"></i><div>Kết nối YouTube, Telegram và chọn AI (Claude hoặc Ollama chạy trên máy): làm sau trong Cài đặt, ở nút <b>Mô hình &amp; giọng</b> và <b>Lịch đăng</b>.</div></div>`;
  function wirePurpose(box) {
    box.querySelectorAll('[data-pp]').forEach(b => (b.onclick = () => { W.purpose = b.dataset.pp; render(); }));
    box.querySelectorAll('[data-as]').forEach(b => (b.onclick = () => { W.aspect = b.dataset.as; render(); }));
    box.querySelectorAll('[data-pf]').forEach(b => (b.onclick = () => { const id = b.dataset.pf; W.platforms = W.platforms.includes(id) ? W.platforms.filter(x => x !== id) : [...W.platforms, id]; render(); }));
    if (W.purpose) suggest(W.purpose).then(t => { const el = document.getElementById('onb-sug'); if (el && W?.step === 2) el.textContent = t; });
  }
  // "Gợi ý": templates of the chosen category (GET /api/templates) and their most used style pack.
  async function suggest(pid) {
    const list = (await templates()).filter(t => t.category === pid);
    if (!list.length) return 'Chưa có mẫu riêng cho lĩnh vực này. Studio gợi ý mẫu chung.';
    const cnt = {}; for (const t of list) if (t.pack) cnt[t.pack] = (cnt[t.pack] || 0) + 1;
    const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0];
    const pk = (Studio.win?.PACKS || []).find(p => p.id === top);
    return `Gợi ý: ${list.length} mẫu (${list.slice(0, 3).map(t => t.name).join(', ')}${list.length > 3 ? '…' : ''})${top ? `, gói style ${pk ? pk.name : top}` : ''}. Mở ở thẻ Dựng theo mẫu trên trang chủ.`;
  }

  async function next() {
    if (!W || W.busy) return;
    if (W.done) return finish();
    err(''); W.busy = true; render();
    const s = W.step;
    try {
      // S41 M265: bước 1 chỉ lưu khi có thay đổi (nút ghi "Lưu và tiếp"); không lưu thì Kho ở bước 2 là Kho của thương hiệu đã có / Kho Chung
      if (s === 0) { if (wantSave(0)) await saveBrand(); }
      else if (s === 1) await saveAssets();
      else await saveState(W.replay ? { purpose: W.purpose, aspect: W.aspect, platforms: W.platforms } : { purpose: W.purpose, aspect: W.aspect, platforms: W.platforms, done: true, skipped: false, step: 3 });
    } catch (e) { if (W) { W.busy = false; render(); err(e.message || 'Có lỗi, thử lại.'); } return; }
    W.busy = false;
    if (s < W.last) { W.step++; render(); return; }
    // màn kết thúc: đã lưu gì, xem lại ở đâu (Kho chưa đọc vì vào thẳng bước Mục đích: đọc để báo đúng "Chưa tạo Kho")
    if (W.kit && !W.kho?.ws) await khoLoad();
    if (W) { W.done = true; render(); }
  }
  function finish() {
    if (W.mode) { const t = W.kit?.title || W.name; closeWizard(); toast(`Đã lưu thương hiệu ${t}`); return openHome(); }
    const pid = W.purpose; closeWizard();
    toast('Xong! Mở lại hướng dẫn bằng nút nhà trên thanh trên.');
    if (ST?.project) openTemplates(pid); else openHome();
  }
  async function skip() {
    if (W?.mode || W?.replay) return closeOnly(); // sửa thương hiệu / mở lại hướng dẫn: chỉ đóng, không ghi skipped; trang chủ đọc lại
    try { await saveState({ skipped: true }); } catch (e) { return err(e.message); }
    closeWizard();
    toast('Đã bỏ qua. Mở lại hướng dẫn bằng nút nhà trên thanh trên.');
    if (!ST?.project) openHome();
  }

  // ---------- home ----------
  // có dự án mở và tab này giữ dự án (không ở chế độ chỉ xem, S41 M265): mới lưu trước khi đổi dự án; chỉ xem thì bỏ thay đổi chưa lưu
  const canSave = () => !!(Studio.TL && !document.body.classList.contains('proj-busy'));
  const openPanel = id => { const b = document.querySelector(`#rail [data-p="${id}"]`); if (b) b.click(); return !!b; };
  Studio.openAutopilot = () => { hideHome(); openPanel('autopilot'); }; // M389: "Sửa thư mục" ở màn Kênh tự động
  function openTemplates(pid) {
    if (!openPanel('tpl')) return;
    const cat = purpose(pid)?.[3];
    if (cat) setTimeout(() => document.querySelector(`#libbody [data-cat="${CSS.escape(cat)}"]`)?.click(), 0);
  }
  function hideHome() { closeMenu(); HOME?.remove(); HOME = null; document.removeEventListener('keydown', homeKey, true); maybeTour(); }
  function homeKey(e) {
    if (e.key !== 'Escape') return;
    if (document.querySelector('.onb-menu')) { e.stopPropagation(); return closeMenu(); }
    if (ST?.project && !document.querySelector('.onb-ov') && document.getElementById('modal')?.hidden !== false) { e.stopPropagation(); hideHome(); }
  }
  // S18 M128: các clip cùng một lần cắt chỉ hiện một dòng (clip mở gần nhất, hoặc clip đang mở), kèm số clip khác đã mở
  const groupRecent = rec => {
    const out = [], seen = new Map();
    for (const r of rec) {
      if (!r.set) { out.push(r); continue; }
      const g = seen.get(r.set);
      if (!g) { const x = { ...r, more: 0 }; seen.set(r.set, x); out.push(x); }
      else if (r.current) { Object.assign(g, r, { more: g.more + 1 }); } else g.more++;
    }
    return out;
  };
  // S19 M136: thẻ dự án gần đây
  const fmtDur = d => { d = Math.round(+d || 0); if (!d) return ''; const h = Math.floor(d / 3600), m = Math.floor(d / 60) % 60, x = String(d % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
  const fmtAgo = t => {
    const d = new Date(t), m = (Date.now() - d) / 60000; if (isNaN(d)) return '';
    if (m < 2) return 'vừa sửa'; if (m < 60) return `sửa ${Math.round(m)} phút trước`; if (m < 24 * 60) return `sửa ${Math.round(m / 60)} giờ trước`;
    if (m < 48 * 60) return 'sửa hôm qua'; return `sửa ${fmtDay(t)}`;
  };
  const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase(); // tìm không dấu
  const thumbUrl = r => avsUrl(`/api/onboarding/thumb?i=${r.i}&v=${r.thumb.v}`);
  const thumbHtml = r => r.thumb ? `<img loading="lazy" alt="" src="${esc(thumbUrl(r))}">` : r.gone ? '<i class="ti ti-folder-off"></i>' : r.thumbPending ? '' : '<i class="ti ti-movie"></i>';
  // S41 M265: thẻ trong khung .pcw có nút ⋯ (Mở, Mở thư mục, Gỡ khỏi danh sách); nút lồng trong nút không hợp lệ nên ⋯ nằm cạnh thẻ
  const projCard = r => Studio.vcard.card({ ...r, when: fmtAgo(r.edited || r.t) }, { thumb: r.thumb ? thumbHtml(r) : '' });
  let VC = null; // danh sách dự án gần đây (Studio.vcard.mount), dựng lại cùng trang chủ
  // gỡ hết dự án "không còn trên máy" khỏi danh sách (thư mục trên máy không đụng tới); gỡ từ chỉ số lớn xuống nhỏ để chỉ số còn lại không lệch
  async function cleanGone(items) {
    if (!confirm(`Gỡ ${items.length} dự án không còn trên máy khỏi danh sách gần đây?
Chỉ gỡ tên khỏi danh sách, không xoá gì trên máy.`)) return;
    for (const r of [...items].sort((a, b) => b.i - a.i)) { const j = await api('/api/onboarding/forget', { i: r.i }).catch(x => ({ error: x.message })); if (j.error) return toast(j.error); }
    toast(`Đã gỡ ${items.length} dự án khỏi danh sách.`); openHome();
  }
  // menu ⋯ của thẻ dự án: bấm ra ngoài hoặc Esc là đóng
  function closeMenu() { document.querySelector('.onb-menu')?.remove(); HOME?.querySelector('.pm.on')?.classList.remove('on'); document.removeEventListener('pointerdown', menuOut, true); }
  function menuOut(e) { if (!e.target.closest('.onb-menu') && !e.target.closest('.pm.on')) closeMenu(); }
  function openMenu(btn) {
    const was = btn.classList.contains('on'); closeMenu(); if (was) return;
    const r = (ST?.recent || []).find(x => x.i === +btn.dataset.m); if (!r) return;
    const m = document.createElement('div'); m.className = 'onb-menu'; m.setAttribute('role', 'menu');
    m.innerHTML = (r.gone ? '' : `<button role="menuitem" data-mm="open"><i class="ti ti-player-play"></i> Mở</button><button role="menuitem" data-mm="reveal"><i class="ti ti-folder-open"></i> Mở thư mục</button>`)
      + `<button role="menuitem" data-mm="forget"><i class="ti ti-playlist-x"></i> Gỡ khỏi danh sách</button>`;
    document.body.appendChild(m); btn.classList.add('on');
    const b = btn.getBoundingClientRect();
    m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, b.right - m.offsetWidth)) + 'px';
    m.style.top = (b.bottom + 4 + m.offsetHeight > innerHeight - 8 ? b.top - 4 - m.offsetHeight : b.bottom + 4) + 'px';
    m.addEventListener('click', async e => {
      const a = e.target.closest('[data-mm]')?.dataset.mm; if (!a) return;
      closeMenu();
      if (a === 'open') return HOME?.querySelector(`.pc[data-r="${r.i}"]`)?.click();
      if (a === 'reveal') { const j = await api('/api/onboarding/reveal', { i: r.i }).catch(x => ({ error: x.message })); if (j.error) toast(j.error); return; }
      const j = await api('/api/onboarding/forget', { i: r.i }).catch(x => ({ error: x.message }));
      if (j.error) return toast(j.error);
      toast(`Đã gỡ “${r.name}” khỏi danh sách. Thư mục trên máy giữ nguyên.`); openHome();
    });
    document.addEventListener('pointerdown', menuOut, true);
    m.querySelector('button')?.focus();
  }
  // ảnh bìa đang tạo nền: hỏi lại vài lần rồi thay khung xám bằng ảnh (không vẽ lại cả trang chủ)
  let thumbPoll = 0;
  function pollThumbs(left = 8) {
    clearTimeout(thumbPoll);
    if (!HOME || !left || !(ST?.recent || []).some(r => r.thumbPending)) return;
    thumbPoll = setTimeout(async () => {
      const s = await api('/api/onboarding').catch(() => null); if (!s?.recent || !HOME) return;
      ST = s;
      for (const r of s.recent) {
        const th = HOME.querySelector(`.pc[data-r="${r.i}"] .th`); if (!th || th.querySelector('img') || r.thumbPending) continue;
        th.classList.remove('wait'); th.insertAdjacentHTML('afterbegin', thumbHtml(r));
      }
      pollThumbs(left - 1);
    }, 2500);
  }
  // S26 M183: thương hiệu mặc định của Tự lái (hàm thuần, 15_autopilot.js dùng chung qua Studio.apDefaults; scripts/tests/s26_m183.test.mjs)
  // <pure:apdefaults>
  const apPickBrand = ({ saved, onboard, brands }) => {
    const ids = (brands || []).map(b => b.id);
    if (saved === '__none' || (saved && ids.includes(saved))) return saved; // người dùng đã tự chọn: giữ
    if (onboard && ids.includes(onboard)) return onboard; // thương hiệu chọn ở hướng dẫn đầu
    return ids.length === 1 ? ids[0] : ''; // chỉ có một thương hiệu
  };
  const apKhoText = (brand, brands) => {
    const b = brand && brand !== '__none' ? (brands || []).find(x => x.id === brand) : null;
    return b ? `Video và thành phẩm vào Kho ${b.title || b.name || b.id}.` : brand === '__none' ? 'Video và thành phẩm vào Kho Chung (không thương hiệu).' : 'Video và thành phẩm vào Kho theo hồ sơ Tự lái.';
  };
  const apSkipText = steps => {
    const w = Object.entries(steps || {}).filter(([, s]) => s && s.state === 'warn').map(([id, s]) => `${s.label || id}${s.msg ? ` (${s.msg})` : ''}`);
    return w.length ? `Xong · bỏ qua: ${w.join(', ')}` : '';
  };
  // </pure:apdefaults>
  Studio.apDefaults = { pickBrand: apPickBrand, khoText: apKhoText, skipText: apSkipText };
  // <pure:homeq> S49 M388: khối việc nền của trang chủ. items: hàng đợi (/api/autopilot/state), review: video kênh chờ duyệt.
  // Việc xong chỉ giữ 24 giờ; lượt kiểm kênh định kỳ (autoscan) xong rồi không tính, không thì khối hiện mãi. test s49_m388.
  const HQ_DONE_MS = 24 * 3600e3;
  const homeQueue = ({ items, review, now }) => {
    const it = Array.isArray(items) ? items : [], rv = Array.isArray(review) ? review.length : 0;
    const of = (...st) => it.filter(x => st.includes(x.state));
    const latest = list => [...list].sort((a, b) => String(b.finished || '').localeCompare(String(a.finished || '')));
    const run = of('running'), wait = of('queued', 'paused'), bad = latest(of('error'));
    const done = latest(of('done').filter(x => x.kind !== 'autoscan' && now - Date.parse(x.finished) < HQ_DONE_MS));
    const summary = [run.length && `Đang chạy ${run.length} việc`, wait.length && `${wait.length} việc chờ`, bad.length && `${bad.length} việc lỗi`,
      done.length && `${done.length} việc xong trong 24 giờ`, rv && `${rv} video chờ duyệt`].filter(Boolean).join(' · ');
    const row = x => ({ title: x.title || x.input || '', tone: { running: 'run', done: 'done', error: 'err' }[x.state] || 'wait',
      text: x.state === 'running' ? `Đang làm ${Math.round((x.progress || 0) * 100)}%` : x.state === 'error' ? `Lỗi: ${x.error || ''}` : x.state === 'done' ? 'Xong' : x.state === 'paused' ? 'Tạm dừng' : 'Chờ' });
    return { show: !!summary, busy: run.length + wait.length > 0, review: rv, summary, rows: [...run, ...wait, ...bad, ...done].slice(0, 4).map(row) };
  };
  // </pure:homeq>
  let HQ = { items: [], review: [] }, hqPoll = 0;
  const HQ_ICON = { run: 'ti-loader-2 spin', wait: 'ti-clock', done: 'ti-circle-check', err: 'ti-alert-triangle' };
  const loadHq = async () => {
    const [st, rv] = await Promise.all([api('/api/autopilot/state').catch(() => null), api('/api/autochan/review').catch(() => null)]);
    // đọc lỗi thì giữ số liệu cũ
    HQ = { items: st && !st.error ? st.items || [] : HQ.items, review: rv && !rv.error ? rv.videos || [] : HQ.review };
  };
  // chỉ vẽ lại khi đổi, để nút đang bấm hay đang focus không bị thay giữa chừng
  function paintHq() {
    const el = HOME?.querySelector('#onb-hq'); if (!el) return false;
    const q = homeQueue({ ...HQ, now: Date.now() });
    el.hidden = !q.show;
    const html = !q.show ? '' : `<div class="hq-hd"><div class="hq-t"><h3>Hàng đợi và chờ duyệt</h3><p class="hq-sum">${esc(q.summary)}</p></div>
        ${q.review ? `<button type="button" class="primary" data-h="review"><i class="ti ti-eye-check"></i> Duyệt ${q.review} video</button>` : ''}
        <button type="button" data-h="aq" title="Mở panel Tự lái: hàng đợi, thư mục tự động"><i class="ti ti-list-details"></i> Mở hàng đợi</button></div>
      ${q.rows.length ? `<ul class="hq-list">${q.rows.map(r => `<li class="hq-${r.tone}"><i class="ti ${HQ_ICON[r.tone]}" aria-hidden="true"></i><span class="hq-nm" title="${esc(r.title)}">${esc(r.title)}</span><span class="hq-st" title="${esc(r.text)}">${esc(r.text)}</span></li>`).join('')}</ul>` : ''}`;
    if (el.dataset.sig !== html) { el.dataset.sig = html; el.innerHTML = html; }
    return q.busy;
  }
  // trang chủ còn mở thì hỏi lại: dày khi có việc chạy / chờ, thưa khi rảnh (thư mục tự động, kênh tự thêm việc)
  function pollHq() {
    clearTimeout(hqPoll);
    if (!HOME) return;
    hqPoll = setTimeout(async () => { await loadHq(); pollHq(); }, paintHq() ? 3000 : 20000);
  }
  const refreshHq = async () => { if (!HOME) return; await loadHq(); pollHq(); };
  Studio.homeQueueRefresh = refreshHq;

  // S41 M265: thương hiệu đang làm (bộ chọn đầu trang chủ): Dự án mới, Dựng theo mẫu, Sửa dùng nó. Đổi thì nhớ vào onboarding.json (brand).
  let BR = [], SEL = '';
  const brName = b => b?.title || b?.name || b?.id || '';
  const pickSel = (brands, want) => { const ids = brands.map(b => b.id); return want && ids.includes(want) ? want : ids.length === 1 ? ids[0] : ''; };
  function paintSel() {
    if (!HOME) return;
    const b = BR.find(x => x.id === SEL), lg = HOME.querySelector('#onb-brlg'), ed = HOME.querySelector('[data-h="bedit"]');
    if (ed) ed.hidden = !b;
    if (!lg) return;
    lg.hidden = !b; lg.style.background = '';
    lg.innerHTML = b?.logoUrl ? `<img src="${esc(avsUrl(b.logoUrl))}" alt="">` : esc(brName(b).trim().charAt(0).toUpperCase());
    if (b && !b.logoUrl && /^#[0-9a-f]{3,8}$/i.test(b.primary || '')) lg.style.background = b.primary; // màu chủ đạo của thương hiệu (giá trị người dùng, đã kiểm dạng #hex)
  }

  async function openHome() {
    await loadState();
    const [brands] = await Promise.all([api('/api/brands').catch(() => null), loadHq()]);
    const nb = Array.isArray(brands) ? brands.length : -1;
    BR = Array.isArray(brands) ? brands : [];
    SEL = pickSel(BR, ST?.brand);
    hideHome();
    HOME = document.createElement('div'); HOME.id = 'onb-home';
    const p = purpose(ST?.purpose), rec = groupRecent(ST?.recent || []);
    const chip = (act, ic, title, tipText) => `<button class="chip" data-h="${act}" title="${esc(tipText)}"><i class="ti ${ic}"></i>${title}</button>`;
    const kb = [...new Map(rec.filter(r => !r.gone).map(r => [r.brand || '', r.kho || 'Chung'])).entries()];
    HOME.innerHTML = `<div class="in"><div class="hside">
      <div class="brsel"><span class="lg" id="onb-brlg" hidden></span><label for="onb-br">Thương hiệu</label><select id="onb-br"><option value="">Không thương hiệu · Kho Chung</option>${BR.map(b => `<option value="${esc(b.id)}" ${b.id === SEL ? 'selected' : ''}>${esc(brName(b))}</option>`).join('')}</select>
        <button class="ghost icon" data-h="bedit" title="Sửa thương hiệu đang chọn" aria-label="Sửa thương hiệu đang chọn" hidden><i class="ti ti-pencil"></i></button>
        <button data-h="bnew"><i class="ti ti-plus"></i> Thương hiệu mới</button></div>
      <div class="strip" role="navigation" aria-label="Cách bắt đầu"><span class="navon" aria-current="page"><i class="ti ti-home"></i>Trang chủ</span>
        ${chip('autochan', 'ti-refresh-dot', 'Kênh tự động', 'Kênh đã lưu: video nổi bật, tải về Kho, video mới được xử lý theo mẫu rồi chờ bạn duyệt').replace('</button>', '<span class="ac-new" hidden></span></button>')}
        <p class="grp">Tạo từ</p>${chip('tpl', 'ti-layout-grid', 'Mẫu', p ? `Chọn mẫu trước, gợi ý cho ${p[2]}` : 'Chọn mẫu trước rồi thay video, chữ')}
        ${chip('draft', 'ti-layout-board-split', 'Kịch bản', 'Có kịch bản, chưa quay: Claude dựng sẵn 3 phương án kèm danh sách cảnh cần quay')}
        ${chip('long', 'ti-scissors', 'Video dài', 'Tách từ livestream, podcast, buổi học: AI chọn đoạn hay')}${chip('batch', 'ti-stack-2', 'Bảng Excel/CSV', 'Hàng loạt: nhiều video cùng mẫu từ một file bảng')}</div>
      <div class="links"><button data-h="wiz"><i class="ti ti-route"></i> Hướng dẫn chuẩn bị</button>
        <button data-h="sample" title="Mở một video mẫu có sẵn để xem Studio làm được gì"><i class="ti ti-player-play"></i> Xem thử dự án mẫu</button></div></div>
    <div class="hmain"><div class="hd"><div class="grow"><h1>Bạn muốn làm video gì hôm nay?</h1><p class="sub">Thả video vào Dự án mới để tự dựng hoặc để AI làm hết, hoặc mở lại một dự án bên dưới.</p></div>
        <button class="hopen" data-h="opendir" title="Mở một thư mục dự án có sẵn trên máy (có timeline.json)"><i class="ti ti-folder-open"></i> Mở thư mục…</button>
        ${ST?.project ? '<button class="ghost" data-h="close" title="Về trình chỉnh sửa (Esc)"><i class="ti ti-x"></i> Đóng</button>' : ''}</div>
      ${nb === 0 ? `<div class="prep"><i class="ti ti-briefcase"></i><div><b>Chưa có thương hiệu</b><small>Tạo một thương hiệu (tên, logo, màu) để video mới có sẵn logo và lời kết. Không bắt buộc.</small></div>
        <button class="primary" data-h="bnew"><i class="ti ti-plus"></i> Thương hiệu mới</button><button class="ghost" data-h="prep">Hướng dẫn từng bước</button></div>` : ''}
      <div class="hero"><div class="hnew" id="onb-new" role="button" tabindex="0" aria-label="Dự án mới: thả hoặc chọn video"><span class="ic"><i class="ti ti-plus"></i></span>
          <div class="htx"><b>Dự án mới</b><p>Thả một hay nhiều video vào đây, hoặc bấm để chọn từ máy. Bạn tự dựng, hoặc để AI làm hết chạy nền.</p>
          <div class="hacts"><span class="go"><i class="ti ti-upload"></i>Chọn video từ máy</span><button type="button" class="alt" data-h="kho"><i class="ti ti-folders"></i>Video có sẵn trong Kho</button></div></div>
          <input type="file" accept="video/*,.mov,.mkv,.m4v" multiple hidden></div></div>
      <div class="hblk hq" id="onb-hq" hidden></div>
      <div class="hblk"><div class="rhd"><h3>Dự án gần đây</h3></div><div id="onb-rec"></div></div></div></div>`;
    HOME.addEventListener('click', onHome);
    HOME.addEventListener('change', e => {
      if (e.target.id === 'onb-br') { SEL = e.target.value; paintSel(); saveState({ brand: SEL }).catch(() => {}); }
    });
    // thả tệp ra ngoài ô thả: không để trình chỉnh sửa (đang mở bên dưới) chép tệp vào media/ của dự án
    for (const ev of ['dragover', 'drop']) HOME.addEventListener(ev, e => { e.preventDefault(); e.stopPropagation(); });
    document.body.appendChild(HOME);
    VC = Studio.vcard.mount(HOME.querySelector('#onb-rec'), { key: 'home', items: () => groupRecent(ST?.recent || []), card: projCard, brands: kb, onClean: cleanGone,
      goneLabel: n => `${n} dự án không còn trên máy`, emptyHtml: '<div class="empty">Chưa có dự án nào. Thả một video vào Dự án mới ở trên để bắt đầu.</div>' });
    paintSel(); wireNew(); Studio.newflow?.paintHome(); Studio.autochan?.paintHome(); // S49 M389: số video mới của các kênh
    document.addEventListener('keydown', homeKey, true);
    pollThumbs(); pollHq();
  }
  // S41 M265: ô Dự án mới: thả / chọn một hay nhiều video.
  // S41 M267/M270: nhiều video → một dự án chứa đủ N video (hộp Dự án mới chép cả N vào Kho, /api/new nhận files[]); lúc tạo không
  // chép lời, không cắt, không phụ đề. Dự án mở ở bước Chuẩn bị; chép lời + ghép thứ tự ở Nguồn → Ghép cảnh quay, phụ đề / cắt ở Dựng.
  function wireNew() {
    const dz = HOME.querySelector('#onb-new'), inp = dz.querySelector('input[type=file]');
    const take = files => {
      const vids = files.filter(f => /^video\//.test(f.type) || /\.(mp4|mov|m4v|mkv|webm|avi|mts)$/i.test(f.name));
      if (vids.length < files.length) toast(`Bỏ qua ${files.length - vids.length} tệp không phải video`);
      if (!vids.length) return;
      // video thêm vào media/ phải là đuôi Ghép cảnh quay đọc được (merge_takes VID, new_project moreVideos)
      const more = vids.slice(1).filter(f => /\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name));
      if (more.length < vids.length - 1) toast(`Bỏ qua ${vids.length - 1 - more.length} video khác định dạng mp4 / mov / m4v / webm / mkv`);
      openNewProj({ file: vids[0], more });
    };
    dz.addEventListener('dragover', e => { e.preventDefault(); e.stopPropagation(); dz.classList.add('over'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('over'));
    dz.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); dz.classList.remove('over'); if (e.dataTransfer.files.length) take([...e.dataTransfer.files]); });
    dz.addEventListener('click', e => { if (e.target === inp || e.target.closest('[data-h]')) return; inp.click(); });
    dz.addEventListener('keydown', e => { if (e.target === dz && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); inp.click(); } });
    inp.addEventListener('change', () => { if (inp.files.length) take([...inp.files]); inp.value = ''; });
  }
  async function openDir(b) {
    b.classList.add('busy');
    try {
      const r = await api('/api/kho/pick-folder', {}).catch(() => ({ error: 'Không mở được hộp chọn thư mục' }));
      if (r.error) return toast(r.error);
      if (r.unsupported) return toast('Máy này không mở được hộp chọn thư mục');
      if (!r.path) return; // huỷ
      if (canSave()) { await Studio.saveNow().catch(() => {}); if (Studio.dirty) return toast('Chưa lưu được dự án đang mở'); }
      const j = await api('/api/onboarding/open-dir', { dir: r.path }).catch(e => ({ error: e.message }));
      if (j.error) return toast(j.error);
      location.reload();
    } finally { b.classList.remove('busy'); }
  }
  async function onHome(e) {
    const m = e.target.closest('[data-m]'); if (m) return openMenu(m);
    const r = e.target.closest('[data-r]');
    if (r) {
      if (r.classList.contains('cur')) return hideHome(); // dự án đang sửa: về trình chỉnh sửa
      if (r.disabled) return;
      const m = r.querySelector('small.mt');
      r.disabled = true; m.textContent = 'đang mở…';
      // S17 M126: lưu dự án đang mở trước khi đổi sang dự án khác; lưu không được thì dừng, không bỏ mất thay đổi
      if (canSave()) { await Studio.saveNow().catch(() => {}); if (Studio.dirty) { r.disabled = false; m.textContent = 'chưa lưu được dự án đang mở'; return; } }
      const j = await api('/api/onboarding/open', { i: +r.dataset.r }).catch(err => ({ error: err.message }));
      if (j.error) { toast(j.error); return openHome(); }
      return location.reload();
    }
    const b = e.target.closest('[data-h]'); if (!b) return;
    const a = b.dataset.h;
    if (a === 'close') return hideHome();
    if (a === 'kho') return openNewProj({});
    if (a === 'opendir') return openDir(b);
    if (a === 'wiz') return openWizard(0, { replay: true });
    if (a === 'prep') return openWizard(0);
    if (a === 'autochan') return Studio.autochan?.open(); // S47 M366: màn nổi trên trang chủ (98_autochan)
    if (a === 'review') return Studio.autochan?.open('review'); // S49 M388: từ khối việc nền
    if (a === 'draft') return Studio.scriptDraft?.open(); // S27 M191: hộp nổi trên trang chủ; Dùng cho video mới thì trang tải lại
    if (a === 'bnew') return openNewBrand();
    if (a === 'bedit') return SEL && openWizard(0, { brand: SEL });
    if (a === 'sample') {
      b.disabled = true;
      try {
        if (canSave()) { await Studio.saveNow(); if (Studio.dirty) throw new Error('Chưa lưu được dự án đang mở'); } // lưu trước khi đổi sang dự án mẫu
        const j = await api('/api/onboarding/sample', {});
        if (j.error) throw new Error(j.error);
      } catch (err) { b.disabled = false; return toast(err.message || 'Không mở được dự án mẫu'); }
      return location.reload();
    }
    // S41 M265 (kiểu CapCut "Template → thay media"): chọn mẫu trước trong thư viện nổi (xem trước), "Dùng mẫu này" mới hỏi video
    // (library.js: chưa có dự án / khác thương hiệu → Studio.newProject({ brand, tpl })). Không còn bắt chọn video trước.
    if (a === 'tpl') {
      if (Studio.openTemplates) return Studio.openTemplates({ brand: SEL });
      if (ST?.project) { hideHome(); return openTemplates(ST.purpose); }
      return toast('Thư viện mẫu chưa sẵn sàng, thử lại sau giây lát');
    }
    hideHome();
    openPanel({ aq: 'autopilot', long: 'longform', batch: 'batch' }[a]);
  }

  // ---------- S41 M265: hộp nhỏ dùng chung (có X, Esc đóng; bấm nền không đóng để khỏi mất chữ đang gõ) ----------
  function sheet(id, onClose) {
    document.getElementById(id)?.remove();
    const ov = document.createElement('div'); ov.className = 'onb-ov'; ov.id = id;
    ov.innerHTML = `<div class="onb-card sm" role="dialog" aria-modal="true" aria-labelledby="${id}-t"></div>`;
    for (const ev of ['dragover', 'drop']) ov.addEventListener(ev, e => { e.preventDefault(); e.stopPropagation(); });
    ov.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } });
    document.body.appendChild(ov);
    return ov.firstElementChild;
  }
  const xBtn = '<button type="button" class="ghost icon onb-x" data-o="x" title="Đóng (Esc)" aria-label="Đóng"><i class="ti ti-x"></i></button>';

  // ---------- S41 M265: Dự án mới (khổ + thương hiệu, có mặc định) → vào thẳng màn dựng ----------
  const lsGet = (k, d = '') => { try { return localStorage.getItem('avs.' + k) || d; } catch { return d; } };
  const ORIENTS = [['auto', 'Theo video', 'Giữ khổ của video'], ['vertical', 'Dọc 9:16', 'TikTok, Reels'], ['horizontal', 'Ngang 16:9', 'YouTube']];
  let NP = null;
  // <pure:npmode> S49 M388: hai cách làm sau khi thả video, ghi rõ ra gì theo số video. test s49_m388
  const npMode = v => (v === 'ai' ? 'ai' : 'self');
  const npText = (mode, n) => (npMode(mode) === 'ai'
    ? { out: `${n} video → ${n} thành phẩm${n > 1 ? ' riêng' : ''}`, go: `Thêm ${n} video vào hàng đợi`, icon: 'ti-rocket',
      intro: 'AI tự cắt, thêm phụ đề, hiệu ứng, nhạc và xuất video. Chạy nền trong hàng đợi, bạn làm việc khác được.',
      more: 'mỗi video thành một thành phẩm riêng' }
    : { out: `${n} video → 1 dự án`, go: 'Tạo và mở', icon: 'ti-arrow-right',
      intro: `Mở màn dựng, làm lần lượt: Chuẩn bị (sản phẩm) → Nguồn (kịch bản${n > 1 ? ', ghép cảnh quay' : ''}) → Dựng (phụ đề, cắt, nhạc, graphic). Studio không tự dựng.`,
      more: 'chép cả vào Kho, chưa chép lời; sắp thứ tự ở bước Nguồn' });
  // </pure:npmode>
  function closeNewProj() { NP?.xhr?.abort(); document.getElementById('onb-np')?.remove(); NP = null; }
  function packFor(id) {
    const bk = BR.find(b => b.id === id), PK = (Studio.win?.PACKS || []).filter(p => p.recipe), last = lsGet('newPack');
    if (PK.length && window.PackPick) return window.PackPick.defaultPack({ brand: bk, purpose: ST?.purpose, last, packs: PK });
    return bk?.pack || last || window.PackPick?.PURPOSE_PACK?.[ST?.purpose] || 'slate'; // khung xem trước chưa nạp engine: server kiểm gói
  }
  async function openNewProj({ file = null, more = [] } = {}) {
    closeNewProj();
    if (!BR.length) BR = await api('/api/brands').then(b => (Array.isArray(b) ? b : [])).catch(() => []);
    NP = { file, more, brand: SEL, orient: { '16:9': 'horizontal', '9:16': 'vertical' }[ST?.aspect] || 'auto', path: '', vp: null, xhr: null, busy: false, mode: npMode(lsGet('newMode')) };
    const box = sheet('onb-np', closeNewProj);
    const n = file ? more.length + 1 : 1;
    const moreList = more.length ? `<div class="onb-nv onb-more"><i class="ti ti-stack-2"></i><span><b>+ ${more.length} video nữa</b> · <span id="onb-np-more"></span><small title="${esc(more.map(f => f.name).join('\n'))}">${esc(more.map(f => f.name).join(' · '))}</small></span></div>` : '';
    box.innerHTML = `<div class="onb-head x"><h2 id="onb-np-t">Dự án mới${more.length ? ` · ${more.length + 1} video` : ''}</h2><p id="onb-np-intro"></p></div>${xBtn}
      <div class="onb-body"><div class="onb-f"><label>Video</label>${file ? `<div class="onb-nv"><i class="ti ti-movie"></i><b title="${esc(file.name)}">${esc(file.name)}</b><span id="onb-np-up">Đang chép 0%</span></div>${moreList}` : '<div id="onb-nvp"></div>'}</div>
        <div class="onb-f"><label>Cách làm</label><div class="onb-seg onb-mode">${[['self', 'Tôi tự dựng'], ['ai', 'AI làm hết']].map(([v, l]) => `<button type="button" data-md="${v}">${l}<small>${npText(v, n).out}</small></button>`).join('')}</div></div>
        <div class="onb-f" id="onb-np-or"><label>Khổ hình${tip('Khổ soạn của dự án. Bản vuông 1:1 chọn thêm khi xuất.')}</label><div class="onb-seg">${ORIENTS.map(([v, l, s]) => `<button type="button" data-or="${v}" class="${v === NP.orient ? 'on' : ''}" aria-pressed="${v === NP.orient}">${l}<small>${s}</small></button>`).join('')}</div></div>
        <div class="onb-f"><label for="onb-np-br">Thương hiệu · Kho${tip('Logo, màu và lời kết của thương hiệu vào video; video và thành phẩm lưu trong Kho của nó.')}</label><select id="onb-np-br"><option value="">Không thương hiệu · Kho Chung</option>${BR.map(b => `<option value="${esc(b.id)}" ${b.id === NP.brand ? 'selected' : ''}>${esc(brName(b))}</option>`).join('')}</select>
          <p class="onb-hint" id="onb-np-ai"><span id="onb-np-kho"></span> Khổ hình theo phong cách dựng của thương hiệu. <button type="button" class="ghost mini onb-qlink" data-o="queue"><i class="ti ti-list-details"></i> Hàng đợi, thư mục tự động</button></p></div>
        <p class="onb-err" id="onb-err"></p></div>
      <div class="onb-foot"><button type="button" class="ghost" data-o="x">Huỷ</button><span class="grow"></span><button type="button" class="primary" data-o="go" ${file ? 'disabled' : ''}></button></div>`;
    const paintMode = () => {
      const t = npText(NP.mode, n), $b = s => box.querySelector(s);
      box.querySelectorAll('[data-md]').forEach(x => { x.classList.toggle('on', x.dataset.md === NP.mode); x.setAttribute('aria-pressed', x.dataset.md === NP.mode); });
      $b('#onb-np-intro').textContent = t.intro;
      if ($b('#onb-np-more')) $b('#onb-np-more').textContent = t.more;
      $b('#onb-np-or').hidden = NP.mode === 'ai'; $b('#onb-np-ai').hidden = NP.mode !== 'ai';
      $b('[data-o=go]').innerHTML = `<i class="ti ${t.icon}"></i> ${t.go}`;
      $b('#onb-np-kho').textContent = apKhoText(NP.brand || '__none', BR);
    };
    box.querySelectorAll('[data-md]').forEach(b => (b.onclick = () => { if (NP.busy) return; NP.mode = b.dataset.md; paintMode(); }));
    box.querySelector('[data-o=queue]').onclick = () => { closeNewProj(); hideHome(); openPanel('autopilot'); };
    paintMode();
    box.querySelectorAll('[data-o=x]').forEach(b => (b.onclick = closeNewProj));
    box.querySelectorAll('[data-or]').forEach(b => (b.onclick = () => { NP.orient = b.dataset.or; box.querySelectorAll('[data-or]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); }));
    box.querySelector('#onb-np-br').onchange = e => { NP.brand = e.target.value; NP.vp?.setBrand(NP.brand); paintMode(); };
    box.querySelector('[data-o=go]').onclick = createProj;
    if (!file) { NP.vp = Studio.videoPicker?.(box.querySelector('#onb-nvp'), { brand: NP.brand }); return; }
    // thả từ trang chủ: chép ngay vào Nguon của Kho thương hiệu đang chọn (như "Chọn từ máy…" của bộ chọn video).
    // S41 M270: thả nhiều video thì chép lần lượt đủ N video (không cất IndexedDB chờ dự án mở); Kho cố định từ lúc chép
    const my = NP, all = [file, ...more], up = box.querySelector('#onb-np-up'), go = box.querySelector('[data-o=go]'), sel = box.querySelector('#onb-np-br');
    const total = all.reduce((a, f) => a + (f.size || 0), 0) || 1;
    sel.disabled = true; sel.title = 'Video đang chép vào Kho của thương hiệu này';
    my.paths = [];
    const fail = m => { if (NP !== my) return; up.textContent = 'Chưa chép được'; sel.disabled = false; err(m); };
    const next = (i, done) => {
      if (NP !== my) return;
      if (i >= all.length) { my.path = my.paths[0]; up.textContent = 'Đã chép vào Kho'; go.disabled = false; go.focus(); return; }
      const f = all[i], x = new XMLHttpRequest(), tag = all.length > 1 ? ` ${i + 1}/${all.length}` : '';
      my.xhr = x;
      x.open('POST', `/api/pick/upload?brand=${encodeURIComponent(my.brand)}&name=${encodeURIComponent(f.name)}`);
      x.upload.onprogress = e => { if (e.lengthComputable && up) up.textContent = `Đang chép${tag} · ${Math.round((done + e.loaded) / total * 100)}%`; };
      x.onload = () => {
        if (NP !== my) return;
        let r = {}; try { r = JSON.parse(x.responseText); } catch { /* lỗi server không trả JSON */ }
        if (!r.path) return fail(`Không chép được ${all.length > 1 ? `video ${f.name}` : 'video'}: ${r.error || x.status}`);
        my.paths.push(r.path); next(i + 1, done + (f.size || 0));
      };
      x.onerror = () => fail(`Không chép được ${all.length > 1 ? `video ${f.name}` : 'video'}`);
      x.send(f);
    };
    next(0, 0);
  }
  async function createProj() {
    if (!NP || NP.busy) return;
    const video = NP.file ? NP.path : NP.vp?.value || '';
    if (!video) return err(NP.file ? 'Đợi chép video xong' : 'Chọn video trước');
    const go = document.querySelector('#onb-np [data-o=go]'), brand = NP.brand, orient = NP.orient;
    NP.busy = true; go.disabled = true; err('');
    try { localStorage.setItem('avs.newMode', NP.mode); } catch { /* không lưu được: lần sau về "Tôi tự dựng" */ }
    if (NP.mode === 'ai') return queueProj(NP, NP.file ? NP.paths : [video], go);
    // lưu dự án đang mở trước khi server đóng nó; lưu hỏng thì dừng, không bỏ mất chỉnh sửa
    if (canSave() && Studio.dirty) { await Studio.saveNow().catch(() => {}); if (Studio.dirty) { NP.busy = false; go.disabled = false; return err('Chưa lưu được dự án đang mở, chưa tạo dự án mới'); } }
    const title = video.split(/[\\/]/).pop().replace(/\.\w+$/, '');
    // S41 M270: nhiều video → files[] (đủ N, đã chép vào Kho): server không chép lời / cắt / phụ đề, đưa video còn lại vào media/
    const paths = NP.file && NP.paths?.length > 1 ? NP.paths : null, more = paths ? paths.length - 1 : 0;
    const r = await api('/api/new', { video, ...(paths ? { files: paths } : {}), pack: packFor(brand), title, orient, brand: brand || undefined, model: lsGet('newModel', 'large-v3-turbo'), manual: true }).catch(e => ({ ok: false, error: e.message }));
    if (!r.ok) { if (NP) { NP.busy = false; go.disabled = false; } return Studio.jobs?.refuse ? Studio.jobs.refuse(r) : err(r.error || 'Chưa tạo được dự án'); }
    const open = !!Studio.TL; closeNewProj();
    if (open) document.body.classList.add('np-busy'); // dự án cũ đã đóng phía server: che trình chỉnh sửa trong lúc tạo
    const b = BR.find(x => x.id === brand);
    // khoá timeline khi còn dự án cũ mở (không tự lưu đè); xong thì mở dự án mới ở bước Chuẩn bị (01_workflow.js đọc OPEN_KEY một lần).
    // S41 M267: đi lần lượt từng bước (chủ repo 2026-11-23), không nhảy thẳng tới Dựng
    Studio.jobs?.track({ kind: 'new', title: 'Tạo dự án mới', name: more ? `${title} và ${more} video khác` : title, lock: open, note: b ? `Kho ${brName(b)}` : 'Kho Chung',
      onDone: () => { try { sessionStorage.setItem(Studio.workflow?.OPEN_KEY || 'avs-open-step', 'prep'); } catch { /* không có sessionStorage */ } location.reload(); return { text: 'Đang mở dự án mới…' }; },
      onFail: j => { document.body.classList.remove('np-busy'); return { text: j.step || 'Chưa tạo được dự án mới', acts: [{ label: 'Tải lại trang', icon: 'ti-refresh', on: () => location.reload() }] }; } });
    toast(more ? `Đang chuẩn bị ${more + 1} video (chưa chép lời, chưa dựng), xong tự mở bước Chuẩn bị.` : 'Đang tạo dự án: nhận giọng làm lời thoại, xong tự mở bước Chuẩn bị.');
  }

  // S49 M388: "AI làm hết": mỗi video đã nằm trong Kho thành một việc Tự lái. Không đụng dự án đang mở.
  async function queueProj(np, paths, go) {
    const brand = np.brand || '__none';
    let ok = 0; const bad = [];
    for (const input of paths) {
      const r = await api('/api/autopilot/enqueue', { input, brand, source: 'upload' }).catch(e => ({ error: e.message }));
      if (r.error) bad.push(`${input.split(/[\\/]/).pop()}: ${r.error}`); else ok++;
    }
    if (!ok) { if (NP === np) { np.busy = false; go.disabled = false; err(bad[0]); } else toast(bad[0]); return; }
    if (NP === np) closeNewProj();
    api('/api/autopilot/settings', { brand }).catch(() => {}); // thư mục tự động và panel Tự lái dùng cùng thương hiệu
    toast(`Đã thêm ${ok} video vào hàng đợi. Video chạy nền, bạn cứ làm việc khác.${bad.length ? ` Không thêm được ${bad.length}: ${bad.join('; ')}` : ''}`);
    Studio.autopilotRefresh?.(); refreshHq();
  }

  // ---------- S41 M265: Thương hiệu mới: hộp nhỏ (tên, logo, 2 màu, font). Không ghi gì trước khi bấm Tạo ----------
  const FONTS = ['Be Vietnam Pro', 'Inter', 'Montserrat', 'Roboto', 'Nunito', 'Playfair Display', 'Lexend', 'Oswald'];
  const NB_COLORS = ['#1f6feb', '#f59e0b']; // design-token-ok: màu mặc định của brand kit là dữ liệu video, không phải màu giao diện
  let NB = null;
  function closeNewBrand() { if (NB?.logoUrl?.startsWith('blob:')) URL.revokeObjectURL(NB.logoUrl); document.getElementById('onb-nb')?.remove(); NB = null; }
  function openNewBrand() {
    closeNewBrand();
    NB = { name: '', font: '', logoFile: null, logoUrl: '', colors: [...NB_COLORS], busy: false };
    sheet('onb-nb', closeNewBrand); renderNB();
    document.getElementById('onb-nb-name')?.focus();
  }
  function renderNB() {
    const box = document.querySelector('#onb-nb .onb-card'); if (!box || !NB) return;
    box.innerHTML = `<div class="onb-head x"><h2 id="onb-nb-t">Thương hiệu mới</h2><p>Tên, logo, màu và font. Giọng văn, lời kêu gọi, sản phẩm điền sau ở panel Thương hiệu.</p></div>${xBtn}
      <div class="onb-body">${field('onb-nb-name', 'Tên thương hiệu', 'Hiện ở phần giới thiệu và lời kêu gọi cuối video.', text('onb-nb-name', NB.name, 'Ví dụ: Nhà Đẹp Sài Gòn'))}
        <div class="onb-f"><label>Logo <em>(không bắt buộc)</em>${tip('PNG nền trong suốt hiện đẹp nhất. Màu tự lấy từ logo, đổi được.')}</label><div class="onb-drop" id="onb-nb-logo" role="button" tabindex="0"><div class="onb-logo">${NB.logoUrl ? `<img src="${esc(NB.logoUrl)}" alt="Logo">` : '<i class="ti ti-photo"></i>'}</div>
          <div><b>${NB.logoUrl ? 'Đổi logo' : 'Kéo thả logo vào đây'}</b><span>hoặc bấm để chọn ảnh PNG, JPG, WebP, SVG</span></div><input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden></div></div>
        <div class="onb-g2"><div class="onb-f"><label for="onb-nb-c1">Màu chính</label><div class="onb-sw"><input type="color" id="onb-nb-c1" value="${esc(NB.colors[0])}"></div></div>
          <div class="onb-f"><label for="onb-nb-c2">Màu nhấn</label><div class="onb-sw"><input type="color" id="onb-nb-c2" value="${esc(NB.colors[1])}"></div></div></div>
        ${field('onb-nb-font', 'Font chữ <em>(không bắt buộc)</em>', 'Để trống: dùng font của gói style.', `<input id="onb-nb-font" list="onb-nb-fonts" value="${esc(NB.font)}" placeholder="Be Vietnam Pro"><datalist id="onb-nb-fonts">${FONTS.map(f => `<option value="${esc(f)}">`).join('')}</datalist>`)}
        <p class="onb-err" id="onb-err"></p></div>
      <div class="onb-foot"><button type="button" class="ghost" data-o="x">Huỷ</button><span class="grow"></span><button type="button" class="primary" data-o="create" ${NB.busy ? 'disabled' : ''}>${NB.busy ? '<i class="ti ti-loader-2 spin"></i> Đang tạo…' : '<i class="ti ti-check"></i> Tạo'}</button></div>`;
    const sync = () => { if (!NB) return; NB.name = box.querySelector('#onb-nb-name').value; NB.font = box.querySelector('#onb-nb-font').value; NB.colors = [box.querySelector('#onb-nb-c1').value, box.querySelector('#onb-nb-c2').value]; };
    box.querySelectorAll('input').forEach(i => i.addEventListener('input', sync));
    box.querySelectorAll('[data-o=x]').forEach(b => (b.onclick = closeNewBrand));
    box.querySelector('[data-o=create]').onclick = () => { sync(); createBrand(); };
    box.querySelector('#onb-nb-name').addEventListener('keydown', e => { if (e.key === 'Enter') { sync(); createBrand(); } });
    const dz = box.querySelector('#onb-nb-logo');
    dz.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); dz.querySelector('input').click(); } });
    dropzone(dz, async files => {
      const f = files.find(x => /^image\//.test(x.type)); if (!f) return err('Logo phải là ảnh (PNG, JPG, WebP hoặc SVG).');
      if (f.size > 10 * 1024 * 1024) return err('Logo lớn quá 10 MB, chọn ảnh nhỏ hơn.');
      sync(); NB.logoFile = f; if (NB.logoUrl.startsWith('blob:')) URL.revokeObjectURL(NB.logoUrl); NB.logoUrl = URL.createObjectURL(f);
      try { const c = await logoColors(f); if (c[0]) NB.colors = [c[0], c[1] || c[0]]; } catch { /* giữ màu đang chọn */ }
      renderNB();
    });
  }
  async function createBrand() {
    if (!NB || NB.busy) return;
    const name = NB.name.trim(); if (!name) { err('Nhập tên thương hiệu.'); return document.getElementById('onb-nb-name')?.focus(); }
    NB.busy = true; renderNB();
    try {
      const brand = { title: name, name, primary: NB.colors[0], accent: NB.colors[1] || NB.colors[0] };
      const font = fontValue(NB.font, ''); if (font) brand.font = font;
      let b = await api('/api/brands/save', { brand });
      if (b.error) throw new Error(b.error);
      if (NB?.logoFile) {
        const r = await fetch(`/api/brands/logo?id=${encodeURIComponent(b.id)}&name=${encodeURIComponent(NB.logoFile.name)}`, { method: 'POST', body: NB.logoFile });
        const j = await r.json().catch(() => ({})); if (!r.ok || j.error) toast(`Đã tạo thương hiệu, chưa tải được logo: ${j.error || r.status}`); else b = j;
      }
      await saveState({ brand: b.id }).catch(() => {}); // thương hiệu đang làm của trang chủ
      closeNewBrand(); toast(`Đã tạo thương hiệu ${brName(b) || name}`);
      Studio.brandsReload?.();
      if (HOME) openHome();
    } catch (e) { if (NB) { NB.busy = false; renderNB(); err(e.message || 'Chưa tạo được thương hiệu'); } }
  }

  // ---------- S41 M265: 4 coachmark lần đầu vào màn dựng (lõi 02_tour.core.js) ----------
  let TOUR = null, tourWait = false;
  const shown = sel => { const el = document.querySelector(sel); if (!el || el.closest('[hidden]') || getComputedStyle(el).visibility !== 'visible') return false; const r = el.getBoundingClientRect(); return r.width > 8 && r.height > 8; }; // ngăn thư viện đóng vẫn có kích thước, chỉ visibility: hidden
  function startTour(o = {}) {
    const C = window.TourCore; if (!C) return;
    endTour(true);
    const steps = C.pickSteps(C.STEPS, shown); if (!steps.length) return;
    TOUR = { steps, i: 0, replay: !!o.replay };
    // bấm ra ngoài là tắt và cú bấm vẫn tới nút bên dưới (không chặn thao tác); Esc tắt
    setTimeout(() => { if (TOUR) document.addEventListener('pointerdown', tourOut, true); }, 0);
    document.addEventListener('keydown', tourKey, true); addEventListener('resize', drawTour);
    drawTour();
  }
  function drawTour() {
    if (!TOUR) return;
    const C = window.TourCore, n = TOUR.steps.length, s = C.anchor(TOUR.steps[TOUR.i], shown), el = s && document.querySelector(s.sel);
    if (!el) return endTour();
    const mk = (id, cls) => document.getElementById(id) || Object.assign(document.body.appendChild(document.createElement('div')), { id, className: cls });
    const ring = mk('onb-ring', 'onb-ring'), bub = mk('onb-tour', 'onb-tour');
    bub.setAttribute('role', 'dialog'); bub.setAttribute('aria-label', `Hướng dẫn ${TOUR.i + 1}/${n}: ${s.title}`);
    const r = el.getBoundingClientRect();
    for (const [k, v] of Object.entries(C.ring(r, innerWidth, innerHeight))) ring.style[k] = v + 'px';
    bub.innerHTML = `<b>${esc(s.title)}</b>${esc(s.text)}<div class="ta"><small>${TOUR.i + 1}/${n}</small><span class="grow"></span>
      <button type="button" class="ghost" data-t="off">Tắt hướng dẫn</button><button type="button" class="primary" data-t="next">${TOUR.i + 1 < n ? 'Tiếp' : 'Xong'}</button></div>`;
    const p = C.place(r, bub.offsetWidth, bub.offsetHeight, innerWidth, innerHeight);
    Object.assign(bub.style, { left: p.x + 'px', top: p.y + 'px' }); bub.dataset.side = p.side;
    bub.querySelector('[data-t=next]').onclick = () => { const k = C.advance(TOUR.i, n); if (k < 0) endTour(); else { TOUR.i = k; drawTour(); } };
    bub.querySelector('[data-t=off]').onclick = () => endTour();
  }
  function tourOut(e) { if (TOUR && !e.target.closest('#onb-tour')) endTour(); }
  function tourKey(e) { if (TOUR && e.key === 'Escape') endTour(); }
  function endTour(silent) {
    if (!TOUR) return;
    const t = TOUR; TOUR = null;
    document.getElementById('onb-ring')?.remove(); document.getElementById('onb-tour')?.remove();
    document.removeEventListener('pointerdown', tourOut, true); document.removeEventListener('keydown', tourKey, true); removeEventListener('resize', drawTour);
    if (silent) return;
    const patch = window.TourCore.endPatch({ replay: t.replay, seen: ST?.tour }); // xem lại từ menu ⋯: không ghi gì
    if (patch) saveState(patch).catch(() => {});
  }
  // tự mở một lần khi trang chủ, hộp hướng dẫn, hộp nhỏ và modal đều đã đóng
  function maybeTour(left = 20) {
    if (!tourWait || TOUR) return;
    const busy = HOME || document.querySelector('.onb-ov') || document.getElementById('modal')?.hidden === false || document.body.classList.contains('proj-busy');
    if (busy) { if (!HOME && left > 0) setTimeout(() => maybeTour(left - 1), 1500); return; } // trang chủ đóng thì hideHome gọi lại
    tourWait = false; setTimeout(() => startTour(), 600);
  }
  Studio.startTour = startTour;

  // ---------- start ----------
  Studio.openOnboarding = () => openWizard(0);
  Studio.logoColors = logoColors; // M91: ô Gợi ý bằng AI của panel Thương hiệu đo màu logo cùng một cách
  Studio.onboardingPurpose = async () => purpose((await loadState())?.purpose)?.[2] || '';
  Studio.openHome = openHome; Studio.hideHome = hideHome;
  // Home button first in the header (logo removed to save space) (not addTopButton: 01_workflow moves step-less header buttons into the ⋯ menu).
  { const b = document.createElement('button'); b.id = 'onb-btn'; b.className = 'icon'; b.title = 'Trang chủ: dự án mới, dự án gần đây, thương hiệu';
    b.setAttribute('aria-label', 'Trang chủ'); b.innerHTML = '<i class="ti ti-home"></i>'; b.addEventListener('click', () => openHome());
    const top = document.querySelector('#top'); if (top) top.prepend(b); else Studio.addTopButton(b.outerHTML, () => openHome()); }
  // S41 M265: "Xem lại hướng dẫn" trong menu ⋯ (addTopButton không có bước → 01_workflow đưa vào ⋯): chạy lại 4 coachmark, không ghi gì
  Studio.addTopButton?.('<button id="tour-btn" class="ghost" title="Xem lại 4 gợi ý của màn dựng"><i class="ti ti-help-circle"></i> Xem lại hướng dẫn</button>', () => setTimeout(() => startTour({ replay: true }), 0));
  // The machine check (01_setup.js, S15 M115) comes first: wait for Studio.setupGate (set once 01_setup has loaded its state).
  const afterSetup = fn => setTimeout(() => (Studio.setupGate || Promise.resolve()).then(fn), 250);
  Studio.onReady(() => afterSetup(async () => {
    const s = ST || (await loadState());
    if (window.TourCore?.shouldStart(s, { readOnly: document.body.classList.contains('proj-busy') })) { tourWait = true; maybeTour(); }
  }));
  // S41 M265: không tự mở hộp hướng dẫn toàn màn nữa (kể cả khi chưa có thương hiệu): trang chủ có dải "Chưa có thương hiệu"
  // với Thương hiệu mới (hộp nhỏ) và Hướng dẫn từng bước; màn dựng có coachmark không chặn.
  loadState().then(async s => {
    if (!s || s.project) return;
    await openHome();
    // boot() shows a "Chưa mở dự án" modal when nothing is open; the home screen replaces it.
    const mb = document.getElementById('modalbox');
    const drop = () => { if (mb && /Chưa mở dự án/.test(mb.textContent) && HOME && !document.getElementById('modal').hidden) { Studio.closeModal(); return true; } };
    if (mb && !drop()) { const mo = new MutationObserver(() => drop() && mo.disconnect()); mo.observe(mb, { childList: true }); setTimeout(() => mo.disconnect(), 15000); }
  }).catch(e => console.error('onboarding', e));
})();
