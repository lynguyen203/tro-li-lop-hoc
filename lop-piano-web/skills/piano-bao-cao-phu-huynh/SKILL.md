---
name: "piano-bao-cao-phu-huynh"
description: "Soạn nháp mail tiến độ cho phụ huynh cuối tháng và lập báo cáo nội bộ theo nhóm lớp cùng dashboard tiến độ theo học viên, từ QuanLy_LopPiano.xlsx."
---

# Báo cáo và mail phụ huynh lớp Piano

## Quy tắc chung
- Chỉ đọc trong thư mục Drive "Piano class"; mỗi lần đọc liệt kê tên file, thư mục, ngày sửa, liên kết.
- Không sửa/xóa QuanLy_LopPiano.xlsx. Kết quả ghi vào FILE MỚI trong thư mục Piano class.
- Gmail chỉ tạo nháp.
- Chỉ dùng dữ liệu có trong sheet; thiếu dữ liệu thì ghi "chưa có dữ liệu", không suy đoán.

## Mail tiến độ phụ huynh (ngày cuối tháng)
1. Đọc 05_TienDo (các dòng trong tháng), 02_HocVien (Mã PH), 03_PhuHuynh (Họ tên, Email, Quan hệ).
2. Gom theo Mã PH. Mỗi phụ huynh một nháp, cho từng con: Bài đã học, % hoàn thành, Nội dung đã hoàn thành tốt, Nội dung cần cải thiện.
3. Liệt kê học viên thiếu dữ liệu tiến độ trong tháng.

## Báo cáo nội bộ tháng theo nhóm
- Nhóm (1-4) suy ra từ Thứ + Giờ trong 04_ThoiKhoaBieu: số học viên đang học/đã nghỉ, số buổi theo lịch, số buổi nghỉ lễ, số lần có cập nhật tiến độ, % hoàn thành trung bình.
- "Học/nghỉ" chỉ suy ra từ thời khóa biểu, Trạng thái và NghiLe_LopPiano; không có sheet điểm danh thì nói rõ giới hạn này.

## Dashboard theo học viên
- % hoàn thành theo thời gian, bài học gần nhất, nội dung cần cải thiện gần nhất, học viên chưa cập nhật.

## Cần xác nhận
- Mẫu/giọng văn mail, một mail gộp hay từng con, học viên "Đã nghỉ" có đưa vào không.