import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import Anthropic from '@anthropic-ai/sdk';
import { taoTrace } from '../agent-loop/chung.js';
import { TOOL_RA_SOAT, goiRaSoat } from '../agent-loop/tro-ly-phu.js';
import { taoTriNho } from '../agent-loop/tri-nho.js';
import { chayAgent, thongBao } from '../agent-loop/vong-lap.js';
import { docKho } from './kho.js';
import { TOOL, ToolError, searchLessons, validate } from './tool.js';

const MODEL = process.env.CLAUDE_MODEL || 'claude-haiku-5-5';
const SYSTEM = 'Bạn là chatbot tư vấn bài giảng của website lớp học piano. Chỉ giới thiệu bài có trong kết quả tool. ' +
  'Không tìm thấy thì nói kho chưa có bài phù hợp. Nếu tool báo lỗi và bạn đổi tham số để gọi lại, nói rõ điều đó.';
const SYSTEM_NHO = ' Đầu mỗi câu hỏi gọi doc_ghi_nho. Người dùng tự nói điều còn dùng được lần sau thì gọi luu_ghi_nho; yêu cầu quên thì gọi xoa_ghi_nho.';
const SYSTEM_SAU = ' Hỏi điều nằm trong nội dung bài thì gọi ra_soat_noi_dung, nêu kèm câu trích. Kết quả có chua_ket_luan hoặc chi_mot_phien_doc thì nói rõ những bài đó chưa chắc chắn.';
const FUNCTIONS = { search_lessons: searchLessons }; // chỉ tool trong danh sách này được chạy

export function handleToolUse(kho, { id, name, input }) {
  const r = { type: 'tool_result', tool_use_id: id };
  try {
    if (!Object.hasOwn(FUNCTIONS, name)) throw new ToolError(`Không có tool '${name}'. Tool hiện có: ${Object.keys(FUNCTIONS).join(', ')}.`);
    validate(input);
    return { ...r, content: JSON.stringify(FUNCTIONS[name](kho, input)) };
  } catch (e) {
    if (e instanceof ToolError) return { ...r, content: e.message, is_error: true };
    console.error('LỖI NỘI BỘ:', e); 
    return { ...r, content: 'Lỗi khi tra kho bài giảng. Vui lòng dùng thử lại sau.', is_error: true };
  }
}

/** Dùng vòng lặp chung trong agent-loop: có giới hạn và xử lý mọi stop_reason. triNho: bỏ trống thì không ghi nhớ gì. soPhien 2 đến 4: có thêm tool đọc toàn văn bằng nhiều phiên song song. Trả câu để hiển thị. */
export async function chat(client, kho, question, log, triNho, soPhien) {
  log('user', { text: question, nguon_du_lieu: kho.nguon });
  return thongBao(await chayAgent({ client, model: MODEL, cau: question, log,
    system: SYSTEM + (triNho ? SYSTEM_NHO : '') + (soPhien ? SYSTEM_SAU : ''), tools: [TOOL, ...(triNho?.tools ?? []), ...(soPhien ? [TOOL_RA_SOAT] : [])],
    ...(soPhien && { gioiHan: { thoiGianMs: 240000 } }), // đủ cho các phiên phụ và bước đối chiếu
    goiTool: async b => triNho?.co(b.name) ? triNho.goi(b) : soPhien && b.name === TOOL_RA_SOAT.name ? goiRaSoat(b, { kho, client, model: MODEL, log, soPhien }) : handleToolUse(kho, b) }));
}

const ghiLog = ten => taoTrace(import.meta.url, ten, true).log;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.ANTHROPIC_API_KEY) { console.error('Chưa đặt biến môi trường ANTHROPIC_API_KEY.'); process.exit(1); }
  // npm start -- --nguoi gv01 "câu hỏi": nhớ theo người dùng
  // npm start -- --phien 3 "câu hỏi": đọc toàn văn bằng 3 phiên song song
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { nguoi: { type: 'string' }, phien: { type: 'string' } } });
  const client = new Anthropic(), kho = await docKho(), q = positionals.join(' ');
  if ((values.nguoi || values.phien) && !q) { console.error('Dùng --nguoi hoặc --phien thì cần kèm câu hỏi.'); process.exit(1); }
  if (values.phien && !['2', '3', '4'].includes(values.phien)) { console.error('--phien phải là 2, 3 hoặc 4.'); process.exit(1); }
  if (q) await chat(client, kho, q, ghiLog('cau_hoi'), values.nguoi ? taoTriNho({ nguoiDung: values.nguoi, cau: q }) : undefined, values.phien && Number(values.phien));
  else {
    await chat(client, kho, 'Kho có bài nào về hợp âm ở trình độ Trung cấp không?', ghiLog('goi_dung'));
    await chat(client, kho, 'Lọc giúp mình các bài thuộc chủ đề "Hòa thanh".', ghiLog('tra_loi'));
  }
}
