// A01: vòng lặp agent có giới hạn, xử lý mọi stop_reason của Messages API.

/** Mỗi giới hạn đều chặn cứng; chạm giới hạn nào thì dừng và báo đúng giới hạn đó. */
export const GIOI_HAN = {
  soBuoc: 8,            // số lần gọi model, tính cả các lần gọi lại
  soTool: 12,           // tổng số lệnh tool được chạy
  tongTokenRa: 20000,   // tổng token model sinh ra
  thoiGianMs: 90000,    // tổng thời gian
  maxTokens: 2048,      // max_tokens ban đầu của mỗi lần gọi
  maxTokensTran: 8192,  // trần khi phải tăng max_tokens
  thuLaiSchema: 1,      // số lần gọi lại khi output sai schema
  thuLaiCong: 2,        // số lần cổng hoàn thành cho model làm bổ sung
  thuLaiRong: 1         // số lần nhắc tiếp khi model kết thúc mà không có chữ
};

/** Các stop_reason được xử lý. test.js đối chiếu danh sách này với SDK. */
export const STOP_REASONS = ['end_turn', 'max_tokens', 'stop_sequence', 'tool_use', 'pause_turn', 'refusal',
  'model_context_window_exceeded', 'schema_enforcement_failed'];

const chu = r => r.content.filter(b => b.type === 'text').map(b => b.text).join('').trim();

/**
 * goiTool(block) -> tool_result. log(event, data) ghi trace.
 * Trả { trang_thai, stop_reason, text, ... }. trang_thai:
 *   xong | chua_dat | bi_cat | tu_choi | sai_schema | rong | vuot_gioi_han | khong_ro | loi_api
 *
 * hooks: luật bắt buộc, chạy bằng code nên model không bỏ qua được. Hook bị lỗi thì coi như không đạt.
 *   truocTool(block) -> lý do chặn, hoặc null để cho chạy
 *   sauTool(block, tool_result)
 *   truocKhiXong(text) -> danh sách việc còn thiếu; rỗng thì mới được kết thúc với trạng thái xong
 */
export async function chayAgent({ client, model, system, tools, cau, goiTool, log = () => {}, gioiHan = {}, stopSequences, hooks = {} }) {
  const G = { ...GIOI_HAN, ...gioiHan }, messages = [{ role: 'user', content: cau }];
  const het = AbortSignal.timeout(G.thoiGianMs);
  const dem = { buoc: 0, tool: 0, token_ra: 0 };
  let hookHong = false, maxTokens = G.maxTokens, lanSchema = 0, lanRong = 0, lanCong = 0;
  const ket = (trang_thai, stop_reason, text = '', them = {}) => {
    const kq = { trang_thai, stop_reason, text, ...them, ...dem };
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

  log('bat_dau', { cau, gioi_han: G });
  while (true) {
    // Kiểm tra giới hạn TRƯỚC mỗi lần gọi model
    if (het.aborted) return vuot('thoiGianMs');
    if (dem.buoc >= G.soBuoc) return vuot('soBuoc');
    if (dem.token_ra >= G.tongTokenRa) return vuot('tongTokenRa');
    dem.buoc++;

    let r;
    try {
      r = await client.messages.create({ model, max_tokens: maxTokens, system, tools, tool_choice: { type: 'auto' }, messages,
        ...(stopSequences && { stop_sequences: stopSequences }) }, { signal: het });
    } catch (e) {
      if (het.aborted) return vuot('thoiGianMs');
      return ket('loi_api', null, '', { loi: `${e.status ?? ''} ${e.error?.error?.type ?? e.name}`.trim() });
    }
    dem.token_ra += r.usage?.output_tokens ?? 0;
    log('model', { buoc: dem.buoc, message_id: r.id, model: r.model, max_tokens: maxTokens, stop_reason: r.stop_reason, token_vao: r.usage?.input_tokens, token_ra: r.usage?.output_tokens });

    switch (r.stop_reason) {
      case 'end_turn': {
        const text = chu(r);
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
        const kq = await cong(r, chu(r), { stop_sequence: r.stop_sequence });
        if (kq) return kq;
        break;
      }

      case 'tool_use': {
        const goi = r.content.filter(b => b.type === 'tool_use');
        if (dem.tool + goi.length > G.soTool) return vuot('soTool', r.stop_reason);
        messages.push({ role: 'assistant', content: r.content });
        const kq = await Promise.all(goi.map(async b => {
          log('tool_use', { id: b.id, name: b.name, input: b.input });
          let chan;
          try { chan = await hooks.truocTool?.(b); } catch (e) { chan = loiHook('truocTool', e); }
          if (chan) {
            const x = { type: 'tool_result', tool_use_id: b.id, content: `BỊ CHẶN (hook): ${chan}`, is_error: true };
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
        break;
      }

      case 'pause_turn': // API tạm dừng lượt dài: gửi lại nguyên văn, không thêm tin nhắn user
        messages.push({ role: 'assistant', content: r.content });
        break;

      case 'max_tokens': // bị cắt: bỏ phản hồi (có thể chứa tool_use dở dang), gọi lại với max_tokens cao hơn
        if (maxTokens >= G.maxTokensTran) return ket('bi_cat', r.stop_reason, chu(r));
        maxTokens = Math.min(maxTokens * 4, G.maxTokensTran);
        break;

      case 'model_context_window_exceeded': // hết cửa sổ ngữ cảnh: gọi lại cũng vô ích, không chạy tool
        return ket('bi_cat', r.stop_reason, chu(r));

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
    case 'chua_dat': return `Công việc chưa được xác nhận hoàn thành:\n${kq.thieu.map(t => `- ${t}`).join('\n')}`;
    case 'bi_cat': return `${kq.text}\n\n(Câu trả lời bị cắt vì quá dài. Hãy hỏi hẹp hơn.)`.trim();
    case 'tu_choi': return 'Trợ lý không thể trả lời yêu cầu này. Hãy hỏi theo cách khác.';
    case 'vuot_gioi_han': return 'Câu hỏi cần quá nhiều bước xử lý. Hãy hỏi cụ thể hơn.';
    case 'loi_api': return 'Trợ lý đang bận hoặc gặp lỗi. Hãy thử lại sau.';
    default: return 'Trợ lý chưa trả lời được. Hãy thử lại.';
  }
}
