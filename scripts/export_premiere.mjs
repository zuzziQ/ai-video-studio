#!/usr/bin/env node
// S40 M261: xuất dự án Studio sang Premiere Pro bằng XML FCP7 (xmeml v5), không ghi .prproj:
//   node scripts/export_premiere.mjs <timeline.json> [--out <thư mục>] [--no-bake] [--png]
// → <out>/<tên>_ae/premiere.xml, dùng chung assets/ với gói After Effects (scripts/export_ae.mjs; file đã có thì giữ).
// V1 = clip chính (cắt in/out, tốc độ, scale cover, lật, âm lượng); V2… = mỗi cảnh / nhóm grp một video alpha dựng bằng engine
// (ProRes 4444, thiếu encoder → chuỗi PNG), xếp track theo thứ tự lớp; A1… = giọng, nhạc (fade bằng keyframe), sfx, track
// âm thanh; bản mix engine là track tắt. Phụ đề: captions.srt (Premiere: File → Import). Premiere: File → Import → premiere.xml.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mapTimeline, toSrt } from './export_ae_map.mjs';
import { slug, makeEnv, probe, stageFootage, renderBakes, hasProres } from './export_ae.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(here, '..');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r3 = v => Math.round(v * 1000) / 1000;
const lin = db => r3(Math.min(3.98109, Math.max(1e-5, Math.pow(10, db / 20)))); // Audio Levels FCP7: hệ số tuyến tính

// cảnh → đơn vị overlay: mỗi nhóm grp một video, mỗi cảnh lẻ một video; giờ như gói AE (đuôi phong bì 0.32 s)
export function overlayUnits(tl) {
  const D = +tl.duration || 0, units = [], byGrp = new Map();
  (tl.scenes || []).forEach((s, i) => {
    if (s.hidden) return;
    if (s.grp) { if (!byGrp.has(s.grp)) { const u = { name: `Nhóm ${s.grp_name || s.grp}`, scenes: [] }; byGrp.set(s.grp, u); units.push(u); } byGrp.get(s.grp).scenes.push(i); }
    else units.push({ name: `#${i + 1} ${s.type}`, scenes: [i] });
  });
  return units.map((u, j) => {
    const ss = u.scenes.map(i => tl.scenes[i]), t0 = Math.min(...ss.map(s => s.t0)), t1 = Math.max(...ss.map(s => s.t1)) + .32;
    return { id: `p${j + 1}`, name: u.name, scene: u.scenes[0], scenes: u.scenes, t0: r3(t0), t1: r3(D ? Math.min(D, t1) : t1), file: `assets/p${j + 1}_${slug(ss[0].type)}.mov`, reason: 'overlay Premiere' };
  });
}
// track cho overlay: thứ tự lớp từ dưới lên, mỗi đơn vị nằm trên mọi đơn vị trước nó đang chồng giờ
export function assignTracks(units) {
  const placed = [];
  for (const u of units) {
    const below = placed.filter(p => p.t0 < u.t1 && u.t0 < p.t1).map(p => p.track);
    placed.push({ ...u, track: below.length ? Math.max(...below) + 1 : 0 });
  }
  return placed;
}

// mô tả gói AE + overlay → chuỗi sequence cho buildXmeml
export function sequenceFrom(desc, tl, overlays, o = {}) {
  const fps = desc.fps, fr = t => Math.round(t * fps), main = desc.comps[0], files = {}, F = id => desc.footage.find(f => f.id === id);
  const info = o.info || (() => ({}));
  const file = (rel, extra = {}) => { if (!files[rel]) files[rel] = { id: `file-${Object.keys(files).length + 1}`, rel, ...info(rel), ...extra }; return files[rel]; };
  const video = [[]], audio = [];
  const atrack = name => { let t = audio.find(x => x.name === name); if (!t) { t = { name, items: [] }; audio.push(t); } return t; };
  const dbOf = v => (v && typeof v === 'object' ? v : { t: null, v: [v ?? 0] });
  for (const L of main.layers) {
    if (L.type !== 'footage' || !/^Clip \d/.test(L.name)) continue;
    const f = F(L.src), sp = 100 / (L.stretch || 100), srcIn = (L.in - (L.start ?? 0)) * sp;
    const it = { name: L.name, file: file(f.file, { kind: f.kind }), start: fr(L.in), end: fr(L.out), in: fr(srcIn), out: fr(srcIn + (L.out - L.in) * sp), speed: sp,
      scale: Math.abs(L.anim.s[1]), flip: L.anim.s[0] < 0, approx: L.approx };
    video[0].push(it);
    if (f.kind !== 'seq' && L.audio && L.audio.db !== null) atrack('Giọng').items.push({ ...it, db: dbOf(L.audio.db || 0), link: true });
  }
  for (const u of overlays) {
    while (video.length <= u.track + 1) video.push([]);
    const n = Math.max(1, Math.round((u.t1 - u.t0) * fps));
    video[u.track + 1].push({ name: u.name, file: file(u.file, { frames: n, alpha: true, seq: !!u.sequence }), start: fr(u.t0), end: fr(u.t0) + n, in: 0, out: n, speed: 1, scale: 100, alpha: true });
  }
  for (const L of main.audio || []) {
    const f = F(L.src), sp = 100 / (L.stretch || 100), srcIn = (L.in - (L.start ?? 0)) * sp;
    const tn = /^Giọng/.test(L.name) ? 'Giọng' : /^Nhạc/.test(L.name) ? 'Nhạc' : /^SFX/.test(L.name) ? 'SFX' : /^Bản mix/.test(L.name) ? 'Bản mix engine (tắt)' : 'Track';
    atrack(tn).items.push({ name: L.name, file: file(f.file, { kind: f.kind }), start: fr(L.in), end: fr(L.out), in: fr(srcIn), out: fr(srcIn + (L.out - L.in) * sp), speed: sp,
      db: dbOf(L.db), t0: L.in, enabled: L.enabled !== false });
  }
  for (const t of audio) { t.enabled = t.items.some(x => x.enabled !== false); t.items.sort((a, b) => a.start - b.start); }
  for (const t of video) t.sort((a, b) => a.start - b.start);
  return { name: desc.name || tl.title || 'Studio', w: desc.w, h: desc.h, fps, dur: fr(desc.dur), video: video.filter((t, i) => i === 0 || t.length), audio, files: Object.values(files), root: o.root || '' };
}

const pathurl = (root, rel) => {
  const abs = path.resolve(root || '.', rel).replace(/\\/g, '/');
  return `file://localhost${abs.startsWith('/') ? '' : '/'}${encodeURI(abs).replace(/#/g, '%23').replace(/\?/g, '%3F')}`;
};
const rate = fps => `<rate><timebase>${Math.round(fps)}</timebase><ntsc>${Math.abs(fps - Math.round(fps)) > .01 ? 'TRUE' : 'FALSE'}</ntsc></rate>`;
const param = (id, name, value, extra = '') => `<parameter authoringApp="PremierePro"><parameterid>${id}</parameterid><name>${name}</name>${extra}<value>${value}</value></parameter>`;

// chuỗi sequence → XML FCP7 (xmeml v5)
export function buildXmeml(S) {
  const seen = new Set(), R = rate(S.fps);
  const fileXml = (f, withAudio) => {
    if (seen.has(f.id)) return `<file id="${f.id}"/>`;
    seen.add(f.id);
    const dur = f.frames || Math.max(1, Math.round((f.dur || S.dur / S.fps) * S.fps));
    const v = f.audioOnly ? '' : `<video><samplecharacteristics>${R}<width>${f.w || S.w}</width><height>${f.h || S.h}</height><anamorphic>FALSE</anamorphic><pixelaspectratio>square</pixelaspectratio><fielddominance>none</fielddominance>${f.alpha ? '<alphatype>straight</alphatype>' : ''}</samplecharacteristics></video>`;
    const a = withAudio || f.hasAudio ? `<audio><samplecharacteristics><depth>16</depth><samplerate>48000</samplerate></samplecharacteristics><channelcount>${f.channels || 2}</channelcount></audio>` : '';
    return `<file id="${f.id}"><name>${esc(path.basename(f.rel))}</name><pathurl>${esc(pathurl(S.root, f.rel))}</pathurl>${R}<duration>${dur}</duration><media>${v}${a}</media></file>`;
  };
  let cid = 0;
  const motion = it => `<filter><effect><name>Basic Motion</name><effectid>basic</effectid><effectcategory>motion</effectcategory><effecttype>motion</effecttype><mediatype>video</mediatype>` +
    `${param('scale', 'Scale', r3(it.scale), '<valuemin>0</valuemin><valuemax>1000</valuemax>')}${param('center', 'Center', '<horiz>0</horiz><vert>0</vert>')}${param('rotation', 'Rotation', 0, '<valuemin>-8640</valuemin><valuemax>8640</valuemax>')}</effect></filter>` +
    (it.flip ? '<filter><effect><name>Horizontal Flip</name><effectid>Horizontal Flip</effectid><effectcategory>Transform</effectcategory><effecttype>filter</effecttype><mediatype>video</mediatype></effect></filter>' : '') +
    `<filter><effect><name>Opacity</name><effectid>opacity</effectid><effectcategory>motion</effectcategory><effecttype>motion</effecttype><mediatype>video</mediatype>${param('opacity', 'opacity', 100, '<valuemin>0</valuemin><valuemax>100</valuemax>')}</effect></filter>`;
  const speed = it => (Math.abs(it.speed - 1) > 1e-3 ? `<filter><effect><name>Time Remap</name><effectid>timeremap</effectid><effectcategory>motion</effectcategory><effecttype>motion</effecttype><mediatype>video</mediatype>${param('speed', 'speed', r3(it.speed * 100), '<valuemin>-100000</valuemin><valuemax>100000</valuemax>')}${param('reverse', 'reverse', 'FALSE')}${param('frameblending', 'frameblending', 'FALSE')}</effect></filter>` : '');
  const level = it => {
    const d = it.db, keys = d.t ? d.t.map((t, i) => `<keyframe><when>${Math.round(it.in + (t - it.t0) * S.fps * it.speed)}</when><value>${lin(d.v[i])}</value></keyframe>`).join('') : '';
    return `<filter><effect><name>Audio Levels</name><effectid>audiolevels</effectid><effectcategory>audiolevels</effectcategory><effecttype>audiolevels</effecttype><mediatype>audio</mediatype>${param('level', 'Level', lin(d.v[0]), `<valuemin>0.00001</valuemin><valuemax>3.98109</valuemax>${keys}`)}</effect></filter>`;
  };
  const clip = (it, media) => {
    const id = `clipitem-${++cid}`, f = it.file;
    return `<clipitem id="${id}"><name>${esc(it.name)}</name><enabled>${it.enabled === false ? 'FALSE' : 'TRUE'}</enabled><duration>${f.frames || Math.max(it.out, Math.round((f.dur || 0) * S.fps))}</duration>${R}` +
      `<start>${it.start}</start><end>${it.end}</end><in>${it.in}</in><out>${it.out}</out>${fileXml(f, media === 'audio')}` +
      (media === 'audio' ? `<sourcetrack><mediatype>audio</mediatype><trackindex>1</trackindex></sourcetrack>${speed(it)}${level(it)}` : `${it.alpha ? '<alphatype>straight</alphatype>' : ''}${speed(it)}${motion(it)}`) + '</clipitem>';
  };
  const vtracks = S.video.map(t => `<track>${t.map(it => clip(it, 'video')).join('')}<enabled>TRUE</enabled><locked>FALSE</locked></track>`).join('');
  const atracks = S.audio.map(t => `<track>${t.items.map(it => clip(it, 'audio')).join('')}<enabled>${t.enabled ? 'TRUE' : 'FALSE'}</enabled><locked>FALSE</locked><outputchannelindex>1</outputchannelindex></track>`).join('');
  return '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n<xmeml version="5">\n' +
    `<sequence id="sequence-1"><name>${esc(S.name)}</name><duration>${S.dur}</duration>${R}<timecode>${R}<string>00:00:00:00</string><frame>0</frame><displayformat>NDF</displayformat></timecode>` +
    `<media><video><format><samplecharacteristics>${R}<width>${S.w}</width><height>${S.h}</height><anamorphic>FALSE</anamorphic><pixelaspectratio>square</pixelaspectratio><fielddominance>none</fielddominance></samplecharacteristics></format>${vtracks}</video>` +
    `<audio><numOutputChannels>2</numOutputChannels><format><samplecharacteristics><depth>16</depth><samplerate>48000</samplerate></samplecharacteristics></format>${atracks}</audio></media></sequence>\n</xmeml>\n`;
}

// xmeml chỉ nhận đường dẫn tuyệt đối: chép gói sang máy / thư mục khác thì chạy relink để mọi <pathurl> trỏ assets/ của thư mục
// hiện tại. Luật thay (JS ở đây, PowerShell / sh trong gói làm y hệt): phần trước "/assets/" của pathurl thay bằng URL thư mục gói.
export const folderUrl = dir => pathurl(dir, '.').replace(/\/\.?$/, '');
export const relinkXml = (xml, rootUrl) => xml.replace(/<pathurl>file:\/\/localhost\/[^<]*?\/assets\//g, `<pathurl>${rootUrl}/assets/`);
const RELINK_PS1 = `# relink.ps1 - AI Video Studio: tro moi <pathurl> cua premiere.xml vao assets/ canh file nay (chay sau khi chep goi)
$ErrorActionPreference = 'Stop'
$xml = Join-Path $PSScriptRoot 'premiere.xml'
$p = ($PSScriptRoot -replace '\\\\', '/')
$enc = [System.Uri]::EscapeUriString($p).Replace('#', '%23').Replace('?', '%3F')
if (-not $enc.StartsWith('/')) { $enc = '/' + $enc }
$root = 'file://localhost' + $enc
$utf8 = New-Object System.Text.UTF8Encoding $false
$s = [System.IO.File]::ReadAllText($xml, $utf8)
$n = ([regex]::Matches($s, '<pathurl>file://localhost/[^<]*?/assets/')).Count
$s = [regex]::Replace($s, '<pathurl>file://localhost/[^<]*?/assets/', { param($m) '<pathurl>' + $root + '/assets/' })
[System.IO.File]::WriteAllText($xml, $s, $utf8)
Write-Host "relink: $n duong dan -> $root/assets/"
`;
const RELINK_CMD = '@echo off\r\npowershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0relink.ps1"\r\npause\r\n';
const RELINK_SH = `#!/bin/sh
# relink.sh - AI Video Studio (macOS / Linux): tro moi <pathurl> cua premiere.xml vao assets/ canh file nay
cd "$(dirname "$0")" || exit 1
root="file://localhost$(pwd | sed -e 's/%/%25/g' -e 's/ /%20/g' -e 's/#/%23/g')"
sed -i.bak -E "s#<pathurl>file://localhost/[^<]*/assets/#<pathurl>$root/assets/#g" premiere.xml && rm -f premiere.xml.bak
echo "relink -> $root/assets/"
`;
export function writeRelink(outDir) {
  fs.writeFileSync(path.join(outDir, 'relink.ps1'), RELINK_PS1.replace(/\n/g, '\r\n'));
  fs.writeFileSync(path.join(outDir, 'relink.cmd'), RELINK_CMD);
  fs.writeFileSync(path.join(outDir, 'relink.sh'), RELINK_SH, { mode: 0o755 });
  const rd = path.join(outDir, 'README.txt'), note = '\nPremiere (premiere.xml)\n- File > Import > premiere.xml; phu de: import captions.srt.\n- Chep goi sang may / thu muc khac: chay relink.cmd (Windows) hoac relink.sh (macOS) truoc khi import,\n  vi XML FCP7 chi nhan duong dan tuyet doi. Neu van bao Missing media: Link Media > Locate mot file trong assets/,\n  bat "Relink others automatically".\n';
  const cur = fs.existsSync(rd) ? fs.readFileSync(rd, 'utf8') : '';
  if (!cur.includes('relink.cmd')) fs.writeFileSync(rd, cur + note);
}

export async function exportPremiere(tlPath, o = {}) {
  const log = o.log || (m => console.error(`[export_premiere] ${m}`));
  const tlAbs = path.resolve(tlPath), tlDir = path.dirname(tlAbs), tl = JSON.parse(fs.readFileSync(tlAbs, 'utf8'));
  let captions = tl.captions;
  if (typeof captions === 'string') { const f = path.resolve(tlDir, captions); captions = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : []; }
  const name = tl.title || path.basename(tlDir), env = makeEnv(tlDir, tl);
  const desc = mapTimeline(tl, { captions, css: fs.readFileSync(path.join(ROOT, 'engine', 'style.css'), 'utf8'), env, name });
  desc.name = name;
  const outDir = path.join(o.out ? path.resolve(o.out) : path.join(tlDir, 'out'), `${slug(path.basename(tlDir))}_ae`);
  fs.mkdirSync(path.join(outDir, 'assets'), { recursive: true });
  await stageFootage(desc, env, outDir, log);
  const units = assignTracks(overlayUnits(tl));
  if (o.bake === false) log(`--no-bake: ${units.length} overlay không dựng (clip trong XML báo thiếu file)`);
  else await renderBakes({ ...desc, bakes: units }, tl, tlDir, outDir, { png: o.png, log });
  const info = rel => {
    const abs = path.join(outDir, rel), p = fs.existsSync(abs) ? probe(abs) : null;
    return p ? { w: p.w, h: p.h, dur: p.dur, hasAudio: p.hasAudio, audioOnly: !p.w, channels: p.channels || 0 } : {};
  };
  const S = sequenceFrom(desc, tl, units.map(u => (u.sequence ? { ...u } : u)), { info, root: outDir });
  fs.writeFileSync(path.join(outDir, 'premiere.xml'), buildXmeml(S));
  if (!fs.existsSync(path.join(outDir, 'captions.srt'))) fs.writeFileSync(path.join(outDir, 'captions.srt'), toSrt(captions));
  writeRelink(outDir);
  const nClips = S.video.reduce((a, t) => a + t.length, 0) + S.audio.reduce((a, t) => a + t.items.length, 0);
  log(`xong → ${path.join(outDir, 'premiere.xml')} (${S.video.length} track hình, ${S.audio.length} track tiếng, ${nClips} clip, ${units.length} overlay${hasProres() && !o.png ? ' ProRes 4444' : ' PNG'})`);
  return { outDir, seq: S };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), opt = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  if (!a[0] || a[0].startsWith('--')) { console.error('dùng: node scripts/export_premiere.mjs <timeline.json> [--out dir] [--no-bake] [--png]'); process.exit(2); }
  exportPremiere(a[0], { out: opt('--out'), bake: !a.includes('--no-bake'), png: a.includes('--png') }).catch(e => { console.error(e.stack || e); process.exit(1); });
}
