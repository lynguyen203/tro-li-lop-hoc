// Test bằng model giả, không cần API key: npm test
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chat, handleToolUse } from '../chatbot/host.js';
import { docKho } from '../chatbot/kho.js';
import { doc, lamViec, luu, taoMoi } from './agent.js';
import { docJson, ghiVao, taoTrace } from './chung.js';
import { chuaDat, loiKeHoach } from './ke-hoach.js';
import { TOOL_TRI_NHO, taoTriNho } from './tri-nho.js';
import { TOOL_RA_SOAT, chiaViec, goiRaSoat, kiemChung, loiPhieu, raSoat } from './tro-ly-phu.js';
import { STOP_REASONS, chayAgent, thongBao } from './vong-lap.js';

const kho = await docKho();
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

const { log, file: LOG } = taoTrace(import.meta.url, 'test');
let n = 0, tong = 0;
const ok = ten => { console.log('PASS', ten); n++; };
const phan = async (ten, chay) => { console.log(`\n== ${ten}`); log('phan', { ten }); n = 0; await chay(); tong += n; console.log(`${ten}: ${n} test đạt`); };

await phan('Vòng lặp', async () => {
  const chu = text => ({ type: 'text', text }), tu = (id, input = { topic: 'Nhịp' }) => ({ type: 'tool_use', id, name: 'search_lessons', input });
  const r = (stop_reason, content = [], them = {}) => ({ id: 'msg_gia', model: 'gia', stop_reason, content, usage: { output_tokens: 10 }, ...them });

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
    ok(ten);
  }
  const la = (kq, trang_thai, stop) => assert.deepEqual([kq.trang_thai, kq.stop_reason], [trang_thai, stop]);

  // Đối chiếu với SDK đang cài: SDK có thêm stop_reason mới thì test này báo ngay
  const dts = readFileSync(new URL('resources/messages/messages.d.ts', import.meta.resolve('@anthropic-ai/sdk')), 'utf8');
  assert.deepEqual([...STOP_REASONS].sort(), [.../export type StopReason = ([^;]+);/.exec(dts)[1].matchAll(/'(\w+)'/g)].map(m => m[1]).sort());
  ok(`Đủ ${STOP_REASONS.length} stop_reason theo SDK`);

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
});

// Dùng tiến trình con thật: tiến trình 1 bị SIGKILL giữa bước 2, tiến trình 2 chỉ có file trạng thái
await phan('Nhiều bước, chạy tiếp', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'resume-')), f = n => join(dir, n);
  const con = (yeuCau, ...a) => spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'con', f('tt.json'), LOG, f(yeuCau), ...a], { encoding: 'utf8' });
  const yeuCau = n => readFileSync(f(n), 'utf8').trim().split('\n').map(x => JSON.parse(x));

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
  const dw = { loai: 'so_bai', loc: { level: 'Cơ bản' } }, buoc = done_when => ({ cac_buoc: [{ viec: 'Đếm số bài', done_when }] });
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
});

await phan('Trợ lý phụ', async () => {
  const ids = kho.lessons.map(l => l.id), l8 = kho.lessons.find(l => l.id === 'l8');
  const TRICH = l8.content.split('\n')[0].slice(0, 60), nhom = Array.from({ length: Math.ceil(ids.length / 5) }, (_, i) => ids.slice(i * 5, i * 5 + 5));
  const tu = (name, input) => ['tool_use', { type: 'tool_use', name, input }], chu = text => ['end_turn', { type: 'text', text }];
  const nop = (...p) => tu('nop_ket_qua', { phat_hien: p.map(([id, trich_dan]) => ({ id, trich_dan })) }), docHet = nhom.map(x => tu('doc_bai', { ids: x }));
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
    ok(ten);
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
  ok('Bắt được mã lạ, trích từ bài khác và bài bị lặp');
});

await phan('Nhiều phiên song song', async () => {
  const ids = kho.lessons.map(l => l.id), cauDau = id => kho.lessons.find(l => l.id === id).content.split('\n')[0].slice(0, 60), yeu_cau = 'nhắc tới quãng 5';
  /** neu: { p1: [mã bài phiên đó cho là phù hợp] }. xu: câu trả lời của bước đối chiếu. hong: phiên luôn trích bịa. Mọi phiên chờ nhau ở lượt đầu: nếu không chạy song song thì test treo và hết giờ. */
  async function chayGia(ten, soPhien, { neu = {}, xu = [], hong = [], thuMuc = mkdtempSync(join(tmpdir(), 'phien-')) }) {
    log('ca', { ten });
    const goi = {}; let mo, den = 0; const duMat = new Promise(r => { mo = r; });
    const client = { messages: { create: async (p, { signal }) => {
      const dau = p.messages[0].content, ma = /^PHIẾU GIAO VIỆC (p\d)/.exec(dau)?.[1] ?? 'doi-chieu', i = (goi[ma] ??= []).push(structuredClone(p)) - 1;
      if (ma !== 'doi-chieu' && i === 0) { if (++den === soPhien) mo(); await Promise.race([duMat, new Promise((_, loi) => signal.addEventListener('abort', () => loi(signal.reason)))]); }
      const cua = [...dau.matchAll(/^- (l\d+):/gm)].map(m => m[1]), nhom = Math.ceil(cua.length / 5);
      const tu = (name, input) => ['tool_use', { type: 'tool_use', id: `${ma}-${i}`, name, input }];
      const [stop_reason, b] = ma === 'doi-chieu' ? (i < xu.length ? tu('nop_phan_xu', { quyet_dinh: xu[i] }) : ['end_turn', { type: 'text', text: 'Xong' }])
        : i < nhom ? tu('doc_bai', { ids: cua.slice(i * 5, i * 5 + 5) })
        : hong.includes(ma) ? tu('nop_ket_qua', { phat_hien: [{ id: cua[0], trich_dan: `Câu bịa thứ ${i} của ${ma}` }] })
        : i === nhom ? tu('nop_ket_qua', { phat_hien: (neu[ma] ?? []).map(id => ({ id, trich_dan: cauDau(id) })) }) : ['end_turn', { type: 'text', text: 'Xong' }];
      return { id: 'gia', model: 'gia', stop_reason, usage: { input_tokens: 100, output_tokens: 10 }, content: [b] };
    } } };
    const su = [], kq = await raSoat({ yeu_cau }, { kho, client, model: 'gia', soPhien, thuMuc, log: (e, d) => { su.push({ e, ...d }); log(e, d); } });
    return { kq, goi, su, thuMuc };
  }
  for (const k of [2, 3, 4]) {
    const neu = Object.fromEntries(chiaViec(kho.lessons, k, yeu_cau).map(p => [p.ma, p.pham_vi.duoc_doc.includes('l8') ? ['l8'] : []]));
    const { kq, goi, su, thuMuc } = await chayGia(`${k} phiên`, k, { neu }), ma = Object.keys(neu);
    assert.ok(kq.dat); assert.deepEqual(kq.ket_qua.phat_hien.map(x => x.id), ['l8']); assert.equal(kq.ket_qua.doi_chieu.so_mau_thuan, 0); assert.equal(goi['doi-chieu'], undefined);
    assert.ok(su.findLastIndex(x => x.e === 'mo_phien') < su.findIndex(x => x.e === 'dong_phien'));
    assert.deepEqual(readdirSync(thuMuc).sort(), ma.map(m => `${m}.json`)); for (const m of ma) assert.equal(docJson(join(thuMuc, `${m}.json`)).phieu.ma, m);
    for (const m of ma) for (const l of kho.lessons) assert.equal(JSON.stringify(goi[m]).includes(JSON.stringify(l.content).slice(1, -1)), goi[m][0].messages[0].content.includes(`- ${l.id}:`), `${m} ${l.id}`);
    for (const m of ma) for (const m2 of ma) if (m !== m2) assert.ok(!JSON.stringify(goi[m]).includes(`${m2}-`));
    assert.equal(kq.token_vao, Object.values(goi).flat().length * 100);
  }
  ok('2, 3, 4 phiên chạy chồng thời gian, hội thoại tách riêng, mỗi phiên một file');
  const d = mkdtempSync(join(tmpdir(), 'phien-')); writeFileSync(join(d, 'p2.json'), 'CŨ');
  await assert.rejects(chayGia('File của phiên đã tồn tại', 2, { thuMuc: d }), /EEXIST/); assert.equal(readFileSync(join(d, 'p2.json'), 'utf8'), 'CŨ');
  ok('Trùng file thì báo lỗi, không ghi đè');

  const ps = chiaViec(kho.lessons, 3, yeu_cau); assert.deepEqual(loiPhieu(ps, kho.lessons), []);
  for (const k of ['muc_tieu', 'pham_vi', 'tools', 'ket_qua_phai_nop', 'ngan_sach']) { const x = structuredClone(ps); delete x[1][k]; assert.ok(loiPhieu(x, kho.lessons).includes(`p2: thiếu ${k}`), k); }
  const lech = structuredClone(ps); lech[0].pham_vi.duoc_doc.shift(); assert.match(loiPhieu(lech, kho.lessons).join(), /có 1 phiên đọc, cần 2/);
  for (const k of [0, 5, 2.5]) assert.throws(() => chiaViec(kho.lessons, k, yeu_cau));
  ok('Phiếu thiếu phạm vi, tool, kết quả phải nộp hoặc ngân sách thì không được chạy');
  const { goi: g1 } = await chayGia('Phiếu tới tay phiên', 2, {});
  for (const x of ['Phạm vi (20 bài)', 'Không làm:', 'Tool được dùng: doc_bai, nop_ket_qua', 'Kết quả phải nộp', 'Ngân sách: 10 lần gọi model']) assert.ok(g1.p1[0].messages[0].content.includes(x), x);
  assert.deepEqual(g1.p1[0].tools.map(t => t.name), ['doc_bai', 'nop_ket_qua']);
  ok('Phiên nhận đủ phiếu và chỉ có đúng tool ghi trong phiếu');

  const q = (id, phu_hop, trich_dan = cauDau(id)) => ({ id, phu_hop, trich_dan, ly_do: 'Căn cứ câu trích trong bài' });
  let x = await chayGia('Mâu thuẫn', 2, { neu: { p1: ['l8', 'l9'], p2: ['l8', 'l1'] }, xu: [[q('l9', true)], [q('l9', true), q('l1', false, 'Câu này không có trong bài')], [q('l9', true), q('l1', false)]] });
  assert.deepEqual(x.kq.ket_qua.phat_hien.map(f => f.id), ['l8', 'l9']); assert.deepEqual(x.kq.ket_qua.doi_chieu, { so_phien: 2, so_mau_thuan: 2, chua_ket_luan: [], chi_mot_phien_doc: [] });
  const qd = x.su.filter(s => s.e === 'quyet_dinh'); assert.deepEqual(qd.map(s => [s.id, s.ket_luan]).sort(), [['l1', 'khong_phu_hop'], ['l9', 'phu_hop']]);
  for (const s of qd) { assert.equal(s.y_kien.length, 2); assert.ok(s.ly_do); assert.ok(kho.lessons.find(l => l.id === s.id).content.includes(s.bang_chung)); }
  const nhan = x.goi['doi-chieu']; assert.match(nhan[1].messages.at(-1).content[0].content, /thiếu kết luận cho l1/); assert.match(nhan[2].messages.at(-1).content[0].content, /l1: câu trích không có nguyên văn/);
  ok('Mâu thuẫn: kết luận theo câu trích có thật, thiếu bài hoặc trích bịa bị trả lại, ghi nhật ký từng quyết định');
  x = await chayGia('Đối chiếu không xong', 2, { neu: { p1: ['l8', 'l9'], p2: ['l8'] }, xu: [] });
  assert.deepEqual(x.kq.ket_qua.phat_hien.map(f => f.id), ['l8']); assert.deepEqual(x.kq.ket_qua.doi_chieu.chua_ket_luan, ['l9']); assert.equal(x.su.find(s => s.e === 'quyet_dinh').ket_luan, 'chua_ket_luan');
  ok('Không đối chiếu được: để ngỏ và báo ra, không tự chọn một bên');
  x = await chayGia('Một phiên hỏng', 2, { neu: { p1: ['l8'] }, hong: ['p2'] });
  assert.ok(x.kq.dat); assert.equal(x.kq.ket_qua.doi_chieu.chi_mot_phien_doc.length, ids.length);
  x = await chayGia('Cả hai phiên hỏng', 2, { hong: ['p1', 'p2'] }); assert.equal(x.kq.dat, false);
  ok('Một phiên hỏng: vẫn có kết quả nhưng báo là chỉ một phiên đọc; hỏng hết thì báo lỗi');
  const gui = []; await chat({ messages: { create: async p => { gui.push(p); return { id: 'gia', model: 'gia', stop_reason: 'end_turn', usage: {}, content: [{ type: 'text', text: 'A' }] }; } } }, kho, 'q', () => {}, undefined, 3);
  await chat({ messages: { create: async p => { gui.push(p); return { id: 'gia', model: 'gia', stop_reason: 'end_turn', usage: {}, content: [{ type: 'text', text: 'A' }] }; } } }, kho, 'q', () => {});
  assert.deepEqual(gui.map(p => p.tools.map(t => t.name)), [['search_lessons', 'ra_soat_noi_dung'], ['search_lessons']]);
  ok('Chatbot: có --phien thì thêm tool đọc toàn văn, không có thì giữ như cũ');
});

// Các chuỗi bí mật dưới đây là giả
await phan('Trí nhớ', async () => {
  const thuMuc = mkdtempSync(join(tmpdir(), 'tri-nho-'));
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
  const trace = readFileSync(LOG, 'utf8'); for (const x of ['sk-ant-api03', 'ghp_GIA', 'matkhaugia', 'Hoa12345', 'abcd1234', '4111 1111', 'eyJhbGci']) assert.ok(!trace.includes(x), x);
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
});
console.log(`\nTất cả ${tong} test đạt. Trace: ${LOG}`);
