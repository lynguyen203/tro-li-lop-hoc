import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Ghi nối tiếp vào một file, kèm pid để phân biệt các tiến trình. */
export function ghiVao(file, inRa = false) {
  mkdirSync(dirname(file), { recursive: true });
  return (event, data) => {
    const line = JSON.stringify({ time: new Date().toISOString(), pid: process.pid, event, ...data });
    appendFileSync(file, line + '\n');
    if (inRa) console.log(line);
  };
}

/** Tạo file trace mới trong thư mục logs/ cạnh file gọi (truyền import.meta.url). */
export function taoTrace(noiGoi, ten, inRa = false) {
  const file = fileURLToPath(new URL(`logs/${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}_${ten}.jsonl`, noiGoi));
  return { file, log: ghiVao(file, inRa) };
}
