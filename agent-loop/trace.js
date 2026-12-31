import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Khóa API, token, JWT, khóa riêng, chuỗi kết nối có mật khẩu, số thẻ, và "mật khẩu là ..."
const KHOA = /sk-[\w-]{12,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|AIza[\w-]{30,}|AKIA[A-Z0-9]{12,}|xox[abprs]-[\w-]{10,}|eyJ[\w-]{6,}\.[\w-]+\.[\w-]+|-----BEGIN[^-]*PRIVATE KEY-----[\s\S]*|\w+:\/\/[^\s:/@]+:[^\s@]+@|(?<![\w-])\d{4}([ -]?)\d{4}\1\d{4}\1\d{1,7}(?![\w-])/g;
const TU = 'mật khẩu|mat khau|mật mã|password|passwd|mã pin|mã otp|api[ _-]?key|access[ _-]?token|secret';
const GAN = new RegExp(`(${TU})([^\\n.;,]{0,30}?(?:là|:|=|is)\\s*|\\s+)[^\\s"']+`, 'giu');
/** Dùng trước khi lưu lâu dài: chặt, chỉ cần nhắc tới thông tin đăng nhập là từ chối. */
export const coBiMat = s => { const x = s.normalize('NFC'); return x.search(KHOA) >= 0 || new RegExp(TU, 'iu').test(x); };
/** Dùng cho trace: chỉ che phần bí mật, giữ phần còn lại để đọc được. */
const cheBiMat = x => typeof x === 'string' ? x.normalize('NFC').replace(KHOA, '[ĐÃ CHE]').replace(GAN, '$1 [ĐÃ CHE]')
  : Array.isArray(x) ? x.map(cheBiMat) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, cheBiMat(v)])) : x;

/** Ghi nối tiếp vào một file, kèm pid để phân biệt các tiến trình. */
export function ghiVao(file, inRa = false) {
  mkdirSync(dirname(file), { recursive: true });
  return (event, data) => {
    const line = JSON.stringify({ time: new Date().toISOString(), pid: process.pid, event, ...cheBiMat(data) });
    appendFileSync(file, line + '\n');
    if (inRa) console.log(line);
  };
}

/** Tạo file trace mới trong thư mục logs/ cạnh file gọi (truyền import.meta.url). */
export function taoTrace(noiGoi, ten, inRa = false) {
  const file = fileURLToPath(new URL(`logs/${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}_${ten}.jsonl`, noiGoi));
  return { file, log: ghiVao(file, inRa) };
}
