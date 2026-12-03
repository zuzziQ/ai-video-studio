// yt-dlp giả cho scripts/tests/refs_store.test.mjs (chạy qua AVS_FAKE_YTDLP, CI không cài yt-dlp, không gọi mạng).
//   --flat-playlist -J ... -- <tab>  → JSON kênh; số video = nội dung file $FAKE_YT_N (mặc định 3), id v<N>..v1 (mới nhất trước)
//   -o <dir>/video.%(ext)s -- <url> → ghi <dir>/video.mp4; url có "fail" → lỗi như yt-dlp; url có "slow" → chờ 30 s (để test huỷ)
import fs from 'node:fs';
const a = process.argv.slice(2), url = a[a.indexOf('--') + 1] || '';
if (a.includes('--version')) { console.log('2026.10.26'); process.exit(0); }
if (url.includes('fail')) { console.error('ERROR: [fake] Unable to download: HTTP Error 403'); process.exit(1); }
if (a.includes('--flat-playlist')) {
  if (/\/streams$/.test(url)) { console.error('ERROR: [fake] This channel does not have a streams tab'); process.exit(1); }
  const n = +(process.env.FAKE_YT_N && fs.existsSync(process.env.FAKE_YT_N) ? fs.readFileSync(process.env.FAKE_YT_N, 'utf8') : 3), shorts = /\/shorts$/.test(url);
  const entries = Array.from({ length: n }, (_, i) => ({ _type: 'url', ie_key: 'Youtube', id: `${shorts ? 's' : 'v'}${n - i}`, title: `Video ${shorts ? 'ngắn ' : ''}số ${n - i}`,
    url: `https://www.youtube.com/watch?v=${n - i}`, duration: shorts ? 30 : 300 + i, view_count: (n - i) === 2 ? 50000 : 1000 * (i + 1),
    thumbnails: [{ url: `https://i.ytimg.com/vi/v${n - i}/hq720.jpg`, width: 360, height: 202 }] }));
  console.log(JSON.stringify({ id: 'UCfake', channel: 'Kênh Giả', channel_id: 'UCfake', uploader_id: '@kenhgia', channel_follower_count: 12345, _type: 'playlist', entries }));
  process.exit(0);
}
const o = a[a.indexOf('-o') + 1];
if (url.includes('slow')) await new Promise(r => setTimeout(r, 30000));
console.log('[download]  50.0% of 1.00MiB');
fs.writeFileSync(o.replace('%(ext)s', 'mp4'), 'fake mp4 ' + url);
console.log('[download] 100% of 1.00MiB');
