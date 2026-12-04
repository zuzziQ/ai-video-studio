# Cấu trúc repo

## Bản đồ

Mỗi thư mục cấp 1 đang theo dõi có một dòng. Dữ liệu người dùng (brand kit, key, phong cách đã tạo) nằm ngoài repo, ở `~/.ai-video-studio/`.

| Thư mục | Chứa | Thứ mới thuộc loại này đặt ở đây khi |
|---|---|---|
| `assets/` | Tài nguyên dựng video: SFX, nhạc nền, danh mục b-roll, logo, emoji, model nhận diện mặt (`assets/models/`). | Là file âm thanh, nhạc, ảnh, dữ liệu hay model dùng lúc dựng video, không phải mã. |
| `docs/` | Tài liệu dự án: `ROADMAP.md`, `FEATURES.md`, kế hoạch `plans/`, ảnh chụp `images/`, số đo `perf/`, lưu trữ `archive/`. | Là kế hoạch, tài liệu tính năng hoặc ảnh chụp cho người đọc. Hướng dẫn kỹ thuật từng phần đặt ở `references/`. |
| `engine/` | Engine dựng hình HTML → MP4: `engine.js`, gói phong cách trong `packs/` (gói người dùng ở `packs/user/`), khối hoạt ảnh HyperFrames trong `hf/`, bộ chuyển theo gói trong `explode/`. | Thêm gói phong cách, khối hoạt ảnh hay cách vẽ khung hình. Logic giao diện Studio không đặt ở đây. |
| `examples/` | Timeline JSON mẫu cho từng gói (`timeline.<gói>.json`), ảnh mẫu trong `media/`, file hàng loạt ví dụ trong `batch/`. | Là ví dụ để học cách dùng một gói hay tính năng. Không chứa dữ liệu thật của người dùng. |
| `references/` | Tài liệu kỹ thuật theo từng phần, ví dụ `studio.md`, `packs.md`, `pack-<gói>.md`. Thư mục `user/` chứa tài liệu gói do người dùng tạo. | Thêm hoặc đổi cách một phần hoạt động: viết hoặc cập nhật file tài liệu của phần đó. |
| `sample/` | Video gốc và dự án clip mẫu (`clip-mau/`) để xem thử Studio. | Chỉ để giữ video gốc và dự án mẫu của chủ repo. Không thêm dữ liệu người dùng vào đây. |
| `scripts/` | Script xử lý chạy ngoài giao diện: render, trộn âm thanh, nhận giọng, AI, b-roll, hàng loạt (`.mjs`, `.py`). Kèm `tests/` (test), `app/` (app Mac), `bench/` (đo hiệu năng). | Là logic xử lý chạy bằng Node hoặc Python. Test đặt vào `scripts/tests/`. |
| `studio/` | Giao diện editor và server: `index.html`, `studio.js`, `server.mjs`, `features/` (giao diện từng tính năng), `routes/` (API từng tính năng), `thumbs/` (ảnh nhỏ). | Thêm tính năng Studio theo cặp `routes/NN_x.mjs` và `features/NN_x.js` (xem `references/studio.md`). |
| `templates/` | Template dựng sẵn dạng JSON, ảnh xem trước trong `previews/`, mẫu người dùng lưu trong `user/`. | Thêm một mẫu dựng sẵn mới (JSON và ảnh xem trước). Mẫu người dùng tự lưu vào `user/`. |

Thư mục cấp 1 mới: thêm một dòng ở đây trong cùng PR. Không đặt file ở gốc hay vào thư mục tên mơ hồ (misc, old, tmp).
