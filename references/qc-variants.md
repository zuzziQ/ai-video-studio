# AI tự kiểm tra (QC) · Nhiều phiên bản (A/B)

Code: `scripts/ai_qc.mjs`, `scripts/variants.mjs`, `studio/routes/16_qc.mjs`, `studio/features/16_qc.js`.

## 1. AI tự kiểm tra — `scripts/ai_qc.mjs`
```bash
node scripts/ai_qc.mjs <dự án> [--fix [--only keys.json]] [--model sonnet] [--no-claude] [--no-audio] [--fresh]
```
Kết quả: `<dự án>/.studio/qc.json` + ảnh `.studio/qc/sheet.jpg` (tổng quan) và `.studio/qc/compare.jpg` (trước/sau, khi `--fix`). Tiến độ in dạng `@@ <0..1> <bước>`, lỗi in tiếng Việt ra stderr, mã thoát ≠ 0.

### Bước 1 — máy tự dò (không cần AI, ~5–10 giây cho clip 30 s)
Mở **một** Chrome headless, nạp engine, render ảnh tại: đầu/giữa/cuối mỗi graphic + mỗi 3 giây + 0,5/1/1,8 s (hook). Mỗi cảnh được bọc `data-qs="<chỉ số>"` (`display:contents`, không đổi bố cục), nên **hộp chữ và hộp phần tử đọc thẳng từ DOM** (toạ độ thiết kế 720×1280 / 1280×720), có trừ phần bị khung cha cắt (marquee, thẻ).

| Loại (`kind`) | Cách dò | Mức |
|---|---|---|
| `text_offcanvas` | hộp chữ ra ngoài khung > 6 px (bỏ qua hiệu ứng vào/ra: phải thấy ở giữa cảnh hoặc ≥ 2 ảnh) | cao |
| `text_unsafe` | chữ ngoài vùng an toàn của Studio (`safeOf`); tự sửa dời vào vùng an toàn (S13 M104) | thấp |
| `face_cover` | phần tử graphic phủ > 30 % **hộp mặt** khi đang nói. Hộp mặt = YuNet (`face_track.py`) chạy trên ảnh chỉ có lớp nền (không graphic, không phụ đề) | vừa/cao |
| `caption_overlap` | graphic phủ > 25 % dòng phụ đề | vừa |
| `readability` (`code: burnin`) | phụ đề mới chồng > 30 % chiều cao lên dải phụ đề cháy sẵn của video gốc (dò bằng `scripts/burnin.mjs`, lưu `.studio/burnin.json`). Không báo khi đã chọn Che dải chữ cũ / Tắt phụ đề mới (`timeline.burnin.mode`); chọn Dời thì đo vị trí phụ đề thật. Chọn cách xử lý ở thẻ Video nguồn, không tự sửa | cao |
| `empty_card` | (tĩnh, S13 M106) thẻ không chữ, không ảnh / b-roll / chat (`emptyCard`). Tự sửa: ẩn | vừa |
| `invented_number` | (tĩnh, S13 M106) số / % trên graphic (cả trường số kiểu `value`, `percent`, `score`) không có trong lời thoại (`inventedNumbers`, chung với AI dựng giúp). Tự sửa: ẩn khi graphic do máy tạo (`_ai`, `_auto`) và chưa bị chỉnh; graphic người dùng đặt chỉ đánh dấu | cao |
| `emoji_flag` | (tĩnh, S13 M111) chữ graphic có emoji cờ (🇯🇵 hiện thành "JP" trên Chrome Windows). Tự sửa: bỏ cờ khỏi chữ | vừa |
| `text_cut` | (S13 M111) chữ máy dựng kết bằng "…" (tĩnh), hoặc khối engine phải cắt "…" vì chữ không vừa (đo DOM). Chỉ báo: viết ngắn lại | vừa |
| `hook_missing` | 2 giây đầu không có chữ cao ≥ 2,8 % khung hoặc graphic lớn | cao |
| `overlap` | 2 cảnh cùng lớp (cùng nhóm track như timeline Studio) chồng > 0,25 s | vừa |
| `empty` | > 6 s không có sự kiện hình (graphic vào/ra, fx, zoom, chuyển cảnh) | vừa/cao |
| `dense` | > 3 graphic bật lên trong 4 s | thấp |
| `caption_long` | dòng phụ đề > 5 từ | thấp/vừa |
| `missing_media` | file trong timeline không có, engine báo tải hỏng, SFX/nhạc/b-roll id không có trong thư viện | cao |
| `loudness`, `true_peak` | trộn thử bằng `mix_audio.py --stems` → `ebur128` (chuẩn −14 LUFS, ≤ −1 dBTP) | vừa/thấp |
| `music_masking` | stem nhạc chỉ thấp hơn stem giọng < 8 dB ở > 20 % lúc nói | vừa/cao |
| `music_quiet` | trung vị lúc nói: stem nhạc thấp hơn stem giọng > 30 dB (nhạc gần như không nghe thấy). Tự sửa: tăng gain nhạc về khoảng −24 dB dưới giọng, tối đa +20 dB mỗi lần; nâng quá tay thì `music_masking` bắt lại (M63) | thấp |
| `silence` | bản trộn im (< −50 dBFS) > 1,2 s giữa video | thấp |
| `ad_policy`, `ad_claim`, `ad_originality` | chỉ khi `timeline.ads.on`: lời thoại và chữ trên màn hình theo chính sách quảng cáo Meta/TikTok, đối chiếu claim, điểm nguyên bản so với các phiên bản (`scripts/ad_gates.py`, xem `references/ad-gates.md`). Chỉ báo, không tự sửa | thấp/vừa/cao |

Nhóm element (`grp`, ≥ 2 phần đang hiện, S31 M223) là một đơn vị ở mọi bước tự sửa: issue của một phần dời / thu nhỏ cả nhóm quanh tâm hộp bao nhóm, cắt chồng lớp cắt cả nhóm ở cùng mốc, lệnh dời / đổi giờ / xoá của Claude áp cho cả nhóm; một phần người dùng đã chỉnh (`_orig`) giữ cả nhóm đứng yên. Các phần của một nhóm chồng nhau là thiết kế, không báo `overlap`; nhóm bật lên tính một lần ở `dense`.

### Bước 2 — Claude xem (tuỳ chọn)
`claude -p --allowedTools Read --add-dir .studio/qc/review` với ≤ 14 ảnh (hook, chỗ có lỗi, rải đều) + JSON tóm tắt timeline (cảnh `sN`, chữ trên màn hình, phụ đề `cN`, nhạc, lỗi máy đã dò). Claude chấm 0–10: hook, dễ đọc, chính tả (dấu tiếng Việt), đa dạng, nhịp, thương hiệu, và trả về vấn đề kèm **bản sửa trong bộ lệnh an toàn**:

`text {target,from,to}` (phụ đề phải giữ số từ) · `move {dx,dy}` · `resize {scale 0.5–1.5}` · `retime {t0,t1}` · `shorten {t1}` · `delete` (= ẩn, không xoá lớp nền) · `caption_style` (phải có trong engine) · `gain {what:"music", db −12…+6}` · `hook {text ≤ 7 từ}`.
Lệnh sai/thiếu đích bị bỏ (`proposed` giữ lại để xem). Kết quả được cache theo hash timeline (`.studio/qc/claude.json`): bấm “Áp dụng sửa” ngay sau “Kiểm tra” không gọi Claude lần nữa. Prompt/trả lời thô: `.studio/qc/claude_prompt.txt`, `claude_raw.txt`.

### Bước 3 — `--fix`
Studio dùng dạng **gợi ý**: “Kiểm tra” (hoặc “Kiểm tra & gợi ý sửa”) chỉ liệt kê vấn đề kèm gợi ý sửa (máy: theo loại lỗi; Claude: theo lệnh sửa đã kiểm), mỗi gợi ý một ô tick (mặc định tick lỗi nặng + vừa). “Áp dụng N gợi ý đã chọn” gửi `POST /api/qc/run {fix:true, only:[id…]}`; id là `qcKey` = `nguồn|loại|đối tượng|thời điểm`, ổn định giữa lượt kiểm tra và lượt sửa vì timeline chưa đổi (Claude lấy từ cache). Route ghi id ra `.studio/qc_only.json` rồi chạy `--fix --only`: chỉ những vấn đề đó được sửa (vòng xếp chỗ lần 2 cũng chỉ đụng đối tượng đã chọn). Không có `--only` (CLI, ô “AI kiểm tra & sửa trước khi xuất”) thì sửa mọi thứ sửa được như cũ. Sau một lượt sửa, hộp kết quả không cho chọn tiếp (id cũ không còn khớp timeline mới): bấm “Kiểm tra lại”. `--only` chỉ chạy khi `qc.json` là một lượt kiểm tra (không phải lượt sửa) có cùng hash timeline, khác thì báo “Timeline đã đổi…”; `--only` không phải mảng chuỗi → thoát mã 2 (không bao giờ thành “sửa tất cả”). Lượt sửa chỉ gọi Claude nếu lượt kiểm tra đã dùng Claude. File chọn là `.studio/qc_only_<thời điểm>.json`, chỉ ghi khi job đã bắt đầu, xoá khi xong.

“Phát sinh sau khi sửa” (`new: true`, đếm ở `counts.new`): vấn đề lần kiểm tra lại mới thấy, do chính lần sửa tạo ra (dời chữ thì đè lên thứ khác). Tóm tắt ghi “Ban đầu N vấn đề · đã sửa X · Y phát sinh”, không cộng dồn thành tổng tăng lên. Vấn đề có khoảng (`empty` t…t1) chồng khoảng với vấn đề cũ là cùng một vấn đề (thêm hook ở 0 s chỉ dời điểm bắt đầu đoạn trống).

1. Sao lưu `.studio/qc_backup.json` (+ bản có giờ trong `.studio/qc/`). Hoàn tác: `POST /api/qc/undo` hoặc nút **Hoàn tác sửa**.
2. Áp lệnh Claude (trừ `move/resize` lên cảnh mà máy cũng phải xếp chỗ — bộ xếp chỗ đo thật nên được ưu tiên).
3. Sửa tự động:
   - **Xếp chỗ** (chữ tràn, chữ ngoài vùng an toàn, che mặt, đè phụ đề): tìm dời/thu nhỏ ít nhất để hộp nằm trong khung, tránh hộp mặt lúc nói, dòng phụ đề và logo/badge của lớp nền (luôn né cả mặt lẫn phụ đề). Có tham số `size` thì đổi cỡ chữ (không dưới 30 px), còn lại dùng keyframe hằng `kf:[{t, x, y, scale, ease:"hold"}]` (engine `sceneFx`, chạy với mọi module). Cảnh đã có keyframe riêng (S13 M106) được dời **cả đường đi**: mọi khoá dời cùng một khoảng, giữ hình dạng đường; thu nhỏ quanh tâm mặc định của engine. Chữ quá dài không thu nổi → **dàn lại thành chữ 2 dòng** (cảnh `text`), ẩn cảnh cũ. Thẻ lớn ngắn (≤ 3,6 s) che mặt mà không còn chỗ giữa mặt và phụ đề → đặt lên vùng phụ đề và ẩn phụ đề lúc thẻ hiện.
   - Thẻ trống → ẩn. Số không có trong lời thoại → ẩn graphic do máy tạo, đánh dấu graphic người dùng. Emoji cờ → bỏ khỏi chữ (S13 M106, M111).
   - Hook thiếu → chữ hook (tiêu đề / câu đầu) ở chỗ trống trên/dưới mặt + `punch`.
   - Đoạn trống → chữ từ khoá (từ phụ đề trong đoạn) + `punch`, thêm nhiều chữ nhấn cho tới khi không còn đoạn > 6 s (đoạn không có lời thì thêm nhịp zoom); lấp luôn khoảng trống mới hở ra do ẩn thẻ; bỏ qua nếu Claude đã dời một graphic vào đó.
   - Chính tả phụ đề (S13 M106): lệnh `text` của Claude lên phụ đề đi qua cổng sửa lời thoại của M90 (`captionEdit`: `txCheckEdit` + `TranscriptCore.planEdit`; tìm ở mọi khối khi Claude ghi sai khối; đổi ≤ 3 từ; **không bao giờ đổi con số**). Lỗi chính tả Claude báo mà không có bản sửa qua cổng thì gọi trợ lý `transcript` (`references/assist.md`) và chỉ nhận đề xuất ở đúng chỗ bị báo (`spellFromTranscript`). Số nghe nhầm (vd "15 đến 3 phút") cần Nghe lại bằng AI (M95), QC không tự đổi.
   - Chồng lớp → cắt ngắn cảnh trước (hoặc ẩn cảnh ngắn hơn). Thiếu file → ẩn cảnh / bỏ SFX. Nhạc át giọng → hạ `gain` nhạc. Phụ đề dài → tách ≤ 4 từ theo mốc từng từ.
4. Kiểm tra lại (tối đa 3 vòng xếp chỗ). Một lỗi máy chỉ được tính **đã sửa** khi lần kiểm tra lại không còn thấy.
5. Mọi phần tử bị đổi có `_qc: true`. Ghi `timeline.json`, phụ đề, và một bản trong `.studio/history/`.

### `qc.json`
```json
{"score": 93, "before": 32, "after": 93, "counts": {"total": 17, "initial": 17, "fixed": 16, "new": 0, "high": 0}, "selected": 16,
 "claude": {"used": true, "scores": {"hook": 4, "spelling": 3, …}, "summary": "…"},
 "audio": {"lufs": -14.3, "true_peak": -4, "music_vs_voice_db": -41.5, "masked_pct": 0},
 "issues": [{"t": 0.5, "kind": "spelling", "kind_vi": "Chính tả", "severity": "high", "msg": "…", "fixed": true, "src": "claude", "fix": {"op": "text", …}}],
 "applied": […], "compare": [{"t", "kind", "before", "after"}], "sheet": ".studio/qc/sheet.jpg", "stills": […], "backup": ".studio/qc_backup.json"}
```
Điểm = 100 − lỗi máy chưa sửa (cao 15, vừa 7, thấp 3; mỗi loại tính tối đa 2 lần) − nhận xét Claude chưa sửa (cao 8, vừa 4, thấp 1,5; tối đa 30; bỏ nhận xét trùng thời điểm với lỗi máy). Claude chấm dao động khoảng ±5 điểm giữa các lượt trên cùng timeline.

## 1b. QC nhanh — `scripts/qc_quick.mjs` (S13 M105)
```bash
node scripts/qc_quick.mjs <dự án | timeline.json> [--times 1.2,5,9.4] [--fix]
```
Bản rút gọn của bước 1 để chạy ngay sau AI dựng: **không gọi Claude, không trộn âm thanh**. Một Chrome headless render các khung mẫu của QC (`domPass`), chỉ giữ các loại sửa được bằng bộ giải (`QUICK`): `face_cover`, `caption_overlap`, `text_unsafe`, `text_offcanvas`, `empty`, `empty_card`, `invented_number`, `emoji_flag`. Ba khung ở `--times` (mặc định `pickTimes`: đầu / giữa / cuối các graphic AI, lúc graphic đã hiện hẳn; thiếu thì 20/50/80 % video) được giữ làm 3 ảnh cho hộp "Đã dựng xong".
- `--fix`: bộ giải của QC (`applyDeterministic`, ≤ 3 vòng đo lại) dời / thu nhỏ / ẩn / lấp khoảng trống, ghi `timeline.json` (có bản lịch sử). Cảnh người dùng đã chỉnh (`_orig`) được để nguyên, lỗi đó còn trong danh sách.
- Kết quả `.studio/qc_quick.json` `{issues, stills, before, fixed, ms, hash}`, ảnh ở `.studio/qc_quick/`. `GET /api/qc/quick` thêm `stale` khi timeline đã đổi.
- Studio: tự chạy khi hộp "Đã dựng xong" mở (`M304`) và khi bấm "Render thử 3 khung" ở panel AI dựng; "Sửa ngay" = `POST /api/qc/quick {fix: true}` rồi tải lại, một bước ⌘Z. QC đầy đủ (bước 1–3, có Claude, âm thanh) vẫn chờ bấm ở bước Kiểm tra.
- Đo trên bản sao `sample/clip-mau` (31,6 s): kiểm tra 7,9 s; 4 graphic gói Review ở toạ độ mặc định → 4 lỗi, "Sửa ngay" 27 s, kiểm lại 0; bản có 4 graphic giả (thẻ trống, "13%" không nói, chữ có keyframe chạy qua mặt, 21 s không graphic) → 7 lỗi, "Sửa ngay" 17,9 s, còn 0.

## 2. Nhiều phiên bản — `scripts/variants.mjs`
```bash
node scripts/variants.mjs <dự án> --n 3 [--kind hook|style|both] [--export] [--quality 720|1080] [--no-claude]
```
- **hook**: Claude viết N hook (≤ 7 từ, mỗi cái một góc: câu hỏi, con số/tuyên bố, nỗi đau/lợi ích…), mỗi bản một kiểu chữ/hiệu ứng/SFX khác (vàng pop · mực lật chữ · phát sáng zoom…). Hook cũ trong 2,2 s đầu bị thay. Khi lời thoại có một câu mạnh, trọn ý, sau giây 5, 1,5–5 s và nằm trọn trong một clip → tối đa một bản có **teaser (cold open)**: chèn đoạn đó lên đầu, cắt flash về đầu video, mọi thứ dời theo (clip, phụ đề, cảnh, SFX, nhạc).
- **style**: gói khác (theo thứ tự share, neon, luxury, kinetic, glow…), dựng bằng `recipe` của gói (như “Dựng tự động theo gói”), bỏ graphic AI/recipe của gói cũ, giữ chữ/b-roll người dùng thêm.
- **both**: hook i + gói i.
- Mỗi bản là **một dự án đầy đủ** `<dự án>_v1…_vN` (nhân bản bằng `scripts/project_clone.mjs`: clone APFS trên macOS, nơi khác liên kết cứng khung + video nguồn — xem mục “Dự án anh em và liên kết cứng”), `timeline._variant = {base, i, kind, hook, pack}`. Chạy lại sẽ ghi đè các thư mục `_vN` của chính dự án đó (thư mục trùng tên khác thì đặt `_vN_2`).
- Ảnh hook `.studio/hook.jpg` (t = 1,2 s) cho mỗi bản và bản gốc; `--export` xuất `out/<tên>.mp4` (mix_audio + render như nút Xuất).
- `<dự án>/variants.json`: `{base, kind, base_hook, base_still, base_video, variants:[{dir, name, hook, pack, desc, teaser?, still, video?}]}`.

### Dự án anh em và liên kết cứng (M54)
- `cloneProject(src, dst, {skip})` trong `scripts/project_clone.mjs`. macOS: `cp -cR` (clone APFS, không tốn dung lượng). Windows/Linux (hoặc APFS lỗi): đi cây thư mục, **liên kết cứng** (`fs.linkSync`) file coi là chỉ đọc, **chép thật** mọi file còn lại.
- Chỉ đọc (`isShared`): `work/frames/**`, `media/<tên>_frames/**` (cả `audio.m4a`), video nguồn `.mp4 .mov .m4v .webm .mkv` nằm ngay trong `media/` hoặc `work/` (vd. `work/aroll.mp4`). Chép thật: `timeline.json`, `.studio/**`, ảnh, `work/*.json`, `work/mix.wav`… `out/`, `variants.json`, `.studio/history`, `.studio/qc*` không chép.
- Đường lùi: liên kết lỗi vì ổ/FS (`EXDEV` khác ổ đĩa, `EPERM`, `ENOTSUP`…) → chép thật phần còn lại của lần đó; lỗi theo file (`EMLINK`: NTFS tối đa 1023 liên kết mỗi file, tức ~1000 bản anh em) → chỉ chép file đó. `AVS_VARIANT_LINK=0` tắt liên kết (chép đủ như trước). Mỗi bản in một dòng `[variants] <tên>: liên kết N file (… MB), chép M file (… MB)`.
- Đo trên Windows NTFS (sample 31 s, khung 1080×1920, 872 JPEG ≈ 103 MB): chép đủ ~105 MB và ~0,7 s mỗi bản; liên kết cứng ~0,1 MB chép thật và ~0,2–0,3 s mỗi bản.
- **Quy tắc:** file được liên kết dùng chung dữ liệu với bản gốc và các bản anh em khác. **Không ghi đè tại chỗ** (mở để ghi, `ffmpeg -y` vào tên cũ, `createWriteStream` lên file có sẵn): sẽ sửa luôn bản gốc. Muốn thay: xoá file (hoặc cả thư mục `_frames`) rồi tạo mới, hoặc ghi file tạm rồi `rename`. Đã áp: tải media trùng tên lên Studio (`studio/server.mjs` `upload`) xoá file và thư mục `_frames` cũ trước khi ghi; `new_project.mjs` xoá `work/aroll.mp4` trước khi `cut.py` ghi lại, và đã xoá khung cũ trước khi trích lại. Viết tính năng mới ghi vào `work/frames`, `media/*_frames` hay video nguồn thì theo đúng quy tắc này.
- Xoá bản anh em (`rm -r`, xoá trong Studio) chỉ gỡ liên kết, bản gốc còn nguyên; xoá bản gốc cũng không làm hỏng bản anh em. Dung lượng chỉ được giải phóng khi xoá hết mọi bản dùng chung file đó.

## 3. Studio
- Panel **Kiểm tra** (`wf-qc`, bước ④) có 2 thẻ (`16_qc.js` chèn bằng MutationObserver vào panel có `[data-ai="open"]`): **Kiểm tra chất lượng** (Kiểm tra · Kiểm tra & gợi ý sửa · Kết quả; bỏ tick “Nhờ Claude” để chỉ dùng máy) và **Nhiều phiên bản (A/B)** (chọn kiểu, tick xuất 720p, **Tạo 3 phiên bản**, **So sánh**).
- Hộp kết quả: điểm trước → sau, nhận xét + điểm từng mục của Claude, danh sách lỗi (bấm = tua tới) kèm gợi ý sửa có ô tick, ảnh trước/sau, **Áp dụng N gợi ý đã chọn**, **Hoàn tác sửa**, **Kiểm tra lại**.
- Hộp **Xuất**: ô “AI kiểm tra & sửa trước khi xuất” → chạy `--fix` (có Claude), tải lại dự án rồi xuất với đúng lựa chọn cũ; hộp “Xuất xong” có thẻ điểm QC.
- Hộp **So sánh phiên bản**: các cột Gốc + v1…vN, video (hoặc ảnh hook), hook, mô tả, **Mở** (đổi dự án đang mở), **Phát cùng lúc**.

| API | Việc |
|---|---|
| `POST /api/qc/run {fix, claude, model, fresh}` | job `qc` |
| `GET /api/qc` | `qc.json` + `can_undo` |
| `POST /api/qc/undo` | khôi phục bản trước khi sửa |
| `POST /api/qc/quick {times, fix}`, `GET /api/qc/quick` | job `qc_quick` (mục 1b) / kết quả gần nhất + `stale` |
| `POST /api/variants/run {n, kind, export, quality}` | job `variants` |
| `GET /api/variants` | `variants.json` (của dự án gốc nếu đang mở một bản) |
| `GET /api/variants/file?dir=&f=` | ảnh/video trong thư mục phiên bản đã liệt kê |
| `POST /api/variants/open {dir}` | mở một phiên bản (chỉ thư mục có trong `variants.json`) |

## 4. Bảng điểm chất lượng — `scripts/scorecard.mjs` (S50 M392)

`node scripts/scorecard.mjs <dự án> [--json] [--write] [--no-cut]`. Chỉ gom kết quả các bước kiểm đang có; không dựng, không sửa, không gọi AI. Không có `--write` thì không ghi gì vào dự án; có thì thêm vào `.studio/scorecard.json` (giữ 50 lần gần nhất).

| Khâu | Lấy từ | Trạng thái |
|---|---|---|
| Chọn take | `.studio/takes_plan.json`, hoặc `.studio/merge/plan.json` (Dựng theo kịch bản) | đoạn / câu thiếu take hoặc khớp yếu = cần xem |
| Cắt ghép | đo trực tiếp bằng `cut_check.mjs` | có lỗi = cần xem; không đo được file tiếng = chưa có |
| AI dựng (hình) | `.studio/qc_quick.json` | còn lỗi mức cao = không đạt |
| QC đầy đủ | `.studio/qc.json` + cổng xuất | chặn xuất / lỗi mức cao = không đạt; Claude chưa chấm = cần xem |
| Sửa tay sau AI | `.studio/ai_result.json` so với `timeline.json` | chỉ là số đo |

Kết quả QC của bản dựng cũ (hash khác) ghi "kết quả cũ". "Chưa có" và "kết quả cũ" không được tính là đạt. Chưa có ngưỡng điểm chung (S50 M393).

## 5. Bộ dự án mẫu — `scripts/benchset.mjs` (S50 M393)

`node scripts/benchset.mjs <bộ.json> [--save] [--no-cut] [--json]`, với `bộ.json` là `{"cases":[{"name":"…","dir":"<thư mục dự án>"}]}`. Đặt file ngoài repo (nó trỏ vào video thật). Lần đầu chạy `--save` để lưu mốc (`<bộ>.baseline.json`); sau mỗi thay đổi, dựng lại các dự án mẫu rồi chạy không `--save`. Mã thoát 1 = có ca kém đi: trạng thái khâu xấu hơn, số lỗi hoặc số chỗ sửa tăng, điểm QC giảm, mất số đo so với mốc, ca lỗi hoặc ca bị rút khỏi bộ. Công cụ không dựng lại video.

## Giới hạn
- Hộp mặt chỉ có khi YuNet thấy mặt trên lớp nền; người quay lưng / mặt quá nhỏ (< 3 % khung) thì không kiểm tra che mặt.
- Xếp chỗ dùng hộp đo ở các thời điểm lấy mẫu; hiệu ứng bay dài hơn 0,6 s có thể vẫn chạm mép lúc đang bay vào.
- Claude chỉ thấy ≤ 14 ảnh tĩnh: không nghe tiếng, không thấy chuyển động. Lỗi nhận giọng trong phụ đề chỉ sửa khi Claude chắc và giữ nguyên số từ.
- `delete` của Claude là **ẩn** cảnh (`hidden`), hoàn tác được. Lỗi `dense`, `silence`, `text_cut`, `readability` (phụ đề cháy sẵn: chọn cách xử lý ở thẻ Video nguồn) chỉ báo, không tự sửa.
- Teaser chỉ khi đoạn nằm trọn trong một clip (không vắt qua chỗ cắt); dự án nhiều clip phức tạp có thể không có teaser.

## 6. Cổng của từng khâu — `scripts/stage_gates.mjs` (S50 M394)

| Khâu | Trượt khi | Làm lại một lần | Vẫn trượt thì |
|---|---|---|---|
| Đọc kịch bản | dấu chưa hiểu; ngoặc `[tên: …]` bị tính là lời nói; 2 dấu MOOD / A-ROLL trong một đoạn; đoạn chưa thấy trong lời nói | không (đọc theo luật, đọc lại ra y hệt) | báo ở thẻ Kịch bản và ghi chú Tự lái, người dùng sửa chữ |
| Chọn take | đoạn chưa có take / câu chưa có lời; take khớp dưới 60% (tạm, chờ số đo M393) hoặc lời khác kịch bản mà chưa tự chọn tay | không | Studio dừng, hỏi trước khi áp / dựng |
| AI dựng | dấu của kịch bản chưa dựng được | tải cảnh B-roll lỗi thử lại; không có bảng dựng thì hỏi Claude lại một lần, giữ bản ít thiếu hơn | thẻ bản dựng liệt kê dấu và lý do trước khi áp |

## 7. Vòng nâng cấp playbook — `scripts/playbook_upgrade.mjs` (S50 M397)

Claude đọc chỉnh sửa đã học (`styles.json`, kể cả tín hiệu cắt ghép M396) và lỗi QC còn mở, đề xuất sửa **phần học** `~/.ai-video-studio/playbooks/<khâu>.md`. Bản gốc trong repo và các mục `luat-*` không sửa được. Không bước nào tự áp dụng; chỉ chủ repo chạy `apply`.

1. Trước khi đổi: `node scripts/benchset.mjs <bộ.json> --save` (mốc của bản đang dùng, ít nhất 3 ca có số đo).
2. `node scripts/playbook_upgrade.mjs propose --set <bộ.json>`: ghi bản chờ duyệt (`playbooks/proposals/`) và bản thử (`playbooks/trial/`), in mã đề xuất. Xem lại: `show`.
3. Mở Studio với `AVS_PLAYBOOK_TRIAL=<thư mục trial>`, dựng lại từng dự án mẫu (AI dựng hoặc Tự lái), chạy QC. Xong thì mở Studio lại không có biến này.
4. `check <bộ.json>`, rồi `apply <bộ.json> --approve <mã>`. Cổng chạy lại lúc áp dụng và từ chối khi: không có bộ mẫu / mốc, dưới 3 ca có số đo, ca kém đi hoặc chưa có trong mốc, ca chưa dựng lại bằng đúng bản thử sau khi lưu mốc (`.studio/playbook_used.json`) hoặc chưa áp vào dự án, phần học đã đổi từ lúc đề xuất.
5. `rollback`: về bản trước lần áp dụng gần nhất (lịch sử ở `playbooks/history/`); phần học bị sửa tay sau đó thì dừng, không ghi đè.

Hiện chỉ có khâu `ai_edit` (M395); khâu khác thêm vào khi có `assets/playbooks/<khâu>.md` và ghi dấu `playbook_used.json`.
