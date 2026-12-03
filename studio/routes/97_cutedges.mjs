// S45 M352 · Mép cắt theo tiếng thật (lõi studio/features/97_cutedges.core.js, đo tiếng scripts/cut_edges.mjs, feature 97_cutedges.js).
//   POST /api/cut/edges {files: ["media/a.mp4", …]} → { an: { "media/a.mp4": { voiced, env, dur, words? } | null } }
//        phân tích tiếng của file nguồn trong dự án đang mở (tối đa 60 file; đường dẫn tương đối, không ra ngoài thư mục dự án).
//        Lần đầu một file chưa có cache Ghép cảnh thì giải mã ffmpeg (vài giây), sau đó đọc cache .studio/cut_edges/.
//   POST /api/cut/check {tl: {fps, clips, audio: {tracks}}, caps} → { issues, counts, line } (S45 M353, scripts/cut_check.mjs) kiểm
//        cắt ghép của timeline đang sửa (chưa lưu cũng được): clip / khúc voice off có file ngoài thư mục dự án bị bỏ trước khi đo.
import path from 'node:path';
import { analysesFor } from '../../scripts/cut_edges.mjs';
import { checkProject, countKinds, cutLine } from '../../scripts/cut_check.mjs';

const inside = (dir, f) => {
  if (typeof f !== 'string' || !f || f.length > 400 || path.isAbsolute(f) || /(^|[\\/])\.\.([\\/]|$)/.test(f)) return false;
  const r = path.relative(dir, path.resolve(dir, f));
  return !!r && !r.startsWith('..') && !path.isAbsolute(r);
};

export default ctx => async (req, res, p) => {
  if (p !== '/api/cut/edges' && p !== '/api/cut/check') return false;
  const J = (o, c) => (ctx.json(res, o, c), true);
  if (req.method !== 'POST') return false;
  try {
    const dir = ctx.project?.dir; if (!dir) return J({ error: 'Chưa mở dự án' }, 400);
    const b = await ctx.body(req);
    if (p === '/api/cut/check') {
      const t = b?.tl && typeof b.tl === 'object' ? b.tl : {}, ok = x => x && typeof x === 'object';
      const clips = (Array.isArray(t.clips) ? t.clips : []).filter(ok).slice(0, 400).map(c => (typeof c.audio === 'string' && !inside(dir, c.audio) ? { ...c, audio: null } : c));
      const tracks = (Array.isArray(t.audio?.tracks) ? t.audio.tracks : []).filter(ok).slice(0, 20).map(tr => ({ ...tr, items: (Array.isArray(tr.items) ? tr.items : []).filter(it => ok(it) && inside(dir, it.file)).slice(0, 200) }));
      const r = await checkProject(dir, { tl: { fps: +t.fps || 30, clips, audio: { tracks } }, caps: Array.isArray(b.caps) ? b.caps : [] });
      return J({ issues: r.before, counts: countKinds(r.before), line: cutLine(r.before) });
    }
    const files = (Array.isArray(b?.files) ? b.files : []).filter(f => inside(dir, f)).slice(0, 60);
    const m = await analysesFor(dir, files), an = {};
    for (const f of files) an[f] = m.get(f) || null;
    return J({ an });
  } catch (e) { return J({ error: e.message }, 500); }
};
