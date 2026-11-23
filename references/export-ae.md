# Xuất sang After Effects (gói chuyển đổi)

`S40 M260`. Không ghi `.aep`; xuất một thư mục để After Effects tự dựng lại project bằng script, giữ layer sửa được.

```
node scripts/export_ae.mjs <dự án>/timeline.json [--out <thư mục>] [--no-bake] [--png]
```

Ra `<dự án>/out/<tên>_ae/` (hoặc `--out`):

| File | Nội dung |
|---|---|
| `build.jsx` | ExtendScript ES3, chỉ ASCII (ký tự Việt thoát `\uXXXX`). AE → File → Scripts → Run Script File… |
| `assets/` | footage đã chép (ảnh, video, nhạc, sfx), chuỗi khung clip mã hoá H.264, cảnh baked |
| `manifest.json` | từng phần `native` / `approx` (gần đúng, kèm lý do) / `baked` / `skip`; font cần cài; codec bake |
| `captions.srt` | phụ đề theo `captions.json` |
| `README.txt` | cách mở, chỉ ASCII |

## Ánh xạ

Toạ độ engine là px thiết kế (720×1280 dọc / 1280×720 ngang, `TL.design` ghi đè); comp AE theo khung ra W×H, nhân `k = W / DW`.

| Studio | After Effects |
|---|---|
| `text.lines[]` | text layer (font PostScript kiểu Google: `Montserrat-BlackItalic`); `w` → chữ trong hộp; kiểu `ink`/`fire` → stroke, bóng → Drop Shadow |
| `shape` | shape layer: rect / ellipse / path từ `SHAPE.geomSVG` (Q → bezier, A → lấy mẫu); chuyển màu → Gradient Ramp (+ Linear Wipe khi alpha hai đầu khác) |
| `celem` | pre-comp cỡ hộp, mỗi lớp spec một layer (rect/round/pill/line/text/image/hình) |
| `grp` | pre-comp toàn khung chứa các phần của nhóm |
| `photo` | footage; `full` cover + Ken Burns, `card` = pre-comp + mặt nạ bo góc + bóng |
| `clips` | footage nối liền, `in`/`speed` qua startTime/stretch, cover/contain, zoom, flip; âm lượng → Audio Levels |
| `audio` | nhạc (lặp = nhiều layer, fade bằng keyframe dB), sfx, `tracks[].items`, gain track; `mix.wav` là lớp tham chiếu đã tắt |
| phụ đề | text layer trong pre-comp "Phụ đề", tránh khoảng cảnh `hideCaptions` |

Hoạt ảnh vào / ra / lặp, `anim_delay`, phong bì cảnh (vào 0,2 s, ra 0,26 s, scale 0,97 quanh tâm khung) lấy mẫu mỗi khung từ chính hàm của engine (`FX.animAt`, `CELEM.animAt`, `SHAPE.shapeAnim`), gộp thành ma trận rồi tách ra vị trí / scale / xoay / độ mờ, bỏ điểm thẳng hàng. Phần lộ từ trái (wipe, clip) → Linear Wipe "Reveal".

## Baked

Cảnh không dịch được dựng riêng bằng engine (một Chrome, nền trong suốt, không clip / phụ đề) ra ProRes 4444 `yuva444p` có alpha; máy thiếu `prores_ks` hoặc `--png` → chuỗi PNG. Bake khi: module khác `text/shape/celem/photo` (icon, sticker, module gói, `hf`, `broll`…), cảnh có `kf` / `mask` / `filter`, dòng chữ có `kf`, ảnh là video hoặc chuỗi khung, celem lỗi spec. `--no-bake` bỏ phần này (layer báo thiếu file).

## Chưa làm / gần đúng (ghi trong manifest)

Hiệu ứng khung `fx`/`efx`, bám mặt đổi khung, keyframe / mặt nạ / bộ lọc của clip, nền `blurfill`, tốc độ cong, duck nhạc, lọc giọng; hoạt ảnh từng ký tự (`type`, sóng chữ) thành cả dòng; phụ đề chữ đều không nhấn từng từ. Chưa mở thử trên After Effects thật: test chạy `build.jsx` trong `vm` với AE giả (`scripts/tests/export_ae.test.mjs`).

Mã: `scripts/export_ae_map.mjs` (thuần), `scripts/export_ae_jsx.mjs`, `scripts/export_ae.mjs` (CLI, chép / mã hoá / bake).

## Premiere (`M261`)

```
node scripts/export_premiere.mjs <dự án>/timeline.json [--out <thư mục>] [--no-bake] [--png]
```

Ghi `premiere.xml` (FCP7 `xmeml` v5) vào cùng thư mục gói, dùng chung `assets/` (file đã có thì giữ, không xoá gói AE). Premiere: File → Import → `premiere.xml`; phụ đề: import `captions.srt`.

- V1: clip chính nối liền, `in`/`out` theo khung nguồn, tốc độ ≠ 1 → Time Remap, scale cover / contain (Basic Motion), lật → Horizontal Flip, độ mờ 100.
- V2…: mỗi nhóm `grp` một video alpha, mỗi cảnh lẻ một video (dựng bằng engine như phần baked của AE, đuôi phong bì 0,32 s); track xếp theo thứ tự lớp: đơn vị nằm trên mọi đơn vị trước nó đang chồng giờ.
- A…: Giọng (âm của clip hoặc `clip.audio`), Nhạc (lặp = nhiều clip, fade bằng keyframe), SFX, track âm thanh; dB → hệ số tuyến tính của Audio Levels. Bản mix engine là track tắt.
- `pathurl` tuyệt đối tới thư mục gói (xmeml không nhận đường dẫn tương đối): chép gói sang máy / thư mục khác thì chạy `relink.cmd` (Windows, gọi `relink.ps1`) hoặc `relink.sh` (macOS) trước khi import; script thay phần trước `/assets/` của mọi `<pathurl>` bằng URL thư mục hiện tại (luật giống `relinkXml`), đọc / ghi UTF-8 không BOM.
- Audio của mọi asset đưa về stereo 48 kHz lúc chép (`audioNormArgs`, hình `-c:v copy`), `channelcount` ghi theo file thật: Premiere không relink file mono vào clip tạo với 2 kênh.
- `--png` (hoặc thiếu `prores_ks`): overlay thành chuỗi PNG, XML trỏ khung đầu; nên dùng ProRes cho Premiere.

Đo `qa-main-1122`: 4 track hình, 12 clip, 9 overlay (5 nhóm + 4 cảnh lẻ), 93 s. Khung ghép clip + overlay ở giây 14 khớp ảnh engine (trừ phụ đề). Test `scripts/tests/export_premiere.test.mjs` (XML cân thẻ, số track / clip, cắt + tốc độ + dB). Chưa mở thử trên Premiere thật.

## Trong Studio (`M262`)

Hộp **Xuất** có mục **Gói After Effects / Premiere (giữ layer)** (`studio/features/87_export_ae.js`): chọn After Effects, Premiere hoặc cả hai; ô **Dựng sẵn cảnh không dịch được** (bật sẵn) = bake ProRes alpha, tắt = `--no-bake` (nhanh, cảnh đó trống). Bấm **Xuất gói** thì lưu dự án rồi xếp job nền `export_ae` vào hàng đợi; mục hiện bước đang chạy (`dựng cảnh n …` theo dòng log `bake …`), thanh tiến độ và nút Huỷ. Xong thì tóm tắt `manifest.json` (native / gần đúng / baked / bỏ, font cần cài, tối đa 8 phần bỏ / gần đúng kèm lý do) và nút **Mở thư mục gói**.

- Job: `node scripts/export_ae_job.mjs <dự án> --targets ae,premiere [--no-bake]` chạy `exportAe` rồi `exportPremiere` (chỉ Premiere thì không xoá gói AE đã có). In `@@ <0..1> <bước>`, `RESULT {outputs: [thư mục gói], ae, premiere}`; lỗi = dòng `LỖI: …`.
- Huỷ: runner giết cả cây tiến trình bằng `killTree` (`scripts/platform.mjs`): Chrome headless và ffmpeg của phần bake chết theo (đo trên Windows: 11/11 tiến trình).
- Route `studio/routes/87_export_ae.mjs`: `GET /api/export-ae` → `{ job, pack }`; `POST /api/export-ae { ae, premiere, bake }` → `{ ok, item }` (việc của dự án đang chờ / chạy thì trả việc đó); `POST /api/export-ae/open` mở thư mục gói. Không nhận đường dẫn từ client.
- Test `scripts/tests/s40_export_ae_job.test.mjs` (chạy job thật với `--no-bake`, route với ctx giả).
