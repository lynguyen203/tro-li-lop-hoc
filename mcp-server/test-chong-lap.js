// AG 09: agent là tiến trình con thật, bị SIGKILL ngay sau khi máy chủ đã sửa dữ liệu nhưng chưa kịp lưu kết quả.
// Tiến trình mới phải làm tiếp mà không sửa lần hai. Không cần API key.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lamViec } from '../agent-loop/agent.js';
import { ghiVao } from '../agent-loop/trace.js';
import { doc } from '../agent-loop/trang-thai.js';
import { docKho } from '../chatbot/kho.js';
import { taoCheToken, taoGhi, taoHost } from './host.js';
import { QUYEN as quyen, chayHttp } from './kho-mcp.js';

const VIEC = [['l1', 'Tóm tắt mới của bài một'], ['l2', 'Tóm tắt mới của bài hai']];
/** Model giả. doiY: sau khi chạy lại thì viết tóm tắt khác đi, để chứng minh lệnh thứ hai vẫn không được thực hiện. */
function modelGia(doiY) {
  return { messages: { create: async p => {
    const dau = p.messages[0].content, moi = p.messages.length === 1, x = (stop_reason, b) => ({ id: 'gia', model: 'gia', stop_reason, usage: { output_tokens: 1 }, content: [b] });
    if (!dau.includes('Chỉ làm bước')) return moi ? x('tool_use', { type: 'tool_use', id: 'k', name: 'luu_ke_hoach', input: { cac_buoc: VIEC.map(([id, tom_tat]) => ({ viec: `Sửa tóm tắt bài ${id}`, done_when: { loai: 'da_sua', id, tom_tat } })) } }) : x('end_turn', { type: 'text', text: 'Đã lưu.' });
    const [id, s] = VIEC.find(([i]) => dau.split('Chỉ làm bước')[1].includes(`bài ${i}`));
    return moi ? x('tool_use', { type: 'tool_use', id: 't', name: 'update_lesson', input: { id, summary: doiY && id === 'l1' ? 'Câu chữ khác đi' : s } }) : x('end_turn', { type: 'text', text: `Đã sửa ${id}.` });
  } } };
}

if (process.argv[2] === 'con') { // <url> <file trạng thái> <log> <moi|tiep> <tat: sau-khi-ghi|sau-khi-luu|->
  const [url, file, LOG, lenh, tat] = process.argv.slice(3), token = process.env.TOKEN_THU, che = taoCheToken([token]), log = ghiVao(LOG);
  let soLanHoi = 0;
  const host = await taoHost({ url, token, quyen, cheDo: 'bien-tap', trace: () => {}, che, hoi: async () => { soLanHoi++; return true; } });
  const chet = () => { process.kill(process.pid, 'SIGKILL'); return new Promise(() => {}); };
  const kq = await lamViec({ file, mucTieu: lenh === 'moi' ? 'Sửa tóm tắt hai bài' : undefined, client: modelGia(lenh === 'tiep'), model: 'gia', kho: await docKho(), log,
    truocKhiXong: () => tat === 'sau-khi-luu' ? chet() : null,
    ghi: { ...taoGhi(host), goi: async (...a) => { const r = await host.goi(...a); if (tat === 'sau-khi-ghi') await chet(); return r; } } });
  await host.dong();
  console.log(JSON.stringify({ trang_thai: kq.trang_thai, soLanHoi }));
  process.exit(0);
}

const LOG = fileURLToPath(new URL(`logs/${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}_test-chong-lap.jsonl`, import.meta.url)), ghiLog = ghiVao(LOG);
const TOKEN = randomBytes(24).toString('base64url'), dir = mkdtempSync(join(tmpdir(), 'chong-lap-'));
const con = (sv, f, ...a) => new Promise(ok => {
  const p = spawn(process.execPath, [fileURLToPath(import.meta.url), 'con', sv.url, join(dir, f), LOG, ...a], { env: { ...process.env, TOKEN_THU: TOKEN } });
  let ra = '', loi = ''; p.stdout.on('data', d => ra += d); p.stderr.on('data', d => loi += d); p.on('close', (code, signal) => ok({ code, signal, loi, kq: ra.trim() ? JSON.parse(ra.trim().split('\n').at(-1)) : null }));
});
const tt = (sv, id) => sv.kho.lessons.find(l => l.id === id).summary; let n = 0; const ok = t => { console.log('PASS', t); n++; };

for (const [tat, ten] of [['sau-khi-ghi', 'Bị tắt sau khi máy chủ đã sửa, trước khi lưu kết quả'], ['sau-khi-luu', 'Bị tắt sau khi lưu kết quả lệnh ghi, trước khi lưu bước']]) {
  ghiLog('ca', { ten });
  const sv = await chayHttp({ tokens: { [TOKEN]: 'tro-ly' } }), f = `${tat}.json`;
  try {
    const a = await con(sv, f, 'moi', tat);
    assert.equal(a.signal, 'SIGKILL', a.loi); assert.equal(sv.so.soLanThucThi, 1); assert.equal(tt(sv, 'l1'), VIEC[0][1]);
    const truoc = doc(join(dir, f)), g = truoc.ke_hoach[0].ghi[0];
    assert.equal(g.khoa, `${truoc.ma_chay}:b1:update_lesson:l1`); assert.equal(g.trang_thai, tat === 'sau-khi-ghi' ? 'dang_ghi' : 'xong');
    const b = await con(sv, f, 'tiep', '-');
    assert.equal(b.code, 0, b.loi); assert.equal(b.kq.trang_thai, 'hoan_thanh'); assert.equal(b.kq.soLanHoi, 1); // chỉ hỏi cho bài l2
    assert.equal(sv.so.soLanThucThi, 2); assert.deepEqual(VIEC.map(([id]) => tt(sv, id)), VIEC.map(x => x[1]));
    ghiLog('may_chu', { so_lan_thuc_thi: sv.so.soLanThucThi, so_lenh_can_lam: VIEC.length });
    const c = await con(sv, f, 'tiep', '-');
    assert.equal(c.kq.trang_thai, 'hoan_thanh'); assert.equal(sv.so.soLanThucThi, 2);
  } finally { sv.dong(); }
  ok(`${ten}: làm tiếp tới hết, mỗi bài chỉ sửa đúng một lần`);
}
const sv = await chayHttp({ tokens: { [TOKEN]: 'tro-ly' } }), che = taoCheToken([TOKEN]);
const mo = (hoi = async () => true, cheDo = 'bien-tap') => taoHost({ url: sv.url, token: TOKEN, quyen, cheDo, trace: () => {}, che, hoi });
const h = await mo();
try {
  const x = { id: 'l3', summary: 'A' }, khoa = 'chay-1:b1:update_lesson:l3';
  const r = await Promise.all([1, 2, 3].map(() => h.goi('update_lesson', x, { khoa })));
  assert.ok(r.every(k => !k.isError)); assert.equal(sv.so.soLanThucThi, 1); assert.equal(r.filter(k => JSON.parse(k.text).da_lam_truoc_do).length, 2);
  ok('Cùng khóa gửi 3 lần cùng lúc: chỉ thực hiện một lần');
  const k2 = await h.goi('update_lesson', { id: 'l3', summary: 'B' }, { khoa });
  assert.equal(k2.isError, true); assert.match(k2.text, /lệnh khác/); assert.equal(tt(sv, 'l3'), 'A');
  ok('Cùng khóa nhưng nội dung khác: từ chối, không sửa');
  assert.equal((await h.goi('update_lesson', { id: 'l99', summary: 'A' }, { khoa: 'chay-1:b2:update_lesson:l99' })).isError, true); assert.equal(sv.so.soLanThucThi, 1);
  await h.goi('update_lesson', { id: 'l3', summary: 'C' }); await h.goi('update_lesson', { id: 'l3', summary: 'D' }); assert.equal(tt(sv, 'l3'), 'D'); assert.equal(sv.so.soLanThucThi, 3);
  ok('Lệnh lỗi không bị ghi sổ; lệnh mới thật sự vẫn chạy bình thường');
  assert.ok(!JSON.stringify(h.tools).includes('khoa_chong_lap'));
  let hoi = 0; const k = await mo(async () => { hoi++; return true; }, 'kiem-thu');
  assert.equal((await k.goi('delete_lesson', { id: 'l3' }, { daDuyet: true })).isError, true); assert.equal(hoi, 0); await k.dong();
  ok('Model không thấy khóa; cờ đã duyệt không vượt được luật deny');
} finally { await h.dong(); sv.dong(); }
console.log(`\nTất cả ${n} test chống lặp đạt. Trace: ${LOG}`);
