// Test vòng lặp bằng model giả, không cần API key: npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { docKho } from '../chatbot/kho.js';
import { handleToolUse } from '../chatbot/host.js';
import { taoTrace } from './trace.js';
import { STOP_REASONS, chayAgent, thongBao } from './vong-lap.js';

const kho = await docKho(), { log, file } = taoTrace(import.meta.url, 'test');
const chu = text => ({ type: 'text', text }), tu = (id, input = { topic: 'Nhịp' }) => ({ type: 'tool_use', id, name: 'search_lessons', input });
const r = (stop_reason, content = [], them = {}) => ({ id: 'msg_gia', model: 'gia', stop_reason, content, usage: { output_tokens: 10 }, ...them });

let n = 0;
/** kich: danh sách phản hồi; phần tử cuối lặp lại mãi, để chứng minh vòng lặp tự dừng. */
async function ca(ten, kich, gioiHan, kiemTra, hooks) {
  log('ca', { ten });
  const goi = [], chay = [];
  const client = { messages: { create: async (p, o) => {
    goi.push(structuredClone(p));
    const x = kich[Math.min(goi.length, kich.length) - 1];
    return typeof x === 'function' ? x(o) : x;
  } } };
  const kq = await chayAgent({ client, model: 'gia', system: '', tools: [], cau: 'q', gioiHan, log, hooks, goiTool: async b => { chay.push(b.id); return handleToolUse(kho, b); } });
  kiemTra(kq, goi, chay);
  assert.ok(thongBao(kq));
  console.log('PASS', ten); n++;
}
const la = (kq, trang_thai, stop) => assert.deepEqual([kq.trang_thai, kq.stop_reason], [trang_thai, stop]);

// Đối chiếu với SDK đang cài: SDK có thêm stop_reason mới thì test này báo ngay
const dts = readFileSync(new URL('resources/messages/messages.d.ts', import.meta.resolve('@anthropic-ai/sdk')), 'utf8');
assert.deepEqual([...STOP_REASONS].sort(), [.../export type StopReason = ([^;]+);/.exec(dts)[1].matchAll(/'(\w+)'/g)].map(m => m[1]).sort());
console.log(`PASS Đủ ${STOP_REASONS.length} stop_reason theo SDK`); n++;

await ca('end_turn: trả lời', [r('end_turn', [chu('A')])], {}, kq => { la(kq, 'xong', 'end_turn'); assert.equal(kq.text, 'A'); });
await ca('end_turn rỗng: nhắc một lần rồi có trả lời', [r('end_turn'), r('end_turn', [chu('A')])], {}, (kq, goi) => { la(kq, 'xong', 'end_turn'); assert.equal(goi[1].messages.at(-1).role, 'user'); });
await ca('end_turn rỗng mãi: dừng', [r('end_turn')], {}, (kq, goi) => { la(kq, 'rong', 'end_turn'); assert.equal(goi.length, 2); });
await ca('stop_sequence: dừng và báo chuỗi nào', [r('stop_sequence', [chu('A')], { stop_sequence: 'HET' })], {}, kq => { la(kq, 'xong', 'stop_sequence'); assert.equal(kq.stop_sequence, 'HET'); });
await ca('tool_use: chạy nhiều tool, trả chung một tin nhắn', [r('tool_use', [tu('a'), tu('b', { topic: 'Hòa thanh' })]), r('end_turn', [chu('A')])], {}, (kq, goi) => {
  la(kq, 'xong', 'end_turn'); assert.deepEqual(goi[1].messages.at(-1).content.map(x => [x.tool_use_id, !!x.is_error]), [['a', false], ['b', true]]); });
await ca('pause_turn: gửi lại nguyên văn, không thêm tin nhắn user', [r('pause_turn', [chu('dở')]), r('end_turn', [chu('A')])], {}, (kq, goi) => {
  la(kq, 'xong', 'end_turn'); assert.deepEqual(goi[1].messages.at(-1), { role: 'assistant', content: [chu('dở')] }); });
await ca('max_tokens: không chạy tool dở dang, tăng max_tokens rồi gọi lại', [r('max_tokens', [tu('do')]), r('end_turn', [chu('A')])], { maxTokens: 1000 }, (kq, goi, chay) => {
  la(kq, 'xong', 'end_turn'); assert.deepEqual(goi.map(g => g.max_tokens), [1000, 4000]); assert.equal(goi[1].messages.length, 1); assert.equal(chay.length, 0); });
await ca('max_tokens tới trần: báo bị cắt', [r('max_tokens', [chu('nửa')])], {}, (kq, goi) => { la(kq, 'bi_cat', 'max_tokens'); assert.equal(goi.at(-1).max_tokens, 8192); assert.match(thongBao(kq), /bị cắt/); });
await ca('model_context_window_exceeded: báo bị cắt, không chạy tool', [r('model_context_window_exceeded', [chu('nửa'), tu('x')])], {}, (kq, goi, chay) => { la(kq, 'bi_cat', 'model_context_window_exceeded'); assert.equal(goi.length, 1); assert.equal(chay.length, 0); });
await ca('refusal: dừng, bỏ phần chữ, ghi nhóm', [r('refusal', [chu('nửa')], { stop_details: { type: 'refusal', category: 'cyber' } })], {}, (kq, goi) => { la(kq, 'tu_choi', 'refusal'); assert.equal(kq.text, ''); assert.equal(kq.nhom, 'cyber'); assert.equal(goi.length, 1); });
await ca('schema_enforcement_failed: bỏ phản hồi, thử lại một lần', [r('schema_enforcement_failed', [tu('x')]), r('end_turn', [chu('A')])], {}, (kq, goi, chay) => { la(kq, 'xong', 'end_turn'); assert.equal(chay.length, 0); assert.equal(goi[1].messages.length, 1); });
await ca('schema_enforcement_failed mãi: dừng', [r('schema_enforcement_failed', [tu('x')])], {}, (kq, goi, chay) => { la(kq, 'sai_schema', 'schema_enforcement_failed'); assert.equal(goi.length, 2); assert.equal(chay.length, 0); });
await ca('stop_reason lạ: dừng an toàn, không chạy tool', [r('gia_tri_moi', [tu('x')])], {}, (kq, goi, chay) => { la(kq, 'khong_ro', 'gia_tri_moi'); assert.equal(chay.length, 0); });

await ca('Giới hạn số bước: model gọi tool mãi', [r('tool_use', [tu('x')])], { soBuoc: 4 }, (kq, goi) => { assert.equal(kq.gioi_han, 'soBuoc'); assert.equal(goi.length, 4); });
await ca('Giới hạn số bước: pause_turn mãi', [r('pause_turn', [chu('.')])], { soBuoc: 4 }, (kq, goi) => { assert.equal(kq.gioi_han, 'soBuoc'); assert.equal(goi.length, 4); });
await ca('Giới hạn số tool', [r('tool_use', [tu('a'), tu('b'), tu('c')])], { soTool: 5 }, (kq, goi, chay) => { assert.equal(kq.gioi_han, 'soTool'); assert.equal(chay.length, 3); });
await ca('Giới hạn tổng token', [r('tool_use', [tu('x')])], { tongTokenRa: 25 }, (kq, goi) => { assert.equal(kq.gioi_han, 'tongTokenRa'); assert.equal(goi.length, 3); });
await ca('Giới hạn thời gian: hủy cả lần gọi đang chờ', [({ signal }) => new Promise((_, loi) => { const giu = setTimeout(() => {}, 5000); signal.addEventListener('abort', () => { clearTimeout(giu); loi(signal.reason); }); })], { thoiGianMs: 100 }, kq => assert.equal(kq.gioi_han, 'thoiGianMs'));
await ca('Lỗi API: dừng, không ném lỗi ra ngoài', [() => { throw Object.assign(new Error('x'), { status: 529 }); }], {}, kq => la(kq, 'loi_api', null));
const A = r('end_turn', [chu('A')]);
await ca('Hook trước tool: chặn thì tool không chạy, model nhận lý do', [r('tool_use', [tu('x'), tu('y')]), A], {}, (kq, goi, chay) => {
  la(kq, 'xong', 'end_turn'); assert.deepEqual(chay, ['y']); const [x, y] = goi[1].messages.at(-1).content; assert.match(x.content, /BỊ CHẶN \(hook\): cấm x/); assert.ok(x.is_error && !y.is_error); },
  { truocTool: b => b.id === 'x' ? 'cấm x' : null });
await ca('Cổng hoàn thành: còn thiếu thì phải làm tiếp', [r('end_turn', [chu('xong rồi')]), r('tool_use', [tu('x')]), A], {}, (kq, goi) => {
  la(kq, 'xong', 'end_turn'); assert.equal(kq.text, 'A'); assert.match(goi[1].messages.at(-1).content, /thiếu bước x/); },
  (() => { let da = false; return { sauTool: () => { da = true; }, truocKhiXong: () => da ? [] : ['thiếu bước x'] }; })());
await ca('Cổng hoàn thành: model cứ đòi xong thì dừng ở chua_dat', [r('end_turn', [chu('xong rồi')])], {}, (kq, goi) => {
  la(kq, 'chua_dat', 'end_turn'); assert.equal(goi.length, 3); assert.equal(kq.text, ''); assert.match(thongBao(kq), /chưa được xác nhận/); }, { truocKhiXong: () => ['thiếu'] });
await ca('Cổng áp dụng cả với stop_sequence', [r('stop_sequence', [chu('A')], { stop_sequence: 'HET' })], {}, kq => la(kq, 'chua_dat', 'stop_sequence'), { truocKhiXong: () => ['thiếu'] });
const no = () => { throw new Error('hỏng'); };
await ca('Hook trước tool bị lỗi: không cho chạy tool', [r('tool_use', [tu('x')]), A], {}, (kq, goi, chay) => assert.equal(chay.length, 0), { truocTool: no });
await ca('Cổng hoặc hook sau tool bị lỗi: không cho qua', [r('tool_use', [tu('x')]), A], {}, kq => assert.equal(kq.trang_thai, 'chua_dat'), { sauTool: no, truocKhiXong: () => [] });
console.log(`\nTất cả ${n} test đạt. Trace: ${file}`);
