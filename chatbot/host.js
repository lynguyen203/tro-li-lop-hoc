// Host: nhận đề xuất từ model -> kiểm tra -> chạy tool -> trả tool_result -> ghi log.
// Chạy: node host.js                 hai câu mẫu để lấy log nộp bài
//       node host.js "câu hỏi khác"  một câu tự chọn
import { appendFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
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
    console.error('LỖI NỘI BỘ:', e); // không đưa chi tiết nội bộ cho model
    return { ...r, content: 'Lỗi hệ thống khi tra kho bài giảng. Báo người dùng thử lại sau.', is_error: true };
  }
}

export async function chat(client, kho, question, log) {
  const messages = [{ role: 'user', content: question }];
  log('user', { text: question, nguon_du_lieu: kho.nguon });
  for (let i = 0; i < 5; i++) { // chặn vòng lặp vô hạn
    const r = await client.messages.create({ model: MODEL, max_tokens: 2048, system: SYSTEM, tools: [TOOL], messages });
    messages.push({ role: 'assistant', content: r.content });
    if (r.stop_reason !== 'tool_use') {
      const text = r.content.filter(b => b.type === 'text').map(b => b.text).join('');
      log('answer', { message_id: r.id, model: r.model, stop_reason: r.stop_reason, text });
      return text;
    }
    const results = r.content.filter(b => b.type === 'tool_use').map(b => {
      log('tool_use', { message_id: r.id, model: r.model, id: b.id, name: b.name, input: b.input });
      const kq = handleToolUse(kho, b);
      log('tool_result', kq);
      return kq;
    });
    messages.push({ role: 'user', content: results });
  }
  log('stopped', { reason: 'Quá 5 lượt gọi' });
}

function ghiLog(ten) {
  mkdirSync(new URL('logs/', import.meta.url), { recursive: true });
  const f = new URL(`logs/${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}_${ten}.jsonl`, import.meta.url);
  return (event, data) => {
    const line = JSON.stringify({ time: new Date().toISOString(), event, ...data });
    console.log(line); appendFileSync(f, line + '\n');
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.ANTHROPIC_API_KEY) { console.error('Chưa đặt biến môi trường ANTHROPIC_API_KEY.'); process.exit(1); }
  const client = new Anthropic(), kho = await docKho(), q = process.argv.slice(2).join(' ');
  if (q) await chat(client, kho, q, ghiLog('cau_hoi'));
  else {
    await chat(client, kho, 'Kho có bài nào về hợp âm ở trình độ Trung cấp không?', ghiLog('goi_dung'));
    await chat(client, kho, 'Lọc giúp mình các bài thuộc chủ đề "Hòa thanh".', ghiLog('tra_loi'));
  }
}
