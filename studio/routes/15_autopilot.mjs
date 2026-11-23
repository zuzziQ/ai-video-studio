// Tự lái (references/autopilot.md): queue lane inside the Studio server (its own lane — never uses the interactive job slot),
// watch folders, phong cách dựng của thương hiệu (S19 M133, trước là hồ sơ kênh; sửa ở trang Thương hiệu), "Học từ chỉnh sửa".
//   GET  /api/autopilot/state                → {items, runner, settings, profiles, steps, kinds, learn}
//   POST /api/autopilot/enqueue {input, kind?, profile?, out?, opts?}
//   POST /api/autopilot/upload?name=&profile= (raw body = the video) → saved in <Kho của thương hiệu trong hồ sơ>/Nguon/, queued
//        (vào Nguon/ chứ không vào Nguon/Tha vao day/: thư mục canh sẽ nhận lại chính file này lần nữa)
//   POST /api/autopilot/item {id, action: cancel|retry|remove|up|down|reveal|open}
//   POST /api/autopilot/clear · /settings {…} · /agent {on} · /profile {action: save|default|reset, id, profile?} (id = thương hiệu / 'chung' / id hồ sơ cũ) · /learn
// Env AVS_NO_QUEUE=1 → no runner in this server (UI still edits the queue; `node scripts/queue.mjs run` executes it).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Runner, lockHolder, AVS_HOME, KINDS, khoInboxes, loadQueue, addItem, cancelItem, retryItem, removeItem, moveItem, clearDone, clearFailed, loadSettings, saveSettings, agentInstall, agentUninstall } from '../../scripts/queue.mjs';
import { getProfile, resolveStyleId, upsertProfile, setDefault, resetLearned, learnFromProject, stylesOut } from '../../scripts/profile.mjs';
import { STEPS } from '../../scripts/autopilot.mjs';
import { openPath, revealPath } from '../../scripts/platform.mjs';
import { uploadVideo } from './26_pick.mjs';
import { STAGE_ID } from '../../scripts/script_doc.mjs';

const VIDEO = /\.(mp4|mov|m4v|mkv|webm)$/i;
const rd = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

// S16 M121: id thương hiệu / sản phẩm từ trình duyệt: '' (theo hồ sơ / không), '__none' (không thương hiệu) hoặc id an toàn
const okRef = v => typeof v === 'string' && /^(|__none|[a-z0-9][a-z0-9_-]{0,63})$/.test(v);
// S17 M123: kịch bản chờ (POST /api/script/stage → id), '' = không kịch bản
const okScript = v => v === '' || (typeof v === 'string' && STAGE_ID.test(v));
export default ctx => {
  const runner = process.env.AVS_NO_QUEUE ? null : new Runner({ role: 'server', daemon: true, log: m => console.log(m) }).start();
  if (runner) for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => runner.stop()); // server.mjs exits after every route has cleaned up (Telegram bot, jobs)
  // S41 M275: another (older) Studio still holding queue.lock is the usual reason a new job type "does nothing": say which one
  if (runner) setTimeout(() => { const l = lockHolder(); if (l && !l.own) console.log(`Hàng đợi đang do ${l.role || 'runner'} pid ${l.pid}${l.port ? ` (cổng ${l.port})` : ''} giữ; Studio này nhận lại khi tiến trình đó tắt.`); }, 3000).unref();
  // "Học từ chỉnh sửa": when an open project has an AI delivery (Tự lái, AI dựng, Tự động — S19 M134 .studio/ai_result.json) and
  // the user saved it, compare with what AI delivered; the observation goes to the brand of the project's Kho.
  // S18 M131: mọi dự án đang mở (thanh tab M129), không chỉ dự án mặc định — timer chạy ngoài request nên ctx.project là
  // dự án mặc định; các tab khác lấy từ ctx.tabs.
  let learn = null; const seen = new Map();
  const openDirs = () => {
    const out = new Set(); if (ctx.project?.dir) out.add(ctx.project.dir); // tab lấy qua tabs.get (resolveProject), không tin thẳng file danh sách
    try { for (const t of ctx.tabs?.list() || []) { const pr = t.exists && ctx.tabs.get(t.id); if (pr) out.add(pr.dir); } } catch { /* danh sách tab lỗi: chỉ dự án mặc định */ }
    return [...out];
  };
  const tryLearn = (force, d = ctx.project?.dir) => {
    if (!d) return null;
    if (!fs.existsSync(path.join(d, '.studio/ai_result.json'))) { const ap = rd(path.join(d, '.studio/autopilot.json')); if (!ap || ap.state !== 'done') return null; }
    let mt = 0; try { mt = fs.statSync(path.join(d, 'timeline.json')).mtimeMs; } catch { return null; }
    if (!force && seen.get(d) === mt) return null;
    seen.set(d, mt);
    const r = learnFromProject(d);
    if (r.ok || force) learn = { ...r, dir: d, at: new Date().toISOString() };
    return r;
  };
  setInterval(() => { for (const d of openDirs()) try { tryLearn(false, d); } catch (e) { console.error('learn:', e.message); } }, 15000).unref();

  const profilesOut = stylesOut;
  const detail = it => {
    if (!it.project) return it;
    const ap = rd(path.join(it.project, '.studio/autopilot.json'));
    return ap ? { ...it, steps: ap.steps, learnedApplied: ap.learnedApplied } : it;
  };
  const reveal = f => { if (f && fs.existsSync(f)) revealPath(f); return !!f; };

  return async (req, res, p, u) => {
    if (!p.startsWith('/api/autopilot')) return false;
    const J = (o, c) => (ctx.json(res, o, c), true);
    try {
      if (p === '/api/autopilot/state') {
        const q = loadQueue();
        return J({ items: q.items.map(it => (it.state === 'running' || u.searchParams.get('id') === it.id ? detail(it) : it)), runner: runner ? runner.status() : { active: false, disabled: true },
          settings: loadSettings(), profiles: profilesOut(), steps: STEPS.map(([id, label, , req]) => ({ id, label, required: !!req })),
          kinds: Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, { name: v.name, ok: fs.existsSync(path.join(ctx.SKILL, 'scripts', v.script)) }])),
          learn, project: ctx.project ? { dir: ctx.project.dir, autopilot: !!rd(path.join(ctx.project.dir, '.studio/autopilot.json')) || fs.existsSync(path.join(ctx.project.dir, '.studio/ai_result.json')) } : null, home: AVS_HOME,
          kho: (() => { try { return khoInboxes().map(f => ({ in: f.in, kho: f.kho, brand: f.brand, profile: f.profile })); } catch { return []; } })() });
      }
      if (req.method !== 'POST') return false;
      if (p === '/api/autopilot/upload') {
        const profile = u.searchParams.get('profile') || undefined, name = path.basename(u.searchParams.get('name') || 'video.mp4');
        const pick = u.searchParams.get('brand') || '', product = u.searchParams.get('product') || ''; // S16 M121: chọn ở panel Tự lái
        const script = u.searchParams.get('script') || '';
        if (!okRef(pick) || !okRef(product)) return J({ error: 'thương hiệu / sản phẩm không hợp lệ' }, 400);
        if (!okScript(script)) return J({ error: 'kịch bản không hợp lệ' }, 400);
        if (!VIDEO.test(name)) return J({ error: 'Chỉ nhận tệp video (mp4, mov, m4v, mkv)' }, 400);
        let brand; try { brand = getProfile(profile).brand || ''; } catch (e) { return J({ error: e.message }, 404); } // hồ sơ lạ: báo trước khi chép
        if (pick) brand = pick === '__none' ? '' : pick;
        const r = await uploadVideo(req, brand, name);
        const it = addItem({ kind: 'autopilot', input: r.path, opts: { profile, brand: pick === '__none' ? '__none' : brand, ...(product ? { product } : {}), ...(script ? { script } : {}) }, source: 'upload' });
        it.title = name; return J({ ok: true, item: it });
      }
      const b = await ctx.body(req);
      if (p === '/api/autopilot/enqueue') {
        const kind = b.kind || 'autopilot';
        let input = String(b.input || b.video || '').trim().replace(/^~(?=[\\/])/, os.homedir()).replace(/^"(.*)"$/, '$1');
        if (kind !== 'topic') {
          if (!input) return J({ error: 'Nhập đường dẫn video' }, 400);
          input = path.resolve(input);
          if (!fs.existsSync(input)) return J({ error: `Không thấy ${input}` }, 404);
          if (kind === 'autopilot' && !(VIDEO.test(input) || fs.existsSync(path.join(input, 'timeline.json')))) return J({ error: 'Chỉ nhận tệp video hoặc thư mục dự án' }, 400);
        }
        const opts = { ...(b.opts || {}) }; if (b.profile) opts.profile = b.profile;
        for (const k of ['brand', 'product']) if (k in opts && !okRef(opts[k])) return J({ error: `opts.${k} không hợp lệ` }, 400); // vào tham số tiến trình con
        for (const k of ['brand', 'product']) if (k in b) { if (!okRef(b[k])) return J({ error: `${k} không hợp lệ` }, 400); if (b[k]) opts[k] = b[k]; }
        if ('script' in opts && !okScript(opts.script)) return J({ error: 'opts.script không hợp lệ' }, 400);
        if ('script' in b) { if (!okScript(b.script)) return J({ error: 'script không hợp lệ' }, 400); if (b.script) opts.script = b.script; }
        if (b.out) opts.out = path.resolve(String(b.out).replace(/^~(?=[\\/])/, os.homedir()).replace(/^"(.*)"$/, '$1'));
        return J({ ok: true, item: addItem({ kind, input, opts, source: b.source || 'ui' }) });
      }
      if (p === '/api/autopilot/item') {
        const it = loadQueue().items.find(x => x.id === b.id); if (!it) return J({ error: 'không thấy việc này' }, 404);
        const a = b.action;
        if (a === 'cancel') return J({ ok: cancelItem(it.id) });
        if (a === 'retry') return J({ ok: retryItem(it.id) });
        if (a === 'remove') return J({ ok: removeItem(it.id) });
        if (a === 'up' || a === 'down') return J({ ok: moveItem(it.id, a === 'up' ? -1 : 1) });
        if (a === 'reveal') return J({ ok: reveal(it.outputs?.[0] || it.project || it.input) });
        if (a === 'open') {
          if (!it.project || !fs.existsSync(path.join(it.project, 'timeline.json'))) return J({ error: 'Chưa có dự án để mở' }, 400);
          ctx.openProject(it.project); return J({ ok: true, dir: it.project });
        }
        return J({ error: 'hành động lạ' }, 400);
      }
      if (p === '/api/autopilot/clear') return J({ ok: true, removed: clearDone() });
      if (p === '/api/autopilot/clear-failed') return J({ ok: true, removed: clearFailed() });
      if (p === '/api/autopilot/settings') {
        // Typed patch only: a string spread into settings.watch used to land in autopilot.json as {"0":"s",…}.
        const patch = {}, obj = v => v && typeof v === 'object' && !Array.isArray(v);
        for (const k of ['notify', 'appDrop']) if (k in b) { if (typeof b[k] !== 'boolean') return J({ error: `${k} phải là true/false` }, 400); patch[k] = b[k]; }
        if ('profile' in b) { if (typeof b.profile !== 'string') return J({ error: 'profile phải là chuỗi' }, 400); patch.profile = b.profile; }
        for (const k of ['brand', 'product']) if (k in b) { if (!okRef(b[k])) return J({ error: `${k} không hợp lệ` }, 400); patch[k] = b[k]; }
        if (b.watch != null) {
          if (!obj(b.watch)) return J({ error: 'watch phải là object' }, 400);
          const w = {};
          if ('on' in b.watch) { if (typeof b.watch.on !== 'boolean') return J({ error: 'watch.on phải là true/false' }, 400); w.on = b.watch.on; }
          if ('folders' in b.watch) {
            const f = b.watch.folders, str = v => v == null || typeof v === 'string';
            if (!Array.isArray(f) || !f.every(x => obj(x) && typeof x.in === 'string' && str(x.done) && str(x.processed) && str(x.profile))) return J({ error: 'watch.folders phải là danh sách {in, done, processed, profile}' }, 400);
            w.folders = f;
          }
          patch.watch = w;
        }
        return J({ ok: true, settings: saveSettings(patch) });
      }
      if (p === '/api/autopilot/agent') return J(b.on ? await agentInstall() : await agentUninstall());
      if (p === '/api/autopilot/reveal') {
        const f = path.resolve(String(b.path || '').replace(/^~(?=[\\/])/, os.homedir()).replace(/^"(.*)"$/, '$1'));
        if (b.create) fs.mkdirSync(f, { recursive: true });
        if (!fs.existsSync(f)) return J({ error: 'Thư mục chưa có' }, 404);
        if (!fs.statSync(f).isDirectory() && !/\.(mp4|mov|m4v|mkv|jpe?g|png|txt|srt|json)$/i.test(f)) return J({ error: 'Chỉ mở thư mục hoặc file kết quả' }, 400);
        openPath(f); return J({ ok: true });
      }
      if (p === '/api/autopilot/profile') {
        const a = b.action;
        // S19 M133: mỗi thương hiệu một phong cách ('chung' = không thương hiệu); không còn tạo / nhân bản / xoá hồ sơ riêng.
        // id lạ → 404 (trước khi xem hành động), như khi còn hồ sơ kênh.
        const sid = typeof b.id === 'string' && b.id ? resolveStyleId(b.id) : null;
        if (['duplicate', 'delete', 'default', 'reset'].includes(a) && !sid) return J({ error: 'Không thấy thương hiệu / phong cách này' }, 404);
        if (a === 'duplicate' || a === 'delete') return J({ error: 'Mỗi thương hiệu một phong cách dựng: sửa ở trang Thương hiệu' }, 409);
        if (a === 'save') { const pr = b.profile && typeof b.profile === 'object' ? b.profile : {}; return J({ ok: true, profile: upsertProfile(pr), profiles: profilesOut() }); }
        if (a === 'default') { setDefault(sid); return J({ ok: true, profiles: profilesOut() }); }
        if (a === 'reset') { resetLearned(b.id); return J({ ok: true, profiles: profilesOut() }); }
        return J({ error: 'hành động lạ' }, 400);
      }
      if (p === '/api/autopilot/learn') { const r = tryLearn(true); return J(r ? { ...r, profiles: profilesOut() } : { ok: false, why: 'Dự án đang mở chưa có bản AI giao (AI dựng, Tự động hoặc Tự lái)' }); }
    } catch (e) { return J({ error: e.message }, e.status || 500); }
    return false;
  };
};
