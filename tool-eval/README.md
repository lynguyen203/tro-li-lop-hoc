# Đo tỉ lệ model chọn đúng tool

Cho model đọc từng câu hỏi trong [`cau-hoi.json`](cau-hoi.json), xem lượt trả lời đầu tiên chọn tool nào, rồi so với nhãn ghi sẵn. Tool không được chạy.

| Nhãn | Số câu | Khi nào đúng |
|---|---|---|
| `search_lessons` | 9 | Tìm bài, hoặc phải tra mã bài trước |
| `update_lesson` | 5 | Sửa tóm tắt, đã có mã và nội dung mới |
| `delete_lesson` | 4 | Xóa bài, đã có mã |
| `khong_goi` | 6 | Chào hỏi, ngoài phạm vi, hoặc thiếu thông tin cần hỏi lại |

- **Cách tính:** số câu chọn đúng / tổng số câu. Gọi nhiều tool khác nhau trong một lượt tính là sai.
- **Định nghĩa tool:** lấy trực tiếp từ MCP server trong `../mcp-permissions`.
- **Kết quả:** mỗi lần chạy lưu một báo cáo `.md` và dữ liệu từng câu `.jsonl` trong `ket-qua/`.

## Chạy

    npm install
    npm test       # thử phần chấm điểm, không cần API key
    npm start      # đo với model thật, cần ANTHROPIC_API_KEY
