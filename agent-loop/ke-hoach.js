// AG 06: kế hoạch là dữ liệu có kiểu. Mỗi bước có done_when mà code tự kiểm tra được, không phải model tự nhận là xong.
import Ajv from 'ajv';
import { TOOL, ToolError, searchLessons } from '../chatbot/tool.js';

const { level, topic, difficulty, query } = TOOL.input_schema.properties;
const LOC = { type: 'object', minProperties: 1, additionalProperties: false, properties: { query, level, topic, difficulty }, description: 'Điều kiện lọc kho, giống tham số của search_lessons.' };
const loai = (ten, mo_ta, props) => ({ type: 'object', required: ['loai', ...Object.keys(props)], additionalProperties: false, description: mo_ta, properties: { loai: { type: 'string', enum: [ten] }, ...props } });

/* Kiểu của một bước:
 * { id, viec, done_when, trang_thai: 'cho' | 'dang_lam' | 'xong' | 'loi', so_lan, ket_qua, ly_do }
 * done_when: { loai: 'da_sua', id, tom_tat } | { loai: 'so_bai', loc } | { loai: 'du_ten_bai', loc } | { loai: 'co_chu', cac_chu } */
export const TOOL_KE_HOACH = {
  name: 'luu_ke_hoach',
  description: 'Lưu kế hoạch. Gọi đúng một lần, khi đã biết đủ để chia việc. Mỗi bước phải tự làm được bằng tool search_lessons mà không cần nhớ hội thoại này, và có done_when để máy kiểm tra kết quả của bước.',
  input_schema: { type: 'object', required: ['cac_buoc'], additionalProperties: false, properties: {
    cac_buoc: { type: 'array', minItems: 1, maxItems: 10, description: 'Từ 1 đến 10 bước theo thứ tự.', items: { type: 'object', required: ['viec', 'done_when'], additionalProperties: false, properties: {
      viec: { type: 'string', minLength: 5, maxLength: 300, description: 'Một câu nêu rõ việc cần làm.' },
      done_when: { description: 'Điều kiện để bước được tính là xong.', anyOf: [
        loai('so_bai', 'Kết quả nêu đúng số bài khớp điều kiện lọc.', { loc: LOC }),
        loai('du_ten_bai', 'Kết quả nêu đủ tên mọi bài khớp điều kiện lọc.', { loc: LOC }),
        loai('da_sua', 'Chỉ dùng khi có tool sửa, mỗi bài cần sửa là một bước riêng: đọc lại kho thấy bài có đúng tóm tắt này.', { id: { type: 'string', minLength: 1, maxLength: 80 }, tom_tat: { type: 'string', minLength: 1, maxLength: 300 } }),
        loai('co_chu', 'Kết quả có đủ các cụm chữ này.', { cac_chu: { type: 'array', minItems: 1, maxItems: 10, items: { type: 'string', minLength: 2, maxLength: 100 } } })
      ] } } } } } }
};
const kiem = new Ajv({ allErrors: true }).compile(TOOL_KE_HOACH.input_schema), gon = s => String(s).normalize('NFC').toLowerCase().replace(/\s+/g, ' ');

/** Kiểm tra kế hoạch model đề xuất. Trả danh sách lỗi; rỗng là dùng được. */
export function loiKeHoach(input, kho, coGhi = false) {
  if (!kiem(input)) return ['Sai schema: mỗi bước cần viec và done_when; done_when.loai là da_sua (id, tom_tat), so_bai (loc), du_ten_bai (loc) hoặc co_chu (cac_chu). ' + kiem.errors.slice(0, 3).map(e => `${e.instancePath} ${e.message}`).join('; ')];
  return input.cac_buoc.flatMap(({ done_when: d }, i) => {
    if (d.loai === 'co_chu') return [];
    if (d.loai === 'da_sua') return !coGhi ? [`bước ${i + 1}: công việc này không có quyền sửa`] : kho.lessons.some(l => l.id === d.id) ? [] : [`bước ${i + 1}: không có bài ${d.id}`];
    try { return searchLessons(kho, d.loc).total || d.loai === 'so_bai' ? [] : [`bước ${i + 1}: done_when không khớp bài nào nên không kiểm tra được gì`]; }
    catch (e) { if (e instanceof ToolError) return [`bước ${i + 1}: ${e.message}`]; throw e; }
  });
}

/** null nếu kết quả đạt done_when, ngược lại là lý do. */
export function chuaDat(d, text, kho) {
  const t = gon(text);
  if (d.loai === 'co_chu') { const thieu = d.cac_chu.filter(x => !t.includes(gon(x))); return thieu.length ? `thiếu: ${thieu.join(', ')}` : null; }
  const { total, lessons } = searchLessons(kho, d.loc);
  if (d.loai === 'so_bai') return new RegExp(`(?<!\\d)${total}(?!\\d)`).test(t) ? null : 'số bài nêu ra không khớp với kho';
  const thieu = lessons.filter(l => !t.includes(gon(l.title))).length;
  return thieu ? `còn thiếu ${thieu} tên bài so với kho` : null;
}
export const moTa = d => d.loai === 'da_sua' ? `đọc lại kho thấy bài ${d.id} có tóm tắt "${d.tom_tat}"` : d.loai === 'co_chu' ? `kết quả có đủ các cụm: ${d.cac_chu.join(', ')}` : `kết quả ${d.loai === 'so_bai' ? 'nêu đúng số bài' : 'nêu đủ tên các bài'} khớp ${JSON.stringify(d.loc)}`;
