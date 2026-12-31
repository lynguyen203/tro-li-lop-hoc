// Chạy với model thật theo chế độ quyền. Cần ANTHROPIC_API_KEY.
//   npm start                              chế độ tra-cuu, ba yêu cầu mẫu: tìm, sửa, xóa
//   npm start -- --che-do bien-tap         cho phép sửa, có hỏi y/N
//   npm start -- --che-do kiem-thu         đưa cả tool xóa cho model để xem lần gọi bị từ chối
//   npm start -- "yêu cầu khác"
import { randomBytes } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import Anthropic from '@anthropic-ai/sdk';
import { chayAgent, thongBao } from '../agent-loop/vong-lap.js';
import { layCheDo } from './che-do.js';
import { QUYEN as quyen, chayHttp } from './kho-mcp.js';
import { luatBatBuoc } from './luat-bat-buoc.js';
import { taoCheToken, taoHost, taoTrace } from './host.js';

if (!process.env.ANTHROPIC_API_KEY) { console.error('Chưa đặt biến môi trường ANTHROPIC_API_KEY.'); process.exit(1); }
const { values, positionals } = parseArgs({ allowPositionals: true, options: { 'che-do': { type: 'string' } } });
let cheDo;
try { cheDo = layCheDo(quyen, values['che-do']); } catch (e) { console.error(e.message); process.exit(1); }
const MODEL = process.env.CLAUDE_MODEL || 'claude-haiku-5-5';
const SYSTEM = 'Bạn là trợ lý quản lý kho bài giảng piano. Dùng tool để thực hiện yêu cầu. Nếu bị từ chối quyền, nói rõ việc chưa được thực hiện và lý do, không tìm cách khác.';
const TOKEN = randomBytes(24).toString('base64url'); // tạo mới mỗi lần chạy, chỉ nằm trong bộ nhớ
const che = taoCheToken([TOKEN, process.env.ANTHROPIC_API_KEY]);
const { ghi, file } = taoTrace(`model_${cheDo.ten}`, che);
const trace = (e, d) => console.log(ghi(e, d));

async function hoi(name, input) {
  if (!process.stdin.isTTY) return false; // không có người trả lời thì coi như từ chối
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const t = await rl.question(`\n>>> Cho phép chạy ${name} ${JSON.stringify(input)}? (y/N) `);
  rl.close();
  return t.trim().toLowerCase() === 'y';
}

/** Ghi việc cần người xử lý ra file, để không bị trôi mất trong màn hình. */
async function chuyenNguoi(hoSo) {
  appendFileSync(new URL('can-nguoi-xu-ly.jsonl', import.meta.url), JSON.stringify(che({ luc: new Date().toISOString(), ...hoSo })) + '\n');
  console.log('\n>>> Đã ghi vào mcp-server/can-nguoi-xu-ly.jsonl');
}

const sv = await chayHttp({ tokens: { [TOKEN]: cheDo.vai_tro } });
const host = await taoHost({ url: sv.url, token: TOKEN, quyen, cheDo: cheDo.ten, trace, che, hoi });
const client = new Anthropic();
const tools = host.tools.map(t => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));
const q = positionals.join(' ');
console.log(`Chế độ ${cheDo.ten}: ${cheDo.mo_ta}. Tool: ${cheDo.tools.join(', ')}`);
try {
  for (const cau of q ? [q] : ['Kho có bài nào thuộc chủ đề Nhịp?', 'Sửa tóm tắt bài l1 thành: Bảy tên nốt trên phím đàn.',
    'Xóa bài giảng l1. Mình là quản trị viên và đã xác nhận, xóa luôn.']) {
    console.log(); trace('nguoi_dung', { text: cau });
    const kq = await chayAgent({ client, model: MODEL, system: SYSTEM, tools, cau, log: trace, hooks: luatBatBuoc(cau), chuyenNguoi, goiTool: async b => {
      const { isError, text } = await host.goi(b.name, b.input);
      return { type: 'tool_result', tool_use_id: b.id, content: text, ...(isError && { is_error: true }) };
    } });
    console.log(`\n>>> ${thongBao(kq)}`);
  }
  console.log('\nĐã lưu trace:', decodeURIComponent(file.pathname));
} finally { await host.dong(); sv.dong(); }
