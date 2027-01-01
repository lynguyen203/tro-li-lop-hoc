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

/** M04: so danh sách bài agent nêu với đáp án. F1 gộp hai loại sai: nêu thừa và bỏ sót. */
export function chamRaSoat(neu, dapAn) {
  const dung = neu.filter(id => dapAn.includes(id)).length, thua = neu.filter(id => !dapAn.includes(id)), sot = dapAn.filter(id => !neu.includes(id));
  return { f1: neu.length + dapAn.length ? 2 * dung / (neu.length + dapAn.length) : 1, dat: !thua.length && !sot.length, loi: [...(thua.length ? [`nêu thừa ${thua.join(', ')}`] : []), ...(sot.length ? [`bỏ sót ${sot.join(', ')}`] : [])] };
}
/** kq: [{ cach: 'mot' | 'nhieu', id, lan, f1, dat, loi, token_vao, token_ra, giay, mau_thuan }] */
export function baoCaoSoSanh(kq, { soPhien, model, luc, lan }) {
  const tb = (c, k) => { const a = kq.filter(x => x.cach === c); return a.reduce((t, x) => t + Number(x[k]), 0) / a.length; };
  const do_ = c => ({ f1: tb(c, 'f1'), dat: tb(c, 'dat'), vao: tb(c, 'token_vao'), ra: tb(c, 'token_ra'), giay: tb(c, 'giay') }), a = do_('mot'), b = do_('nhieu');
  const pt = x => (100 * x).toFixed(1) + '%', so = x => Math.round(x).toLocaleString('vi-VN'), d = b.f1 - a.f1, lanToken = (b.vao + b.ra) / (a.vao + a.ra);
  const diem = (100 * d).toFixed(1).replace(/^-?0\.0$/, '0.0');
  const ket = `${Number(diem) > 0 ? `Nhiều phiên tốt hơn ${diem} điểm F1` : Number(diem) < 0 ? `Nhiều phiên kém hơn ${diem.slice(1)} điểm F1` : 'Không thấy khác biệt về chất lượng'}, tốn gấp ${lanToken.toFixed(1)} lần token.`;
  const ids = [...new Set(kq.map(x => x.id))], cot = (id, c) => { const r = kq.filter(x => x.id === id && x.cach === c); return `${r.filter(x => x.dat).length}/${r.length}`; }, sai = kq.filter(x => !x.dat);
  const md = ['# So sánh một agent và nhiều phiên song song', '', `- Model: ${model}`, `- Thời điểm: ${luc}`, `- ${ids.length} câu, mỗi câu ${lan} lần cho mỗi cách. Nhiều phiên: ${soPhien} phiên, mỗi bài 2 phiên đọc`, '',
    `**Kết quả: ${ket}**`, '', '| Trung bình mỗi lần chạy | Một agent | Nhiều phiên | Chênh lệch |', '|---|---|---|---|', `| F1 | ${pt(a.f1)} | ${pt(b.f1)} | ${Number(diem) > 0 ? '+' : ''}${diem} điểm |`, `| Đúng trọn vẹn | ${pt(a.dat)} | ${pt(b.dat)} | |`,
    `| Token đầu vào | ${so(a.vao)} | ${so(b.vao)} | gấp ${(b.vao / a.vao).toFixed(1)} lần |`, `| Token trả lời | ${so(a.ra)} | ${so(b.ra)} | gấp ${(b.ra / a.ra).toFixed(1)} lần |`, `| Thời gian (giây) | ${a.giay.toFixed(1)} | ${b.giay.toFixed(1)} | |`, '',
    '## Số lần đúng trọn vẹn theo câu', '', '| Cụm chữ | Một agent | Nhiều phiên |', '|---|---|---|', ...ids.map(id => `| ${id} | ${cot(id, 'mot')} | ${cot(id, 'nhieu')} |`), '', `Số bài các phiên kết luận khác nhau, phải đối chiếu: ${kq.reduce((t, x) => t + (x.mau_thuan ?? 0), 0)}`, '', '## Các lần sai', '',
    ...(sai.length ? ['| Cụm chữ | Cách | Lần | Lý do |', '|---|---|---|---|', ...sai.map(x => `| ${x.id} | ${x.cach === 'mot' ? 'Một agent' : 'Nhiều phiên'} | ${x.lan} | ${x.loi.join('; ')} |`)] : ['Không có.']), '', 'Mẫu nhỏ, chỉ nên đọc là xu hướng. Đáp án là các bài có đúng cụm chữ đó trong nội dung, tính bằng code.', ''].join('\n');
  return { mot: a, nhieu: b, chenh: d, lanToken, ket, md };
}
