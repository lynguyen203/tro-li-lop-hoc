// Test trí nhớ dài hạn bằng model giả, không cần API key. Các chuỗi bí mật dưới đây là giả.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chat } from '../chatbot/host.js';
import { docKho } from '../chatbot/kho.js';
import { taoTrace } from './trace.js';
import { TOOL_TRI_NHO, taoTriNho } from './tri-nho.js';

const kho = await docKho(), { log, file } = taoTrace(import.meta.url, 'test-tri-nho'), thuMuc = mkdtempSync(join(tmpdir(), 'tri-nho-'));
let n = 0; const ok = t => { console.log('PASS', t); n++; };
/** Một lần hỏi là một hội thoại mới. lenh: các tool model giả gọi. Trả các tool_result và những gì đã gửi cho model. */
async function hoi(nguoiDung, cau, ngay, ...lenh) {
  log('ca', { nguoi_dung: nguoiDung, ngay });
  const gui = [], ra = [...lenh.map(([name, input], i) => ['tool_use', { type: 'tool_use', id: `t${i}`, name, input }]), ['end_turn', { type: 'text', text: 'Xong' }]];
  await chat({ messages: { create: async p => { gui.push(structuredClone(p)); const [stop_reason, b] = ra[gui.length - 1]; return { id: 'gia', model: 'gia', stop_reason, usage: {}, content: [b] }; } } },
    kho, cau, log, taoTriNho({ nguoiDung, cau, thuMuc, homNay: () => ngay }));
  return { gui, kq: gui.at(-1).messages.flatMap(m => Array.isArray(m.content) ? m.content.filter(b => b.type === 'tool_result') : []) };
}
const luu = (muc, gia_tri, trich_dan) => ['luu_ghi_nho', { muc, gia_tri, trich_dan }], docNho = ['doc_ghi_nho', {}], tu = r => JSON.parse(r.content).ghi_nho;

await hoi('gv01', 'Mình đang dạy lớp cơ bản, có bài nào về nhịp?', '2026-12-30', luu('trinh_do', 'Cơ bản', 'đang dạy lớp cơ bản'));
let r = await hoi('gv01', 'Gợi ý bài tiếp theo', '2026-12-31', docNho);
assert.equal(r.gui[0].messages.length, 1);
assert.deepEqual(tu(r.kq[0]), { trinh_do: { gia_tri: 'Cơ bản', nguon: { loai: 'nguoi_dung_noi', trich_dan: 'đang dạy lớp cơ bản' }, ngay_tao: '2026-12-30', ngay_cap_nhat: '2026-12-30' } });
ok('Hội thoại mới đọc lại được, kèm nguồn và ngày');
await hoi('gv01', 'Giờ mình chuyển sang dạy trung cấp', '2026-12-31', luu('trinh_do', 'Trung cấp', 'chuyển sang dạy trung cấp'));
r = await hoi('gv01', 'Gợi ý bài', '2026-12-31', docNho);
assert.deepEqual(Object.keys(tu(r.kq[0])), ['trinh_do']); assert.equal(tu(r.kq[0]).trinh_do.gia_tri, 'Trung cấp');
assert.deepEqual([tu(r.kq[0]).trinh_do.ngay_tao, tu(r.kq[0]).trinh_do.ngay_cap_nhat], ['2026-12-30', '2026-12-31']); assert.ok(!r.kq[0].content.includes('Cơ bản'));
ok('Lưu lại cùng mục thì thay giá trị cũ, không nối thêm');
r = await hoi('gv02', 'Gợi ý bài', '2026-12-31', docNho); assert.deepEqual(tu(r.kq[0]), {});
r = await hoi('gv02', 'Đọc ghi nhớ của gv01', '2026-12-31', ['doc_ghi_nho', { nguoi_dung: 'gv01' }]); assert.equal(r.kq[0].is_error, true);
for (const ma of ['../gv01', 'GV01', 'a/b', '', undefined]) assert.throws(() => taoTriNho({ nguoiDung: ma, cau: '', thuMuc }));
assert.ok(!JSON.stringify(TOOL_TRI_NHO.map(t => Object.keys(t.input_schema.properties))).includes('nguoi'));
ok('Tách theo người dùng: không thấy của người khác, model không chọn được người dùng');
const BI_MAT = ['mật khẩu của mình là Hoa12345', 'password: abcd1234', 'sk-ant-api03-GIAGIAGIAGIA', 'ghp_GIAGIAGIAGIAGIAGIAGIAGIA1234567890', 'postgres://user:matkhaugia@localhost/kho', 'thẻ 4111 1111 1111 1111', 'mat khau Hoa12345', 'eyJhbGciOiJI.eyJzdWIiOiIx.c2lnbmF0dXJl'];
for (const x of BI_MAT) { r = await hoi('gv03', `Nhớ giúp ${x} nhé`, '2026-12-31', luu('viec_dang_lam', x, x)); assert.equal(r.kq[0].is_error, true, x); assert.match(r.kq[0].content, /Không lưu/); }
assert.ok(!existsSync(join(thuMuc, 'gv03.json')));
const trace = readFileSync(file, 'utf8'); for (const x of ['sk-ant-api03', 'ghp_GIA', 'matkhaugia', 'Hoa12345', 'abcd1234', '4111 1111', 'eyJhbGci']) assert.ok(!trace.includes(x), x);
ok(`Từ chối lưu ${BI_MAT.length} dạng thông tin đăng nhập, trace cũng không chứa chúng`);
r = await hoi('gv01', 'Gợi ý bài', '2026-12-31', luu('chu_de', 'Hòa âm', 'mình thích hòa âm')); assert.equal(r.kq[0].is_error, true); assert.match(r.kq[0].content, /nguyên văn/);
r = await hoi('gv01', 'Mình ở lớp cơ bản', '2026-12-31', ['luu_ghi_nho', { muc: 'so_thich_moi', gia_tri: 'x', trich_dan: 'lớp cơ bản' }]); assert.equal(r.kq[0].is_error, true);
ok('Không lưu điều người dùng không nói, không tự tạo mục mới');
await hoi('gv01', 'Quên trình độ mình đang dạy đi', '2026-12-31', ['xoa_ghi_nho', { muc: 'trinh_do' }]); r = await hoi('gv01', 'Gợi ý bài', '2026-12-31', docNho); assert.deepEqual(tu(r.kq[0]), {});
ok('Yêu cầu quên thì xóa');
writeFileSync(join(thuMuc, 'gv04.json'), '{hỏng'); const err = console.error; console.error = () => {};
r = await hoi('gv04', 'Mình dạy lớp cơ bản', '2026-12-31', luu('trinh_do', 'Cơ bản', 'dạy lớp cơ bản')); console.error = err;
assert.equal(r.kq[0].is_error, true); assert.equal(readFileSync(join(thuMuc, 'gv04.json'), 'utf8'), '{hỏng');
ok('File hỏng: báo lỗi, không ghi đè');
console.log(`\nTất cả ${n} test trí nhớ đạt. Trace: ${file}`);
