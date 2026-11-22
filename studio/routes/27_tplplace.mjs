// S32 M231: graphic của mẫu né mặt đang nói và phụ đề (scripts/place_auto.mjs --tpl, cùng bộ giải với QC, nhóm grp dời nguyên khối).
// Studio gọi sau "Dùng mẫu" + Bám lời thoại (studio/features/27_tplplace.js): mẫu chỉ biết khung 9:16 / 16:9, không biết mặt và
// phụ đề của video này. Graphic người dùng đã sửa (_orig) và lớp nền (_base) không bị dời.
//   POST /api/tplplace → job "tplplace"; ghi timeline.json (ảnh chụp Lịch sử trước) khi có graphic được dời; job.out = {moved, left}
import fs from 'node:fs'; import path from 'node:path';

export default ctx => {
  const S = f => path.join(ctx.SKILL, 'scripts', f);
  return async (req, res, p) => {
    if (p !== '/api/tplplace' || req.method !== 'POST') return false;
    if (!ctx.project) return ctx.json(res, { error: 'Chưa mở dự án' }, 404), true;
    const ok = ctx.startJob('tplplace', async () => {
      const tlf = ctx.project.tlFile, sum = { moved: 0, left: [] };
      const { timeline, captions } = ctx.readProject();
      const hd = ctx.P('.studio/history'); fs.mkdirSync(hd, { recursive: true });
      fs.writeFileSync(path.join(hd, `${ctx.stamp()}_tplplace.json`), JSON.stringify({ timeline, captions }));
      ctx.job.step = 'Đặt graphic của mẫu né mặt và phụ đề'; ctx.job.progress = .02;
      await ctx.run('node', [S('place_auto.mjs'), tlf, '--tpl'], l => {
        const m = /^@@ ([\d.]+) (.*)$/.exec(l);
        if (m) { ctx.job.progress = +m[1]; ctx.job.step = m[2]; return; }
        try { const o = JSON.parse(l); if (o && o.moved != null) Object.assign(sum, o); } catch { /* dòng log */ }
      });
      ctx.job.out = sum;
      ctx.job.step = sum.moved ? `Đã dời ${sum.moved} graphic của mẫu khỏi mặt / phụ đề` : 'Graphic của mẫu không che mặt hay phụ đề';
    });
    return ctx.json(res, ok ? { ok: true } : { error: 'Đang có tác vụ khác chạy' }, ok ? 200 : 409), true;
  };
};
