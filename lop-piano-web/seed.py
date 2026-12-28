"""Dữ liệu MẪU (giả). Thay bằng dữ liệu thật qua tab Dữ liệu > Nhập Excel."""

def t(cols, text):
    return {"columns": cols.split("|"), "rows": [l.split("|") for l in text.strip().split("\n")]}

def lich():
    nhom = {"1": ("Thứ 2,Thứ 4,Thứ 6", "19h"), "2": ("Thứ 2,Thứ 4,Thứ 6", "20h30"),
            "3": ("Thứ 3,Thứ 5,Thứ 7", "19h"), "4": ("Thứ 3,Thứ 5,Thứ 7", "20h30")}
    hv = "1:1:1 2:1:2 3:1:3 4:1:1 5:1:3 6:2:2 7:2:3 8:2:1 9:2:3 10:2:2 11:1:4 12:2:4"
    rows = []
    for x in hv.split():
        h, gv, n = x.split(":")
        for thu in nhom[n][0].split(","):
            rows.append([f"HV_{int(h):02}", f"GV_0{gv}", thu, nhom[n][1], "1h30", "Tại nhà", "Nhóm " + n])
    return {"columns": "Mã HV|Mã GV|Thứ|Giờ bắt đầu|Thời lượng|Địa điểm/Hình thức|Nhóm".split("|"), "rows": rows}

def tien_do():
    ode, tap, gam = "Bài Ode to Joy", "Bài tập ngón 1", "Gam Đô trưởng"
    hop, elise, canon = "Hợp âm cơ bản", "Bài Für Elise (đoạn 1)", "Bài Canon in D (đoạn 1)"
    N, T, TT, D = "Đúng nhịp", "Tư thế tay tốt", "Giữ tiết tấu ổn định", "Đọc nốt chính xác"
    data = [
        ("14", [(1,tap,40,N),(2,ode,73,TT),(4,ode,78,T),(6,ode,83,TT),(8,ode,88,T),(10,ode,93,TT)]),
        ("15", [(3,tap,45,D),(5,tap,50,N),(7,tap,55,D),(9,tap,60,N)]),
        ("16", [(1,gam,51,T),(2,hop,84,N),(4,hop,89,D),(6,hop,94,N),(8,hop,99,D),(10,hop,43,N)]),
        ("17", [(3,gam,56,TT),(5,gam,61,T),(7,gam,66,TT),(9,gam,71,T)]),
        ("18", [(1,elise,62,D),(2,canon,95,T),(4,canon,100,TT),(6,canon,44,T),(8,canon,49,TT),(10,canon,54,T)]),
        ("19", [(3,elise,67,N),(5,elise,72,D),(7,elise,77,N),(9,elise,82,D)])]
    rows = [[f"2026-12-{d}", f"HV_{h:02}", b, str(p), g, ""] for d, l in data for h, b, p, g in l]
    return {"columns": ["Ngày","Mã HV","Bài đã học","% hoàn thành","Nội dung đã hoàn thành tốt","Nội dung cần cải thiện"], "rows": rows}

HOC_LIEU = """Penguintervals Printables-Melody Payne
Điền tên nốt theo chữ cái còn thiếu trong bài thơ
Điền tên nốt theo ký tự -  Mùa hè
Điền tên nốt khóa Sol khóa Fa - bọ cánh cứng
Điền tên nốt - Christmas
Điền tên nốt -  thánh Patrick
Điền tên nốt khóa Sol khóa Fa - Phục sinh
Điền tên nốt - kẹo ngô
Điền tên nốt - kẹo ngô
Vẽ vạch nhịp thiếu cho dòng nhạc - Christmas
Ô chữ tên nốt - khóa Fa
Điền quãng - khủng long
Ô chữ tên nốt - khóa Sol
Ôn tập số ngón tay - Christmas
Điền quãng - ngôi sao
Vẽ hình nốt theo ký tự chữ cái
Vẽ vạch nhịp thiếu cho dòng nhạc
Ôn ký hiệu chữ cái theo thứ tự
Ôn tập số ngón tay
Viết số chỉ nhịp hình bánh cookie
Tô màu theo tên nốt
Viết tên quãng
Tập vẽ Khóa Sol khóa Fa
Vẽ hình nốt theo ký tự chữ cái - khóa Fa - Halloween
Tập vẽ dấu lặng
Tô màu theo tên nốt - khóa Fa - cá mập
Tô màu ông già Noel theo tên nốt
Tô màu snowman theo hình nốt và dấu lặng
Tô màu Nemo theo hình nốt và dấu lặng
Tính giá trị nốt nhạc - khó trung bình 2
Tính giá trị nốt nhạc - tròn và trắng chấm
Tính giá trị nốt nhạc - dễ
Tính giá trị nốt nhạc - boy
Trọn bộ ôn đọc nốt khóa Sol khóa Fa
Tính giá trị nốt nhạc - rất khó
Trọn bộ ôn đọc nốt khóa Sol khóa Fa - Ếch xanh
Tính giá trị nốt nhạc - hơi khó
Tô màu Gà Tây theo hình nốt
Tính giá trị nốt nhạc - khó trung bình
Nối nốt với chữ cái - khóa Sol & khóa Fa
Trọn bộ ôn đọc nốt khóa Sol khóa Fa - music fun
Nối nốt với chữ cái - khóa Sol & khóa Fa - Ếch xanh
Nối nốt với phím đàn- khóa Sol & khóa Fa
Trò chơi vẽ nốt (GV viết từ tiếng anh bên dưới, HS vẽ nốt trên 5 dòng kẻ) - Khóa Sol
Trò chơi vẽ nốt (GV viết từ tiếng anh bên dưới, HS vẽ nốt trên 5 dòng kẻ) - Khóa Fa
Sáng tác theo lời nhạc - Christmas
Trọn bộ tập vẽ nốt, khóa Sol, khóa Fa, các ký hiệu
Nối nốt với phím đàn- khóa Sol & khóa Fa (2)
Nối nốt với phím đàn- khóa Sol & khóa Fa (3)
Nối nốt với chữ cái - Christmas
Luyện nghe cảm âm nốt đen và móc đơn
Nhận biết nốt đen, trắng - Halloween
Luyện nghe tiết tấu - Halloween
Nhận biết nốt đen, trắng - Halloween (2)
Trọn bộ học nốt dòng kẻ và khe, đọc nốt khóa Fa - Christmas
Luyện nghe hợp âm trưởng thứ - Christmas
Luyện nghe hợp âm trưởng thứ
Luyện nghe cao độ các nốt gần và xa - Cupcake
Luyện nghe cao độ - Halloween
Khoanh tròn cung và nửa cung"""

def seed():
    ph = [(f"0{i}", f"Phụ huynh {i}", f"phuhuynh{i}", "Mẹ" if i % 2 else "Bố") for i in range(1, 6)]
    return {
    "01_GiaoVien": t("Mã GV|Họ tên|Email|SĐT|Ghi chú", """
GV_01|Giáo viên 1|giaovien1@example.com|0900000001|
GV_02|Giáo viên 2|giaovien2@example.com|0900000002|"""),
    "02_HocVien": t("Mã HV|Họ tên|Ngày sinh|Trình độ|Mã GV|Mã PH|Trạng thái", """
HV_01|Học viên 01|1/2010|Basic|GV_01|PH_01|Đang học
HV_02|Học viên 02|1/2010|Advance|GV_01|PH_01|Đang học
HV_03|Học viên 03|1/2010|Basic|GV_01|PH_02|Đang học
HV_04|Học viên 04|1/2010|Basic|GV_01|PH_02|Đang học
HV_05|Học viên 05|1/2010|Basic|GV_01|PH_03|Đang học
HV_06|Học viên 06|1/2010|Basic|GV_02|PH_03|Đang học
HV_07|Học viên 07|1/2010|Inter|GV_02|PH_04|Đang học
HV_08|Học viên 08|1/2010|Basic|GV_02|PH_04|Đang học
HV_09|Học viên 09|1/2010|Basic|GV_02|PH_04|Đang học
HV_10|Học viên 10|1/2010|Inter|GV_02|PH_05|Đang học
HV_11|Học viên 11|1/2010|Basic|GV_01|PH_05|Đã nghỉ
HV_12|Học viên 12|1/2010|Basic|GV_02|PH_05|Đã nghỉ"""),
    "03_PhuHuynh": {"columns": ["Mã PH","Họ tên","Email","SĐT","Quan hệ"],
        "rows": [["PH_"+m, n, e+"@example.com", "09000000"+m, q] for m, n, e, q in ph]},
    "04_ThoiKhoaBieu": lich(),
    "05_TienDo": tien_do(),
    "06_DangKyNghi": t("Mã HV|Họ tên|Ngày sinh|Trình độ|Mã GV|Mã PH|Ngày xin nghỉ|Loại đăng ký|Giờ bắt đầu|Ngày học mới|Giờ học mới|Thời điểm đăng ký", """
HV_01|Học viên 01|1/2010|Basic|GV_01|PH_01|31/12/2026|||||
HV_02|Học viên 02|1/2010|Advance|GV_01|PH_01|23/12/2026|Đổi lịch|20h30|24/12/2026|19h|2026-12-23 14:21
HV_03|Học viên 03|1/2010|Basic|GV_01|PH_02|26/12/2026|Nghỉ học|19h|||2026-12-23 14:22
HV_05|Học viên 05|1/2010|Basic|GV_01|PH_03|29/12/2026|Đổi lịch|19h|28/12/2026|20h30|2026-12-24 10:46
HV_05|Học viên 05|1/2010|Basic|GV_01|PH_03|26/12/2026|Nghỉ học|19h|||2026-12-24 10:46
HV_05|Học viên 05|1/2010|Basic|GV_01|PH_03|24/12/2026|Đổi lịch|19h|25/12/2026|20h30|2026-12-24 10:46"""),
    "NghiLe": t("Tên lễ|Từ ngày|Đến ngày|Ghi chú", "Nghỉ Tết Dương lịch|2026-12-31|2027-01-03|"),
    "DonGia": t("Trình độ|Đơn giá (VND/buổi)", "Basic|100000\nInter|120000\nAdvance|200000"),
    "HocLieu": {"columns": ["Tên tài liệu"], "rows": [[x] for x in HOC_LIEU.split("\n")]},
    "AnhXaBai": {"columns": ["Tên bài trong 05_TienDo", "Tên tài liệu trong học liệu"], "rows": []},
    }
