"""S41 M278: tự khớp âm giữa track lời nói phụ (voice off) và tiếng clip quay tại chỗ — pure ffmpeg + numpy, không cài engine.

Dùng trong mix_audio.py khi TL.audio.match bật (mặc định bật khi dự án có track lời nói):
1. Nhận track lời nói: id `vo`, tên "Voice off" / "lồng tiếng" / "lời", `speech: true`, hoặc phần lớn item đo ra là lời
   (`speech_like`: có cao độ 80–400 Hz + có quãng ngắt như nhịp âm tiết; nhạc nền liền tiếng, tiếng ồn không cao độ).
2. Nguồn voice off chạy qua đúng chuỗi lọc của giọng chính (chuỗi cũ hoặc voice_clean), cache .studio/vmatch_<hash>.wav.
3. Màu tiếng: phổ trung bình phần lời (8 dải quãng tám 125 Hz…16 kHz), EQ voice off về gần giọng chính
   (`firequalizer`, chỉ đổi hình phổ, mỗi dải ±6 dB).
4. Độ vang: RT60 ước lượng từ độ dốc tắt sau chỗ ngắt lời (EDT, 10 ms một khung, trung vị ≥ 3 chỗ ngắt).
   Giọng chính vang hơn voice off ≥ 0,1 s thì thêm vang phòng nhẹ (`afir`, IR = xung thẳng + đuôi nhiễu tắt theo RT60).
   Không đủ chỗ ngắt để đo thì bỏ bước này.
5. Mức: từng đoạn lời (mỗi clip của track chính, mỗi item voice off) đo LUFS (BS.1770 có gate) rồi đưa về cùng −16 LUFS
   (giới hạn ±15 dB); đoạn không phải lời theo trung vị của các đoạn lời để không kéo tiếng ồn lên.
6. Chỗ nối giọng chính ↔ voice off: fade chéo `xfade` (mặc định 0,04 s).
TL.audio.match = false | {"on": true, "lufs": -16, "eq": true, "reverb": true, "xfade": 0.04}.
"""
import hashlib
import json
import os
import subprocess

import numpy as np

SR = 48000
BANDS = (125, 250, 500, 1000, 2000, 4000, 8000, 16000)  # tâm dải quãng tám
EQ_MAX = 6.0
GAIN_MAX = 15.0
VERSION = 1  # đổi khi thuật toán đổi để cache cũ tự bỏ
SPEECH_NAMES = ("voice off", "voiceoff", "voice-over", "voice over", "lồng tiếng", "long tieng", "lời", "thuyết minh", "narration", "vo")
NOT_SPEECH_NAMES = ("nhạc", "music", "sfx", "ambience", "môi trường", "hiệu ứng")


def settings(A, tracks=None):
    """TL.audio → dict thông số khớp âm, hoặc None khi tắt. Không ghi gì = bật (mix_audio chỉ dùng khi có track lời nói)."""
    m = A.get("match")
    if m is False or (isinstance(m, dict) and m.get("on") is False):
        return None
    m = m if isinstance(m, dict) else {}
    return {"lufs": float(m.get("lufs", -16)), "eq": m.get("eq", True) is not False, "reverb": m.get("reverb", True) is not False,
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


def spectrum(x, mask=None, nfft=4096):
    """Phổ công suất trung bình (dB) theo các dải BANDS, chỉ ở khung có lời. None khi không đủ khung."""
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
    out = []
    for c in BANDS:
        sel = (fq >= c / np.sqrt(2)) & (fq < min(c * np.sqrt(2), SR / 2))
        out.append(10 * np.log10(P[sel].mean() + 1e-20) if sel.any() else -200.0)
    return np.array(out)


def eq_curve(ref, src):
    """Độ lợi (dB) theo dải đưa phổ src về hình phổ ref: bỏ chênh trung bình (mức lo ở bước LUFS), giới hạn ±EQ_MAX."""
    if ref is None or src is None:
        return None
    d = np.asarray(ref) - np.asarray(src)
    ok = (np.asarray(ref) > -150) & (np.asarray(src) > -150)
    if ok.sum() < 3:
        return None
    w = np.array([0.5, 1, 1, 1, 1, 1, 0.7, 0.3])[ok]  # dải giữa (lời) quyết định mức trung bình
    d = d - (d[ok] * w).sum() / w.sum()
    d[~ok] = 0
    return np.clip(d, -EQ_MAX, EQ_MAX)


def eq_filter(g):
    pts = [(0, g[0])] + list(zip(BANDS, g)) + [(24000, g[-1])]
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


def reverb_ir(rt, wet, path, seed=7):
    """IR = xung thẳng (1) + đuôi nhiễu tắt theo rt bắt đầu sau 8 ms, năng lượng đuôi = wet × xung thẳng."""
    n = int(SR * min(1.2, 1.5 * rt))
    t = np.arange(n) / SR
    tail = np.random.default_rng(seed).standard_normal(n) * np.exp(-6.91 * t / rt)
    tail[: int(0.008 * SR)] = 0
    tail *= np.sqrt(wet / (np.sum(tail ** 2) + 1e-20))
    ir = tail.astype(np.float32)
    ir[0] = 1.0
    write_wav(path, ir, SR)
    return path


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
    """Phổ phần lời + RT60 của một nguồn (mono 48 kHz)."""
    f = level_db(x)
    act = active_mask(f)
    return {"spec": spectrum(x, act), "rt": rt60(x)}


def match_source(src, ref, s, studio, chain=None, clean=None):
    """Nguồn lời nói phụ → file đã qua chuỗi giọng + EQ + vang (cache). ref = profile của giọng chính.
    chain: chuỗi ffmpeg cũ của giọng chính; clean: settings voice_clean (thay chuỗi cũ). Trả (đường dẫn, mô tả)."""
    k = file_key(chain, clean, s, None if ref is None else {"spec": None if ref["spec"] is None else np.round(ref["spec"], 1).tolist(),
                                                            "rt": None if ref["rt"] is None else round(ref["rt"], 2)}, files=[src])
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
    x = decode(base)
    me = profile(x)
    af, info = [], {"eq": None, "rt_ref": ref and ref["rt"], "rt_src": me["rt"], "reverb": None}
    if s["eq"] and ref:
        g = eq_curve(ref["spec"], me["spec"])
        if g is not None and np.abs(g).max() >= 0.5:
            af.append(eq_filter(g))
            info["eq"] = [round(float(v), 1) for v in g]
    ir = None
    if s["reverb"] and ref and ref["rt"] and me["rt"] is not None and ref["rt"] - me["rt"] >= 0.1:
        rt = float(np.clip(ref["rt"], 0.15, 0.9))
        wet = float(np.clip(0.25 * (ref["rt"] - me["rt"]) / ref["rt"], 0.03, 0.2))
        ir = reverb_ir(rt, wet, os.path.join(studio, f"vmatch_{k}_ir.wav"))
        info["reverb"] = {"rt": round(rt, 2), "wet": round(wet, 3)}
    if ir:
        fc = (f"[0:a]{','.join(af) or 'anull'}[d];[1:a]aformat=channel_layouts=mono[ir];"
              f"[d][ir]afir=gtype=none:irnorm=-1:irfmt=mono,aresample=48000,aformat=channel_layouts=stereo[o]")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", base, "-i", ir, "-filter_complex", fc, "-map", "[o]", "-c:a", "pcm_f32le", out], check=True)
    elif af:
        render(base, out, ",".join(af))
    else:
        os.replace(base, out)
    for f in (base, ir):
        if f and os.path.exists(f):
            os.remove(f)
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


def apply(A, VM, speech_ids, voice_src, clean, legacy, segs, dur, P):
    """Khớp âm cho mix_audio.py. Trả (vm_items {(ti, ii): {file, gain, pre, post, fade}}, đường bao giọng chính | None,
    voice_src, clean) — giọng chính chạy chuỗi cũ thì được nướng ra file (đo mức trên đúng cái nghe thấy)."""
    studio = P(".studio")
    keep = set()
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
    dubbed = A.get("voice_gain") is not None and float(A["voice_gain"]) < 0.5  # lồng tiếng thay giọng gốc: chỉ khớp mức
    ref = profile(xm) if xm is not None and not dubbed else None
    sm = dict(VM, eq=VM["eq"] and ref is not None, reverb=VM["reverb"] and ref is not None)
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
                  f" eq {info.get('eq')}, vang {info.get('reverb')} (rt clip {info.get('rt_ref')}, rt vo {info.get('rt_src')})")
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
