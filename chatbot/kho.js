// Đọc kho bài giảng của website. Có API_URL trong docs/index.html thì lấy dữ liệu thật từ Google Sheet,

import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export async function docKho(file = new URL('../docs/index.html', import.meta.url)) {
  const html = readFileSync(file, 'utf8');
  const url = /const API_URL = '([^']*)'/.exec(html)?.[1];
  if (url) {
    const r = await (await fetch(url, { method: 'POST', body: JSON.stringify({ action: 'load' }) })).json();
    if (r.error) throw new Error(r.error);
    return { nguon: 'Google Sheet', lessons: r.lessons, stages: r.stages };
  }
  const seed = /const SEED = (\(\(\) => \{[\s\S]*?\n\}\)\(\));/.exec(html)?.[1];
  if (!seed) throw new Error('Không tìm thấy SEED trong docs/index.html');
  const { lessons, stages } = JSON.parse(vm.runInNewContext(`JSON.stringify(${seed})`));
  return { nguon: 'SEED trong docs/index.html', lessons, stages };
}

// Kết nối database 

// const [lessons, stages] = await Promise.all([
//  pool.query('SELECT id, stage, "order", level, title, topic, difficulty, summary, content, staff, link FROM lessons'),
//  pool.query('SELECT id, "order", title, level, goal FROM stages')
// ]);

// export async function docKho(file = ...) {
// if (process.env.DATABASE_URL) return docPostgres();   // không có thì dùng dữ liệu mẫu như cũ
