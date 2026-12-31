// Agent nhiều bước, chạy tiếp được: kế hoạch có kiểu, mỗi bước là một ngữ cảnh mới và phải đạt done_when; bước hỏng thì lập lại kế hoạch.
import { TOOL_KE_HOACH, chuaDat, loiKeHoach, moTa } from './ke-hoach.js';
import { chayAgent } from './vong-lap.js';
import { handleToolUse } from '../chatbot/host.js';
import { TOOL } from '../chatbot/tool.js';
import { doc, luu, taoMoi } from './trang-thai.js';

const SO_LAN_TOI_DA = 3; // số lần bắt đầu mỗi bước, tính cả lần bị tắt giữa chừng
const SO_LAN_LAP_LAI = 2; // số lần lập lại kế hoạch cho cả công việc
const SYSTEM = 'Bạn là agent rà soát kho bài giảng của website lớp học piano. Chỉ dùng thông tin trong kết quả tool. Không có thì ghi "Chưa có thông tin". Trả lời ngắn gọn bằng tiếng Việt.';

/** Toàn bộ những gì ngữ cảnh mới cần biết, dựng lại từ file. */
export function nguCanh(tt, buoc) {
  return [`Mục tiêu: ${tt.muc_tieu}`, '', 'Kế hoạch và tiến độ:',
    ...tt.ke_hoach.map(b => `- [${b.trang_thai}] ${b.id}: ${b.viec}`), '',
    'Kết quả các bước đã xong:',
    ...(tt.ke_hoach.some(b => b.trang_thai === 'xong') ? tt.ke_hoach.filter(b => b.trang_thai === 'xong').map(b => `<${b.id}>\n${b.ket_qua}\n</${b.id}>`) : ['Chưa có.']), '',
    `Chỉ làm bước ${buoc.id}: ${buoc.viec}`, `Bước này xong khi: ${moTa(buoc.done_when)}`, 'Không làm lại bước đã xong. Trả lời bằng kết quả của bước này.'].join('\n');
}

/**
 * mucTieu: tạo công việc mới. Bỏ trống: chạy tiếp từ file.
 * Trả { trang_thai: 'hoan_thanh' | 'co_buoc_loi' (cần người xử lý) | 'dung' (chạy tiếp được sau), tt }.
 */
export async function lamViec({ file, mucTieu, client, model, kho, log = () => {}, truocKhiXong = () => {} }) {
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
    let daLuu = false;
    const xong = tt.ke_hoach.filter(b => b.trang_thai === 'xong');
    const cau = !hong ? `Mục tiêu: ${tt.muc_tieu}\n\nTra kho nếu cần, rồi gọi luu_ke_hoach. Chưa thực hiện các bước.`
      : [`Mục tiêu: ${tt.muc_tieu}`, '', 'Kế hoạch cũ bị hỏng, cần lập lại phần chưa xong.', 'Đã xong (giữ nguyên, không đưa vào kế hoạch mới):', ...(xong.length ? xong.map(b => `- ${b.id}: ${b.viec}`) : ['- Chưa có']),
        `Bước hỏng: ${hong.viec}`, `Điều kiện xong của bước đó: ${moTa(hong.done_when)}`, `Lý do hỏng: ${hong.ly_do}`, 'Các bước chưa làm:', ...tt.ke_hoach.filter(b => b.trang_thai === 'cho').map(b => `- ${b.viec}`), '',
        'Tra kho nếu cần, rồi gọi luu_ke_hoach với các bước thay cho bước hỏng và các bước chưa làm. Đổi cách làm hoặc chia nhỏ, không lặp lại y nguyên bước hỏng. Chưa thực hiện các bước.'].join('\n');
    const kq = await chayAgent({ ...chung, tools: [TOOL, TOOL_KE_HOACH], cau, goiTool: async b => {
      if (b.name !== TOOL_KE_HOACH.name) return handleToolUse(kho, b);
      const r = { type: 'tool_result', tool_use_id: b.id };
      if (daLuu) return { ...r, content: 'Kế hoạch đã được lưu, không lưu lại.', is_error: true };
      const loi = loiKeHoach(b.input, kho);
      if (loi.length) return { ...r, content: `Kế hoạch chưa dùng được. ${loi.join('. ')} Sửa rồi lưu lại.`, is_error: true };
      if (hong) tt.lich_su.push({ luc: new Date().toISOString(), buoc_hong: hong.id, ly_do: hong.ly_do, bo: tt.ke_hoach.filter(x => x.trang_thai !== 'xong') });
      tt.ke_hoach = [...xong, ...b.input.cac_buoc.map(x => ({ id: `b${++tt.so_buoc_da_tao}`, viec: x.viec, done_when: x.done_when, trang_thai: 'cho', so_lan: 0, ket_qua: null, ly_do: null }))];
      daLuu = true;
      luu(file, tt);
      log(hong ? 'lap_lai_ke_hoach' : 'luu_ke_hoach', { ...(hong && { buoc_hong: hong.id, ly_do: hong.ly_do }), cac_buoc: tt.ke_hoach.map(({ id, viec, done_when, trang_thai }) => ({ id, viec, done_when, trang_thai })) });
      return { ...r, content: 'Đã lưu kế hoạch.' };
    } });
    return daLuu ? null : kq;
  }

  if (!tt.ke_hoach.length) {
    const kq = await lapKeHoach();
    if (kq) return ket('dung', { ly_do: `Chưa lập được kế hoạch (${kq.trang_thai})` });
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
    b.trang_thai = 'dang_lam'; b.so_lan++;
    luu(file, tt); // ghi TRƯỚC khi làm
    log('bat_dau_buoc', { id: b.id, lan: b.so_lan });
    const kq = await chayAgent({ ...chung, tools: [TOOL], cau: nguCanh(tt, b), goiTool: async x => handleToolUse(kho, x),
      hooks: { truocKhiXong: text => { const l = chuaDat(b.done_when, text, kho); return l ? [`${l}. Bước này xong khi ${moTa(b.done_when)}`] : []; } } });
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
