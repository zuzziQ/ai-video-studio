# S44: Công thức dựng theo loại video, sửa một lần áp cho mọi dự án

Lập 2026-12-02 từ yêu cầu của chủ repo: tổng hợp các tính năng đã sửa bằng Claude Code thành quy trình chung, đồng bộ nhưng vẫn linh động với nhiều dạng video, sao cho dự án test (vd `ORDER 3056 test` của 82x Beauty) sửa ổn thì các dự án khác cùng loại cũng ổn, không phải sửa lại từng dự án.

## 1. Hiện trạng (rà 2026-12-02)

Thiết lập và bản sửa đang rơi vào bốn tầng; chỉ tầng 0 dùng chung, và cũng chỉ khi dự án được dựng lại:

| Tầng | Chỗ lưu | Lan sang dự án khác? |
|---|---|---|
| 0. Code | `scripts/`, `engine/`, `studio/` | Có, nhưng dự án cũ giữ `timeline.json` và cache `.studio/` (`vmatch_*`, `takes/`, `build_sheet.json`, `merge/`) dựng bằng code cũ; không có gì báo cần dựng lại. |
| 1. Gói / loại video | `engine/packs`, `PACKS[].needs` | Gói chỉ là phần nhìn. Chưa có khái niệm "loại video" gom các bước dựng (nhiều clip, kịch bản Excel, voice off, B-roll trám, xoá logo…). |
| 2. Thương hiệu | `brands.json` (màu, font, logo, CTA), `styles.json` (phong cách: `DEFAULT_PROFILE` ở `scripts/profile.mjs`) | Phong cách 82x vẫn `pack: auto`, `template: ""`, `caption_style: ""`; brand kit chưa có `tpl` (`M189`). Phong cách không có trường âm thanh (`TL.audio.match`, `duck`, EQ voice off của `M278`). |
| 3. Dự án | `timeline.json` | Không. Mọi chỉnh của `ORDER 3056 test` (gói `slate`, phụ đề `slate`, `duck`, khớp âm voice off, EQ) chỉ nằm ở đây. |

Hệ quả: sửa xong một dự án thì phần "thiết lập" không có đường lên tầng 2, còn phần "code" không có cách biết dự án nào cần dựng lại hay đã hỏng vì bản sửa. Bộ "Học từ chỉnh sửa" (`M192`) là đường lên duy nhất và tự động; lỗi học sai từ điển (#785) cho thấy nó cần ranh giới rõ giữa thay đổi của người dùng và của máy.

## 2. Mô hình đích: bốn tầng, mỗi thứ một chỗ

```
Code (engine, scripts)          sửa lỗi, luật chung            → bộ dự án mẫu kiểm hồi quy (M355)
  └ Công thức theo loại video   các bước dựng + tham số        → recipes (M356)
      └ Thương hiệu             màu, font, logo, từ điển,      → brands.json + styles.json
                                công thức mặc định theo loại
          └ Dự án               chỉ nội dung: clip, chữ, mốc   → timeline.json (+ dấu phiên bản, M358)
```

Luật đặt chỗ: **một thay đổi lên tầng thấp nhất (gần code nhất) mà nó đúng cho mọi trường hợp ở tầng đó.** Dự án chỉ giữ nội dung. Phần khác nhau giữa các loại video là tham số của công thức, không phải `if` theo thương hiệu hay theo dự án trong code.

Linh động: thêm một dạng video mới = thêm một công thức (JSON), không sửa code. Thương hiệu chỉ chọn công thức mặc định cho từng loại và ghi đè vài tham số.

## 3. Các mục

### `M355` Bộ dự án mẫu và lệnh kiểm hồi quy (area/qc)

- `scripts/golden.mjs`: dựng lại **kế hoạch** (không render) cho từng dự án mẫu từ nguồn đã chụp sẵn, so với kết quả đã duyệt.
- Mỗi loại video một dự án mẫu ngắn (≤ 30 s), đầu tiên là bản cắt của `ORDER 3056 test` (order sản phẩm: nhiều clip + kịch bản Excel + voice off), rồi nói trước máy, podcast, BĐS. Chỉ giữ chuỗi khung 360p và `words` whisper đã nhận để chạy không cần GPU, whisper hay Claude.
- Chỗ lưu: ngoài repo, `~/.ai-video-studio/golden/<loại>/` (footage của khách không vào git); repo chỉ có danh sách và số đo đã duyệt `scripts/tests/fixtures/golden/<loại>.json`.
- So sánh: cấu trúc timeline (số clip, cảnh, track, khoảng thời gian), điểm QC (`scripts/ai_qc.mjs` chế độ chỉ đọc), vài số đo (độ dài, khoảng lặng, mức LUFS sau trộn khi có). Lệch thì in khác biệt; `--accept` ghi lại kết quả mới sau khi chủ repo duyệt.
- Đường Claude trong dựng theo kịch bản chạy bằng phản hồi đã lưu (`ai_raw.txt`) hoặc đường luật; không gọi mạng.
- Chạy trên máy, không trong CI (luật "không render trong CI"; footage không có ở CI).

### `M356` Công thức dựng theo loại video (area/infra)

- Công thức = `{ id, kind, name, steps: {...}, params: {...}, rv }`:
  - `steps`: ghép nhiều clip (`merge_takes`), dựng theo kịch bản, voice off + B-roll trám, cắt nói vấp, xoá chữ / logo cố định, phụ đề lấy chữ kịch bản, bật / tắt từng bước.
  - `params`: gói, kiểu phụ đề, mật độ B-roll, `TL.audio.match`, `duck`, EQ voice off, nhạc, khổ xuất, chất lượng. Đúng tên trường đang có trong timeline để áp thẳng.
  - `rv`: số phiên bản, tăng mỗi lần sửa công thức.
- Công thức có sẵn ở `templates/recipes/*.json`; công thức người dùng lưu thêm ở `~/.ai-video-studio/recipes.json` (khoá file như `styles.json`). Chỗ lưu chờ `M360`.
- Phong cách thương hiệu thêm `recipes: { <kind>: <recipe id> }` và `recipe_over: { <recipe id>: {params đè} }`; `effectiveProfile` gộp: công thức → phong cách Chung → thương hiệu.
- Áp ở: Video mới (chọn loại), AI dựng / Dựng theo kịch bản, Tự lái, làm hàng loạt. Lối vào chung `applyRecipe(tl, recipe, brand)` trong `scripts/recipe.mjs` (thuần, có test).
- Không tạo panel mới: chọn loại video ở hộp Video mới và ở thẻ thương hiệu (theo luật gọn UI của `S41`).

### `M357` Đưa thiết lập dự án lên công thức hoặc thương hiệu (area/infra)

- So bản AI giao (`.studio/ai_result.json`, `saveDelivered`) với bản hiện tại, chia mỗi khác biệt thành ba nhóm:
  - **Nội dung**: chọn clip, chữ, mốc giờ, vị trí element → ở lại dự án.
  - **Thiết lập**: các khoá trong `params` của `M356` → đề nghị "Lưu vào công thức <tên>" hoặc "Chỉ cho thương hiệu này" (vào `recipe_over`).
  - **Có vẻ là lỗi** (QC đỏ, cảnh trống, lệch tiếng) → gợi ý báo lỗi kèm đường dẫn dự án, không lưu.
- Một hộp xác nhận liệt kê từng thay đổi, tick chọn; ghi qua `patchStyle` / khoá `recipes.json`. Mở từ nút ở bước Xuất và ở Sửa thương hiệu.
- Dùng lại ranh giới của #785: không đếm thay đổi do máy viết lại, không học bản sao trong thư mục tạm.
- "Học từ chỉnh sửa" tự động giữ nguyên cho gu mềm (mật độ, hiệu ứng không thích); thiết lập cứng chỉ lên công thức qua hộp này, có người bấm.

### `M358` Dấu phiên bản và dựng lại theo công thức mới (area/infra)

- Khi dựng ghi `TL._built = { recipe, rv, engine, at }` (`engine` = phiên bản `package.json` hoặc mã commit).
- Mở dự án mà `rv` hoặc `engine` cũ hơn: một dòng báo ở bước Dựng "Công thức <tên> đã cập nhật: dựng lại?" (không chặn, không tự dựng).
- Dựng lại giữ chỉnh tay (`_orig`, mục không có `_ai` / `_auto` / `_sheet`) và nội dung; chỉ làm mới phần do công thức sinh. Xoá cache `.studio/` phụ thuộc (`vmatch_*`, `merge/plan.json`) khi khoá cache đổi. Một bước hoàn tác.
- Hàng loạt: lệnh `node scripts/recipe.mjs rebuild --recipe <id> --dry-run` liệt kê các dự án sẽ đổi trong các Kho.

### `M359` Quy trình sửa theo tầng cho Claude Code (area/docs)

- Skill dự án `.agents/skills/sua-theo-tang/SKILL.md`. Khi người dùng báo "video X sai Y":
  1. Tái hiện trên chính dự án.
  2. Ghi rõ tầng của lỗi (code, công thức, thương hiệu, dự án) theo luật mục 2.
  3. Cấm: sửa tay `timeline.json` của dự án như bản sửa, `if` theo id thương hiệu / tên dự án trong code, chép dự án thật ra thư mục tạm khi đang dùng `AVS_HOME` thật (đặt `AVS_HOME` riêng).
  4. Thêm / cập nhật dự án mẫu `M355` cho loại video đó, chạy `node scripts/golden.mjs` cho mọi loại, ghi kết quả vào PR.
- Một dòng ở `AGENTS.md` (bảng "Định tuyến theo loại việc") trỏ tới skill.
- Hook `PreToolUse` nhắc (không chặn) khi Claude sửa file trong thư mục Kho (`*/Du an/*/timeline.json`).

### `M360` Quyết định: công thức lưu ở đâu (cần chủ repo chốt)

- Đề xuất: file riêng (`templates/recipes/` có sẵn + `~/.ai-video-studio/recipes.json` của người dùng), vì một công thức (vd "order sản phẩm") dùng chung cho nhiều thương hiệu; thương hiệu chỉ trỏ tới và ghi đè.
- Phương án khác: nhét vào `styles.json` từng thương hiệu. Ít file hơn, nhưng mỗi thương hiệu tự giữ một bản, sửa một lần không lan sang thương hiệu khác: đúng vấn đề đợt này muốn bỏ.

## 4. Thứ tự và PR

1. `M355` trước: lưới an toàn cho mọi mục sau. Một PR (`scripts/golden.mjs`, fixtures số đo, test của bộ so).
2. Chốt `M360`, rồi `M356` (nền dữ liệu, `scripts/recipe.mjs`, sửa `effectiveProfile`): một PR.
3. `M357` ∥ `M358` sau `M356` (khác file: `M357` ở hộp Xuất / thương hiệu, `M358` ở bước Dựng và `scripts/recipe.mjs rebuild`); nếu cùng sửa `scripts/recipe.mjs` thì nối tiếp.
4. `M359` làm song song được từ đầu (chỉ tài liệu, skill, hook); bước 4 của skill dùng được khi `M355` đã có.

Không mục nào sửa `studio/server.mjs`. `scripts/queue.mjs` chỉ đụng nếu `M358` thêm job dựng lại hàng loạt (High: `detect_changes` + reviewer độc lập). `scripts/ai_qc.mjs` chỉ đọc ở `M355`.

## 5. Rủi ro

- Dựng theo kịch bản và ghép clip có bước gọi Claude và whisper: dự án mẫu phải chụp sẵn đầu vào, nếu không kết quả thay đổi theo lần chạy và bộ so sẽ báo lệch giả.
- Dựng lại có thể đè chỉnh tay nếu đánh dấu `_ai` / `_orig` thiếu ở tính năng cũ; `M358` cần test cho từng loại mục (clip, cảnh, element nhóm, track âm thanh).
- Công thức thêm một lớp gộp tham số: thứ tự gộp phải một chỗ (`effectiveProfile`) và hiện được "giá trị này đến từ đâu" ở Thuộc tính, không thì khó gỡ.

## 6. Không làm

- Không đồng bộ ngược tự động từ một dự án sang mọi dự án khác: luôn qua công thức, có người bấm.
- Không đưa footage khách vào repo hay CI.
- Không đổi định dạng `timeline.json` ngoài thêm `_built`.
