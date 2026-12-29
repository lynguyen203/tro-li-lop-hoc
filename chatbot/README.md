# Chatbot kho bài giảng: T01 Tool schemas

Model đề xuất tool và tham số, host kiểm tra rồi mới chạy. Tool `search_lessons` chỉ đọc kho bài giảng của website trong `docs/index.html`.

| File | Việc |
|---|---|
| `tool.js` | Định nghĩa tool, kiểm tra input theo schema, hàm tìm bài |
| `host.js` | Vòng lặp với model, trả `is_error`, ghi log |
| `kho.js` | Đọc kho bài giảng |
| `test.js` | Thử phần host, không cần API key |
| `logs/` | Log chạy với model thật |

    npm install
    npm test
    npm start      # cần biến môi trường ANTHROPIC_API_KEY

# Site chatbot
<img width="1200" height="850" alt="image" src="https://github.com/user-attachments/assets/5f2d7630-fbc1-4e3e-a003-3f32f76c632d" />

