# S41 — Gọn, rõ phạm vi, dễ bắt đầu

Lập 2026-11-23 từ yêu cầu của chủ repo: (1) control tiết kiệm diện tích, (2) bỏ chồng chéo (vd chuyển cảnh ở thư viện trái và ở cột phải), (3) luồng tạo / mở lại dự án, tạo thương hiệu theo thói quen người dùng phổ thông và editor CapCut / Premiere / After Effects, hướng dẫn không chặn thao tác.

Kiểm kê chỉ đọc (3 agent, 2026-11-23) trên Studio thật 1440x900. Số đo và file:dòng ở dưới là kết quả kiểm kê đó.

## 1. Nguyên tắc chung (chốt trước khi sửa)

**Mô hình phạm vi kiểu CapCut**
- Thư viện trái = **duyệt và áp vào mục đang chọn** (bấm hoặc kéo thả). Không có nút "áp mọi" ở thư viện.
- Cột phải Thuộc tính = **chỉnh mục đang chọn**. Nút "Áp cho mọi <đối tượng> (N)" chỉ có ở đây, một mẫu nhãn duy nhất.
- Đầu Thuộc tính có chip phạm vi: `Đang sửa: Clip 3` / `Chỗ nối 2→3` / `Chữ "Giảm 50%"` / `Nhóm 4 element`.
- Ba khái niệm tách tên, mỗi ô lưới có dòng phụ ghi phạm vi:
  - **Chuyển cảnh** = giữa 2 clip trên track chính (chỗ nối).
  - **Hoạt ảnh** = vào / ra / lặp của một lớp (clip, chữ, element, nhóm). Không cần clip kề.
  - **Hiệu ứng khung** = một đoạn thời gian trên track Hiệu ứng, phủ mọi lớp bên dưới.

**Control gọn**
1. Màu = ô vuông 22px (token `--swatch`), bấm mở popover chứa màu thương hiệu + bảng màu + picker + hex + "Gốc". Một hàm `colorCell(attr, value, label)` thay mọi `input type=color` thô.
2. Hàng thuộc tính 2–3 cột; cặp liên quan ghép một hàng (X|Y, Rộng|Cao|Xoay, Vào|Ra, Lệch x|Lệch y|Mờ). Slider cả dòng chỉ cho giá trị chính (Âm lượng, Tốc độ, Cỡ). Ô cao 28px (`--h-sm`).
3. Chữ giải thích thường trực → `tip()` (studio.js:2028) cạnh tiêu đề. `.help` chỉ còn cho cảnh báo, lỗi, trạng thái rỗng.
4. Không lặp tên: tab trùng tiêu đề mục thì bỏ tiêu đề; một thuộc tính chỉ xuất hiện một chỗ.
5. Mục ít dùng mặc định thu gọn (Hoạt ảnh, Thời gian, Bóng, Nâng cao). Đầu mục 28px thay 40px.

**Hướng dẫn không chặn**
- Không modal toàn màn tự mở. Hướng dẫn = coachmark neo vào nút (bong bóng nhỏ, bấm ra ngoài là tắt, "Tiếp" / "Tắt hướng dẫn"), thẻ "Việc tiếp theo" ở góc dưới, chấm "mới" trên nút lần đầu.
- Mọi hộp có nút X; mở lại hướng dẫn không ghi trạng thái "đã bỏ qua", không lưu dữ liệu khi chỉ bấm Tiếp.

## 2. Các mục

### `M263` Control gọn (area/infra)
| # | Chỗ | Hiện trạng đo được | Sửa |
|---|---|---|---|
| 1 | studio.js:389–394 colorBlock (chữ), :467 badge, :616 brand trong Dự án | hàng Thương hiệu + hàng Màu (Gốc + 10 swatch + picker) ~56–90px; badge màu nền input 32px cả dòng | `colorCell` 22px + popover |
| 2 | 64_shapes.js:112,113,116,123 (Tô, Gradient, Nét, Bóng) | mỗi input màu 166x32 | 3 ô 22px một hàng; gradient 2 ô cạnh nhau |
| 3 | 72_celem.js:233,256; 51_brands.js:34,105 | ô 44x32 / tràn cột | `colorCell` |
| 4 | Slider: studio.js:424, 60_keyframes:44, 61_mask:13, 64_shapes:101, 72_celem:255, 81_clipanim:34, 82_color:29, 83_anim:18, 85_kfprops:102, 86_bake:31, 89_elem:18 (11 bản dựng trùng) | mỗi slider 1 dòng 32px; clip Phóng to + Tâm X + Tâm Y = 96px | một helper `slider()` + modifier `.slrow--half`; ghép cặp |
| 5 | studio.js:383–385 posBlock | "Cỡ" có cả ô số và slider; dòng QC thường trực 36px | bỏ slider Cỡ lặp; QC chỉ hiện icon khi có cảnh báo |
| 6 | `.help` ~170 khối (studio.js 16, library.js 13, features còn lại) | mỗi khối 36px + 6px | chuyển sang `tip()`; ưu tiên cột phải và panel Hiệu ứng / Chuyển cảnh / Bộ lọc |
| 7 | clipTabs studio.js:422+; sect() :357; `.isec-h` studio.css:472–474 | tab "Cơ bản" + tiêu đề "Khung hình" lặp; đầu mục 37–40px | sect bỏ tiêu đề trùng tab; đầu mục 28px; padding 8px |
| 8 | `.acts` studio.js:431,437,440; seg3 Lấp đầy / Vừa khung / Nền mờ | nút chữ dài xuống 2 hàng | nút icon 28px + tooltip |

Test: thêm `scripts/tests/s41_compact.test.mjs` (colorCell, slider helper chạy được trên Node như SectCore); `s21_sections.test.mjs` vẫn xanh.

### `M264` Một chỗ cho mỗi việc, phạm vi rõ (area/infra)
| Tính năng | Lối vào hiện có | Sửa |
|---|---|---|
| Chuyển cảnh | thư viện library.js:748–755 (nút "Áp dụng cho mọi clip" thực ra đổi mọi chỗ nối); Thuộc tính clip studio.js:442 / 83_transui.js:52–61 ("Áp cho tất cả chỗ nối"); nút chỗ nối timeline studio.js:1399 | thư viện bỏ nút áp mọi, bấm ô = áp vào chỗ nối đang chọn (chưa chọn: chỗ nối gần playhead, toast ghi rõ "Chỗ nối 2→3"); cột phải giữ "Áp cho mọi chỗ nối (N)" |
| Bộ lọc / Màu | thư viện library.js:767–773 ("Áp dụng bộ lọc này cho mọi clip"); mục Màu 82_color.js:33–39; mục Hiệu chỉnh 86_bake.js | thư viện bỏ nút áp mọi; cột phải gộp Màu + Hiệu chỉnh thành "Màu" (Cơ bản / Nâng cao: LUT, HSL, Curves) |
| Tên trùng giữa 4 kho | "Lia", "Mờ dần", "Nhiễu", "Loé" có ở Chuyển cảnh (fx_registry.js:61), Hiệu ứng khung (:530), Hoạt ảnh clip (:694), Graphic "Chuyển cảnh phủ" (91_fxcat.core.js:21,26) | dòng phụ phạm vi trên mỗi tab; "Chuyển cảnh phủ" đổi thành "Lớp phủ chớp / gạt" |
| Hoạt ảnh | mục Hoạt ảnh clip 81_clipanim.js:36 ("Áp cho tất cả clip" / "Áp cho mọi b-roll và ảnh phủ"); 83_anim.js; .cbar 66_canvas_cmds.js:37,45 | nhãn "Hoạt ảnh (vào / ra)" + tip "khác Chuyển cảnh: không cần clip kề"; nút áp mọi theo mẫu chung |
| B-roll | tab "B-roll động" của Media library.js:403–406 trùng panel B-roll 01_workflow.js:476 | bỏ tab trong Media |
| Kho | panel Kho 12_workspace.js:240, tab Kho của Media library.js:403,409, tab "Kho & AI" của B-roll | Media: "Từ Kho thương hiệu"; B-roll: "Stock & ảnh AI" |
| Gói style | Mẫu library.js:269 và Dự án › Gói style studio.js:630–633 hành vi khác nhau | Dự án chỉ hiện gói đang dùng + nút "Đổi ở Mẫu" |
| Xuất | nút #export, bước 5 "Xuất và đăng", panel Xuất | giữ nút #export là lối chính; panel Đăng và Mô hình vẽ thẳng nội dung thay thẻ bấm hộ (01_workflow.js:483,485) |
| Nút AI rải rác | 06_ai_suggest.js:56,74; 05_assist.js:139; 51_brands.js:177; 62_broll.js:53; 52_publish.js:93; 16_qc.js:257; 23_scriptnotes.js:43 | một kiểu nút ✦ mở tab Claude với phạm vi điền sẵn; "Ghi chú cho Claude" → "Chú thích cho Claude" (cùng obj.note với ghim) |

Đổi tên nhãn: Âm thanh+ → Giọng & trộn; Lồng tiếng → Dịch & lồng tiếng; Agent → Telegram & phản hồi; Element riêng → Element Claude tạo; Cắt clip → Tách từ video dài; Mô hình → Mô hình AI & giọng đọc; tab Hiệu ứng → Hiệu ứng khung; track / chip "Mẫu" của nhóm (studio.js:1372, 92_tlgroup.core.js:99) → "Nhóm"; chip "Ảnh" → "B-roll". Mẫu nhãn áp mọi: "Áp cho mọi <đối tượng> (N)".

Bỏ khỏi ⌘K / Thêm: Thành phần (trỏ sang tab Lớp), Giao diện (dời vào Cài đặt).

Test: test lõi cho chip phạm vi + đếm N; `s34_rail.test.mjs`, `s21_right.test.mjs` cập nhật nhãn.

### `M265` Luồng bắt đầu và hướng dẫn không chặn (area/infra)
Hiện trạng (đi thử thật):
- Trang chủ cao 1400px; "Dự án gần đây" ở y≈994, dưới màn 900px. Có thẻ "Thư mục không còn trên máy" không dọn được.
- Dựng theo mẫu khi chưa có dự án: bắt chọn video trước rồi mới tới mẫu (ngược thói quen CapCut "Template → thay media").
- Wizard onb-wiz (02_onboarding.js:180–215) toàn màn, không có X; tự mở khi chưa có thương hiệu (:789–800); "Bỏ qua hướng dẫn" ghi skipped cả khi mở lại (:212, :521); bấm "Tiếp" ở bước 1 lưu thương hiệu thật.
- Hai tab cùng dự án: tab sau vào chế độ chỉ đọc không báo gì, nút nhà không phản hồi (studio.js:2131 projectBusy chỉ chạy một nhánh).
- Màn dựng lần đầu: không có điểm bắt đầu rõ (thêm chữ phải vào rail Chữ); Cơ bản / Chuyên nghiệp không giải thích tại chỗ.

Luồng đích:
1. **Trang chủ kiểu CapCut**: hàng đầu = nút lớn "Dự án mới" (thả video vào đây) + "Mở thư mục…"; ngay dưới là lưới **Dự án gần đây** (thumbnail, thời lượng, thương hiệu, lọc theo thương hiệu, ⋯ Đổi tên / Mở thư mục / Gỡ khỏi danh sách cho thẻ mất thư mục). Các cách bắt đầu khác (Tự lái, Dựng theo mẫu, Dựng trước khi quay, Tách từ video dài, Hàng loạt) thu thành một dải thẻ nhỏ. Thương hiệu thành bộ chọn ở đầu trang + "Thương hiệu mới".
2. **Dự án mới**: thả / chọn **một hoặc nhiều** video → hỏi tối thiểu (khổ 9:16 / 1:1 / 16:9 + thương hiệu, có mặc định) → nhiều video thì qua bảng Ghép cảnh quay (`M266`), một video thì vào thẳng màn dựng. Phần Chuẩn bị còn lại làm sau, có thẻ nhắc.
3. **Mở lại**: 1 bấm từ trang chủ; mở thẳng dự án gần nhất vẫn giữ, nút nhà luôn về trang chủ.
4. **Thương hiệu mới**: hộp nhỏ có X: tên + logo + 2 màu (ô 22px) + font, "Tạo"; phần còn lại (giọng, CTA, sản phẩm) điền sau trong panel Thương hiệu. Không lưu gì trước khi bấm Tạo.
5. **Dựng theo mẫu**: chọn mẫu trước (xem trước) → "Dùng mẫu này" → thay media / chữ trong ô giữ chỗ.
6. **Lần đầu vào màn dựng**: 4 coachmark không chặn, mỗi cái một câu, neo vào: thư viện trái ("kéo vào timeline hoặc bấm để áp vào mục đang chọn"), khung xem trước ("bấm để chọn, kéo để dời"), Thuộc tính ("chỉnh mục đang chọn"), nút Xuất. Nhớ đã xem theo máy (`~/.ai-video-studio/`), "Xem lại hướng dẫn" trong menu ⋯.
7. Nút Cơ bản / Chuyên nghiệp có tip một câu về khác biệt.
8. Tab thứ hai cùng dự án: thanh vàng "Đang mở ở tab khác, chỉ xem" + nút "Dùng ở tab này".

Test: `s19_home.test.mjs`, `onboarding_*.test.mjs` cập nhật; test lõi coachmark (trạng thái đã xem, không ghi khi chỉ xem lại).

### `M266` Bước Nguồn nhận nhiều video, Claude ghép đúng thứ tự (area/llm)
Yêu cầu chủ repo 2026-11-23: dựng thực tế hiếm khi chỉ có một video; quay nhiều lần, nhiều đoạn. Bước 2 phải nhận nhiều video vào Media / Kho để Claude đọc, ghép và dựng đúng thứ tự.

Đã có (dùng lại, không viết lại): track chính nhiều clip `TL.clips` + sắp lại thứ tự (studio/clips.js:241, references/clips.md); A-roll theo kịch bản `M196` (studio/features/24_aroll.js, scripts/script_takes.mjs: ≥ 2 take + kịch bản → chọn take); ô thả nhiều file ở Nguồn (02_onboarding.js:363) và Kho (12_workspace.js:161); Tự lái nhận nhiều video (15_autopilot.js:98). Việc đầu tiên của mục: đo xem "Video mới" với nhiều file hiện đặt clip thế nào (một clip chính + phần còn lại nằm im trong Kho?).

Luồng đích (kiểu bin + "Sắp xếp theo" của Premiere, ghép tự động kiểu CapCut):
1. Thả nhiều video ở trang chủ, ở bước Nguồn, hoặc vào Media (Dự án này). Mọi video vào `Nguon/` của dự án, hiện thành danh sách ảnh bìa có thời lượng.
2. Bảng **Ghép cảnh quay** (bước Nguồn): Claude đọc từng video (lời thoại đã chép, giờ quay trong metadata, tên file, khung đầu / cuối) rồi đề xuất:
   - **thứ tự** (có kịch bản: theo kịch bản; không có: theo mạch lời nói, rồi giờ quay, rồi tên file), mỗi dòng ghi lý do ngắn;
   - **take trùng**: các lần nói lại cùng câu gom một nhóm, đánh dấu take tốt nhất (ít vấp, đủ câu), take còn lại để tắt chứ không xoá;
   - đoạn hỏng / quay thử ở đầu cuối mỗi file đề xuất cắt.
3. Người dùng kéo thả đổi thứ tự, bật / tắt từng video hoặc take, nghe thử từng dòng. Nút "Sắp theo giờ quay" / "Theo tên file" để không phụ thuộc AI.
4. "Dựng" → `TL.clips` theo thứ tự đã chốt, một bước hoàn tác; sau đó vẫn sắp lại được ngay trên timeline.
5. Thêm video sau khi đã dựng: Claude đề xuất vị trí chèn, không xáo lại phần đã chỉnh tay.

Kỹ thuật: một route + một feature mới theo hợp đồng Studio; việc đọc nhiều video chạy job nền trong `scripts/queue.mjs` (tệp nóng); dùng lại lõi `script_takes.mjs` cho nhóm take, mở rộng cho trường hợp không có kịch bản. Kết quả Claude parse theo `robust-llm`. Test lõi thuần cho sắp thứ tự / gom take (dữ liệu giả, không gọi Claude).

## 3. Thứ tự và PR
`M266` làm sau `M265` (cùng đụng trang chủ / bước Nguồn), hoặc trước nếu chủ repo ưu tiên. Bốn mục đều sửa `studio/studio.js` (tệp lớn) và `studio.css`, nên làm **tuần tự**, mỗi mục một worktree, một PR: `M263` → `M264` → `M265` → `M266`. Mỗi PR: `node .rag/sync.js --check`, `node --check` file đổi, `node --test` test liên quan, mở Studio thử luồng vừa sửa (đo bằng `javascript_tool`, ảnh cuối scale ≤ 0.5).

Lưu ý khi kiểm thử luồng: chạy Studio trên thư mục dữ liệu tạm, không dùng dữ liệu thật của chủ máy (lần kiểm kê đã lỡ ghi lại thương hiệu 82x Beauty và trạng thái hướng dẫn `step:1`).
