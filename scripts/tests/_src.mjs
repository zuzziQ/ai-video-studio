// Đọc file của repo cho test: luôn trả xuống dòng LF.
// Repo lưu LF (.gitattributes), nhưng bản làm việc trên Windows có thể thành CRLF khi một công cụ ghi lại file
// (script Python chế độ văn bản, subagent, trình soạn thảo). Test cắt hàm hay khớp regex có `\n` trên mã nguồn phải đọc
// qua readSrc, không gọi thẳng fs.readFileSync(..., 'utf8'): s99_readsrc.test.mjs chặn cách gọi thẳng.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** p: đường dẫn tuyệt đối, URL (file:), hoặc đường dẫn tương đối tính từ gốc repo. */
export function readSrc(p) {
  const f = p instanceof URL || path.isAbsolute(String(p)) ? p : path.join(ROOT, p);
  return fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
}
