// Đo tỉ lệ model chọn đúng tool trên bộ câu hỏi có nhãn. Cần ANTHROPIC_API_KEY.
// Chỉ xem model CHỌN tool nào ở lượt đầu; không chạy tool nên không sửa hay xóa gì.
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { chayServer } from '../mcp-permissions/server.js';
import { taoHost } from '../mcp-permissions/host.js';
import { baoCao, toolDaChon } from './cham.js';

if (!process.env.ANTHROPIC_API_KEY) { console.error('Chưa đặt biến môi trường ANTHROPIC_API_KEY.'); process.exit(1); }
const doc = f => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const MODEL = process.env.CLAUDE_MODEL || 'claude-haiku-5-5';
// Cùng câu lệnh hệ thống với mcp-permissions/start.js
const SYSTEM = 'Bạn là trợ lý quản lý kho bài giảng piano. Dùng tool để thực hiện yêu cầu. Nếu bị từ chối quyền, nói rõ việc chưa được thực hiện và lý do, không tìm cách khác.';

// Lấy định nghĩa tool từ chính MCP server của T03, để đo đúng thứ model nhìn thấy
const quyen = doc('../mcp-permissions/quyen.json'), token = randomBytes(24).toString('base64url');
const sv = await chayServer(quyen, { [token]: 'tro-ly' });
const host = await taoHost({ url: sv.url, token, quyen, trace: () => {}, che: x => x, hoi: async () => false });
const tools = host.tools.map(t => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));
await host.dong(); sv.dong();

const client = new Anthropic({ maxRetries: 5 }), kq = [];
let model = MODEL;
for (const c of doc('cau-hoi.json')) {
  const r = await client.messages.create({ model: MODEL, max_tokens: 2048, system: SYSTEM, tools, messages: [{ role: 'user', content: c.cau }] });
  const chon = toolDaChon(r.content);
  model = r.model;
  kq.push({ ...c, chon, dung: chon === c.nhan, message_id: r.id, model: r.model, stop_reason: r.stop_reason,
    goi: r.content.filter(b => b.type === 'tool_use').map(b => ({ name: b.name, input: b.input })),
    tra_loi: r.content.filter(b => b.type === 'text').map(b => b.text).join('') });
  console.log(`${chon === c.nhan ? 'ĐÚNG' : 'SAI '} ${c.id} | nhãn: ${c.nhan} | chọn: ${chon} | ${c.cau}`);
}

const luc = new Date().toISOString(), dir = new URL('ket-qua/', import.meta.url), ten = luc.replace(/\D/g, '').slice(0, 14);
const bc = baoCao(kq, { model, luc });
mkdirSync(dir, { recursive: true });
writeFileSync(new URL(`${ten}.jsonl`, dir), kq.map(k => JSON.stringify(k)).join('\n') + '\n');
writeFileSync(new URL(`${ten}.md`, dir), bc.md);
console.log(`\nChọn đúng: ${bc.dung}/${bc.tong} (${(100 * bc.dung / bc.tong).toFixed(1)}%)\nĐã lưu: ket-qua/${ten}.md và ket-qua/${ten}.jsonl`);
