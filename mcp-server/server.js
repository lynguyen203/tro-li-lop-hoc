// Chạy MCP server kho bài giảng piano, chỉ đọc.
//   node server.js          stdio: client tự khởi động server này
//   node server.js --http   Streamable HTTP: http://127.0.0.1:3000/mcp
//   KHO_TOKEN=... node server.js --http   thêm quyền sửa cho ai có token (sửa trên bản sao trong bộ nhớ)
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { chayHttp, taoServer } from './kho-mcp.js';

if (process.argv.includes('--http')) {
  const token = process.env.KHO_TOKEN;
  if (token !== undefined && token.length < 16) { console.error('KHO_TOKEN cần từ 16 ký tự.'); process.exit(1); }
  const { url } = await chayHttp({ port: Number(process.env.PORT) || 3000, ...(token && { tokens: { [token]: 'tro-ly' } }) });
  console.error(`MCP server: ${url}  (Ctrl+C để dừng)`);
} else serveStdio(() => taoServer());
