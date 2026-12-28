"""Chatbox nhiều trợ lý, trả lời theo bộ hỏi đáp (không gọi AI bên ngoài).

Cấu hình nằm trong 2 sheet, sửa được ở tab Dữ liệu hoặc nhập Excel:
  Chat_TroLy  : mỗi trợ lý phụ trách một chủ đề, cho các đối tượng nhất định
  Chat_HoiDap : câu hỏi, từ khóa, câu trả lời, chuyển tới ai
"Chuyển tới": để trống = trả lời luôn; TL_... = chuyển trợ lý; GV = đề nghị gửi giáo viên; TV = tự gửi tư vấn viên.
Câu không có trong bộ câu hỏi được tự gửi tư vấn viên.
Biến dùng trong câu trả lời: {hoc_phi} {lich_hoc} {tien_do} (chỉ phụ huynh), {nghi_le} {ten}
"""
import datetime as dt, re, unicodedata
import skills_run as S

COT_TL = ["Mã trợ lý", "Tên trợ lý", "Đối tượng", "Từ khóa chủ đề", "Khi không biết", "Chuyển tới"]
COT_HD = ["Mã trợ lý", "Đối tượng", "Câu hỏi", "Từ khóa", "Câu trả lời", "Chuyển tới"]
LE_TAN = "TL_CHUNG"
DA_GUI_TV = "Chúng tôi đã gửi câu hỏi đến tư vấn viên, bạn hãy chờ thông báo sớm nhất."
RIENG = ("{hoc_phi}", "{lich_hoc}", "{tien_do}")

def mau():
    tl = [
        [LE_TAN, "Lễ tân", "gv,ph,khach", "", "Mình chưa có câu trả lời cho câu này.", "GV"],
        ["TL_TUYENSINH", "Tư vấn ghi danh", "khach,ph", "đăng ký; ghi danh; học thử; nhập học; trình độ", "Câu này cần giáo viên tư vấn thêm.", "GV"],
        ["TL_HOCPHI", "Học phí", "ph,khach", "học phí; tiền; đóng phí; chuyển khoản", "Mình chưa có thông tin học phí cho câu này.", "GV"],
        ["TL_LICH", "Lịch học", "gv,ph", "lịch; buổi; nghỉ; đổi lịch; học bù; lễ", "Mình chưa có thông tin lịch cho câu này.", "GV"],
        ["TL_TIENDO", "Tiến độ", "gv,ph", "tiến độ; bài học; kết quả; luyện tập", "Giáo viên sẽ trả lời rõ hơn về việc học.", "GV"],
        ["TL_GIAOVU", "Giáo vụ", "gv", "dữ liệu; excel; tính năng; skill; giáo án; báo cáo", "Chưa có hướng dẫn cho câu này. Thêm vào sheet Chat_HoiDap.", ""],
    ]
    hd = [
        [LE_TAN, "gv,ph,khach", "Xin chào", "chào; hello; hi", "Chào {ten}! Bạn muốn hỏi về nội dung gì?", ""],
        ["TL_TUYENSINH", "khach,ph", "Làm sao để đăng ký học?", "đăng ký học; ghi danh; học thử", "Mình sẽ chuyển câu hỏi đến giáo viên để liên hệ tư vấn. Bạn hãy để lại số điện thoại trong tin nhắn gửi giáo viên.", "GV"],
        ["TL_HOCPHI", "ph", "Học phí tháng này bao nhiêu?", "học phí; tiền học", "{hoc_phi}", ""],
        ["TL_HOCPHI", "khach", "Học phí bao nhiêu?", "học phí; tiền học", "Học phí tùy trình độ, giáo viên sẽ báo cụ thể cho bạn.", "TV"],
        ["TL_LICH", "ph", "Lịch học của con thế nào?", "lịch học; học thứ mấy; mấy giờ", "{lich_hoc}", ""],
        ["TL_LICH", "gv,ph", "Khi nào lớp nghỉ lễ?", "nghỉ lễ; nghỉ tết", "{nghi_le}", ""],
        ["TL_LICH", "ph", "Tôi muốn xin nghỉ hoặc đổi lịch", "xin nghỉ; đổi lịch; học bù", "Bạn gửi ngày muốn nghỉ hoặc đổi cho giáo viên nhé.", "GV"],
        ["TL_TIENDO", "ph", "Con tôi học đến đâu rồi?", "tiến độ; học đến đâu; kết quả học", "{tien_do}", ""],
        ["TL_GIAOVU", "gv", "Cập nhật dữ liệu thế nào?", "cập nhật dữ liệu; sửa dữ liệu; nhập excel", "Vào tab Dữ liệu, sửa trong ô rồi bấm Lưu thay đổi, hoặc bấm Nhập Excel.", ""],
        ["TL_GIAOVU", "gv", "Soạn giáo án thế nào?", "giáo án; kế hoạch bài giảng", "Vào tab Tính năng, mục Giáo án tuần, bấm Chạy.", ""],
    ]
    return {"Chat_TroLy": {"columns": COT_TL, "rows": tl}, "Chat_HoiDap": {"columns": COT_HD, "rows": hd},
            "07_TuVanVien": {"columns": ["Mã TV", "Họ tên", "Email"], "rows": [["TV_01", "Tư vấn viên 1", ""]]}}

def chuan(s):
    s = unicodedata.normalize("NFD", str(s).lower()).replace("đ", "d")
    s = "".join(c for c in s if not unicodedata.combining(c))
    return " " + " ".join(re.findall(r"[a-z0-9]+", s)) + " "

def cho(row, vai): return vai in [x.strip().lower() for x in row["Đối tượng"].split(",")]
def tu_khoa(s): return [k for k in (chuan(x) for x in s.split(";")) if k.strip()]
def diem_tk(cau, ds): return sum(len(k.split()) * 2 for k in tu_khoa(ds) if k in cau)

def khop(cau, hd):
    """Điểm khớp giữa câu hỏi và một dòng hỏi đáp; dưới 2 coi như không khớp."""
    d = diem_tk(cau, hd["Từ khóa"])
    a, b = set(cau.split()), set(chuan(hd["Câu hỏi"]).split())
    giong = len(a & b) / len(a | b) if a | b else 0
    if chuan(hd["Câu hỏi"]) == cau: d += 20
    elif giong >= 0.5: d += 2 + 4 * giong
    elif d: d += giong
    return d

def noi_dung(db, who, bien):
    """Số liệu thật cho biến trong câu trả lời. db đã được lọc theo gia đình nếu là phụ huynh."""
    today = dt.date.today()
    if bien == "nghi_le":
        ds = [k for k in S.rows(db, "NghiLe") if (b := S.ngay(k["Đến ngày"])) and b >= today and S.ngay(k["Từ ngày"])]
        return "\n".join(f"{k['Tên lễ']}: từ {S.vn(S.ngay(k['Từ ngày']))} đến {S.vn(S.ngay(k['Đến ngày']))}." for k in ds) or "Chưa có lịch nghỉ lễ sắp tới."
    con = S.dang_hoc(db)
    if not con: return "Chưa thấy học viên đang học trong dữ liệu của bạn."
    if bien == "hoc_phi":
        y, m, days = S.thang_nam({"thang": f"{today:%Y-%m}"})
        le, _ = S.ngay_le(db)
        gia = {r["Trình độ"]: S.so(r["Đơn giá (VND/buổi)"].replace(".", "").replace(",", "")) for r in S.rows(db, "DonGia")}
        lines, tong = [], 0
        for h in con:
            g = gia.get(h["Trình độ"])
            n = sum(d.weekday() in S.thu_cua(db, h["Mã HV"]) and d not in le for d in days)
            if g is None: lines.append(f"{h['Họ tên']}: chưa có đơn giá."); continue
            tong += n * g
            lines.append(f"{h['Họ tên']}: {n} buổi x {S.tien(g)} = {S.tien(n * g)} VND")
        return f"Học phí tạm tính tháng {m}/{y}:\n" + "\n".join(lines) + f"\nTổng: {S.tien(tong)} VND (buổi xin nghỉ chưa trừ, giáo viên sẽ xác nhận)."
    if bien == "lich_hoc":
        lich = S.rows(db, "04_ThoiKhoaBieu")
        out = []
        for h in con:
            buoi = [r for r in lich if r["Mã HV"] == h["Mã HV"]]
            out.append(f"{h['Họ tên']}: " + (", ".join(f"{r['Thứ']} {r['Giờ bắt đầu']}" for r in buoi) or "chưa có lịch"))
        return "\n".join(out)
    out = []
    for h in con:
        rs = [r for r in S.rows(db, "05_TienDo") if r["Mã HV"] == h["Mã HV"] and S.ngay(r["Ngày"])]
        if not rs: out.append(f"{h['Họ tên']}: chưa có dữ liệu."); continue
        r = max(reversed(rs), key=lambda x: S.ngay(x["Ngày"]))
        out.append(f"{h['Họ tên']}: {r['Bài đã học']} ({S.vn(S.ngay(r['Ngày']))}), hoàn thành {r['% hoàn thành'] or '?'}%.")
    return "\n".join(out)

def dien(db, who, mau_tl):
    if who["role"] != "ph" and any(b in mau_tl for b in RIENG):
        return "Thông tin này chỉ xem được khi đăng nhập bằng mã phụ huynh."
    def thay(m):
        if m[1] == "ten": return who["name"]
        return noi_dung(db, who, m[1])
    return re.sub(r"\{(ten|hoc_phi|lich_hoc|tien_do|nghi_le)\}", thay, mau_tl)

def goi_y(db, who):
    return [h["Câu hỏi"] for h in S.rows(db, "Chat_HoiDap") if cho(h, who["role"]) and h["Mã trợ lý"] != LE_TAN][:4]

def tra_loi(db, who, cau_hoi):
    """Trả {agent, text, chuyen_gv}. Chỉ dùng trợ lý và câu trả lời dành cho đối tượng đang hỏi."""
    vai, cau = who["role"], chuan(cau_hoi)
    tro_ly = {t["Mã trợ lý"]: t for t in S.rows(db, "Chat_TroLy") if cho(t, vai)}
    ds = [h for h in S.rows(db, "Chat_HoiDap") if cho(h, vai) and h["Mã trợ lý"] in tro_ly]
    best = max(ds, key=lambda h: (khop(cau, h), h["Mã trợ lý"] != LE_TAN), default=None)
    if best and khop(cau, best) >= 2:
        tl, text, chuyen = tro_ly[best["Mã trợ lý"]], dien(db, who, best["Câu trả lời"]), best["Chuyển tới"].strip()
    else:
        # không có trong bộ câu hỏi: gửi tư vấn viên
        tl = max(tro_ly.values(), key=lambda t: diem_tk(cau, t["Từ khóa chủ đề"]), default=None)
        if not tl or not diem_tk(cau, tl["Từ khóa chủ đề"]): tl = tro_ly.get(LE_TAN, tl)
        return {"agent": tl["Tên trợ lý"] if tl else "Lễ tân", "text": DA_GUI_TV, "chuyen": "TV", "rieng": False}
    ten = tl["Tên trợ lý"]
    if chuyen in tro_ly and chuyen != tl["Mã trợ lý"]:       # chuyển sang trợ lý khác (một bước)
        khac = [h for h in ds if h["Mã trợ lý"] == chuyen]
        h2 = max(khac, key=lambda h: khop(cau, h), default=None)
        t2 = tro_ly[chuyen]
        them = dien(db, who, h2["Câu trả lời"]) if h2 and khop(cau, h2) >= 2 else DA_GUI_TV
        text, ten = f"{text}\n→ Chuyển cho {t2['Tên trợ lý']}:\n{them}", t2["Tên trợ lý"]
        chuyen = h2["Chuyển tới"].strip() if h2 and khop(cau, h2) >= 2 else "TV"
    chuyen = chuyen.upper()
    if chuyen == "GV" and vai == "gv": chuyen = ""
    # câu có điền số liệu (khác nguyên văn trong bộ câu hỏi) coi là riêng của gia đình
    rieng = vai == "ph" and text not in {h["Câu trả lời"] for h in ds}
    return {"agent": ten, "text": text, "chuyen": chuyen if chuyen in ("GV", "TV") else "", "rieng": rieng}

# ---------- Bộ câu hỏi (file Excel người dùng soạn) ----------
COT_BO = ["Đối tượng", "Chủ đề", "Câu hỏi", "Từ khóa", "Cách trả lời", "Chuyển cho ai"]
TEN_VAI = {"gv": "Giáo viên", "ph": "Phụ huynh", "khach": "Khách", "tv": "Tư vấn viên"}
VAI = {**{chuan(v): k for k, v in TEN_VAI.items()}, **{chuan(k): k for k in TEN_VAI}}

def xuat_bo(db):
    """Chat_HoiDap hiện tại -> các dòng theo mẫu dễ soạn."""
    ten = {t["Mã trợ lý"]: t["Tên trợ lý"] for t in S.rows(db, "Chat_TroLy")}
    def chuyen(c): return {"GV": "Giáo viên", "TV": "Tư vấn viên"}.get(c.strip().upper(), ten.get(c.strip(), ""))
    return [[", ".join(TEN_VAI.get(v.strip(), v.strip()) for v in h["Đối tượng"].split(",")), ten.get(h["Mã trợ lý"], h["Mã trợ lý"]),
             h["Câu hỏi"], h["Từ khóa"], h["Câu trả lời"], chuyen(h["Chuyển tới"]) or "Trả lời luôn"] for h in S.rows(db, "Chat_HoiDap")]

def nhap_bo(db, grid):
    """grid: dòng đầu là tiêu đề. Thay Chat_HoiDap, thêm trợ lý cho chủ đề mới. Sai một dòng thì không nhập gì."""
    grid = [[str(v).strip() for v in r] for r in grid]
    if not grid: raise ValueError("File trống.")
    thieu = [c for c in COT_BO if c not in grid[0] and c != "Từ khóa"]
    if thieu: raise ValueError("Thiếu cột: " + ", ".join(thieu))
    o = lambda r, c: r[grid[0].index(c)] if c in grid[0] and grid[0].index(c) < len(r) else ""
    tro_ly = [dict(zip(COT_TL, (r + [""] * 6)[:6])) for r in db["Chat_TroLy"]["rows"]]
    theo_ten = {chuan(t["Tên trợ lý"]): t for t in tro_ly}
    dong, loi = [], []
    for so, r in enumerate(grid[1:], 2):
        if not any(r): continue
        vai = [VAI.get(chuan(x)) for x in o(r, "Đối tượng").split(",") if x.strip()]
        chu_de, hoi, dap = o(r, "Chủ đề"), o(r, "Câu hỏi"), o(r, "Cách trả lời")
        if not vai or None in vai: loi.append(f"dòng {so}: Đối tượng phải là Giáo viên, Phụ huynh, Khách hoặc Tư vấn viên")
        elif not (chu_de and hoi and dap): loi.append(f"dòng {so}: thiếu Chủ đề, Câu hỏi hoặc Cách trả lời")
        else:
            t = theo_ten.get(chuan(chu_de))
            if not t:
                ma = "TL_" + "_".join(chuan(chu_de).split()).upper()
                t = dict(zip(COT_TL, [ma, chu_de, "", chu_de.lower(), "Câu này cần giáo viên trả lời thêm.", "GV"]))
                tro_ly.append(t); theo_ten[chuan(chu_de)] = t
            co = [x.strip() for x in t["Đối tượng"].split(",") if x.strip()]
            t["Đối tượng"] = ",".join(dict.fromkeys(co + vai))
            dong.append((so, t, ",".join(dict.fromkeys(vai)), hoi, o(r, "Từ khóa"), dap, o(r, "Chuyển cho ai")))
    hd = []
    for so, t, vai, hoi, tk, dap, chuyen in dong:
        c = chuan(chuyen)
        if c in (chuan(""), chuan("Trả lời luôn")): dich = ""
        elif c in (chuan("Giáo viên"), chuan("GV")): dich = "GV"
        elif c in (chuan("Tư vấn viên"), chuan("TV")): dich = "TV"
        elif c in theo_ten: dich = theo_ten[c]["Mã trợ lý"]
        else: loi.append(f"dòng {so}: 'Chuyển cho ai' phải là Trả lời luôn, Giáo viên, Tư vấn viên hoặc tên một chủ đề"); continue
        hd.append([t["Mã trợ lý"], vai, hoi, tk, dap, dich])
    if loi: raise ValueError("Chưa cập nhật gì. " + "; ".join(loi[:8]))
    if not hd: raise ValueError("Không có câu hỏi nào trong file.")
    key = lambda r: (chuan(r[2]), r[1])
    cu, moi = {key(r): r for r in db["Chat_HoiDap"]["rows"]}, {key(r): r for r in hd}
    tom_tat = (f"{len(hd)} câu hỏi: thêm {len(moi.keys() - cu.keys())}, sửa {sum(cu[k] != moi[k] for k in cu.keys() & moi.keys())}, "
               f"bỏ {len(cu.keys() - moi.keys())}")
    db["Chat_TroLy"] = {"columns": COT_TL, "rows": [[t[c] for c in COT_TL] for t in tro_ly]}
    db["Chat_HoiDap"] = {"columns": COT_HD, "rows": hd}
    return tom_tat

def chon_sheet(book):
    for grid in [book.get("BoCauHoi")] + list(book.values()):
        if grid and "Cách trả lời" in [str(v).strip() for v in grid[0]]: return grid
    raise ValueError("Không thấy sheet bộ câu hỏi (cần cột 'Cách trả lời').")
