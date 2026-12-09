#!/usr/bin/env node
// Lệnh giả của videowipe cho test S42 M272 (CI không cài videowipe). Tự viết, không lấy mã hay file mẫu của videowipe; chỉ theo
// hình dạng CLI / JSON đã ghi ở references/wipe.md: `clean <video> --preview -o <dir>` ghi wipe_plan.json, `clean <video> --plan <json>
// -o <dir>` ghi MP4 (tô đen vùng các track Xoá bằng ffmpeg drawbox) + benchmark.json { output_path }. `--version` báo lỗi như bản 0.11.1
// (không có cờ này), `--help` in usage. Biến môi trường:
//   FAKE_VW_LOG   file ghi lại argv (mỗi dòng một JSON)     FAKE_VW_FAIL=1  lỗi giữa chừng (sau khi đã ghi một phần)
//   FAKE_VW_SLEEP mili giây chờ trước khi làm (test huỷ)   FAKE_VW_PLAN    nội dung wipe_plan.json ghi thay (test plan lạ)
//   FAKE_VW_CPU=1 in dòng onnxruntime "Falling back to ['CPUExecutionProvider']" (M367: GPU rơi về CPU)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const a = process.argv.slice(2);
if (process.env.FAKE_VW_LOG) fs.appendFileSync(process.env.FAKE_VW_LOG, JSON.stringify(a) + '\n');
const usage = 'usage: videowipe [-h] {detext,clean,serve} ...\n\nSTTN-based video inpainting\n\npositional arguments:\n  {detext,clean,serve}\n    clean   Detect and remove text overlays\n';
if (a[0] === '--help' || a[0] === '-h') { process.stdout.write(usage); process.exit(0); }
if (a[0] !== 'clean') { process.stderr.write(usage + 'videowipe: error: unrecognized arguments: ' + a.join(' ') + '\n'); process.exit(2); }
const opt = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
const video = a[1], out = opt('-o');
if (!video || !out || !fs.existsSync(video)) { process.stderr.write('videowipe: input video not found\n'); process.exit(1); }
if (process.env.FAKE_VW_SLEEP) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, +process.env.FAKE_VW_SLEEP);
fs.mkdirSync(out, { recursive: true });
const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=width,height,nb_read_packets,r_frame_rate', '-of', 'json', video], { encoding: 'utf8' })).streams[0];
const W = probe.width, H = probe.height, F = +probe.nb_read_packets, [fn, fd] = probe.r_frame_rate.split('/').map(Number);

if (a.includes('--preview')) {
  for (let i = 0; i <= 100; i += 50) process.stderr.write(`Detecting: ${i}%|${'#'.repeat(i / 10)}| ${i}/100\r`);
  const plan = process.env.FAKE_VW_PLAN ?? JSON.stringify({
    kind: 'wipe_plan', schema_version: 1,
    source: { basename: path.basename(video), sha256: 'fake', width: W, height: H, fps: fn / fd, frame_count: F },
    request: {}, temporal_resolution: { sample_count: 3, max_gap_frames: 1, max_boundary_error_frames: 0, coarse: false },
    mask_asset: { filename: 'wipe_plan_masks.npz', sha256: 'fake' },
    tracks: [
      { id: 'sub-1', type: 'subtitle', label: 'Phụ đề dưới', action: 'remove', bbox: [Math.round(W * 0.1), Math.round(H * 0.8), Math.round(W * 0.9) - 1, Math.round(H * 0.9) - 1],
        confidence: 0.93, presence_fraction: 1, decision_reason: 'fake', segments: [[0, F]], mask_key: 'm1' },
      { id: 'logo-1', type: 'watermark', label: 'Góc phải', action: 'keep', bbox: [Math.round(W * 0.7), Math.round(H * 0.05), Math.round(W * 0.95) - 1, Math.round(H * 0.12) - 1],
        confidence: 0.81, presence_fraction: 0.5, decision_reason: 'fake', segments: [[0, Math.max(1, Math.floor(F / 2))]], mask_key: 'm2' },
    ],
    warnings: [],
  }, null, 2);
  fs.writeFileSync(path.join(out, 'wipe_plan.json'), plan);
  fs.writeFileSync(path.join(out, 'wipe_plan_masks.npz'), 'fake');
  if (process.env.FAKE_VW_FAIL) { process.stderr.write('videowipe: detection crashed\n'); process.exit(1); }
  process.exit(0);
}
if (process.env.FAKE_VW_CPU) process.stderr.write("[W:onnxruntime] Failed to create CUDAExecutionProvider. Falling back to ['CPUExecutionProvider'] and retrying.\n");
// M367 `clean <video> -m <mask.png> -o <dir>`: không dò; tô đen chỗ mặt nạ trắng (mặt nạ phải cùng cỡ video), ghi <tên>_no_sub.mp4 + benchmark.json
const maskFile = opt('-m') ?? opt('--mask');
if (maskFile) {
  if (!fs.existsSync(maskFile)) { process.stderr.write('videowipe: mask not found\n'); process.exit(1); }
  const m = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'json', maskFile], { encoding: 'utf8' })).streams[0];
  if (m.width !== W || m.height !== H) { process.stderr.write(`videowipe: mask size ${m.width}x${m.height} != video ${W}x${H}\n`); process.exit(1); }
  const dst = path.join(out, path.basename(video, path.extname(video)) + '_no_sub.mp4');
  if (process.env.FAKE_VW_FAIL) { fs.writeFileSync(dst + '.part', 'x'); process.stderr.write('Inpainting: 40%|####| 4/10\rvideowipe: CUDA out of memory\n'); process.exit(1); }
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', video, '-loop', '1', '-i', maskFile, '-filter_complex',
    `color=c=black:s=${W}x${H}[k];[1:v]format=gray[m];[k][m]alphamerge[a];[0:v][a]overlay=shortest=1,format=yuv420p`,
    '-frames:v', String(F), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', dst]);
  fs.writeFileSync(path.join(out, 'benchmark.json'), JSON.stringify({ output_path: dst, backend: 'fake', mask: true }));
  process.stderr.write('Inpainting: 100%|##########| 10/10\n');
  process.exit(0);
}
const planFile = opt('--plan');
if (!planFile) { process.stderr.write('videowipe: fake supports only --preview, -m and --plan\n'); process.exit(1); }
const plan = JSON.parse(fs.readFileSync(planFile, 'utf8'));
if (plan.kind !== 'wipe_plan') { process.stderr.write('videowipe: invalid plan\n'); process.exit(1); }
const rm = plan.tracks.filter(t => t.action === 'remove');
if (!rm.length) { process.stderr.write('videowipe: plan has no remove tracks\n'); process.exit(1); }
const dst = path.join(out, path.basename(video, path.extname(video)) + '_no_sub.mp4');
fs.writeFileSync(dst + '.part', 'x');
if (process.env.FAKE_VW_FAIL) { process.stderr.write('Inpainting: 40%|####| 4/10\rvideowipe: CUDA out of memory\n'); process.exit(1); }
const vf = rm.map(t => `drawbox=x=${t.bbox[0]}:y=${t.bbox[1]}:w=${t.bbox[2] - t.bbox[0] + 1}:h=${t.bbox[3] - t.bbox[1] + 1}:color=black:t=fill`).join(',');
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', video, '-vf', vf, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', dst]);
fs.rmSync(dst + '.part');
fs.writeFileSync(path.join(out, 'benchmark.json'), JSON.stringify({ output_path: dst, backend: 'fake' }));
process.stderr.write('Inpainting: 100%|##########| 10/10\n');
