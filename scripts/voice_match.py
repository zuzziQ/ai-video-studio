"""S41 M278: tự khớp âm giữa track lời nói phụ (voice off) và tiếng clip quay tại chỗ — pure ffmpeg + numpy, không cài engine.

Dùng trong mix_audio.py khi TL.audio.match bật (mặc định bật khi dự án có track lời nói):
1. Nhận track lời nói: id `vo`, tên "Voice off" / "lồng tiếng" / "lời", `speech: true`, hoặc phần lớn item đo ra là lời
   (`speech_like`: có cao độ 80–400 Hz + có quãng ngắt như nhịp âm tiết; nhạc nền liền tiếng, tiếng ồn không cao độ).
2. Nguồn voice off chạy qua đúng chuỗi lọc của giọng chính (chuỗi cũ hoặc voice_clean), cache .studio/vmatch_<hash>.wav.
3. Độ vang: giọng chính (tiếng clip quay tại chỗ) được khử vang bằng WPE (`wpe_late`, numpy/scipy), chỉ ở đoạn clip
   vang hơn voice off (RT60 dài hơn hoặc tỉ lệ vang muộn cao hơn, `dry_mix`), cache .studio/vmatch_dry_<hash>.wav.
   Voice off không bị thêm vang (vòng 1 thêm `afir` cho voice off: bỏ ở vòng 2).
4. Màu tiếng: phổ trung bình phần lời của giọng chính (đã khử vang) theo 16 dải 100 Hz…16 kHz, EQ voice off về gần
   (`firequalizer` ±9 dB, hai lượt); chênh còn lại đo theo 1/3 quãng tám (`third_after` trong log).
5. Mức: từng đoạn lời (mỗi clip của track chính, mỗi item voice off) đo LUFS (BS.1770 có gate) rồi đưa về cùng −16 LUFS
   (giới hạn ±15 dB); đoạn không phải lời theo trung vị của các đoạn lời để không kéo tiếng ồn lên.
6. Chỗ nối giọng chính ↔ voice off: fade chéo `xfade` (mặc định 0,04 s).
TL.audio.match = false | {"on": true, "lufs": -16, "eq": true, "dereverb": true, "xfade": 0.04}.
"""
import hashlib
import json
import os
import subprocess

import numpy as np

SR = 48000
BANDS = tuple(int(round(v)) for v in np.geomspace(100, 16000, 16))  # 16 dải EQ (~1/2 quãng tám, 100 Hz…16 kHz)
THIRD = tuple(int(round(1000 * 2 ** (k / 3))) for k in range(-10, 13))  # 1/3 quãng tám 100 Hz…16 kHz: chỉ để đo chênh còn lại
EQ_MAX = 9.0
GAIN_MAX = 15.0
# WPE (khử vang dự đoán tuyến tính, 1 kênh): STFT 32 ms / bước 8 ms (= 512/128 ở 16 kHz), trễ 3 khung, 20 hệ số, 3 vòng, khối 6 s chồng 1/2
WPE = {"nfft": 1536, "hop": 384, "delay": 3, "taps": 20, "iters": 3, "block": 750}
VERSION = 2  # đổi khi thuật toán đổi để cache cũ tự bỏ
SPEECH_NAMES = ("voice off", "voiceoff", "voice-over", "voice over", "lồng tiếng", "long tieng", "lời", "thuyết minh", "narration", "vo")
NOT_SPEECH_NAMES = ("nhạc", "music", "sfx", "ambience", "môi trường", "hiệu ứng")


def settings(A, tracks=None):
    """TL.audio → dict thông số khớp âm, hoặc None khi tắt. Không ghi gì = bật (mix_audio chỉ dùng khi có track lời nói)."""
    m = A.get("match")
    if m is False or (isinstance(m, dict) and m.get("on") is False):
        return None
    m = m if isinstance(m, dict) else {}
    return {"lufs": float(m.get("lufs", -16)), "eq": m.get("eq", True) is not False, "dereverb": m.get("dereverb", True) is not False,
            "xfade": min(0.06, max(0.03, float(m.get("xfade", 0.04))))}


# ---------- đọc âm ----------

def decode(src, ss=None, t=None, ch=1, af=None):
    """float32 [n] (ch=1) hoặc [n, 2]; ss/t cắt đoạn nguồn."""
    cmd = ["ffmpeg", "-v", "error"] + (["-ss", f"{ss:.3f}"] if ss else []) + (["-t", f"{t:.3f}"] if t else []) + \
          ["-i", src, "-vn", "-ac", str(ch), "-ar", str(SR)] + (["-af", af] if af else []) + ["-f", "f32le", "-"]
    x = np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, np.float32)
    return x.reshape(-1, ch) if ch > 1 else x


K_WEIGHT = "highpass=f=38.1:t=q:w=0.5,treble=g=4:f=1681:t=q:w=0.7071"  # BS.1770 tiền lọc K (gần đúng bằng biquad ffmpeg)


def k_power(src, ss=None, t=None):
    """Công suất K-weighted theo mẫu (tổng 2 kênh như loudnorm/ebur128)."""
    x = decode(src, ss, t, ch=2, af=K_WEIGHT)
    return (x.astype(np.float64) ** 2).sum(1)


def lufs(p, a=0, b=None):
    """Độ to tích hợp có gate (BS.1770-4) của công suất K-weighted p trên mẫu [a, b). None khi im lặng."""
    p = p[a:b]
    blk, hop = int(0.4 * SR), int(0.1 * SR)
    if len(p) < SR * 0.05:
        return None
    if len(p) <= blk:
        z = np.array([p.mean()])
    else:
        c = np.concatenate([[0.0], np.cumsum(p)])
        st = np.arange(0, len(p) - blk + 1, hop)
        z = (c[st + blk] - c[st]) / blk
    lk = -0.691 + 10 * np.log10(z + 1e-20)
    z = z[lk > -70]
    if not len(z):
        return None
    rel = -0.691 + 10 * np.log10(z.mean()) - 10
    z2 = z[-0.691 + 10 * np.log10(z) > rel]
    return float(-0.691 + 10 * np.log10(z2.mean()))


# ---------- phân tích ----------

def frames(x, hop=480, win=1440):
    n = max(0, (len(x) - win) // hop + 1)
    if not n:
        return np.zeros((0, win), np.float32)
    idx = np.arange(win)[None, :] + hop * np.arange(n)[:, None]
    return x[idx]


def level_db(x, hop=480):
    """Mức (dBFS) theo khung 10 ms."""
    n = len(x) // hop
    if not n:
        return np.zeros(0)
    return 10 * np.log10((x[:n * hop].reshape(n, hop).astype(np.float64) ** 2).mean(1) + 1e-12)


def active_mask(f):
    """Khung đang có lời / tiếng: trên sàn + 40 % khoảng sàn→đỉnh, ≥ sàn + 6 dB, ≥ −60 dBFS (cùng luật duck_env)."""
    act = f[f > -90]
    if not len(act):
        return np.zeros(len(f), bool)
    lo, hi = np.percentile(act, 10), np.percentile(act, 95)
    return f > min(max(lo + 0.4 * (hi - lo), lo + 6, -60), hi - 3)  # chỉ có lời + im lặng số: sàn ở ngay dưới lời


def voiced(fr):
    """Khung có cao độ 80–400 Hz (tự tương quan chuẩn hoá > 0,45)."""
    if not len(fr):
        return np.zeros(0, bool)
    fr = fr - fr.mean(1, keepdims=True)
    n = fr.shape[1]
    F = np.fft.rfft(fr * np.hanning(n), 2 * n)
    ac = np.fft.irfft(np.abs(F) ** 2)[:, :n]
    e = ac[:, 0] + 1e-12
    lo, hi = SR // 400, SR // 80
    return ac[:, lo:hi].max(1) / e > 0.45


def speech_like(x):
    """x (mono 48 kHz) có phải lời nói: phần lớn khung có tiếng có cao độ, và có quãng ngắt (5–60 % khung lặng hẳn)."""
    f = level_db(x)
    if len(f) < 50:
        return False
    act = active_mask(f)
    if act.mean() < 0.1:
        return False
    v = voiced(frames(x, 480, 1440))
    m = min(len(v), len(act))
    vfrac = v[:m][act[:m]].mean() if act[:m].any() else 0
    hi = np.percentile(f[f > -90], 95) if (f > -90).any() else -90
    dips = (f < hi - 18).mean()
    return bool(vfrac > 0.35 and 0.05 <= dips <= 0.6)


def spectrum(x, mask=None, bands=BANDS, nfft=8192):
    """Phổ công suất trung bình (dB) theo các dải `bands` (mép = trung điểm hình học giữa hai tâm), chỉ ở khung có lời.
    None khi không đủ khung."""
    hop = nfft // 2
    n = (len(x) - nfft) // hop + 1
    if n < 4:
        return None
    idx = np.arange(nfft)[None, :] + hop * np.arange(n)[:, None]
    fr = x[idx] * np.hanning(nfft)
    if mask is not None:  # mask theo khung 10 ms → khung FFT (lấy khung giữa)
        mid = (hop * np.arange(n) + nfft // 2) // 480
        keep = mask[np.clip(mid, 0, len(mask) - 1)]
        fr = fr[keep]
        if len(fr) < 4:
            return None
    P = (np.abs(np.fft.rfft(fr, axis=1)) ** 2).mean(0)
    fq = np.fft.rfftfreq(nfft, 1 / SR)
    half = np.sqrt(bands[1] / bands[0])
    out = []
    for c in bands:
        sel = (fq >= c / half) & (fq < min(c * half, SR / 2))
        out.append(10 * np.log10(P[sel].mean() + 1e-20) if sel.any() else -200.0)
    return np.array(out)


def band_w(bands):
    """Trọng số dải khi tính mức chung: dải lời (200 Hz…5 kHz) quyết định, dải rìa nhẹ hơn."""
    b = np.asarray(bands, float)
    return np.where(b < 200, 0.5, np.where(b <= 5000, 1.0, np.where(b <= 10000, 0.7, 0.3)))


def shape_diff(ref, src, bands=BANDS):
    """ref − src (dB) theo dải sau khi bỏ chênh mức chung (mức lo ở bước LUFS); dải trống = 0. None khi < 3 dải dùng được."""
    if ref is None or src is None:
        return None
    ref, src = np.asarray(ref, float), np.asarray(src, float)
    ok = (ref > -150) & (src > -150)
    if ok.sum() < 3:
        return None
    d = ref - src
    w = band_w(bands)[ok]
    d = d - (d[ok] * w).sum() / w.sum()
    d[~ok] = 0
    return d


def eq_curve(ref, src, bands=BANDS):
    """Độ lợi (dB) theo dải đưa hình phổ src về ref, giới hạn ±EQ_MAX."""
    d = shape_diff(ref, src, bands)
    return None if d is None else np.clip(d, -EQ_MAX, EQ_MAX)


def eq_filter(g, bands=BANDS):
    pts = [(0, g[0])] + list(zip(bands, g)) + [(24000, g[-1])]
    return "firequalizer=gain_entry='" + ";".join(f"entry({f},{v:.2f})" for f, v in pts) + "'"


def rt60(x):
    """RT60 (s) ước lượng từ độ dốc tắt (−5 → −25 dB, hoặc tới sàn + 3 dB, cần ≥ 12 dB) sau các chỗ ngắt lời; None khi < 3 chỗ."""
    f = np.maximum(level_db(x), -100.0)
    live = f > -90  # im lặng số (clip tắt tiếng, lặng chèn) không phải tiếng phòng: không tính vào sàn
    if len(f) < 100 or live.sum() < 50:
        return None
    floor, hi = np.percentile(f[live], 10), np.percentile(f[live], 95)
    if hi - floor < 20:
        if (~live).mean() < 0.05:
            return None
        floor = hi - 40  # chỉ có lời và im lặng số: tắt thẳng xuống im lặng
    end = lambda v: v <= floor + 3 or v < -90
    rts = []
    i, n = 1, len(f)
    while i < n - 5:
        # chỗ ngắt: đỉnh cục bộ đủ to (≥ đỉnh chung − 12 dB), sau đó tắt liền (không lên lại quá 4 dB) xuống gần sàn trong ≤ 800 ms
        if f[i] >= hi - 12 and f[i] >= f[i - 1] and f[i + 1] < f[i]:
            pk, lo_run, j, ok = f[i], f[i], i + 1, False
            while j < min(n, i + 80):
                if f[j] > lo_run + 4:
                    break
                lo_run = min(lo_run, f[j])
                if end(f[j]):
                    ok = True
                    break
                j += 1
            if ok:
                seg = f[i:j + 1]
                top, bot = pk - 5, max(pk - 25, floor + 3)
                q = np.flatnonzero(seg > top)
                q = q[-1] + 1 if len(q) else 0  # chỉ đoạn tắt liền cuối (sau lần cuối còn trên đỉnh − 5 dB), không lấy chỗ trũng giữa âm tiết
                k = q + np.flatnonzero((seg[q:] <= top) & (seg[q:] >= bot))
                if top - bot >= 7 and len(k) >= 3:
                    s = np.polyfit(k * 0.01, seg[k], 1)[0]  # dB/s
                    if s < -1:
                        rts.append(-60 / s)
                elif top - bot >= 7:  # tắt nhanh hơn độ phân giải khung 10 ms: giọng khô
                    rts.append(60 * max(1, j - i - q + 1) * 0.01 / max(20.0, pk - max(f[j], floor)))
                i = j
                continue
        i += 1
    if len(rts) < 3:
        return None
    return float(np.clip(np.median(rts), 0.02, 2.0))


def wpe_late(x, p=WPE):
    """Vang muộn ước lượng bằng WPE 1 kênh (Nakatani/Yoshioka): mỗi tần số, khung t được dự đoán tuyến tính từ
    `taps` khung trước, cách `delay` khung (phần sớm của lời không bị đụng), hệ số giải bằng bình phương tối thiểu có
    trọng số 1/λ (λ = công suất lời khô ước lượng, lặp `iters` vòng). Xử lý theo khối `block` khung chồng 1/2 (cửa sổ
    Hann chuẩn hoá) để theo được phòng đổi giữa các clip. Trả mảng cùng dài x; lời khô = x − late."""
    from scipy import signal
    nf, hop, D, K = p["nfft"], p["hop"], p["delay"], p["taps"]
    if len(x) < nf * 4:
        return np.zeros_like(x)
    Y = signal.stft(x, SR, "hann", nf, nf - hop)[2].astype(np.complex64)
    T = Y.shape[1]
    acc, W = np.zeros_like(Y), np.zeros(T, np.float32)
    B = max(4 * (D + K), int(p["block"]))
    H = B // 2
    eye = np.eye(K, dtype=np.complex64)
    s = 0
    while True:
        e = min(T, s + B)
        Yb, Tb = Y[:, s:e], e - s
        Yp = np.pad(Yb, ((0, 0), (D + K - 1, 0)))
        til = np.stack([Yp[:, K - 1 - k:K - 1 - k + Tb] for k in range(K)], -1)  # til[f, t, k] = Y[f, t − D − k]
        X = Yb
        for _ in range(p["iters"]):
            lam = np.abs(X) ** 2
            lam = np.maximum(lam, 1e-4 * lam.mean(1, keepdims=True) + 1e-12)
            tw = til / lam[..., None]
            R = np.einsum("ftk,ftl->fkl", tw, til.conj())
            r = np.einsum("ftk,ft->fk", tw, Yb.conj())
            R += (1e-6 * np.trace(R, axis1=1, axis2=2).real / K + 1e-12)[:, None, None] * eye
            g = np.linalg.solve(R, r[..., None])[..., 0]
            X = Yb - np.einsum("fk,ftk->ft", g.conj(), til)
        w = np.hanning(Tb + 2)[1:-1].astype(np.float32)
        if s == 0:
            w[:Tb // 2] = 1
        if e == T:
            w[Tb // 2:] = 1
        acc[:, s:e] += (Yb - X) * w
        W[s:e] += w
        if e == T:
            break
        s += H
    late = signal.istft(acc / np.maximum(W, 1e-6), SR, "hann", nf, nf - hop)[1][:len(x)]
    return np.pad(late, (0, len(x) - len(late))).astype(np.float32)


def late_suppress(x, rt, gmin_db=-10.0, p=WPE):
    """Hậu lọc phổ sau WPE (mô hình vang muộn Lebart/Habets): công suất vang muộn ở khung t ≈ công suất khung t − 6
    (48 ms) × e^(−13,8·48 ms / RT60); độ lợi Wiener rút gọn max(1 − vang/tổng, gmin), làm mượt theo thời gian."""
    from scipy import signal
    nf, hop, nd = p["nfft"], p["hop"], 6
    if len(x) < nf * 4:
        return x
    X = signal.stft(x, SR, "hann", nf, nf - hop)[2]
    Ps = signal.lfilter([0.5], [1, -0.5], np.abs(X) ** 2, axis=1)
    lam = np.zeros_like(Ps)
    lam[:, nd:] = np.exp(-13.8 * nd * hop / SR / rt) * Ps[:, :-nd]
    G = np.maximum(1 - lam / np.maximum(Ps, 1e-20), 10 ** (gmin_db / 20))
    G = signal.lfilter([0.4], [1, -0.6], G, axis=1)
    y = signal.istft(X * G, SR, "hann", nf, nf - hop)[1][:len(x)]
    return np.pad(y, (0, len(x) - len(y))).astype(np.float32)


def late_ratio(x, late):
    """Tỉ lệ vang muộn / lời khô (dB) ở khung có lời: chỉ số vang so được giữa hai nguồn đo cùng cách. None khi quá ngắn."""
    n = len(x) // 480
    if n < 30:
        return None
    act = active_mask(level_db(x))[:n]
    if act.sum() < 10:
        return None
    m = np.repeat(act, 480)
    lt, dr = late[:n * 480][m], (x[:n * 480] - late[:n * 480])[m]
    return float(10 * np.log10((lt.astype(np.float64) ** 2).sum() / ((dr.astype(np.float64) ** 2).sum() + 1e-20) + 1e-20))


def write_wav(path, x, sr, ch=1):
    os.makedirs(os.path.dirname(os.path.abspath(path)) or ".", exist_ok=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(sr), "-ac", str(ch), "-i", "-", "-c:a", "pcm_f32le", path],
                   input=np.ascontiguousarray(x, np.float32).tobytes(), check=True)


# ---------- nhận track lời nói ----------

def is_speech_track(tr, P, probe=True, max_items=4, max_sec=20):
    if tr.get("speech") is not None:
        return bool(tr["speech"])
    tid, name = str(tr.get("id", "")).lower(), str(tr.get("name", "")).lower().strip()
    if tid == "vo" or any(name == s or name.startswith(s + " ") for s in SPEECH_NAMES) or "voice" in name:
        return True
    if any(s in name for s in NOT_SPEECH_NAMES) or not probe:
        return False
    its = [it for it in tr.get("items", []) if it.get("file") and not it.get("hidden") and os.path.exists(P(it["file"]))][:max_items]
    if not its:
        return False
    votes = []
    for it in its:
        a = float(it.get("in", 0))
        d = (float(it["out"]) - a) if it.get("out") is not None else max_sec
        try:
            votes.append(speech_like(decode(P(it["file"]), a, min(max_sec, d))))
        except subprocess.CalledProcessError:
            pass
    return bool(votes) and sum(votes) > len(votes) / 2


# ---------- xử lý ----------

def file_key(*parts, files=()):
    h = hashlib.sha1(json.dumps([VERSION, *parts], sort_keys=True, default=str).encode())
    for f in files:
        with open(f, "rb") as fh:
            for b in iter(lambda: fh.read(1 << 20), b""):
                h.update(b)
    return h.hexdigest()[:16]


def render(src, out, af):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-vn", "-af", af + ",aresample=48000,aformat=channel_layouts=stereo",
                    "-c:a", "pcm_f32le", out], check=True)
    return out


def profile(x):
    """Phổ phần lời (16 dải EQ + 1/3 quãng tám) + RT60 của một nguồn (mono 48 kHz)."""
    act = active_mask(level_db(x))
    return {"spec": spectrum(x, act), "third": spectrum(x, act, THIRD), "rt": rt60(x)}


def room_stats(x, late=None):
    """RT60 + tỉ lệ vang muộn WPE của một đoạn lời."""
    late = wpe_late(x) if late is None else late
    return {"rt": rt60(x), "lrr": late_ratio(x, late)}


def vo_room(files, studio, cap=30.0):
    """Độ vang của nguồn voice off (đo trên tối đa `cap` giây các item, trung vị), cache .studio/vmatch_room_<hash>.json.
    files = [(đường dẫn, in, out)]."""
    k = file_key("room", WPE, [(a, b) for _, a, b in files], files=sorted({f for f, _, _ in files}))
    out = os.path.join(studio, f"vmatch_room_{k}.json")
    if os.path.exists(out):
        return json.load(open(out, encoding="utf-8")), os.path.basename(out)
    rts, lrs, left = [], [], cap
    for f, a, b in files:
        if left <= 1:
            break
        d = min(left, (b - a) if b is not None else left)
        x = decode(f, a, d)
        left -= d
        st = room_stats(x)
        if st["rt"] is not None:
            rts.append(st["rt"])
        if st["lrr"] is not None:
            lrs.append(st["lrr"])
    r = {"rt": float(np.median(rts)) if rts else None, "lrr": float(np.median(lrs)) if lrs else None}
    json.dump(r, open(out, "w", encoding="utf-8"))
    return r, os.path.basename(out)


def dry_mix(st, vo):
    """Mức khử vang 0…1 của một đoạn clip: chỉ khi clip vang hơn voice off (RT60 dài hơn hoặc vang muộn nhiều hơn)."""
    if not vo:
        return 0.0
    w = []
    if st.get("rt") is not None and vo.get("rt") is not None:
        w.append((st["rt"] - vo["rt"]) / 0.08)
    if st.get("lrr") is not None and vo.get("lrr") is not None:
        w.append((st["lrr"] - vo["lrr"]) / 1.5)
    return float(np.clip(max(w), 0, 1)) if w else 0.0


def dereverb(src, segs, vo, studio):
    """Giọng chính → bản khử vang WPE (cache .studio/vmatch_dry_<hash>.wav), mức theo từng đoạn clip (dốc 40 ms).
    segs: [(a, b)] giây. Trả (đường dẫn | None khi không đoạn nào vang hơn voice off, mô tả từng đoạn)."""
    k = file_key("dry", WPE, segs, vo, files=[src])
    out, info_f = os.path.join(studio, f"vmatch_dry_{k}.wav"), os.path.join(studio, f"vmatch_dry_{k}.json")
    if os.path.exists(info_f) and (os.path.exists(out) or not json.load(open(info_f, encoding="utf-8")).get("on")):
        info = json.load(open(info_f, encoding="utf-8"))
        return (out if info.get("on") else None), info
    x = decode(src, ch=2)
    m = x.mean(1)
    late = wpe_late(m)
    env, rows = np.zeros(len(m), np.float32), []
    for a, b in segs:
        A, B = int(a * SR), min(len(m), int(b * SR))
        if B - A < SR // 4:
            rows.append(None)
            continue
        st = room_stats(m[A:B], late[A:B])
        w = dry_mix(st, vo)
        env[A:B] = w
        rows.append({"rt": st["rt"] and round(st["rt"], 3), "lrr": st["lrr"] and round(st["lrr"], 1), "mix": round(w, 2),
                     "rt_after": st["rt"] and round(st["rt"], 3)})
    info = {"on": bool(env.max() > 0), "segs": rows, "key": k}
    if info["on"]:
        rts = [r["rt"] for r in rows if r and r["mix"] > 0 and r["rt"]]
        rt = float(np.clip(np.median(rts) if rts else 0.25, 0.2, 0.6))
        late = m - late_suppress(m - late, rt)  # phần bỏ đi = vang WPE + vang muộn còn lại sau hậu lọc
        info["post_rt"] = round(rt, 3)
        for (a, b), r in zip(segs, rows):
            if r and r["mix"]:
                A, B = int(a * SR), min(len(m), int(b * SR))
                ra = rt60(m[A:B] - r["mix"] * late[A:B])
                r["rt_after"] = ra and round(ra, 3)
        r = int(0.04 * SR)
        env = np.convolve(env, np.ones(r) / r, "same").astype(np.float32)
        # cùng một ước lượng vang (từ trung bình 2 kênh) trừ khỏi cả hai kênh: không lệch pha L/R
        write_wav(out, x - (env * late)[:, None], SR, 2)
    json.dump(info, open(info_f, "w", encoding="utf-8"))
    return (out if info["on"] else None), info


def match_source(src, ref, s, studio, chain=None, clean=None):
    """Nguồn lời nói phụ → file đã qua chuỗi giọng + EQ màu tiếng (cache). ref = profile của giọng chính (đã khử vang).
    EQ 16 dải ±EQ_MAX, hai lượt: lượt 2 bù phần lệch còn lại sau firequalizer. Trả (đường dẫn, mô tả)."""
    k = file_key(chain, clean, s, None if ref is None else {"spec": None if ref["spec"] is None else np.round(ref["spec"], 1).tolist()}, files=[src])
    out = os.path.join(studio, f"vmatch_{k}.wav")
    info_f = out + ".json"
    if os.path.exists(out) and os.path.exists(info_f):
        return out, json.load(open(info_f, encoding="utf-8"))
    base = os.path.join(studio, f"vmatch_{k}_base.wav")
    if clean:
        import voice_clean
        voice_clean.clean(src, base, clean)
    else:
        render(src, base, chain or "anull")
    me = profile(decode(base))
    info = {"eq": None, "rt_src": me["rt"]}
    d0 = shape_diff(ref and ref["third"], me["third"], THIRD)
    info["third_before"] = None if d0 is None else [round(float(v), 1) for v in d0]
    g = eq_curve(ref["spec"], me["spec"]) if s["eq"] and ref else None
    if g is not None and np.abs(g).max() >= 0.5:
        render(base, out, eq_filter(g))
        res = shape_diff(ref["spec"], profile(decode(out))["spec"])
        if res is not None and np.abs(res).max() > 1:
            g = np.clip(g + res, -EQ_MAX, EQ_MAX)
            render(base, out, eq_filter(g))
        info["eq"] = [round(float(v), 1) for v in g]
        d1 = shape_diff(ref["third"], profile(decode(out))["third"], THIRD)
        info["third_after"] = None if d1 is None else [round(float(v), 1) for v in d1]
        os.remove(base)
    else:
        os.replace(base, out)
    json.dump(info, open(info_f, "w", encoding="utf-8"))
    return out, info


def seg_gains(p, segs, target, speech=None):
    """Độ lợi (dB) đưa từng đoạn mẫu [a, b) của công suất K p về target LUFS; đoạn không lời / im lặng theo trung vị đoạn lời."""
    meas = [lufs(p, a, b) for a, b in segs]
    sp = speech if speech is not None else [True] * len(segs)
    good = [target - m for m, ok in zip(meas, sp) if m is not None and ok]
    med = float(np.median(good)) if good else 0.0
    out = []
    for m, ok in zip(meas, sp):
        g = (target - m) if (m is not None and ok) else med
        out.append(float(np.clip(g, -GAIN_MAX, GAIN_MAX)))
    return out, meas


def envelope(segs, gains, n_ms, fades=None, ramp=0.04):
    """Đường bao độ lợi (tuyến tính, 1 kHz) cho giọng chính: độ lợi từng đoạn (ms), dốc `ramp` ở chỗ đổi độ lợi;
    fades = {(đoạn, 'in'|'out'): giây} hạ về 0 ở mép đoạn nối với voice off."""
    env = np.ones(n_ms, np.float32)
    r = max(1, int(ramp * 1000))
    prev = None
    for i, ((a, b), g) in enumerate(zip(segs, gains)):
        a, b = max(0, int(a)), min(n_ms, int(b))
        if b <= a:
            continue
        lin = 10 ** (g / 20)
        env[a:b] = lin
        if prev is not None and prev[0] == a and prev[1] != lin:  # đổi độ lợi giữa hai clip liền nhau: dốc 40 ms
            k = min(r, b - a, a)
            env[a - k // 2:a + k - k // 2] = np.linspace(prev[1], lin, k)
        for side in ("in", "out"):
            d = (fades or {}).get((i, side))
            if d:
                k = min(b - a, max(1, int(d * 1000)))
                if side == "in":
                    env[a:a + k] *= np.linspace(0, 1, k)
                else:
                    env[b - k:b] *= np.linspace(1, 0, k)
        prev = (b, lin)
    return env


def _mx(d):
    """Chênh lớn nhất (dB, trị tuyệt đối) ở dải 125 Hz…10 kHz của một dãy 1/3 quãng tám."""
    if d is None:
        return None
    sel = [v for c, v in zip(THIRD, d) if 125 <= c <= 10000]
    return round(max(abs(v) for v in sel), 1) if sel else None


def apply(A, VM, speech_ids, voice_src, clean, legacy, segs, dur, P):
    """Khớp âm cho mix_audio.py. Trả (vm_items {(ti, ii): {file, gain, pre, post, fade}}, đường bao giọng chính | None,
    voice_src, clean) — giọng chính chạy chuỗi cũ thì được nướng ra file (đo mức trên đúng cái nghe thấy)."""
    studio = P(".studio")
    keep = set()
    dubbed = A.get("voice_gain") is not None and float(A["voice_gain"]) < 0.5  # lồng tiếng thay giọng gốc: chỉ khớp mức
    msegs = segs if segs is not None else ([(0.0, dur)] if voice_src else [])
    if voice_src and VM["dereverb"] and not dubbed and msegs:
        vo_files = []
        for ti in sorted(speech_ids):
            for it in A["tracks"][ti].get("items", []):
                f = P(it["file"]) if it.get("file") else None
                if not it.get("hidden") and f and os.path.exists(f):
                    vo_files.append((f, float(it.get("in", 0)), None if it.get("out") is None else float(it["out"])))
        vo, kf = vo_room(vo_files, studio) if vo_files else (None, None)
        if kf:
            keep.add(kf)
        dry, dinfo = dereverb(voice_src, msegs, vo, studio)
        keep.update({f"vmatch_dry_{dinfo['key']}.wav", f"vmatch_dry_{dinfo['key']}.json"})
        print(f"match: khử vang giọng chính (voice off rt {vo and vo['rt'] and round(vo['rt'], 3)}, vang muộn {vo and vo['lrr'] and round(vo['lrr'], 1)} dB): " +
              ", ".join("—" if r is None else f"rt {r['rt']}→{r['rt_after']} ×{r['mix']}" for r in dinfo["segs"]))
        if dry:
            voice_src = dry
            if clean:
                clean = dry
    if voice_src and not clean:
        pre = os.path.join(studio, f"vmatch_main_{file_key(legacy, files=[voice_src])}.wav")
        if not os.path.exists(pre):
            render(voice_src, pre, legacy)
        voice_src, clean = pre, pre
        keep.add(os.path.basename(pre))
    vsettings = None
    if A.get("clean"):
        import voice_clean
        vsettings = voice_clean.settings(A.get("clean"))
    xm = decode(voice_src) if voice_src else None
    ref = profile(xm) if xm is not None and not dubbed else None
    sm = dict(VM, eq=VM["eq"] and ref is not None)
    segs = segs if segs is not None else ([(0.0, dur)] if voice_src else [])
    h = VM["xfade"] / 2
    items, spans = {}, []
    for ti in sorted(speech_ids):
        tr = A["tracks"][ti]
        for ii, it in enumerate(tr.get("items", [])):
            f = P(it["file"]) if it.get("file") else None
            if it.get("hidden") or not f or not os.path.exists(f):
                continue
            out_f, info = match_source(f, ref, sm, studio, None if vsettings else legacy, vsettings)
            keep.update({os.path.basename(out_f), os.path.basename(out_f) + ".json"})
            a, b = float(it.get("in", 0)), it.get("out")
            m = lufs(k_power(out_f, a, (float(b) - a) if b is not None else None))
            g = 0.0 if m is None else float(np.clip(VM["lufs"] - m, -GAIN_MAX, GAIN_MAX))
            t0 = max(0.0, float(it.get("t0", 0)))
            items[(ti, ii)] = {"file": out_f, "gain": g, "pre": min(h, a, t0), "post": h, "fade": VM["xfade"]}
            spans.append((t0, t0 + ((float(b) - a) if b is not None else 0)))
            print(f"match: {tr.get('name') or tr.get('id')} #{ii} {m if m is None else round(m, 1)} LUFS -> {g:+.1f} dB,"
                  f" eq {info.get('eq')}, chênh 1/3 qt còn {_mx(info.get('third_after'))} dB (trước {_mx(info.get('third_before'))} dB)")
    env = None
    if segs and voice_src:
        pm = k_power(voice_src)
        smp = [(int(a * SR), int(b * SR)) for a, b in segs]
        sp = [b - a < 2 * SR or speech_like(xm[a:b]) for a, b in smp]  # < 2 s: quá ngắn để phán, đo thẳng
        gains, meas = seg_gains(pm, smp, VM["lufs"], sp)
        fades = {}
        for si, (a, b) in enumerate(segs):  # nối với voice off: tiếng clip tắt dần trong xfade/2, voice off chồng lên
            if any(abs(e - a) < 0.08 for _, e in spans):
                fades[(si, "in")] = h
            if any(abs(s0 - b) < 0.08 for s0, _ in spans):
                fades[(si, "out")] = h
        n_ms = int(np.ceil(dur * 1000)) + 1
        arr = envelope([(a * 1000, b * 1000) for a, b in segs], gains, n_ms, fades)
        env = os.path.join(studio, f"vmatch_env_{file_key(gains, sorted(map(list, fades.items())), n_ms)}.wav")
        if not os.path.exists(env):
            write_wav(env, arr, 1000)
        keep.add(os.path.basename(env))
        print(f"match: giọng chính {len(segs)} đoạn (" + ", ".join(f"{'—' if m is None else round(m, 1)}→{g:+.1f}" for m, g in zip(meas, gains)) +
              f"), {len(fades)} chỗ nối fade chéo {VM['xfade'] * 1000:.0f} ms")
    for old in os.listdir(studio):
        if old.startswith("vmatch_") and old not in keep:
            os.remove(os.path.join(studio, old))
    return items, env, voice_src, clean
