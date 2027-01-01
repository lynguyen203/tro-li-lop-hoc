# Xây chatbot nhiều đối tượng bằng nhiều agent

Chatbot trên website phục vụ 5 vai: Phụ huynh, Học sinh, Tư vấn viên, Anonymous (khách) và Giáo viên. Ngày 31/12/2026, phần này được xây bằng 4 agent của Claude: 3 agent làm song song, 1 agent kiểm tra độc lập, 1 phiên điều phối giao việc, gộp code và quyết định khi có mâu thuẫn.

Nhiều agent được dùng lúc **xây**. Khi chạy, chatbot là một bộ trả lời theo từ khóa, riêng vai Giáo viên dùng trợ lý tra cứu có sẵn.

## Phiên song song

Mỗi agent có hội thoại riêng, thư mục thử riêng và **sở hữu đúng một file**, nên không ghi đè lên nhau.

| Agent | File được sửa | Thời gian chạy |
|---|---|---|
| 1. Máy chủ | `apps-script/Code.gs` | 2 phút 20 giây |
| 2. Bộ trả lời | `bot.js` (khối `const BOT`, điều phối chép vào trang) | 8 phút 21 giây |
| 3. Giao diện | `docs/index.html`, trừ khối `const BOT` | 5 phút 59 giây |

Tổng thời gian chạy là 16 phút 40 giây, trong khi từ lúc dựng khung (commit `58358a8`, 10:21:38) tới lúc gộp xong (commit `aad266e`, 10:36:10) chỉ 14 phút 32 giây.

Ban đầu định cho mỗi agent một git worktree, nhưng phiên làm việc không cho phép, nên chuyển sang chia theo file.

## Phiếu giao việc

Chung cho mọi agent: chỉ sửa file mình sở hữu; không chạy lệnh git làm đổi repo; không thêm thư viện; không bịa thông tin về lớp học; chỗ không rõ thì chọn cách an toàn hơn và ghi vào báo cáo.

| | 1. Máy chủ | 2. Bộ trả lời | 3. Giao diện | 4. Kiểm tra độc lập |
|---|---|---|---|---|
| Phạm vi | `Code.gs` | `bot.js` | `index.html`, trừ khối BOT | Code đã gộp, chỉ đọc |
| Không được sửa | File khác, các hàm của trợ lý giáo viên | Mọi file trong repo | Khối BOT, luồng trợ lý giáo viên | Mọi code |
| Công cụ | Đọc, sửa file, Bash | Đọc, sửa file, Bash | Thêm Chrome không giao diện | Không được đọc báo cáo của agent khác |
| Kết quả phải nộp | Báo cáo tối đa 400 chữ: việc đã làm, lệnh đã chạy và kết quả thật, chỗ chưa rõ, rủi ro | Như agent 1 | Như agent 1 | Danh sách lỗi kèm cách tái hiện |
| Ngân sách | 40 lượt công cụ | 40 lượt | 60 lượt | Không ghi trong phiếu |
| Đã dùng | 4 lượt | 8 lượt | 16 lượt | 17 lượt |

Trước khi giao việc, cả nhóm có chung một quy ước: tên vai, bảng dữ liệu, API và dạng trả về của bộ trả lời. Nhờ vậy ba phần viết riêng vẫn ghép được.

## Đối chiếu mâu thuẫn

| Mâu thuẫn | Bằng chứng | Quyết định |
|---|---|---|
| Agent 2 báo đạt mọi bài thử của mình. Agent 4 nói còn lỗi: nhiều câu hỏi tiến độ không được hỏi mã, có câu trả lời sai | Agent 4 đưa câu hỏi và kết quả thật, chạy lại thấy đúng | Theo agent 4, giao agent 2 sửa |
| Mã phụ huynh: agent 1 giữ chữ có dấu, agent 2 bỏ dấu | Theo cách của agent 2, tra `PH_01` ra cả học viên có mã `PHĐ01` | Theo agent 1, vì không khớp nhầm người |
| Agent 2 thêm tham số `hocPhiMo`, agent 3 không truyền | Mục Học phí mở thì website đã trả lời được, không cần hỏi lại quản trị viên | Theo agent 2 |
| Học viên không có bài trong lộ trình: quy ước không nói rõ | Agent 1 và 2 độc lập chọn cùng một câu, khớp trang quản trị | Giữ |
| Gộp code xong, bài thử "xóa câu đã dạy" báo sai | Bài thử không điền ô từ khóa bắt buộc | Lỗi của bài thử, sửa bài thử |

Đo lại ngày 01/01/2027 trên bản trước và sau khi sửa theo agent 4:

| | Trước khi sửa | Sau khi sửa |
|---|---|---|
| Bài thử của chính agent 2 (14 nhóm) | Đạt hết | Đạt hết |
| Bộ 132 ca viết sau phản biện của agent 4 | 72 lỗi | 0 lỗi |
| Tra `PH_01` ra học viên có mã `PHĐ01` | Có | Không |

Bộ 132 ca do agent 2 viết sau khi nhận danh sách lỗi, nên con số này cho thấy lỗi đã được sửa, không phải tỉ lệ đúng trên câu hỏi thực tế.

## Chất lượng và chi phí

| Agent | Token công cụ báo |
|---|---|
| 1. Máy chủ | 94.823 |
| 2. Bộ trả lời | 167.006 |
| 3. Giao diện | 159.643 |
| 4. Kiểm tra độc lập | 165.480 |
| **Cộng** | **586.952** |

Chưa gồm phiên điều phối và lượt agent 2 sửa lỗi (công cụ báo 207.901, không rõ có cộng cả lượt đầu hay không).

- **Đã thấy:** thêm agent kiểm tra độc lập, tốn 165.480 token, giúp phát hiện những lỗi mà agent viết code báo là đạt.
- **Chưa có:** chưa cho một agent làm lại toàn bộ việc này để so sánh, nên chưa kết luận được nhiều agent tốt hơn một agent bao nhiêu.
