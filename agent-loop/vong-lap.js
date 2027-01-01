// A01, AG 02: vòng lặp agent có nhiều lối thoát trong code và xử lý mọi stop_reason của Messages API.
// Lối thoát: xong tự nhiên | hết số lượt, số tool, token, thời gian | lặp không tiến triển | chuyển cho người | lỗi có tên riêng.
import { createHash } from 'node:crypto';
import { ketQua, layChu } from './chung.js';
import { NGU_CANH, daDung, donKetQuaCu, phanDau, tomTat, uocToken } from './ngu-canh.js';

/** Mỗi giới hạn đều chặn cứng; chạm giới hạn nào thì dừng và báo đúng giới hạn đó. */
export const GIOI_HAN = {
  soBuoc: 8,            // số lần gọi model, tính cả các lần gọi lại
  soTool: 12,           // tổng số lệnh tool được chạy
  tongTokenRa: 20000,   // tổng token model sinh ra
  thoiGianMs: 90000,    // tổng thời gian
  lapLai: 3,            // cùng một lệnh cho cùng một kết quả tới lần này thì coi là không tiến triển
  maxTokens: 2048,      // max_tokens ban đầu của mỗi lần gọi
  maxTokensTran: 8192,  // trần khi phải tăng max_tokens
  thuLaiSchema: 1,      // số lần gọi lại khi output sai schema
  thuLaiCong: 2,        // số lần cổng hoàn thành cho model làm bổ sung
  thuLaiRong: 1         // số lần nhắc tiếp khi model kết thúc mà không có chữ
};

/** Các stop_reason được xử lý. test.js đối chiếu danh sách này với SDK. */
export const STOP_REASONS = ['end_turn', 'max_tokens', 'stop_sequence', 'tool_use', 'pause_turn', 'refusal',
  'model_context_window_exceeded', 'schema_enforcement_failed'];

/** Có chuyenNguoi thì model được đưa thêm tool này để chủ động nhờ người. */
export const TOOL_CHUYEN_NGUOI = {
  name: 'chuyen_cho_nguoi',
  description: 'Dừng lại và chuyển việc cho người phụ trách. Dùng khi thiếu quyền, thiếu thông tin mà không tra được, hoặc cần người quyết định. Không dùng khi vẫn tự làm được.',
  input_schema: { type: 'object', required: ['ly_do', 'can_nguoi_lam'], additionalProperties: false, properties: {
    ly_do: { type: 'string', minLength: 5, maxLength: 500, description: 'Vì sao không tự làm tiếp được.' },
    can_nguoi_lam: { type: 'string', minLength: 5, maxLength: 500, description: 'Việc cụ thể cần người làm hoặc quyết định.' } } }
};
/** Các kết cục tự động chuyển cho người. Lỗi API không nằm ở đây vì chỉ cần chạy lại. */
const CAN_NGUOI = ['vuot_gioi_han', 'khong_tien_trien', 'chua_dat', 'sai_schema', 'khong_ro', 'rong'];

/**
 * goiTool(block) -> tool_result. log(event, data) ghi trace.
 * Trả { trang_thai, stop_reason, text, ... }. trang_thai:
 *   xong | chuyen_nguoi | khong_tien_trien | chua_dat | bi_cat | tu_choi | sai_schema | rong | vuot_gioi_han | khong_ro | loi_api
 *
 * hooks: luật bắt buộc, chạy bằng code nên model không bỏ qua được. Hook bị lỗi thì coi như không đạt.
 *   truocTool(block) -> lý do chặn, hoặc null để cho chạy
 *   sauTool(block, tool_result)
 *   truocKhiXong(text) -> danh sách việc còn thiếu; rỗng thì mới được kết thúc với trạng thái xong
 * phaiDung() -> lý do phải dừng ngay sau lượt tool, hoặc null. Dùng khi bộ kiểm tra nằm trong tool đã hết số vòng cho sửa.
 * chuyenNguoi(ho_so): nhận hồ sơ bàn giao khi agent không tự xong được. nguCanh: ghi đè NGU_CANH.
 */
export async function chayAgent({ client, model, system, tools, cau, goiTool, log = () => {}, gioiHan = {}, stopSequences, hooks = {}, chuyenNguoi, phaiDung, nguCanh = {} }) {
  const C = { ...NGU_CANH, ...nguCanh }, dau = phanDau(system, chuyenNguoi ? [...tools, TOOL_CHUYEN_NGUOI] : tools);
  const maDau = createHash('sha256').update(JSON.stringify(dau)).digest('hex').slice(0, 12); // ghi vào trace để thấy phần đầu không đổi
  const daGoi = [], lap = new Map();
  let dangChiem = 0, tomTatHong = 0;
  const G = { ...GIOI_HAN, ...gioiHan }, messages = [{ role: 'user', content: cau }];
  const het = AbortSignal.timeout(G.thoiGianMs);
  const dem = { buoc: 0, tool: 0, token_vao: 0, token_ra: 0 };
  let hookHong = false, maxTokens = G.maxTokens, lanSchema = 0, lanRong = 0, lanCong = 0;
  const ket = async (trang_thai, stop_reason, text = '', them = {}) => {
    const kq = { trang_thai, stop_reason, text, ...them, ...dem };
    if (chuyenNguoi && (trang_thai === 'chuyen_nguoi' || CAN_NGUOI.includes(trang_thai))) {
      const hoSo = { cau, trang_thai, ly_do: them.ly_do ?? [trang_thai, them.gioi_han, ...(them.thieu ?? [])].filter(Boolean).join(': '), can_nguoi_lam: them.can_nguoi_lam ?? 'Xem lại yêu cầu và làm tiếp hoặc điều chỉnh.', da_goi: daGoi };
      log('chuyen_nguoi', hoSo);
      try { await chuyenNguoi(hoSo); kq.da_chuyen_nguoi = true; } catch (e) { log('loi_chuyen_nguoi', { loi: String(e?.message ?? e) }); kq.da_chuyen_nguoi = false; }
    }
    log('ket_thuc', kq);
    return kq;
  };
  const vuot = (gioi_han, stop_reason = null) => ket('vuot_gioi_han', stop_reason, '', { gioi_han });

  const loiHook = (ten, e) => { log('loi_hook', { hook: ten, loi: String(e?.message ?? e) }); return 'Luật kiểm tra gặp lỗi nên không thể cho qua.'; };
  /** Cổng hoàn thành: null nếu phải làm tiếp, ngược lại là kết quả cuối. */
  async function cong(r, text, them) {
    let thieu;
    try { thieu = await hooks.truocKhiXong?.(text) ?? []; } catch (e) { thieu = [loiHook('truocKhiXong', e)]; }
    if (hookHong) thieu = [...thieu, 'Không ghi nhận được kết quả tool để kiểm tra.'];
    if (hooks.truocKhiXong) log('cong_hoan_thanh', { dat: !thieu.length, thieu });
    if (!thieu.length) return ket('xong', r.stop_reason, text, them);
    if (lanCong++ >= G.thuLaiCong) return ket('chua_dat', r.stop_reason, '', { thieu });
    messages.push({ role: 'assistant', content: r.content },
      { role: 'user', content: `Chưa được kết thúc. Còn thiếu:\n${thieu.map(t => `- ${t}`).join('\n')}\nLàm nốt rồi trả lời lại đầy đủ.` });
    return null;
  }

  /** Dọn, rồi tóm tắt nếu vẫn gần đầy. Chạy trước mỗi lần gọi model. */
  async function giuNguCanh() {
    if (dangChiem < C.nganSach * C.nguongDon) return;
    const bot = donKetQuaCu(messages, C.giuLuot);
    if (bot) { log('don_ket_qua_cu', { truoc: dangChiem, sau: dangChiem - bot, ngan_sach: C.nganSach }); dangChiem -= bot; lap.clear(); }
    if (dangChiem < C.nganSach * C.nguongTomTat || tomTatHong >= 2 || dem.buoc >= G.soBuoc) return;
    let k;
    try { k = await tomTat(messages, cau, p => { dem.buoc++; return client.messages.create({ model, ...p }, { signal: het }); }, C); }
    catch (e) { k = { ok: false, ly_do: String(e?.message ?? e) }; }
    dem.token_ra += k.usage?.output_tokens ?? 0;
    dem.token_vao += daDung(k.usage) - (k.usage?.output_tokens ?? 0);
    log('tom_tat', { ok: k.ok, truoc: dangChiem, sau: k.ok ? dangChiem - k.bot : dangChiem, ngan_sach: C.nganSach, ...(k.ly_do && { ly_do: k.ly_do }) });
    if (k.ok) { dangChiem -= k.bot; lap.clear(); } else tomTatHong++;
  }

  log('bat_dau', { cau, gioi_han: G, ngu_canh: C, phan_dau: maDau });
  while (true) {
    await giuNguCanh();
    // Kiểm tra giới hạn TRƯỚC mỗi lần gọi model
    if (het.aborted) return vuot('thoiGianMs');
    if (dem.buoc >= G.soBuoc) return vuot('soBuoc');
    if (dem.token_ra >= G.tongTokenRa) return vuot('tongTokenRa');
    dem.buoc++;

    let r;
    try {
      r = await client.messages.create({ model, max_tokens: maxTokens, ...dau, tool_choice: { type: 'auto' }, messages,
        ...(stopSequences && { stop_sequences: stopSequences }) }, { signal: het });
    } catch (e) {
      if (het.aborted) return vuot('thoiGianMs');
      return ket('loi_api', null, '', { loi: `${e.status ?? ''} ${e.error?.error?.type ?? e.name}`.trim() });
    }
    dem.token_ra += r.usage?.output_tokens ?? 0;
    dangChiem = daDung(r.usage);
    dem.token_vao += dangChiem - (r.usage?.output_tokens ?? 0); // gồm cả phần đọc từ bộ nhớ đệm
    log('model', { buoc: dem.buoc, message_id: r.id, model: r.model, max_tokens: maxTokens, stop_reason: r.stop_reason, token_vao: r.usage?.input_tokens, token_ra: r.usage?.output_tokens,
      doc_dem: r.usage?.cache_read_input_tokens, ghi_dem: r.usage?.cache_creation_input_tokens, dang_chiem: dangChiem, phan_dau: maDau });

    switch (r.stop_reason) {
      case 'end_turn': {
        const text = layChu(r);
        if (text) {
          const kq = await cong(r, text);
          if (kq) return kq;
          break;
        }
        // Trả lời rỗng: nhắc bằng tin nhắn mới, không gửi lại nội dung rỗng
        if (lanRong++ >= G.thuLaiRong) return ket('rong', r.stop_reason);
        messages.push({ role: 'user', content: 'Hãy trả lời câu hỏi ở trên.' });
        break;
      }

      case 'stop_sequence': { // dừng đúng chỗ đã yêu cầu, vẫn phải qua cổng
        const kq = await cong(r, layChu(r), { stop_sequence: r.stop_sequence });
        if (kq) return kq;
        break;
      }

      case 'tool_use': {
        const goi = r.content.filter(b => b.type === 'tool_use');
        if (dem.tool + goi.length > G.soTool) return vuot('soTool', r.stop_reason);
        const nho = chuyenNguoi && goi.find(b => b.name === TOOL_CHUYEN_NGUOI.name);
        if (nho) return ket('chuyen_nguoi', r.stop_reason, '', { ly_do: String(nho.input?.ly_do ?? 'Agent không nêu lý do'), can_nguoi_lam: String(nho.input?.can_nguoi_lam ?? 'Xem lại yêu cầu') }); // không chạy tool khác cùng lượt
        messages.push({ role: 'assistant', content: r.content });
        const kq = await Promise.all(goi.map(async b => {
          log('tool_use', { id: b.id, name: b.name, input: b.input });
          let chan;
          try { chan = await hooks.truocTool?.(b); } catch (e) { chan = loiHook('truocTool', e); }
          if (chan) {
            const x = ketQua(b.id, `BỊ CHẶN (hook): ${chan}`, true);
            log('hook_chan', x);
            return x;
          }
          const x = await goiTool(b);
          try { await hooks.sauTool?.(b, x); } catch (e) { loiHook('sauTool', e); hookHong = true; }
          log('tool_result', x);
          return x;
        }));
        dem.tool += goi.length;
        messages.push({ role: 'user', content: kq }); // mọi kết quả nằm trong một tin nhắn
        dangChiem += uocToken(kq);
        goi.forEach((b, i) => daGoi.push({ name: b.name, input: b.input, is_error: !!kq[i].is_error }));
        const dung = phaiDung?.();
        if (dung) return ket('chua_dat', r.stop_reason, '', { thieu: [dung] });
        // Không tiến triển: cùng lệnh, cùng kết quả. Tính mỗi lượt một lần, vì gọi trùng trong một lượt không phải là lặp
        for (const k of new Set(goi.map((b, i) => JSON.stringify([b.name, b.input, kq[i].content])))) {
          lap.set(k, (lap.get(k) ?? 0) + 1);
          if (lap.get(k) >= G.lapLai) return ket('khong_tien_trien', r.stop_reason, '', { ly_do: `Gọi ${JSON.parse(k)[0]} ${lap.get(k)} lần với cùng tham số và cùng kết quả` });
        }
        break;
      }

      case 'pause_turn': // API tạm dừng lượt dài: gửi lại nguyên văn, không thêm tin nhắn user
        messages.push({ role: 'assistant', content: r.content });
        break;

      case 'max_tokens': // bị cắt: bỏ phản hồi (có thể chứa tool_use dở dang), gọi lại với max_tokens cao hơn
        if (maxTokens >= G.maxTokensTran) return ket('bi_cat', r.stop_reason, layChu(r));
        maxTokens = Math.min(maxTokens * 4, G.maxTokensTran);
        break;

      case 'model_context_window_exceeded': // hết cửa sổ ngữ cảnh: gọi lại cũng vô ích, không chạy tool
        return ket('bi_cat', r.stop_reason, layChu(r));

      case 'refusal': // không dùng phần chữ đã sinh ra, không tự gọi lại
        return ket('tu_choi', r.stop_reason, '', { nhom: r.stop_details?.category ?? null });

      case 'schema_enforcement_failed': // bỏ phản hồi, không chạy tool trong đó
        if (lanSchema++ >= G.thuLaiSchema) return ket('sai_schema', r.stop_reason);
        break;

      default: // giá trị mới hoặc null: dừng an toàn, không chạy tool
        return ket('khong_ro', r.stop_reason);
    }
  }
}

/** Câu hiển thị cho người dùng, để không trạng thái nào bị hiểu nhầm là câu trả lời đầy đủ. */
export function thongBao(kq) {
  switch (kq.trang_thai) {
    case 'xong': return kq.text;
    case 'chuyen_nguoi': return `Cần người xử lý. Lý do: ${kq.ly_do} Việc cần làm: ${kq.can_nguoi_lam}`;
    case 'khong_tien_trien': return 'Trợ lý lặp lại cùng một bước mà không có kết quả mới nên đã dừng. Hãy hỏi theo cách khác.';
    case 'chua_dat': return `Công việc chưa được xác nhận hoàn thành:\n${kq.thieu.map(t => `- ${t}`).join('\n')}`;
    case 'bi_cat': return `${kq.text}\n\n(Câu trả lời bị cắt vì quá dài. Hãy hỏi hẹp hơn.)`.trim();
    case 'tu_choi': return 'Trợ lý không thể trả lời yêu cầu này. Hãy hỏi theo cách khác.';
    case 'vuot_gioi_han': return 'Câu hỏi cần quá nhiều bước xử lý. Hãy hỏi cụ thể hơn.';
    case 'loi_api': return 'Trợ lý đang bận hoặc gặp lỗi. Hãy thử lại sau.';
    default: return 'Trợ lý chưa trả lời được. Hãy thử lại.';
  }
}
