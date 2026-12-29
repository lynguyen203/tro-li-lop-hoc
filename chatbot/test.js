// Thử phần host, không cần API key: node test.js
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { docKho } from './kho.js';
import { chat, handleToolUse } from './host.js';

const kho = await docKho();
const dem = f => kho.lessons.filter(f).length;
const goi = (input, name = 'search_lessons') => handleToolUse(kho, { id: 't', name, input });
const cases = [
  // tên ca, input, số bài mong đợi (đếm từ kho) hoặc đoạn chữ phải có trong lỗi
  ['Lọc chủ đề', { topic: 'Nhịp' }, dem(l => l.topic === 'Nhịp')],
  ['Lọc trình độ và độ khó', { level: 'Trung cấp', difficulty: 3 }, dem(l => l.level === 'Trung cấp' && l.difficulty === 3)],
  ['Từ khóa không dấu', { query: 'hop am bay' }, dem(l => /hợp âm bảy/i.test(l.title + l.summary + l.content))],
  ['Không có bài phù hợp (không phải lỗi)', { query: 'guitar' }, 0],
  ['Trình độ sai', { level: 'Basic' }, 'Cơ bản, Trung cấp hoặc Nâng cao'],
  ['Độ khó ngoài khoảng', { difficulty: 6 }, 'từ 1 đến 5'],
  ['Độ khó sai kiểu', { difficulty: '3' }, 'số nguyên'],
  ['Tham số lạ', { trinh_do: 'Cơ bản' }, 'Tham số hợp lệ'],
  ['Thiếu điều kiện', {}, 'ít nhất một'],
  ['Chủ đề không có', { topic: 'Hòa thanh' }, 'Hòa âm'],
  ['Tool không tồn tại', {}, 'Không có tool', 'delete_lesson']
];
for (const [ten, input, mong, name] of cases) {
  const r = goi(input, name);
  if (typeof mong === 'number') { assert.ok(!r.is_error, ten); assert.equal(JSON.parse(r.content).total, mong, ten); }
  else { assert.equal(r.is_error, true, ten); assert.ok(r.content.includes(mong), `${ten}: ${r.content}`); }
  console.log(`PASS ${ten} | ${JSON.stringify(input)} | ${r.is_error ? 'is_error: ' + r.content : 'total: ' + mong}`);
}

// Vòng lặp: model giả gọi sai, nhận is_error, sửa rồi gọi lại
const tu = (id, input) => ({ stop_reason: 'tool_use', content: [{ type: 'tool_use', id, name: 'search_lessons', input }] });
const kich = [tu('a', { topic: 'Hòa thanh' }), tu('b', { topic: 'Hòa âm' }), { stop_reason: 'end_turn', content: [{ type: 'text', text: 'xong' }] }];
const ev = [];
const traLoi = await chat({ messages: { create: async () => kich.shift() } }, kho, 'q', (e, d) => { if (['tool_use', 'tool_result', 'ket_thuc'].includes(e)) ev.push([e, d.is_error ?? false]); });
assert.equal(traLoi, 'xong');
assert.deepEqual(ev, [['tool_use', false], ['tool_result', true], ['tool_use', false], ['tool_result', false], ['ket_thuc', false]]);
console.log('PASS Vòng lặp gọi sai, sửa, gọi lại (model giả)');

// Khi website đã nối Google Sheet (API_URL khác rỗng); Sheet trả số dưới dạng chữ
const srv = createServer((q, s) => s.end(JSON.stringify({ lessons: kho.lessons.map(l => ({ ...l, difficulty: String(l.difficulty) })), stages: kho.stages })));
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const f = join(mkdtempSync(join(tmpdir(), 'kho-')), 'index.html');
writeFileSync(f, `const API_URL = 'http://127.0.0.1:${srv.address().port}/exec';`);
const kho2 = await docKho(f);
assert.equal(kho2.nguon, 'Google Sheet');
assert.equal(JSON.parse(handleToolUse(kho2, { id: 't', name: 'search_lessons', input: { difficulty: 3 } }).content).total, dem(l => l.difficulty === 3));
srv.closeAllConnections(); srv.close();
console.log('PASS Đọc kho từ API_URL (máy chủ giả)');
console.log(`\nTất cả đạt. Kho: ${kho.lessons.length} bài, nguồn: ${kho.nguon}`);
