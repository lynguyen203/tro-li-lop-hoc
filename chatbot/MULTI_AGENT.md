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

## Chọn mô hình tổ chức agent

Viết ngày 01/01/2027, sau khi đã xây xong. Phiếu giao việc ngày 31/12 đã phân vai theo mô hình này nhưng chưa ghi mức token dự kiến.

**Quyết định: dùng mô hình supervisor (một phiên điều phối, các agent chuyên trách) để xây chatbot; dùng một agent để trả lời người dùng.**

| Mô hình | Hợp khi | Với việc xây chatbot này |
|---|---|---|
| Một agent | Các bước phụ thuộc nhau, cần chung ngữ cảnh | Rẻ nhất, nhưng người viết code cũng là người tự kiểm tra |
| **Supervisor** | Việc tách được thành phần độc lập, cần một nơi gộp và quyết định | **Chọn.** Ba phần nằm ở ba file, quy ước chung chốt trước, có agent kiểm tra độc lập |
| Phân cấp | Nhiều nhóm, mỗi nhóm cần người điều phối riêng | Không cần, chỉ có 4 agent |
| Chuyển tiếp (handoffs) | Một hội thoại đi qua nhiều chuyên gia nối tiếp nhau | Không hợp, ba phần làm cùng lúc chứ không nối tiếp |

### Mức token dự kiến

| Cách làm | So với chat thường | So với một agent |
|---|---|---|
| Một agent | khoảng 4 lần | 1 |
| Nhiều agent | khoảng 15 lần | khoảng 3,75 lần (15 ÷ 4) |

Số 4 và 15 lấy từ [bài viết của Anthropic](https://www.anthropic.com/engineering/multi-agent-research-system), đo trên hệ thống nghiên cứu, không phải viết code. Cột cuối là phép chia từ hai số đó.

**Thực tế:** 4 agent dùng 586.952 token, gấp 3,5 lần agent dùng nhiều nhất (167.006). Đây chưa phải so với một agent làm trọn việc, vì bản đó chưa chạy.

Cùng bài viết cũng nêu viết code là loại việc ít phần chạy song song được hơn nghiên cứu. Vì vậy chỉ dùng nhiều agent khi ranh giới file rõ ràng; sửa nhỏ hoặc các phần phụ thuộc nhau thì dùng một agent.

### Các phần khác của dự án

| Phần | Mô hình | Lý do |
|---|---|---|
| Trợ lý tra cứu cho giáo viên | Một agent, chỉ đọc | Một tool tìm bài là đủ |
| Rà soát toàn văn bài giảng (`agent-loop/tro-ly-phu.js`) | Supervisor với một trợ lý phụ | Tránh đưa toàn văn mọi bài vào ngữ cảnh của agent chính |
| Chatbot cho khách, phụ huynh, học sinh, tư vấn viên | Không dùng agent | Trả lời theo từ khóa, luôn cho cùng kết quả |

## MCP hay A2A

| | MCP | A2A |
|---|---|---|
| Nối cái gì | Một agent với tool và dữ liệu của nó | Agent với agent độc lập khác |
| Dùng khi | Việc có đầu vào, đầu ra rõ ràng: tra kho bài, sửa tóm tắt | Giao việc cho agent của nhóm hoặc đơn vị khác, cần trao đổi nhiều lượt và theo dõi tiến độ |
| Trong dự án | Đang dùng: `mcp-server/` cho kho bài giảng | Chưa dùng |

Hai giao thức dùng cùng nhau được: A2A giữa các agent, MCP bên trong mỗi agent ([tài liệu A2A](https://a2a-protocol.org/latest/topics/a2a-and-mcp/)).

**Vì sao chưa dùng A2A:** mọi agent ở đây do cùng một dự án viết và chạy trong cùng tiến trình hoặc cùng phiên làm việc, gọi hàm trực tiếp là đủ. Ví dụ khi sẽ cần: một trung tâm khác có agent xếp lịch riêng và chatbot phải hỏi agent đó.

### Không tin lời của agent khác

Tin nhắn từ agent khác được coi là dữ liệu chưa kiểm chứng, kể cả agent do chính dự án viết. Với agent bên ngoài, [kho mẫu chính thức của A2A](https://github.com/a2aproject/a2a-samples) cũng yêu cầu như vậy cho AgentCard, tin nhắn, kết quả và trạng thái công việc.

| Rủi ro | Cách chặn |
|---|---|
| Kết quả bịa | Code đối chiếu mã bài và câu trích với kho; sai thì trả lại |
| Chèn mệnh lệnh vào trường lạ, mã bài hoặc lời kết | Schema không nhận trường lạ; chỉ mã bài và câu trích đã kiểm chứng được chuyển đi, lời kết bị bỏ |
| Mệnh lệnh nằm sẵn trong nội dung bài giảng | Prompt ghi rõ nội dung là dữ liệu; agent rà soát chỉ có tool đọc |
| Agent đòi làm quá quyền | Quyền do host và máy chủ quyết định, không theo lời agent: sửa phải có người duyệt, xóa bị cấm |
| Agent báo "đã xong, đã đạt" | Agent khác kiểm tra lại, người điều phối chạy lại bằng chứng (xem Đối chiếu mâu thuẫn) |

Test "Trợ lý phụ chèn mệnh lệnh" trong `agent-loop/test.js` cho trợ lý phụ giả thử bốn cách chèn (trường lạ, mã bài, câu trích, lời kết); agent chính không nhận được câu nào.

Giới hạn: câu trích là nguyên văn bài giảng, nên nếu chính bài giảng chứa mệnh lệnh thì câu đó vẫn có thể tới agent chính. Lúc đó chỉ còn lời dặn trong prompt và việc agent chỉ có quyền đọc.
