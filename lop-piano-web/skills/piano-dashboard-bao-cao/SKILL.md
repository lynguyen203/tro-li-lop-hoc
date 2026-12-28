---
name: "piano-dashboard-bao-cao"
description: "Khi được yêu cầu, dựng dashboard báo cáo tháng theo nhóm lớp (học/nghỉ, tiến độ) và dashboard tiến độ theo học viên từ QuanLy_LopPiano.xlsx."
---

# Dashboard báo cáo lớp Piano (chạy theo yêu cầu)

Ví dụ lời gọi: "Làm dashboard báo cáo tháng 12/2026", "Dashboard tiến độ HV_02".

## Quy tắc
- Chỉ đọc trong thư mục Drive "Piano class" (QuanLy_LopPiano.xlsx hoặc QuanLy_LopPiano_CotNhom.xlsx nếu mới hơn, NghiLe_LopPiano). Mỗi lần đọc liệt kê: tên file, thư mục, ngày sửa gần nhất, liên kết Drive.
- Không sửa/xóa dữ liệu trong file hiện có. Chỉ tạo dashboard mới (artifact). Không đặt scheduled task.
- Chỉ học viên Trạng thái "Đang học" (bỏ HV "Đã nghỉ", ví dụ HV_11, HV_12).
- Chỉ dùng dữ liệu có trong sheet; thiếu thì ghi "chưa có dữ liệu".

## Nhóm
Nhóm 1 = Thứ 2-4-6 19h; Nhóm 2 = Thứ 2-4-6 20h30; Nhóm 3 = Thứ 3-5-7 19h; Nhóm 4 = Thứ 3-5-7 20h30. Dùng cột Nhóm trong 04_ThoiKhoaBieu nếu có, nếu không suy ra từ Thứ + Giờ bắt đầu.

## Báo cáo tháng theo nhóm
Với mỗi Nhóm 1-4 trong tháng được yêu cầu: số học viên đang học, số buổi theo lịch (04_ThoiKhoaBieu), số buổi rơi vào kỳ nghỉ (NghiLe_LopPiano), số lần có cập nhật tiến độ (05_TienDo), % hoàn thành trung bình.
Ghi rõ giới hạn: chưa có sheet điểm danh, nên "học/nghỉ" chỉ suy ra từ lịch, trạng thái học viên và kỳ nghỉ lễ.

## Dashboard tiến độ theo học viên
Với mỗi học viên: % hoàn thành theo thời gian, bài đã học gần nhất, nội dung cần cải thiện gần nhất, ngày cập nhật gần nhất; đánh dấu học viên chưa có cập nhật trong tháng.

## Đầu ra
Một dashboard artifact, cuối trang ghi các file đã đọc (tên, thư mục, ngày sửa, link) và danh sách dữ liệu thiếu/bất thường (ví dụ ngày nghỉ lễ sai thứ tự).