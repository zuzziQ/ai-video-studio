# Cây module và tiến độ theo tính năng — AI Video Studio

> Loại: Trạng thái. Cập nhật 2026-11-25. Nguồn: [`ROADMAP.md`](ROADMAP.md) (mã `S`, `M`, `N`, `C`), kế hoạch ở `plans/`, mã trên nhánh mặc định. Commit đang chạy trên production: không áp dụng (app chạy trên máy người dùng, xem 1.4).

File này dành cho người theo dõi tiến độ (chủ dự án, quản lý): mỗi dòng là **một tính năng viết bằng lời người dùng**, xếp theo cây **Module > Phân hệ > Tính năng**, kèm bằng chứng (mã ROADMAP, issue, PR, code). Việc kỹ thuật và thứ tự làm vẫn ở `ROADMAP.md` (Milestone là đợt theo thời gian); bảng tổng quan theo module trên bảng theo dõi (Lark) sinh từ file này. Sửa file này trong cùng PR đổi trạng thái tính năng (luật P2 `CI-BUDGET.md`); sau khi merge chạy `python3 D:/ai/scripts/gh-modules.py <thư mục dự án> --apply` (luật I11 `ISSUE-PR-STANDARD.md`).

## 1. Cách đọc

### 1.1. Sáu bước trạng thái

| Bước | Nghĩa | % | Môi trường | Đọc từ đâu |
|---|---|---|---|---|
| `Chưa làm` | chưa có code nào cho tính năng | 0 | – | máy: không có PR nào trong cột Issue / PR đã merge |
| `Đang làm` | có một phần code hoặc PR đang mở; cột % ghi mức (mặc định 50, tối đa 80) | 50 | Máy dev | máy: PR đang mở, hoặc mục ROADMAP `[~]` |
| `Xong code` | mọi PR của tính năng đã vào nhánh mặc định | 90 | `main` | máy: PR đã merge |
| `Thử trên staging` | đã thử xong trên staging, chờ lên production. **Đây là "xong" khi báo cáo cho quản lý.** | 95 | Staging | **người tick** (tên người thử và ngày ở Ghi chú) |
| `Lên production` | commit của mọi PR đã nằm trong commit đang chạy trên production | 98 | Production | máy: commit merge là tổ tiên của commit prod |
| `Người dùng nghiệm thu` | người dùng thật xác nhận dùng được | 100 | Production | **người tick** (tên và ngày ở Ghi chú) |

Thang % (chủ hub chốt 2026-11-25): `Xong code` tính 90 % vì phần việc của đội làm đã xong; 10 % còn lại là thử, lên production và người dùng nghiệm thu, thường làm dồn cuối nên không kéo tiến độ xuống.

% của phân hệ là trung bình % các tính năng của nó; % của module là trung bình các tính năng trong module. Máy chỉ **báo lệch** (ghi `Xong code` mà còn PR mở, ghi `Lên production` mà commit chưa có trên prod), không tự sửa file. Dự án không có staging hay production (app chạy trên máy người dùng) ghi rõ ở đây bước nào thay cho hai bước đó.

### 1.2. Nhãn và issue

Mỗi module một nhãn `mod/<module>`, mỗi phân hệ một nhãn `sub/<phân-hệ>` (chữ thường không dấu, gạch nối; tên ở tiêu đề từng mục bên dưới). Nhãn `area/*` giữ nguyên cho vùng mã. Mỗi tính năng là một issue mang dấu `<!-- module:<Mã> -->` và hai nhãn đó; `gh-modules.py` tạo issue còn thiếu, đóng khi tới `Xong code`. Số issue tính năng ghi vào cột Issue / PR (script báo khi thiếu, không tự ghi); PR làm tính năng ghi `Fixes #<issue tính năng>` hoặc `Refs #`.

### 1.3. Quy ước cột

`Mã` = `<MODULE>-<PHÂN HỆ>-<số>` chữ hoa (ví dụ `BH-DH-01`), không đổi khi sửa tên. `Roadmap` = mã ở `ROADMAP.md`, bước của pha kế hoạch trong ngoặc nếu có (`S12 (3.7)`). `Issue / PR` = số `#N` trên repo, cách nhau dấu cách. `Bằng chứng` = module API, màn hình, file. `Phụ trách` = người làm tiếp. `Hạn` = `YYYY-MM-DD` khi chủ dự án đặt. Cột `%` để trống, trừ `Đang làm` (1–80).

### 1.4. Riêng AI Video Studio


**Quy ước trạng thái cho dự án chạy local (chủ duyệt).**

AI Video Studio chạy trên máy người dùng, không có staging hay production web. Tạm quy ước: mục ROADMAP `[x]` đã vào `main` là Xong code; chủ repo đã thử thật và xác nhận đạt thì Thử trên staging; `[~]` là Đang làm; `[ ]` là Chưa làm. Tính năng gộp nhiều mục lấy trạng thái thấp nhất của cả nhóm (có mục `[x]` lẫn mục chưa xong thì Đang làm). Bản nháp này chưa có tính năng nào ở Thử trên staging vì ROADMAP không ghi rõ chủ repo xác nhận đạt từng tính năng.

## 2. Dựng bằng AI · `mod/dung-bang-ai`

Người làm video thả video thô vào và để AI (Claude) dựng, tự lái, cắt clip dài và nhớ gu từng thương hiệu.

### 2.1. AI dựng và Tự lái · `sub/ai-dung`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| DA-ADL-01 | Bấm một nút "AI dựng" để Claude đặt graphic, b-roll, nhạc theo nội dung video, né mặt người và phụ đề, rồi tự kiểm nhanh 3 khung. Xong khi: bấm AI dựng trên video thật, bản dựng không che mặt, không đè phụ đề và hộp "Đã dựng xong" hiện 3 khung kiểm. | Xong code |  |  |  | M103, M104, M105, M107, M108, M109, M111 | #711 |  |  |
| DA-ADL-02 | Tự lái: thả video thô, nền tự dựng ra video hoàn chỉnh (phụ đề, graphic, nhạc, ảnh bìa, caption) mà không khoá màn hình, giữ bản dựng và lịch sử xuất. Xong khi: thả một video thô, làm việc khác, quay lại thấy video xong và bản dựng vẫn còn mở lại được. | Xong code |  |  |  | M118, M120, M121, M132, M183, M238 | #712 |  |  |
| DA-ADL-03 | Đọc link website hoặc sản phẩm và nhận kịch bản có sẵn làm đầu vào cho AI dựng. Xong khi: dán link hoặc kịch bản, AI dựng dùng đúng nội dung đó và báo rõ khi trang đọc về quá ít chữ. | Xong code |  |  |  | M122, M123 | #713 |  |  |
| DA-ADL-04 | AI dựng hỏi tài nguyên còn thiếu, giữ nhạc người dùng đã chỉnh và các bước rõ ràng, không tự động quá mức. Xong khi: dựng lại không bị thay nhạc đã chỉnh; thiếu logo hay ảnh thì AI hỏi, người mới đi hết hướng dẫn ra bản khởi đầu đạt QC. | Xong code |  |  |  | M181, M182, M201, M237 | #714 |  |  |
| DA-ADL-05 | Cắt video dài thành các clip hay theo hướng dẫn riêng cho Claude, và áp chỉnh sửa của một clip cho cả bộ. Xong khi: cắt video dài ra bộ clip, mở một clip không làm mất bộ, nút "Áp cho các clip còn lại" chạy đúng. | Xong code |  |  |  | M127, M128, M135 | #715 |  |  |

### 2.2. Hỏi Claude trên khung · `sub/hoi-claude`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| DA-HCT-01 | Hỏi Claude sửa element hoặc cả khung bằng câu thường, có chú thích vùng trên khung, xem trước khác biệt rồi nhận hoặc bỏ. Xong khi: khoanh vùng trên khung, gõ yêu cầu, thấy bản xem trước trước-sau và nhận hoặc bỏ được từng bước. | Xong code |  |  |  | M149, M152, M153, M154, M170, M171, M172, M173, M150, M159 | #716 |  |  |
| DA-HCT-02 | Lệnh ⌘K hiểu câu thường (ví dụ "làm phụ đề to hơn, màu vàng") và đổi thành lệnh Studio có xem trước. Xong khi: gõ một câu vào ⌘K, thấy lệnh được đề xuất và xem trước trước khi áp. | Chưa làm |  |  |  | M93 | #717 |  |  |
| DA-HCT-03 | Trợ lý chữ (viết giúp, ngắn hơn, giật tít hơn, thêm CTA) ngay ở panel Chữ. Xong khi: chọn một đoạn chữ, bấm trợ lý và nhận bản chữ mới thay được tại chỗ. | Xong code |  |  |  | M91, M92 | #718 |  |  |

### 2.3. Dựng theo kịch bản · `sub/kich-ban`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| DA-DKB-01 | Viết kịch bản có dấu chỉ dẫn (mood, nhạc, a-roll) hoặc file Excel/CSV có mốc giây, AI dựng theo đúng kịch bản. Xong khi: đưa kịch bản có dấu chỉ dẫn, bản dựng ra đúng nhạc, cảnh và nguồn theo từng đoạn. | Xong code |  |  |  | M193, M194, M195, M196, M197, M198, M200 | #719 |  |  |
| DA-DKB-02 | Kịch bản thành mẫu dựng sẵn trước khi quay, và Claude dựng mẫu riêng theo kịch bản. Xong khi: dán kịch bản, nhận mẫu dựng sẵn mở được trong Studio. | Xong code |  |  |  | M191 | #720 |  |  |
| DA-DKB-03 | Dựng theo kịch bản trên nhiều video quay gốc: thả nhiều video, ghép cảnh, phụ đề đúng chữ kịch bản, hình dưới voice off không còn là cảnh diễn viên đang nói. Xong khi: thả 16 video quay, dựng ra bản có phụ đề đúng chữ kịch bản, không lặp hình, clip đầu có phụ đề. | Xong code |  |  |  | M266, M267, M270, M274, M275, M277, M279, M280, M281, M282, M283 | #721 |  |  |
| DA-DKB-04 | Tự khớp âm voice off với tiếng clip quay tại chỗ, không phải chỉnh tay. Xong khi: nghe bản dựng thấy tông và độ vang voice off khớp tiếng quay. | Xong code |  |  |  | M278 | #722 |  |  |

### 2.4. Kênh tham khảo · `sub/kenh-tham-khao`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| DA-KTK-01 | Tìm kênh tương tự từ link kênh hoặc chủ đề và lưu kênh, video để tham khảo. Xong khi: nhập một link kênh, nhận danh sách kênh tương tự và lưu lại được. | Chưa làm |  |  |  | M284, M285 | #723 |  |  |
| DA-KTK-02 | Tải video từ kênh (YouTube, TikTok, Facebook, Instagram) về Kho chỉ để tham khảo. Xong khi: dán link kênh hoặc video, video về đúng thư mục tham khảo của thương hiệu. | Chưa làm |  |  |  | M287 | #724 |  |  |
| DA-KTK-03 | Học từ video mẫu (hook, nhịp cắt, style) và dựng lại theo mẫu. Xong khi: bấm Phân tích trên video đã lưu, nhận bản tóm tắt và dựng lại được theo mẫu. | Chưa làm |  |  |  | M286, M288 | #725 |  |  |

## 3. Phụ đề và giọng · `mod/phu-de-long-tieng`

Người làm video sửa lời thoại, tạo phụ đề, đọc lời bằng giọng máy và xử lý chữ cứng có sẵn trên video.

### 3.1. Lời thoại và phụ đề · `sub/loi-thoai`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| PDG-LTP-01 | Sửa lời thoại bằng chữ, không cần LLM, có chế độ sửa nhanh. Xong khi: mở panel Lời thoại, sửa chữ và phụ đề đổi theo. | Xong code |  |  |  | M89 | #726 |  |  |
| PDG-LTP-02 | AI soát lời thoại: chỉ chỗ nghi sai, nghe lại bằng AI và soát kỹ hai lớp. Xong khi: bấm Soát kỹ, nhận danh sách chỗ nghi và đề xuất sửa kèm nghe lại. | Xong code |  |  |  | M90, M95, M96 | #727 |  |  |
| PDG-LTP-03 | Xử lý video không lời và video có phụ đề cháy sẵn: không bịa phụ đề, không cắt mất cảnh. Xong khi: thả video không lời và video có chữ cháy sẵn, không bị bịa phụ đề hay mất cảnh. | Xong code |  |  |  | M110, M119 | #728 |  |  |
| PDG-LTP-04 | Kiểu phụ đề đặt tên theo dáng chữ, chia nhóm dễ chọn. Xong khi: mở danh sách kiểu phụ đề, thấy nhóm và tên dễ hiểu, áp lên dự án đúng hình. | Xong code |  |  |  | M240, M249 | #729 |  |  |

### 3.2. Giọng đọc và nhạc · `sub/giong-nhac`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| PDG-GDN-01 | Giọng đọc VieNeu chạy trên máy, có script cài cho Windows. Xong khi: cài xong, chọn giọng VieNeu và nghe được lời đọc trong dựng video. | Xong code |  |  |  | M27, M28 | #730 |  |  |
| PDG-GDN-02 | Thư viện nhạc 58 bài CC0 làm nguồn nhạc, và nhạc riêng của người dùng thay nhạc nền. Xong khi: chọn nhạc từ thư viện hoặc nhạc riêng, nhãn CC0 từng bài đã đối chiếu nguồn. | Đang làm |  |  |  | M29, M138 | #731 |  |  |
| PDG-GDN-03 | Xoá chữ hoặc logo cứng trên video của mình (vẽ vùng, tự dò bằng công cụ ngoài, bước Xoá phụ đề gốc khi dịch). Xong khi: vẽ vùng chữ cứng, xuất ra video sạch chữ; bước Xoá phụ đề gốc nằm trong hộp Dịch và lồng tiếng. | Đang làm |  |  |  | M271, M272, M273, M276 | #732 |  |  |

## 4. Chỉnh sửa trên khung và timeline · `mod/chinh-sua`

Người làm video chỉnh tay chữ, hình, hiệu ứng và timeline kiểu CapCut, Canva, Premiere.

### 4.1. Chỉnh trực tiếp trên khung · `sub/tren-khung`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| CST-CTT-01 | Bấm đúp để gõ chữ ngay trên khung, thanh nổi theo ngữ cảnh và phím tắt kiểu editor web. Xong khi: bấm đúp chữ, gõ ngay trên khung; copy, dán, nhân bản, xếp lớp bằng phím tắt. | Xong code |  |  |  | M139, M140, M141 | #733 |  |  |
| CST-CTT-02 | Bảng Lớp tại playhead và kéo mục từ thư viện thả vào khung. Xong khi: kéo một sticker hay hiệu ứng thả vào khung, đổi thứ tự lớp, ẩn hoặc khoá được. | Xong code |  |  |  | M142, M143, M169 | #734 |  |  |
| CST-CTT-03 | Hình khối cơ bản (chữ nhật, tròn, đường, mũi tên) chỉnh được bo góc, viền, bóng, gradient. Xong khi: thêm một hình khối, chỉnh bo góc, viền, bóng và gradient. | Xong code |  |  |  | M144, M242 | #735 |  |  |
| CST-CTT-04 | Chỉnh tay element đầy đủ: tay nắm cạnh, kéo mép preview, bảng Thuộc tính chia mục rõ. Xong khi: chọn element ở mép preview vẫn kéo được, chỉnh rộng cao riêng. | Xong code |  |  |  | M124, M230, M232, M160 | #736 |  |  |

### 4.2. Thuộc tính và núm · `sub/thuoc-tinh`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| CST-TTN-01 | Cột phải kiểu Adobe: Thuộc tính, Lớp, chi tiết mục thư viện, gọn và chạy đúng. Xong khi: chọn mục, cột phải đổi theo; các nút trong cột phải đều chạy. | Xong code |  |  |  | M137, M145, M146, M147, M174, M113 | #737 |  |  |
| CST-TTN-02 | Núm điều chỉnh: vài thanh trượt mức cao cho mỗi loại cảnh, gói, khối. Xong khi: chọn một cảnh, chỉnh bằng 2 đến 4 thanh trượt mà hình đổi đúng. | Xong code |  |  |  | M148 | #738 |  |  |

### 4.3. Timeline và dự án · `sub/timeline`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| CST-TDA-01 | Timeline gọn: dải tua 40 px, nhóm element thu thành một khối, kéo và cắt cả nhóm. Xong khi: thu và mở nhóm trên timeline, kéo hoặc cắt cả nhóm, nhóm không vỡ khi cắt hoặc dựng lại. | Xong code |  |  |  | M162, M216, M228, M229, M244, M245, M246, M247 | #739 |  |  |
| CST-TDA-02 | Mở nhiều dự án cùng lúc bằng tab, tự lưu khi ngừng thao tác. Xong khi: mở 2 dự án cùng lúc, đóng cửa sổ không mất chỉnh sửa. | Xong code |  |  |  | M129, M131, M184 | #740 |  |  |

### 4.4. Chuyển cảnh, hoạt ảnh, màu · `sub/hieu-ung`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| CST-CCH-01 | Chuyển cảnh v2 và hoạt ảnh Vào, Ra, Lặp cho clip, chữ, hình khối, sticker. Xong khi: chọn chuyển cảnh, chỉnh thời lượng và hướng; hoạt ảnh áp cho mọi loại mục. | Xong code |  |  |  | M202, M203, M204, M205 | #741 |  |  |
| CST-CCH-02 | Track Hiệu ứng và Điều chỉnh, màu (LUT, phơi sáng), chép dán thuộc tính và preset riêng. Xong khi: thêm track hiệu ứng, chỉnh LUT 0 đến 100, chép thuộc tính sang clip khác. | Xong code |  |  |  | M206, M208, M211 | #742 |  |  |
| CST-CCH-03 | Tốc độ cong, keyframe mở rộng và vạch nhịp trên track nhạc. Xong khi: đặt keyframe cho clip, mặt nạ, màu, âm lượng; clip bám vạch nhịp. | Xong code |  |  |  | M207, M209, M210 | #743 |  |  |
| CST-CCH-04 | Chroma key, LUT .cube, HSL, curves, ổn định hình nướng sẵn bằng ffmpeg. Xong khi: áp phông xanh hoặc LUT, xuất ra hình đúng. | Xong code |  |  |  | M212 | #744 |  |  |

## 5. Style, mẫu và thương hiệu · `mod/style-mau`

Người làm video chọn style, mẫu và element có sẵn, tạo style từ video khác, và giữ bản sắc từng thương hiệu.

### 5.1. Mẫu và element · `sub/mau-element`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| SMT-ME-01 | Mẫu dựng bằng element của kho, sửa được từng phần: mọi mẫu BĐS, review, bán hàng, khoá học, kinetic, tin tức chuyển sang dạng nhóm element. Xong khi: mở một mẫu, bấm một phần chỉ chọn phần đó, sửa chữ, ảnh, thời gian riêng. | Xong code |  |  |  | M216, M217, M218, M219, M220, M221, M222, M223, M224, M225, M226, M227 | #745 |  |  |
| SMT-ME-02 | Kho element rõ ràng: khối graphic tách khỏi hiệu ứng, sticker và icon chia danh mục, bộ chọn media có ảnh xem trước. Xong khi: mở tab Graphic ở chế độ Cơ bản, tìm sticker theo danh mục, chọn ảnh có hình nhỏ. | Xong code |  |  |  | M214, M236, M239, M241, M250, M264 | #746 |  |  |
| SMT-ME-03 | Element và mẫu không che mặt, không đè phụ đề. Xong khi: áp mẫu bất kỳ lên video có mặt người, graphic không che mặt hay phụ đề. | Xong code |  |  |  | M231 | #747 |  |  |
| SMT-ME-04 | Claude dựng element riêng và chép theo ảnh mẫu chính xác, rã thành nhóm element chuẩn. Xong khi: đưa ảnh mẫu, nhận element giống ảnh; còn lớp ngoài kho và FX phức tạp. | Đang làm |  |  |  | M199, M243, M248, M251, M252, M253, M254, M256, M258, M259 | #748 |  |  |

### 5.2. Thương hiệu và Kho · `sub/thuong-hieu`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| SMT-THK-01 | Kho dự án theo thương hiệu: mọi bước (Nguồn, Dựng, Xuất) đồng bộ thư mục, dọn file cũ có hỏi. Xong khi: tạo thương hiệu, thấy thư mục Kho; video nguồn và thành phẩm nằm đúng chỗ. | Xong code |  |  |  | M97, M98, M99, M100, M101, M102 | #749 |  |  |
| SMT-THK-02 | Mẫu riêng và gu của từng thương hiệu, Style Lab điền sẵn màu, font, logo. Xong khi: lưu mẫu cho thương hiệu, chọn thương hiệu thì Style Lab điền sẵn. | Xong code |  |  |  | M133, M134, M189, M190, M192 | #750 |  |  |
| SMT-THK-03 | Trang chủ dễ tìm dự án và bắt đầu video mới kiểu CapCut: lưới ảnh bìa, chọn hoặc tạo thương hiệu. Xong khi: mở trang chủ thấy dự án gần đây có ảnh bìa, tạo Video mới đi lần lượt Chuẩn bị, Nguồn, Dựng. | Xong code |  |  |  | M126, M136, M188, M234, M265 | #751 |  |  |
| SMT-THK-04 | Ảnh tải lên ở mọi chỗ (Media, chat Claude, chụp element, logo, ảnh sản phẩm, Điền bằng AI, b-roll / stock) lưu theo một quy ước thư mục của Kho. Xong khi: bảng hiện trạng và đề xuất được chủ repo duyệt, mọi chỗ tải lên ghi vào đúng thư mục mới | Chưa làm | | | | M215 | | | Chờ chủ repo duyệt đề xuất trước khi đổi chỗ lưu |

### 5.3. Style Lab · `sub/style-lab`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| SMT-SL-01 | Clone style từ một đoạn video, từ link, kèm ảnh sản phẩm. Xong khi: đưa link và khoảng giây, nhận style mới dùng được; tải link bằng yt-dlp mới. | Xong code |  |  |  | M255, M257 | #752 |  |  |

## 6. Xuất và kiểm chất lượng · `mod/xuat-qc`

Người làm video kiểm chất lượng bản dựng, xuất ra video hoặc dự án Adobe và không mất kết quả.

### 6.1. Xuất · `sub/xuat`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| XKC-XU-01 | Xuất tại máy nhiều khổ, kết quả xuất không mất, việc dài chạy nền có khay việc. Xong khi: xuất một dự án, kết quả mở lại được; xuất dài không chặn màn hình, theo dõi ở nút chuông. | Xong code |  |  |  | M100, M112, M185, M186, M187 | #753 |  |  |
| XKC-XU-02 | Xuất dự án sang After Effects và Premiere giữ layer. Xong khi: bấm nút trong hộp Xuất, mở gói bằng After Effects hoặc Premiere đúng layer. | Đang làm |  |  |  | M260, M261, M262 | #754 |  |  |

### 6.2. Kiểm chất lượng · `sub/qc`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| XKC-KCL-01 | QC tự soát bản dựng và tự sửa mạnh hơn: chữ không bị cắt, nhạc không quá nhỏ, ẩn thẻ trống. Xong khi: chạy QC, vấn đề hiện đúng chỗ và tự sửa được phần lớn. | Xong code |  |  |  | M62, M63, M94, M106 | #755 |  |  |
| XKC-KCL-02 | Chấm điểm từng bước 0 đến 100 ngay trên thanh bước, chỉ cảnh báo không chặn Xuất. Xong khi: rê chuột lên vòng điểm thấy mục chưa đạt và lý do. | Xong code |  |  |  | M114, M164 | #756 |  |  |

## 7. Quảng cáo và làm hàng loạt · `mod/quang-cao-hang-loat`

Người làm quảng cáo sinh nhiều bản creative khác nhau, kiểm chính sách nền tảng và học từ kết quả.

### 7.1. Cổng chính sách quảng cáo · `sub/chinh-sach`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| QCL-CCS-01 | Kiểm chính sách Meta, TikTok theo ngành và claim sản phẩm trong QC, chặn xuất khi vi phạm nặng. Xong khi: bật Kiểm tra quảng cáo, câu sai chính sách hiện cảnh báo và Xuất dừng lại hỏi. | Xong code |  |  |  | M11, M12, M13, M15, M16, M17 | #757 |  |  |
| QCL-CCS-02 | Chạy thử cổng trên ít nhất 3 video quảng cáo thật và chỉnh luật. Xong khi: chủ dự án chạy 3 video thật, ghi báo sai và sót, luật được chỉnh. | Chưa làm |  |  |  | M14 | #758 |  |  |
| QCL-CCS-03 | Product Brain: hồ sơ sản phẩm dùng chung (claim kèm bằng chứng, cụm từ cấm, FAQ), kịch bản có claim gate. Xong khi: tạo hồ sơ sản phẩm, kịch bản sinh ra không vượt claim đã duyệt. | Xong code |  |  |  | M18, M22 | #759 |  |  |

### 7.2. Biến thể và hàng loạt · `sub/bien-the`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| QCL-BHL-01 | Thư viện hook và ma trận biến thể: tổ hợp khán giả, góc, kết cấu, bố cục, thời lượng, mỗi bản khác nhau. Xong khi: sinh một lô biến thể, không hook nào trùng và cổng đa dạng nguồn báo khi thiếu video. | Xong code |  |  |  | M19, M20, M21, M54 | #760 |  |  |
| QCL-BHL-02 | Ước tính trước khi chạy lô lớn (số tổ hợp, giờ, dung lượng) và hàng đợi chịu được lô lớn. Xong khi: chạy một lô lớn, thấy ước tính trước và tạm dừng, tiếp tục, huỷ cả lô được. | Xong code |  |  |  | M23, M24, M34, M35, M55 | #761 |  |  |

### 7.3. Gói Ads Manager và học kết quả · `sub/ads-manager`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| QCL-GAM-01 | Xuất gói Ads Manager cho Meta, TikTok: tên file, bảng ads_mapping.csv, kiểm spec. Xong khi: xuất gói, mở bảng ads_mapping.csv có đủ cột và qua kiểm spec. | Xong code |  |  |  | M30 | #762 |  |  |
| QCL-GAM-02 | Nhập CSV kết quả quảng cáo, tính lift theo yếu tố và ưu tiên yếu tố thắng cho lô kế tiếp. Xong khi: nhập CSV, xem yếu tố thắng, lô tiếp theo ưu tiên yếu tố đó. | Xong code |  |  |  | M31, M32 | #763 |  |  |

## 8. Giao diện Studio · `mod/giao-dien`

Người dùng mới và cũ dễ làm quen, theo đúng luồng 5 bước, bố cục theo khổ video và có nền sáng hoặc tối.

### 8.1. Luồng 5 bước và người mới · `sub/luong-5-buoc`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| GDS-L5B-01 | Bố cục theo 5 bước, gộp chỗ trùng, hướng dẫn lần đầu mở và màn Kiểm tra máy cài giúp thư viện thiếu. Xong khi: mở lần đầu, đi hết hướng dẫn 3 bước; thiếu thư viện thì bấm cài, không gõ lệnh. | Xong code |  |  |  | M82, M83, M84, M115, M116, M117, M125, M156, M176 | #764 |  |  |
| GDS-L5B-02 | Thử giao diện với 2 đến 3 người chưa dùng Studio, đo thời gian tới video đầu. Xong khi: chủ dự án chạy bộ thử với 2 đến 3 người mới và ghi thời gian. | Chưa làm |  |  |  | M88 | #765 |  |  |

### 8.2. Chế độ và bố cục · `sub/che-do-bo-cuc`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| GDS-CDB-01 | Chế độ Cơ bản và Chuyên nghiệp tách rõ, thanh trái vừa màn hình, bớt chữ giải thích. Xong khi: đổi chế độ, thanh trái và cột phải đổi theo; không mục nào bị cắt. | Xong code |  |  |  | M151, M155, M235, M263, M130 | #766 |  |  |
| GDS-CDB-02 | Bố cục theo khổ video 9:16, 1:1, 16:9 và nghiệm thu nhiều cỡ màn hình. Xong khi: mở dự án từng khổ ở 1024, 1440, 1920 px, bố cục không vỡ. | Đang làm |  |  |  | M161, M163, M165, M166, M167, M168, M175 | #767 |  |  |

### 8.3. Nền sáng tối và design token · `sub/nen-token`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| GDS-NST-01 | Nền sáng và nền tối cho Studio, theo bộ token màu chung, có trang mẫu design system. Xong khi: chuyển nền sáng hoặc tối, không còn màu cứng; trang studio/ui.html hiện đủ mẫu. | Xong code |  |  |  | M81, M85, M86, M87, M177, M178, M179, M180 | #768 |  |  |

## 9. Hiệu năng, render và nền tảng · `mod/hieu-nang-nen`

Chủ máy muốn render nhanh, an toàn, chạy ổn trên máy và có thể đẩy việc nặng sang máy khác.

### 9.1. Render và hiệu năng · `sub/render`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| HNR-RHN-01 | Render nhanh hơn: worker theo nhân thật, mã hoá phần cứng, Chrome không chờ vsync, whisper dùng GPU. Xong khi: xuất cùng video, thời gian giảm so với lần đo 2026-11-13. | Xong code |  |  |  | M51, M52, M53, M56, M57, M213 | #769 |  |  |
| HNR-RHN-02 | Render bằng GPU (dò GPU lúc mở Chrome). Xong khi: chủ dự án xem khung GPU và SwiftShader rồi chốt chế độ mặc định. | Đang làm |  |  |  | M50 | #770 |  |  |
| HNR-RHN-03 | Profile hiệu năng (tiết kiệm đến tối đa), AI chọn profile, đo render lô song song. Xong khi: mở panel Hiệu năng, chọn profile hoặc để AI đề xuất, render lô theo profile. | Xong code |  |  |  | M64, M65, M66, M67, M68, M69 | #771 |  |  |

### 9.2. Render tập trung · `sub/render-tap-trung`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| HNR-RTT-01 | Máy trạm gửi dự án lên server và máy render nhận việc (gói dự án, server MVP, farm-agent, nút Gửi). Xong khi: bấm Gửi lên máy render, nhận lại video, chạy trên 2 đến 3 máy. | Chưa làm |  |  |  | M70, M71, M72, M73, M80 | #772 |  |  |
| HNR-RTT-02 | Tài khoản, phân quyền, hàng chờ công bằng, lưu trữ theo tài khoản, trang quản trị web. Xong khi: đăng nhập bằng vai trò, thấy hàng chờ và máy render trên trang quản trị. | Chưa làm |  |  |  | M74, M75, M76, M77, M78, M79 | #773 |  |  |

### 9.3. Bảo mật và nền tảng · `sub/nen-tang`

| Mã | Tính năng | Trạng thái | % | Phụ trách | Hạn | Roadmap | Issue / PR | Bằng chứng | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| HNR-BMN-01 | Bảo mật Studio chạy local: chặn mở đường dẫn bất kỳ, giới hạn upload, cảnh báo gói style ngoài, Telegram an toàn, mở Studio không cần khoá. Xong khi: gọi API với đường dẫn lạ bị chặn; mở localhost vào thẳng Studio. | Xong code |  |  |  | M33, M36, M37, M38, M58, M60, M233 | #774 |  |  |
| HNR-BMN-02 | Hàng đợi, lịch đăng và khoá file ổn định, test cho phần nền, sửa lỗi input sai trả đúng mã. Xong khi: chạy bộ test nền xanh; huỷ job trên Windows dừng được render. | Xong code |  |  |  | M39, M40, M41, M59, M157, M158, M61 | #775 |  |  |
| HNR-BMN-03 | Dựng repo riêng, nối hub, ghi công tác giả gốc và CI. Xong khi: repo có CI gate xanh, README ghi công tác giả gốc. | Xong code |  |  |  | M01, M02, M03, M04, M05, M06, M07, M08, M09 | #776 |  |  |
| HNR-BMN-04 | Giữ video mẫu nặng, chuyển Git LFS nếu repo vượt giới hạn. Xong khi: repo dưới 1 GB hoặc đã chuyển sang LFS. | Chưa làm |  |  |  | M10 | #777 |  |  |
| HNR-BMN-05 | Một lớp gọi AI dùng chung và chọn được Ollama cho việc chỉ có chữ (hook, kịch bản, caption); việc cần xem ảnh vẫn dùng Claude. Xong khi: đổi nhà cung cấp trong cấu hình, chạy thử với Ollama thật | Đang làm | 80 | | | M25, M26 | | `scripts/llm.mjs`, `references/llm.md` | Lớp chung (M25) xong; Ollama (M26) có code và test giả lập, chưa thử với Ollama thật |

## 10. Câu hỏi còn mở

1. Tính năng nào chủ repo đã tự thử và thấy đạt, để chuyển từ Xong code sang Thử trên staging (gợi ý: Dựng theo kịch bản trên 16 video ORDER 3056, Tự lái, xuất)?
2. Quy ước Thử trên staging cho app local có hợp lý không, hay muốn dùng nghĩa khác (ví dụ "đã dùng trên video thật của chủ")?
3. README còn nói về dịch, lồng tiếng, phụ đề song ngữ, bám mặt, tách nền, nhiều track âm thanh, gói đăng TikTok/YouTube/Facebook, agent Telegram, nhưng ROADMAP không có mục nào cho các việc này. Có thêm module Dịch/lồng tiếng và Đăng bài vào MODULES không?
4. Render tập trung (server, máy render) đang Chưa làm và chờ chốt C06 đến C12; có định làm không, hay đưa ra khỏi danh sách?
5. Các mục ROADMAP nhận trước từ dự án khác (Factory) về quảng cáo có gom chung một module Quảng cáo như bản nháp, hay tách riêng khỏi phần dựng video?
6. Có muốn tách Hiệu năng và Nền tảng (bảo mật, CI, repo) khỏi cây module người dùng nhìn thấy, vì đây là việc kỹ thuật?
