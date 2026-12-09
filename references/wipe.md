# Xoá chữ / logo trên video của mình (S42)

Kế hoạch và ràng buộc: `docs/plans/S42-xoa-chu-cung.md`, quyết định `M342` (nới bởi `M367`). Chỉ dùng cho video bạn có quyền chỉnh (phụ đề in sẵn trước khi đặt phụ đề mới, logo cũ, giờ quay, thanh app quay màn hình). Không có bước tự lái hay làm hàng loạt từ Excel/CSV; trong một dự án có thể áp một bộ vùng cho mọi clip cùng khổ ở bước Dựng (`M276`, `M343`, xem dưới); Kênh tự động (kênh người dùng có quyền) xoá vùng của mẫu cho từng video mới, bằng ffmpeg hoặc videowipe (`M367`, xem cuối file).

## Tầng ffmpeg (`M271`, không cần cài thêm)

Thao tác nướng `wipe` của `engine/bake.js`, chạy chung job `bake` (`scripts/bake_job.mjs`) với phông xanh, LUT, HSL, curves, ổn định hình.

```json
"bake": { "wipe": { "mode": "delogo", "boxes": [ { "x": 73.6, "y": 4.9, "w": 19.5, "h": 4.8, "t0": 1.5, "t1": 4 } ] } }
```

| Trường | Ý nghĩa |
|---|---|
| `mode` | `delogo` (bộ lọc `delogo` của ffmpeg: lấp vùng từ điểm ảnh viền quanh) , `soft` (`delogo` rồi `boxblur` bán kính ≤ 3 chỉ trong vùng: hết sọc dọc delogo để lại trên nền có vân), hoặc `blur` (`crop` + `boxblur` + `overlay`: chỉ che, vùng thấy rõ là dải mờ). Lạ → `delogo` |
| `boxes` | tối đa 8 vùng, `x y w h` theo % khung nguồn, kẹp trong khung |
| `t0` / `t1` | giây nguồn vùng có hiệu lực (tuỳ chọn, thiếu = cả đoạn clip). Đổi thành `enable='between(n,a,b)'` theo số khung của đầu vào (khung `n0` là 0); vùng nằm ngoài in–out bị bỏ |

- `wipe` chạy trước mọi thao tác khác (vùng tính theo khung gốc, trước khi ổn định hình phóng khung).
- Đổi % sang điểm ảnh chẵn, chừa ≥ 2 px mỗi mép để `delogo` có viền lấp. Job đọc cỡ khung từ JPEG đầu; thiếu cỡ thì báo lỗi, không đoán.
- Clip không có `wipe` giữ nguyên JSON của `ops` nên hash cũ không đổi (không cần nâng `V`).
- Engine chỉ đọc chuỗi nướng khi xong; trước đó xem trước là chuỗi gốc (logo còn hiện). Không có CSS gần đúng cho phần này.
- **Thử 3 giây**: `BakeCore.trialClip(clip, giây nguồn, 3)` cắt đoạn ~3 s quanh playhead, nằm trong in–out. Spec của đoạn con có hash riêng, gửi qua `POST /api/bake` như mọi spec (`checkSpec` tính lại hash từ `n0`, `n1`), kết quả ở `.studio/bake/<hash>/`.

Giao diện: `studio/features/86_wipe.js`, mục **Xoá chữ / logo** đầu phần Nâng cao của tab Màu ở Thuộc tính clip (panel `86_bake.js` gọi `Studio.bakeWipe(c)`). Lần đầu phải tích "Tôi có quyền chỉnh video này" (`localStorage` `avs.wipeOk`). Kéo trên ảnh khung gốc tại playhead để vẽ vùng; mỗi vùng có Từ đây / Đến đây / cả clip / bỏ. **Thử 3 giây** phát lặp kết quả trong panel (giữ "Giữ xem gốc" để so). **Áp cho cả clip** = `Studio.bake.run(idx)`.

Đo (chuỗi giả 1080x1920, hộp trắng 200x80 trên `testsrc2`): PSNR vùng logo so với bản sạch tăng từ 8,6 lên 28,6 dB với `delogo`; `blur` 9,3 dB (che, không xoá); 118 khung nướng ~0,4 s bằng ffmpeg, cả job ~1,3 s.

Đo trên video thật của chủ repo (2026-11-23, 576x1024, 24 fps, 44 s, 1059 khung; phụ đề tiếng Trung in sẵn đổi theo câu ở y ≈ 17–20 %, chữ kênh viền mờ đứng yên ở y ≈ 78–81 %): hai vùng cố định (dải phụ đề gộp mọi câu + dải chữ kênh), cả job ~1,8–2,1 s.
- Phụ đề trên nền xa mờ: `delogo` sạch, gần như không thấy vết.
- Chữ kênh trên nền gỗ có vân: `delogo` hết chữ nhưng để lại sọc dọc khi nhìn kỹ; `soft` hết sọc, còn một dải mịn liền nền; `blur` thấy rõ hai dải chữ nhật xám.
- Phụ đề đổi độ dài theo câu: vẽ một vùng phủ câu dài nhất là đủ (chữ luôn canh giữa cùng hàng), không cần tầng `M272`.

Giới hạn: `delogo` chỉ hợp với vùng nhỏ trên nền đơn giản. Phụ đề chạy theo thời gian, nhiều dòng hay nền động cần tầng phát hiện và tô nền của `M272` (videowipe, engine ngoài).

## Engine ngoài videowipe (`M272`, người dùng tự cài)

Theo `M342`: videowipe (`KKenny0/videowipe`, GPL-3.0) là engine **tuỳ chọn, ngoài app**. Studio không chép mã, model hay prompt của nó, không đưa vào trình cài, không tự cài; chỉ gọi CLI bằng một tiến trình riêng (`execFile`, không qua shell) và đọc file JSON / MP4 nó ghi ra. Ở Studio mỗi lần chạy do người dùng bấm trên một clip; chạy hàng loạt chỉ có ở Kênh tự động (`M367`, chủ repo chốt 2026-12-08). Không có trong Tự lái hay làm hàng loạt từ Excel/CSV.

### Cài (ngoài app)

```
python -m venv %USERPROFILE%\videowipe-env
%USERPROFILE%\videowipe-env\Scripts\activate
git clone https://github.com/KKenny0/videowipe.git
cd videowipe
pip install -e ".[onnx]"
```

Bản 0.11.1 chưa lên PyPI nên cài từ mã nguồn. Rồi dán đường dẫn `videowipe.exe` vào mục (khoá `wipe.cmd` trong `~/.ai-video-studio/config.json`); không lưu thì Studio tìm `videowipe` trong PATH. Route chỉ nhận đường dẫn tuyệt đối tới file chạy được (`.exe`/`.com` trên Windows), không kèm tham số, và chỉ lưu khi lệnh trả lời như videowipe (CLI 0.11.1 không có `--version`, probe rơi về `--help`).

### Định dạng `wipe_plan.json` đã đối chiếu (videowipe 0.11.1, `schema_version` 1–3)

```json
{ "kind": "wipe_plan", "schema_version": 3,
  "source": { "basename": "src.mp4", "sha256": "…", "width": 674, "height": 1198, "fps": 30, "frame_count": 872 },
  "tracks": [ { "id": "sub-1", "type": "subtitle", "label": "…", "action": "remove",
                "bbox": [67, 958, 606, 1077], "segments": [[0, 872]], "mask_key": "…", "confidence": 0.93 } ] }
```

| Trường | Đọc thế nào (`scripts/wipe_plan.mjs`) |
|---|---|
| `type` | `subtitle` / `watermark` + `logo` → Logo / `timestamp` / khác → Chữ khác |
| `action` | `remove` / `keep` / `protect` (protect hiện là Giữ; người dùng vẫn chọn Xoá được, giữ Giữ thì ghi lại là `protect`). Track không có trong lựa chọn là Giữ |
| `bbox` | điểm ảnh `[x1, y1, x2, y2]` gồm cả mép → `box` % khung |
| `segments` | `[[khung đầu, khung cuối)]` của MP4 đoạn clip → `t` giây nguồn |

Đọc phòng vệ: tên trường lỏng, giá trị ngoài khung bị kẹp hoặc bỏ kèm cảnh báo, tối đa 64 track. Plan không nhận ra (`kind` khác, schema lạ, thiếu `tracks` hay cỡ khung) → lỗi "Bản videowipe này chưa được hỗ trợ", không đoán. Khi ghi lại plan đã duyệt chỉ đổi `action`, giữ nguyên mọi trường khác (videowipe kiểm `sha256` nguồn).

### Job `wipe` (`scripts/wipe_job.mjs`, kind `wipe` của `scripts/queue.mjs`)

| Chế độ | Việc |
|---|---|
| `detect` | xuất đoạn in–out ra `.studio/wipe/<d>/src.mp4`, `videowipe clean src.mp4 --preview -o plan/` → `wipe_plan.json` + `.ok`; chưa tô nền |
| `trial` | ~3 s quanh playhead: plan gắn `sha256` video nguồn nên dò lại đoạn ngắn, ghép track với lựa chọn của cả clip theo IoU vùng, rồi tô nền; phát lặp bằng trình phát của `86_wipe.js` |
| `full` | ghi plan đã duyệt, `videowipe clean src.mp4 --plan … -o full-<a>/` → `clean.mp4` (đường dẫn lấy từ `benchmark.json.output_path`), rồi job nướng tách khung đúng số khung gốc vào `.studio/bake/<hash>/` |

- `clip.bake.wipe.vw = { d, a }` (hash đoạn nguồn + hash lựa chọn) vào hash nướng; clip không có `vw` giữ hash của `M271`. `engine/bake.js` đọc `full-<a>/clean.mp4` + `tpad` + `crop` để đủ số khung. `clip.bake.wipe.auto = { d, act }` nhớ lựa chọn trong timeline để mở lại vẫn thấy thẻ.
- Âm thanh không đụng tới (chuỗi nướng chỉ là khung hình).
- Lỗi giữa chừng: xoá thư mục tạm, clip giữ chuỗi gốc, lỗi của videowipe không thử lại. Huỷ: runner `killTree` cả cây; job nghe SIGTERM để giết con và dọn tạm; lần chạy sau dọn nốt `*.tmp-*`.
- Một videowipe một lúc trên cả máy (`M367`): mọi lời gọi giữ file khoá `$AVS_HOME/videowipe.lock` (`withLockFile` của `scripts/bake_job.mjs`, cùng cơ chế khoá theo hash của `M364`); bên đến sau báo "Chờ lượt videowipe khác" rồi chờ. Khoá của tiến trình đã chết được lấy lại.
- Log có `Falling back to ['CPUExecutionProvider']` (onnxruntime thiếu DLL CUDA / cuDNN, GPU âm thầm rơi về CPU): `proc` trả `{ cpu: true }`, Kênh tự động ghi vào ghi chú của video.
- Route `studio/routes/94_wipe.mjs`: `status`, `config`, `detect`, `trial`, `full`, `plan` (xem đầu file). Lần đầu chạy phải có xác nhận quyền chỉnh video (`.studio/wipe/consent.json`).

Giao diện `studio/features/94_wipe.js`, chèn vào mục Xoá chữ / logo qua `S.wipeAuto(c)`: chưa cài → hướng dẫn cài + ô dán đường dẫn (Lưu / Kiểm lại); đã cài → **Tự tìm chữ** → thẻ track (ảnh khung giữa đoạn + khung vùng, loại, thời gian, độ tin) với Xoá / Giữ / **Vùng tay** (đổi thành vùng `delogo` của `M271`) → **Thử 3 giây** → **Áp cho cả clip (n)**.

Test: `scripts/tests/s42_wipe_plan.test.mjs`, `scripts/tests/s42_wipe_route.test.mjs` dùng lệnh giả `scripts/tests/fixtures/fake_videowipe.mjs` (tự viết, chỉ theo hình dạng CLI / JSON ở trên; tô đen vùng Xoá bằng `drawbox`). Lệnh giả `.mjs` chỉ chạy bằng `node` khi `AVS_WIPE_FAKE=1` và file nằm trong `scripts/tests/fixtures/` (mã thật không chạy `.js` / `.mjs`). CI không chạy videowipe.

Cắt lại in/out sau khi Áp: `B.spec` thấy `wipe.vw.d` khác `vwRange` của đoạn hiện tại thì bỏ `vw` (trả `vwStale: true`), chỉ giữ vùng vẽ tay; LUT, phông xanh, ổn định vẫn nướng được, thẻ trở về chưa áp.

Giới hạn: Thử 3 giây dò lại đoạn ngắn nên track có thể lệch với lần dò cả clip (ghép theo IoU ≥ 0,3; track của đoạn thử không khớp track Xoá nào là Giữ). Chưa thử với videowipe thật trên máy này; hình dạng CLI / JSON lấy từ đọc mã bản 0.11.1.

## Áp cho mọi clip ở bước Dựng (`M276`, `M343`)

Ở bước Dựng, ô AI dựng giúp có việc tuỳ chọn "Xoá chữ / logo" (chạy đầu tiên). Xác nhận quyền như trên, chọn video để vẽ khung, vẽ tối đa 8 vùng, chọn chế độ (`delogo`, `soft`, làm mờ), Thử 3 giây. Bấm Làm: một bước hoàn tác gắn cùng `clip.bake.wipe` cho mọi clip có cùng width × height nguồn với video đã vẽ (giữ `vw` / `auto` sẵn có của clip), rồi nướng lần lượt qua job `bake`, có tiến độ và Huỷ. Clip khác khổ, ảnh tĩnh, clip khoá hay chưa đo được cỡ thì bỏ qua và báo trong câu "Áp cho N clip khổ W×H · bỏ qua …". Lõi `studio/features/95_wipeall.core.js`, giao diện `95_wipeall.js`, test `scripts/tests/s42_wipe_all.test.mjs`.

## Cắt sau khi xoá và lúc xuất (`M363`)

- Gắn kết quả thì ghi thêm đoạn đã nướng `clip.bake.n0` / `n1`. Tách hay cắt ngắn clip trong đoạn đó vẫn dùng chuỗi đã xoá (cả kết quả videowipe); đổi vùng, đổi chế độ hay nới ra ngoài đoạn thì phải xử lý lại. Clip nướng trước `M363` không có `n0` / `n1`: cắt xong phải xử lý lại như cũ.
- `scripts/render.mjs` gọi `ensureWiped` (`scripts/bake_job.mjs`) trước khi dựng khung, nên mọi luồng xuất đều qua: clip còn thiếu thì nướng ngay (không ghi `timeline.json`), không nướng được thì dừng với lỗi nêu clip. Ảnh tĩnh `--still` không kiểm.

## Kênh tự động xoá bằng videowipe (`M367`)

Mẫu của hồ sơ Kênh tự động (`scripts/autochan.mjs`) có `wipe.engine`: `ffmpeg` (mặc định, chế độ `soft` của tầng `M271`) hoặc `videowipe`. Ô chọn ở màn Đặt mẫu chỉ bật khi `/api/wipe/status` thấy lệnh (khoá `wipe.cmd` hoặc PATH), kèm một dòng nói chậm hơn.

- **Không tự dò**: dò tự động cho khung quá sát chữ và bỏ sót chữ trên video của kênh. Job `autorun` vẽ mặt nạ PNG (trắng = xoá, cỡ MP4 đã độn chẵn, vùng % làm tròn ra ngoài) từ các vùng có hiệu lực cả video rồi gọi `videowipe clean src.mp4 -m mask.png -o …` (`maskClean` của `scripts/wipe_job.mjs`). Kết quả ở `.studio/wipe/<d>/full-<maskKey>/clean.mp4` (`maskKey` = hash bộ vùng, khác mã lựa chọn track của `--plan`), `.studio/wipe/<d>/.ok` ghi đoạn để `checkSpec` nhận. Tự tìm chữ sau này trên cùng đoạn giữ lại kết quả theo mặt nạ.
- **Vùng chỉ N giây đầu** (`t0` / `t1`): videowipe nhận một mặt nạ cho cả video, nên các vùng này vẫn xoá bằng ffmpeg theo chế độ của mẫu, chạy trên MP4 đã sạch: `clip.bake.wipe = { mode, boxes: <vùng theo giây>, vw: { d, a } }`.
- Job nướng tách khung đúng số khung gốc (`tpad` + `crop=…:exact=1`: khung lẻ cỡ không mất hàng / cột); âm thanh không đụng tới.
- videowipe thiếu (kiểm trước khi tải) hoặc lỗi: video thành lỗi kèm lý do, không âm thầm đổi sang ffmpeg. Một lượt một lúc (khoá GPU ở trên). Huỷ việc: runner `killTree` cả cây; POSIX thì job nghe SIGTERM giết con và xoá tạm, Windows (`taskkill /f`) thì lần `autorun` sau dọn `.tmp-<pid>` của tiến trình đã chết trong dự án của video lỗi (`sweepDead`).
- Chạy thật 2026-12-08 (videowipe 0.11.1 GPU, đoạn 25 s 576x1024 30 fps): xem `docs/ROADMAP.md` mục `M367`.

Test `scripts/tests/s47_autochan_videowipe.test.mjs` (lệnh giả nhận `-m`, `FAKE_VW_CPU` in dòng rơi về CPU).
