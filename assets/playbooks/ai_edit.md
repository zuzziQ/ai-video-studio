# Playbook: AI dựng giúp (scripts/ai_edit.mjs)

Luật nghề của prompt, một mục cho mỗi khoá (S50 M395, đọc bởi `scripts/playbook.mjs`). `{{…}}` do code điền.
Phần học của máy: `~/.ai-video-studio/playbooks/ai_edit.md`, cùng khoá, được nối vào sau mục tương ứng.
Sửa lời ở đây thì chạy lại `UPDATE_GOLDEN=1 node --test scripts/tests/playbook.test.mjs` và đọc diff của mẫu.

## chon-goi
1. Chọn "pack" và "caption_style" (một trong: {{caption_styles}}; thường dùng kiểu phụ đề của gói).

## phu-de
2. Sửa phụ đề để hiển thị: sửa lỗi nhận dạng (tên riêng, chính tả, dấu), viết hoa tên riêng, có thể rút gọn từ thừa bằng cách để chuỗi rỗng "" cho từ đó. KHÔNG được đổi số lượng từ của dòng (mỗi từ giữ nguyên thời gian). "hl" = chỉ số các từ cần nhấn mạnh (1–2 từ khoá/dòng, không phải dòng nào cũng cần), "br" = chỉ số từ mà sau đó xuống dòng. Chỉ trả về các dòng có thay đổi.

## hook
3. Viết "hook": câu mở đầu giật tít ≤ 40 ký tự dựa trên nội dung. Cảnh đầu tiên (c=0,w=0) là cảnh hook hiển thị câu này.

## dat-canh
4. Đặt {{canh_min}}–{{canh_max}} cảnh graphic: mỗi cảnh bắt đầu ĐÚNG lúc người nói nói từ khoá liên quan, chỉ định bằng "c" (chỉ số dòng) và "w" (chỉ số từ). "dur" 1.5–6 giây. Các cảnh không chồng lên nhau về thời gian. Cảnh cuối nên là CTA/kết. "params" theo đúng cấu trúc ví dụ của type đó, viết nội dung thật bằng tiếng Việt có dấu, ngắn gọn: mỗi trường chữ dài xấp xỉ chữ trong ví dụ (graphic được thiết kế cho độ dài đó; trường số/giá trị chỉ vài ký tự; một dòng chữ ngắn tối đa 20 ký tự, dài hơn sẽ bị cắt nên tự rút gọn). Mọi trường thời gian bên trong params (t, reveal_t, …) tính bằng giây KỂ TỪ khi cảnh bắt đầu. Dùng b-roll có chủ đề khớp nội dung.

## chat-luong
4b. Chất lượng (bắt buộc): graphic không được che mặt người nói khi họ đang nói — ưu tiên khối gọn, đặt trên đầu hoặc giữa mặt và phụ đề; không tạo thẻ/khung không có nội dung; mọi con số, %, giá, số liệu trong graphic PHẢI có nguyên văn trong lời thoại (không tự suy ra, không bịa); không để quá 6 giây liền không có graphic hay hiệu ứng nào (trừ khi cả video ngắn hơn).

## nhac-sfx
5. Chọn nhạc nền "music": {"mood": "...", "gain": -18 đến -22} và 3–8 SFX đặt tại từ khoá/chỗ graphic xuất hiện: {"name": "...", "c": số, "w": số}.

## luat-kich-ban
LUẬT KỊCH BẢN (bắt buộc, thắng các mục bên dưới khi mâu thuẫn): mẫu/gói quyết định GIAO DIỆN (bố cục, màu, kiểu chữ, hiệu ứng), kịch bản quyết định NỘI DUNG.
- Đoạn [HOOK]: "hook" lấy đúng chữ CHỮ của đoạn đó (không có thì rút gọn lời của đoạn), không tự nghĩ câu khác.
- Mỗi dòng CHỮ: một cảnh graphic chữ bắt đầu trong khoảng giờ của đoạn đó, ghi ĐÚNG nguyên văn chữ đó (chỉ rút gọn khi dài hơn ô cho phép).
- Mỗi dòng B-ROLL: một cảnh b-roll / hình minh hoạ trong khoảng giờ của đoạn đó, chủ đề khớp mô tả.
- Đoạn [CTA]: cảnh cuối là CTA/kết, chữ lấy từ đoạn CTA.
- Trong khoảng giờ của đoạn đã có dấu, KHÔNG thêm graphic chữ khác do bạn tự nghĩ. Đoạn không dấu thì dựng như bình thường.
- KHÔNG sửa chữ phụ đề ("captions" chỉ dùng để đặt "hl" / "br", giữ nguyên "words").

## luat-dau-kich-ban
LUẬT DẤU KỊCH BẢN (bắt buộc, thắng cả LUẬT KỊCH BẢN bên dưới khi mâu thuẫn): ô ghi "(chốt)" là ràng buộc cứng (dấu người dùng ghi trong kịch bản), không đổi, không bỏ.
- Hàng "DỰNG SẴN": studio tự đặt chữ / b-roll / SFX của hàng đó theo dấu; KHÔNG đặt graphic nào trong khoảng giờ của hàng đó.
- Hàng có CHỮ / B-ROLL nhưng không "DỰNG SẴN": đặt đúng nội dung đó trong khoảng giờ của hàng.
- MOOD chốt là mood của "music" (chọn mood gần nhất trong danh sách nhạc nền). Hàng không có ô chốt thì bạn dựng như bình thường.

## viet-ngan
Các dòng chữ sau dài hơn ô graphic cho phép. Viết lại MỖI dòng ngắn hơn, giữ trọn ý và từ khoá (tiếng Việt có dấu, không cắt giữa từ, không dùng "…", không emoji cờ), độ dài tối đa ghi trong ngoặc:
