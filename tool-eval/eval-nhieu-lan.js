// Đo agent nhiều lần với model thật: pass@k, pass^k. Cần ANTHROPIC_API_KEY.
//   npm run nhieu-lan                    5 lần mỗi nhiệm vụ, k = 3
//   npm run nhieu-lan -- --lan 10 --k 5
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import Anthropic from '@anthropic-ai/sdk';
import { baoCao } from './cham-nhiem-vu.js';
import { chayTatCa } from './chay-nhiem-vu.js';

const { values: v } = parseArgs({ options: { lan: { type: 'string', default: '5' }, k: { type: 'string', default: '3' } } });
const n = Number(v.lan), k = Number(v.k);
if (!(Number.isInteger(n) && Number.isInteger(k) && k >= 1 && k <= n && n <= 50)) { console.error('Cần 1 ≤ k ≤ số lần ≤ 50.'); process.exit(1); }
if (!process.env.ANTHROPIC_API_KEY) { console.error('Chưa đặt biến môi trường ANTHROPIC_API_KEY.'); process.exit(1); }
const nvs = JSON.parse(readFileSync(new URL('nhiem-vu.json', import.meta.url), 'utf8')), model = process.env.CLAUDE_MODEL || 'claude-haiku-5-5';
console.log(`${nvs.length} nhiệm vụ x ${n} lần = ${nvs.length * n} lần chạy, model ${model}\n`);
let kq;
try {
  kq = await chayTatCa({ nvs, n, client: new Anthropic({ maxRetries: 5 }), model,
    xong: r => console.log(`${r.dat ? 'ĐẠT ' : 'HỎNG'} ${r.id} lần ${r.lan}${r.dat ? '' : ' | ' + r.loi.join('; ')}`) });
} catch (e) { console.error(`\nDừng, không tính kết quả vì chưa chạy đủ. ${e.message}`); process.exit(1); }
const luc = new Date().toISOString(), bc = baoCao(nvs, kq, { n, k, model, luc });
const dir = new URL('ket-qua/', import.meta.url), ten = luc.replace(/\D/g, '').slice(0, 14) + '_nhieu-lan';
mkdirSync(dir, { recursive: true });
writeFileSync(new URL(ten + '.jsonl', dir), kq.map(x => JSON.stringify(x)).join('\n') + '\n');
writeFileSync(new URL(ten + '.md', dir), bc.md);
console.log(`\npass@1 ${(100 * bc.pass1).toFixed(1)}% | pass@${k} ${(100 * bc.passAtK).toFixed(1)}% | pass^${k} ${(100 * bc.passHatK).toFixed(1)}%\nĐã lưu: ket-qua/${ten}.md và .jsonl`);
