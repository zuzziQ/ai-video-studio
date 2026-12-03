"""S45 M352: mép đảo lời của cut.py (cắt khoảng lặng) theo tiếng thật, cùng luật với studio/features/97_cutedges.core.js.

snap_islands(spans, voiced, words, drop) → spans mới. spans = [[s, e]] đảo lời (chữ whisper ± pad, theo giờ file nguồn); voiced =
[[a, b]] giây có tiếng (scripts/cut_edges.mjs đo, ngưỡng theo phân vị của chính file). Whisper ghi giờ sớm / muộn 0,26–0,7 s nên
pad 0,06 s quanh chữ hay cụt đầu / đuôi câu: mép rơi giữa tiếng thì lùi ≤ BACK về đầu tiếng (chừa LEAD), tiến ≤ FWD tới cuối tiếng
(chừa TAIL), không lấn sang chữ bị bỏ (--drop) và không qua đảo kề; rồi gộp đảo cách nhau ≤ join.
"""
LEAD, TAIL, BACK, FWD = 0.04, 0.06, 0.3, 0.6


def _inside(voiced, t, eps=0.02):
    for a, b in voiced:
        if a + eps < t < b - eps:
            return (a, b)
    return None


def snap_islands(spans, voiced, words=(), drop=(), join=0.12):
    if not voiced or not spans:
        return [list(x) for x in spans]
    dropped = [(float(words[i]["s"]), float(words[i]["e"])) for i in sorted(drop) if 0 <= i < len(words)]
    out = []
    for k, (s, e) in enumerate(spans):
        lo = spans[k - 1][1] if k else 0.0
        hi = spans[k + 1][0] if k + 1 < len(spans) else float("inf")
        for ds, de in dropped:  # chữ bị bỏ: không nới sang
            if de <= s + 1e-6:
                lo = max(lo, de + 0.03)
            if ds >= e - 1e-6:
                hi = min(hi, ds - 0.03)
        g = _inside(voiced, s)
        if g and s - g[0] <= BACK:
            s = max(lo, g[0] - LEAD, 0.0)
        g = _inside(voiced, e)
        if g and g[1] - e <= FWD:
            e = min(hi, g[1] + TAIL)
        out.append([round(s, 3), round(max(e, s), 3)])
    merged = []
    for s, e in out:
        if merged and s - merged[-1][1] <= join:
            merged[-1][1] = max(merged[-1][1], e)
        else:
            merged.append([s, e])
    return merged
