"""S45 M352: cut.py cắt khoảng lặng nới mép đảo lời theo tiếng thật (scripts/cut_snap.py)."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from cut_snap import snap_islands  # noqa: E402


class CutSnap(unittest.TestCase):
    def test_tail_cut_inside_speech_extends_to_voice_end(self):
        # whisper ghi chữ cuối kết thúc 2.0, tiếng thật kéo tới 2.35: pad 0.06 làm cụt đuôi
        out = snap_islands([[0.94, 2.06]], [[1.0, 2.35]])
        self.assertAlmostEqual(out[0][1], 2.41, places=2)
        self.assertAlmostEqual(out[0][0], 0.94, places=2)  # mép vào ở chỗ lặng: giữ

    def test_no_voiced_keeps_spans(self):
        self.assertEqual(snap_islands([[1, 2]], []), [[1, 2]])

    def test_does_not_swallow_dropped_word(self):
        words = [{"w": "a", "s": 1.0, "e": 1.5}, {"w": "ờ", "s": 1.6, "e": 1.9}, {"w": "b", "s": 2.5, "e": 3.0}]
        out = snap_islands([[0.94, 1.56], [2.44, 3.06]], [[1.0, 1.95], [2.4, 3.1]], words, {1})
        self.assertLessEqual(out[0][1], 1.57 + 1e-9)

    def test_islands_merge_after_extension(self):
        out = snap_islands([[0.9, 1.5], [1.8, 2.5]], [[1.0, 1.75], [1.8, 2.5]], join=0.12)
        self.assertEqual(len(out), 1)


class ClipFade(unittest.TestCase):
    def test_afi_afo_become_afade(self):
        import speed_curve as sc
        g = sc.clip_graph({"in": 1.0, "out": 3.0, "afi": 0.03, "afo": 0.03}, "0:a", "p0", 2.0)[0]
        self.assertIn("afade=t=in:st=0:d=0.030", g)
        self.assertIn("afade=t=out:st=1.970:d=0.030", g)
        self.assertNotIn("afade", sc.clip_graph({"in": 1.0, "out": 3.0}, "0:a", "p0", 2.0)[0])


if __name__ == "__main__":
    unittest.main()
