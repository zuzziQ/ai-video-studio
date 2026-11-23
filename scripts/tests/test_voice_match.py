"""S41 M278: tự khớp âm voice off ↔ tiếng clip (scripts/voice_match.py) — âm tổng hợp: to / nhỏ, có vang / không vang."""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

try:
    import numpy as np
except ImportError:  # CI không cài numpy: bỏ cả file
    np = None

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
if np is not None:
    import voice_match as V  # noqa: E402

SR = 48000
FF = shutil.which("ffmpeg")


def speech(sec=6.0, f0=140.0, seed=1, level=0.3):
    """'Lời' tổng hợp: âm có hài (cao độ dao động quanh f0), bao âm tiết 4 Hz, cứ ~1,2 s ngắt 0,35 s im lặng."""
    rng = np.random.default_rng(seed)
    t = np.arange(int(sec * SR)) / SR
    f = f0 * (1 + 0.08 * np.sin(2 * np.pi * 0.7 * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = sum((1 / k) * np.sin(k * ph + rng.uniform(0, 6)) for k in range(1, 25))
    env = 0.55 + 0.45 * np.sin(2 * np.pi * 4 * t) ** 2
    gate = (t % 1.2) < 0.85
    g = np.convolve(gate.astype(float), np.ones(240) / 240, "same")  # mép 5 ms
    y = x * env * g
    return (level * y / np.abs(y).max()).astype(np.float32)


def room(x, rt, wet=0.5, seed=3):
    n = int(SR * rt * 1.2)
    t = np.arange(n) / SR
    ir = np.random.default_rng(seed).standard_normal(n) * np.exp(-6.91 * t / rt)
    ir[: int(0.005 * SR)] = 0
    ir *= np.sqrt(wet / np.sum(ir ** 2))
    ir[0] = 1
    y = np.fft.irfft(np.fft.rfft(x, len(x) + n) * np.fft.rfft(ir, len(x) + n))[: len(x)]
    return (y / np.abs(y).max() * np.abs(x).max()).astype(np.float32)


@unittest.skipIf(np is None, "cần numpy")
class Analysis(unittest.TestCase):
    def test_speech_like(self):
        self.assertTrue(V.speech_like(speech()))
        t = np.arange(6 * SR) / SR
        chord = sum(np.sin(2 * np.pi * f * t) for f in (220, 277, 330, 440)).astype(np.float32) * 0.1  # nhạc nền liền tiếng
        self.assertFalse(V.speech_like(chord))
        noise = (np.random.default_rng(0).standard_normal(6 * SR) * 0.05).astype(np.float32)
        self.assertFalse(V.speech_like(noise))

    def test_rt60_dry_vs_room(self):
        dry = V.rt60(speech())
        wet = V.rt60(room(speech(), 0.6))
        self.assertIsNotNone(dry)
        self.assertIsNotNone(wet)
        self.assertLess(dry, 0.2)
        self.assertGreater(wet, dry + 0.15)
        self.assertLess(wet, 1.2)

    def test_rt60_none_without_pauses(self):
        t = np.arange(4 * SR) / SR
        self.assertIsNone(V.rt60((0.2 * np.sin(2 * np.pi * 200 * t)).astype(np.float32)))

    def test_eq_curve_shape_only_and_clamped(self):
        ref = np.zeros(16)
        src = np.full(16, 10.0)
        src[12], src[15] = 22, -10  # to hơn 10 dB đều + lệch ở dải cao
        g = V.eq_curve(ref, src)
        self.assertTrue(np.all(np.abs(g) <= V.EQ_MAX + 1e-9))
        self.assertLess(abs(g[6]), 1.5)  # chênh mức chung bị bỏ (mức lo ở bước LUFS)
        self.assertLess(g[12], -8.5)  # nới tới ±9 dB
        self.assertGreater(g[15], 8.5)

    def test_wpe_dereverb(self):
        rng = np.random.default_rng(4)  # 'lời' kích thích nhiễu (không tuần hoàn như speech(), WPE không đoán trước được lời)
        tt = np.arange(8 * SR) / SR
        x = np.convolve(rng.standard_normal(len(tt)), [1, -0.6], "same") * np.sin(2 * np.pi * 4 * tt) ** 2 * ((tt % 1.2) < 0.85)
        dry = (0.3 * x / np.abs(x).max()).astype(np.float32)
        wet = room(dry, 0.5)
        late = V.wpe_late(wet)
        out = V.late_suppress(wet - late, 0.5)
        gap, sp = ((tt % 1.2) > 0.95) & ((tt % 1.2) < 1.15), (tt % 1.2) < 0.8
        e = lambda y, m: 10 * np.log10((y[m].astype(np.float64) ** 2).mean() + 1e-20)
        self.assertLess(e(out, gap) - e(out, sp), e(wet, gap) - e(wet, sp) - 3)  # đuôi vang trong quãng ngắt hạ ≥ 3 dB so với lời
        self.assertLess(V.late_ratio(dry, V.wpe_late(dry)), V.late_ratio(wet, late) - 10)  # giọng khô: WPE gần như không bỏ gì
        hf = V.spectrum(out)[-3:] - V.spectrum(wet)[-3:]
        self.assertTrue(np.all(hf > -3), hf)  # dải cao (≥ 6 kHz) không mất quá 3 dB
        self.assertEqual(V.dry_mix({"rt": 0.2, "lrr": -20}, {"rt": 0.25, "lrr": -18}), 0)  # clip khô hơn voice off: không đụng
        self.assertEqual(V.dry_mix({"rt": 0.4, "lrr": -10}, {"rt": 0.15, "lrr": -20}), 1)

    def test_third_octave_bands(self):
        self.assertEqual(len(V.BANDS), 16)
        self.assertEqual(V.THIRD[0], 99)
        self.assertEqual(V.THIRD[-1], 16000)
        s = V.spectrum(speech(), None, V.THIRD)
        self.assertEqual(len(s), len(V.THIRD))

    def test_lufs_gating_and_gain(self):
        x = speech(level=0.3)
        p = np.repeat((x.astype(np.float64) ** 2)[:, None], 2, 1).sum(1)
        quiet = p * 10 ** (-12 / 10)
        a, b = V.lufs(p), V.lufs(quiet)
        self.assertAlmostEqual(a - b, 12, delta=0.05)
        both = np.concatenate([p, quiet])
        n = len(p)
        gains, meas = V.seg_gains(both, [(0, n), (n, 2 * n)], -16)
        self.assertAlmostEqual((meas[0] + gains[0]) - (meas[1] + gains[1]), 0, delta=0.01)
        self.assertIsNone(V.lufs(np.zeros(SR)))
        # đoạn không lời theo trung vị đoạn lời, không bị kéo riêng
        g2, _ = V.seg_gains(both, [(0, n), (n, 2 * n)], -16, [True, False])
        self.assertEqual(g2[1], g2[0])

    def test_envelope_fades_and_ramps(self):
        env = V.envelope([(0, 1000), (1000, 2000)], [0, -6], 3000, {(1, "out"): 0.02})
        self.assertAlmostEqual(env[500], 1, places=5)
        self.assertAlmostEqual(env[1500], 10 ** (-6 / 20), places=4)
        self.assertTrue(0.5 < env[1000] < 1)  # dốc 40 ms giữa hai clip, không nhảy bậc
        self.assertLess(env[1999], 0.05)  # fade ra ở chỗ nối voice off
        self.assertEqual(env[2500], 1)

    def test_settings_switch(self):
        self.assertIsNone(V.settings({"match": False}))
        self.assertIsNone(V.settings({"match": {"on": False}}))
        s = V.settings({})
        self.assertEqual(s["lufs"], -16)
        self.assertEqual(V.settings({"match": {"xfade": 0.5}})["xfade"], 0.06)

    @unittest.skipUnless(FF, "cần ffmpeg")
    def test_speech_track_by_content(self):
        d = tempfile.mkdtemp()
        try:
            t = np.arange(6 * SR) / SR
            V.write_wav(os.path.join(d, "a.wav"), speech(), SR)
            V.write_wav(os.path.join(d, "m.wav"), (0.1 * sum(np.sin(2 * np.pi * f * t) for f in (220, 330, 440))).astype(np.float32), SR)
            P = lambda p: os.path.join(d, p)
            self.assertTrue(V.is_speech_track({"id": "t9", "name": "Track 2", "items": [{"file": "a.wav", "in": 0, "out": 6}]}, P))
            self.assertFalse(V.is_speech_track({"id": "t9", "name": "Track 2", "items": [{"file": "m.wav", "in": 0, "out": 6}]}, P))
        finally:
            shutil.rmtree(d, ignore_errors=True)

    def test_speech_track_by_name(self):
        P = lambda p: p
        self.assertTrue(V.is_speech_track({"id": "vo", "items": []}, P))
        self.assertTrue(V.is_speech_track({"id": "t1", "name": "Voice off", "items": []}, P))
        self.assertTrue(V.is_speech_track({"id": "t2", "name": "Lồng tiếng EN", "items": []}, P))
        self.assertFalse(V.is_speech_track({"id": "t3", "name": "Nhạc phụ", "items": []}, P))
        self.assertFalse(V.is_speech_track({"id": "vo", "speech": False, "items": []}, P))


@unittest.skipIf(np is None or not FF, "cần numpy + ffmpeg")
class Mix(unittest.TestCase):
    """Dự án tổng hợp: clip quay tại chỗ (nhỏ, có vang) + voice off (to, khô) → sau khớp các đoạn lệch ≤ 1,5 LU."""

    def setUp(self):
        self.d = tempfile.mkdtemp()
        for name, x in (("clip.wav", room(speech(8, 130, seed=2, level=0.08), 0.5)), ("vo.wav", speech(14, 160, seed=5, level=0.6))):
            V.write_wav(os.path.join(self.d, name), np.repeat(x[:, None], 2, 1), SR, 2)

    def tearDown(self):
        shutil.rmtree(self.d, ignore_errors=True)

    def mix(self, match):
        tl = {"duration": 14, "clips": [{"audio": "clip.wav", "in": 0, "out": 4}, {"audio": "clip.wav", "in": 0, "out": 6, "mute": True},
                                         {"audio": "clip.wav", "in": 4, "out": 8}],
              "audio": {"mix": "mix.wav", "duck": False, "tracks": [{"id": "vo", "name": "Voice off", "items": [{"file": "vo.wav", "t0": 4, "in": 2, "out": 8}]}]}}
        if match is not None:
            tl["audio"]["match"] = match
        f = os.path.join(self.d, "timeline.json")
        with open(f, "w") as fh:
            json.dump(tl, fh)
        r = subprocess.run([sys.executable, "-X", "utf8", os.path.join(os.path.dirname(V.__file__), "mix_audio.py"), f], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        p = V.k_power(os.path.join(self.d, "mix.wav"))
        return [V.lufs(p, int((a + 0.1) * SR), int((b - 0.1) * SR)) for a, b in ((0, 4), (4, 10), (10, 14))], r.stdout

    def test_levels_match(self):
        before, _ = self.mix(False)
        after, log = self.mix(None)
        self.assertGreater(max(before) - min(before), 6, before)
        self.assertLessEqual(max(after) - min(after), 1.5, (after, log))
        self.assertIn("match:", log)
        self.assertRegex(log, r"khử vang giọng chính .*×(0\.[1-9]|1\.0)")  # clip có vang phòng, voice off khô → khử vang clip
        with open(os.path.join(self.d, "mix.wav.filter.txt"), encoding="utf-8") as fh:
            self.assertNotIn("afir", fh.read())  # voice off không bị thêm vang
        self.assertRegex(log, r"chỗ nối fade chéo 40 ms")
        self.assertTrue(any(f.startswith("vmatch_") for f in os.listdir(os.path.join(self.d, ".studio"))))
        _, log2 = self.mix(False)  # tắt: không còn dòng match
        self.assertNotIn("match:", log2)


if __name__ == "__main__":
    unittest.main()
