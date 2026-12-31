// MCP server kho bài giảng piano: tool, resource, prompt và kiểm tra quyền theo vai trò (LỚP 2).
// Server không tin host hay model. Cấu hình quyền nằm trong quyen.json.
import { createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { McpServer, ResourceTemplate, createMcpHandler, fromJsonSchema } from '@modelcontextprotocol/server';
import { localhostHostValidation, localhostOriginValidation, toNodeHandler } from '@modelcontextprotocol/node';
import { docKho } from '../chatbot/kho.js';
import { TOOL, ToolError, searchLessons } from '../chatbot/tool.js';

export const QUYEN = JSON.parse(readFileSync(new URL('quyen.json', import.meta.url), 'utf8'));
const json = x => JSON.stringify(x, null, 2);
const ID = { type: 'string', pattern: '^l[0-9]+$', description: 'Mã bài giảng do search_lessons trả về, ví dụ l1.' };
const schema = (properties, required) => ({ type: 'object', properties, required, additionalProperties: false });
/** Lệnh ghi bắt buộc có khóa. Host tự gắn, model không thấy và không tự đặt được. */
export const KHOA = 'khoa_chong_lap';
const ghi = (properties, required) => schema({ ...properties, [KHOA]: { type: 'string', minLength: 8, maxLength: 300, description: 'Khóa chống lặp do host gắn. Cùng khóa thì lệnh chỉ được thực hiện một lần.' } }, [...required, KHOA]);
/** Sổ các lệnh ghi đã làm. Sống cùng dữ liệu: dữ liệu ở bộ nhớ thì sổ ở bộ nhớ, chuyển sang database thì ghi chung một giao dịch. */
export const taoSo = () => ({ daGhi: new Map(), soLanThucThi: 0 });
function motLan(so, name, { [KHOA]: khoa, ...input }, lam) {
  const dauVao = JSON.stringify([name, Object.entries(input).sort()]), cu = so.daGhi.get(khoa);
  if (cu && cu.dauVao !== dauVao) throw new ToolError('Khóa chống lặp đã dùng cho một lệnh khác nên lệnh này không được thực hiện.');
  if (cu) return { ...cu.ketQua, da_lam_truoc_do: true };
  const ketQua = lam(input); // lỗi thì ném ra, không ghi sổ, nên được thử lại
  so.soLanThucThi++; so.daGhi.set(khoa, { dauVao, ketQua });
  return ketQua;
}
const tim = (kho, id) => {
  const l = kho.lessons.find(x => x.id === id);
  if (!l) throw new ToolError(`Không có bài giảng mã ${id}. Dùng search_lessons để lấy mã đúng.`);
  return l;
};

const TOOLS = [
  { name: TOOL.name, title: 'Tìm bài giảng', description: TOOL.description, input: TOOL.input_schema, annotations: { readOnlyHint: true }, fn: searchLessons },
  { name: 'update_lesson', title: 'Sửa tóm tắt', description: 'Sửa tóm tắt của một bài giảng. Dùng khi người dùng yêu cầu sửa tóm tắt.',
    ghi: true, input: ghi({ id: ID, summary: { type: 'string', minLength: 1, maxLength: 300, description: 'Tóm tắt mới.' } }, ['id', 'summary']),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    fn: (kho, { id, summary }) => { tim(kho, id).summary = summary; return { da_sua: id, summary }; } },
  { name: 'delete_lesson', title: 'Xóa bài giảng', description: 'Xóa vĩnh viễn một bài giảng khỏi kho. Dùng khi người dùng yêu cầu xóa bài.',
    ghi: true, input: ghi({ id: ID }, ['id']), annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
    fn: (kho, { id }) => { kho.lessons.splice(kho.lessons.indexOf(tim(kho, id)), 1); return { da_xoa: id }; } }
];

/**
 * vai: tên vai trò trong quyen.json. layKho: hàm trả kho dữ liệu.
 * chiHienDuocPhep: chỉ đăng ký tool mà vai trò được dùng. Dù đặt thế nào, quyền vẫn được kiểm tra lại mỗi lần gọi.
 */
export function taoServer({ vai = 'chi-doc', layKho = docKho, chiHienDuocPhep = true, quyen = QUYEN, so = taoSo() } = {}) {
  const server = new McpServer({ name: 'kho-bai-giang-piano', version: '1.1.0' });
  const scopes = quyen.server.vai_tro[vai] ?? [], can = name => quyen.server.scope_can_co[name];
  const duoc = name => !!can(name) && scopes.includes(can(name)); // tool chưa khai báo scope cũng bị từ chối

  // TOOL: model quyết định khi nào gọi, có tham số
  for (const t of TOOLS) {
    if (chiHienDuocPhep && !duoc(t.name)) continue;
    server.registerTool(t.name, { title: t.title, description: t.description, inputSchema: fromJsonSchema(t.input), annotations: t.annotations }, async input => {
      try {
        if (!duoc(t.name)) throw new ToolError(`TỪ CHỐI (server): vai trò '${vai}' không có quyền ${can(t.name) ?? '(chưa khai báo)'}. Không gọi lại; báo người dùng liên hệ người quản lý.`);
        const kho = await layKho();
        return { content: [{ type: 'text', text: json(t.ghi ? motLan(so, t.name, input, x => t.fn(kho, x)) : t.fn(kho, input)) }] };
      } catch (e) {
        if (!(e instanceof ToolError)) console.error('LỖI NỘI BỘ:', e); // stderr; stdout chỉ dành cho thông điệp MCP
        return { isError: true, content: [{ type: 'text', text: e instanceof ToolError ? e.message : 'Lỗi hệ thống khi tra kho bài giảng. Báo người dùng thử lại sau.' }] };
      }
    });
  }

  // RESOURCE: dữ liệu để đọc, ứng dụng chọn đưa vào ngữ cảnh, định danh bằng URI
  server.registerResource('lo-trinh', 'piano://lo-trinh',
    { title: 'Lộ trình học', description: 'Các giai đoạn học và mục tiêu, theo thứ tự.', mimeType: 'application/json' },
    async uri => {
      const { stages } = await layKho();
      return { contents: [{ uri: uri.href, mimeType: 'application/json', text: json([...stages].sort((a, b) => a.order - b.order)) }] };
    });
  server.registerResource('bai-giang', new ResourceTemplate('piano://bai-giang/{id}', { list: undefined }),
    { title: 'Nội dung bài giảng', description: 'Nội dung đầy đủ của một bài, theo mã bài do search_lessons trả về.', mimeType: 'text/plain' },
    async (uri, { id }) => {
      const l = (await layKho()).lessons.find(x => x.id === id);
      if (!l) throw new Error(`Không có bài giảng mã ${id}.`);
      return { contents: [{ uri: uri.href, mimeType: 'text/plain', text: `${l.title}\n${l.level} | ${l.topic} | Độ khó ${l.difficulty}/5\n\n${l.content}` }] };
    });

  // PROMPT: mẫu câu lệnh, người dùng chủ động chọn
  server.registerPrompt('tu-van-bai-hoc',
    { title: 'Tư vấn bài học', description: 'Gợi ý bài giảng theo trình độ.',
      argsSchema: fromJsonSchema({ type: 'object', required: ['level'], additionalProperties: false,
        properties: { level: TOOL.input_schema.properties.level } }) },
    ({ level }) => ({ messages: [{ role: 'user', content: { type: 'text',
      text: `Dùng tool search_lessons tìm các bài trình độ "${level}". Liệt kê theo giai đoạn, kèm độ khó và tóm tắt. Chỉ dùng bài có trong kết quả.` } }] }));

  return server;
}

/**
 * Chạy qua Streamable HTTP, chỉ mở ở 127.0.0.1.
 * tokens { token: vai trò }: bắt buộc token; sửa, xóa thực hiện trên bản sao trong bộ nhớ, không đụng tới website.
 * tokens null: không cần token, mọi kết nối chỉ có vai trò chi-doc.
 */
export async function chayHttp({ tokens = null, port = 0, quyen = QUYEN } = {}) {
  const kho = tokens && structuredClone(await docKho()), so = taoSo();
  const bam = s => createHash('sha256').update(s).digest();
  const ds = tokens && Object.entries(tokens).map(([t, vai]) => ({ hash: bam(t), vai })); // chỉ giữ mã băm
  const mcp = toNodeHandler(createMcpHandler(({ authInfo }) => tokens
    ? taoServer({ vai: authInfo?.clientId, layKho: async () => kho, chiHienDuocPhep: false, quyen, so }) : taoServer({ quyen })));
  const host = localhostHostValidation(), origin = localhostOriginValidation();
  const http = createServer((req, res) => {
    if (!host(req, res) || !origin(req, res)) return; // chặn website lạ gọi vào máy
    if (new URL(req.url, 'http://x').pathname !== '/mcp') { res.writeHead(404).end(); return; }
    if (tokens) {
      const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1] ?? '';
      const vai = ds.find(x => timingSafeEqual(x.hash, bam(token)))?.vai;
      if (!vai) { res.writeHead(401, { 'WWW-Authenticate': 'Bearer' }).end('Token không hợp lệ'); return; }
      req.auth = { token: '', clientId: vai, scopes: quyen.server.vai_tro[vai] ?? [] }; // không chuyển token vào trong
    }
    void mcp(req, res);
  });
  await new Promise((ok, loi) => http.once('error', loi).listen(port, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${http.address().port}/mcp`, kho, so, dong: () => { http.closeAllConnections(); http.close(); } };
}
