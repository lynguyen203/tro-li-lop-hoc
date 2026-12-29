// Lưu kế hoạch và tiến độ ra file, để tiến trình khác với ngữ cảnh trống vẫn làm tiếp được.
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, writeSync } from 'node:fs';
import { dirname } from 'node:path';

/* Cấu trúc file:
 * { phien_ban, muc_tieu, tao_luc, cap_nhat_luc, so_phien,
 *   ke_hoach: [{ id, viec, trang_thai: cho | dang_lam | xong | loi, so_lan, ket_qua, ly_do }] } */
export const taoMoi = muc_tieu => ({ phien_ban: 1, muc_tieu, tao_luc: new Date().toISOString(), cap_nhat_luc: null, so_phien: 0, ke_hoach: [] });

/** Ghi ra file tạm rồi đổi tên: bị tắt lúc đang ghi thì file cũ vẫn nguyên. */
export function luu(file, tt) {
  tt.cap_nhat_luc = new Date().toISOString();
  mkdirSync(dirname(file), { recursive: true });
  const tam = file + '.tmp', fd = openSync(tam, 'w');
  try { writeSync(fd, JSON.stringify(tt, null, 2) + '\n'); fsyncSync(fd); } finally { closeSync(fd); }
  renameSync(tam, file);
}

/** Trả null nếu chưa có file. File hỏng thì báo lỗi rõ, không âm thầm làm lại từ đầu. */
export function doc(file) {
  if (!existsSync(file)) return null;
  let tt;
  try { tt = JSON.parse(readFileSync(file, 'utf8')); } catch { throw new Error(`File trạng thái bị hỏng: ${file}`); }
  const hopLe = tt?.phien_ban === 1 && typeof tt.muc_tieu === 'string' && Array.isArray(tt.ke_hoach) &&
    tt.ke_hoach.every(b => b.id && b.viec && ['cho', 'dang_lam', 'xong', 'loi'].includes(b.trang_thai));
  if (!hopLe) throw new Error(`File trạng thái không đúng cấu trúc: ${file}`);
  return tt;
}
