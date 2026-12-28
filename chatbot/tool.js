// T01: định nghĩa tool, kiểm tra input theo schema, hàm tra kho bài giảng (chỉ đọc).
import Ajv from 'ajv';

export const TOOL = {
  name: 'search_lessons',
  description:
    'Tìm bài giảng nhạc lý trong kho bài giảng của website lớp học piano. ' +
    'Dùng khi người dùng hỏi kho có bài nào, hoặc muốn lọc bài theo từ khóa, trình độ, chủ đề, độ khó. ' +
    'Trả về số bài tìm được và danh sách: mã, tên bài, trình độ, chủ đề, độ khó, giai đoạn, tóm tắt. ' +
    'Không trả về nội dung đầy đủ của bài. ' +
    'Không dùng để tìm sheet nhạc, đăng ký học, lịch học, học phí hay thông tin học viên. ' +
    'Cần ít nhất một điều kiện; các điều kiện được áp dụng đồng thời.',
  input_schema: {
    type: 'object',
    properties: {
      query: { type: 'string', minLength: 1, maxLength: 100,
        description: 'Từ khóa ngắn, tìm trong tên bài, tóm tắt, nội dung và chủ đề. Không phân biệt hoa thường và dấu. Ví dụ: hợp âm.' },
      level: { type: 'string', enum: ['Cơ bản', 'Trung cấp', 'Nâng cao'],
        description: 'Trình độ của bài: Cơ bản, Trung cấp hoặc Nâng cao.' },
      topic: { type: 'string', minLength: 1,
        description: 'Tên chủ đề đúng như trên website, ví dụ Nhịp.' },
      difficulty: { type: 'integer', minimum: 1, maximum: 5,
        description: 'Độ khó, số nguyên từ 1 đến 5.' }
    },
    additionalProperties: false
  }
};

export class ToolError extends Error {} // lỗi có lý do để model đọc và sửa

const check = new Ajv({ allErrors: true }).compile(TOOL.input_schema);

export function validate(input) {
  if (check(input)) return;
  const ly_do = check.errors.map(e => {
    const k = e.instancePath.slice(1), p = TOOL.input_schema.properties;
    if (e.keyword === 'additionalProperties')
      return `Không có tham số '${e.params.additionalProperty}'. Tham số hợp lệ: ${Object.keys(p).join(', ')}.`;
    return k ? `${k} = ${JSON.stringify(input[k])} không hợp lệ. Yêu cầu: ${p[k].description}` : `Input ${e.message}.`;
  });
  throw new ToolError(`Input sai schema. ${[...new Set(ly_do)].join(' ')} Sửa tham số rồi gọi lại.`);
}

// Cùng cách chuẩn hóa và lọc với ô tìm kiếm của mục "Kho bài giảng" trên website.
const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');

export function searchLessons(kho, { query, level, topic, difficulty }) {
  if (query === undefined && !level && !topic && difficulty === undefined)
    throw new ToolError('Chưa có điều kiện tìm. Gọi lại với ít nhất một trong: query, level, topic, difficulty.');
  const topics = [...new Set(kho.lessons.map(l => l.topic))];
  if (topic && !topics.includes(topic))
    throw new ToolError(`Kho không có chủ đề '${topic}'. Chủ đề hiện có: ${topics.join(', ')}. ` +
      'Gọi lại với một chủ đề trong danh sách, hoặc bỏ topic và dùng query.');
  const st = id => kho.stages.find(s => s.id === id), so = l => +(st(l.stage)?.order ?? 99);
  const kq = kho.lessons
    .filter(l => (!level || l.level === level) && (!topic || l.topic === topic) &&
      (difficulty === undefined || +l.difficulty === difficulty) &&
      norm([l.title, l.summary, l.content, l.topic].join(' ')).includes(norm(query ?? '')))
    .sort((a, b) => so(a) - so(b) || a.order - b.order);
  return { total: kq.length, lessons: kq.map(l => ({ id: l.id, title: l.title, level: l.level, topic: l.topic,
    difficulty: +l.difficulty, stage: st(l.stage)?.title ?? '', summary: l.summary })) };
}
