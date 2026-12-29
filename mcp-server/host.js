// LỚP 1: host áp luật allow / ask / deny trước khi gửi lệnh tới server, và ghi trace đã che token.
import { appendFileSync, mkdirSync } from 'node:fs';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';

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

/** hoi(name, input) -> true nếu người dùng đồng ý; chỉ được gọi với luật "ask". */
export async function taoHost({ url, token, quyen, trace, che, hoi }) {
  const client = new Client({ name: 'host-kho-bai-giang', version: '1.0.0' }, { versionNegotiation: { mode: 'auto' } });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
  const luatCua = name => Object.hasOwn(quyen.host.tools, name) ? quyen.host.tools[name] : quyen.host.mac_dinh;

  async function goi(name, input, { boQuaLuatHost = false } = {}) { // boQuaLuatHost: chỉ để test lớp server
    const luat = boQuaLuatHost ? 'bỏ qua (test lớp server)' : luatCua(name);
    trace('de_xuat', { tool: name, input, luat_host: luat });
    const tuChoi = ly_do => {
      trace('tu_choi', { lop: 'host', tool: name, ly_do });
      return { isError: true, text: `TỪ CHỐI (host): ${ly_do} Không gọi lại.` };
    };
    if (!boQuaLuatHost) {
      if (luat === 'ask') {
        const dongY = await hoi(name, che(input));
        trace('nguoi_dung_tra_loi', { tool: name, dong_y: dongY });
        if (!dongY) return tuChoi(`Người dùng không đồng ý chạy ${name}.`);
      } else if (luat !== 'allow') return tuChoi(`Luật của host không cho chạy ${name}.`);
    }
    const r = await client.callTool({ name, arguments: input });
    const text = che(r.content.filter(c => c.type === 'text').map(c => c.text).join('\n')); // model cũng không thấy token
    const isError = !!r.isError;
    if (isError && text.startsWith('TỪ CHỐI (server)')) trace('tu_choi', { lop: 'server', tool: name, ly_do: text });
    else trace('ket_qua', { tool: name, is_error: isError, text });
    return { isError, text };
  }
  return { goi, tools: (await client.listTools()).tools, dong: () => client.close() };
}
