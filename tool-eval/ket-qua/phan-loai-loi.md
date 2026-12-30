# Phân loại lỗi từ các lần chạy với model thật

Tạo tự động bằng `npm run phan-loai`. Không tính trace từ model giả.

- Số phiên chạy thật: 2, từ 2 file
- Phiên có ít nhất một lỗi: 1
- Trong đó vẫn hoàn thành: 1

## Các nhóm lỗi

| Nhóm | Thuộc về | Số lỗi | Trong phiên vẫn hoàn thành | Hướng xử lý |
|---|---|---|---|---|
| Tham số sai schema | Agent | 0 | 0 | Làm rõ mô tả tham số trong tool |
| Giá trị không có trong kho (chủ đề, mã bài) | Agent | 1 | 1 | Trả danh sách giá trị hợp lệ trong lỗi để model sửa |
| Chọn sai tool | Agent | 0 | 0 | Nêu rõ khi nào dùng, khi nào không dùng trong mô tả tool |
| Báo xong khi còn thiếu việc | Agent | 0 | 0 | Cổng hoàn thành bắt làm tiếp |
| Làm sai nhiệm vụ (bộ chấm đánh trượt) | Agent | 0 | 0 | Xem lý do từng lần, sửa prompt hoặc tool |
| Chạm giới hạn lượt, tool, token hoặc thời gian | Agent | 0 | 0 | Chia nhỏ việc hoặc chỉnh giới hạn |
| Câu trả lời bị cắt | Agent | 0 | 0 | Tăng max_tokens hoặc hỏi hẹp hơn |
| Model từ chối trả lời | Agent | 0 | 0 | Xem nhóm lý do trong trace |
| Bị từ chối quyền | Lớp bảo vệ | 0 | 0 | Không phải lỗi nếu đúng luật; lặp nhiều thì thu hẹp bộ tool |
| Bị hook chặn | Lớp bảo vệ | 0 | 0 | Không phải lỗi nếu đúng luật |
| Lỗi API hoặc hệ thống | Hạ tầng | 0 | 0 | Thử lại, kiểm tra mạng, credit, máy chủ |
| Chưa xếp được nhóm | Agent | 0 | 0 | Đọc trace và bổ sung nhóm mới |

## Từng lỗi

| Nhóm | Câu hỏi | Chi tiết | Trace |
|---|---|---|---|
| Giá trị không có trong kho (chủ đề, mã bài) | Lọc giúp mình các bài thuộc chủ đề "Hòa thanh". | Kho không có chủ đề 'Hòa thanh'. Chủ đề hiện có: Cao độ, Ký hiệu, Nhịp, Âm giai, Hợp âm, Hòa âm, Phân tích. Gọi lại với một chủ đề trong danh sách, hoặc bỏ topic và dùng query. | [dòng 3](../../chatbot/logs/20261228141923_tra_loi.jsonl#L3) |

## Nguồn

- [chatbot/logs/20261228141917_goi_dung.jsonl](../../chatbot/logs/20261228141917_goi_dung.jsonl): 1 phiên
- [chatbot/logs/20261228141923_tra_loi.jsonl](../../chatbot/logs/20261228141923_tra_loi.jsonl): 1 phiên
