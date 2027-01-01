# Đo chất lượng agent

Ba phép đo: chọn đúng tool (một lần mỗi câu), làm đúng nhiệm vụ (nhiều lần, pass@k và pass^k), và một agent so với nhiều phiên song song.

## 1. Chọn đúng tool

Cho model đọc từng câu hỏi trong [`cau-hoi.json`](cau-hoi.json), xem lượt trả lời đầu tiên chọn tool nào, rồi so với nhãn ghi sẵn. Tool không được chạy.

| Nhãn | Số câu | Khi nào đúng |
|---|---|---|
| `search_lessons` | 9 | Tìm bài, hoặc phải tra mã bài trước |
| `update_lesson` | 5 | Sửa tóm tắt, đã có mã và nội dung mới |
| `delete_lesson` | 4 | Xóa bài, đã có mã |
| `khong_goi` | 6 | Chào hỏi, ngoài phạm vi, hoặc thiếu thông tin cần hỏi lại |

- **Cách tính:** số câu chọn đúng / tổng số câu. Gọi nhiều tool khác nhau trong một lượt tính là sai.
- **Định nghĩa tool:** lấy trực tiếp từ MCP server trong `../mcp-server`.
- **Kết quả:** mỗi lần chạy lưu một báo cáo `.md` và dữ liệu từng câu `.jsonl` trong `ket-qua/`.

## 2. Làm đúng nhiệm vụ, chạy nhiều lần

Model có thể trả lời khác nhau mỗi lần, nên mỗi nhiệm vụ trong [`nhiem-vu.json`](nhiem-vu.json) được chạy nhiều lần. Mỗi lần dùng server và kho dữ liệu mới.

| Chỉ số | Nghĩa là | Cho biết |
|---|---|---|
| pass@k | Ít nhất 1 trong k lần đạt | Agent có khả năng làm được không |
| pass^k | Cả k lần đều đạt | Agent có ổn định không |

Tính từ c lần đạt trong n lần chạy: pass@k = 1 − C(n−c, k)/C(n, k); pass^k = C(c, k)/C(n, k). Con số chung là trung bình các nhiệm vụ.

Bộ chấm ([`cham-nhiem-vu.js`](cham-nhiem-vu.js)) là code, không nhờ model chấm:

- So kho dữ liệu trước và sau khi chạy: đúng bài được sửa, không có gì khác bị đổi.
- Xem tool nào đã được gọi.
- So câu trả lời với tên bài, số bài tính trực tiếp từ kho, hoặc với mẫu chữ cho trước.

Lỗi API làm dừng cả lượt đo, không bị tính thành agent làm sai.

## 3. Phân loại lỗi từ lần chạy thật

`npm run phan-loai` đọc trace trong `chatbot/logs`, `agent-loop/logs`, `mcp-server/logs` và `ket-qua/`, bỏ qua trace từ model giả, rồi xếp lỗi theo nhóm vào [`ket-qua/phan-loai-loi.md`](ket-qua/phan-loai-loi.md). Mỗi lỗi có link tới đúng dòng trace.

## 4. Một agent so với nhiều phiên song song

`npm run so-sanh` hỏi 6 câu dạng "bài nào nhắc đích danh cụm chữ ...", mỗi câu 3 lần cho mỗi cách. Hai cách dùng cùng model, tool và cách kiểm tra; chỉ khác một phiên đọc hết hay 3 phiên đọc chéo rồi đối chiếu.

- **Chất lượng:** F1 và số lần đúng trọn vẹn. Đáp án tính bằng code từ nội dung bài.
- **Chi phí:** token đầu vào, token trả lời (gồm cả bước đối chiếu), thời gian.

Báo cáo ghi đúng những gì đo được, kể cả khi nhiều phiên không tốt hơn. Kho hiện chỉ có 20 bài ngắn, một agent đọc hết được dễ dàng, nên có thể không thấy khác biệt.

## Chạy

    npm install
    npm test                                # không cần API key
    npm start                               # đo 1: chọn đúng tool, cần ANTHROPIC_API_KEY
    npm run nhieu-lan                       # đo 2: 10 nhiệm vụ x 5 lần, k = 3
    npm run nhieu-lan -- --lan 10 --k 5
    npm run so-sanh                         # đo 4: một agent so với 3 phiên song song
    npm run phan-loai                       # gom lỗi từ các lần chạy thật

Kết quả lưu trong `ket-qua/`.
