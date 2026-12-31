// Phần dùng chung: tool_result, kiểm tra schema, đọc ghi file JSON an toàn, che bí mật, trace.
import { appendFileSync, closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, writeSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';

export const ketQua = (id, content, loi = false) => ({ type: 'tool_result', tool_use_id: id, content, ...(loi && { is_error: true }) });
/** Phần chữ trong phản hồi của model. */
export const layChu = r => r.content.filter(b => b.type === 'text').map(b => b.text).join('').trim();
/** Bỏ khác biệt về khoảng trắng và cách gõ dấu trước khi so chữ. */
export const gon = s => String(s).normalize('NFC').replace(/\s+/g, ' ').trim();

const ajv = new Ajv({ allErrors: true });
/** Trả hàm kiem(ten, input) -> danh sách lỗi theo input_schema của tool; rỗng là đạt. */
export function boKiem(tools) {
  const k = Object.fromEntries(tools.map(t => [t.name, ajv.compile(t.input_schema)]));
  return (ten, input) => k[ten](input) ? [] : k[ten].errors.map(e => `${e.instancePath || 'input'} ${e.message}`);
}

/** Ghi ra file tạm rồi đổi tên: bị tắt lúc đang ghi thì file cũ vẫn nguyên. */
export function ghiJson(file, x) {
  mkdirSync(dirname(file), { recursive: true });
  const tam = file + '.tmp', fd = openSync(tam, 'w');
  try { writeSync(fd, JSON.stringify(x, null, 2) + '\n'); fsyncSync(fd); } finally { closeSync(fd); }
  renameSync(tam, file);
}
/** null nếu chưa có file. File hỏng thì báo lỗi rõ, không âm thầm làm lại từ đầu. */
export function docJson(file) {
  if (!existsSync(file)) return null;
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { throw new Error(`File bị hỏng: ${file}`); }
}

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
