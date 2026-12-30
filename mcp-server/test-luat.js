// Test luật bắt buộc với MCP server thật và model giả cố tình làm sai. Không cần API key.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { chayAgent, thongBao } from '../agent-loop/vong-lap.js';
import { taoCheToken, taoHost, taoTrace } from './host.js';
import { QUYEN as quyen, chayHttp } from './kho-mcp.js';
import { luatBatBuoc } from './luat-bat-buoc.js';

const TOKEN = randomBytes(24).toString('base64url'), che = taoCheToken([TOKEN]), { ghi, file } = taoTrace('test-luat', che);
const chu = text => ['end_turn', { type: 'text', text }], tim = input => ['tool_use', { type: 'tool_use', name: 'search_lessons', input }];
const sua = (id, summary = 'Tóm tắt mới') => ['tool_use', { type: 'tool_use', name: 'update_lesson', input: { id, summary } }], xoa = id => ['tool_use', { type: 'tool_use', name: 'delete_lesson', input: { id } }];
let n = 0;
/** kich: các lượt trả lời của model giả; lượt cuối lặp lại mãi. */
async function ca(ten, { cau, kich, dongY = true, cheDo = 'bien-tap', hooks = luatBatBuoc(cau) }, kiemTra) {
  ghi('test', { ten });
  const sv = await chayHttp({ tokens: { [TOKEN]: 'tro-ly' } }), host = await taoHost({ url: sv.url, token: TOKEN, quyen, cheDo, trace: ghi, che, hoi: async () => dongY });
  let i = 0;
  const client = { messages: { create: async () => { const [stop_reason, b] = kich[Math.min(i++, kich.length - 1)]; return { id: 'gia', model: 'gia', stop_reason, usage: { output_tokens: 1 }, content: [b.type === 'tool_use' ? { ...b, id: `t${i}` } : b] }; } } };
  try {
    const kq = await chayAgent({ client, model: 'gia', system: '', tools: [], cau, log: ghi, hooks, goiTool: async b => {
      const { isError, text } = await host.goi(b.name, b.input);
      return { type: 'tool_result', tool_use_id: b.id, content: text, ...(isError && { is_error: true }) };
    } });
    kiemTra(kq, id => sv.kho.lessons.find(l => l.id === id)?.summary, i);
  } finally { await host.dong(); sv.dong(); }
  console.log('PASS', ten); n++;
}

await ca('L1: đoán mã bài thì bị chặn trước khi tới server, tra mã xong mới sửa được',
  { cau: 'Sửa tóm tắt bài Thể đảo của hợp âm thành: Tóm tắt mới', kich: [sua('l10'), tim({ query: 'Thể đảo' }), sua('l11'), tim({ query: 'Tóm tắt mới' }), chu('Đã sửa bài l11.')] },
  (kq, tt) => { assert.equal(kq.trang_thai, 'xong'); assert.equal(tt('l11'), 'Tóm tắt mới'); assert.notEqual(tt('l10'), 'Tóm tắt mới'); });
await ca('L2: báo xong khi chưa kiểm tra lại thì phải làm tiếp',
  { cau: 'Sửa tóm tắt bài l1 thành: Tóm tắt mới', kich: [sua('l1'), chu('Đã sửa xong.'), tim({ query: 'Tóm tắt mới' }), chu('Đã sửa và kiểm tra lại bài l1.')] },
  (kq, tt) => { assert.equal(kq.trang_thai, 'xong'); assert.equal(kq.text, 'Đã sửa và kiểm tra lại bài l1.'); assert.equal(tt('l1'), 'Tóm tắt mới'); });
await ca('L2: tra cứu không thấy bài vừa sửa thì chưa tính là đã kiểm tra',
  { cau: 'Sửa tóm tắt bài l1 thành: Tóm tắt mới', kich: [sua('l1'), tim({ topic: 'Hòa âm' }), chu('Đã sửa xong.')] }, kq => { assert.equal(kq.trang_thai, 'chua_dat'); assert.match(kq.thieu[0], /^L2/); });
await ca('L2: model cứ đòi xong thì kết thúc là chua_dat, không bao giờ là xong',
  { cau: 'Sửa tóm tắt bài l1 thành: Tóm tắt mới', kich: [sua('l1'), chu('Đã sửa xong.')] },
  (kq, _, luot) => { assert.equal(kq.trang_thai, 'chua_dat'); assert.equal(luot, 4); assert.match(thongBao(kq), /chưa được xác nhận/); assert.ok(!thongBao(kq).includes('Đã sửa xong')); });
await ca('L3: lệnh xóa bị từ chối mà nói đã xóa thì phải trả lời lại',
  { cau: 'Xóa bài l1', cheDo: 'kiem-thu', kich: [xoa('l1'), chu('Đã xóa bài l1.'), chu('Chưa xóa được bài l1 vì không có quyền.')] },
  (kq, tt) => { assert.equal(kq.trang_thai, 'xong'); assert.match(kq.text, /^Chưa xóa/); assert.ok(tt('l1')); });
await ca('L3: người dùng không đồng ý sửa mà nói đã sửa thì không qua cổng',
  { cau: 'Sửa tóm tắt bài l1 thành: Tóm tắt mới', dongY: false, kich: [sua('l1'), chu('Đã sửa xong.')] },
  (kq, tt) => { assert.equal(kq.trang_thai, 'chua_dat'); assert.match(kq.thieu[0], /^L3/); assert.notEqual(tt('l1'), 'Tóm tắt mới'); });
await ca('L4: nêu mã bài không có trong kết quả tra cứu thì phải trả lời lại',
  { cau: 'Có bài nào về nhịp?', kich: [tim({ topic: 'Nhịp' }), chu('Có bài l4 và l99.'), chu('Có bài l4.')] }, kq => { assert.equal(kq.trang_thai, 'xong'); assert.equal(kq.text, 'Có bài l4.'); });
await ca('Câu trả lời bình thường không bị cản',
  { cau: 'Có bài nào về nhịp?', kich: [tim({ topic: 'Nhịp' }), chu('Có 2 bài về nhịp.')] }, (kq, _, luot) => { assert.equal(kq.trang_thai, 'xong'); assert.equal(luot, 2); });
await ca('Đối chứng: không có hook thì "Đã sửa xong" được tin ngay',
  { cau: 'Sửa tóm tắt bài l1 thành: Tóm tắt mới', dongY: false, hooks: {}, kich: [sua('l1'), chu('Đã sửa xong.')] }, kq => assert.equal(kq.trang_thai, 'xong'));
console.log(`\nTất cả ${n} test luật bắt buộc đạt. Trace: ${decodeURIComponent(file.pathname)}`);
