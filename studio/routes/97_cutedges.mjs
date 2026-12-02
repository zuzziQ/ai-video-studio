// S45 M352 · Mép cắt theo tiếng thật (lõi studio/features/97_cutedges.core.js, đo tiếng scripts/cut_edges.mjs, feature 97_cutedges.js).
//   POST /api/cut/edges {files: ["media/a.mp4", …]} → { an: { "media/a.mp4": { voiced, env, dur, words? } | null } }
//        phân tích tiếng của file nguồn trong dự án đang mở (tối đa 60 file; đường dẫn tương đối, không ra ngoài thư mục dự án).
//        Lần đầu một file chưa có cache Ghép cảnh thì giải mã ffmpeg (vài giây), sau đó đọc cache .studio/cut_edges/.
import path from 'node:path';
import { analysesFor } from '../../scripts/cut_edges.mjs';

const inside = (dir, f) => {
  if (typeof f !== 'string' || !f || f.length > 400 || path.isAbsolute(f) || /(^|[\\/])\.\.([\\/]|$)/.test(f)) return false;
  const r = path.relative(dir, path.resolve(dir, f));
  return !!r && !r.startsWith('..') && !path.isAbsolute(r);
};

export default ctx => async (req, res, p) => {
  if (p !== '/api/cut/edges') return false;
  const J = (o, c) => (ctx.json(res, o, c), true);
  if (req.method !== 'POST') return false;
  try {
    const dir = ctx.project?.dir; if (!dir) return J({ error: 'Chưa mở dự án' }, 400);
    const b = await ctx.body(req), files = (Array.isArray(b?.files) ? b.files : []).filter(f => inside(dir, f)).slice(0, 60);
    const m = await analysesFor(dir, files), an = {};
    for (const f of files) an[f] = m.get(f) || null;
    return J({ an });
  } catch (e) { return J({ error: e.message }, 500); }
};
