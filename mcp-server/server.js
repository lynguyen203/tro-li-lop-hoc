// MCP server kho bài giảng piano (chỉ đọc). Dùng lại tool của T01 trong ../chatbot.
//   node server.js          stdio: client tự khởi động server này
//   node server.js --http   Streamable HTTP: http://127.0.0.1:3000/mcp
import { McpServer, ResourceTemplate, createMcpHandler, fromJsonSchema } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { docKho } from '../chatbot/kho.js';
import { TOOL, ToolError, searchLessons } from '../chatbot/tool.js';

const json = x => JSON.stringify(x, null, 2);

function taoServer() {
  const server = new McpServer({ name: 'kho-bai-giang-piano', version: '1.0.0' });

  // TOOL: model quyết định khi nào gọi, có tham số
  server.registerTool(TOOL.name,
    { title: 'Tìm bài giảng', description: TOOL.description, inputSchema: fromJsonSchema(TOOL.input_schema),
      annotations: { readOnlyHint: true } },
    async input => {
      try { return { content: [{ type: 'text', text: json(searchLessons(await docKho(), input)) }] }; }
      catch (e) {
        if (!(e instanceof ToolError)) console.error(e); // stderr; stdout chỉ dành cho thông điệp MCP
        const text = e instanceof ToolError ? e.message : 'Lỗi hệ thống khi tra kho bài giảng. Báo người dùng thử lại sau.';
        return { isError: true, content: [{ type: 'text', text }] };
      }
    });

  // RESOURCE: dữ liệu để đọc, ứng dụng chọn đưa vào ngữ cảnh, định danh bằng URI
  server.registerResource('lo-trinh', 'piano://lo-trinh',
    { title: 'Lộ trình học', description: 'Các giai đoạn học và mục tiêu, theo thứ tự.', mimeType: 'application/json' },
    async uri => {
      const { stages } = await docKho();
      return { contents: [{ uri: uri.href, mimeType: 'application/json', text: json([...stages].sort((a, b) => a.order - b.order)) }] };
    });
  server.registerResource('bai-giang', new ResourceTemplate('piano://bai-giang/{id}', { list: undefined }),
    { title: 'Nội dung bài giảng', description: 'Nội dung đầy đủ của một bài, theo mã bài do search_lessons trả về.', mimeType: 'text/plain' },
    async (uri, { id }) => {
      const l = (await docKho()).lessons.find(x => x.id === id);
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

if (process.argv.includes('--http')) {
  const { createServer } = await import('node:http');
  const { localhostHostValidation, localhostOriginValidation, toNodeHandler } = await import('@modelcontextprotocol/node');
  const mcp = toNodeHandler(createMcpHandler(taoServer)), host = localhostHostValidation(), origin = localhostOriginValidation();
  const port = Number(process.env.PORT) || 3000;
  createServer((req, res) => {
    if (!host(req, res) || !origin(req, res)) return; // chặn website lạ gọi vào máy
    if (new URL(req.url, 'http://x').pathname !== '/mcp') { res.writeHead(404).end(); return; }
    void mcp(req, res);
  }).listen(port, '127.0.0.1', () => console.error(`MCP server: http://127.0.0.1:${port}/mcp  (Ctrl+C để dừng)`));
} else serveStdio(taoServer);
