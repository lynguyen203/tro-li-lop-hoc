# Agent: vòng lặp có giới hạn, chạy tiếp được

| File | Việc |
|---|---|
| `vong-lap.js` | Vòng lặp, giới hạn, lối thoát, hook |
| `ngu-canh.js` | Ngân sách ngữ cảnh |
| `ke-hoach.js` | Kiểu của kế hoạch, kiểm tra `done_when` |
| `agent.js` | Việc nhiều bước, file trạng thái, chạy tiếp |
| `tro-ly-phu.js` | Trợ lý phụ: một phiên, hoặc nhiều phiên song song có đối chiếu |
| `tri-nho.js` | Trí nhớ dài hạn |
| `chung.js` | Phần dùng chung: kiểm tra schema, đọc ghi file, che bí mật, trace |
| `chay.js` | Mọi lệnh chạy với model thật |
| `test.js` | Mọi test, dùng model giả |

## Vòng lặp

[`vong-lap.js`](vong-lap.js) gọi model, chạy tool, lặp lại cho tới khi có câu trả lời hoặc chạm giới hạn. Tool dùng lại `search_lessons` trong `../chatbot`.

### Các lối thoát

| Lối thoát | Trạng thái |
|---|---|
| Xong tự nhiên, qua cổng hoàn thành | `xong` |
| Hết số lượt, số tool, token hoặc thời gian | `vuot_gioi_han` |
| Cùng lệnh, cùng kết quả 3 lần | `khong_tien_trien` |
| Model chủ động nhờ người qua tool `chuyen_cho_nguoi` | `chuyen_nguoi` |
| Bị cắt, bị từ chối, lỗi API, giá trị lạ | Trạng thái riêng, xem bảng stop_reason |

Khi có `chuyenNguoi`, các lối thoát chưa xong việc (trừ lỗi API, bị cắt, bị từ chối) cũng tự chuyển cho người, kèm hồ sơ: yêu cầu, lý do, các tool đã gọi.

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

### Ngân sách ngữ cảnh

[`ngu-canh.js`](ngu-canh.js), mặc định 100.000 token đầu vào mỗi lần gọi:

| Mức đầy | Xử lý |
|---|---|
| Từ 50% | Dọn kết quả tool cũ, giữ 2 lượt gần nhất. Không tốn lần gọi model |
| Từ 75% | Tóm tắt hội thoại, giữ nguyên yêu cầu gốc và lượt tool gần nhất |

Phần đầu (tools + system) được chép một lần khi bắt đầu, giống hệt ở mọi lần gọi và có đánh dấu lưu đệm. Trace ghi mã băm `phan_dau`, số token đọc từ bộ nhớ đệm `doc_dem` và mức đang chiếm `dang_chiem`. API chỉ lưu đệm khi phần đầu đủ dài (512 token với Haiku 5.5).

### Hook và cổng hoàn thành

`chayAgent` nhận `hooks` để ép luật bằng code: `truocTool` chặn tool, `sauTool` ghi nhận kết quả, `truocKhiXong` là cổng hoàn thành. Còn thiếu việc thì model phải làm tiếp, tối đa 2 lần, rồi kết thúc là `chua_dat`. Ví dụ dùng: [`../mcp-server/luat-bat-buoc.js`](../mcp-server/luat-bat-buoc.js).

## Lưu kế hoạch và tiến độ

[`agent.js`](agent.js) chia mục tiêu thành các bước và ghi tiến độ ra file. Bị tắt giữa chừng thì tiến trình mới đọc file rồi làm tiếp.

1. Model lập kế hoạch qua tool `luu_ke_hoach`. Mỗi bước là dữ liệu có kiểu ([`ke-hoach.js`](ke-hoach.js)) và có `done_when` do code kiểm tra: đúng số bài, đủ tên bài, hoặc có đủ cụm chữ. Kế hoạch được ghi ra file ngay.
2. Trước mỗi bước ghi `dang_lam`, xong thì ghi `xong` kèm kết quả.
3. Mỗi bước bắt đầu bằng ngữ cảnh trống. Tin nhắn đầu tiên dựng từ file: mục tiêu, kế hoạch, tiến độ, kết quả đã có.
4. Khi chạy tiếp, bước `xong` được bỏ qua, bước `dang_lam` được làm lại. Bước có lệnh sửa thì dùng khóa chống lặp, xem dưới.
5. Bước không đạt `done_when`, chạm giới hạn, hoặc bị tắt giữa chừng 3 lần thì tính là hỏng. Agent lập lại phần chưa xong, giữ các bước đã xong, tối đa 2 lần; vẫn hỏng thì dừng và chuyển cho người.

Mỗi lúc chỉ chạy một tiến trình trên cùng một file trạng thái.

### Khóa chống lặp

Mỗi lệnh sửa có khóa `ma_chay:buoc:tool:id`, do code đặt, model không thấy.

1. Lưu ý định `dang_ghi` kèm khóa ra file **trước khi** gửi lệnh.
2. Máy chủ ([`../mcp-server/kho-mcp.js`](../mcp-server/kho-mcp.js)) ghi sổ các khóa đã làm. Gặp lại khóa cũ thì trả kết quả cũ, không sửa lần nữa; cùng khóa mà nội dung khác thì từ chối.
3. Lưu kết quả ngay sau khi có. Bị tắt giữa bước 1 và 3 thì phiên sau gửi lại đúng lệnh với đúng khóa.

Sổ khóa nằm trong bộ nhớ cùng với dữ liệu, nên tắt máy chủ thì cả hai cùng trở về ban đầu. Khi chuyển sang database, phải ghi sổ và dữ liệu trong cùng một giao dịch.

## Kiểm tra bằng code, tối đa 3 vòng sửa

Dự án không dùng model để chấm; mọi kiểm tra đều bằng code. Sai thì trả lại kèm lý do cụ thể.

| Nơi kiểm tra | Kiểm tra gì | Số vòng sửa tối đa |
|---|---|---|
| Kế hoạch (`ke-hoach.js`) | Schema, điều kiện `done_when` có thật trong kho | 3 |
| Kết quả từng bước (`agent.js`) | `done_when`; bước sửa thì đọc lại từ máy chủ | 2 |
| Trợ lý phụ (`tro-ly-phu.js`) | Đọc đủ bài, câu trích có nguyên văn | 3 |
| Luật bắt buộc (`../mcp-server/luat-bat-buoc.js`) | L1 đến L4, trong đó L2 là đọc lại sau khi sửa | 2 |

## Trí nhớ dài hạn

[`tri-nho.js`](tri-nho.js) cho chatbot dòng lệnh nhớ qua nhiều lần hỏi, bằng ba tool `doc_ghi_nho`, `luu_ghi_nho`, `xoa_ghi_nho`.

- **Theo người dùng:** mỗi người một file. Mã người dùng do code truyền vào, không phải tham số của tool.
- **Cập nhật, không nối thêm:** có 4 mục cố định, lưu lại cùng mục là thay giá trị cũ.
- **Nguồn và ngày:** mỗi mục có câu trích từ lời người dùng, ngày tạo, ngày cập nhật. Câu trích không có trong câu hỏi thì không lưu.
- **Không lưu thông tin đăng nhập:** code từ chối mật khẩu, mã khóa, token, chuỗi kết nối, số thẻ; trace cũng che các dạng này.

Giới hạn: `--nguoi` là tự khai, chưa có đăng nhập, nên chỉ dùng trên máy cá nhân. Trang trợ lý trên website chưa có trí nhớ. Việc nhận ra bí mật dựa trên mẫu chữ, một mật khẩu viết trơ trọi không kèm từ gợi ý có thể lọt.

    cd ../chatbot
    npm start -- --nguoi gv01 "Mình dạy lớp cơ bản, có bài nào về nhịp?"


## Trợ lý phụ

[`tro-ly-phu.js`](tro-ly-phu.js): agent chính giao việc đọc toàn văn bài giảng cho trợ lý phụ qua tool `ra_soat_noi_dung`.

- **Cách ly:** trợ lý phụ có hội thoại riêng, tự đọc toàn văn. Agent chính chỉ nhận mã bài, tên bài và câu trích ngắn.
- **Kiểm chứng bằng code:** phải đọc đủ mọi bài được giao, mã bài phải đúng, câu trích phải có nguyên văn trong bài. Sai thì trả lại; không sửa được sau 3 vòng thì agent chính nhận lỗi, không nhận kết quả.
- **Giới hạn:** với một phiên, code không kiểm tra được trợ lý phụ có bỏ sót bài phù hợp hay không.

### Nhiều phiên song song

Chatbot chạy với `--phien 2`, `3` hoặc `4` thì nhiều trợ lý phụ cùng đọc, mỗi bài có 2 phiên đọc độc lập.

- **Tách riêng:** mỗi phiên có hội thoại riêng, chỉ đọc được bài được giao, ghi kết quả vào file riêng `trang-thai/phien/<mã lần chạy>/<mã phiên>.json`. File đã có thì báo lỗi, không ghi đè.

| Số phiên | Chia việc |
|---|---|
| 2 | Cả hai cùng đọc hết |
| 3 | Chia 3 phần, mỗi phiên đọc 2 phần |
| 4 | Hai cặp, mỗi cặp đọc nửa kho |

### Phiếu giao việc

`taoPhieu` tạo phiếu cho từng phiên. Thiếu mục nào thì `loiPhieu` không cho chạy. Phiếu vừa là lời giao việc, vừa là giới hạn mà code áp dụng.

| Mục | Ví dụ với phiên đọc 20 bài |
|---|---|
| Phạm vi | Danh sách mã bài, và những việc không được làm |
| Tool | `doc_bai`, `nop_ket_qua` |
| Kết quả phải nộp | `[{ id, trich_dan }]`, đã đọc đủ bài, trích nguyên văn |
| Ngân sách | 10 lần gọi model, 26 lệnh tool, 8.000 token trả lời, 60 giây, 3 vòng sửa |

### Đối chiếu khi kết quả mâu thuẫn

Hai phiên kết luận khác nhau về một bài thì một phiên đối chiếu đọc lại bài đó cùng ý kiến hai bên. Mỗi kết luận phải kèm câu trích, code kiểm tra câu trích có thật trong bài. Không kết luận được thì bài vào danh sách `chua_ket_luan`, không tự chọn một bên.

Trace ghi sự kiện `quyet_dinh` cho từng bài: ý kiến mỗi phiên, kết luận, bằng chứng, lý do.

Giới hạn: hai phiên cùng bỏ sót một bài thì không có mâu thuẫn nên không phát hiện được. Code kiểm tra được câu trích có thật, không kiểm tra được câu đó có đủ sức chứng minh kết luận hay không.

    cd ../chatbot
    npm start -- --phien 3 "Bài nào có nhắc tới quãng 5?"

## Chạy

    npm install
    npm test                        # không cần API key

    npm start                       # vòng lặp với model thật, cần ANTHROPIC_API_KEY
    npm run moi -- --tat-o 2        # việc nhiều bước, tự tắt giữa bước 2
    npm run tiep                    # tiến trình mới, làm tiếp tới hết
    npm run tro-ly-phu              # giao việc cho trợ lý phụ

Trace nằm trong `logs/`, kết quả việc nhiều bước trong `ket-qua.md`.
