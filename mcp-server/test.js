// Test quyền, không cần API key: npm test
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { QUYEN as quyen, chayHttp } from './kho-mcp.js';
import { taoCheToken, taoHost, taoTrace } from './host.js';

const CHI_DOC = randomBytes(24).toString('base64url'), TRO_LY = randomBytes(24).toString('base64url'); // tạo mới mỗi lần chạy
const che = taoCheToken([CHI_DOC, TRO_LY]);
const { ghi, file } = taoTrace('test', che);
const sv = await chayHttp({ tokens: { [CHI_DOC]: 'chi-doc', [TRO_LY]: 'tro-ly' } });
let traLoi = false, soLanHoi = 0;
const mo = token => taoHost({ url: sv.url, token, quyen, trace: ghi, che, hoi: async () => { soLanHoi++; return traLoi; } });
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
    const mo = await chayHttp(), h = await taoHost({ url: mo.url, token: 'khong-can', quyen, trace: ghi, che, hoi: async () => true });
    try { assert.deepEqual(h.tools.map(t => t.name), ['search_lessons']); } finally { await h.dong(); mo.dong(); } });
  console.log('\nTất cả 12 test đạt. Trace:', decodeURIComponent(file.pathname));
} finally { await troLy.dong(); await chiDoc.dong(); sv.dong(); }
