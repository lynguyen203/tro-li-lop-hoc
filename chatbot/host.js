import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import Anthropic from '@anthropic-ai/sdk';
import { taoTrace } from '../agent-loop/chung.js';
import { taoTriNho } from '../agent-loop/tri-nho.js';
import { chayAgent, thongBao } from '../agent-loop/vong-lap.js';
import { docKho } from './kho.js';
import { TOOL, ToolError, searchLessons, validate } from './tool.js';

const MODEL = process.env.CLAUDE_MODEL || 'claude-haiku-5-5';
const SYSTEM = 'Bạn là chatbot tư vấn bài giảng của website lớp học piano. Chỉ giới thiệu bài có trong kết quả tool. ' +
  'Không tìm thấy thì nói kho chưa có bài phù hợp. Nếu tool báo lỗi và bạn đổi tham số để gọi lại, nói rõ điều đó.';
const SYSTEM_NHO = ' Đầu mỗi câu hỏi gọi doc_ghi_nho. Người dùng tự nói điều còn dùng được lần sau thì gọi luu_ghi_nho; yêu cầu quên thì gọi xoa_ghi_nho.';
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

/** Dùng vòng lặp chung trong agent-loop: có giới hạn và xử lý mọi stop_reason. triNho: bỏ trống thì không ghi nhớ gì. Trả câu để hiển thị. */
export async function chat(client, kho, question, log, triNho) {
  log('user', { text: question, nguon_du_lieu: kho.nguon });
  return thongBao(await chayAgent({ client, model: MODEL, system: triNho ? SYSTEM + SYSTEM_NHO : SYSTEM, tools: triNho ? [TOOL, ...triNho.tools] : [TOOL], cau: question, log,
    goiTool: async b => triNho?.co(b.name) ? triNho.goi(b) : handleToolUse(kho, b) }));
}

const ghiLog = ten => taoTrace(import.meta.url, ten, true).log;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.ANTHROPIC_API_KEY) { console.error('Chưa đặt biến môi trường ANTHROPIC_API_KEY.'); process.exit(1); }
  // npm start -- --nguoi gv01 "câu hỏi": nhớ theo người dùng
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { nguoi: { type: 'string' } } });
  const client = new Anthropic(), kho = await docKho(), q = positionals.join(' ');
  if (values.nguoi && !q) { console.error('Dùng --nguoi thì cần kèm câu hỏi.'); process.exit(1); }
  if (q) await chat(client, kho, q, ghiLog('cau_hoi'), values.nguoi ? taoTriNho({ nguoiDung: values.nguoi, cau: q }) : undefined);
  else {
    await chat(client, kho, 'Kho có bài nào về hợp âm ở trình độ Trung cấp không?', ghiLog('goi_dung'));
    await chat(client, kho, 'Lọc giúp mình các bài thuộc chủ đề "Hòa thanh".', ghiLog('tra_loi'));
  }
}
