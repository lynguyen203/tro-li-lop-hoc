// Agent nhiều bước, chạy tiếp được: lập kế hoạch một lần, mỗi bước là một ngữ cảnh mới, tiến độ nằm trong file.
import Ajv from 'ajv';
import { chayAgent } from './vong-lap.js';
import { handleToolUse } from '../chatbot/host.js';
import { TOOL } from '../chatbot/tool.js';
import { doc, luu, taoMoi } from './trang-thai.js';

const SO_LAN_TOI_DA = 3; // số lần thử mỗi bước, tính cả lần bị tắt giữa chừng
const SYSTEM = 'Bạn là agent rà soát kho bài giảng của website lớp học piano. Chỉ dùng thông tin trong kết quả tool. Không có thì ghi "Chưa có thông tin". Trả lời ngắn gọn bằng tiếng Việt.';
export const TOOL_KE_HOACH = {
  name: 'luu_ke_hoach',
  description: 'Lưu kế hoạch thực hiện mục tiêu. Gọi đúng một lần, khi đã biết đủ để chia việc. Mỗi bước phải tự làm được bằng tool search_lessons mà không cần nhớ hội thoại này.',
  input_schema: { type: 'object', required: ['cac_buoc'], additionalProperties: false, properties: {
    cac_buoc: { type: 'array', minItems: 1, maxItems: 10, items: { type: 'string', minLength: 5, maxLength: 300 }, description: 'Danh sách 1 đến 10 bước theo thứ tự, mỗi bước là một câu nêu rõ việc cần làm.' } } }
};
const kiemTra = new Ajv().compile(TOOL_KE_HOACH.input_schema);

/** Toàn bộ những gì ngữ cảnh mới cần biết, dựng lại từ file. */
export function nguCanh(tt, buoc) {
  return [`Mục tiêu: ${tt.muc_tieu}`, '', 'Kế hoạch và tiến độ:',
    ...tt.ke_hoach.map(b => `- [${b.trang_thai}] ${b.id}: ${b.viec}`), '',
    'Kết quả các bước đã xong:',
    ...(tt.ke_hoach.some(b => b.trang_thai === 'xong') ? tt.ke_hoach.filter(b => b.trang_thai === 'xong').map(b => `<${b.id}>\n${b.ket_qua}\n</${b.id}>`) : ['Chưa có.']), '',
    `Chỉ làm bước ${buoc.id}: ${buoc.viec}`, 'Không làm lại bước đã xong. Trả lời bằng kết quả của bước này.'].join('\n');
}

/**
 * mucTieu: tạo công việc mới. Bỏ trống: chạy tiếp từ file.
 * Trả { trang_thai: 'hoan_thanh' | 'co_buoc_loi' | 'dung', tt }.
 */
export async function lamViec({ file, mucTieu, client, model, kho, log = () => {}, truocKhiXong = () => {} }) {
  let tt = doc(file);
  if (mucTieu) {
    if (tt && tt.ke_hoach.some(b => b.trang_thai !== 'xong')) throw new Error('Đang có công việc chưa xong. Hãy chạy tiếp, hoặc xóa file trạng thái để bỏ.');
    tt = taoMoi(mucTieu);
  } else if (!tt) throw new Error('Chưa có công việc nào để chạy tiếp.');
  tt.so_phien++;
  luu(file, tt);
  log('phien', { so_phien: tt.so_phien, muc_tieu: tt.muc_tieu, tien_do: tt.ke_hoach.map(b => `${b.id}:${b.trang_thai}`) });

  const chung = { client, model, system: SYSTEM, log };
  if (!tt.ke_hoach.length) {
    const kq = await chayAgent({ ...chung, tools: [TOOL, TOOL_KE_HOACH],
      cau: `Mục tiêu: ${tt.muc_tieu}\n\nTra kho nếu cần, rồi gọi luu_ke_hoach. Chưa thực hiện các bước.`,
      goiTool: async b => {
        if (b.name !== TOOL_KE_HOACH.name) return handleToolUse(kho, b);
        const r = { type: 'tool_result', tool_use_id: b.id };
        if (tt.ke_hoach.length) return { ...r, content: 'Kế hoạch đã được lưu, không lưu lại.', is_error: true };
        if (!kiemTra(b.input)) return { ...r, content: 'Kế hoạch sai schema. Yêu cầu: ' + TOOL_KE_HOACH.input_schema.properties.cac_buoc.description, is_error: true };
        tt.ke_hoach = b.input.cac_buoc.map((viec, i) => ({ id: `b${i + 1}`, viec, trang_thai: 'cho', so_lan: 0, ket_qua: null, ly_do: null }));
        luu(file, tt);
        log('luu_ke_hoach', { cac_buoc: tt.ke_hoach.map(x => `${x.id}: ${x.viec}`) });
        return { ...r, content: 'Đã lưu kế hoạch.' };
      } });
    if (!tt.ke_hoach.length) return ket('dung', { ly_do: `Chưa lập được kế hoạch (${kq.trang_thai})` });
  }

  for (const b of tt.ke_hoach) {
    while (b.trang_thai === 'cho' || b.trang_thai === 'dang_lam') { // dang_lam: phiên trước bị tắt giữa chừng, làm lại bước này
      if (b.so_lan >= SO_LAN_TOI_DA) { b.trang_thai = 'loi'; b.ly_do ??= 'Bị tắt giữa chừng quá nhiều lần'; luu(file, tt); break; }
      b.trang_thai = 'dang_lam'; b.so_lan++;
      luu(file, tt); // ghi TRƯỚC khi làm
      log('bat_dau_buoc', { id: b.id, lan: b.so_lan });
      const kq = await chayAgent({ ...chung, tools: [TOOL], cau: nguCanh(tt, b), goiTool: async x => handleToolUse(kho, x) });
      await truocKhiXong(b);
      if (kq.trang_thai === 'xong') Object.assign(b, { trang_thai: 'xong', ket_qua: kq.text, ly_do: null });
      else {
        b.ly_do = kq.gioi_han ? `${kq.trang_thai}: ${kq.gioi_han}` : kq.loi ? `${kq.trang_thai}: ${kq.loi}` : kq.trang_thai;
        // Lỗi API (mất mạng, hết credit): dừng cả phiên và giữ nguyên chỗ, không đốt hết số lần thử
        if (kq.trang_thai === 'loi_api') { b.trang_thai = 'cho'; b.so_lan--; luu(file, tt); return ket('dung', { ly_do: b.ly_do }); }
      }
      luu(file, tt); // ghi NGAY khi xong
      log('ket_thuc_buoc', { id: b.id, trang_thai: b.trang_thai, ly_do: b.ly_do });
    }
  }
  return ket(tt.ke_hoach.every(b => b.trang_thai === 'xong') ? 'hoan_thanh' : 'co_buoc_loi');

  function ket(trang_thai, them = {}) {
    log('ket_thuc_phien', { trang_thai, ...them, tien_do: tt.ke_hoach.map(b => `${b.id}:${b.trang_thai}`) });
    return { trang_thai, ...them, tt };
  }
}
