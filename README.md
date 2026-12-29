# tro-li-lop-hoc
Trợ lý tạo bài giảng và hỗ trợ phụ huynh

Website quản lý bài giảng nhạc lý, lộ trình học, sheet nhạc, thống kê theo độ khó, test trình độ và đăng ký học.

| Thư mục | Nội dung |
|---|---|
| `docs/` | Website, chạy trên GitHub Pages |
| `apps-script/Code.gs` | Lưu dữ liệu vào Google Sheet, gửi mail |
| `chatbot/` | Tool tra cứu bài giảng, đọc kho dữ liệu, chatbot dòng lệnh |
| `agent-loop/` | Vòng lặp agent dùng chung, lưu tiến độ và chạy tiếp |
| `mcp-server/` | MCP server và phân quyền |
| `tool-eval/` | Đo tỉ lệ model chọn đúng tool |

Bốn thư mục cuối cần Node.js 20 trở lên. Chạy `npm install` một lần ở thư mục gốc, rồi `npm test` để thử tất cả.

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
