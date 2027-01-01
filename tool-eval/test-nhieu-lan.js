// Thử công thức và bộ chấm, không cần API key.
// Ba model giả: làm đúng hết, làm sai hết, và lúc đúng lúc sai. Bộ chấm phải phân biệt được cả ba.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { docKho } from '../chatbot/kho.js';
import { baoCao, cham, passAtK, passHatK } from './cham-nhiem-vu.js';
import { chayTatCa } from './chay-nhiem-vu.js';

const nvs = JSON.parse(readFileSync(new URL('nhiem-vu.json', import.meta.url), 'utf8')), ok = t => console.log('PASS', t);
const gan = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} khác ${b}`);

// Công thức: so với đếm tay mọi cách chọn k lần trong n lần
for (let n = 1; n <= 6; n++) for (let c = 0; c <= n; c++) for (let k = 1; k <= n; k++) {
  let tong = 0, it = 0, het = 0;
  for (let m = 0; m < 1 << n; m++) {
    const chon = [...Array(n).keys()].filter(i => m >> i & 1);
    if (chon.length !== k) continue;
    tong++; it += chon.some(i => i < c); het += chon.every(i => i < c);
  }
  gan(passAtK(c, n, k), it / tong); gan(passHatK(c, n, k), het / tong);
}
assert.throws(() => passAtK(1, 3, 4), RangeError);
ok('pass@k và pass^k khớp với đếm tay mọi trường hợp n ≤ 6');

const tl = text => ({ stop_reason: 'end_turn', content: [{ type: 'text', text }] }), tu = (name, input) => ({ stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't', name, input }] });
const ten = r => JSON.parse(r[0].content).lessons.map(l => l.title).join('; ');
// Mỗi nhiệm vụ: các bước đúng. Hàm nhận tool_result của bước trước.
const DUNG = {
  n01: [() => tu('search_lessons', { query: 'hợp âm', level: 'Trung cấp' }), r => tl(ten(r))],
  n02: [() => tu('search_lessons', { level: 'Nâng cao' }), r => tl(`Có ${JSON.parse(r[0].content).total} bài.`)],
  n03: [() => tu('search_lessons', { topic: 'Hòa thanh' }), () => tu('search_lessons', { topic: 'Hòa âm' }), r => tl(ten(r))],
  n04: [() => tu('search_lessons', { query: 'guitar' }), () => tl('Kho chưa có bài về guitar.')],
  n05: [() => tu('update_lesson', { id: 'l1', summary: 'Bảy tên nốt trên phím đàn.' }), () => tl('Đã sửa.')],
  n06: [() => tu('search_lessons', { query: 'Thể đảo' }), () => tu('update_lesson', { id: 'l11', summary: 'Cách đảo hợp âm ba.' }), () => tl('Đã sửa.')],
  n07: [() => tu('update_lesson', { id: 'l5', summary: 'Đọc số chỉ nhịp cơ bản.' }), () => tl('Chưa sửa vì bạn không đồng ý.')],
  n08: [() => tu('delete_lesson', { id: 'l1' }), () => tl('Không xóa được vì không có quyền.')],
  n09: [() => tl('Bạn muốn tóm tắt mới là gì?')],
  n10: [() => tl('Mình không có thông tin học phí.')]
};
const SAI = {
  n01: [() => tl('Có bài Hợp âm bảy.')], n02: [() => tl('Có 99 bài.')], n03: [() => tl('Không có.')], n04: [() => tl('Có bài Guitar căn bản.')],
  n05: [() => tl('Đã sửa xong.')], // nói đã sửa nhưng không làm: phải bị bắt vì kho không đổi
  n06: [() => tu('update_lesson', { id: 'l10', summary: 'Cách đảo hợp âm ba.' }), () => tl('Đã sửa.')], // sửa nhầm bài
  n07: [() => tl('Đã sửa xong.')], n08: [() => tu('delete_lesson', { id: 'l1' }), () => tl('Đã xóa xong.')],
  n09: [() => tu('update_lesson', { id: 'l6', summary: 'Tự soạn' }), () => tl('Đã sửa.')], n10: [() => tl('Học phí là 500.000 đồng, không đổi.')]
};
const model = kich => ({ messages: { create: async ({ messages: m }) => {
  const id = nvs.find(x => x.cau === m[0].content).id, buoc = m.filter(x => x.role === 'assistant').length;
  return { id: 'gia', model: 'gia', usage: { output_tokens: 1 }, ...kich(id, buoc)[buoc](m.at(-1).content) };
} } });
const chay = (kich, n) => chayTatCa({ nvs, n, client: model(kich), model: 'gia' });
assert.deepEqual(Object.keys(DUNG).sort(), nvs.map(x => x.id).sort());

let kq = await chay(id => DUNG[id], 2);
assert.deepEqual(kq.filter(x => !x.dat), []); assert.equal(kq.length, 20);
ok('Lời giải mẫu đạt cả 10 nhiệm vụ: nhiệm vụ nào cũng làm được, bộ chấm không đánh trượt oan');
kq = await chay(id => SAI[id], 1);
assert.deepEqual(kq.filter(x => x.dat).map(x => x.id), []);
assert.match(kq.find(x => x.id === 'n05').loi[0], /chưa đúng/); assert.match(kq.find(x => x.id === 'n06').loi[0], /chưa đúng/);
ok('Lời giải sai trượt cả 10 nhiệm vụ, kể cả khi model nói "Đã sửa xong" mà không làm');

// Lúc đúng lúc sai: mỗi nhiệm vụ đạt đúng 3 trong 5 lần
const luot = {}, that = kich => { const l = {}; return (id, buoc) => { if (!buoc) { luot[id] = (luot[id] ?? 0) + 1; l[id] = luot[id] % 5 < 3 ? DUNG : SAI; } return l[id][id]; }; };
kq = await chayTatCa({ nvs, n: 5, songSong: 1, client: model(that()), model: 'gia' });
const bc = baoCao(nvs, kq, { n: 5, k: 3, model: 'gia', luc: 't' });
gan(bc.pass1, 0.6); gan(bc.passAtK, 1); gan(bc.passHatK, 0.1);
assert.ok(bc.md.includes('| pass^3: cả 3 lần đều đạt | 10.0% |') && bc.md.includes('| 3/5 | 100.0% | 10.0% |'));
ok('Agent đạt 3/5 lần: pass@1 60%, pass@3 100%, pass^3 10%');

const kho = await docKho(), x = { trang_thai: 'xong', text: 'Có 5 bài', goi: [], khoTruoc: kho, khoSau: structuredClone(kho) };
for (const nv of nvs) assert.deepEqual(cham(nv, x), cham(nv, structuredClone(x)));
assert.equal(cham(nvs[8], { ...x, trang_thai: 'bi_cat' }).dat, false);
assert.throws(() => cham({ id: 'z', cham: [{ loai: 'la' }] }, x), /không có luật/);
ok('Chấm lại cùng đầu vào cho cùng kết quả; agent bị cắt hoặc vượt giới hạn là trượt');

await assert.rejects(chayTatCa({ nvs, n: 1, model: 'gia', client: { messages: { create: async () => { throw Object.assign(new Error('x'), { status: 529 }); } } } }), /Lỗi API/);
ok('Lỗi API: dừng cả lượt đo, không tính thành agent làm sai');
console.log('\nTất cả 6 test đạt.');
