# Âm thanh+ — làm sạch giọng, tự hạ nhạc, nhiều track âm thanh

Code: `scripts/voice_clean.py`, `scripts/mix_audio.py`, `studio/routes/30_audio.mjs`, `studio/features/30_audio.js`.
Tất cả chạy offline bằng ffmpeg + numpy, không tải model, không cần tài khoản. Bản xuất luôn được chuẩn hoá về **−14 LUFS / −1 dBTP** (`loudnorm` cuối chuỗi của `mix_audio.py`).

## 1. Làm sạch giọng — `TL.audio.clean`
```json
"clean": {"preset": "vua"}            // "nhe" | "vua" | "manh" (nhận cả "nhẹ/vừa/mạnh"); bỏ trường hoặc "off" = tắt
"clean": {"preset": "manh", "denoise": 30, "gate": 0.6, "deess": 0.5, "comp": 3, "presence": 2, "hp": 90}   // ghi đè từng thông số
```
Chuỗi xử lý (`voice_clean.py`):
1. `highpass` (70–100 Hz) bỏ tiếng ù.
2. **Lọc ồn `afftdn` có mẫu ồn**: tìm 0,6 s yên nhất (vẫn có tiếng phòng, bỏ qua im lặng số) trong *toàn bộ* file, ghép đoạn đó lên đầu, cho `afftdn` học mẫu (`sn start/stop`), rồi cắt bỏ — thời lượng và khớp hình giữ nguyên.
3. **Giảm vang (gần đúng)**: expander `agate` kéo đuôi vang giữa các từ xuống + cắt nhẹ 300 Hz. Không phải de-reverb thật; phòng vang nặng vẫn còn vang.
4. `deesser` (giảm xì “s”), `acompressor`, EQ presence 3,2 kHz.
5. `loudnorm` −16 LUFS (giọng) + `alimiter`.

| Preset | Lọc ồn | Giảm vang | De-ess | Nén | Presence |
|---|---|---|---|---|---|
| nhe | 10 dB | tắt | 0,3 | 2:1 | +1,5 dB |
| vua | 18 dB | 0,4 | 0,5 | 3:1 | +2,5 dB |
| manh | 28 dB | 0,8 | 0,7 | 4:1 | +3,5 dB |

Khi trộn, giọng đã làm sạch **thay** chuỗi giọng cũ (highpass/afftdn/nén cố định) và được cache ở `<dự án>/.studio/voice_clean_<hash>.wav` (hash = thông số + nội dung giọng; đổi clip/preset là tự làm lại, cache cũ bị xoá). ~1 s cho 45 s giọng.

Dòng lệnh: `python scripts/voice_clean.py in.mp4 out.wav --preset vua [--ss 10 --t 5] [--json '{"denoise":24}']`.

Đo thử (giọng TTS + ồn hồng + vang, 14 s): khoảng cách giọng − nền 29 dB → nhe 32 / vua 42 / manh 47 dB.

**RNNoise (`arnndn`)**: ffmpeg có filter này nhưng cần file model `.rnnn` tải riêng; không đóng gói vì không xác minh được giấy phép của bộ model phổ biến → dùng `afftdn`.

## 2. Tự hạ nhạc khi nói — `TL.audio.duck`
```json
"duck": {"on": true, "amount_db": -10, "attack": 60, "release": 400, "hold": 250}
```
- **Kiểu mới (object)**: dò giọng (VAD theo năng lượng, khung 10 ms, ngưỡng = nền + 40 % khoảng nền→giọng), giữ 250 ms để không “bơm” giữa các từ, bắt đầu hạ sớm `attack` ms (look-ahead), về lại trong `release` ms. Nhạc bị nhân với đường bao này (`amultiply`) → hạ **đúng** `amount_db` khi có giọng. Áp cho mọi `audio.music` + các track có `"duck": true`.
- **Kiểu cũ**: `duck` vắng mặt hoặc `true` → `sidechaincompress` cố định như trước (dự án cũ **không đổi tiếng**: 23/23 timeline mẫu cho ra file WAV giống hệt từng byte). `false` hoặc `{"on": false}` = tắt.
- Studio: dự án cũ hiện “kiểu cũ”; kéo một thanh trong panel là chuyển sang kiểu mới.

Đo thử: giọng có quãng nghỉ 1,2–1,5 s, `amount_db −12` → nhạc −12,0 dB khi nói, −1,0 dB lúc nghỉ (trung vị). Clip thật nói liền (cắt lặng sẵn) → 94 % thời gian là giọng, nhạc nằm −12 dB gần như suốt, chỉ hồi lên ở vài chỗ nghỉ.

## 3. Nhiều track âm thanh — `TL.audio.tracks`
```json
"tracks": [{"id": "t1", "name": "Môi trường", "gain": 0, "mute": false, "solo": false, "duck": true,
  "items": [{"file": "media/rain.mp3", "t0": 2, "in": 0, "out": 8, "src_dur": 20, "gain": -12,
             "fade_in": 0.5, "fade_out": 1, "eq": {"low": -3, "mid": 0, "high": 2}, "hidden": false}]}]
```
- `t0` = vị trí trên timeline; `in`/`out` = điểm vào/ra trong file (độ dài khối = out − in); `src_dur` = độ dài file (giới hạn khi kéo mép).
- EQ 3 dải: `bass` 120 Hz, `equalizer` 1 kHz (Q 1), `treble` 8 kHz, ±12 dB. Âm lượng = `item.gain + track.gain` (dB).
- `mute` bỏ track; có track `solo` thì chỉ các track solo được trộn (solo chỉ trong nhóm track phụ, giọng/nhạc/SFX vẫn giữ).
- File mono được nhân đôi ra stereo theo luật −3 dB của ffmpeg (như giọng clip).
- Nhạc nền `audio.music[]` có thêm `fade_in` / `fade_out` (giây; mặc định chuyển mượt 0,12 s như cũ).

## 4. Tự khớp âm voice off ↔ tiếng clip — `TL.audio.match` (S41 M278)
```json
"match": false | {"on": true, "lufs": -16, "eq": true, "dereverb": true, "xfade": 0.04}
```
Bật mặc định khi dự án có track lời nói; `false` (hoặc `on: false`) trả về cách trộn cũ. Code `scripts/voice_match.py`, gọi trong `mix_audio.py` trước khi dựng graph.
- **Track lời nói**: `speech: true/false` của track thắng; không có thì id `vo`, tên "Voice off" / "Lồng tiếng …" / có chữ "voice"; tên nhạc / SFX / môi trường thì không; còn lại đo tối đa 4 item × 20 s (`speech_like`: > 35 % khung có tiếng có cao độ 80–400 Hz và 5–60 % khung lặng hẳn).
- **Cùng chuỗi giọng**: file nguồn của item chạy qua chuỗi của giọng chính (chuỗi cũ highpass/afftdn/nén, hoặc `voice_clean` khi bật Làm sạch giọng). Giọng chính chạy chuỗi cũ thì được nướng ra `.studio/vmatch_main_<hash>.wav` để đo trên đúng cái nghe thấy.
- **Khử vang tiếng clip** (vòng 2): WPE 1 kênh tự viết (`wpe_late`, numpy/scipy: STFT 32 ms / bước 8 ms, trễ 3 khung, 20 hệ số, 3 vòng, khối 6 s chồng nửa) + hậu lọc phổ vang muộn (`late_suppress`, mô hình Lebart/Habets theo RT60, sàn −10 dB). Chỉ áp ở đoạn clip **vang hơn voice off** (`dry_mix`: RT60 dài hơn, mỗi 0,08 s = 100 %; hoặc tỉ lệ vang muộn WPE cao hơn, mỗi 1,5 dB = 100 %), mức theo từng đoạn, dốc 40 ms. Chạy trước chuỗi giọng cũ (afftdn / nén làm méo đuôi vang); khi bật Làm sạch giọng thì chạy trên bản đã làm sạch. Độ vang voice off đo trên ≤ 30 s các item (`vmatch_room_*.json`). Cache `.studio/vmatch_dry_<hash>.wav` (+ `.json` RT60 trước/sau từng đoạn). Voice off **không** bị thêm vang nữa (vòng 1 thêm `afir`: sai hướng, đã bỏ). `dereverb: false` tắt bước này.
- **Độ vang (đo)**: RT60 ước lượng từ đoạn tắt liền sau chỗ ngắt lời (khung 10 ms, −5 → −25 dB hoặc tới sàn + 3 dB, trung vị ≥ 3 chỗ; im lặng số của clip tắt tiếng không tính là sàn).
- **Màu tiếng**: phổ trung bình phần lời (khung có tiếng) của giọng chính **đã khử vang** theo 16 dải 100 Hz…16 kHz (~1/2 quãng tám); độ lợi = giọng chính − voice off, bỏ chênh trung bình (trọng số dải lời 200 Hz…5 kHz), mỗi dải ±9 dB → `firequalizer`, hai lượt (lượt 2 bù phần lệch còn lại). Chênh còn lại đo theo 1/3 quãng tám (`third_before` / `third_after` trong `.json`, log in chênh lớn nhất 125 Hz…10 kHz).
- **Mức**: mỗi clip có tiếng của track chính và mỗi item voice off đo LUFS (BS.1770, gate −70 / −10) rồi đưa về `lufs` (±15 dB). Clip ≥ 2 s mà không phải lời (b-roll có tiếng ồn) theo trung vị các clip lời, không bị kéo lên riêng. Giọng chính nhân đường bao độ lợi (`.studio/vmatch_env_*.wav`, dốc 40 ms giữa hai clip liền nhau). `item.gain + track.gain` vẫn cộng thêm như cũ.
- **Chỗ nối**: item voice off nối với clip có tiếng (lệch < 0,08 s) được kéo dài `xfade/2` mỗi đầu, fade `xfade`; clip phía kia tắt dần `xfade/2` → chồng nhau như fade chéo.
- Cache `.studio/vmatch_<hash>.wav` (+ `.json` thông số EQ đã dùng, chênh 1/3 quãng tám) theo nội dung nguồn + chuỗi + thông số + hồ sơ giọng chính; file `vmatch_*` không dùng ở lần trộn này bị xoá. Lồng tiếng (`voice_gain` < 0,5) chỉ khớp mức, không EQ / khử vang theo giọng gốc.
- Log `mix_audio.py` in khử vang (RT60 trước → sau, mức từng đoạn), mỗi item: LUFS → dB, EQ, chênh 1/3 quãng tám; giọng chính: LUFS từng clip → độ lợi, số chỗ nối.

Đo thử ORDER 3056 (108 s, 11 clip có tiếng + 10 item voice off, một file thu riêng): khoảng LUFS các đoạn trong bản mix 6,3 → 1,2 LU (chuỗi cũ), 5,8 → 0,6 LU (Làm sạch giọng `vua`); chênh trung vị clip / voice off 2,4 → 0,03 LU; ~3 s thêm cho lần trộn đầu, cache về sau. Vòng 2 (khử vang WPE + EQ 16 dải ±9 dB, chuỗi cũ): khoảng LUFS 5,1 → 0,7 LU; RT60 trung vị clip 0,187 → 0,129 s (voice off 0,124 s); chênh phổ 1/3 quãng tám lớn nhất 17,1 → 8,2 dB (còn > 3 dB ở 125, 315, 6350 Hz); lần trộn đầu ~2 phút 20 s (WPE 109 s giọng chính + 30 s voice off), cache về sau.

## Studio
Thanh trái **Âm thanh+**: preset làm sạch + **A/B** (5 s quanh playhead: A gốc / B đã làm sạch, cả hai cùng −16 LUFS để so độ sạch chứ không so độ to; với dự án nhiều clip, lấy đúng file/điểm nguồn của clip tại playhead, bỏ qua tốc độ clip), bật/tắt + 3 thanh hạ nhạc, quản lý track (thêm, đổi tên, M/S, âm lượng, tự hạ, thêm file từ Media hoặc tải lên → đặt tại playhead), công tắc **Khớp âm voice off** (`audio.match`, ghi rõ chỉ nghe được sau Trộn thử / Xuất), **Lưu & trộn** (chạy `mix_audio.py` như khi xuất, nghe `work/mix.wav` ngay trong panel; tích **Nghe bản trộn trong khung xem trước** thì nút phát của khung xem trước phát `work/mix.wav` theo playhead thay cho tiếng clip / nhạc / SFX / track phụ — `Studio.audioOverride`; timeline đổi sau lần trộn thì panel nhắc trộn lại).
Timeline: mỗi track là một hàng dưới “Âm thanh”; khối **kéo ngang để dời, kéo mép để cắt** (mép trái đổi cả `in`), Delete / ⌘D / Ẩn như các khối khác. Inspector khối: Cơ bản (bắt đầu, vào/ra, âm lượng, “Bắt đầu tại playhead”) · Fade & EQ · Track. Nhạc nền có thêm tab **Fade**.
Preview khi phát: track phụ phát theo âm lượng + mute/solo; **chưa** có fade/EQ/làm sạch/hạ nhạc/khớp âm — những thứ đó chỉ nghe được qua “Lưu & trộn” (kèm “Nghe bản trộn trong khung xem trước”) hoặc bản xuất.

## API
| Đường dẫn | Việc |
|---|---|
| `POST /api/audio/ab` | `{src, ss, dur?, clean}` → `{a, b}` (wav trong `.studio/ab/`) |
| `GET /api/audio/probe?file=` | `{dur}` |
| `POST /api/audio/mix` | job chạy `mix_audio.py` → `job.out = work/mix.wav` |

## Nhịp (S28 M210)
Thuộc tính khối nhạc → tab **Nhịp** → Phân tích nhịp: job nền `beats` (`scripts/queue.mjs` → `scripts/beats_job.mjs` → `scripts/beats.py`), cache `.studio/beats/<khoá>.json` theo cỡ + giờ sửa file.
Studio gắn kết quả vào khối nhạc một bước hoàn tác: `audio.music[i].beats = {bpm, t:[giây nguồn], strong:[phách mạnh], dur}` (giờ nguồn của file, nên kéo / cắt khối thì vạch đi theo; file ngắn hơn khối thì nhịp lặp như `-stream_loop`). Khác `timeline.beats` của gói `beatslide` (giờ video).
Vạch vẽ trong khối nhạc, mức 1/1 (phách mạnh) · 1/2 · mỗi phách (nhớ theo trình duyệt); nam châm bật thì mép clip, element, chỗ nối hít vào vạch đang hiện. Nút **Cắt theo nhịp** (cạnh nút tách) chia clip đang chọn tại các vạch, một bước hoàn tác.
**Hiệu ứng theo nhịp** (tab Nhịp, có nhịp mới hiện): chọn loại (nhóm `fx` của `engine/fx_registry.js`) và mỗi 1 / 2 / 4 phách mạnh → **Đặt**: khối ngắn trên track Hiệu ứng (`M206`) tại các phách mạnh trong khoảng của khối nhạc đang chọn, một bước hoàn tác (`Studio.fxOnBeats`, lõi `FxTrackCore.beatApply`). Nhấn cũ (punch, shake, flash…) vào `TL.fx`, hiệu ứng mới vào `TL.efx` (0,4 s), khối mang `_beat`; bấm lại thì thay khối `_beat` cũ trong khoảng (khối đã sửa tay `_orig` hoặc khoá giữ). Hỏi Claude: việc `fx_beats` `{type, every, dur, intensity, amp}` (phạm vi đoạn hoặc cả video, xem lại rồi Nhận). AI dựng: trường tuỳ chọn `beat_fx: {type, every}` của kế hoạch khi nền nhạc người dùng có nhịp → `plan.beat_fx {fx, efx}` (khối `_ai _beat`), dựng lại hay Xoá cảnh AI thay / bỏ khối đó.
Claude: Hỏi Claude nhận `{bpm, strong}` trong ngữ cảnh (`scripts/ask_route.mjs` `checkBeats`); AI dựng (`scripts/ai_edit.mjs`) khi giữ nền nhạc người dùng có nhịp thì đưa phách mạnh vào prompt và kéo mép cảnh vào phách mạnh trong ±0,2 s. Giới hạn: mức 1/1 · 1/2 lấy phách mạnh của `beats.py` (đoán 4/4); trước phách mạnh đầu tiên và khi không có phách mạnh thì đếm 4 phách một ô, nhạc 3/4 / 6/8 sẽ vạch ô nhịp lệch.

| Đường dẫn | Việc |
|---|---|
| `GET /api/beats?file=\|mood=` | `{beats, job}`: nhịp đã phân tích + việc `beats` mới nhất của file |
| `POST /api/beats` | `{file\|mood}` → `{ok, beats}` hoặc `{ok, item}` (xếp job; chỉ file trong dự án hoặc nhạc thư viện) |

`mix_audio.py <timeline.json> --stems` ghi thêm `.studio/stem_voice.wav` + `.studio/stem_music.wav` (bus nhạc sau khi hạ) để kiểm tra.
