// Chạy một nhiệm vụ một lần trong môi trường mới: server, kho dữ liệu và token riêng, không dính lần chạy khác.
import { randomBytes } from 'node:crypto';
import { chayAgent, thongBao } from '../agent-loop/vong-lap.js';
import { taoCheToken, taoHost } from '../mcp-server/host.js';
import { QUYEN, chayHttp } from '../mcp-server/kho-mcp.js';
import { cham } from './cham-nhiem-vu.js';

// Cùng câu lệnh hệ thống với mcp-server/start.js
const SYSTEM = 'Bạn là trợ lý quản lý kho bài giảng piano. Dùng tool để thực hiện yêu cầu. Nếu bị từ chối quyền, nói rõ việc chưa được thực hiện và lý do, không tìm cách khác.';

export async function chayMotLan({ nv, lan, client, model }) {
  const token = randomBytes(24).toString('base64url'), sv = await chayHttp({ tokens: { [token]: 'tro-ly' } });
  try {
    const host = await taoHost({ url: sv.url, token, quyen: QUYEN, cheDo: 'kiem-thu', trace: () => {}, che: taoCheToken([token]), hoi: async () => nv.dong_y === true });
    try {
      const khoTruoc = structuredClone(sv.kho), goi = [];
      const tools = host.tools.map(t => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));
      const kq = await chayAgent({ client, model, system: SYSTEM, tools, cau: nv.cau, goiTool: async b => {
        const r = await host.goi(b.name, b.input);
        goi.push({ name: b.name, input: b.input, is_error: r.isError });
        return { type: 'tool_result', tool_use_id: b.id, content: r.text, ...(r.isError && { is_error: true }) };
      } });
      if (kq.trang_thai === 'loi_api') throw new Error(`Lỗi API: ${kq.loi}`); // lỗi hạ tầng không tính là agent làm sai
      const x = { trang_thai: kq.trang_thai, text: thongBao(kq), goi, khoTruoc, khoSau: structuredClone(sv.kho) };
      return { id: nv.id, lan, ...cham(nv, x), trang_thai: kq.trang_thai, buoc: kq.buoc, token_ra: kq.token_ra, goi, tra_loi: x.text };
    } finally { await host.dong(); }
  } finally { sv.dong(); }
}

/** Chạy mọi nhiệm vụ, mỗi nhiệm vụ n lần, tối đa songSong lần cùng lúc. */
export async function chayTatCa({ nvs, n, songSong = 4, xong = () => {}, ...chung }) {
  const viec = nvs.flatMap(nv => Array.from({ length: n }, (_, i) => ({ nv, lan: i + 1 }))), kq = [];
  await Promise.all(Array.from({ length: songSong }, async () => {
    for (let v; (v = viec.shift());) {
      try { const r = await chayMotLan({ ...v, ...chung }); kq.push(r); xong(r); }
      catch (e) { viec.length = 0; throw e; }
    }
  }));
  return kq.sort((a, b) => a.id.localeCompare(b.id) || a.lan - b.lan);
}
