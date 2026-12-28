---
name: "piano-lich-va-nghi-le"
description: "Suy ra Nhóm 1-4 từ thời khóa biểu, chuẩn bị sự kiện Google Calendar [Nhóm n] ngày 1 hàng tháng, và soạn nháp mail nghỉ lễ trước 3 ngày."
---

# Lịch lớp Piano và nghỉ lễ

## Quy ước Nhóm
| Nhóm | Thứ | Giờ |
|---|---|---|
| Nhóm 1 | 2-4-6 | 19h |
| Nhóm 2 | 2-4-6 | 20h30 |
| Nhóm 3 | 3-5-7 | 19h |
| Nhóm 4 | 3-5-7 | 20h30 |
Nếu 04_ThoiKhoaBieu chưa có cột Nhóm, suy ra từ Thứ + Giờ bắt đầu. Không tự thêm cột vào file gốc khi chưa được xác nhận. Học viên không khớp nhóm nào: báo lại, không đoán.

## Quy tắc chung
- Chỉ đọc trong thư mục Drive "Piano class"; mỗi lần đọc liệt kê tên file, thư mục, ngày sửa, liên kết.
- Không sửa/xóa QuanLy_LopPiano.xlsx khi chưa xác nhận. Gmail chỉ tạo nháp.

## Luồng ngày 1: tạo lịch tháng
1. Đọc 04_ThoiKhoaBieu, 02_HocVien (Trạng thái), 01_GiaoVien.
2. Gom theo Nhóm + Thứ + Giờ; liệt kê các buổi trong tháng.
3. Trình BẢN XEM TRƯỚC danh sách sự kiện: tiêu đề `[Nhóm n]`, ngày, giờ, thời lượng (cột Thời lượng), địa điểm (cột Địa điểm/Hình thức).
4. Chỉ tạo sự kiện Google Calendar sau khi người dùng xác nhận. Bỏ qua sự kiện đã tồn tại cùng tiêu đề và giờ.

## Luồng hằng ngày: nghỉ lễ
1. Đọc NghiLe_LopPiano. Nếu có kỳ nghỉ có ngày bắt đầu = hôm nay + 3 ngày: xác định nhóm/học viên bị ảnh hưởng qua 04_ThoiKhoaBieu, lấy email phụ huynh qua 02_HocVien (Mã PH) và 03_PhuHuynh.
2. Tạo nháp mail thông báo nghỉ lễ. Nếu không có kỳ nào: không làm gì.