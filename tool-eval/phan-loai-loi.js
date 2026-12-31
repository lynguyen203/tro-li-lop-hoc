// A08: đọc trace của các lần chạy với MODEL THẬT, gom lỗi theo nhóm và ghi báo cáo. Không gọi model.
//   npm run phan-loai
// Trace từ model giả (test) bị bỏ qua, để báo cáo chỉ phản ánh lần chạy thật.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Nhóm lỗi. Cột "ben": agent = agent làm sai; bao_ve = lớp bảo vệ chặn đúng thiết kế; ha_tang = không do agent. */
export const NHOM = {
  sai_schema: { ben: 'agent', ten: 'Tham số sai schema', xu_ly: 'Làm rõ mô tả tham số trong tool' },
  gia_tri_khong_co: { ben: 'agent', ten: 'Giá trị không có trong kho (chủ đề, mã bài)', xu_ly: 'Trả danh sách giá trị hợp lệ trong lỗi để model sửa' },
  sai_tool: { ben: 'agent', ten: 'Chọn sai tool', xu_ly: 'Nêu rõ khi nào dùng, khi nào không dùng trong mô tả tool' },
  khong_qua_cong: { ben: 'agent', ten: 'Báo xong khi còn thiếu việc', xu_ly: 'Cổng hoàn thành bắt làm tiếp' },
  sai_ket_qua: { ben: 'agent', ten: 'Làm sai nhiệm vụ (bộ chấm đánh trượt)', xu_ly: 'Xem lý do từng lần, sửa prompt hoặc tool' },
  vuot_gioi_han: { ben: 'agent', ten: 'Chạm giới hạn, hoặc lặp không tiến triển', xu_ly: 'Chia nhỏ việc hoặc chỉnh giới hạn' },
  bi_cat: { ben: 'agent', ten: 'Câu trả lời bị cắt', xu_ly: 'Tăng max_tokens hoặc hỏi hẹp hơn' },
  model_tu_choi: { ben: 'agent', ten: 'Model từ chối trả lời', xu_ly: 'Xem nhóm lý do trong trace' },
  tu_choi_quyen: { ben: 'bao_ve', ten: 'Bị từ chối quyền', xu_ly: 'Không phải lỗi nếu đúng luật; lặp nhiều thì thu hẹp bộ tool' },
  hook_chan: { ben: 'bao_ve', ten: 'Bị hook chặn', xu_ly: 'Không phải lỗi nếu đúng luật' },
  ha_tang: { ben: 'ha_tang', ten: 'Lỗi API hoặc hệ thống', xu_ly: 'Thử lại, kiểm tra mạng, credit, máy chủ' },
  khac: { ben: 'agent', ten: 'Chưa xếp được nhóm', xu_ly: 'Đọc trace và bổ sung nhóm mới' }
};
const nhomLoiTool = t => /^BỊ CHẶN \(hook\)/.test(t) ? 'hook_chan' : /^TỪ CHỐI/.test(t) ? 'tu_choi_quyen' : /sai schema|validation error|invalid arguments/i.test(t) ? 'sai_schema'
  : /^(Kho không có|Không có bài giảng|Chưa có điều kiện|Mã không thuộc)/.test(t) ? 'gia_tri_khong_co' : /^(Lỗi hệ thống|Lỗi khi tra)/.test(t) ? 'ha_tang' : 'khac';
const KET = { vuot_gioi_han: 'vuot_gioi_han', khong_tien_trien: 'vuot_gioi_han', bi_cat: 'bi_cat', tu_choi: 'model_tu_choi', chua_dat: 'khong_qua_cong', loi_api: 'ha_tang' };
const that = m => typeof m === 'string' && m.startsWith('claude-');

/** Một file trace -> [{ dong, cau, loi: [{ dong, nhom, chi_tiet }], xong }], chỉ gồm phiên chạy bằng model thật. */
export function docTrace(text) {
  const phien = []; let p = null;
  const moi = (dong, cau) => { p = { dong, cau, loi: [], xong: false, that: false, coViec: false }; phien.push(p); };
  text.split('\n').forEach((s, i) => {
    if (!s.trim()) return;
    let d; try { d = JSON.parse(s); } catch { return; }
    if (d.agent === 'phu') { if (p && d.event === 'kiem_chung' && !d.dat) p.loi.push({ dong: i + 1, nhom: 'khong_qua_cong', chi_tiet: d.loi.join('; ') }); return; }
    if (['user', 'nguoi_dung', 'bat_dau'].includes(d.event)) { if (!p || p.coViec) moi(i + 1, d.text ?? d.cau); return; }
    if (!p) return;
    if (['model', 'tool_use', 'answer'].includes(d.event)) { p.coViec = true; if (that(d.model)) p.that = true; }
    const them = (nhom, chi_tiet) => p.loi.push({ dong: i + 1, nhom, chi_tiet });
    if (d.event === 'tool_result' && d.is_error) them(nhomLoiTool(d.content), d.content);
    else if (d.event === 'hook_chan') them('hook_chan', d.content);
    else if (d.event === 'cong_hoan_thanh' && !d.dat) them('khong_qua_cong', d.thieu.join('; '));
    else if (d.event === 'answer') p.xong = d.stop_reason === 'end_turn';
    else if (d.event === 'ket_thuc') { p.xong = d.trang_thai === 'xong'; if (!p.xong && !['chua_dat', 'chuyen_nguoi'].includes(d.trang_thai)) them(KET[d.trang_thai] ?? 'khac', [d.trang_thai, d.gioi_han, d.ly_do, d.loi].filter(Boolean).join(': ')); }
  });
  return phien.filter(x => x.that);
}

/** File kết quả đo (mỗi dòng một lần chạy) -> cùng dạng với docTrace. */
export function docKetQua(text) {
  return text.trim().split('\n').map((s, i) => {
    const d = JSON.parse(s), loi = [], them = (nhom, chi_tiet) => loi.push({ dong: i + 1, nhom, chi_tiet });
    if ('chon' in d) { if (!d.dung) them('sai_tool', `nhãn ${d.nhan}, chọn ${d.chon}`); return { dong: i + 1, cau: d.cau, loi, xong: d.dung }; }
    if (KET[d.trang_thai]) them(KET[d.trang_thai], d.trang_thai);
    else if (!d.dat) them('sai_ket_qua', d.loi.join('; '));
    return { dong: i + 1, cau: `${d.id} lần ${d.lan}`, loi, xong: d.dat };
  });
}

export function baoCao(nguon) { // nguon: [{ file, phien }]
  const o = s => String(s).replaceAll('|', '\\|').replaceAll('\n', ' '), phien = nguon.flatMap(x => x.phien.map(p => ({ ...p, file: x.file }))), loi = phien.flatMap(p => p.loi.map(l => ({ ...l, file: p.file, cau: p.cau, xong: p.xong })));
  const BEN = { agent: 'Agent', bao_ve: 'Lớp bảo vệ', ha_tang: 'Hạ tầng' };
  return ['# Phân loại lỗi từ các lần chạy với model thật', '', 'Tạo tự động bằng `npm run phan-loai`. Không tính trace từ model giả.', '',
    `- Số phiên chạy thật: ${phien.length}, từ ${nguon.filter(x => x.phien.length).length} file`, `- Phiên có ít nhất một lỗi: ${phien.filter(p => p.loi.length).length}`, `- Trong đó vẫn hoàn thành: ${phien.filter(p => p.loi.length && p.xong).length}`, '',
    '## Các nhóm lỗi', '', '| Nhóm | Thuộc về | Số lỗi | Trong phiên vẫn hoàn thành | Hướng xử lý |', '|---|---|---|---|---|',
    ...Object.entries(NHOM).map(([k, v]) => { const a = loi.filter(l => l.nhom === k); return `| ${v.ten} | ${BEN[v.ben]} | ${a.length} | ${a.filter(l => l.xong).length} | ${v.xu_ly} |`; }), '',
    '## Từng lỗi', '', ...(loi.length ? ['| Nhóm | Câu hỏi | Chi tiết | Trace |', '|---|---|---|---|', ...loi.map(l => `| ${NHOM[l.nhom].ten} | ${o(l.cau)} | ${o(l.chi_tiet).slice(0, 200)} | [dòng ${l.dong}](../../${l.file}#L${l.dong}) |`)] : ['Không có lỗi nào.']), '',
    '## Nguồn', '', ...nguon.filter(x => x.phien.length).map(x => `- [${x.file}](../../${x.file}): ${x.phien.length} phiên`), ''].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const goc = join(dirname(fileURLToPath(import.meta.url)), '..'), nguon = [];
  for (const dir of ['chatbot/logs', 'agent-loop/logs', 'mcp-server/logs', 'tool-eval/ket-qua']) {
    if (!existsSync(join(goc, dir))) continue;
    for (const f of readdirSync(join(goc, dir)).filter(x => x.endsWith('.jsonl')).sort()) {
      const file = join(goc, dir, f), text = readFileSync(file, 'utf8'), kq = dir.endsWith('ket-qua');
      if (!text.trim()) continue;
      const md = file.replace(/\.jsonl$/, '.md');
      if (kq && !(existsSync(md) && /Model: claude-/.test(readFileSync(md, 'utf8')))) continue;
      nguon.push({ file: relative(goc, file).replaceAll('\\', '/'), phien: kq ? docKetQua(text) : docTrace(text) });
    }
  }
  const ra = join(goc, 'tool-eval/ket-qua/phan-loai-loi.md');
  mkdirSync(dirname(ra), { recursive: true }); writeFileSync(ra, baoCao(nguon));
  const p = nguon.flatMap(x => x.phien);
  console.log(`${p.length} phiên chạy thật, ${p.reduce((a, x) => a + x.loi.length, 0)} lỗi. Đã ghi tool-eval/ket-qua/phan-loai-loi.md`);
}
