// Chạy MCP server kho bài giảng piano, chỉ đọc.
//   node server.js          stdio: client tự khởi động server này
//   node server.js --http   Streamable HTTP: http://127.0.0.1:3000/mcp
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { chayHttp, taoServer } from './kho-mcp.js';

if (process.argv.includes('--http')) {
  const { url } = await chayHttp({ port: Number(process.env.PORT) || 3000 });
  console.error(`MCP server: ${url}  (Ctrl+C để dừng)`);
} else serveStdio(() => taoServer());
