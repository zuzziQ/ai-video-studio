# S31: mẫu dựng bằng element của kho, sửa được từng phần

Chủ repo 2026-11-21: "mẫu chính là dùng element trong kho để tạo chứ không phải generate một cục ra xong không sửa được".
Ví dụ cần làm được: kéo to riêng cái box, đổi cỡ ảnh, sửa chữ từng dòng.

## 1. Hiện trạng (đọc mã 2026-11-21)

- 88 mẫu (`templates/*.json`) có 505 scene, đều là **module của gói** (`engine/packs/*.js`). Dùng nhiều nhất: `top_number`, `top_item`
  (8), `kinetic_cta`, `gs_backdrop`, `rv_product`, `kinetic_hook`, `hf:cta-lockup` (5–6), `rv_verdict`, `kinetic_words`,
  `kinetic_slam`, `kinetic_emoji`, `kinetic_broll`, `mt_seoul_word`, `qa_comment_q`, `neon_frame`, `sc_callout`, `ex_board_draw`,
  `hf:headline-slam` (4). 12 mẫu có thêm `use_recipe` (recipe đặt module theo từ khoá phụ đề), 76 mẫu chỉ có `scenes`.
- Mỗi module là một hàm vẽ ra một khối HTML liền (khung + tiêu đề + danh sách + icon + ảnh). Thuộc tính của scene module
  (`inspTabs`, `studio/studio.js:452-469`) chỉ có: X/Y, **cỡ % của cả khối**, thời gian, ô `text` nếu module có, và tab JSON.
  Không có tay nắm Rộng/Cao, không sửa được `title`, `items[]`, ảnh bên trong.
- Element của kho đã sửa được từng phần: `text` (chữ thêm: font, đậm, kiểu, màu, Vào/Ra/Lặp), `shape` (`engine/shape.js`,
  hộp `card` có tay nắm cạnh), `photo` (bộ chọn Media `M214`), `sticker`, `celem` (`engine/celem.js`, ≤ 12 lớp
  `rect|round|pill|line|text|image`, gradient, bóng, hoạt ảnh vào từng lớp, giãn theo `card`).
- Đã có chọn nhiều element (`multi`, kéo cả nhóm `drag.group`, khối Căn chỉnh). **Chưa có nhóm lưu lại được.**

## 2. Quyết định

1. **Mẫu bản 2 chỉ gồm element của kho**: `text`, `shape`, `photo`, `sticker`, `celem` (và `hf` cho khối động, xem 4).
   Mỗi phần của thẻ là một element riêng: nền box là `shape` / `celem`, mỗi dòng chữ là một `text`, ảnh là `photo`.
2. **Nhóm là một trường, không phải container**: các element cùng thẻ mang `grp: "<id>"` (+ `grp_name`). Engine vẽ từng
   element như cũ, không đổi đường render. Studio: bấm một phần = chọn cả nhóm (kéo, phóng to quanh hộp bao, xoá, nhân bản,
   dời trên timeline cùng nhau); bấm đúp = vào trong nhóm, chọn từng phần; Ctrl G / Ctrl Shift G = Nhóm / Bỏ nhóm; bảng Lớp
   hiện nhóm thu gọn được.
3. **Một bộ chuyển cho mỗi module**: `engine/explode.js` có `explode(scene, ctx) → [element…]` theo từng loại module (viết
   tay, tham số module → element, cùng màu / font thương hiệu `@primary`…). Cùng một bộ chuyển dùng cho ba việc:
   chuyển 88 mẫu sang bản 2, nút **"Rã thành element"** cho scene module trong dự án cũ, và recipe (đặt graphic theo từ khoá).
   Kiểm bằng so khung: render khung đã ổn định của scene module và của bản rã, lệch quá ngưỡng là đỏ.
4. **Module có hành vi động** (đếm số, slideshow ảnh, thanh tiến trình, bản đồ, ticker, sơ đồ vẽ dần, khối HF hoạt ảnh phức tạp):
   thêm hoạt ảnh vào bộ chung (`engine/fx_registry.js`: đếm số cho chữ, trễ vào để vào lần lượt) khi làm được bằng element;
   phần không làm được thì giữ khối nhưng có **ô sửa tự sinh** từ tham số (chữ, danh sách, ảnh, số, màu) — chờ `M332`.
5. **Không phá dự án cũ**: module giữ nguyên trong engine; dự án đã dựng vẫn render như trước. Mẫu bản 2 có `"v": 2`,
   `applyTemplate` đọc được cả hai.

## 3. Định dạng mẫu bản 2

```json
{ "id": "bds-can-ho-sang-trong", "v": 2, "pack": "realestate", "base_dur": 20.2,
  "scenes": [
    { "type": "shape", "grp": "specs", "grp_name": "Thông tin căn hộ", "t0": 2.9, "t1": 5.0,
      "shape": "rounded", "card": { "x": 60, "y": 620, "w": 600, "h": 360 }, "fill": "@dark", "radius": 28, "anim": "pop" },
    { "type": "text", "grp": "specs", "t0": 2.9, "t1": 5.0, "text": "Thông tin căn hộ", "x": 360, "y": 660, "size": 44 },
    { "type": "text", "grp": "specs", "t0": 3.0, "t1": 5.0, "text": "75 m²", "anim_delay": 0.1 } ] }
```

Đọc mã ở `M217` (2026-11-22): chữ là cảnh `text` có `lines[]` (mỗi dòng một element chọn được, `x` / `y` là tâm), nên trong mẫu
bản 2 mỗi dòng chữ là một cảnh `text` một dòng: `{ "type": "text", "grp": …, "t0", "t1", "lines": [{ "text", "t", "x", "y", "size", "w",
"align", "color": "@light", "font": "@disp", "anim", "anim_delay", "count" }] }`. Bảng có / thiếu khi dựng thẻ (✓ có trước, + thêm ở `M217`):

| Cần cho thẻ | `text` (dòng) | `shape` | `photo` | `celem` | `sticker` | `icon` (mới) |
|---|---|---|---|---|---|---|
| Hộp Rộng / Cao, tay nắm cạnh | + `w` (rộng hộp, ô số) | ✓ `card` | + `card` khi `mode: "card"` (`StageCore.GEO_IF`) | ✓ `card` | — (cỡ) | — (cỡ) |
| Căn trái / giữa / phải, xuống dòng | + `align`, `lh`, xuống dòng trong hộp | — | — | ✓ lớp chữ | — | — |
| Màu / font thương hiệu `@…` | + `color`, `font` | + `fill`, `stroke` | + `border_color` | ✓ | — (ảnh) | + `color` |
| Bo góc, viền, bóng, khung cắt | — | ✓ `radius`, `stroke` | + `card.r`, `border_w`, `shadow`, `fit` + `ox` / `oy` | ✓ | ✓ viền cắt | — |
| Vào / Ra / Lặp (`FX.animOf`) | ✓ | ✓ | (hoạt ảnh clip `M204`) | ✓ | ✓ | + |
| Trễ vào `anim_delay` (`FX.delayOf`) | + (dòng và cảnh) | + | + | + | + | + |
| Đếm số (`FX.countText`) | + `count` | — | — | — | — | — |
| Icon đơn | — | — | — | — | (emoji / ảnh) | + bộ icon của gói `re`, `pod`, `bc` (`ICONSET`) |

Còn thiếu, để `M218` quyết khi viết bộ chuyển: tay nắm cạnh cho hộp chữ (hiện sửa `w` bằng ô số), đếm số trong lớp chữ của `celem`,
nền mờ kính (`backdrop-filter`) của `shape` cho thẻ kiểu `re_*`.

`applyTemplate` (`engine/packs/core.js`) bản 2: đặt lại thời gian **theo nhóm** (cả nhóm dời cùng một độ lệch, không giãn
từng phần lệch nhau); đổi hướng khung (16:9 ↔ 9:16) theo hộp bao của nhóm, không theo từng element. Trường chính xác
(`anim_delay`, toạ độ chữ, màu `@…` cho `text` / `photo`) chốt ở `M217` sau khi đọc mã từng element.

## 4. Mục (mỗi mục một PR 300–800 dòng)

#### `M216` Nhóm element (nền, làm trước)
Trường `grp` / `grp_name`; chọn nhóm, bấm đúp vào trong, Esc ra ngoài nhóm; kéo, phóng to / tay nắm quanh hộp bao, xoá,
nhân bản (đổi id nhóm), dời / cắt trên timeline cả nhóm; Ctrl G / Ctrl Shift G và menu chuột phải; bảng Lớp hiện nhóm;
Thuộc tính của nhóm: tên, vị trí, cỡ, thời gian, Bỏ nhóm. Lõi thuần `studio/features/88_group.core.js` + test.
Đụng `studio/studio.js` (chọn, kéo) và `67_layers*`: tệp nóng, một phiên.

#### `M217` Element đủ để thay module
Đọc mã `text`, `photo`, `shape`, `celem` rồi bổ sung chỗ thiếu khi dựng thẻ: chữ có hộp rộng cố định + căn + xuống dòng,
ảnh có `card` (Rộng/Cao, bo góc, viền, khung cắt), icon đơn (bộ icon module đang dùng: `area`, `bed`, `bath`…), màu / font
`@primary` cho mọi element, `anim_delay`, hoạt ảnh đếm số cho chữ số. Sau `M216` (không cần chờ nếu không đụng file chung).

#### `M218` Bộ chuyển module → element + nút "Rã thành element"
`engine/explode.js` + test so khung (`scripts/tests/s31_explode.test.mjs`, khung nhỏ, ngưỡng lệch). Lượt đầu: các module dùng
nhiều ở 1 (`top_number`, `top_item`, `kinetic_*`, `rv_*`, `re_*`, `hf:cta-lockup`…). Nút ở Thuộc tính của scene module:
thay scene bằng một nhóm element, một ⌘Z hoàn tác. Sau `M216`, `M217`.

#### `M219` Mẫu bản 2 trong `applyTemplate` và build
`v: 2`, đặt lại thời gian / đổi hướng theo nhóm, `scripts/build_templates.mjs` + `fx_audit.mjs` đọc bản 2, `references/templates.md`.
Lệnh `node scripts/tpl_v2.mjs <id|--all>` chuyển mẫu bằng `explode`, báo scene chưa có bộ chuyển. Sau `M218`.

#### `M220`–`M222` Chuyển 88 mẫu theo nhóm gói
`M220`: BĐS, review, bán hàng, khoá học, chia sẻ. `M221`: kinetic, montage, `hf_tin` (17), tin tức, truyền hình.
`M222`: phần còn lại + bộ chuyển cho các module còn thiếu. Mỗi PR: build lại preview / ảnh bìa, `fx_audit` 15/30/60/120 s.

#### `M223` Recipe đặt element thay module
12 mẫu `use_recipe` và AI dựng giúp đặt graphic qua `explode`, ra nhóm element. Sau `M219`.
Kiểm ở `M216` (2026-11-22): `scripts/ai_qc.mjs` `applyDeterministic` gom lỗi theo từng scene (`byScene['s<i>']`) rồi `solve` dời /
thu nhỏ riêng scene đó; `placePlan` (dùng bởi `place_auto.mjs` của Tự động và bước đặt chỗ của AI dựng giúp) gọi nó, chỉ bỏ qua scene
có `_orig` (người dùng đã chỉnh). Nhóm (`grp`) chưa được hiểu: một phần của nhóm bị dời riêng, thẻ vỡ. Cần ở `M223`: gom issue theo
`grp`, `B` = hộp bao của cả nhóm, áp cùng `dx / dy / k` cho mọi scene của nhóm (và `hideCaptions` cho cả nhóm).

## 5. Quyết định cần chốt

- **`M332`** (chốt 2026-11-22: theo đề xuất): module động (đếm số, slideshow, bản đồ, ticker, sơ đồ vẽ dần, khối HF phức tạp) rã hết bằng hoạt ảnh mới, hay giữ
  khối + ô sửa tự sinh. Đề xuất: rã phần tĩnh quanh nó (nền, tiêu đề, nhãn) thành element, phần động giữ khối nhưng có ô sửa
  tự sinh và tay nắm Rộng/Cao.
- **`M333`** (chốt 2026-11-22: theo đề xuất): thư viện Mẫu hiện bản 1 trong lúc chuyển. Đề xuất: mẫu nào đã chuyển chỉ hiện bản 2; chưa chuyển vẫn hiện bản 1,
  có nhãn "Chưa tách element".

## 6. Thứ tự và tệp nóng

`M216` → `M217` → `M218` → `M219` → (`M220`, `M221`, `M222` song song được, mỗi mẫu một file JSON riêng) → `M223`.
Tệp nóng: `studio/studio.js` (`M216`, `M218` nút), `engine/packs/core.js` (`M219`), `scripts/ai_qc.mjs` (`M223`).

## 7. Rủi ro

- Bản rã lệch hình so với module (font, khoảng cách, hoạt ảnh vào): chặn bằng test so khung ở `M218`.
- Nhiều element hơn → timeline đông, render chậm hơn chút: nhóm thu gọn trong Lớp và timeline; đo thời gian render một mẫu
  trước / sau ở `M219`.
- QC né mặt / vùng an toàn (`ai_qc.mjs`) đang dời từng scene: phải dời cả nhóm (`M223`, kiểm lại ở `M216`).
