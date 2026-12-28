---
name: "piano-hoc-phi-phu-huynh"
description: "Khi được yêu cầu, tính học phí tháng của lớp Piano, tạo PDF theo từng phụ huynh và nháp Gmail đính kèm (không gửi)."
---

# Học phí tháng gửi phụ huynh (chạy khi được yêu cầu, không tự chạy theo lịch)

## Ràng buộc
- Chỉ đọc/ghi trong thư mục "Piano class" trên Google Drive. Không nhắc đến file ngoài thư mục.
- Không sửa/xóa dữ liệu trong QuanLy_LopPiano.xlsx khi chưa được xác nhận. Được tạo file mới.
- Mỗi lần đọc, liệt kê: tên file, thư mục, ngày sửa gần nhất, liên kết Drive.
- Gmail: chỉ tạo NHÁP, không gửi khi chưa được xác nhận.

## Dữ liệu
- QuanLy_LopPiano.xlsx (sheet 02_HocVien: Mã HV, Họ tên, Trình độ, Mã PH, Trạng thái; 03_PhuHuynh: Mã PH, Họ tên, Email, Quan hệ; 04_ThoiKhoaBieu: Thứ của từng HV).
- HocPhi_LopPiano.xlsx (file đã tạo trong Piano class): sheet CauHinh (Năm, Tháng), DonGia (người dùng có thể sửa), NgayNghi (mỗi ngày nghỉ một dòng, lấy từ NghiLe_LopPiano), HocVien, PhuHuynh, HocPhi, TrinhDo (Lấy cột Trình độ theo học viên).

## Các bước
1. Hỏi/xác nhận tháng-năm cần tính và đơn giá hiện tại ở sheet DonGia (nếu người dùng đổi thì cập nhật file HocPhi_LopPiano.xlsx hoặc tạo bản mới).
2. Chỉ tính học viên có Trạng thái = Đang học (loại mọi HV đã nghỉ).
3. Số buổi = số ngày trong tháng trùng các Thứ của HV trong 04_ThoiKhoaBieu, trừ ngày trong NgayNghi (NETWORKDAYS.INTL với mẫu ngày học). Nếu có buổi nghỉ/học bù thực tế thì hỏi người dùng, không tự đoán. Học phí = số buổi × đơn giá theo Trình độ. Trình độ không có trong DonGia hoặc thiếu dữ liệu: ghi rõ điểm cần xác nhận.
4. Gộp các con cùng Mã PH vào 1 file PDF. Tiêu đề: "Học phí tháng [x] gửi phụ huynh [tên PH]". Cột: Họ tên học sinh, Tháng, Số buổi học, Học phí theo buổi (đơn giá), Tổng cộng; nếu PH có nhiều con thêm cột "Tổng tất cả". Dùng font hỗ trợ tiếng Việt (DejaVu Sans). Tên file PDF = tiêu đề.
5. Lưu file mới vào Piano class; liệt kê tên file, thư mục, ngày sửa, link Drive.
6. Tạo nháp Gmail cho từng phụ huynh (To = Email trong 03_PhuHuynh, đính kèm PDF của PH đó; xưng hô theo Quan hệ). Không gửi. Nếu email là địa chỉ ví dụ (@example.com) thì nhắc người dùng thay trước khi gửi.
7. Báo cáo: bảng tổng hợp từng PH (học sinh, tổng tất cả), các giả định/điểm cần xác nhận, liên kết nháp.

## Ghi chú
Thiết lập tháng 12/2026: số buổi = 13 cho mọi HV (đã trừ nghỉ Tết Dương lịch 31/12/2026–03/01/2027).