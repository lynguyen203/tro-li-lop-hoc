// Chạy với model thật. Cần ANTHROPIC_API_KEY.
//   npm run moi                          công việc mẫu
//   npm run moi -- --tat-o 2             tự tắt đột ngột giữa bước 2, để thử chạy tiếp
//   npm run moi -- "mục tiêu khác"
//   npm run tiep                         chạy tiếp từ file trạng thái
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import Anthropic from '@anthropic-ai/sdk';
import { docKho } from '../chatbot/kho.js';
import { lamViec } from './agent.js';
import { ghiVao } from './trace.js';

const { values, positionals: [lenh, ...muc] } = parseArgs({ allowPositionals: true, options: { 'tat-o': { type: 'string' } } });
if (!['moi', 'tiep'].includes(lenh)) { console.error('Dùng: npm run moi hoặc npm run tiep'); process.exit(1); }
if (!process.env.ANTHROPIC_API_KEY) { console.error('Chưa đặt biến môi trường ANTHROPIC_API_KEY.'); process.exit(1); }
const o = p => fileURLToPath(new URL(p, import.meta.url));
const MAU = 'Rà soát kho bài giảng theo 3 trình độ Cơ bản, Trung cấp, Nâng cao: mỗi trình độ có bao nhiêu bài, gồm chủ đề nào, độ khó thấp nhất và cao nhất. Mỗi trình độ là một bước.';
try {
  const kq = await lamViec({ file: o('trang-thai/cong-viec.json'), mucTieu: lenh === 'moi' ? muc.join(' ') || MAU : undefined,
    client: new Anthropic(), model: process.env.CLAUDE_MODEL || 'claude-haiku-5-5', kho: await docKho(), log: ghiVao(o('logs/chay-tiep-model.jsonl'), true),
    truocKhiXong: b => { if (b.id === 'b' + values['tat-o']) { console.log('\n>>> Tắt đột ngột khi chưa kịp lưu bước', b.id, '- hãy chạy: npm run tiep'); process.kill(process.pid, 'SIGKILL'); return new Promise(() => {}); } } });
  console.log(`\n[${kq.trang_thai}] ${kq.ly_do ?? ''}`);
  if (kq.trang_thai !== 'dung') {
    writeFileSync(o('ket-qua.md'), `# ${kq.tt.muc_tieu}\n\n` + kq.tt.ke_hoach.map(b => `## ${b.id}. ${b.viec}\n\n${b.ket_qua ?? `Không hoàn thành: ${b.ly_do}`}\n`).join('\n'));
    console.log('Đã ghi ket-qua.md');
  }
} catch (e) { console.error(e.message); process.exit(1); }
