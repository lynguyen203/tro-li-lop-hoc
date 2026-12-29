// Chạy vòng lặp với model thật trên kho bài giảng. Cần ANTHROPIC_API_KEY.
//   npm start                   ba ca mẫu
//   npm start -- "câu hỏi"      một câu tự chọn
import Anthropic from '@anthropic-ai/sdk';
import { docKho } from '../chatbot/kho.js';
import { handleToolUse } from '../chatbot/host.js';
import { TOOL } from '../chatbot/tool.js';
import { taoTrace } from './trace.js';
import { chayAgent, thongBao } from './vong-lap.js';

if (!process.env.ANTHROPIC_API_KEY) { console.error('Chưa đặt biến môi trường ANTHROPIC_API_KEY.'); process.exit(1); }
const kho = await docKho(), { log, file } = taoTrace(import.meta.url, 'model', true);
const chung = { client: new Anthropic(), model: process.env.CLAUDE_MODEL || 'claude-haiku-5-5', tools: [TOOL], log,
  system: 'Bạn là chatbot tư vấn bài giảng của website lớp học piano. Chỉ giới thiệu bài có trong kết quả tool. Không tìm thấy thì nói kho chưa có bài phù hợp.',
  goiTool: async b => handleToolUse(kho, b) };
const q = process.argv.slice(2).join(' ');
const ca = q ? [['Câu tự chọn', { cau: q }]] : [
  ['Bình thường: tool_use rồi end_turn', { cau: 'Kho có bài nào về hợp âm ở trình độ Trung cấp không?' }],
  ['max_tokens rất thấp: bị cắt rồi tự tăng', { cau: 'Liệt kê và tóm tắt các bài trình độ Cơ bản.', gioiHan: { maxTokens: 30 } }],
  ['Chỉ cho 1 bước: phải dừng vì vượt giới hạn', { cau: 'Có bài nào thuộc chủ đề Nhịp?', gioiHan: { soBuoc: 1 } }]
];
for (const [ten, x] of ca) {
  log('ca', { ten });
  const kq = await chayAgent({ ...chung, ...x });
  console.log(`\n>>> ${ten}\n[${kq.trang_thai}] ${thongBao(kq)}\n`);
}
console.log('Đã lưu trace:', file);
