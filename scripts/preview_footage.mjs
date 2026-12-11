// Footage "trơn" để dựng preview thư viện: một khung xám phẳng thay cho video, kèm phụ đề mẫu, để thẻ Đồ hoạ / Mẫu
// chỉ hiện đúng đồ hoạ. Dùng chung cho mọi preview nên mọi thẻ cùng một nền.
// usage: node scripts/preview_footage.mjs <outDir>
//   rồi: node scripts/thumbs.mjs <outDir>/timeline.json
//        node scripts/build_templates.mjs <outDir>
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const out = process.argv[2] && path.resolve(process.argv[2]);
if (!out) { console.error('usage: node scripts/preview_footage.mjs <outDir>'); process.exit(1); }
const BG = '0x2c2d33'; // xám trung tính: chữ trắng và thẻ đen đều nổi (cùng họ với --stage-* của Studio)
const FPS = 30, DUR = 30, N = FPS * DUR;
const frames = path.join(out, 'work', 'frames');
fs.mkdirSync(frames, { recursive: true });
const first = path.join(frames, '00001.jpg');
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=${BG}:s=720x1280`, '-frames:v', '1', '-q:v', '3', first]);
for (let i = 2; i <= N; i++) fs.copyFileSync(first, path.join(frames, String(i).padStart(5, '0') + '.jpg'));

const words = 'đây là phụ đề mẫu của video để bạn xem kiểu chữ và nhịp hiện lên trên khung hình'.split(' ');
const captions = [];
for (let t = 0, k = 0; t < DUR - 2; t += 2, k += 4) {
  const w = Array.from({ length: 4 }, (_, i) => ({ w: words[(k + i) % words.length], t0: +(t + i * .45).toFixed(2), t1: +(t + (i + 1) * .45).toFixed(2) }));
  captions.push({ t0: t, t1: t + 1.9, text: w.map(x => x.w).join(' '), words: w });
}
fs.writeFileSync(path.join(out, 'captions.json'), JSON.stringify(captions));
fs.writeFileSync(path.join(out, 'timeline.json'), JSON.stringify({
  width: 720, height: 1280, fps: FPS, duration: DUR, captions: 'captions.json',
  aroll: { frames: 'work/frames/%05d.jpg', count: N }, scenes: [],
}, null, 1));
console.log(out);
