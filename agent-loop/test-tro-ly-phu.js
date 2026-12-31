// Test trợ lý phụ bằng model giả, không cần API key.
import assert from 'node:assert/strict';
import { docKho } from '../chatbot/kho.js';
import { taoTrace } from './trace.js';
import { TOOL_RA_SOAT, goiRaSoat, kiemChung } from './tro-ly-phu.js';
import { chayAgent } from './vong-lap.js';

const kho = await docKho(), { log, file } = taoTrace(import.meta.url, 'test-tro-ly-phu'), ids = kho.lessons.map(l => l.id), l8 = kho.lessons.find(l => l.id === 'l8');
const TRICH = l8.content.split('\n')[0].slice(0, 60), nhom = Array.from({ length: Math.ceil(ids.length / 5) }, (_, i) => ids.slice(i * 5, i * 5 + 5));
const tu = (name, input) => ['tool_use', { type: 'tool_use', name, input }], chu = text => ['end_turn', { type: 'text', text }];
const nop = (...p) => tu('nop_ket_qua', { phat_hien: p.map(([id, trich_dan]) => ({ id, trich_dan })) }), docHet = nhom.map(x => tu('doc_bai', { ids: x }));
let n = 0;
/** phu: kịch bản của trợ lý phụ, lượt cuối lặp lại. Agent chính luôn giao việc rồi trả lời. */
async function ca(ten, phu, kiemTra) {
  log('ca', { ten });
  const goi = { chinh: [], phu: [] };
  const client = { messages: { create: async p => {
    const ai = p.tools.some(t => t.name === TOOL_RA_SOAT.name) ? 'chinh' : 'phu', i = goi[ai].push(structuredClone(p)) - 1;
    const kich = ai === 'phu' ? phu : [tu(TOOL_RA_SOAT.name, { yeu_cau: 'quãng 5' }), chu('Trả lời')], [stop_reason, b] = kich[Math.min(i, kich.length - 1)];
    return { id: 'msg_gia', model: 'gia', stop_reason, usage: { input_tokens: 1, output_tokens: 1 }, content: [b.type === 'tool_use' ? { ...b, id: `${ai}${i}` } : b] };
  } } };
  await chayAgent({ client, model: 'gia', system: '', tools: [TOOL_RA_SOAT], cau: 'BÍ MẬT CỦA HỘI THOẠI CHÍNH: bài nào nhắc tới quãng 5?', log: (e, d) => log(e, { agent: 'chinh', ...d }), goiTool: b => goiRaSoat(b, { kho, client, model: 'gia', log }) });
  kiemTra(goi.chinh[1].messages.at(-1).content[0], goi);
  console.log('PASS', ten); n++;
}
await ca('Cách ly: agent chính chỉ nhận kết quả ngắn, trợ lý phụ không thấy hội thoại chính', [...docHet, nop(['l8', TRICH]), chu('Xong')], (kq, goi) => {
  assert.ok(!kq.is_error); assert.deepEqual(JSON.parse(kq.content), { so_bai_da_doc: ids.length, phat_hien: [{ id: 'l8', title: l8.title, trich_dan: TRICH }] });
  const chinh = JSON.stringify(goi.chinh), phu = JSON.stringify(goi.phu);
  for (const l of kho.lessons) { const doan = JSON.stringify(l.content).slice(1, -1); assert.ok(phu.includes(doan), l.id); assert.ok(!chinh.includes(doan), l.id); }
  assert.equal(goi.phu[0].messages.length, 1); assert.ok(!phu.includes('BÍ MẬT')); });
await ca('Kiểm chứng: câu trích bịa bị trả lại, sửa đúng mới được nhận', [...docHet, nop(['l8', 'Câu này không hề có trong bài']), nop(['l8', TRICH]), chu('Xong')], (kq, goi) => {
  assert.ok(!kq.is_error); assert.ok(!kq.content.includes('không hề có')); assert.match(JSON.stringify(goi.phu), /không có nguyên văn trong bài/); });
await ca('Kiểm chứng: chưa đọc hết mà nộp thì bị trả lại', [docHet[0], nop(), ...docHet.slice(1), nop(['l8', TRICH]), chu('Xong')], (kq, goi) => {
  assert.equal(JSON.parse(kq.content).so_bai_da_doc, ids.length); assert.match(JSON.stringify(goi.phu), /chưa đọc: /); });
await ca('Trợ lý phụ cứ bịa: agent chính nhận lỗi, không nhận kết quả bịa', [...docHet, nop(['l8', 'Câu này không hề có trong bài'])], (kq, goi) => { assert.equal(kq.is_error, true); assert.ok(!kq.content.includes('không hề có')); assert.equal(goi.phu.length, docHet.length + 3); }); // nộp y hệt 3 lần: không tiến triển
await ca('Mỗi lần sửa một kiểu nhưng vẫn sai: dừng sau 3 vòng sửa, mỗi vòng có phản hồi cụ thể', [...docHet, ...[1, 2, 3, 4, 5].map(i => nop(['l8', `Câu bịa thứ ${i} không có trong bài`]))], (kq, goi) => {
  assert.equal(kq.is_error, true); assert.equal(goi.phu.length, docHet.length + 4); // nộp 1 lần + sửa 3 vòng
  assert.match(goi.phu.at(-1).messages.at(-1).content[0].content, /l8: câu trích không có nguyên văn trong bài/); });
await ca('Trợ lý phụ không nộp mà báo xong: agent chính nhận lỗi', [...docHet, chu('Có bài l8.')], kq => { assert.equal(kq.is_error, true); assert.match(kq.content, /chua_dat/); });
const het = new Set(ids);
assert.deepEqual(kiemChung([], kho.lessons, het), []); assert.equal(kiemChung([{ id: 'l99', trich_dan: TRICH }, { id: 'l7', trich_dan: TRICH }, { id: 'l8', trich_dan: TRICH }, { id: 'l8', trich_dan: TRICH }], kho.lessons, het).length, 3);
console.log('PASS Bắt được mã lạ, trích từ bài khác và bài bị lặp'); n++;
console.log(`\nTất cả ${n} test trợ lý phụ đạt. Trace: ${file}`);
