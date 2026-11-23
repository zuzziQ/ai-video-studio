// Style Lab nguồn video (S38 M255, references/style-lab.md mục 1): khoảng giây --from/--to, link video qua yt-dlp (tuỳ chọn,
// không bắt buộc cài), ảnh sản phẩm --product. Hàm thuần (parse*, *Args) có test ở scripts/tests/s38_stylelab_segment.test.mjs.
import fs from 'node:fs'; import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

// "13" · "13.5" · "0:13" · "1:02:03" · "13s" → giây (số ≥ 0); rỗng → null; sai → NaN
export function parseTime(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : NaN;
  const s = String(v).trim().replace(',', '.').replace(/s$/i, '');
  if (!s) return null;
  if (!/^\d+(?:\.\d+)?$|^\d+(?::\d{1,2}){1,2}(?:\.\d+)?$/.test(s)) return NaN;
  return s.split(':').reduce((a, x) => a * 60 + +x, 0);
}

// { from, to } (giây) hoặc null khi không có khoảng; lỗi rõ ràng khi sai. to = null nghĩa là đến hết video.
export function parseRange(from, to, dur = null) {
  const a = parseTime(from), b = parseTime(to);
  if (a == null && b == null) return null;
  if (Number.isNaN(a)) throw new Error(`"Từ giây" không hợp lệ: ${from} (ví dụ 13 hoặc 0:13)`);
  if (Number.isNaN(b)) throw new Error(`"Đến giây" không hợp lệ: ${to} (ví dụ 25 hoặc 0:25)`);
  const f = a ?? 0;
  if (b != null && b <= f) throw new Error(`"Đến giây" (${b}) phải lớn hơn "Từ giây" (${f})`);
  if (b != null && b - f < 1) throw new Error('Đoạn phải dài ít nhất 1 giây');
  if (dur != null && f >= dur) throw new Error(`"Từ giây" (${f}) vượt độ dài video (${Math.round(dur * 10) / 10} s)`);
  const t = b != null && dur != null ? Math.min(b, dur) : b;
  return { from: f, to: t };
}

export const isUrl = s => /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(String(s || '').trim());

// ffmpeg cắt đoạn chính xác theo khung (seek trước -i rồi mã hoá lại; -t thay -to để không lệ thuộc mốc thời gian của input)
export function segmentArgs(src, range, out) {
  const a = ['-v', 'error', '-y'];
  if (range.from > 0) a.push('-ss', String(range.from));
  a.push('-i', src);
  if (range.to != null) a.push('-t', String(+(range.to - range.from).toFixed(3)));
  a.push('-map', '0:v:0', '-map', '0:a:0?', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out);
  return a;
}
export function cutSegment(src, range, out) {
  execFileSync('ffmpeg', segmentArgs(src, range, out), { stdio: ['ignore', 'ignore', 'pipe'] });
  if (!fs.existsSync(out) || fs.statSync(out).size < 1000) throw new Error('Cắt đoạn video không ra file (kiểm tra khoảng giây)');
  return out;
}

// yt-dlp: tải video ≤ 1080p về <dir>/source.<ext>; URL đứng sau "--" để không bị hiểu là tuỳ chọn.
// YouTube cần JS runtime giải "n challenge" (gói yt-dlp-ejs); bản mặc định chỉ bật deno nên chỉ rõ node đang chạy Studio.
export const YTDLP_UPDATE = 'pip install -U "yt-dlp[default]"';
export function ytdlpArgs(url, dir, node = process.execPath) {
  return ['--no-playlist', '--no-progress', '--restrict-filenames', '--js-runtimes', `node:${node}`, '-f', 'bv*[height<=1080]+ba/b[height<=1080]/b', '--merge-output-format', 'mp4',
    '-o', path.join(dir, 'source.%(ext)s'), '--', url];
}
export const YTDLP_MISSING = 'Máy chưa có yt-dlp nên chưa tải được link. Cài yt-dlp (https://github.com/yt-dlp/yt-dlp, ví dụ "pip install yt-dlp" hoặc "winget install yt-dlp") hoặc tự tải video về rồi chọn file.';
// Bản yt-dlp dạng YYYY.MM.DD: cũ quá 90 ngày thì coi là cũ (site đổi luồng nhanh, bản cũ hay bị 403)
export function ytdlpStale(version, now = Date.now(), days = 90) {
  const m = /^(\d{4})\.(\d{1,2})\.(\d{1,2})/.exec(String(version || '').trim());
  if (!m) return false;
  return now - Date.UTC(+m[1], +m[2] - 1, +m[3]) > days * 864e5;
}
export function findYtDlp() {
  const cands = [process.env.YTDLP_BIN, 'yt-dlp', 'yt-dlp.exe'].filter(Boolean);
  for (const c of cands) { const r = spawnSync(c, ['--version'], { encoding: 'utf8', timeout: 15000, windowsHide: true }); if (r.status === 0) return { bin: c, version: r.stdout.trim() }; }
  const py = spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['-m', 'yt_dlp', '--version'], { encoding: 'utf8', timeout: 15000, windowsHide: true });
  if (py.status === 0) return { bin: process.platform === 'win32' ? 'python' : 'python3', pre: ['-m', 'yt_dlp'], version: py.stdout.trim() };
  return null;
}
export function download(url, dir) {
  const y = findYtDlp();
  if (!y) throw new Error(YTDLP_MISSING);
  const r = spawnSync(y.bin, [...(y.pre || []), ...ytdlpArgs(url, dir)], { encoding: 'utf8', timeout: 15 * 60e3, windowsHide: true });
  const f = fs.readdirSync(dir).filter(n => /^source\.(mp4|mkv|webm|mov)$/.test(n)).map(n => path.join(dir, n))[0];
  if (r.status !== 0 || !f) throw new Error('yt-dlp không tải được link: ' + (String(r.stderr || '').split('\n').filter(l => /ERROR/.test(l)).pop() || `mã ${r.status}`).slice(0, 300) + '. Thử cập nhật yt-dlp ("' + YTDLP_UPDATE + '") hoặc tự tải video về rồi chọn file.');
  return f;
}

// Ảnh sản phẩm (PNG tách nền, tối đa 3) → <work>/product_N.png, giữ nền trong suốt, cạnh dài ≤ 1280 px
export const MAX_PRODUCTS = 3;
export const productList = v => String(v || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, MAX_PRODUCTS);
export function copyProducts(list, work, warn = console.error) {
  const out = [];
  for (const f of list) {
    const dst = `product_${out.length + 1}.png`;
    try {
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', f, '-vf', "scale='if(gt(iw,ih),min(1280,iw),-2)':'if(gt(iw,ih),-2,min(1280,ih))'", '-frames:v', '1', '-pix_fmt', 'rgba', path.join(work, dst)], { stdio: ['ignore', 'ignore', 'pipe'] });
      out.push(dst);
    } catch { warn('bỏ ảnh sản phẩm không đọc được: ' + f); }
  }
  return out;
}

// Chuẩn bị video cho style_analyze.py: link → tải (yt-dlp), khoảng giây → cắt ra <work>/segment.mp4.
// Trả { file, src, segment } (segment = { from, to, dur } khi có cắt; src = file/link gốc người dùng đưa).
export function prepareSource(src, work, range, { probeDur = probeDuration } = {}) {
  let file = src;
  if (isUrl(src)) { fs.mkdirSync(path.join(work, 'source'), { recursive: true }); file = download(src.trim(), path.join(work, 'source')); }
  else if (!src || !fs.existsSync(src)) throw new Error('Không thấy video tham chiếu: ' + src);
  if (!range) return { file, src, segment: null };
  const dur = probeDur ? probeDur(file) : null;
  const r = parseRange(range.from, range.to, dur);
  const out = cutSegment(file, r, path.join(work, 'segment.mp4'));
  const to = r.to ?? dur;
  return { file: out, src, segment: { from: r.from, to: to ?? null, dur: to != null ? +(to - r.from).toFixed(2) : null } };
}
export function probeDuration(f) {
  try { return +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', f], { encoding: 'utf8' }).trim() || null; } catch { return null; }
}
