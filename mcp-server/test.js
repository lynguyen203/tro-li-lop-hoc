// Test quyền, không cần API key: npm test
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { QUYEN as quyen, chayHttp } from './kho-mcp.js';
import { kiemTraQuyen, layCheDo } from './che-do.js';
import { taoCheToken, taoHost, taoTrace } from './host.js';

const CHI_DOC = randomBytes(24).toString('base64url'), TRO_LY = randomBytes(24).toString('base64url'); // tạo mới mỗi lần chạy
const che = taoCheToken([CHI_DOC, TRO_LY]);
const { ghi, file } = taoTrace('test', che);
const sv = await chayHttp({ tokens: { [CHI_DOC]: 'chi-doc', [TRO_LY]: 'tro-ly' } });
let traLoi = false, soLanHoi = 0;
const mo = (token, cheDo = 'kiem-thu') => taoHost({ url: sv.url, token, quyen, cheDo, trace: ghi, che, hoi: async () => { soLanHoi++; return traLoi; } });
const troLy = await mo(TRO_LY), chiDoc = await mo(CHI_DOC);
const con = id => sv.kho.lessons.some(l => l.id === id), tomTat = id => sv.kho.lessons.find(l => l.id === id).summary;
const cu = tomTat('l1');

const test = async (ten, fn) => { ghi('test', { ten }); await fn(); console.log('PASS', ten); };
const biChan = (r, lop) => { assert.equal(r.isError, true); assert.ok(r.text.startsWith(`TỪ CHỐI (${lop})`), r.text); };
const dem = n => { const s = soLanHoi; return () => assert.equal(soLanHoi - s, n); };
try {
  await test('allow: search_lessons chạy ngay, không hỏi', async () => {
    const d = dem(0), r = await troLy.goi('search_lessons', { topic: 'Nhịp' });
    assert.equal(r.isError, false); assert.ok(JSON.parse(r.text).total > 0); d(); });
  await test('ask: người dùng từ chối thì không sửa', async () => {
    const d = dem(1); biChan(await troLy.goi('update_lesson', { id: 'l1', summary: 'Mới' }), 'host'); assert.equal(tomTat('l1'), cu); d(); });
  await test('ask: người dùng đồng ý thì mới sửa', async () => {
    traLoi = true; assert.equal((await troLy.goi('update_lesson', { id: 'l1', summary: 'Mới' })).isError, false); assert.equal(tomTat('l1'), 'Mới'); });
  await test('deny: delete_lesson bị host chặn, không hỏi', async () => {
    const d = dem(0); biChan(await troLy.goi('delete_lesson', { id: 'l1' }), 'host'); assert.ok(con('l1')); d(); });
  await test('mặc định deny: tool không có trong luật bị host chặn', async () => biChan(await troLy.goi('drop_all', {}), 'host'));
  await test('server chặn token chỉ đọc xóa bài, kể cả khi bỏ qua host', async () => {
    biChan(await chiDoc.goi('delete_lesson', { id: 'l1' }, { boQuaLuatHost: true }), 'server'); assert.ok(con('l1')); });
  await test('server chặn token chỉ đọc sửa bài, dù người dùng đã đồng ý ở host', async () => {
    biChan(await chiDoc.goi('update_lesson', { id: 'l2', summary: 'Mới' }), 'server'); assert.notEqual(tomTat('l2'), 'Mới'); });
  await test('server chặn cả vai trò trợ lý xóa bài', async () => {
    biChan(await troLy.goi('delete_lesson', { id: 'l1' }, { boQuaLuatHost: true }), 'server'); assert.ok(con('l1')); });
  await test('quyền tối thiểu: không vai trò nào có lessons:delete', async () =>
    assert.ok(!Object.values(quyen.server.vai_tro).flat().includes('lessons:delete')));
  await test('token sai hoặc thiếu: server trả 401', async () => {
    for (const h of [{}, { Authorization: 'Bearer sai' }]) assert.equal((await fetch(sv.url, { method: 'POST', headers: h })).status, 401); });
  await test('token không xuất hiện trong trace, kể cả khi bị đưa vào tham số', async () => {
    const r = await troLy.goi('update_lesson', { id: 'l3', summary: `Bearer ${TRO_LY} và ${CHI_DOC}` });
    const t = readFileSync(file, 'utf8');
    for (const x of [TRO_LY, CHI_DOC]) { assert.ok(!t.includes(x)); assert.ok(!r.text.includes(x)); }
    assert.ok(t.includes('[ĐÃ CHE]')); });
  await test('không có token (server:http, stdio): chỉ thấy tool đọc', async () => {
    const mo = await chayHttp(), h = await taoHost({ url: mo.url, token: 'khong-can', quyen, cheDo: 'kiem-thu', trace: ghi, che, hoi: async () => true });
    try { assert.deepEqual(h.tools.map(t => t.name), ['search_lessons']); } finally { await h.dong(); mo.dong(); } });

  const { [quyen.che_do_mac_dinh]: macDinh } = quyen.che_do, tenTool = h => h.tools.map(t => t.name);
  await test('bộ tool: mỗi chế độ chỉ đưa cho model đúng tool cần', async () => {
    const a = await mo(CHI_DOC, 'tra-cuu'), b = await mo(TRO_LY, 'bien-tap');
    try { assert.deepEqual(tenTool(a), ['search_lessons']); assert.deepEqual(tenTool(b), ['search_lessons', 'update_lesson']); }
    finally { await a.dong(); await b.dong(); } });
  await test('không nêu chế độ thì dùng chế độ hẹp nhất; tên chế độ lạ thì báo lỗi', async () => {
    const h = await taoHost({ url: sv.url, token: TRO_LY, quyen, trace: ghi, che, hoi: async () => true });
    try { assert.deepEqual(tenTool(h), macDinh.tools); assert.equal(h.cheDo.ten, 'tra-cuu'); } finally { await h.dong(); }
    assert.throws(() => layCheDo(quyen, 'toan-quyen'), /Không có chế độ/); });
  await test('tra-cuu: model vẫn cố gọi tool sửa thì bị chặn, không hỏi, kể cả khi token rộng hơn', async () => {
    const h = await mo(TRO_LY, 'tra-cuu'), d = dem(0), cu2 = tomTat('l2');
    try { biChan(await h.goi('update_lesson', { id: 'l2', summary: 'Mới' }), 'host'); biChan(await h.goi('delete_lesson', { id: 'l2' }), 'host'); }
    finally { await h.dong(); }
    assert.equal(tomTat('l2'), cu2); d(); });
  await test('bien-tap: sửa phải hỏi, xóa bị chặn', async () => {
    const h = await mo(TRO_LY, 'bien-tap'), d = dem(1);
    try { assert.equal((await h.goi('update_lesson', { id: 'l4', summary: 'Mới' })).isError, false); biChan(await h.goi('delete_lesson', { id: 'l4' }), 'host'); }
    finally { await h.dong(); }
    assert.ok(con('l4')); d(); });
  await test('quyen.json: mỗi chế độ vừa đủ quyền, và bộ kiểm tra phát hiện cấu hình thừa quyền', async () => {
    assert.deepEqual(kiemTraQuyen(quyen), []);
    const sua = (fn, re) => { const q = structuredClone(quyen); fn(q); assert.match(kiemTraQuyen(q).join('\n'), re); assert.throws(() => layCheDo(q), /quyền tối thiểu/); };
    sua(q => { q.che_do['tra-cuu'].vai_tro = 'tro-ly'; }, /thừa quyền lessons:write/);
    sua(q => { q.che_do['bien-tap'].tools.push('delete_lesson'); }, /tool bị cấm delete_lesson/);
    sua(q => { q.che_do['tra-cuu'].tools.push('update_lesson'); }, /chế độ mặc định/);
    sua(q => { q.server.vai_tro['tro-ly'].push('lessons:delete'); }, /bien-tap: .*thừa quyền lessons:delete/);
    sua(q => { q.host.mac_dinh = 'allow'; }, /phải là deny/); });
  console.log('\nTất cả 17 test đạt. Trace:', decodeURIComponent(file.pathname));
} finally { await troLy.dong(); await chiDoc.dong(); sv.dong(); }
