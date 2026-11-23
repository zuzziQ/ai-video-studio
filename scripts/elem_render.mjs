// S37: dựng thử spec element riêng (cảnh celem) bằng engine headless — cùng openEngine / engineInit / engineShot của
// POST /api/elem/shots (scripts/ai_qc.mjs). Dùng cho vòng tự sửa của Claude dựng element (scripts/elem_make.mjs refineRound,
// route studio/routes/72_celem.mjs) và cho thước đo scripts/elem_bench.mjs.
//   renderSpecs(variants, { brand, frame, bg }) → [Buffer PNG vùng element + lề | null]
//   Mỗi phương án đặt giữa khung thiết kế (720×1280 dọc / 1280×720 ngang), rộng tối đa 600 px theo tỉ lệ spec, trên nền trơn.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openEngine, engineInit, engineShot } from './ai_qc.mjs';
import { CELEM } from './elem_make.mjs';

export const PAD = 16;
export function cardFor(spec, [DW, DH]) {
  const k = Math.min(600 / spec.w, (DH * 0.6) / spec.h, DW * 0.85 / spec.w), w = spec.w * k, h = spec.h * k;
  return { x: Math.round((DW - w) / 2), y: Math.round((DH - h) / 2), w: Math.round(w), h: Math.round(h) };
}
export function timelineFor(v, { brand = {}, frame = { w: 1080, h: 1920 }, bg = '#26282D', card } = {}) {
  const vert = frame.h >= frame.w, D = vert ? [720, 1280] : [1280, 720];
  return { width: vert ? 1080 : 1920, height: vert ? 1920 : 1080, duration: 6, fps: 30, caption_style: 'none', brand, scenes: [
    { type: 'celem', t0: 0, t1: 6, card: { x: 0, y: 0, w: D[0], h: D[1] }, spec: { v: 1, name: 'nền', w: D[0], h: D[1], in: 'none', layers: [{ k: 'rect', x: 0, y: 0, w: D[0], h: D[1], fill: bg }] } },
    { type: 'celem', t0: 0, t1: 6, card: card || cardFor(v.spec, D), spec: v.spec, text: v.text || '' }] };
}
// E: engine đã mở (bench dùng lại một Chrome); không có thì mở rồi đóng
export async function renderSpecs(variants, o = {}, E0 = null) {
  const E = E0 || await openEngine(fs.mkdtempSync(path.join(os.tmpdir(), 'avs-erender-')), { scale: 2 / 3 });
  try {
    const out = [];
    for (const v of variants) {
      try {
        const tl = timelineFor(v, o), c = tl.scenes[1].card, [W, H] = (tl.height > tl.width ? [720, 1280] : [1280, 720]);
        await E.page.bringToFront();
        await engineInit(E, tl, []);
        await engineShot(E, Math.min(5, CELEM.settle(v.spec) + 0.3), null, false);
        const x = Math.max(0, c.x - PAD), y = Math.max(0, c.y - PAD);
        out.push(Buffer.from(await E.page.screenshot({ type: 'png', clip: { x, y, width: Math.min(W - x, c.w + 2 * PAD), height: Math.min(H - y, c.h + 2 * PAD) } })));
      } catch { out.push(null); }
    }
    return out;
  } finally { if (!E0) await E.browser.close().catch(() => {}); }
}
