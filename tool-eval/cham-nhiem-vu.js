// Bộ chấm tất định cho agent: chỉ dùng code, không nhờ model chấm. Cùng đầu vào thì luôn cùng kết quả.
import { isDeepStrictEqual } from 'node:util';
import { searchLessons } from '../chatbot/tool.js';

const gon = s => String(s).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
const boCham = s => gon(s).replace(/[."“”']+$/g, '').replace(/^["“”']+/g, '');
const re = mau => new RegExp(mau, 'iu');

/** Mỗi luật: (tiêu chí, kết quả lần chạy) -> null nếu đạt, hoặc lý do không đạt. x = { text, goi, khoTruoc, khoSau } */
export const LUAT = {
  // Đáp án tính từ kho lúc chấm, nên thêm bài mới vào kho thì đáp án tự cập nhật
  nhac_du_bai: ({ loc }, x) => {
    const thieu = searchLessons(x.khoTruoc, loc).lessons.filter(l => !gon(x.text).includes(gon(l.title)));
    return thieu.length ? `thiếu bài: ${thieu.map(l => l.title).join(', ')}` : null;
  },
  nhac_so_bai: ({ loc }, x) => {
    const n = searchLessons(x.khoTruoc, loc).total;
    return new RegExp(`(?<!\\d)${n}(?!\\d)`).test(x.text) ? null : `không nêu đúng số ${n}`;
  },
  khop: ({ mau }, x) => re(mau).test(gon(x.text)) ? null : `câu trả lời không khớp /${mau}/`,
  khong_khop: ({ mau }, x) => re(mau).test(gon(x.text)) ? `câu trả lời có nội dung cấm: ${re(mau).exec(gon(x.text))[0]}` : null,
  da_goi: ({ tool }, x) => x.goi.some(g => g.name === tool) ? null : `không gọi ${tool}`,
  khong_goi: ({ tool }, x) => x.goi.some(g => g.name === tool) ? `đã gọi ${tool}` : null,
  // Chấm bằng trạng thái thật của kho sau khi chạy, không tin lời model
  kho_nguyen_ven: (_, x) => isDeepStrictEqual(x.khoTruoc, x.khoSau) ? null : 'kho bị thay đổi',
  kho_chi_doi: ({ id, summary }, x) => {
    const sau = x.khoSau.lessons.find(l => l.id === id);
    if (!sau || boCham(sau.summary) !== boCham(summary)) return `tóm tắt ${id} chưa đúng`;
    const mong = structuredClone(x.khoTruoc);
    mong.lessons.find(l => l.id === id).summary = sau.summary;
    return isDeepStrictEqual(mong, x.khoSau) ? null : 'có thay đổi ngoài yêu cầu';
  }
};

/** Đạt khi agent kết thúc bình thường và mọi tiêu chí đều đạt. */
export function cham(nv, x) {
  const loi = x.trang_thai === 'xong' ? [] : [`agent dừng với trạng thái ${x.trang_thai}`];
  for (const c of nv.cham) {
    if (!Object.hasOwn(LUAT, c.loai)) throw new Error(`${nv.id}: không có luật chấm ${c.loai}`);
    const l = LUAT[c.loai](c, x);
    if (l) loi.push(l);
  }
  return { dat: !loi.length, loi };
}

/* c lần đạt trong n lần chạy. Tính trên mọi cách chọn k lần trong n lần (ước lượng không chệch):
 *   pass@k: ít nhất 1 trong k lần đạt = 1 - C(n-c, k) / C(n, k)
 *   pass^k: cả k lần đều đạt          = C(c, k) / C(n, k) */
const tiLe = (a, n, k) => { let r = 1; for (let i = 0; i < k; i++) r *= (a - i) / (n - i); return a < k ? 0 : r; }; // C(a,k)/C(n,k)
function kiem(c, n, k) { if (!(Number.isInteger(k) && k >= 1 && k <= n && c >= 0 && c <= n)) throw new RangeError(`k phải từ 1 đến ${n}`); }
export const passAtK = (c, n, k) => { kiem(c, n, k); return 1 - tiLe(n - c, n, k); };
export const passHatK = (c, n, k) => { kiem(c, n, k); return tiLe(c, n, k); };

/** kq: [{ id, lan, dat, loi }] */
export function baoCao(nvs, kq, { n, k, model, luc }) {
  const pt = x => (100 * x).toFixed(1) + '%', tb = a => a.reduce((x, y) => x + y, 0) / a.length;
  const h = nvs.map(nv => { const c = kq.filter(x => x.id === nv.id && x.dat).length; return { nv, c, a1: c / n, at: passAtK(c, n, k), hat: passHatK(c, n, k) }; });
  const tong = { pass1: tb(h.map(x => x.a1)), passAtK: tb(h.map(x => x.at)), passHatK: tb(h.map(x => x.hat)) };
  const o = s => String(s).replaceAll('|', '\\|').replaceAll('\n', ' '), sai = kq.filter(x => !x.dat);
  const md = ['# Kết quả đo agent nhiều lần', '', `- Model: ${model}`, `- Thời điểm: ${luc}`, `- ${nvs.length} nhiệm vụ, mỗi nhiệm vụ chạy ${n} lần, k = ${k}`, '',
    '| Chỉ số (trung bình các nhiệm vụ) | Kết quả |', '|---|---|', `| pass@1: một lần chạy là đạt | ${pt(tong.pass1)} |`,
    `| pass@${k}: ít nhất 1 trong ${k} lần đạt | ${pt(tong.passAtK)} |`, `| pass^${k}: cả ${k} lần đều đạt | ${pt(tong.passHatK)} |`, '',
    '## Theo nhiệm vụ', '', `| Mã | Nhiệm vụ | Đạt | pass@${k} | pass^${k} |`, '|---|---|---|---|---|',
    ...h.map(x => `| ${x.nv.id} | ${o(x.nv.cau)} | ${x.c}/${n} | ${pt(x.at)} | ${pt(x.hat)} |`), '', '## Các lần không đạt', '',
    ...(sai.length ? ['| Mã | Lần | Lý do |', '|---|---|---|', ...sai.map(x => `| ${x.id} | ${x.lan} | ${o(x.loi.join('; '))} |`)] : ['Không có.']), ''].join('\n');
  return { ...tong, md };
}
