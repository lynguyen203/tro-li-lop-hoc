import { appendFileSync, mkdirSync } from 'node:fs';
export function taoTrace(ten, inRa = false) {
  const dir = new URL('logs/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  const file = new URL(`${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}_${ten}.jsonl`, dir);
  return { file: decodeURIComponent(file.pathname), log(event, data) {
    const line = JSON.stringify({ time: new Date().toISOString(), event, ...data });
    appendFileSync(file, line + '\n');
    if (inRa) console.log(line);
  } };
}
