// S40 M261: XML Premiere (FCP7 xmeml) — overlay theo cảnh / nhóm, xếp track, clip cắt + tốc độ, âm lượng dB → hệ số.
// Không mở Chrome / ffmpeg: bake overlay nghiệm thu trên máy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mapTimeline } from '../export_ae_map.mjs';
import { overlayUnits, assignTracks, sequenceFrom, buildXmeml, relinkXml, folderUrl } from '../export_premiere.mjs';
import { audioNormArgs } from '../export_ae.mjs';

// XML hợp lệ ở mức cần: mọi thẻ mở có thẻ đóng đúng thứ tự, thuộc tính có ngoặc kép, không ký tự & trần
function wellFormed(xml) {
  const body = xml.replace(/^<\?xml[^>]*\?>\s*<!DOCTYPE[^>]*>\s*/, ''), stack = [];
  assert.ok(!/&(?!(amp|lt|gt|quot|apos|#\d+);)/.test(body), 'có & chưa thoát');
  for (const m of body.matchAll(/<(\/?)([A-Za-z][\w:-]*)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>/g)) {
    if (m[1]) assert.equal(stack.pop(), m[2], `thẻ đóng ${m[2]} lệch`);
    else if (!m[4]) stack.push(m[2]);
  }
  assert.deepEqual(stack, [], 'thẻ chưa đóng');
  assert.equal(body.replace(/<[^>]*>/g, '').includes('<'), false);
  return true;
}
const count = (xml, re) => (xml.match(re) || []).length;

const TL = () => ({
  width: 1080, height: 1920, fps: 30, duration: 12, title: 'Thử & "Premiere"',
  clips: [{ src: 'media/a.mp4', in: 1, out: 5, speed: 2 }, { src: 'media/b.mp4', in: 0, out: 10, volume: .5 }],
  scenes: [
    { type: 'text', t0: 1, t1: 3, lines: [{ t: 1, text: 'A', y: 400 }] },
    { type: 'icon', t0: 2, t1: 4, grp: 'g', grp_name: 'Nhóm 1' },
    { type: 'shape', t0: 2.5, t1: 5, grp: 'g', shape: 'rect' },
    { type: 'shape', t0: 8, t1: 9, shape: 'rect' },
    { type: 'shape', t0: 0, t1: 1, hidden: true },
  ],
  audio: { music: [{ t0: 0, t1: 12, mood: 'tech', gain: -20 }], sfx: [{ t: 2, name: 'pop', gain: -6 }], mix: 'work/mix.wav' },
});
const ENV = { exists: () => true, hasVideo: p => /\.mp4$/.test(p), probe: p => (/tech/.test(p) ? { dur: 30 } : /pop/.test(p) ? { dur: .5 } : { w: 1080, h: 1920, dur: 20 }), findLib: (k, n) => `/lib/${n}.mp3` };

test('overlay: mỗi nhóm một video, cảnh lẻ một video, xếp track theo lớp', () => {
  const u = assignTracks(overlayUnits(TL()));
  assert.deepEqual(u.map(x => [x.name, x.scenes.join(','), x.t0, x.t1, x.track]), [
    ['#1 text', '0', 1, 3.32, 0], ['Nhóm Nhóm 1', '1,2', 2, 5.32, 1], ['#4 shape', '3', 8, 9.32, 0]]);
  assert.match(u[1].file, /^assets\/p2_icon\.mov$/);
});

test('XML FCP7: hợp lệ, đúng track / clip, cắt + tốc độ + âm lượng', () => {
  const tl = TL(), desc = mapTimeline(tl, { env: ENV, name: tl.title });
  desc.name = tl.title;
  const S = sequenceFrom(desc, tl, assignTracks(overlayUnits(tl)), { root: 'C:/goi', info: rel => (/\.mp3|\.wav/.test(rel) ? { audioOnly: true, dur: 30 } : /\.mp4/.test(rel) ? { w: 1080, h: 1920, dur: 20, hasAudio: true } : {}) });
  const xml = buildXmeml(S);
  assert.ok(wellFormed(xml));
  assert.match(xml, /<name>Thử &amp; &quot;Premiere&quot;<\/name>/);
  // V1 clip, V2–V3 overlay; A: giọng (2 clip), nhạc, sfx, bản mix (tắt)
  assert.equal(S.video.length, 3);
  assert.deepEqual(S.video.map(t => t.length), [2, 2, 1]);
  assert.deepEqual(S.audio.map(t => [t.name, t.items.length, t.enabled]), [['Giọng', 2, true], ['Nhạc', 1, true], ['SFX', 1, true], ['Bản mix engine (tắt)', 1, false]]);
  assert.equal(count(xml, /<track>/g), 3 + 4);
  assert.equal(count(xml, /<clipitem /g), 5 + 5);
  // clip 1: nguồn 1–5 s tốc độ 2 → 2 s trên timeline
  const c1 = S.video[0][0];
  assert.deepEqual([c1.start, c1.end, c1.in, c1.out], [0, 60, 30, 150]);
  assert.match(xml, /<parameterid>speed<\/parameterid><name>speed<\/name><valuemin>-100000<\/valuemin><valuemax>100000<\/valuemax><value>200<\/value>/);
  // clip 2: nối sau clip 1, âm lượng 0.5 → -6 dB → hệ số 0.5
  const c2 = S.video[0][1];
  assert.deepEqual([c2.start, c2.end, c2.in], [60, 360, 0]);
  assert.match(xml, /<value>0\.5<\/value><\/parameter><\/effect><\/filter><\/clipitem>/);
  // nhạc -20 dB → 0.1, có keyframe fade; file nhắc lại lần hai bằng id
  assert.match(xml, /<value>0\.1<\/value>/);
  assert.ok(count(xml, /<keyframe>/g) >= 4);
  assert.equal(count(xml, /<file id="file-1">/g), 1);
  assert.ok(count(xml, /<file id="file-1"\/>/g) >= 1, 'giọng clip 1 dùng lại file của hình');
  // đường dẫn tuyệt đối theo máy chạy (Windows: /C:/goi/…, Linux CI: /<cwd>/C:/goi/…)
  assert.match(xml, /<pathurl>file:\/\/localhost\/(?:[^<]*\/)?goi\/assets\/p2_icon\.mov<\/pathurl>/);
  assert.match(xml, /<alphatype>straight<\/alphatype>/);
  assert.match(xml, /<width>1080<\/width><height>1920<\/height>/);
});

// Premiere 2022 không relink được file mono khi XML ghi 2 kênh ("different channel type"): ghi số kênh thật, và lúc chép asset
// đưa audio về stereo 48 kHz
test('số kênh audio: XML ghi đúng file, asset mono / 44.1 kHz được chuẩn hoá', () => {
  const tl = TL(), desc = mapTimeline(tl, { env: ENV });
  const S = sequenceFrom(desc, tl, [], { root: '/goi', info: rel => (/\.mp4/.test(rel) ? { w: 674, h: 1198, dur: 20, hasAudio: true, channels: 1 } : { audioOnly: true, dur: 30, channels: 2 }) });
  const xml = buildXmeml(S);
  assert.match(xml, /a\.mp4<\/name>.*?<channelcount>1<\/channelcount>/);
  assert.match(xml, /tech\.mp3<\/name>.*?<channelcount>2<\/channelcount>/);
  assert.ok(!xml.includes('${'), 'không còn chuỗi template chưa thay');
  assert.deepEqual(audioNormArgs('assets/f2_aroll.mp4', { hasAudio: true, channels: 1, rate: 48000 }), ['-map', '0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-ac', '2', '-ar', '48000']);
  assert.deepEqual(audioNormArgs('a.mp3', { hasAudio: true, channels: 2, rate: 44100 }).slice(4, 7), ['-c:a', 'libmp3lame', '-b:a']);
  assert.equal(audioNormArgs('a.wav', { hasAudio: true, channels: 2, rate: 48000 }), null);
  assert.equal(audioNormArgs('a.mp4', { hasAudio: false }), null);
});

test('relink: mọi pathurl trỏ assets/ của thư mục gói mới', () => {
  const xml = '<file><pathurl>file://localhost/C:/Users/Z/AppData/Local/Temp/q_ae/assets/f1.mp4</pathurl></file><pathurl>file://localhost/Users/a/q_ae/assets/p1_icon.mov</pathurl>';
  const root = folderUrl(process.platform === 'win32' ? 'D:/máy khác #1/q_ae' : '/máy khác #1/q_ae');
  assert.match(root, /^file:\/\/localhost\/.*m%C3%A1y%20kh%C3%A1c%20%231\/q_ae$/);
  const out = relinkXml(xml, root);
  assert.equal(out.match(/<pathurl>/g).length, 2);
  assert.equal(out.split(`<pathurl>${root}/assets/`).length - 1, 2);
});