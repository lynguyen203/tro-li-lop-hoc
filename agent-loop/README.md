# Agent: vòng lặp có giới hạn, chạy tiếp được

## Vòng lặp

[`vong-lap.js`](vong-lap.js) gọi model, chạy tool, lặp lại cho tới khi có câu trả lời hoặc chạm giới hạn. Tool dùng lại `search_lessons` trong `../chatbot`.

### Giới hạn

| Giới hạn | Mặc định |
|---|---|
| Số lần gọi model | 8 |
| Số lệnh tool | 12 |
| Tổng token model sinh ra | 20.000 |
| Tổng thời gian | 90 giây |

Token được kiểm tra trước mỗi lần gọi, nên lần gọi cuối có thể vượt mức này tối đa bằng `max_tokens` của nó.

### Xử lý từng stop_reason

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

`chatbot` và `mcp-server` dùng chung vòng lặp này.

### Hook và cổng hoàn thành

`chayAgent` nhận `hooks` để ép luật bằng code: `truocTool` chặn tool, `sauTool` ghi nhận kết quả, `truocKhiXong` là cổng hoàn thành. Còn thiếu việc thì model phải làm tiếp, tối đa 2 lần, rồi kết thúc là `chua_dat`. Ví dụ dùng: [`../mcp-server/luat-bat-buoc.js`](../mcp-server/luat-bat-buoc.js).

## Lưu kế hoạch và tiến độ

[`agent.js`](agent.js) chia mục tiêu thành các bước và ghi tiến độ ra file ([`trang-thai.js`](trang-thai.js)). Bị tắt giữa chừng thì tiến trình mới đọc file rồi làm tiếp.

1. Model lập kế hoạch qua tool `luu_ke_hoach`; kế hoạch được ghi ra file ngay.
2. Trước mỗi bước ghi `dang_lam`, xong thì ghi `xong` kèm kết quả.
3. Mỗi bước bắt đầu bằng ngữ cảnh trống. Tin nhắn đầu tiên dựng từ file: mục tiêu, kế hoạch, tiến độ, kết quả đã có.
4. Khi chạy tiếp, bước `xong` được bỏ qua, bước `dang_lam` được làm lại. Làm lại an toàn vì tool chỉ đọc.
5. Một bước thử tối đa 3 lần rồi đánh dấu `loi` kèm lý do.

Mỗi lúc chỉ chạy một tiến trình trên cùng một file trạng thái.

## Trợ lý phụ

[`tro-ly-phu.js`](tro-ly-phu.js): agent chính giao việc đọc toàn văn bài giảng cho trợ lý phụ qua tool `ra_soat_noi_dung`.

- **Cách ly:** trợ lý phụ có hội thoại riêng, tự đọc toàn văn. Agent chính chỉ nhận mã bài, tên bài và câu trích ngắn.
- **Kiểm chứng bằng code:** phải đọc đủ mọi bài được giao, mã bài phải đúng, câu trích phải có nguyên văn trong bài. Sai thì trả lại; không sửa được thì agent chính nhận lỗi, không nhận kết quả.
- **Giới hạn:** code không kiểm tra được trợ lý phụ có bỏ sót bài phù hợp hay không.

## Chạy

    npm install
    npm test                        # không cần API key

    npm start                       # vòng lặp với model thật, cần ANTHROPIC_API_KEY
    npm run moi -- --tat-o 2        # việc nhiều bước, tự tắt giữa bước 2
    npm run tiep                    # tiến trình mới, làm tiếp tới hết
    npm run tro-ly-phu              # giao việc cho trợ lý phụ

Trace nằm trong `logs/`, kết quả việc nhiều bước trong `ket-qua.md`.
