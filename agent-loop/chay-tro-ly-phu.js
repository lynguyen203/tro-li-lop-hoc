// Agent chính giao việc đọc toàn văn cho trợ lý phụ. Chạy với model thật, cần ANTHROPIC_API_KEY.
//   npm run tro-ly-phu
//   npm run tro-ly-phu -- "câu hỏi khác"
import Anthropic from '@anthropic-ai/sdk';
import { handleToolUse } from '../chatbot/host.js';
import { docKho } from '../chatbot/kho.js';
import { TOOL } from '../chatbot/tool.js';
import { taoTrace } from './trace.js';
import { TOOL_RA_SOAT, goiRaSoat } from './tro-ly-phu.js';
import { chayAgent, thongBao } from './vong-lap.js';

if (!process.env.ANTHROPIC_API_KEY) { console.error('Chưa đặt biến môi trường ANTHROPIC_API_KEY.'); process.exit(1); }
const kho = await docKho(), { log, file } = taoTrace(import.meta.url, 'tro-ly-phu-model', true), client = new Anthropic(), model = process.env.CLAUDE_MODEL || 'claude-haiku-5-5';
const kq = await chayAgent({ client, model, tools: [TOOL, TOOL_RA_SOAT], log: (e, d) => log(e, { agent: 'chinh', ...d }),
  system: 'Bạn là trợ lý tra cứu bài giảng cho giáo viên piano. Chỉ dùng thông tin trong kết quả tool. Nêu tên bài và câu trích nếu có.',
  cau: process.argv.slice(2).join(' ') || 'Trong nội dung các bài giảng, những bài nào có nhắc tới quãng 5? Trích câu trong từng bài.',
  goiTool: async b => b.name === TOOL_RA_SOAT.name ? goiRaSoat(b, { kho, client, model, log }) : handleToolUse(kho, b) });
console.log(`\n[${kq.trang_thai}] ${thongBao(kq)}\n\nĐã lưu trace: ${file}`);
