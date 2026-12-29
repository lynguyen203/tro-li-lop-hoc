import { pathToFileURL } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { taoTrace } from '../agent-loop/trace.js';
import { chayAgent, thongBao } from '../agent-loop/vong-lap.js';
import { docKho } from './kho.js';
import { TOOL, ToolError, searchLessons, validate } from './tool.js';

const MODEL = process.env.CLAUDE_MODEL || 'claude-haiku-5-5';
const SYSTEM = 'Bạn là chatbot tư vấn bài giảng của website lớp học piano. Chỉ giới thiệu bài có trong kết quả tool. ' +
  'Không tìm thấy thì nói kho chưa có bài phù hợp. Nếu tool báo lỗi và bạn đổi tham số để gọi lại, nói rõ điều đó.';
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

/** Dùng vòng lặp chung trong agent-loop: có giới hạn và xử lý mọi stop_reason. Trả câu để hiển thị. */
export async function chat(client, kho, question, log) {
  log('user', { text: question, nguon_du_lieu: kho.nguon });
  return thongBao(await chayAgent({ client, model: MODEL, system: SYSTEM, tools: [TOOL], cau: question, log,
    goiTool: async b => handleToolUse(kho, b) }));
}

const ghiLog = ten => taoTrace(import.meta.url, ten, true).log;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.ANTHROPIC_API_KEY) { console.error('Chưa đặt biến môi trường ANTHROPIC_API_KEY.'); process.exit(1); }
  const client = new Anthropic(), kho = await docKho(), q = process.argv.slice(2).join(' ');
  if (q) await chat(client, kho, q, ghiLog('cau_hoi'));
  else {
    await chat(client, kho, 'Kho có bài nào về hợp âm ở trình độ Trung cấp không?', ghiLog('goi_dung'));
    await chat(client, kho, 'Lọc giúp mình các bài thuộc chủ đề "Hòa thanh".', ghiLog('tra_loi'));
  }
}
