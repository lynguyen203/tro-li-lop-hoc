// Agent nhiều bước, chạy tiếp được: kế hoạch có kiểu, mỗi bước là một ngữ cảnh mới và phải đạt done_when; bước hỏng thì lập lại kế hoạch.
import { randomUUID } from 'node:crypto';
import { docJson, ghiJson, ketQua } from './chung.js';
import { TOOL_KE_HOACH, chuaDat, loiKeHoach, moTa } from './ke-hoach.js';
import { chayAgent } from './vong-lap.js';
import { handleToolUse } from '../chatbot/host.js';
import { TOOL } from '../chatbot/tool.js';

const SO_LAN_TOI_DA = 3; // số lần bắt đầu mỗi bước, tính cả lần bị tắt giữa chừng
const SO_VONG_SUA = 3; // số lần được sửa kế hoạch sai trong một lượt lập
const SO_LAN_LAP_LAI = 2; // số lần lập lại kế hoạch cho cả công việc
const SYSTEM = 'Bạn là agent rà soát kho bài giảng của website lớp học piano. Chỉ dùng thông tin trong kết quả tool. Không có thì ghi "Chưa có thông tin". Trả lời ngắn gọn bằng tiếng Việt.';

/* File trạng thái, để tiến trình khác với ngữ cảnh trống vẫn làm tiếp được:
 * { phien_ban, ma_chay, muc_tieu, tao_luc, cap_nhat_luc, so_phien, so_buoc_da_tao, so_lan_lap_lai,
 *   ke_hoach: [{ id, viec, done_when, trang_thai: cho | dang_lam | xong | loi, so_lan, ket_qua, ly_do, ghi }],
 *   ghi: [{ khoa, name, input, trang_thai: dang_ghi | xong | loi, ket_qua }]   // lệnh ghi của bước, khóa = ma_chay:buoc:tool:id
 *   lich_su: [{ luc, buoc_hong, ly_do, bo }] }   // các lần lập lại kế hoạch */
export const taoMoi = muc_tieu => ({ phien_ban: 2, ma_chay: randomUUID(), muc_tieu, tao_luc: new Date().toISOString(), cap_nhat_luc: null, so_phien: 0, so_buoc_da_tao: 0, so_lan_lap_lai: 0, ke_hoach: [], lich_su: [] });
export const luu = (file, tt) => { tt.cap_nhat_luc = new Date().toISOString(); ghiJson(file, tt); };
export function doc(file) {
  const tt = docJson(file);
  if (tt === null) return null;
  const hopLe = tt.phien_ban === 2 && Array.isArray(tt.lich_su) && typeof tt.muc_tieu === 'string' && Array.isArray(tt.ke_hoach) &&
    tt.ke_hoach.every(b => b.id && b.viec && b.done_when?.loai && ['cho', 'dang_lam', 'xong', 'loi'].includes(b.trang_thai));
  if (!hopLe) throw new Error(`File trạng thái không đúng cấu trúc (có thể do phiên bản cũ), hãy xóa file rồi tạo lại công việc: ${file}`);
  tt.ma_chay ??= randomUUID();
  for (const b of tt.ke_hoach) b.ghi ??= [];
  return tt;
}

/** Toàn bộ những gì ngữ cảnh mới cần biết, dựng lại từ file. */
export function nguCanh(tt, buoc) {
  return [`Mục tiêu: ${tt.muc_tieu}`, '', 'Kế hoạch và tiến độ:',
    ...tt.ke_hoach.map(b => `- [${b.trang_thai}] ${b.id}: ${b.viec}`), '',
    'Kết quả các bước đã xong:',
    ...(tt.ke_hoach.some(b => b.trang_thai === 'xong') ? tt.ke_hoach.filter(b => b.trang_thai === 'xong').map(b => `<${b.id}>\n${b.ket_qua}\n</${b.id}>`) : ['Chưa có.']), '',
    ...(buoc.ghi.some(g => g.trang_thai === 'xong') ? ['Đã ghi trong bước này, không làm lại:', ...buoc.ghi.filter(g => g.trang_thai === 'xong').map(g => `- ${g.name} ${JSON.stringify(g.input)}`), ''] : []),
    `Chỉ làm bước ${buoc.id}: ${buoc.viec}`, `Bước này xong khi: ${moTa(buoc.done_when)}`, 'Không làm lại bước đã xong. Trả lời bằng kết quả của bước này.'].join('\n');
}

/**
 * ghi: { tools, goi(name, input, { khoa, truocKhiGui, daDuyet }), docTomTat(id, tomTat) } để bước được phép ghi. Bỏ trống thì chỉ đọc.
 * mucTieu: tạo công việc mới. Bỏ trống: chạy tiếp từ file.
 * Trả { trang_thai: 'hoan_thanh' | 'co_buoc_loi' (cần người xử lý) | 'dung' (chạy tiếp được sau), tt }.
 */
export async function lamViec({ file, mucTieu, client, model, kho, log = () => {}, ghi, truocKhiXong = () => {} }) {
  let tt = doc(file);
  if (mucTieu) {
    if (tt && tt.ke_hoach.some(b => b.trang_thai !== 'xong')) throw new Error('Đang có công việc chưa xong. Hãy chạy tiếp, hoặc xóa file trạng thái để bỏ.');
    tt = taoMoi(mucTieu);
  } else if (!tt) throw new Error('Chưa có công việc nào để chạy tiếp.');
  tt.so_phien++;
  luu(file, tt);
  log('phien', { so_phien: tt.so_phien, muc_tieu: tt.muc_tieu, tien_do: tt.ke_hoach.map(b => `${b.id}:${b.trang_thai}`) });

  const chung = { client, model, system: SYSTEM, log };
  /** Lập kế hoạch, hoặc lập lại phần chưa xong khi hong là bước bị lỗi. Trả null nếu đã lưu, ngược lại là kết quả của vòng lặp. */
  async function lapKeHoach(hong) {
    let daLuu = false, hongSchema = 0;
    const xong = tt.ke_hoach.filter(b => b.trang_thai === 'xong');
    const cau = !hong ? `Mục tiêu: ${tt.muc_tieu}\n\nTra kho nếu cần, rồi gọi luu_ke_hoach. Chưa thực hiện các bước.`
      : [`Mục tiêu: ${tt.muc_tieu}`, '', 'Kế hoạch cũ bị hỏng, cần lập lại phần chưa xong.', 'Đã xong (giữ nguyên, không đưa vào kế hoạch mới):', ...(xong.length ? xong.map(b => `- ${b.id}: ${b.viec}`) : ['- Chưa có']),
        `Bước hỏng: ${hong.viec}`, `Điều kiện xong của bước đó: ${moTa(hong.done_when)}`, `Lý do hỏng: ${hong.ly_do}`, ...hong.ghi.filter(g => g.trang_thai === 'xong').map(g => `Bước hỏng đã ghi: ${g.name} ${JSON.stringify(g.input)}`), 'Các bước chưa làm:', ...tt.ke_hoach.filter(b => b.trang_thai === 'cho').map(b => `- ${b.viec}`), '',
        'Tra kho nếu cần, rồi gọi luu_ke_hoach với các bước thay cho bước hỏng và các bước chưa làm. Đổi cách làm hoặc chia nhỏ, không lặp lại y nguyên bước hỏng. Chưa thực hiện các bước.'].join('\n');
    const kq = await chayAgent({ ...chung, tools: [TOOL, TOOL_KE_HOACH], phaiDung: () => hongSchema > SO_VONG_SUA ? `Kế hoạch vẫn sai sau ${SO_VONG_SUA} vòng sửa` : null,
      cau: ghi ? `${cau}\n\nKhi thực hiện, các bước có thêm tool: ${ghi.tools.map(t => t.name).join(', ')}.` : cau, goiTool: async b => {
      if (b.name !== TOOL_KE_HOACH.name) return handleToolUse(kho, b);
      if (daLuu) return ketQua(b.id, 'Kế hoạch đã được lưu, không lưu lại.', true);
      const loi = loiKeHoach(b.input, kho, !!ghi);
      if (loi.length && ++hongSchema) return ketQua(b.id, `Kế hoạch chưa dùng được. ${loi.join('. ')} Sửa rồi lưu lại.`, true);
      if (hong) tt.lich_su.push({ luc: new Date().toISOString(), buoc_hong: hong.id, ly_do: hong.ly_do, bo: tt.ke_hoach.filter(x => x.trang_thai !== 'xong') });
      tt.ke_hoach = [...xong, ...b.input.cac_buoc.map(x => ({ id: `b${++tt.so_buoc_da_tao}`, viec: x.viec, done_when: x.done_when, trang_thai: 'cho', so_lan: 0, ket_qua: null, ly_do: null, ghi: [] }))];
      daLuu = true;
      luu(file, tt);
      log(hong ? 'lap_lai_ke_hoach' : 'luu_ke_hoach', { ...(hong && { buoc_hong: hong.id, ly_do: hong.ly_do }), cac_buoc: tt.ke_hoach.map(({ id, viec, done_when, trang_thai }) => ({ id, viec, done_when, trang_thai })) });
      return ketQua(b.id, 'Đã lưu kế hoạch.');
    } });
    return daLuu ? null : kq;
  }

  if (!tt.ke_hoach.length) {
    const kq = await lapKeHoach();
    if (kq) return ket('dung', { ly_do: `Chưa lập được kế hoạch (${kq.trang_thai})` });
  }

  /** Gọi lệnh ghi đúng một lần cho mỗi khóa. Ý định được lưu TRƯỚC khi gửi, kết quả lưu NGAY sau khi có. */
  async function goiGhi(b, name, input) {
    const khoa = `${tt.ma_chay}:${b.id}:${name}:${input.id}`, cu = b.ghi.find(g => g.khoa === khoa);
    if (cu?.trang_thai === 'xong') { log('bo_qua_ghi_lap', { khoa }); return { isError: false, text: `Đã thực hiện trước đó trong bước này, không làm lại. Kết quả: ${cu.ket_qua}` }; }
    let g = null;
    const r = await ghi.goi(name, input, { khoa, truocKhiGui: () => {
      b.ghi = b.ghi.filter(x => x.khoa !== khoa);
      b.ghi.push(g = { khoa, name, input, trang_thai: 'dang_ghi', ket_qua: null });
      luu(file, tt); log('y_dinh_ghi', { khoa });
    } });
    if (g) { Object.assign(g, { trang_thai: r.isError ? 'loi' : 'xong', ket_qua: r.text }); luu(file, tt); }
    return r;
  }

  for (let b; (b = tt.ke_hoach.find(x => x.trang_thai !== 'xong'));) {
    if (b.trang_thai === 'loi') {
      const canNguoi = () => { log('chuyen_nguoi', { buoc: b.id, viec: b.viec, ly_do: b.ly_do, so_lan_lap_lai: tt.so_lan_lap_lai }); return ket('co_buoc_loi', { ly_do: `Cần người xử lý bước ${b.id}: ${b.ly_do}` }); };
      if (tt.so_lan_lap_lai >= SO_LAN_LAP_LAI) return canNguoi();
      tt.so_lan_lap_lai++; luu(file, tt); // đếm TRƯỚC, để bị tắt giữa chừng cũng không lập lại mãi
      const kq = await lapKeHoach(b);
      if (kq?.trang_thai === 'loi_api') { tt.so_lan_lap_lai--; luu(file, tt); return ket('dung', { ly_do: `loi_api: ${kq.loi}` }); }
      if (kq) return canNguoi();
      continue;
    }
    // dang_lam: phiên trước bị tắt giữa chừng, làm lại bước này
    if (b.so_lan >= SO_LAN_TOI_DA) { b.trang_thai = 'loi'; b.ly_do ??= 'Bị tắt giữa chừng quá nhiều lần'; luu(file, tt); continue; }
    // Phiên trước bị tắt khi chưa biết lệnh ghi có thành công không: gửi lại đúng lệnh đó với đúng khóa, máy chủ tự nhận ra nếu đã làm
    for (const g of b.ghi.filter(x => x.trang_thai === 'dang_ghi')) {
      if (!ghi) return ket('dung', { ly_do: 'Công việc có lệnh ghi dang dở, cần chạy với quyền ghi' });
      let r;
      try { r = await ghi.goi(g.name, g.input, { khoa: g.khoa, daDuyet: true }); } catch (e) { return ket('dung', { ly_do: `Không kết nối được máy chủ: ${e.message}` }); }
      Object.assign(g, { trang_thai: r.isError ? 'loi' : 'xong', ket_qua: r.text }); luu(file, tt);
      log('gui_lai_lenh_ghi', { khoa: g.khoa, trang_thai: g.trang_thai, ket_qua: g.ket_qua });
    }
    b.trang_thai = 'dang_lam'; b.so_lan++;
    luu(file, tt); // ghi TRƯỚC khi làm
    log('bat_dau_buoc', { id: b.id, lan: b.so_lan });
    const kq = await chayAgent({ ...chung, tools: ghi ? [TOOL, ...ghi.tools] : [TOOL], cau: nguCanh(tt, b),
      goiTool: async x => {
        if (!ghi?.tools.some(t => t.name === x.name)) return handleToolUse(kho, x);
        if (b.done_when.loai !== 'da_sua' || b.done_when.id !== x.input?.id) return ketQua(x.id, `Bước ${b.id} không được giao sửa bài này.`, true);
        const r = await goiGhi(b, x.name, x.input);
        return ketQua(x.id, r.text, r.isError);
      },
      hooks: { truocKhiXong: async text => {
        const d = b.done_when, l = d.loai !== 'da_sua' ? chuaDat(d, text, kho) : await ghi?.docTomTat(d.id, d.tom_tat) === d.tom_tat ? null : 'đọc lại kho chưa thấy tóm tắt mới';
        return l ? [`${l}. Bước này xong khi ${moTa(b.done_when)}`] : []; } } });
    await truocKhiXong(b);
    if (kq.trang_thai === 'loi_api') { // mất mạng, hết credit: dừng cả phiên và giữ nguyên chỗ
      b.trang_thai = 'cho'; b.so_lan--; luu(file, tt); return ket('dung', { ly_do: `loi_api: ${kq.loi}` });
    }
    if (kq.trang_thai === 'xong') Object.assign(b, { trang_thai: 'xong', ket_qua: kq.text, ly_do: null });
    else Object.assign(b, { trang_thai: 'loi', ly_do: [kq.trang_thai, kq.gioi_han ?? kq.ly_do, ...(kq.thieu ?? [])].filter(Boolean).join(': ') });
    luu(file, tt); // ghi NGAY khi xong
    log('ket_thuc_buoc', { id: b.id, trang_thai: b.trang_thai, ly_do: b.ly_do });
  }
  return ket('hoan_thanh');

  function ket(trang_thai, them = {}) {
    log('ket_thuc_phien', { trang_thai, ...them, tien_do: tt.ke_hoach.map(b => `${b.id}:${b.trang_thai}`) });
    return { trang_thai, ...them, tt };
  }
}
