// Test phân loại lỗi, không cần API key. Dữ liệu ở đây là giả và không đi vào báo cáo.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { baoCao, docKetQua, docTrace } from './phan-loai-loi.js';

const nhom = p => p.flatMap(x => x.loi.map(l => l.nhom)), doc = f => readFileSync(new URL(f, import.meta.url), 'utf8');
let p = docTrace(doc('../chatbot/logs/20261228141923_tra_loi.jsonl'));
assert.deepEqual([p.length, nhom(p), p[0].xong], [1, ['gia_tri_khong_co'], true]);
assert.deepEqual(nhom(docTrace(doc('../chatbot/logs/20261228141917_goi_dung.jsonl'))), []);
console.log('PASS Đọc đúng hai log thật của T01: một lỗi giá trị không có trong kho, model tự sửa được');
assert.deepEqual(docTrace(doc('../mcp-server/logs/20261230014047_test-luat.jsonl')), []);
assert.deepEqual(docTrace(doc('../agent-loop/logs/20261229092018_test.jsonl')), []);
console.log('PASS Bỏ qua trace từ model giả');
const M = { event: 'model', model: 'claude-x' }, T = content => ({ event: 'tool_result', is_error: true, content }), j = (...a) => a.map(x => JSON.stringify(x)).join('\n');
p = docTrace(j({ event: 'user', text: 'a' }, { event: 'bat_dau', cau: 'a' }, M, T('Input sai schema. x'), T('TỪ CHỐI (host): x'), { event: 'hook_chan', content: 'BỊ CHẶN (hook): x' }, T('Lỗi hệ thống x'), T('lạ'), { event: 'cong_hoan_thanh', dat: false, thieu: ['x'] }, { event: 'ket_thuc', trang_thai: 'chua_dat' },
  { event: 'bat_dau', cau: 'b' }, M, { event: 'ket_thuc', trang_thai: 'vuot_gioi_han', gioi_han: 'soBuoc' }));
assert.equal(p.length, 2); assert.deepEqual(nhom(p), ['sai_schema', 'tu_choi_quyen', 'hook_chan', 'ha_tang', 'khac', 'khong_qua_cong', 'vuot_gioi_han']);
p = docKetQua(j({ cau: 'x', nhan: 'a', chon: 'b', dung: false }, { id: 'n01', lan: 1, dat: false, loi: ['thiếu bài'], trang_thai: 'xong' }, { id: 'n01', lan: 2, dat: true, loi: [], trang_thai: 'xong' }));
assert.deepEqual(nhom(p), ['sai_tool', 'sai_ket_qua']);
assert.match(baoCao([{ file: 'f', phien: p }]), /Số phiên chạy thật: 3.*\n.*lỗi: 2/);
console.log('PASS Xếp đúng từng nhóm lỗi, lỗi lạ vào nhóm chưa xếp được');
