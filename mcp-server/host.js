// LỚP 1: host áp luật allow / ask / deny trước khi gửi lệnh tới server, và ghi trace đã che token.
import { randomUUID } from 'node:crypto';
import { appendFileSync, mkdirSync } from 'node:fs';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { layCheDo } from './che-do.js';
import { KHOA } from './kho-mcp.js';

/** Che các chuỗi bí mật đã biết và mọi chuỗi có dạng Bearer hoặc sk-ant-. */
export function taoCheToken(biMat) {
  const ds = biMat.filter(Boolean);
  return x => {
    let s = JSON.stringify(x);
    for (const b of ds) s = s.replaceAll(JSON.stringify(b).slice(1, -1), '[ĐÃ CHE]');
    return JSON.parse(s.replace(/Bearer\s+[\w.~+/=-]+/gi, 'Bearer [ĐÃ CHE]').replace(/sk-ant-[\w-]+/g, '[ĐÃ CHE]'));
  };
}

export function taoTrace(ten, che) {
  const dir = new URL('logs/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  const file = new URL(`${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}_${ten}.jsonl`, dir);
  const ghi = (event, data) => {
    const line = JSON.stringify({ time: new Date().toISOString(), event, ...che(data) });
    appendFileSync(file, line + '\n');
    return line;
  };
  return { ghi, file };
}

/**
 * cheDo: tên chế độ trong quyen.json; bỏ trống thì dùng chế độ hẹp nhất.
 * hoi(name, input) -> true nếu người dùng đồng ý; chỉ được gọi với luật "ask" ở chế độ cho phép hỏi.
 */
export async function taoHost({ url, token, quyen, cheDo, trace, che, hoi }) {
  const cd = layCheDo(quyen, cheDo);
  const client = new Client({ name: 'host-kho-bai-giang', version: '1.0.0' }, { versionNegotiation: { mode: 'auto' } });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
  const luatCua = name => Object.hasOwn(quyen.host.tools, name) ? quyen.host.tools[name] : quyen.host.mac_dinh;
  const tatCa = (await client.listTools()).tools, canKhoa = new Set(tatCa.filter(t => t.inputSchema.properties?.[KHOA]).map(t => t.name));
  const giauKhoa = t => { const s = structuredClone(t); delete s.inputSchema.properties?.[KHOA]; s.inputSchema.required = s.inputSchema.required?.filter(x => x !== KHOA); return s; };
  const tools = tatCa.filter(t => cd.tools.includes(t.name)).map(giauKhoa); // model chỉ thấy bộ tool của chế độ
  trace('che_do', { ten: cd.ten, tools: tools.map(t => t.name), vai_tro: cd.vai_tro, khi_ask: cd.khi_ask });

  /**
   * khoa: khóa chống lặp cho lệnh ghi; bỏ trống thì mỗi lần gọi là một lệnh mới.
   * truocKhiGui(): chạy sau khi được duyệt, ngay trước khi gửi. daDuyet: gửi lại đúng lệnh đã được duyệt; vẫn phải qua bộ tool và luật deny.
   * boQuaLuatHost: chỉ để test lớp server.
   */
  async function goi(name, input, { boQuaLuatHost = false, khoa, truocKhiGui, daDuyet = false } = {}) {
    const luat = boQuaLuatHost ? 'bỏ qua (test lớp server)' : luatCua(name);
    trace('de_xuat', { tool: name, input, luat_host: luat });
    const tuChoi = ly_do => {
      trace('tu_choi', { lop: 'host', tool: name, ly_do });
      return { isError: true, text: `TỪ CHỐI (host): ${ly_do} Không gọi lại.` };
    };
    if (!boQuaLuatHost) {
      if (!cd.tools.includes(name)) return tuChoi(`${name} không thuộc chế độ '${cd.ten}'.`);
      if (luat === 'ask' && daDuyet) trace('da_duyet_truoc_do', { tool: name, khoa });
      else if (luat === 'ask') {
        if (cd.khi_ask !== 'hoi') return tuChoi(`Chế độ '${cd.ten}' không hỏi người dùng nên không chạy ${name}.`);
        const dongY = await hoi(name, che(input));
        trace('nguoi_dung_tra_loi', { tool: name, dong_y: dongY });
        if (!dongY) return tuChoi(`Người dùng không đồng ý chạy ${name}.`);
      } else if (luat !== 'allow') return tuChoi(`Luật của host không cho chạy ${name}.`);
    }
    const doiSo = canKhoa.has(name) ? { ...input, [KHOA]: khoa ?? randomUUID() } : input;
    await truocKhiGui?.();
    const r = await client.callTool({ name, arguments: doiSo });
    const text = che(r.content.filter(c => c.type === 'text').map(c => c.text).join('\n')); // model cũng không thấy token
    const isError = !!r.isError;
    if (isError && text.startsWith('TỪ CHỐI (server)')) trace('tu_choi', { lop: 'server', tool: name, ly_do: text });
    else trace('ket_qua', { tool: name, is_error: isError, text });
    return { isError, text };
  }
  return { goi, tools, cheDo: cd, dong: () => client.close() };
}

/** Quyền ghi cho agent nhiều bước (agent-loop/agent.js): lệnh sửa vẫn qua luật của host, đọc lại để kiểm tra lấy từ máy chủ. */
export const taoGhi = host => ({
  tools: host.tools.filter(t => t.name === 'update_lesson').map(t => ({ name: t.name, description: t.description, input_schema: t.inputSchema })),
  goi: host.goi,
  docTomTat: async (id, tomTat) => { const r = await host.goi('search_lessons', { query: tomTat.slice(0, 100) }); return r.isError ? null : JSON.parse(r.text).lessons.find(l => l.id === id)?.summary ?? null; }
});
