# Hướng dẫn trang quản lý lớp Piano

## 1. Chạy trang trên máy (Mac)
Nhấp đúp `start.command`, hoặc mở Terminal trong thư mục `lop-piano-web`:

    python3 app.py

Mở http://localhost:8000, chọn đối tượng rồi đăng nhập. Dừng: Ctrl+C. Không cần cài thêm thư viện.

## 2. Sử dụng
| | Giáo viên | Phụ huynh | Khách |
|---|---|---|---|
| Đăng nhập bằng | Mã GV trong 01_GiaoVien | Mã PH trong 03_PhuHuynh | Tên |
| Tab | Tất cả | Trừ Dữ liệu | Tổng quan, Tính năng |
| Nút Chạy | Tất cả | Học phí, Lịch & nghỉ lễ (chỉ gia đình mình) | Không |

Mã không phải mật khẩu: ai biết hoặc đoán được mã đều vào được.

- **Dữ liệu**: chọn sheet, sửa trực tiếp trong ô, bấm **Lưu thay đổi**. Mỗi lần lưu có bản sao trong `data/backup/`.
  **Nhập Excel** thay dữ liệu các sheet trùng tên (01_GiaoVien … 06_DangKyNghi, NghiLe, DonGia). **Xuất Excel** tải toàn bộ về.
- **Tính năng**: điền tham số, bấm **▶ Chạy**. Kết quả hiện bên dưới, có file tải về (.eml nháp mail, .ics lịch, .doc giáo án).
  PDF: bấm **In / Lưu PDF** và chọn "Lưu dưới dạng PDF".
- **Nhật ký chạy**: ai (theo tên đăng nhập) làm gì, lúc nào; bấm **Xem lại** để mở kết quả cũ.

## Cập nhật bộ câu hỏi
File `BoCauHoi_LopPiano.xlsx` nằm trong thư mục Drive "Piano class". Sửa sheet `BoCauHoi` (cách điền ở sheet `HuongDan`), rồi chọn một cách:

1. **Trên web** (giáo viên): tải file về máy, vào **Tính năng > Cập nhật bộ câu hỏi**, chọn file, bấm **▶ Chạy**.
2. **Bằng Claude**: mở thư mục `lop-piano-web` trong Claude Code (có Google Drive), gõ `/piano-cap-nhat-hoi-dap`.

Mỗi lần cập nhật thay toàn bộ bộ câu hỏi cũ (bản cũ có trong `data/backup/`).

## Chatbox Hỏi đáp
**Luồng câu ngoài bộ câu hỏi**
1. Người hỏi nhận: "Chúng tôi đã gửi câu hỏi đến tư vấn viên…", câu hỏi vào mục **Chờ trả lời** của tư vấn viên.
2. Tư vấn viên trả lời trực tiếp, hoặc bấm **Chuyển giáo viên** (người hỏi được báo, giáo viên được nhắc).
3. Quá 30 phút chưa phản hồi: người hỏi được mời để lại email/SĐT.

**Phiên trò chuyện riêng (khách và tư vấn viên)**: mở khi tư vấn viên trả lời khách, kéo dài 15 phút kể từ lúc mở.
Khách nhắn ở mục **Tư vấn viên**, tư vấn viên nhắn ở mục **Hội thoại**. Hết giờ, nội dung đóng ở cả hai bên và cả hai được mời bắt đầu phiên mới.
Muốn đổi thời lượng: sửa `PHUT_PHIEN` trong `app.py`.

Tư vấn viên đăng nhập bằng mã trong sheet **07_TuVanVien** (mẫu: `TV_01`).
Thử nhiều vai cùng lúc: mở mỗi vai ở một tab riêng.

Trả lời theo bộ hỏi đáp của bạn, chưa dùng AI. Sửa ở tab **Dữ liệu** (hoặc nhập Excel cùng tên sheet và cột):

- **Chat_TroLy**: Mã trợ lý, Tên trợ lý, Đối tượng (`gv,ph,khach`), Từ khóa chủ đề (cách nhau bằng `;`), Khi không biết, Chuyển tới.
- **Chat_HoiDap**: Mã trợ lý, Đối tượng, Câu hỏi, Từ khóa, Câu trả lời, Chuyển tới.
- **Chuyển tới**: trống = trả lời luôn; `TL_...` = chuyển trợ lý khác; `GV` = đề nghị gửi giáo viên.
- Biến trong câu trả lời: `{ten}`, `{nghi_le}`; `{hoc_phi}`, `{lich_hoc}`, `{tien_do}` chỉ trả cho phụ huynh về con mình.
- Giáo viên trả lời câu được chuyển ở chatbox, mục **Chờ trả lời**.

## 3. Nút ▶ Chạy và Claude khác nhau thế nào
| | ▶ Chạy trên web | Lệnh cho Claude |
|---|---|---|
| Cách tính | Quy tắc cố định viết trong `skills_run.py` | Claude đọc SKILL.md và thực hiện |
| Dữ liệu | Dữ liệu trên web | File trên Google Drive |
| Kết quả | Bản nháp tải về | Có thể tạo nháp Gmail, sự kiện Calendar, PDF, Word |
| Giáo án | Chọn bài, xếp buổi; phần mục tiêu/hoạt động để trống | Claude đọc học liệu và soạn đủ |

Sửa SKILL.md KHÔNG tự đổi nút ▶ Chạy; cần nhờ Claude cập nhật `skills_run.py`.

## 4. Thực hiện với Claude, từng bước
1. **Kết nối**: trong ứng dụng Claude, bật connector Google Drive, Gmail, Google Calendar; cài 6 plugin skill lớp Piano.
2. **Mở dự án**: vào tab Code, chọn thư mục `lop-piano-web`.
3. **Đồng bộ dữ liệu lên Drive** (web không tự ghi lên Drive): bấm **Xuất Excel**, tải file lên thư mục "Piano class", rồi nói rõ trong lệnh:
   "Dùng file LopPiano_DuLieu.xlsx trong Piano class làm dữ liệu".
4. **Gọi skill**: ở tab Tính năng bấm **Sao chép lệnh cho Claude**, dán vào Claude, kiểm tra bản xem trước, rồi mới xác nhận tạo nháp/sự kiện.
5. **Mở rộng trang web**, ví dụ các lệnh:
   - "Thêm sheet Điểm danh và đưa số buổi có mặt vào dashboard."
   - "Thêm skill mới <tên> vào skills_run.py, có nút chạy và ghi log."
   - "Chạy test.py, sửa lỗi nếu có."
6. **Kiểm tra sau khi sửa**: `python3 test.py`.

## 5. Cho người khác dùng
- **Cùng Wi-Fi**: `python3 app.py --lan`, máy khác mở `http://<IP máy bạn>:8000`.
  Đăng nhập không có mật khẩu: ai cùng mạng đoán được mã giáo viên (GV_01) là xem và sửa được. Chỉ dùng trong mạng tin cậy.
- **Tên miền miễn phí trên Internet**: CHƯA nên đưa lên với cách đăng nhập hiện tại, vì dữ liệu có họ tên, ngày sinh học viên (nhiều em dưới 18 tuổi), email và SĐT phụ huynh.
  Muốn đưa lên: nhờ Claude thêm mật khẩu và HTTPS trước, sau đó chọn nhà cung cấp (ví dụ PythonAnywhere, Render) có ổ đĩa lưu lâu dài.

## 6. Lưu ý dữ liệu
- Email/SĐT được che trên màn hình và trong nhật ký, nhưng vẫn nằm trong `data/db.json`, file xuất Excel và file .eml.
- Sao lưu: chép thư mục `data/`.
