// Đo agent nhiều lần với model thật: pass@k, pass^k. Cần ANTHROPIC_API_KEY.
//   npm run nhieu-lan                    5 lần mỗi nhiệm vụ, k = 3
//   npm run nhieu-lan -- --lan 10 --k 5
//   npm run so-sanh                      M04: một agent so với 3 phiên song song, 3 lần mỗi câu; đổi số phiên: -- --phien 2
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import Anthropic from '@anthropic-ai/sdk';
import { taoTrace } from '../agent-loop/chung.js';
import { baoCao, baoCaoSoSanh } from './cham-nhiem-vu.js';
import { chayTatCa, soSanh } from './chay-nhiem-vu.js';

const { values: v } = parseArgs({ options: { lan: { type: 'string', default: '5' }, k: { type: 'string', default: '3' }, 'so-sanh': { type: 'boolean' }, phien: { type: 'string', default: '3' } } });
const n = Number(v.lan), k = Number(v.k);
if (v['so-sanh'] ? !(Number.isInteger(n) && n >= 1 && n <= 20 && ['2', '3', '4'].includes(v.phien)) : !(Number.isInteger(n) && Number.isInteger(k) && k >= 1 && k <= n && n <= 50)) { console.error(v['so-sanh'] ? 'Cần số lần từ 1 đến 20, số phiên 2, 3 hoặc 4.' : 'Cần 1 ≤ k ≤ số lần ≤ 50.'); process.exit(1); }
if (!process.env.ANTHROPIC_API_KEY) { console.error('Chưa đặt biến môi trường ANTHROPIC_API_KEY.'); process.exit(1); }
const model = process.env.CLAUDE_MODEL || 'claude-haiku-5-5';
if (v['so-sanh']) { await chaySoSanh(); process.exit(0); }
const nvs = JSON.parse(readFileSync(new URL('nhiem-vu.json', import.meta.url), 'utf8'));
console.log(`${nvs.length} nhiệm vụ x ${n} lần = ${nvs.length * n} lần chạy, model ${model}\n`);
let kq;
try {
  kq = await chayTatCa({ nvs, n, client: new Anthropic({ maxRetries: 5 }), model,
    xong: r => console.log(`${r.dat ? 'ĐẠT ' : 'HỎNG'} ${r.id} lần ${r.lan}${r.dat ? '' : ' | ' + r.loi.join('; ')}`) });
} catch (e) { console.error(`\nDừng, không tính kết quả vì chưa chạy đủ. ${e.message}`); process.exit(1); }
const luc = new Date().toISOString(), bc = baoCao(nvs, kq, { n, k, model, luc }), ten = luuKetQua('nhieu-lan', luc, kq, bc.md);
console.log(`\npass@1 ${(100 * bc.pass1).toFixed(1)}% | pass@${k} ${(100 * bc.passAtK).toFixed(1)}% | pass^${k} ${(100 * bc.passHatK).toFixed(1)}%\nĐã lưu: ket-qua/${ten}.md và .jsonl`);

function luuKetQua(loai, luc, dong, md) {
  const dir = new URL('ket-qua/', import.meta.url), ten = `${luc.replace(/\D/g, '').slice(0, 14)}_${loai}`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL(ten + '.jsonl', dir), dong.map(x => JSON.stringify(x)).join('\n') + '\n');
  writeFileSync(new URL(ten + '.md', dir), md);
  return ten;
}
async function chaySoSanh() {
  const soPhien = Number(v.phien), { log, file } = taoTrace(new URL('../agent-loop/', import.meta.url), 'so-sanh-model');
  let kq;
  try { kq = await soSanh({ lan: n, soPhien, client: new Anthropic({ maxRetries: 5 }), model, log, xong: x => console.log(`${x.dat ? 'ĐÚNG' : 'SAI '} ${x.cach === 'mot' ? 'một agent  ' : 'nhiều phiên'} "${x.id}" lần ${x.lan} | F1 ${x.f1.toFixed(2)} | ${x.token_vao + x.token_ra} token${x.dat ? '' : ' | ' + x.loi.join('; ')}`) }); }
  catch (e) { console.error(`\nDừng, không tính kết quả vì chưa chạy đủ. ${e.message}`); process.exit(1); }
  const luc = new Date().toISOString(), bc = baoCaoSoSanh(kq, { soPhien, model, luc, lan: n });
  console.log(`\n${bc.ket}\nĐã lưu: ket-qua/${luuKetQua('so-sanh', luc, kq, bc.md)}.md và .jsonl\nTrace: ${file}`);
}
