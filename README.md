# tro-li-lop-hoc
Trợ lý tạo bài giảng và hỗ trợ phụ huynh

Website quản lý bài giảng nhạc lý, lộ trình học, sheet nhạc, thống kê theo độ khó, test trình độ và đăng ký học.

| Thư mục | Nội dung |
|---|---|
| `docs/` | Website, chạy trên GitHub Pages |
| `apps-script/Code.gs` | Lưu dữ liệu vào Google Sheet, gửi mail |
| `chatbot/` | Tool tra cứu bài giảng, đọc kho dữ liệu, chatbot dòng lệnh |
| `agent-loop/` | Vòng lặp agent dùng chung, lưu tiến độ và chạy tiếp, trí nhớ dài hạn |
| `mcp-server/` | MCP server và phân quyền |
| `tool-eval/` | Đo tỉ lệ model chọn đúng tool |

Bốn thư mục cuối cần Node.js 20 trở lên. Chạy `npm install` một lần ở thư mục gốc, rồi `npm test` để thử tất cả.

## Mức tự chủ của agent

Thang dùng ở đây: **L0** chỉ gợi ý; **L1** làm từng bước theo lệnh; **L2** tự chọn các bước trong phạm vi được phép, việc quan trọng phải xin duyệt; **L3** tự làm trọn việc, người xem lại sau; **L4** tự chạy nền.

| Phần | Mức | Vì sao dừng ở mức này |
|---|---|---|
| Trợ lý tra cứu (`chatbot/`, website) | L2, chỉ đọc | Tự chọn cách tìm và tìm lại khi sai; không có quyền ghi nên không cần duyệt |
| Agent quản lý kho (`mcp-server/`) | L2 | Tự tra và đề xuất sửa; mỗi lần sửa phải có người đồng ý, xóa bị cấm |
| Rà soát nhiều bước (`agent-loop/`) | L2, chỉ đọc; chạy qua `mcp-server` thì được sửa, mỗi lần có người duyệt | Tự lập kế hoạch và làm tiếp khi bị ngắt; người chủ động chạy, không chạy nền |

Chưa nâng lên L3 hoặc L4 vì chưa có đủ số liệu đo với model thật, và nội dung bài giảng cần giáo viên chịu trách nhiệm.

### Vì sao dùng agent thay cho quy trình cố định

- **Câu hỏi không theo mẫu.** Giáo viên hỏi tự do, có khi gộp nhiều điều kiện hoặc cần nhiều bước, nên không liệt kê trước được mọi nhánh.
- **Số bước phụ thuộc kết quả trước đó.** Trong [log chạy thật](chatbot/logs/20261228141923_tra_loi.jsonl), chủ đề "Hòa thanh" không có trong kho; agent đọc lỗi, chọn "Hòa âm" và tìm lại. Quy trình cố định sẽ dừng ở lỗi, trừ khi đã viết sẵn nhánh cho từng tên gọi.
- **Sửa bài theo tên** cần tra mã, sửa, rồi kiểm tra lại; bước nào cần làm tùy vào câu yêu cầu.

Việc đã biết trước các bước thì **không** dùng agent: lọc bài theo trình độ, chủ đề, độ khó trên website; tính tiến độ; kiểm tra quyền; chấm điểm. Những phần này là code thường, rẻ hơn và luôn cho cùng kết quả.

Không đưa mật khẩu hay thông tin học viên vào repo này. Mật khẩu nằm trong Script Properties, thông tin học viên nằm trong Google Sheet.

Mục **Học phí** đang ẩn vì dữ liệu học sinh không được đưa vào repo công khai.

## 1. Bật website
**Settings > Pages**: Source chọn **Deploy from a branch**, Branch chọn **main**, thư mục **/docs**, bấm **Save**. Với tài khoản GitHub miễn phí, repo phải ở chế độ Public.

## 2. Bật lưu dữ liệu và gửi mail
1. Tạo Google Sheet mới, mở **Tiện ích mở rộng > Apps Script**, dán toàn bộ `apps-script/Code.gs`.
2. **Cài đặt dự án > Thuộc tính tập lệnh**: thêm `ADMIN_PASSWORD` (tối thiểu 10 ký tự) và `ADMIN_EMAIL` (email nhận đăng ký; bỏ qua thì dùng tài khoản triển khai).
3. Chọn hàm `setup`, bấm **Chạy**, cấp quyền. Nhật ký phải báo "Sẵn sàng triển khai."
4. **Triển khai > Tùy chọn triển khai mới > Ứng dụng web**. Thực thi dưới tên: **Tôi**. Người có quyền truy cập: **Bất kỳ ai**.
5. Chép URL kết thúc bằng `/exec`, dán vào `const API_URL = '';` trong `docs/index.html`, rồi commit.
6. Mở website, vào **Dành cho giáo viên**, đăng nhập, bấm **Nạp nội dung mẫu**.
7. Gửi thử một đăng ký và kiểm tra cả hai mail.

Khi sửa `Code.gs`: **Triển khai > Quản lý các tùy chọn triển khai > Chỉnh sửa > Phiên bản mới** để giữ nguyên URL.

### Bật trợ lý tra cứu cho giáo viên
Làm sau khi đã xong mục 2. API key có tính phí, lấy ở Claude Console.
1. **Cài đặt dự án > Thuộc tính tập lệnh**: thêm `ANTHROPIC_API_KEY`. **Không** ghi key vào `Code.gs`, `docs/` hay repo.
2. Chọn hàm `setup`, bấm **Chạy**, cấp thêm quyền kết nối dịch vụ bên ngoài. Nhật ký phải báo "Trợ lý tra cứu: đã có API key."
3. Triển khai **Phiên bản mới** để giữ nguyên URL.
4. Mở website, bấm **Trợ lý tra cứu** ở cuối trang, đăng nhập giáo viên rồi hỏi.

Trợ lý chỉ đọc bài giảng và lộ trình; dữ liệu đăng ký, học viên, tiến độ không được gửi cho model. Giới hạn 60 câu hỏi mỗi giờ (`CHAT_MAX`).

## 3. Gắn tên miền
1. **Settings > Pages > Custom domain**: nhập tên miền, bấm **Save**. Làm bước này trước khi sửa DNS.
2. Tại nơi mua tên miền, thêm các bản ghi DNS:

| Loại | Tên | Giá trị |
|---|---|---|
| A | `@` | `185.199.108.153` |
| A | `@` | `185.199.109.153` |
| A | `@` | `185.199.110.153` |
| A | `@` | `185.199.111.153` |
| CNAME | `www` | `<tên-tài-khoản>.github.io` |

3. Xóa bản ghi A hoặc AAAA cũ của `@` nếu đang trỏ đi nơi khác. Giữ nguyên bản ghi MX và TXT để không ảnh hưởng email.
4. DNS có thể mất đến 24 giờ. Khi GitHub kiểm tra xong, bật **Enforce HTTPS**.

## Theo dõi tiến độ học viên
**Dành cho giáo viên > Học viên**: thêm học viên (hoặc chuyển từ mục Đăng ký), bấm **Xem và đánh dấu**, chọn Chưa học, Đang học hoặc Đã đạt cho từng bài. Tiến độ = số bài đã đạt / tổng số bài từ giai đoạn bắt đầu của học viên. Thêm bài giảng mới vào lộ trình sẽ làm tăng tổng số bài.

## Giới hạn
- Google giới hạn số mail gửi mỗi ngày. Mỗi đăng ký dùng 2 mail. Hết hạn mức thì đăng ký vẫn được lưu và form báo chưa gửi được mail.
- Form nhận tối đa khoảng 20 đăng ký trong 10 phút; mỗi email chờ 10 phút giữa hai lần gửi.
