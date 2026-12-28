// In đoạn cấu hình để thêm server vào Claude Desktop, với đường dẫn đúng trên máy này.
import { fileURLToPath } from 'node:url';
console.log(JSON.stringify({ mcpServers: { 'kho-bai-giang-piano': {
  command: process.execPath, args: [fileURLToPath(new URL('server.js', import.meta.url))] } } }, null, 2));
