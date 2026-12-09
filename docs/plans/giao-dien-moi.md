# Giao diện mới: tách khu vực, danh sách video trực quan, bớt khoảng trống

Lập 2026-12-09 (đề xuất, **chưa sửa mã**, chờ chủ repo duyệt). Nguồn: chủ repo phàn nàn "các phần chưa tách biệt rõ, có khoảng trống
thừa, danh sách video không trực quan, khó thao tác". Mã `Sxx`/`Mxx` chỉ thêm vào `docs/ROADMAP.md` sau khi duyệt.

## 1. Hiện trạng đo được

Studio thật trên `main` (`e856ff4`), cổng 5186, trình duyệt trong app, viewport 1600×900, dự án dọc 9:16 ("Cách ăn rau chân vịt", Kho
82x Beauty). Đo bằng DOM (`getBoundingClientRect`), không đo 360 px và 1024 px (**chưa đo**).

| # | Vùng | Đo được | Vấn đề |
|---|---|---|---|
| H1 | Khung chung | Header 50 + dải tab dự án 32 + thanh bước nằm trong header = 82 px trước khi tới nội dung; 8 tab dự án mở, 7 báo "Thư mục dự án không còn" | Tab dự án chết chiếm chỗ, lẫn với tab sống |
| H2 | Timeline | `#tlwrap` cao 300 px = 33 % màn hình; `#center` chỉ còn 518 px | Khung video thiếu chiều cao dù timeline đang gần trống |
| H3 | Khung video | `#frame` 246×438 trong `#center` rộng 840 px: video dọc dùng 29 % bề ngang, ~594 px hai bên trống | Khoảng trống thừa lớn nhất |
| H4 | Thư viện trái | Rail 68 + `#lib` 352 = 420 px; Media trống: ô "Kho chưa có file" cao 170 px, dưới chip 0 / 0 / 0 / 0 | Panel rộng 352 px chỉ để báo rỗng; chips đếm toàn số 0 |
| H5 | Cột phải | `#right` 340 px, vùng chat Claude cao 481 px nhưng nội dung chỉ vài dòng | Ba tab (Thuộc tính / Lớp / Claude) cạnh nhau, chat lấn vùng thuộc tính |
| H6 | Chữ | Cỡ chữ gốc 12 px, nhỏ nhất 11 px ở lib / right / timeline | Dày và nhỏ; khó chạm |
| H7 | Trang chủ, lưới dự án | Lưới 5 cột, thẻ 169×159 trong cột nội dung 1120/1600 (lề trống 480 px = 30 %); ảnh `aspect-ratio 16/10` + `object-fit: contain` cho video dọc nên hình 9:16 thành dải nhỏ giữa nền xám; 11 trong 12 thẻ là "Thư mục không còn trên máy" (dữ liệu thử, ô trống y hệt nhau) | Không phân biệt được video nào là gì; không sắp xếp / lọc theo trạng thái; chỉ có ô tìm |
| H8 | Kho (`12_workspace.js`) | Ô video chỉ có biểu tượng `ti-*`, chỉ ảnh có thumbnail (`tile()`); tên + dung lượng, không có thời lượng, khổ, trạng thái dùng / chưa dùng; tối đa 240 ô mỗi nhóm | Danh sách video "mù": phải mở mới biết gì. Thumbnail video đã có sẵn ở `/api/media/kho/thumb` (M214) nhưng chưa nối vào đây |
| H9 | Kênh tự động (`98_autochan.js`) | Khối nội dung 960×281 trên màn 900 px khi chưa có kênh: 69 % trống | Màn rỗng không dẫn người dùng bước kế |
| H10 | Chồng lẫn khu vực | Nút "Thêm", chế độ Cơ bản / Chuyên nghiệp, Lưu, Xuất, tab dự án, thanh bước cùng một dải; cột phải gộp thuộc tính + lớp + chat | Không có ranh giới rõ "điều hướng / thư viện / canvas / thuộc tính / việc đang chạy" |

Chưa đo: Tự lái, Xuất / Đăng (chỉ đọc cấu trúc), 1024 px, 360 px. Làm ở lát đầu của mỗi màn.

## 2. App tương tự: điều học được

Nguồn là trang trợ giúp chính thức hoặc kết quả tìm kiếm; chỗ nào nguồn chỉ là bên thứ ba thì ghi rõ. Chưa mở được bản dùng thật
của các app trả phí (không đăng nhập), nên chi tiết nhỏ có thể lệch bản mới nhất.

| App | Bố cục / danh sách media | Điều áp dụng cho Studio |
|---|---|---|
| CapCut desktop ([nguồn](https://www.capcut.com/resource/how-to-use-capcut-on-pc), [Filmora tả lại](https://filmora.wondershare.com/advanced-video-editing/capcut-timeline.html)) | Thư viện trái, preview giữa, thuộc tính phải, timeline dưới; bên thứ ba, vị trí preview chưa thống nhất | Giữ khuôn quen của người dùng CapCut/TikTok; không đảo vị trí khu vực |
| DaVinci Resolve ([Media Pool](https://www.steakunderwater.com/VFXPedia/__man/Resolve18-6/DaVinciResolve18_Manual_files/part473.htm), [smart bin](https://www.makeuseof.com/how-to-use-smart-bins-in-davinci-resolve/)) | Media Pool ba chế độ: lưới thumbnail, danh sách cột, metadata; thanh trượt cỡ icon; chọn sắp xếp; rê chuột để lướt nội dung; smart bin lọc theo metadata | Lưới thumbnail làm mặc định + nút đổi lưới/danh sách + thanh cỡ thẻ + rê chuột lướt khung + "bộ lọc lưu sẵn" (Chưa dùng, Đã xuất…) |
| Premiere Pro ([Icon view](https://helpx.adobe.com/premiere/desktop/get-started/customize-the-project-panel/customize-icon-view-in-project-panel.html), [Hover scrub](https://helpx.adobe.com/premiere-pro/using/customizing-project-panel.html)) | Project panel: List / Icon / Freeform; hover scrub không tiếng (Shift+H bật tắt); sắp xếp theo cột | Rê chuột lướt thumbnail (không phát tiếng); tắt được |
| Final Cut Pro ([duyệt Browser](https://support.apple.com/guide/final-cut-pro/ver7ff5e14b9/mac)) | Filmstrip hay List; thanh Duration đổi số khung mỗi clip; Filter theo xếp hạng / từ khoá; skimmer hiện info khi rê | Chip lọc ở đầu danh sách (Tất cả / Chưa dùng / Đã đạt), thông tin phụ hiện khi rê chuột thay vì chiếm chỗ cố định |
| Descript ([giao diện editor](https://help.descript.com/hc/en-us/articles/37585546799757-The-editor-interface), [Properties](https://help.descript.com/hc/en-us/articles/38602033925517-Properties-Panel)) | Script / canvas / timeline / sidebar tách riêng; script cạnh hoặc chồng canvas, ẩn được; Properties bên phải đổi theo thứ đang chọn, nút Back về mức cảnh; Storyboard = lưới cảnh | Cột phải một nghĩa: "thuộc tính của thứ đang chọn", chat Claude tách khỏi nó; chế độ lưới cảnh cho timeline người mới |
| Opus Clip ([virality](https://help.opus.pro/docs/article/virality-score), [dashboard, bên thứ ba](https://www.saasui.design/pattern/dashboard/opus-clip)) | Trang chủ = ô thả link + thẻ clip xếp theo điểm giảm dần; trang kết quả để tinh chỉnh và xuất | Trang kết quả của Kênh tự động / Tự lái: thẻ có điểm QC, xếp theo điểm, Duyệt một chạm. Không tìm được nguồn về badge trạng thái đang chạy của họ |
| Submagic ([hướng dẫn](https://care.submagic.co/en/article/how-to-use-submagic-step-by-step-guide-pafx7o/)) | Dashboard: hai lối vào (phụ đề, cắt clip dài); thả video là chạy; hover thẻ hiện nút Sửa / Cắt (nguồn thứ ba) | Thao tác phụ hiện khi rê chuột, người mới chỉ thấy một nút chính |
| Frame.io ([Project View](https://blog.frame.io/2018/11/06/all-new-project-view/), [V4 metadata](https://help.frame.io/en/articles/9101037-metadata-overview)) | Lưới thumbnail có nhãn trạng thái (Needs Review / In Progress / Approved); chỉnh cỡ thẻ; sắp xếp nhiều khoá; chuyển lưới ↔ danh sách; đổi trạng thái hàng loạt | Nhãn trạng thái màu trên thẻ video; chọn nhiều rồi đổi trạng thái / xuất / xoá |
| Canva ([lọc, sắp xếp trang chủ](https://www.canva.com/help/filter-sort-homepage/)) | Chế độ Lưới / Danh sách; sắp xếp Liên quan, Mới sửa, Cũ nhất, A–Z; lọc theo loại, chủ sở hữu, ngày | Cùng bộ sắp xếp cho lưới dự án; nhớ lựa chọn |
| Kapwing, Riverside | Tìm không thấy nguồn đáng tin; **không dùng trong bảng** | — |

Rút ra chung: (1) mọi app có lưới thumbnail làm mặc định và nút đổi sang danh sách; (2) thumbnail luôn lấp đầy ô (cắt `cover`), không
để dải nhỏ trong ô trống; (3) trạng thái nằm trên thẻ dưới dạng nhãn màu, không phải chữ nhỏ; (4) thao tác phụ hiện khi rê chuột /
chọn, một nút chính cho người mới; (5) cột phải chỉ hiển thị thuộc tính của thứ đang chọn.

## 3. Nguyên tắc cho bản mới

1. **Năm khu vực, mỗi khu một vai và một nền riêng:** Điều hướng (header + bước) · Thư viện (trái) · Canvas (giữa) · Thuộc tính (phải) ·
   Timeline (dưới). Ranh giới bằng độ sáng nền (3 mức token) và một đường kẻ 1 px, không bằng thêm viền hay thẻ lồng thẻ.
2. **Khung video chiếm chỗ trống.** Video dọc: canvas chia đôi (khung + dải "việc đang chạy / Claude"); video ngang: khung to, dải dưới gọn.
3. **Panel rỗng thu nhỏ, không giữ chỗ.** Thư viện trống = một dòng + nút hành động, không phải khối 170 px.
4. **Danh sách video = lưới thumbnail lấp đầy ô + nhãn trạng thái + sắp xếp / lọc + rê lướt**, dùng chung cho Trang chủ, Kho, Thành phẩm, Kênh tự động.
5. **Người mới một nút chính; người thành thạo phím tắt và mật độ cao** (giữ hai chế độ Cơ bản / Chuyên nghiệp hiện có, `01_level.core.js`).
6. Chỉ sửa CSS, token và bố cục; **hợp đồng route / feature giữ nguyên** (`studio/routes/NN_x.mjs` + `studio/features/NN_x.js`).

## 4. Bố cục đề xuất

### 4.1 Khung chung (mọi màn)

```
┌ Trang chủ │ Tên dự án ▾ (chuyển dự án) │ ①Chuẩn bị ②Nguồn ③Dựng ④Kiểm ⑤Xuất │ [Cơ bản|Chuyên nghiệp] [Lưu] [Xuất] ┐ 48 px
├────┬──────────────┬──────────────────────────────────────┬────────────┤
│rail│ THƯ VIỆN     │ CANVAS                               │ THUỘC TÍNH │
│ 56 │ 288 (kéo)    │  khung video + điều khiển            │ 300 (kéo)  │
│    │ lưới / dòng  │  dải Hỏi Claude cạnh khung (dọc)     │ theo chọn  │
├────┴──────────────┴──────────────────────────────────────┴────────────┤
│ TIMELINE: 3 mức (tua 40 / gọn 120 / đủ), mặc định gọn khi chưa có clip│
└────────────────────────────────────────────────────────────────────────┘
```

Thay đổi: gộp dải tab dự án (32 px) thành menu "Tên dự án ▾" liệt kê dự án đang mở, ẩn tab chết (báo một dòng "n dự án không còn", nút
dọn) → bớt 32 px. Rail 68 → 56. Timeline mặc định 33 % → gọn khi chưa có clip, nhớ mức theo chế độ (đã có ý ở `S23`). Chat Claude ra
khỏi cột phải: dọc thì nằm cạnh khung, ngang thì một dòng dưới khung; cột phải chỉ còn Thuộc tính + Lớp.

Ước tính 1600×900, video 9:16: khung từ 246×438 lên ~ 340×600 (cao thêm ~ 37 %), lấy lại ≥ 32 + 160 px chiều cao.

### 4.2 Trang chủ và danh sách video

```
Bạn muốn làm video gì?    [＋ Video mới]  [Mở thư mục…]  [Kênh tự động]          ← một hàng nút, chip phụ ở "Thêm ▾"
─────────────────────────────────────────────────────────────────────────────────
Video của tôi   [Tìm…]  Lọc: Tất cả · Đang sửa · Chờ duyệt · Đã xuất · Lỗi   Xếp: Mới sửa ▾   ▦ lưới ☰ dòng   Cỡ ──○─
┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐
│ ảnh phủ  │ │ ảnh phủ  │ │ ảnh phủ  │ │ ảnh phủ  │ │ ảnh phủ  │   thumbnail lấp ô (cover, 9:16 → ô 9:16)
│ ●Chờ duyệt│ │ ●Đang sửa│ │ ✓Đã xuất │ │ ⚠Lỗi    │ │ ○Mất thư mục│   nhãn màu góc trên, thời lượng góc dưới
├──────────┤ ...                                                            rê chuột: lướt khung + nút ▶ Mở · ⋯
│ Tên      │
│ 82x · 22g│   dòng 2: thương hiệu · sửa lần cuối
```

- Lưới tự điền cột (`repeat(auto-fill, minmax(var(--card), 1fr))`), hết lề trống 480 px; ô theo **khổ video** (dọc 9:16, ngang 16:9) thay vì 16:10 cố định.
- Dự án "không còn trên máy" gom vào một dải thu gọn cuối trang ("11 dự án không còn trên máy — Dọn / Xem"), không chiếm 11 ô.
- Lọc và sắp xếp nhớ ở `localStorage`; trạng thái lấy từ dữ liệu đã có (Đang sửa, Đã xuất, Chờ duyệt của Kênh tự động).
- Cùng thành phần thẻ video dùng cho **Kho** (thêm thumbnail video, thời lượng, khổ, nhãn Chưa dùng / Đã dùng ở N dự án), **Thành phẩm**, và **Chờ duyệt của Kênh tự động**.

### 4.3 Editor (Kho trong thư viện, canvas, thuộc tính)

- Thư viện: đầu panel có ô tìm + chip lọc (chỉ hiện chip có số > 0) + đổi lưới / danh sách; khi Kho trống, hiện một khối cao 72 px
  với nút "Thêm file" thay cho khối 170 px và bốn chip 0.
- Canvas: khung ở giữa, điều khiển 40 px dưới khung, dải "Hỏi Claude / việc đang chạy" cạnh khung khi video dọc (tái dùng ý `S23`).
- Thuộc tính: tên thứ đang chọn ở đầu + nút Quay về mức cảnh (như Descript); tab Claude đưa ra dải cạnh khung.

### 4.4 Kênh tự động, Tự lái, Xuất / Đăng

```
Kênh tự động        [Chờ duyệt (3)]
┌ Kênh ──────────┐ ┌ Video mới / Chờ duyệt ───────────────────────────┐
│ ＋ dán link kênh│ │ thẻ video: ảnh · điểm QC · nhãn · [Duyệt] [Sửa]   │
│ kênh A  ●2 mới  │ │ xếp theo điểm giảm dần (cách Opus Clip)          │
│ kênh B  ✓       │ │ lọc: Chờ duyệt · Đang xử lý · Lỗi · Đã đăng      │
└────────────────┘ └──────────────────────────────────────────────────┘
```

Hai cột thay một cột 960 px giữa màn trống; khi chưa có kênh, màn là một thẻ "Thêm kênh đầu tiên" có ví dụ link, không để 69 % trống.
Tự lái và Xuất / Đăng: dùng cùng thẻ video và cùng cột nhãn trạng thái; chi tiết đo ở lát riêng (mục 5).

## 5. Lát cắt PR (mỗi lát 300–800 dòng)

Mã đề nghị `S48` (chưa ghi `ROADMAP.md`). Thứ tự đi từ ít rủi ro tới nhiều, mỗi lát độc lập chạy được.

| Lát | Nội dung | Tệp chính | Ước dòng |
|---|---|---|---|
| L1 | Token + khung chung: 3 mức nền, đường kẻ, cỡ chữ ≥ 12, gộp tab dự án thành menu, ẩn tab chết | `studio/studio.css`, `58_tabs.js`, `studio/tabs.mjs` | 400–600 |
| L2 | Thẻ video dùng chung (`avs-vcard`): thumbnail `cover` theo khổ, nhãn trạng thái, rê lướt, lọc / sắp xếp / lưới↔dòng, nhớ lựa chọn | file feature mới `studio/features/04_vcard.core.js` + CSS | 500–800 |
| L3 | Trang chủ dùng thẻ L2, gom dự án mất thư mục, bỏ lề thừa | `02_onboarding.js` | 300–500 |
| L4 | Kho: thumbnail video (nối `/api/media/kho/thumb`), thời lượng, nhãn dùng / chưa dùng | `12_workspace.js`, `07_mediapick.js` | 300–600 |
| L5 | Editor: timeline mặc định gọn, dải Claude cạnh khung khi dọc, cột phải chỉ thuộc tính / lớp, panel rỗng thu nhỏ | `76_layout.js`, `68_right.core.js`, CSS | 500–800 |
| L6 | Kênh tự động hai cột + màn rỗng có hướng dẫn; Tự lái / Xuất dùng thẻ L2 | `98_autochan.js`, `15_autopilot.js`, `55_exports.js` | 500–800 |
| L7 | Nghiệm thu: đo 360 / 1024 / 1440 / 1920 × 9:16 / 16:9 × 2 chế độ (Playwright của skill responsive-layout), cập nhật `references/studio.md`, `DESIGN.md` | tài liệu + test lõi | 200–400 |

Chuẩn kiểm mỗi lát: không tràn ngang, không cuộn kép, khung video không bị che, số đo trước / sau trong thân PR; ảnh chụp chỉ ở L7,
`scale` ≤ 0.5. Lát nào không đo 360 px thì ghi "chưa đo".

## 6. Rủi ro

- **Hợp đồng feature:** không đổi tên route / feature; chỉ sửa DOM id/class mà feature khác đã dùng khi có `search_graph` xác nhận không ai tham chiếu (nhiều module lấy `#lib`, `#right`, `#askbar`, bài học `ai-video-studio-062`).
- **Tệp nóng:** `studio/server.mjs` không cần sửa; nếu lát nào đụng thì chỉ một phiên một lúc. `studio/studio.js` (196 K) chỉ đọc qua đồ thị / `rg -n` hẹp.
- **Handle chọn trên khung:** không đặt `pointer-events:none` lên phần tử có `data-cid`, bố trí lại canvas phải giữ `StageCore.GEO` đúng (bài học của `09_stage.core.js`).
- **Thói quen người dùng:** đổi vị trí chat Claude là thay đổi lớn nhất; làm sau cờ `localStorage` ở L5 để quay lại bản cũ.
- **Hiệu năng thumbnail:** lưới nhiều video gọi nhiều lần ffmpeg; dùng cache `kho_thumbs` hiện có, nạp lười tối đa 2 ảnh cùng lúc (như `M214`).
- **Số đo hiện trạng lấy từ dữ liệu thử** (11/12 dự án mất thư mục), có thể không đại diện máy chủ repo hàng ngày.

## 7. Cần chủ repo quyết

1. Có duyệt hướng chung (5 khu vực, thẻ video dùng chung) và mã `S48` không? Bắt đầu từ L2 (thẻ video) hay L1 (khung chung)?
2. Chat Claude **ra khỏi cột phải** sang cạnh khung (video dọc) — đồng ý, hay giữ ở cột phải?
3. Dự án "không còn trên máy": gom thu gọn + nút Dọn (đề xuất) hay giữ nguyên chỗ trong lưới?
4. Lưới mặc định hay danh sách mặc định cho Kho? (đề xuất: lưới cho Trang chủ và Kho, danh sách cho Thành phẩm)
5. Có cần bản mockup HTML tĩnh để duyệt trước khi sửa mã không? (đề xuất: có, 1 file, ~ 200 dòng, không vào `studio/`)

## 8. Nghiệm thu L7 (đo 2026-12-09, Studio thật, chưa có kênh, 11 dự án trong danh sách)

| Bề rộng | Trang chủ | Kênh tự động | Tab dự án | Tràn ngang |
|---|---|---|---|---|
| 1024×768 | danh sách 976 px; nút 32 px một hàng | hai cột 360 \| 620 px | nút "Dự án ▾" có, dải tab ẩn | không |
| 1440×900 | danh sách 1392 px, hero 1120 px | hai cột 360 \| 796 px | như trên | không |
| 1920×1080 | danh sách 1632 px (trước 1072 px), hero 1120 px | hai cột 360 \| 796 px | như trên | không |
| điện thoại 375 | cửa sổ báo 852 px (Studio chưa có thẻ viewport), danh sách 820 px | một cột 820 px | menu nằm trong khung nhìn | không |

Chưa đo: editor có dự án thật ở 1024 / 1920 (đo ở `S23`, `S24`); Kênh tự động có kênh thật; 360 px thật (cần thiết bị hoặc thẻ `viewport`).
Phần chưa làm của kế hoạch: ba mức nền và cỡ chữ ≥ 12, rail 56 (`L1`); thời lượng, khổ, nhãn Chưa dùng, Kho dùng thẻ chung (`L4`); panel Kho rỗng thu nhỏ, ô tìm thư viện (`L5`); thẻ video cho kênh, Tự lái, Xuất (`L6`). Chủ repo chốt 2026-12-09: giữ Hỏi Claude ở cột phải (`C35`).
### 8.1 Đo bổ sung 360 / 1440 px (2026-12-09, bản `main` sau #808, Studio thật)

Cửa sổ thử không xuống dưới 852 px nên 360 px đo trong một `iframe` rộng 360 (cửa sổ con 356 px, media query chạy theo `iframe`).

| Bề rộng | Màn | Kết quả |
|---|---|---|
| 360 (356 trong khung) | Trang chủ | `#onb-home` 346 px, không phần tử nào ra ngoài |
| 360 | Kênh tự động | một cột 356 px, không phần tử nào ra ngoài |
| 360 | Editor (Kho, Tự lái trong `#lib`) | lưới `56 \| 312 \| 0 \| 340`: khung video 0 px, cột phải bị cắt. `#lib` và `#libbody` không tràn trong chính nó. **Editor chưa có bố cục điện thoại** (có từ trước S48, ngoài phạm vi); Studio là app máy tính |
| 360 (sau `M385`) | Editor | `data-phone`: lưới `56 \| 300`, khung video 260 × 462 px, thư viện ngăn trượt 276 px, cột phải ngăn phủ 300 px mở bằng ✦ / `]`, trang không tràn |
| 1440×900 | Trang chủ, Kênh tự động | 1436 px, không tràn; thẻ video 113 px |
| 1440×900 | Editor (Kho, Tự lái) | lưới `56 \| 316 \| 724 \| 340`, rail 56 px, thanh trên 1436/1436, `#lib` không tràn |

Còn lại sau khi đóng S48 (backlog): ô tìm cho Nhãn dán / Chữ / Bộ lọc, lưới ↔ danh sách trong thư viện, điểm QC trên thẻ kênh, thẻ chung cho màn Chờ duyệt, lọc Chưa dùng ở Kho, rê chuột lướt khung, bố cục điện thoại cho editor.
