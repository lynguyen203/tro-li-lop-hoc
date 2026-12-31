// Test chạy tiếp, không cần API key
// Phần chính dùng tiến trình con thật: tiến trình 1 bị SIGKILL giữa bước 2, tiến trình 2 chỉ có file trạng thái.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { docKho } from '../chatbot/kho.js';
import { lamViec } from './agent.js';
import { chuaDat, loiKeHoach } from './ke-hoach.js';
import { doc, luu, taoMoi } from './trang-thai.js';
import { ghiVao } from './trace.js';

const TD = ['Cơ bản', 'Trung cấp', 'Nâng cao'];
/** Model giả: lập kế hoạch 3 bước; mỗi bước gọi search_lessons rồi trả lời số bài. */
function modelGia(ghi = () => {}) {
  return { messages: { create: async p => {
    ghi(p);
    const cuoi = p.messages.at(-1).content, dau = p.messages[0].content;
    const tra = (stop_reason, content) => ({ id: 'msg_gia', model: 'gia', stop_reason, content, usage: { output_tokens: 10 } });
    if (!dau.includes('Chỉ làm bước')) return typeof cuoi === 'string'
      ? tra('tool_use', [{ type: 'tool_use', id: 'k', name: 'luu_ke_hoach', input: { cac_buoc: TD.map(t => ({ viec: `Đếm số bài trình độ ${t}`, done_when: { loai: 'so_bai', loc: { level: t } } })) } }]) : tra('end_turn', [{ type: 'text', text: 'Đã lưu.' }]);
    const t = TD.find(x => dau.split('Chỉ làm bước')[1].includes(x));
    return typeof cuoi === 'string' ? tra('tool_use', [{ type: 'tool_use', id: 't', name: 'search_lessons', input: { level: t } }])
      : tra('end_turn', [{ type: 'text', text: `${t}: ${JSON.parse(cuoi[0].content).total} bài` }]);
  } } };
}

if (process.argv[2] === 'con') { // tiến trình con: <file> <log> <file ghi yêu cầu> <moi|tiep> [bước bị tắt]
  const [file, log, yeuCau, lenh, tat] = process.argv.slice(3);
  await lamViec({ file, mucTieu: lenh === 'moi' ? 'Đếm số bài theo trình độ' : undefined, model: 'gia', kho: await docKho(), log: ghiVao(log),
    client: modelGia(p => appendFileSync(yeuCau, JSON.stringify(p) + '\n')),
    truocKhiXong: b => { if (b.id === tat) { process.kill(process.pid, 'SIGKILL'); return new Promise(() => {}); } } });
  process.exit(0);
}

const dir = mkdtempSync(join(tmpdir(), 'resume-')), f = n => join(dir, n), kho = await docKho();
const LOG = fileURLToPath(new URL(`logs/${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}_test-chay-tiep.jsonl`, import.meta.url));
const con = (yeuCau, ...a) => spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'con', f('tt.json'), LOG, f(yeuCau), ...a], { encoding: 'utf8' });
const yeuCau = n => readFileSync(f(n), 'utf8').trim().split('\n').map(x => JSON.parse(x));
let n = 0; const ok = t => { console.log('PASS', t); n++; };

const p1 = con('1.jsonl', 'moi', 'b2');
assert.equal(p1.signal, 'SIGKILL', p1.stderr);
let tt = doc(f('tt.json'));
assert.deepEqual(tt.ke_hoach.map(b => b.trang_thai), ['xong', 'dang_lam', 'cho']);
ok('Tiến trình 1 bị tắt giữa bước 2: file còn đủ kế hoạch và kết quả bước 1');
const kq1 = tt.ke_hoach[0].ket_qua;

const p2 = con('2.jsonl', 'tiep');
assert.equal(p2.status, 0, p2.stderr);
tt = doc(f('tt.json'));
assert.deepEqual(tt.ke_hoach.map(b => [b.trang_thai, b.so_lan]), [['xong', 1], ['xong', 2], ['xong', 1]]);
assert.equal(tt.so_phien, 2); assert.equal(tt.ke_hoach[0].ket_qua, kq1);
ok('Tiến trình 2 chạy tiếp từ bước 2 tới hết, không làm lại bước 1');

const y2 = yeuCau('2.jsonl');
assert.equal(y2[0].messages.length, 1);
for (const x of ['Đếm số bài theo trình độ', '[xong] b1', kq1, 'Chỉ làm bước b2']) assert.ok(y2[0].messages[0].content.includes(x), x);
assert.ok(!y2.some(p => p.messages[0].content.includes('Chỉ làm bước b1') || p.tools.some(t => t.name === 'luu_ke_hoach')));
ok('Ngữ cảnh mới hoàn toàn: một tin nhắn, dựng từ file, có mục tiêu, tiến độ, kết quả cũ; không lập lại kế hoạch');

const dem = Object.fromEntries(TD.map(t => [t, kho.lessons.filter(l => l.level === t).length]));
assert.deepEqual(tt.ke_hoach.map(b => b.ket_qua), TD.map(t => `${t}: ${dem[t]} bài`));
ok('Kết quả sau khi chạy tiếp đúng với kho bài giảng');

assert.equal(con('3.jsonl', 'tiep').status, 0);
assert.throws(() => yeuCau('3.jsonl'));
ok('Chạy tiếp khi đã xong hết: không gọi model');

const mo = (file, them = {}) => lamViec({ file, model: 'gia', kho, client: modelGia(), ...them });
const viec = (...ds) => ({ ...taoMoi('Đếm số bài theo trình độ'), so_buoc_da_tao: ds.length, ke_hoach: ds.map((x, i) => ({ id: `b${i + 1}`, viec: `Đếm số bài trình độ ${TD[i]}`, done_when: { loai: 'so_bai', loc: { level: TD[i] } }, trang_thai: 'cho', so_lan: 0, ket_qua: null, ly_do: null, ...x })) });
luu(f('api.json'), viec({}, {}));
let r = await mo(f('api.json'), { client: { messages: { create: async () => { throw Object.assign(new Error('x'), { status: 529 }); } } } });
assert.equal(r.trang_thai, 'dung'); assert.deepEqual(doc(f('api.json')).ke_hoach.map(b => [b.trang_thai, b.so_lan]), [['cho', 0], ['cho', 0]]);
assert.equal((await mo(f('api.json'))).trang_thai, 'hoan_thanh');
ok('Lỗi API: dừng, giữ nguyên chỗ, lần sau chạy tiếp được');

// AG 06: kế hoạch có kiểu, done_when kiểm tra được, lập lại khi bước hỏng
const log = ghiVao(LOG), dw = { loai: 'so_bai', loc: { level: 'Cơ bản' } }, buoc = done_when => ({ cac_buoc: [{ viec: 'Đếm số bài', done_when }] });
assert.deepEqual(loiKeHoach(buoc(dw), kho), []);
for (const [x, re] of [[{ cac_buoc: ['Đếm số bài'] }, /schema/], [{ cac_buoc: [{ viec: 'Đếm số bài' }] }, /schema/], [buoc({ loai: 'thay_on' }), /schema/], [buoc({ loai: 'so_bai', loc: {} }), /schema/],
  [buoc({ loai: 'so_bai', loc: { topic: 'Hòa thanh' } }), /Hòa âm/], [buoc({ loai: 'du_ten_bai', loc: { query: 'guitar' } }), /không khớp bài nào/]]) assert.match(loiKeHoach(x, kho).join(), re);
ok('Kế hoạch thiếu done_when, sai kiểu hoặc done_when không kiểm tra được thì không được lưu');
const tenNhip = kho.lessons.filter(l => l.topic === 'Nhịp').map(l => l.title);
assert.equal(chuaDat(dw, `Có ${dem['Cơ bản']} bài`, kho), null); assert.match(chuaDat(dw, 'Có 99 bài', kho), /không khớp/);
assert.equal(chuaDat({ loai: 'du_ten_bai', loc: { topic: 'Nhịp' } }, tenNhip.join('; '), kho), null); assert.match(chuaDat({ loai: 'du_ten_bai', loc: { topic: 'Nhịp' } }, tenNhip[0], kho), /còn thiếu/);
assert.equal(chuaDat({ loai: 'co_chu', cac_chu: ['quãng 5'] }, 'Có Quãng 5 đúng', kho), null); assert.match(chuaDat({ loai: 'co_chu', cac_chu: ['quãng 5'] }, 'x', kho), /thiếu/);
ok('done_when được chấm bằng dữ liệu trong kho, không theo lời model');

/** Bước nào có tên trong hong thì model giả luôn trả số sai. Lập lại kế hoạch thì trả các bước trong moi. */
function modelHong(hong, moi, ghi = []) {
  const goc = modelGia();
  return { messages: { create: async p => {
    const dau = p.messages[0].content, cuoi = p.messages.at(-1).content, m = goc.messages.create(p);
    if (dau.includes('Kế hoạch cũ bị hỏng') && typeof cuoi === 'string') { ghi.push(dau); const x = await m; x.content[0].input = { cac_buoc: moi }; return x; }
    if (dau.includes('Chỉ làm bước') && hong.some(h => dau.split('Chỉ làm bước')[1].includes(h)) && p.messages.length > 1) return { ...(await goc.messages.create({ ...p, messages: p.messages.slice(0, 1) })), stop_reason: 'end_turn', content: [{ type: 'text', text: 'Có 99 bài' }] };
    return typeof cuoi === 'string' && p.messages.length > 1 ? goc.messages.create({ ...p, messages: p.messages.slice(0, 1) }) : m;
  } } };
}
const thay = [{ viec: 'Tra lại rồi đếm các bài Trung cấp', done_when: { loai: 'so_bai', loc: { level: 'Trung cấp' } } }, { viec: 'Đếm số bài trình độ Nâng cao', done_when: { loai: 'so_bai', loc: { level: 'Nâng cao' } } }], nhac = [];
r = await mo(f('hong-buoc.json'), { mucTieu: 'Đếm số bài theo trình độ', client: modelHong(['Đếm số bài trình độ Trung cấp'], thay, nhac), log });
assert.equal(r.trang_thai, 'hoan_thanh'); assert.deepEqual(r.tt.ke_hoach.map(b => [b.id, b.trang_thai]), [['b1', 'xong'], ['b4', 'xong'], ['b5', 'xong']]);
assert.equal(r.tt.so_lan_lap_lai, 1); assert.deepEqual([r.tt.lich_su[0].buoc_hong, r.tt.lich_su[0].bo.map(b => b.id)], ['b2', ['b2', 'b3']]);
assert.match(r.tt.lich_su[0].ly_do, /số bài nêu ra không khớp/); assert.ok(nhac[0].includes('Lý do hỏng: chua_dat') && nhac[0].includes('- b1:'));
ok('Bước không đạt done_when: lập lại phần chưa xong, giữ bước đã xong, rồi hoàn thành');

r = await mo(f('hong-mai.json'), { mucTieu: 'Đếm số bài theo trình độ', client: modelHong(['Trung cấp'], thay), log });
assert.equal(r.trang_thai, 'co_buoc_loi'); assert.equal(r.tt.so_lan_lap_lai, 2); assert.match(r.ly_do, /Cần người xử lý/); assert.equal(r.tt.ke_hoach[0].trang_thai, 'xong');
const cam = { messages: { create: async () => { throw new Error('không được gọi model'); } } };
assert.equal((await mo(f('hong-mai.json'), { client: cam })).trang_thai, 'co_buoc_loi');
ok('Lập lại 2 lần vẫn hỏng: dừng và chuyển cho người, chạy tiếp cũng không lặp mãi');

luu(f('lap.json'), viec({ trang_thai: 'dang_lam', so_lan: 3 }, {}));
r = await mo(f('lap.json'));
assert.equal(r.trang_thai, 'hoan_thanh'); assert.match(r.tt.lich_su[0].ly_do, /Bị tắt giữa chừng/);
ok('Bước bị tắt giữa chừng 3 lần: coi là hỏng và lập lại kế hoạch');

writeFileSync(f('hong.json'), '{"phien_ban":1,');
await assert.rejects(mo(f('hong.json')), /bị hỏng/);
writeFileSync(f('sai.json'), '{"phien_ban":1}');
await assert.rejects(mo(f('sai.json')), /không đúng cấu trúc/);
await assert.rejects(mo(f('khong-co.json')), /Chưa có công việc/);
ok('File hỏng, sai cấu trúc hoặc không có: báo lỗi rõ, không âm thầm làm lại');

luu(f('do.json'), viec({ trang_thai: 'xong', ket_qua: 'x' }, {}));
await assert.rejects(mo(f('do.json'), { mucTieu: 'Việc khác' }), /chưa xong/);
assert.equal(doc(f('do.json')).ke_hoach[0].ket_qua, 'x');
ok('Tạo việc mới không ghi đè việc đang dở');
console.log(`\nTất cả ${n} test đạt. Trace: ${LOG}`);
