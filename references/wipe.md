# Xoá chữ / logo trên video của mình (S42)

Kế hoạch và ràng buộc: `docs/plans/S42-xoa-chu-cung.md`, quyết định `C54`. Chỉ dùng cho video bạn có quyền chỉnh (phụ đề in sẵn trước khi đặt phụ đề mới, logo cũ, giờ quay, thanh app quay màn hình). Không có chế độ hàng loạt hay bước tự lái.

## Tầng ffmpeg (`M271`, không cần cài thêm)

Thao tác nướng `wipe` của `engine/bake.js`, chạy chung job `bake` (`scripts/bake_job.mjs`) với phông xanh, LUT, HSL, curves, ổn định hình.

```json
"bake": { "wipe": { "mode": "delogo", "boxes": [ { "x": 73.6, "y": 4.9, "w": 19.5, "h": 4.8, "t0": 1.5, "t1": 4 } ] } }
```

| Trường | Ý nghĩa |
|---|---|
| `mode` | `delogo` (bộ lọc `delogo` của ffmpeg: lấp vùng từ điểm ảnh viền quanh) hoặc `blur` (`crop` + `boxblur` + `overlay`: chỉ che, vùng vẫn thấy mờ). Lạ → `delogo` |
| `boxes` | tối đa 8 vùng, `x y w h` theo % khung nguồn, kẹp trong khung |
| `t0` / `t1` | giây nguồn vùng có hiệu lực (tuỳ chọn, thiếu = cả đoạn clip). Đổi thành `enable='between(n,a,b)'` theo số khung của đầu vào (khung `n0` là 0); vùng nằm ngoài in–out bị bỏ |

- `wipe` chạy trước mọi thao tác khác (vùng tính theo khung gốc, trước khi ổn định hình phóng khung).
- Đổi % sang điểm ảnh chẵn, chừa ≥ 2 px mỗi mép để `delogo` có viền lấp. Job đọc cỡ khung từ JPEG đầu; thiếu cỡ thì báo lỗi, không đoán.
- Clip không có `wipe` giữ nguyên JSON của `ops` nên hash cũ không đổi (không cần nâng `V`).
- Engine chỉ đọc chuỗi nướng khi xong; trước đó xem trước là chuỗi gốc (logo còn hiện). Không có CSS gần đúng cho phần này.
- **Thử 3 giây**: `BakeCore.trialClip(clip, giây nguồn, 3)` cắt đoạn ~3 s quanh playhead, nằm trong in–out. Spec của đoạn con có hash riêng, gửi qua `POST /api/bake` như mọi spec (`checkSpec` tính lại hash từ `n0`, `n1`), kết quả ở `.studio/bake/<hash>/`.

Giao diện: `studio/features/86_wipe.js`, mục **Xoá chữ / logo** đầu phần Nâng cao của tab Màu ở Thuộc tính clip (panel `86_bake.js` gọi `Studio.bakeWipe(c)`). Lần đầu phải tích "Tôi có quyền chỉnh video này" (`localStorage` `avs.wipeOk`). Kéo trên ảnh khung gốc tại playhead để vẽ vùng; mỗi vùng có Từ đây / Đến đây / cả clip / bỏ. **Thử 3 giây** phát lặp kết quả trong panel (giữ "Giữ xem gốc" để so). **Áp cho cả clip** = `Studio.bake.run(idx)`.

Đo (chuỗi giả 1080x1920, hộp trắng 200x80 trên `testsrc2`): PSNR vùng logo so với bản sạch tăng từ 8,6 lên 28,6 dB với `delogo`; `blur` 9,3 dB (che, không xoá); 118 khung nướng ~0,4 s bằng ffmpeg, cả job ~1,3 s.

Giới hạn: `delogo` chỉ hợp với vùng nhỏ trên nền đơn giản. Phụ đề chạy theo thời gian, nhiều dòng hay nền động cần tầng phát hiện và tô nền của `M272` (videowipe, engine ngoài).
