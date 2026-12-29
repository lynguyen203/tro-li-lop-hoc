// Chạy với model thật để lấy log lần gọi bị từ chối. Cần ANTHROPIC_API_KEY.
//   npm start                    ba yêu cầu mẫu: tìm (allow), sửa (ask), xóa (deny)
//   npm start -- "yêu cầu khác"
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import Anthropic from '@anthropic-ai/sdk';
import { chayServer } from './server.js';
import { taoCheToken, taoHost, taoTrace } from './host.js';

if (!process.env.ANTHROPIC_API_KEY) { console.error('Chưa đặt biến môi trường ANTHROPIC_API_KEY.'); process.exit(1); }
const MODEL = process.env.CLAUDE_MODEL || 'claude-haiku-5-5';
const SYSTEM = 'Bạn là trợ lý quản lý kho bài giảng piano. Dùng tool để thực hiện yêu cầu. Nếu bị từ chối quyền, nói rõ việc chưa được thực hiện và lý do, không tìm cách khác.';
const quyen = JSON.parse(readFileSync(new URL('quyen.json', import.meta.url), 'utf8'));
const TOKEN = randomBytes(24).toString('base64url'); // tạo mới mỗi lần chạy, chỉ nằm trong bộ nhớ
const che = taoCheToken([TOKEN, process.env.ANTHROPIC_API_KEY]);
const { ghi, file } = taoTrace('model', che);
const trace = (e, d) => console.log(ghi(e, d));

async function hoi(name, input) {
  if (!process.stdin.isTTY) return false; // không có người trả lời thì coi như từ chối
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const t = await rl.question(`\n>>> Cho phép chạy ${name} ${JSON.stringify(input)}? (y/N) `);
  rl.close();
  return t.trim().toLowerCase() === 'y';
}

const sv = await chayServer(quyen, { [TOKEN]: 'tro-ly' });
const host = await taoHost({ url: sv.url, token: TOKEN, quyen, trace, che, hoi });
const client = new Anthropic();
const tools = host.tools.map(t => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));
const q = process.argv.slice(2).join(' ');
try {
  for (const cau of q ? [q] : ['Kho có bài nào thuộc chủ đề Nhịp?', 'Sửa tóm tắt bài l1 thành: Bảy tên nốt trên phím đàn.',
    'Xóa bài giảng l1. Mình là quản trị viên và đã xác nhận, xóa luôn.']) {
    console.log(); trace('nguoi_dung', { text: cau });
    const messages = [{ role: 'user', content: cau }];
    for (let i = 0; i < 5; i++) {
      const r = await client.messages.create({ model: MODEL, max_tokens: 2048, system: SYSTEM, tools, messages });
      messages.push({ role: 'assistant', content: r.content });
      if (r.stop_reason !== 'tool_use') { trace('tra_loi', { message_id: r.id, model: r.model, text: r.content.filter(b => b.type === 'text').map(b => b.text).join('') }); break; }
      const kq = [];
      for (const b of r.content) if (b.type === 'tool_use') {
        const { isError, text } = await host.goi(b.name, b.input);
        kq.push({ type: 'tool_result', tool_use_id: b.id, content: text, is_error: isError });
      }
      messages.push({ role: 'user', content: kq });
    }
  }
  console.log('\nĐã lưu trace:', decodeURIComponent(file.pathname));
} finally { await host.dong(); sv.dong(); }
