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
async function ca(ten, kich, gioiHan, kiemTra, hooks, them = {}) {
  log('ca', { ten });
  const goi = [], chay = [];
  const client = { messages: { create: async (p, o) => {
    goi.push(structuredClone(p));
    const x = kich[Math.min(goi.length, kich.length) - 1];
    return typeof x === 'function' ? x(o, goi.length) : x;
  } } };
  const kq = await chayAgent({ client, model: 'gia', system: '', tools: [], cau: 'q', gioiHan, log, hooks, ...them, goiTool: async b => { chay.push(b.id); return handleToolUse(kho, b); } });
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

await ca('Giới hạn số bước: model gọi tool mãi', [(_, i) => r('tool_use', [tu('x', { query: `từ ${i}` })])], { soBuoc: 4 }, (kq, goi) => { assert.equal(kq.gioi_han, 'soBuoc'); assert.equal(goi.length, 4); });
await ca('Giới hạn số bước: pause_turn mãi', [r('pause_turn', [chu('.')])], { soBuoc: 4 }, (kq, goi) => { assert.equal(kq.gioi_han, 'soBuoc'); assert.equal(goi.length, 4); });
await ca('Giới hạn số tool', [r('tool_use', [tu('a'), tu('b'), tu('c')])], { soTool: 5 }, (kq, goi, chay) => { assert.equal(kq.gioi_han, 'soTool'); assert.equal(chay.length, 3); });
await ca('Giới hạn tổng token', [(_, i) => r('tool_use', [tu('x', { query: `từ ${i}` })])], { tongTokenRa: 25 }, (kq, goi) => { assert.equal(kq.gioi_han, 'tongTokenRa'); assert.equal(goi.length, 3); });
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

// AG 02: không tiến triển và chuyển cho người
await ca('Không tiến triển: cùng lệnh cùng kết quả 3 lần thì dừng sớm', [r('tool_use', [tu('x')])], {}, (kq, goi) => { la(kq, 'khong_tien_trien', 'tool_use'); assert.equal(goi.length, 3); assert.match(kq.ly_do, /3 lần/); });
await ca('Có tiến triển: lệnh khác nhau, hoặc gọi trùng trong một lượt, không bị dừng oan', [r('tool_use', [tu('a'), tu('b'), tu('c')]), r('tool_use', [tu('d', { topic: 'Hợp âm' })]), r('tool_use', [tu('e')]), A], {}, kq => la(kq, 'xong', 'end_turn'));
const hoSo = [], nhanViec = { chuyenNguoi: async h => { hoSo.push(h); } };
await ca('Chuyển cho người: model chủ động nhờ, không chạy tool khác cùng lượt', [r('tool_use', [tu('x')]), r('tool_use', [tu('y'), { type: 'tool_use', id: 'n', name: 'chuyen_cho_nguoi', input: { ly_do: 'Không có quyền xóa', can_nguoi_lam: 'Quản trị viên xóa bài l1' } }])], {}, (kq, goi, chay) => {
  la(kq, 'chuyen_nguoi', 'tool_use'); assert.deepEqual(chay, ['x']); assert.ok(kq.da_chuyen_nguoi); assert.equal(goi[0].tools.at(-1).name, 'chuyen_cho_nguoi');
  assert.equal(hoSo.at(-1).can_nguoi_lam, 'Quản trị viên xóa bài l1'); assert.deepEqual(hoSo.at(-1).da_goi, [{ name: 'search_lessons', input: { topic: 'Nhịp' }, is_error: false }]); }, {}, nhanViec);
await ca('Chuyển cho người: tự động khi vượt giới hạn hoặc không tiến triển', [r('tool_use', [tu('x')])], {}, kq => { assert.ok(kq.da_chuyen_nguoi); assert.equal(hoSo.at(-1).trang_thai, 'khong_tien_trien'); }, {}, nhanViec);
await ca('Xong bình thường thì không chuyển cho người', [A], {}, kq => { assert.equal(kq.da_chuyen_nguoi, undefined); assert.equal(hoSo.length, 2); }, {}, nhanViec);
await ca('Chuyển cho người bị lỗi: ghi rõ là chưa chuyển được', [r('tool_use', [tu('x')])], {}, kq => assert.equal(kq.da_chuyen_nguoi, false), {}, { chuyenNguoi: no });

// AG 05: ngân sách ngữ cảnh
const day = (id, token, input) => r('tool_use', [tu(id, input)], { usage: { input_tokens: 10, cache_read_input_tokens: token - 20, output_tokens: 10 } });
const NC = { nguCanh: { nganSach: 1000, giuLuot: 1 }, system: 'S' }, kqTool = p => p.messages.filter(m => Array.isArray(m.content)).flatMap(m => m.content).filter(b => b.type === 'tool_result');
const T = ['Nhịp', 'Hợp âm', 'Hòa âm', 'Cao độ'].map(topic => ({ topic }));
await ca('Dưới 50% ngân sách: không đụng tới hội thoại', [day('a', 100, { topic: 'Phân tích' }), day('b', 110, { topic: 'Phân tích', level: 'Nâng cao' }), A], {}, (kq, goi) => assert.ok(kqTool(goi[2]).every(b => !b.content.includes('Đã dọn'))), {}, { ...NC, nguCanh: { nganSach: 10000 } });
await ca('Từ 50%: dọn kết quả tool cũ, giữ lượt gần nhất, không gọi thêm model', [day('a', 100, T[0]), day('b', 600, T[1]), A], {}, (kq, goi) => {
  const k = kqTool(goi[2]); assert.match(k[0].content, /Đã dọn/); assert.equal(k[0].tool_use_id, 'a'); assert.ok(JSON.parse(k[1].content).total > 0); assert.equal(goi.length, 3); }, {}, { ...NC, nguCanh: { nganSach: 1000, giuLuot: 1, nguongTomTat: 5 } });
await ca('Từ 75%: tóm tắt phần cũ, giữ yêu cầu gốc và cặp gọi tool gần nhất', [day('a', 100, T[0]), day('b', 900, T[1]), r('end_turn', [chu('TÓM TẮT: đã tra Nhịp')]), A], {}, (kq, goi) => {
  la(kq, 'xong', 'end_turn'); assert.match(goi[2].system, /Tóm tắt phần đầu/); const m = goi[3].messages;
  assert.deepEqual(m.map(x => x.role), ['user', 'assistant', 'user']); assert.ok(m[0].content.startsWith('q\n') && m[0].content.includes('TÓM TẮT: đã tra Nhịp')); assert.equal(m[1].content[0].id, 'b'); assert.equal(m[2].content[0].tool_use_id, 'b'); assert.equal(kq.buoc, 4); }, {}, NC);
await ca('Tóm tắt hỏng: giữ nguyên hội thoại, thử tối đa 2 lần', [day('a', 100, T[0]), day('b', 900, T[1]), r('max_tokens', [chu('dở')]), day('c', 900, T[2]), r('max_tokens', [chu('dở')]), day('d', 900, T[3]), A], {}, (kq, goi) => {
  la(kq, 'xong', 'end_turn'); assert.equal(goi.length, 7); assert.equal(goi.at(-1).messages[0].content, 'q'); assert.ok(!JSON.stringify(goi.at(-1).messages).includes('dở')); }, {}, NC);
await ca('Phần đầu tools + system giống hệt ở mọi lần gọi, có đánh dấu lưu đệm', [day('a', 100, T[0]), day('b', 900, T[1]), r('end_turn', [chu('TÓM TẮT')]), day('c', 100, T[2]), A], {}, (kq, goi) => {
  const chinh = goi.filter(p => p.tools); assert.equal(chinh.length, 4); for (const p of chinh) assert.equal(JSON.stringify([p.tools, p.system]), JSON.stringify([chinh[0].tools, chinh[0].system]));
  assert.deepEqual(chinh[0].system.at(-1).cache_control, { type: 'ephemeral' }); }, {}, NC);
console.log(`\nTất cả ${n} test đạt. Trace: ${file}`);
