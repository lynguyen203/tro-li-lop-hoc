---
name: "piano-nhac-nho-giao-vien"
description: "Soạn NHÁP Gmail nhắc giáo viên lớp Piano: cập nhật tiến độ (Thứ 7), cập nhật thời khóa biểu (cuối tháng), cập nhật lịch nghỉ lễ (ngày 1, chỉ GV_01)."
---

# Nhắc giáo viên lớp Piano

## Quy tắc chung
- Chỉ đọc trong thư mục Drive "Piano class" (QuanLy_LopPiano.xlsx, NghiLe_LopPiano, Data/*, GiaoAn/*). Mỗi lần đọc, liệt kê: tên file, thư mục, ngày sửa gần nhất, liên kết Drive.
- Không sửa/xóa dữ liệu trong QuanLy_LopPiano.xlsx.
- Chỉ TẠO NHÁP Gmail, không gửi khi chưa được người dùng xác nhận.
- Trả lời bằng ngôn ngữ người dùng viết; giữ nguyên tên cột/mã gốc (GV_01, HV_01...).

## Luồng A: Thứ 7 8h – cập nhật tiến độ
1. Đọc 01_GiaoVien (email GV), 02_HocVien (học viên "Đang học" theo Mã GV), 05_TienDo (ngày cập nhật gần nhất của từng Mã HV).
2. Tạo nháp mail cho từng GV: nhắc cập nhật 05_TienDo trong 8h–10h, kèm danh sách học viên của GV đó và ngày có tiến độ gần nhất.
3. Tóm tắt: file đã đọc, nháp đã tạo, học viên chưa có dòng tiến độ tuần này.

## Luồng B: Ngày cuối tháng – cập nhật thời khóa biểu
1. Đọc 01_GiaoVien.
2. Tạo nháp mail nhắc GV cập nhật 04_ThoiKhoaBieu trước khi lịch Calendar được tạo vào ngày 1.

## Luồng C: Ngày 1 – cập nhật lịch nghỉ lễ (CHỈ GV_01)
1. Đọc email GV_01 trong 01_GiaoVien.
2. Tạo nháp mail nhắc cập nhật NghiLe_LopPiano. Không gửi cho GV khác.

## Điểm cần xác nhận mỗi lần
- Gửi thật hay giữ nháp (mặc định: giữ nháp).