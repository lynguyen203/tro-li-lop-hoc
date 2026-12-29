// LỚP 2: MCP server tự kiểm tra quyền theo token, không tin host hay model.
// Dữ liệu là bản sao trong bộ nhớ: sửa hay xóa ở đây không đụng tới website.
import { createHash, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { McpServer, createMcpHandler, fromJsonSchema } from '@modelcontextprotocol/server';
import { localhostHostValidation, localhostOriginValidation, toNodeHandler } from '@modelcontextprotocol/node';
import { docKho } from '../chatbot/kho.js';
import { TOOL, ToolError, searchLessons } from '../chatbot/tool.js';

const bam = s => createHash('sha256').update(s).digest();
const ID = { type: 'string', pattern: '^l[0-9]+$', description: 'Mã bài giảng do search_lessons trả về, ví dụ l1.' };
const schema = (properties, required) => fromJsonSchema({ type: 'object', properties, required, additionalProperties: false });

/** tokens: { token: tên vai trò }. Trả { url, kho, dong() }. */
export async function chayServer(quyen, tokens, port = 0) {
  const kho = structuredClone(await docKho());
  const ds = Object.entries(tokens).map(([t, vai]) => ({ hash: bam(t), vai })); // chỉ giữ mã băm
  const tim = id => {
    const l = kho.lessons.find(x => x.id === id);
    if (!l) throw new ToolError(`Không có bài giảng mã ${id}. Dùng search_lessons để lấy mã đúng.`);
    return l;
  };

  const handler = createMcpHandler(({ authInfo }) => {
    const server = new McpServer({ name: 'kho-bai-giang-co-quyen', version: '1.0.0' });
    const dangKy = (name, config, fn) => server.registerTool(name, config, async input => {
      const can = quyen.server.scope_can_co[name];
      try {
        if (!can || !authInfo?.scopes.includes(can)) // tool chưa khai báo scope cũng bị từ chối
          throw new ToolError(`TỪ CHỐI (server): vai trò '${authInfo?.clientId}' không có quyền ${can ?? '(chưa khai báo)'}. Không gọi lại; báo người dùng liên hệ người quản lý.`);
        return { content: [{ type: 'text', text: JSON.stringify(fn(input)) }] };
      } catch (e) {
        if (!(e instanceof ToolError)) console.error('LỖI NỘI BỘ:', e.message);
        return { isError: true, content: [{ type: 'text', text: e instanceof ToolError ? e.message : 'Lỗi hệ thống. Thử lại sau.' }] };
      }
    });
    dangKy(TOOL.name, { description: TOOL.description, inputSchema: fromJsonSchema(TOOL.input_schema), annotations: { readOnlyHint: true } },
      input => searchLessons(kho, input));
    dangKy('update_lesson', { description: 'Sửa tóm tắt của một bài giảng. Dùng khi người dùng yêu cầu sửa tóm tắt.',
      inputSchema: schema({ id: ID, summary: { type: 'string', minLength: 1, maxLength: 300, description: 'Tóm tắt mới.' } }, ['id', 'summary']),
      annotations: { readOnlyHint: false, destructiveHint: false } },
      ({ id, summary }) => { const l = tim(id); l.summary = summary; return { da_sua: id, summary }; });
    dangKy('delete_lesson', { description: 'Xóa vĩnh viễn một bài giảng khỏi kho. Dùng khi người dùng yêu cầu xóa bài.',
      inputSchema: schema({ id: ID }, ['id']), annotations: { readOnlyHint: false, destructiveHint: true } },
      ({ id }) => { kho.lessons.splice(kho.lessons.indexOf(tim(id)), 1); return { da_xoa: id }; });
    return server;
  });

  const mcp = toNodeHandler(handler), host = localhostHostValidation(), origin = localhostOriginValidation();
  const http = createServer((req, res) => {
    if (!host(req, res) || !origin(req, res)) return;
    const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1] ?? '';
    const vai = ds.find(x => timingSafeEqual(x.hash, bam(token)))?.vai;
    if (!vai) { res.writeHead(401, { 'WWW-Authenticate': 'Bearer' }).end('Token không hợp lệ'); return; }
    req.auth = { token: '', clientId: vai, scopes: quyen.server.vai_tro[vai] ?? [] }; // không chuyển token vào trong
    void mcp(req, res);
  });
  await new Promise((ok, loi) => http.once('error', loi).listen(port, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${http.address().port}/mcp`, kho, dong: () => { http.closeAllConnections(); http.close(); } };
}
