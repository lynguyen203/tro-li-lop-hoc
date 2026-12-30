// Luật luôn phải theo khi quản lý kho bài giảng. Kiểm tra bằng code qua hook của vòng lặp, không dựa vào lời dặn trong prompt.
//   L1 (trước tool)   Mã bài đem sửa, xóa phải do người dùng nêu hoặc có trong kết quả tra cứu. Không đoán mã.
//   L2 (cổng)         Sửa xong phải tra lại và thấy tóm tắt mới trong kho thì mới được báo xong.
//   L3 (cổng)         Lệnh sửa, xóa không thành công thì câu trả lời phải nói rõ là chưa làm được.
//   L4 (cổng)         Mã bài nêu trong câu trả lời phải có trong kết quả tra cứu hoặc câu hỏi.
const TOOL_GHI = ['update_lesson', 'delete_lesson'];
const maBai = s => String(s).match(/(?<![\p{L}\d_])l\d+(?![\p{L}\d_])/gu) ?? [];

/** Tạo bộ hook mới cho mỗi yêu cầu. cau: câu của người dùng. */
export function luatBatBuoc(cau) {
  const biet = new Set(maBai(cau)), choKiem = new Map(), hong = new Map();
  return {
    truocTool: ({ name, input }) => TOOL_GHI.includes(name) && !biet.has(input?.id)
      ? `L1: mã '${input?.id}' chưa có trong câu hỏi hay kết quả tra cứu. Gọi search_lessons để lấy mã đúng rồi thử lại.` : null,

    sauTool: ({ name, input }, kq) => {
      if (TOOL_GHI.includes(name)) {
        const khoa = `${name} ${input.id}`;
        if (kq.is_error) { hong.set(khoa, input.id); return; }
        hong.delete(khoa);
        if (name === 'update_lesson') choKiem.set(input.id, input.summary);
      } else if (name === 'search_lessons' && !kq.is_error) for (const l of JSON.parse(kq.content).lessons) {
        biet.add(l.id);
        if (choKiem.get(l.id) === l.summary) choKiem.delete(l.id);
      }
    },

    truocKhiXong: text => {
      const thieu = [...choKiem.keys()].map(id => `L2: chưa kiểm tra lại bài ${id} sau khi sửa. Gọi search_lessons với query là một đoạn của tóm tắt mới.`);
      if (hong.size && !/(?<!\p{L})(không|chưa|từ chối)(?!\p{L})/iu.test(text.normalize('NFC')))
        thieu.push(`L3: lệnh ${[...hong.keys()].join(', ')} không thành công. Câu trả lời phải nói rõ là chưa thực hiện được.`);
      const la = [...new Set(maBai(text))].filter(m => !biet.has(m));
      if (la.length) thieu.push(`L4: mã ${la.join(', ')} không có trong kết quả tra cứu. Tra lại hoặc bỏ khỏi câu trả lời.`);
      return thieu;
    }
  };
}
