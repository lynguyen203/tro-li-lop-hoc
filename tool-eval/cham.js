// Chấm điểm: không gọi model, chỉ so tool model chọn với nhãn.
export const KHONG_GOI = 'khong_goi';

/** Tool model chọn ở lượt trả lời đầu tiên. Gọi nhiều tool khác nhau thì ghép tên lại, nên không khớp nhãn nào. */
export function toolDaChon(content) {
  const ten = [...new Set(content.filter(b => b.type === 'tool_use').map(b => b.name))].sort();
  return ten.length ? ten.join('+') : KHONG_GOI;
}

const pt = (a, b) => `${a}/${b} (${(100 * a / b).toFixed(1)}%)`;
const o = s => String(s).replaceAll('|', '\\|').replaceAll('\n', ' ');

/** kq: [{ id, cau, nhan, chon }] */
export function baoCao(kq, { model, luc }) {
  const dung = kq.filter(k => k.nhan === k.chon), nhan = [...new Set(kq.map(k => k.nhan))];
  const cot = [...new Set([...nhan, ...kq.map(k => k.chon)])], sai = kq.filter(k => k.nhan !== k.chon);
  const md = [
    '# Kết quả đo tỉ lệ chọn đúng tool', '',
    `- Model: ${model}`, `- Thời điểm: ${luc}`, `- **Chọn đúng: ${pt(dung.length, kq.length)}**`, '',
    '## Theo từng nhãn', '', '| Nhãn đúng | Chọn đúng |', '|---|---|',
    ...nhan.map(n => `| ${n} | ${pt(dung.filter(k => k.nhan === n).length, kq.filter(k => k.nhan === n).length)} |`), '',
    '## Bảng nhầm lẫn (hàng: nhãn đúng, cột: model chọn)', '',
    `| | ${cot.join(' | ')} |`, `|---|${cot.map(() => '---').join('|')}|`,
    ...nhan.map(n => `| **${n}** | ${cot.map(c => kq.filter(k => k.nhan === n && k.chon === c).length).join(' | ')} |`), '',
    '## Các câu chọn sai', '',
    ...(sai.length ? ['| Mã | Câu hỏi | Nhãn đúng | Model chọn |', '|---|---|---|---|', ...sai.map(k => `| ${k.id} | ${o(k.cau)} | ${k.nhan} | ${k.chon} |`)] : ['Không có.']), ''
  ].join('\n');
  return { dung: dung.length, tong: kq.length, md };
}
