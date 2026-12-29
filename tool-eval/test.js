// Thử bộ câu hỏi và phần chấm điểm, không cần API key: npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KHONG_GOI, baoCao, toolDaChon } from './cham.js';

const doc = f => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const cau = doc('cau-hoi.json'), nhan = [...Object.keys(doc('../mcp-permissions/quyen.json').host.tools), KHONG_GOI];
assert.equal(new Set(cau.map(c => c.id)).size, cau.length);
assert.equal(new Set(cau.map(c => c.cau)).size, cau.length);
for (const c of cau) assert.ok(nhan.includes(c.nhan), c.id);
for (const n of nhan) assert.ok(cau.some(c => c.nhan === n), n);
console.log(`PASS Bộ câu hỏi: ${cau.length} câu, đủ ${nhan.length} nhãn, không trùng`);

const tu = name => ({ type: 'tool_use', name }), chu = { type: 'text', text: '...' };
assert.equal(toolDaChon([chu]), KHONG_GOI);
assert.equal(toolDaChon([chu, tu('a')]), 'a');
assert.equal(toolDaChon([tu('a'), tu('a')]), 'a');
assert.equal(toolDaChon([tu('b'), tu('a')]), 'a+b');
console.log('PASS Nhận đúng tool model chọn');

const r = baoCao([['1', 'a', 'a'], ['2', 'a', 'b'], ['3', 'b', 'b'], ['4', KHONG_GOI, 'a+b']].map(([id, nhan, chon]) => ({ id, cau: 'q' + id, nhan, chon })), { model: 'm', luc: 't' });
assert.deepEqual([r.dung, r.tong], [2, 4]);
for (const x of ['2/4 (50.0%)', '| a | 1/2 (50.0%) |', '| 2 | q2 | a | b |', '| 4 | q4 | khong_goi | a+b |']) assert.ok(r.md.includes(x), x);
console.log('PASS Tính tỉ lệ và liệt kê câu sai');
