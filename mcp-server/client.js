// MCP client: kết nối server, liệt kê và gọi thử tool, resource, prompt.
//   node client.js          stdio (client tự khởi động server)
//   node client.js --http   Streamable HTTP (chạy "npm run server:http" trước)
import { fileURLToPath } from 'node:url';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const http = process.argv.includes('--http');
const url = `http://127.0.0.1:${Number(process.env.PORT) || 3000}/mcp`;
const transport = http ? new StreamableHTTPClientTransport(new URL(url))
  : new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('server.js', import.meta.url))] });
const client = new Client({ name: 'client-thu-nghiem', version: '1.0.0' }, { versionNegotiation: { mode: 'auto' } });

const muc = t => console.log(`\n=== ${t}`);
async function goi(input) {
  console.log(`\n→ search_lessons ${JSON.stringify(input)}`);
  const r = await client.callTool({ name: 'search_lessons', arguments: input }), text = r.content[0].text;
  if (r.isError) return console.log(`← isError: true | ${text}`);
  const { total, lessons } = JSON.parse(text);
  console.log(`← ${total} bài`); for (const l of lessons) console.log(`   ${l.id} ${l.title} (độ khó ${l.difficulty}/5)`);
}

try { await client.connect(transport); }
catch (e) { console.error(`Không kết nối được server.${http ? ' Hãy chạy "npm run server:http" ở cửa sổ khác trước.' : ''} ${e.message}`); process.exit(1); }
const s = client.getServerVersion();
console.log(`Đã kết nối: ${s.name} ${s.version} | ${http ? 'Streamable HTTP ' + url : 'stdio'} | MCP ${client.getNegotiatedProtocolVersion()} | ${new Date().toLocaleString('vi-VN')}`);

muc('Server cung cấp');
console.log('Tools    :', (await client.listTools()).tools.map(t => t.name).join(', '));
console.log('Resources:', [...(await client.listResources()).resources.map(r => r.uri), ...(await client.listResourceTemplates()).resourceTemplates.map(r => r.uriTemplate)].join(', '));
console.log('Prompts  :', (await client.listPrompts()).prompts.map(p => p.name).join(', '));

muc('TOOL: gọi đúng và gọi lỗi');
await goi({ query: 'hợp âm', level: 'Trung cấp' });
await goi({ topic: 'Hòa thanh' });
await goi({ difficulty: 6 });

muc('RESOURCE: đọc piano://bai-giang/l1');
console.log((await client.readResource({ uri: 'piano://bai-giang/l1' })).contents[0].text);

muc('PROMPT: lấy tu-van-bai-hoc, level = Cơ bản');
console.log((await client.getPrompt({ name: 'tu-van-bai-hoc', arguments: { level: 'Cơ bản' } })).messages[0].content.text);

await client.close();
