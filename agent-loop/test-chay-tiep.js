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
      ? tra('tool_use', [{ type: 'tool_use', id: 'k', name: 'luu_ke_hoach', input: { cac_buoc: TD.map(t => `Đếm số bài trình độ ${t}`) } }]) : tra('end_turn', [{ type: 'text', text: 'Đã lưu.' }]);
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
const viec = (...ds) => ({ ...taoMoi('Đếm số bài theo trình độ'), ke_hoach: ds.map((x, i) => ({ id: `b${i + 1}`, viec: `Đếm số bài trình độ ${TD[i]}`, trang_thai: 'cho', so_lan: 0, ket_qua: null, ly_do: null, ...x })) });
luu(f('api.json'), viec({}, {}));
let r = await mo(f('api.json'), { client: { messages: { create: async () => { throw Object.assign(new Error('x'), { status: 529 }); } } } });
assert.equal(r.trang_thai, 'dung'); assert.deepEqual(doc(f('api.json')).ke_hoach.map(b => [b.trang_thai, b.so_lan]), [['cho', 0], ['cho', 0]]);
assert.equal((await mo(f('api.json'))).trang_thai, 'hoan_thanh');
ok('Lỗi API: dừng, giữ nguyên chỗ, lần sau chạy tiếp được');

luu(f('lap.json'), viec({ trang_thai: 'dang_lam', so_lan: 3 }, {}));
r = await mo(f('lap.json'));
assert.equal(r.trang_thai, 'co_buoc_loi'); assert.deepEqual(r.tt.ke_hoach.map(b => b.trang_thai), ['loi', 'xong']);
ok('Bước hỏng 3 lần: đánh dấu lỗi kèm lý do, làm tiếp bước sau, không lặp mãi');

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
