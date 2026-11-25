# S42 — Xoá chữ cứng (phụ đề in sẵn, logo, giờ quay) trên video của mình

Lập 2026-11-23 từ yêu cầu của chủ repo: thêm tính năng lấy ý tưởng từ [KKenny0/videowipe](https://github.com/KKenny0/videowipe) (v0.11.1, Python, **GPL-3.0**): phát hiện chữ in cứng trong hình, gom thành track theo thời gian, cho xem trước và chọn xoá / giữ từng track, thử 3 giây, rồi tô lại nền (STTN, tuỳ chọn ProPainter), giữ âm thanh gốc.

## 1. Ràng buộc (quyết định `M342`, chốt 2026-11-23)

**Giấy phép.** Repo này MIT, videowipe GPL-3.0.
- Không chép mã, prompt, model hay file mẫu của videowipe vào repo. Không `pip install` videowipe vào `scripts/.venv` và không thêm nó vào `install.ps1` / `scripts/setup.sh`.
- videowipe là **engine ngoài, tuỳ chọn**: người dùng tự cài vào môi trường riêng; Studio chỉ gọi CLI của nó bằng một tiến trình riêng (`videowipe clean …`) và đọc file JSON / MP4 mà nó ghi ra. Ghi đường dẫn lệnh ở khoá `wipe` của `~/.ai-video-studio/config.json`.
- Phần tự viết (lõi bake, giao diện track, thử 3 giây) chỉ học ý tưởng, không dịch mã. `NOTICE` không đổi vì không có mã của bên thứ ba.

**Phạm vi sử dụng.** `docs/ROADMAP.md` mục 6 cấm xoá watermark để né bộ lọc trùng lặp. Tính năng này chỉ phục vụ:
- xoá phụ đề in sẵn trên video **của chính mình** trước khi đặt phụ đề mới hoặc phụ đề song ngữ (luồng dịch + lồng tiếng `dub.py`, `TL.sub2`);
- xoá logo cũ, giờ quay, khung app quay màn hình trên footage của mình.

Giao diện không dùng chữ "xoá watermark". Lần đầu dùng phải tích "Tôi có quyền chỉnh video này" (như xác nhận ở nhái giọng `28_engines`), ghi vào `.studio/wipe/consent.json`. Không có chế độ hàng loạt trong `50_batch` và không có bước tự lái `15_autopilot` cho tính năng này. `M343` (2026-11-23) nới một điểm: trong **một** dự án, người dùng được áp một bộ vùng cho mọi clip cùng khổ (mục `M276`).

## 2. Nền dùng lại (không viết lại)

- **Nướng chuỗi khung** `engine/bake.js` (`S29 M212`): `clip.bake = {thao tác…, seq, hash}`. Job `bake` (`scripts/bake_job.mjs`) chạy ffmpeg trên đoạn in–out, ghi `.studio/bake/<hash>/%05d.jpg`. Engine đọc chuỗi nướng, khi chưa nướng xong hay ảnh lỗi thì đọc chuỗi gốc (không trắng khung). Số khung trùng chuỗi gốc, nên phụ đề, cắt, tốc độ (`SpeedMap`) giữ nguyên.
- **Âm thanh**: clip giữ `audio` gốc, chỉ thay hình → không cần ghép lại tiếng.
- **Vẽ vùng trên preview**: tay nắm của mặt nạ `61_mask.js` và khung chọn trên canvas (`66_canvas_cmds.js`).
- **Thuộc tính clip → Hiệu chỉnh** (`86_bake.js`): chỗ đặt mục mới, cùng tiến độ / Huỷ của job.
- **Kiểm phần mềm cài thêm** `01_setup.mjs` (`PIP_META`, `findVenvPython`): dùng để hiện trạng thái "chưa cài videowipe" và hướng dẫn cài, không tự cài.

## 3. Các mục

### `M271` Xoá vùng cố định bằng ffmpeg, không cần cài thêm (area/export)
Tầng dùng ngay: logo góc, giờ quay, thanh app cố định chỗ.
- Thao tác bake mới `wipe`: `clip.bake.wipe = {boxes: [{x, y, w, h, t0?, t1?}], mode: 'delogo' | 'blur'}` (toạ độ phần trăm khung nguồn, tối đa 8 vùng). `delogo` = bộ lọc `delogo` của ffmpeg; `blur` = `boxblur` qua `crop` + `overlay` cho vùng nền phức tạp. `t0` / `t1` theo giây nguồn (vùng chỉ hiện một đoạn) → `enable='between(t,…)'`.
- Chuẩn hoá vào hash như các thao tác khác (tăng `V`), `approxCss` vẽ khung mờ tạm lên vùng tới khi nướng xong.
- (Làm thật: mục nằm đầu Màu → Nâng cao vì `M264` đã gộp tab Hiệu chỉnh; vẽ vùng trên ảnh khung trong panel; không có CSS gần đúng; chuỗi thử nằm ở `.studio/bake/<hash>/` như mọi spec. Xem `references/wipe.md`.)
- Thuộc tính clip → Hiệu chỉnh → mục **Xoá chữ / logo**: nút "Vẽ vùng" (kéo trên preview, kéo lại được, xoá từng vùng), chọn cách xoá, nút **Thử 3 giây** (nướng riêng 3 s quanh playhead vào `.studio/wipe/trial/`, phát xen gốc / kết quả bằng phím giữ), rồi **Áp cho cả clip**.
- Test thuần `scripts/tests/s42_wipe_bake.test.mjs`: chuẩn hoá vùng, hash đổi khi đổi vùng, chuỗi lệnh ffmpeg đúng, vùng ngoài khung bị kẹp.
- Thử trên máy: `sample/` thêm một clip có logo góc; đo thời gian nướng 30 s 1080p.

### `M272` Phát hiện chữ và tô nền bằng videowipe (engine ngoài) (area/export)
Tầng chất lượng: phụ đề chạy theo thời gian, nhiều dòng, nền động.
- `scripts/wipe_job.mjs` (job `wipe` trong `scripts/queue.mjs`, tệp nóng): xuất đoạn in–out của clip ra MP4 tạm (đã có mã ở `export_ae`), rồi có 3 chế độ:
  - `detect`: `videowipe clean <mp4> --preview -o .studio/wipe/<hash>/`;
  - `trial`: chạy `--plan` trên 3 s;
  - `full`: chạy `--plan` trên cả đoạn, tách khung ra `.studio/bake/<hash>/` đúng số khung gốc, ghi `.ok`.
  Huỷ dùng `killTree` như `export_ae`. Mỗi bước kiểm mã thoát và file ra; videowipe lỗi giữa chừng thì xoá thư mục tạm, clip giữ chuỗi gốc.
- Đọc `wipe_plan.json` bằng lớp phòng vệ (`robust-llm`: tên trường lỏng, thiếu trường, giá trị ngoài khung) thành danh sách track chung với `M271`: `{id, kind: subtitle|logo|timestamp|other, box, segments, action: remove|keep}`. Studio ghi lại plan đã duyệt trước khi chạy `trial` / `full`. Định dạng plan của videowipe có thể đổi giữa các bản: ghi bản đã thử vào `references/wipe.md`; đọc không được thì báo "bản videowipe chưa hỗ trợ" chứ không đoán.
- Route `studio/routes/94_wipe.mjs`:
  - `GET /api/wipe/status`: tìm lệnh theo `config.wipe.cmd`, rồi `PATH`, rồi chạy `--version`;
  - `POST /api/wipe/config {cmd}`: đường dẫn tuyệt đối, phải là file chạy được, không nhận tham số kèm;
  - `POST /api/wipe/{detect,trial,full}`: các bước của job;
  - `GET /api/wipe/plan`.
  Mọi đường dẫn nằm trong thư mục dự án; lệnh chạy bằng `execFile` không qua shell.
- Feature `studio/features/94_wipe.js`: trong mục Xoá chữ / logo của `M271` thêm nút **Tự tìm chữ** (khi có videowipe). Mỗi track hiện thành một thẻ (ảnh khung có vùng tô cam, loại, khoảng thời gian, công tắc Xoá / Giữ, sửa vùng bằng tay). Có thể đổi một track sang tầng ffmpeg của `M271` khi muốn nhanh.
- Chưa cài: mục hiện hướng dẫn ngắn (môi trường Python riêng, lệnh cài lấy từ README của videowipe, ghi rõ GPL-3.0 và cài ngoài app) và ô dán đường dẫn lệnh. Không có nút tự cài.
- Test: `scripts/tests/s42_wipe_plan.test.mjs` (đọc plan mẫu tự viết, plan hỏng, chuyển sang track chung, ghi lại plan); `s42_wipe_route.test.mjs` (kiểm `cmd`, đường dẫn ngoài dự án bị chặn). CI không chạy videowipe; test dùng lệnh giả `scripts/tests/fixtures/fake_videowipe.mjs` ghi plan + MP4 đen.
- Thử trên máy: cài videowipe ở venv riêng, chạy một clip có phụ đề in sẵn tiếng Việt ở `sample/`, ghi thời gian detect / full và chỗ còn sót vào PR.

### `M273` Nút "Xoá phụ đề gốc" trong luồng dịch + lồng tiếng, tài liệu (area/voice)
- Hộp Dịch & lồng tiếng (`40_reframe` / `dub`): nếu clip có track loại `subtitle` (đã phát hiện) hoặc người dùng tích "Video có phụ đề in sẵn", hiện bước tuỳ chọn trước khi dịch: mở mục Xoá chữ / logo ở chế độ chỉ phụ đề, xong quay lại hộp dịch.
- Gợi ý đặt phụ đề mới trùng vùng phụ đề cũ (đọc `box` của track subtitle → `sub2.y` / vị trí `#cap`).
- `references/wipe.md` (spec, giới hạn, bản videowipe đã thử, cách cài ngoài app), dòng mới ở `SKILL.md` và `references/studio.md`.
- Test `scripts/tests/s42_wipe_dub.test.mjs`: hàm đề xuất vị trí phụ đề từ box (thuần).

### `M276` Xoá chữ / logo ở bước Dựng, mọi clip cùng khổ (area/export, `M343`)

Việc tuỳ chọn "Xoá chữ / logo" trong ô AI dựng giúp ở bước Dựng (`26_tasks`, chạy đầu tiên). Xác nhận quyền, chọn video để vẽ, vẽ vùng, chế độ, Thử 3 giây; Làm = một bước hoàn tác gắn `clip.bake.wipe` cho mọi clip cùng width × height nguồn rồi nướng lần lượt qua job `bake`, có tiến độ và Huỷ. Clip khác khổ / ảnh tĩnh / khoá / chưa đo cỡ: bỏ qua và báo. Lõi `95_wipeall.core.js` (test `s42_wipe_all`), giao diện `95_wipeall.js`. Không sửa `scripts/queue.mjs`, `studio/server.mjs`. Chưa có trong bảng Ghép cảnh quay.

## 4. Thứ tự và PR

`M342` đã chốt 2026-11-23. Thứ tự:
1. `M271`: một PR. Sửa `engine/bake.js`, `86_bake.js`, `bake_job.mjs`, không đụng `scripts/queue.mjs`.
2. `M272`: một PR sau khi `M271` merge (dùng chung track và mục giao diện). Là mục duy nhất sửa `scripts/queue.mjs`; không sửa `studio/server.mjs`. Mức High (chạy lệnh ngoài do người dùng chỉ định), nên phải chạy `detect_changes` và một lượt reviewer độc lập (`review-diff.py`).
3. `M273`: một PR, song song với `M272` được nếu chưa cần track từ videowipe (nút "Video có phụ đề in sẵn" dùng `M271`).

Mỗi PR: `node .rag/sync.js --check`, `node --check` file đổi, `node --test` test liên quan, mở Studio trên thư mục dữ liệu tạm thử luồng vừa sửa (đo bằng `javascript_tool`, ảnh cuối scale ≤ 0.5), dựng một video mẫu ở `sample/` vì có đổi phần nướng khung.

## 5. Không làm

- Không gộp mã hay model của videowipe vào repo, không đóng gói nó trong trình cài hay app Mac.
- Không quảng bá, không đặt preset "xoá watermark", không xoá hàng loạt ngoài phạm vi một dự án (`M343`), không ghép vào luồng đăng tự động.
- Không tự viết model tô nền bằng học sâu ở đợt này (đánh giá lại sau khi đo `M271` + `M272` trên máy).
