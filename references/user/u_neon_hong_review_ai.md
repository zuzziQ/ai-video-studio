# Style "Neon hồng review AI" (`u_neon_hong_review_ai`)

> Gói style review công nghệ nhịp nhanh với chữ nghiêng đậm phát sáng neon hồng, nhãn hộp retro, overlay camcorder VHS và chuyển cảnh xé giấy. Phù hợp talking head giới thiệu tool AI/app muốn cảm giác trẻ trung, nữ tính, bắt trend TikTok.

Nguồn: mw925p6l_snaptik.vn_7654196280331144455.mp4. Tạo bởi Style Lab (Claude Code CLI).

## Bảng màu
- `#FF4FD8` hồng neon — màu nhấn chính: quầng sáng tiêu đề, chữ cong, từ hl phụ đề (brand accent ghi đè được)
- `#FF2E88` hồng đậm — glow phụ cho chữ
- `#B14CFF` tím neon — ánh sáng góc khung phải
- `#22E6FF` cyan — handle pill ở outro, điểm nhấn tech
- `#FFC14A` amber — chữ overlay camcorder, nhãn "Trước"
- `#2E0F1E` nâu sẫm — nền hộp nhãn/pill
- `#30101F` — viền tối quanh chữ trắng
- `#FFF6FB` trắng hồng — chữ chính, phụ đề

## Font
- Hiển thị: **Nunito** italic 800–900 (bo tròn, đậm, nghiêng — đúng chất chữ trong video gốc), fallback Be Vietnam Pro
- Script: **Pacifico** cho chữ "Follow" ở outro
- Mono: Courier New cho timecode camcorder

## Phụ đề
- Vị trí giữa-dưới (~y 856/1280 dọc, tương ứng vùng 0.62–0.7 của video gốc), rộng 620px, căn giữa
- Chữ nghiêng đậm 900, cỡ 36 (dọc) / 30 (ngang), trắng, viền tối 3px + quầng hồng mờ
- Từ `hl`: đổi sang hồng neon, viền trắng, glow hồng mạnh
- Từng từ pop theo `w.s` với outBack (scale + trồi nhẹ), `br` xuống dòng khi dọc

## Graphic
- **Lớp màu + neon** (cả video): grade ấm saturate 1.14, vignette nâu, 2 quầng hồng/tím thở nhẹ ở 2 góc trên
- **Tiêu đề neon 2 tầng** (2–2.5s, y≈225): dòng nhỏ trắng ("Xu hướng") + dòng to nghiêng -2° glow hồng nhấp nháy — dùng cho hook đầu và keyword lớn
- **Chữ cong neon** (2–2.5s, y≈260): text theo cung tròn SVG, hồng viền trắng, pop + lắc nhẹ — tên tool/công nghệ
- **Nhãn hộp nhỏ** (2–3s, đặt cạnh mặt): pill nâu sẫm xoay -4°, chữ hồng/vàng glow, bồng bềnh — chú thích "Original/Tool/Mẹo"
- **Overlay camcorder** (3–4s): 4 góc ngoặc trắng, CAM + chấm REC nháy, SP ▶ + timecode đếm, ngày và giờ amber, scanline mờ — đoạn "đang quay thử"
- **So sánh Trước/Sau** (2.5–3s, full-frame): 2 cột cùng footage, trái đen trắng + nhãn amber "Trước", phải rực màu + nhãn hồng "Sau", vạch trắng glow giữa
- **Outro Follow** (3–3.5s cuối): "Follow" script hồng + tên kênh neon trắng + pill handle cyan, 2 sparkle ✨ bồng bềnh

## Chuyển cảnh & hiệu ứng
- **Xé giấy** (0.7s): khung đóng băng đen trắng bị xé với mép răng cưa trắng quét sang trái lộ cảnh mới — chuyển cảnh chữ ký của style
- fx kèm: `whip` lúc bắt đầu xé + `flash` giữa xé; `punch`/`zoom_in` xen kẽ mỗi ~3.6s mô phỏng nhịp cắt gốc (16 cut/phút, shot trung bình 3.55s)

## Nhạc & SFX
- Mood `tech` (video gốc chủ yếu lời nói, nền nhẹ); transient mạnh đặt trùng các điểm xé giấy và pop nhãn

## Nhịp dựng
- Hook 0–2.5s: tiêu đề neon + zoom_in ngay
- Thân: graphic mới mỗi 3–5s, xé giấy ở ~1/3 và ~3/4 thời lượng, camcorder giữa bài, so sánh Trước/Sau ở ~2/3
- Kết: outro Follow 3s cuối, punch khi vào

## Module của gói (type → tham số chính)
- `{P}_glow` → amount
- `{P}_title` → kicker, title, color, x, y, size
- `{P}_arc` → text, color, w, x, y, size
- `{P}_label` → text, color, x, y, size
- `{P}_cam` → date, clock, color
- `{P}_split` → left, right
- `{P}_rip` → seed
- `{P}_outro` → cta, name, handle, x, y, size
