# S45 · Cắt ghép và tiếng tự đúng ở mọi dự án

Lập 2026-12-02 theo yêu cầu chủ repo: mỗi lần dựng lại phải nhắc các lỗi cắt dư (đuôi không lời), cắt sát làm cụt đầu / đuôi câu, mất voice, lời bị lặp. S41 (`M277`–`M283`, `M355` của PR #784) đã sửa cách tìm mép câu theo tiếng thật, nhưng chỉ trong đường Dựng theo kịch bản; các đường cắt khác vẫn cắt theo giờ chữ whisper ± một khoảng đệm cố định. QC chỉ có `silence`, `script_unspoken`, `loudness`, `overlap`, chưa kiểm mép cắt hay lời lặp. Đợt này là lát đầu phần "đo cắt ghép" của `M345` (S44, bộ dự án mẫu).

Bài học nền: dev-memory `ai-video-studio-089` (whisper ghi giờ sớm 0,26–0,7 s, phải đối chiếu năng lượng tiếng của chính file) và `ai-video-studio-097` (nới mép tới hết cụm nói liền, hai khúc liền nhau cùng file không được chồng giờ).

## Các đường cắt (rà 2026-12-02)

| Đường cắt | Chỗ quyết định mép | Trước S45 |
|---|---|---|
| Ghép cảnh quay | `93_mergetakes.core.js` `trimFor` / `trimOf` → `93_mergetakes.js` `build`, `insert` | chữ whisper −0,15 / +0,3 s |
| Dựng theo kịch bản | `93_scriptcut.core.js` `piecesOf`, `cutPieces` → `buildScript` | `piecesOf` theo tiếng thật; `cutPieces` (cắt của Claude) theo giờ thô |
| A-roll theo kịch bản | `scripts/script_takes.mjs` `takesToClips` → `24_aroll.js` `apply` | chữ whisper ± 0,15 s |
| Cắt lỗi nói, xoá chữ | `scripts/fillers.py` / `20_ai.js` `wordSpan` → `cutRanges`; Tự lái qua `scripts/ripple.mjs` | chữ ± 0,03–0,04 s |
| Cắt khoảng lặng | `scripts/cut.py` (Video mới, làm hàng loạt, Cắt clip) | chữ ± 0,06 s, gộp khe ≤ 0,12 s |
| Cắt clip | `scripts/highlights.mjs` `snap` | `silencedetect` ngưỡng cứng −35 dB |
| Xoá clip | `studio.js` `removeSel` → `deleteClip` | không nới |
| Rút độ dài biến thể | `scripts/variants.mjs` `trimTo` | cắt cứng ở mốc giây |

## Thiết kế

- Lõi thuần `studio/features/97_cutedges.core.js` (UMD, trình duyệt + Node): `voicedFromDb` / `envOf` giống hệt lõi kịch bản; `snapSpan` nới mép rơi giữa tiếng (lùi ≤ 0,3 s về đầu tiếng, tiến ≤ 0,6 s tới cuối tiếng, chừa 0,04 / 0,06 s), tiếng liền kề là chữ bị bỏ hoặc phía đó là phần cố ý cắt bỏ thì chỉ dời tới điểm trũng năng lượng (lấn phần đã bỏ ≤ 0,05 s), cắt đuôi / đầu không lời > 0,6 s còn 0,3 / 0,15 s, fade 0,03 s khi mép còn tiếng; `snapClips` áp lên track chính qua `trimClip` của `studio/clips.js` (phụ đề, cảnh, nhạc dời theo; mép nối liền nguồn không đụng; khúc chồng nguồn khúc trước thì vào ở mép ra của khúc trước); `snapVo` cho track Voice off (dời `t0` theo mép vào, không chồng khúc trước).
- Node `scripts/cut_edges.mjs`: đo tiếng (ffmpeg mono 8 kHz, RMS 10 ms; tái dùng cache `.studio/takes/` của Ghép cảnh, không có thì cache `.studio/cut_edges/`), `snapTimeline` chạy `clips.js` qua vm (`ripple.mjs` `clipsContext`), `voicedArgs` cho `cut.py --voiced`, `silencesOf` cho Cắt clip. CLI `node scripts/cut_edges.mjs <dự án> [--write]`; `AVS_CUT_NOCACHE=1` để đo dự án chỉ đọc.
- Trình duyệt: route `POST /api/cut/edges` (`studio/routes/97_cutedges.mjs`, chỉ file trong thư mục dự án), `Studio.cutEdges.snap()` (`97_cutedges.js`) gọi ngay sau mỗi thao tác cắt, cùng bước hoàn tác.
- Python: `scripts/cut_snap.py` (cùng luật) cho `cut.py`; `speed_curve.clip_graph` và track item của `mix_audio.py` đọc `afi` / `afo`.
- Bước kiểm cắt (`M353`): module `scripts/cut_check.mjs` thuần đọc timeline + phân tích, trả lỗi `cut_tight`, `tail_extra`, `voice_lost`, `dup_speech`, `vo_overlap`; `scripts/ai_qc.mjs` gọi (tệp nóng, một phiên sửa). Tự sửa bằng lõi trước, phần còn lại báo một dòng ở bước Dựng.

## Mục

- `M351` lõi + test. `M352` mọi đường cắt dùng lõi. Một PR (`area/voice`).
- `M353` kiểm cắt trong QC, tự chạy sau AI dựng / Tự lái / Dựng theo kịch bản và trước khi xuất; `M354` đo `ORDER 3056 test` trước / sau + test hồi quy từng loại lỗi. Một PR (`area/qc`, High vì `ai_qc.mjs`).

## Đo

`ORDER 3056 test` (chỉ đọc, `AVS_CUT_NOCACHE=1`), timeline 2026-11-25 (trước #784): `node scripts/cut_edges.mjs` → 4 mép cắt sát tiếng trên track chính, 3 chỗ voice off lặp nguồn (0,28 / 0,31 / 0,06 s, đúng ba chỗ #784 ghi), sau khi áp lõi còn 0. Số đủ của 5 loại lỗi ghi ở PR của `M353`–`M354`.
