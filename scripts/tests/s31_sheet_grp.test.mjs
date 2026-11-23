// S31 M224: cảnh theo kịch bản (_sheet, bảng dựng) cũng rã thành nhóm element như graphic AI (explodePlan). Mỗi phần giữ _sheet + _script
// (ghi chú kịch bản, báo cáo "theo kịch bản"); dựng lại sau khi sửa dòng kịch bản thay cả nhóm, nhóm có một phần sửa tay giữ nguyên cả nhóm;
// áp kế hoạch (server = client) chạy GroupCore.remapGroups trên bản sao. Loại không bộ chuyển / bộ chuyển ra một phần giữ module như cũ.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { readSrc } from './_src.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '../..');
const E = await import('../ai_edit.mjs');
const B = await import('../script_build.mjs');
const GroupCore = createRequire(import.meta.url)('../../studio/features/88_group.core.js');

const TL = () => ({ width: 1080, height: 1920, duration: 30, pack: 'slate', caption_style: 'slate', title: 'x',
  scenes: [{ type: 'frame_grid', t0: 0, t1: 30, _ai: true, _base: true }], audio: { music: [], sfx: [] } });
const cta = (seg, text) => ({ type: 'kinetic_cta', t0: 26, t1: 29.5, text, _ai: true, _sheet: seg, _script: { id: `${seg}:chu:0`, kind: 'CHỮ', text, note: 'chữ trên khung' } });
const plan = (scenes, script = true) => ({ pack: 'slate', caption_style: 'slate', captions: [], sfx: [], music: null, scenes, dropped: [], cuts: [],
  ...(script ? { script: { total: 1, done: 1, req: [] } } : {}) });

test('explodePlan: cảnh theo kịch bản có bộ chuyển → nhóm, mỗi phần giữ _sheet + _script; báo cáo kịch bản vẫn đếm', () => {
  const p = plan([{ type: 'frame_grid', t0: 0, t1: 30, _ai: true, _base: true }, cta(3, 'THEO DÕI NGAY'),
    { type: 'media_card', t0: 5, t1: 8, screen: { broll: { id: 'x' } }, _ai: true, _sheet: 1, _script: { id: '1:broll:1', kind: 'B-ROLL' } },
    { type: 'stat_card', t0: 10, t1: 12, value: '50%', _ai: true, _sheet: 2 }]);
  assert.equal(E.explodePlan(p, TL()), 1);
  const parts = p.scenes.filter(s => s.xpl === 'kinetic_cta');
  assert.ok(parts.length > 1, 'rã ra nhiều phần');
  assert.ok(parts.every(s => s.grp === parts[0].grp && s.grp_name && s._ai && s._sheet === 3 && s._script?.id === '3:chu:0'));
  // media_card không lines: bộ chuyển chỉ ra một phần (module giữ, C44) → không thành nhóm một phần, giữ module như cũ
  assert.deepEqual(p.scenes.filter(s => !s.xpl).map(s => s.type), ['frame_grid', 'media_card', 'stat_card']);
  assert.ok(!p.scenes.find(s => s.type === 'media_card').grp);
  const rep = B.scriptReport([{ id: '3:chu:0', seg: 3, kind: 'CHỮ', text: 'x' }], p, {});
  assert.equal(rep.done, 1);
});

test('explodePlan: bộ chuyển lỗi hoặc tham số lạ thì giữ module theo kịch bản như cũ', () => {
  const p = plan([{ ...cta(0, 'A'), size: 'to' }, { ...cta(1, 'B'), y: 'giữa' }, { ...cta(2, 'C'), t0: 29, t1: 27 }]);
  E.explodePlan(p, TL()); // cỡ chữ / vị trí không phải số, thời gian ngược: bộ chuyển ra số không hữu hạn → giữ module
  const before = JSON.stringify(plan([{ ...cta(0, 'A'), size: 'to' }, { ...cta(1, 'B'), y: 'giữa' }, { ...cta(2, 'C'), t0: 29, t1: 27 }]).scenes);
  assert.ok(p.scenes.every(s => !s.xpl && s.type === 'kinetic_cta'), JSON.stringify(p.scenes.map(s => s.type)));
  assert.equal(JSON.stringify(p.scenes), before);
});

// bản client của applyPlan (studio/features/20_ai.js), như s27_m194.test.mjs
function client(tl, caps, pl) {
  const src = readSrc(path.join(ROOT, 'studio/features/20_ai.js'));
  const a = src.indexOf('  const userM = m =>'), b = src.indexOf('  // S13 · M104: what the placement step did');
  return new Function('S', 'TL', 'CAP', src.slice(a, b) + '\n;applyPlan(JSON.parse(JSON.stringify(arguments[3])), { noUndo: true }); return CAP;')({ pushUndo() {}, changed() {} }, tl, caps, pl);
}
const norm = tl => JSON.parse(JSON.stringify(tl.scenes));
const built = (text, tl) => { const p = plan([cta(3, text)]); E.explodePlan(p, tl); return p; };

test('applyPlan: dựng lại sau khi sửa dòng kịch bản thay cả nhóm; một phần sửa tay giữ cả nhóm; server = client; remapGroups', () => {
  globalThis.GroupCore = GroupCore;
  try {
    const s = TL(), c = TL();
    const p1 = built('THEO DÕI NGAY', s);
    E.applyPlan(s, [], structuredClone(p1)); client(c, [], p1);
    assert.deepEqual(norm(c), norm(s));
    const g1 = s.scenes.filter(x => x.xpl === 'kinetic_cta');
    assert.ok(g1.length > 1 && g1.every(x => x.grp && x.grp === g1[0].grp));
    // sửa dòng kịch bản → dựng lại: nhóm cũ thay bằng nhóm mới (chữ mới), không nhân đôi, không trùng id
    const p2 = built('ĐĂNG KÝ KÊNH', s);
    E.applyPlan(s, [], structuredClone(p2)); client(c, [], p2);
    assert.deepEqual(norm(c), norm(s));
    const g2 = s.scenes.filter(x => x.xpl === 'kinetic_cta');
    assert.equal(g2.length, g1.length);
    assert.equal(new Set(g2.map(x => x.grp)).size, 1);
    assert.ok(JSON.stringify(g2).includes('ĐĂNG KÝ') && !JSON.stringify(g2).includes('THEO DÕI'));
    // một phần sửa tay → cả nhóm là bản sửa tay: dựng lại giữ nguyên cả nhóm, không thêm nhóm mới cùng đoạn
    for (const tl of [s, c]) tl.scenes.find(x => x.xpl === 'kinetic_cta')._orig = { moved: 1 };
    const keep = JSON.stringify(norm(s).filter(x => x.xpl));
    const p3 = built('CHỮ KHÁC', s);
    E.applyPlan(s, [], structuredClone(p3)); client(c, [], p3);
    assert.deepEqual(norm(c), norm(s));
    assert.equal(JSON.stringify(norm(s).filter(x => x.xpl)), keep);
    // chỉ sửa chữ của phần text (Studio ghi _orig lên dòng, không lên scene) → vẫn giữ cả nhóm
    const u = TL(), v = TL(), r1 = built('MỘT', u);
    E.applyPlan(u, [], structuredClone(r1)); client(v, [], r1);
    for (const tl of [u, v]) { const x = tl.scenes.find(y => y.xpl === 'kinetic_cta' && y.type === 'text'); x.lines[0].text = 'SỬA TAY'; x.lines[0]._orig = { text: 'MỘT' }; }
    const r2 = built('HAI', u);
    E.applyPlan(u, [], structuredClone(r2)); client(v, [], r2);
    assert.deepEqual(norm(v), norm(u));
    assert.ok(JSON.stringify(norm(u)).includes('SỬA TAY') && !JSON.stringify(norm(u)).includes('HAI'));
    // bản sao kế hoạch áp lần nữa (cùng id nhóm trong kế hoạch) không trỏ vào nhóm đang có: remapGroups cấp id mới
    const t = TL(), q = built('A B', t);
    E.applyPlan(t, [], structuredClone(q));
    for (const x of t.scenes) if (x.xpl) x._orig = {}; // giữ nhóm cũ
    const q2 = structuredClone(q); for (const x of q2.scenes) x._sheet = 4; // cùng id nhóm, đoạn khác
    E.applyPlan(t, [], q2);
    const ids = [...new Set(t.scenes.filter(x => x.xpl).map(x => x.grp))];
    assert.equal(ids.length, 2, 'hai nhóm, id khác nhau');
  } finally { delete globalThis.GroupCore; }
});
