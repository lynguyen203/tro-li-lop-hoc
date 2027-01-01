# Chatbot kho bài giảng: T01 Tool schemas

Model đề xuất tool và tham số, host kiểm tra rồi mới chạy. Tool `search_lessons` chỉ đọc kho bài giảng của website trong `docs/index.html`.

| File | Việc |
|---|---|
| `tool.js` | Định nghĩa tool, kiểm tra input theo schema, hàm tìm bài |
| `host.js` | Kiểm tra và chạy tool, trả `is_error`, ghi log. Vòng lặp với model dùng chung `../agent-loop` |
| `kho.js` | Đọc kho bài giảng |
| `test.js` | Thử phần host, không cần API key |
| `logs/` | Log chạy với model thật (hai log ngày 28/12/2026 là của bản trước khi gộp vòng lặp) |

    npm install
    npm test
    npm start      # cần biến môi trường ANTHROPIC_API_KEY
    npm start -- --phien 3 "câu hỏi"     # đọc toàn văn bài giảng bằng 3 phiên song song

# Site chatbot
<img width="1200" height="850" alt="image" src="https://github.com/user-attachments/assets/5f2d7630-fbc1-4e3e-a003-3f32f76c632d" />

