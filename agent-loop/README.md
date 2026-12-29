# A01: Vòng lặp agent có giới hạn

[`vong-lap.js`](vong-lap.js) gọi model, chạy tool, lặp lại cho tới khi có câu trả lời hoặc chạm giới hạn. Tool dùng lại `search_lessons` trong `../chatbot`.

## Giới hạn

| Giới hạn | Mặc định |
|---|---|
| Số lần gọi model | 8 |
| Số lệnh tool | 12 |
| Tổng token model sinh ra | 20.000 |
| Tổng thời gian | 90 giây |

Token được kiểm tra trước mỗi lần gọi, nên lần gọi cuối có thể vượt mức này tối đa bằng `max_tokens` của nó.

## Xử lý từng stop_reason

| stop_reason | Xử lý |
|---|---|
| `end_turn` | Trả lời. Nếu rỗng thì nhắc một lần |
| `tool_use` | Chạy tool, trả mọi kết quả trong một tin nhắn, lặp tiếp |
| `stop_sequence` | Trả lời, ghi chuỗi đã gặp |
| `pause_turn` | Gửi lại nguyên văn để model làm tiếp |
| `max_tokens` | Bỏ phản hồi bị cắt, tăng `max_tokens` rồi gọi lại; tới trần thì báo bị cắt |
| `model_context_window_exceeded` | Dừng, báo bị cắt |
| `refusal` | Dừng, bỏ phần chữ đã sinh, ghi nhóm lý do |
| `schema_enforcement_failed` | Bỏ phản hồi, không chạy tool, thử lại một lần |
| Giá trị khác | Dừng an toàn, không chạy tool |

`test.js` đối chiếu danh sách này với kiểu `StopReason` của SDK đang cài.

## Chạy

    npm install
    npm test       # không cần API key
    npm start      # model thật, cần ANTHROPIC_API_KEY

Trace nằm trong `logs/`.
