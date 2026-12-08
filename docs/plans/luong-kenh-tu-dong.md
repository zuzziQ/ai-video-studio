# Luồng 3: Kênh tự động (tải video mới, đổi logo, đổi sub)

Trạng thái: chủ repo duyệt 2026-12-08. Mã `S47` trong `ROADMAP.md`: `M365` lõi + API (PR 1), `M366` màn hình (PR 2).

## Chủ repo đã chốt (2026-12-08)

- Ba luồng: Tự lái (đã ổn, giữ nguyên), làm theo quy trình (đã ổn, giữ nguyên), Kênh tự động (làm mới).
- Kênh đưa vào luồng này là kênh chủ repo có quyền lấy video.
- Chạy khi Studio đang mở. Xuất file rồi chờ duyệt, không tự đăng.
- Giảm tối đa tính năng, chỉ giữ phần quan trọng.

## Màn hình (một màn, không đi qua timeline)

1. **Hồ sơ kênh** (danh sách kênh đã lưu, giữ qua các lần mở Studio). Thêm kênh: link, ô "Tôi có quyền lấy video của kênh này" (bắt buộc), thương hiệu (lấy logo). Mỗi hồ sơ hiện: tên kênh, lần kiểm gần nhất, số video mới, nút gạt **Tự tải khi có video mới** (mặc định tắt), Kiểm ngay, Xoá hồ sơ.
2. **Đặt mẫu một lần** cho từng hồ sơ, trên khung của một video: vùng xoá chữ cũ, góc đặt logo, vị trí sub mới.
3. **Chờ duyệt**: danh sách video đã xuất, xem thử, nút Duyệt / Bỏ, "Mở trong Studio" khi cần sửa tay.

Không có: chọn gói style, b-roll, nhạc, graphic, outro, QC đầy đủ, đăng bài.

## Phát hiện video mới

Mọi hồ sơ đều được kiểm định kỳ khi Studio đang mở (mặc định 6 giờ một lần, kiểm luôn lúc mở Studio).

- Tự tải **bật**: video mới được tải rồi xử lý theo mẫu, ra thẳng Chờ duyệt. Chưa đặt mẫu thì chỉ tải và báo.
- Tự tải **tắt**: chỉ báo số video mới; tick video rồi bấm "Tải và xử lý".

## Dùng lại

| Việc | Có sẵn |
|---|---|
| Lưu kênh, quét, báo video mới, tải | `scripts/refs.mjs`, `scripts/refs_job.mjs` (`refscan`, `refdl`) |
| Tạo dự án + whisper | `scripts/new_project.mjs` |
| Xoá vùng | `clip.bake.wipe.boxes` (`references/wipe.md`) |
| Xuất, hàng đợi | `scripts/queue.mjs` |

Làm mới: loại job chạy chuỗi tải → tạo dự án → áp mẫu → xuất; một route và một feature theo hợp đồng `references/studio.md`.

## Quy tắc

- Kênh tự động tách khỏi Kênh tham khảo: video tham khảo vẫn chỉ để học (`M344`). Cần ghi quyết định này vào `ROADMAP.md`.
- Mỗi video chỉ xử lý một lần; lỗi thì dừng ở video đó và báo, không thử vòng.
- Lần đầu theo dõi chỉ lấy video mới từ lúc bật, không kéo cả kênh.
- Sửa `scripts/queue.mjs`: rủi ro High (`detect_changes` + reviewer độc lập).

## Lỗi thấy khi chạy thử, phải xử lý trong luồng này

- `delogo` để lại sọc dọc trên dải sub rộng: thử mặc định `soft`, so bằng khung xuất thật.
- Kiểu sub `review` tô từ đang đọc bằng màu chính của thương hiệu (xanh đậm) trên nền tối: không đọc được.
- Gắn logo góc phải đi qua lớp `photo` kiểu "Thẻ": mẫu phải tự sinh lớp này.
- Sub mặc định tắt khi video có chữ in sẵn: mẫu phải tự bật.
- Vùng xoá cố định theo kênh sẽ lệch nếu video đổi bố cục: người duyệt phải thấy được.

## Chia PR

1. Lõi: cấu hình kênh tự động + job chuỗi, test với yt-dlp giả.
2. Màn hình: thêm kênh, đặt mẫu, chờ duyệt.

Nghiệm thu: thêm một kênh thật, có video mới thì tự ra file xuất nằm ở Chờ duyệt, không bấm gì thêm.
