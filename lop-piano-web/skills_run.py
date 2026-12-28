"""Phần tự động của 6 skill lớp Piano. Mỗi hàm trả (tiêu đề, html, {tên file: nội dung})."""
import datetime as dt, html, re, calendar
from email.message import EmailMessage
from bai_hoc import danh_sach, quyet_dinh

E = lambda v: html.escape(str(v))
THU = {"Thứ 2": 0, "Thứ 3": 1, "Thứ 4": 2, "Thứ 5": 3, "Thứ 6": 4, "Thứ 7": 5, "Chủ nhật": 6}
TEN_THU = {v: k for k, v in THU.items()}

def rows(db, name):
    s = db[name]
    return [dict(zip(s["columns"], r)) for r in s["rows"] if any(str(v).strip() for v in r)]

def ngay(v):
    v = str(v).strip()
    for f in ("%Y-%m-%d", "%d/%m/%Y"):
        try: return dt.datetime.strptime(v, f).date()
        except ValueError: pass
    return None

def vn(d): return d.strftime("%d/%m/%Y")
def tien(n): return f"{n:,.0f}".replace(",", ".")

def so(v):
    try: return float(str(v).replace("%", "").replace(",", "."))
    except ValueError: return None

def bang(head, data):
    if not data: return "<p><i>Chưa có dữ liệu.</i></p>"
    return ("<table><tr>" + "".join(f"<th>{E(h)}</th>" for h in head) + "</tr>"
            + "".join("<tr>" + "".join(f"<td>{E(c)}</td>" for c in r) + "</tr>" for r in data) + "</table>")

def luu_y(ds):
    return "<h3>Cần xác nhận / lưu ý</h3><ul>" + "".join(f"<li>{E(x)}</li>" for x in ds) + "</ul>" if ds else ""

def mail(to, subject, body):
    m = EmailMessage()
    m["To"] = re.sub(r"[\r\n]", " ", to); m["Subject"] = re.sub(r"[\r\n]", " ", subject); m["X-Unsent"] = "1"
    m.set_content(body)
    return bytes(m)

def khoi_mail(ten, subject, body):
    return f"<div class='mail'><b>Gửi:</b> {E(ten)}<br><b>Tiêu đề:</b> {E(subject)}<pre>{E(body)}</pre></div>"

def dang_hoc(db): return [h for h in rows(db, "02_HocVien") if h["Trạng thái"].strip() == "Đang học"]
def theo(db, sheet, key): return {r[key]: r for r in rows(db, sheet)}

def ngay_le(db):
    out, loi = {}, []
    for k in rows(db, "NghiLe"):
        a, b = ngay(k["Từ ngày"]), ngay(k["Đến ngày"])
        if not a or not b or b < a or (b - a).days > 60:
            loi.append(f"Kỳ nghỉ '{k['Tên lễ']}' có ngày không hợp lệ, đã bỏ qua."); continue
        for i in range((b - a).days + 1): out[a + dt.timedelta(i)] = k["Tên lễ"]
    return out, loi

def thang_nam(p):
    y, m = map(int, p["thang"].split("-"))
    return y, m, [dt.date(y, m, d) for d in range(1, calendar.monthrange(y, m)[1] + 1)]

def thu_cua(db, ma): return {THU[r["Thứ"]] for r in rows(db, "04_ThoiKhoaBieu") if r["Mã HV"] == ma and r["Thứ"] in THU}

# 1. Học phí
def hoc_phi(db, p):
    y, m, days = thang_nam(p)
    le, note = ngay_le(db)
    gia = {r["Trình độ"]: so(r["Đơn giá (VND/buổi)"].replace(".", "").replace(",", "")) for r in rows(db, "DonGia")}
    ph = theo(db, "03_PhuHuynh", "Mã PH")
    nhom = {}
    for h in dang_hoc(db):
        thu = thu_cua(db, h["Mã HV"])
        n = sum(1 for d in days if d.weekday() in thu and d not in le)
        g = gia.get(h["Trình độ"])
        if g is None: note.append(f"{h['Mã HV']}: trình độ '{h['Trình độ']}' chưa có đơn giá."); continue
        if not n: note.append(f"{h['Mã HV']}: không có buổi nào theo thời khóa biểu.")
        nhom.setdefault(h["Mã PH"], []).append((h, n, g))
    for r in rows(db, "06_DangKyNghi"):
        d = ngay(r["Ngày xin nghỉ"])
        if d and (d.year, d.month) == (y, m) and r["Loại đăng ký"] == "Nghỉ học":
            note.append(f"{r['Mã HV']} xin nghỉ {vn(d)}: CHƯA trừ học phí, " + ("giáo viên sẽ xác nhận." if p.get("phu_huynh") else "cần bạn quyết định."))
    body, files, tong = "", {}, []
    for ma, ds in nhom.items():
        cha = ph.get(ma)
        if not cha: note.append(f"Không tìm thấy phụ huynh {ma}."); continue
        total = sum(n * g for _, n, g in ds)
        title = f"Học phí tháng {m} gửi phụ huynh {cha['Họ tên']}"
        t = bang(["Họ tên học sinh", "Tháng", "Số buổi học", "Học phí theo buổi", "Tổng cộng"],
                 [[h["Họ tên"], f"{m}/{y}", n, tien(g), tien(n * g)] for h, n, g in ds])
        body += f"<div class='page'><h2>{E(title)}</h2>{t}<p><b>Tổng tất cả: {tien(total)} VND</b></p></div>"
        lines = "\n".join(f"- {h['Họ tên']}: {n} buổi x {tien(g)} = {tien(n*g)} VND" for h, n, g in ds)
        files[f"HocPhi_{m}-{y}_{ma}.eml"] = mail(cha["Email"], title,
            f"Kính gửi {cha['Quan hệ']} {cha['Họ tên']},\n\nLớp Piano gửi học phí tháng {m}/{y}:\n{lines}\nTổng cộng: {tien(total)} VND\n\nTrân trọng.")
        tong.append([ma, cha["Họ tên"], ", ".join(h["Họ tên"] for h, _, _ in ds), tien(total)])
        if cha["Email"].endswith("@example.com"): note.append(f"{ma}: email là địa chỉ ví dụ, cần thay.")
    head = "<h3>Tổng hợp</h3>" + bang(["Mã PH", "Phụ huynh", "Học sinh", "Tổng (VND)"], tong) + luu_y(note)
    head += "<p class='noprint'>Bấm <b>In / Lưu PDF</b> để tạo PDF, mỗi phụ huynh một trang.</p>"
    return f"Học phí tháng {m}/{y}", head + body, files

# 2. Báo cáo và mail phụ huynh
def nhom_cua(db): return {r["Mã HV"]: r["Nhóm"] for r in rows(db, "04_ThoiKhoaBieu")}

def tien_do_thang(db, y, m):
    out = [r for r in rows(db, "05_TienDo") if (d := ngay(r["Ngày"])) and (d.year, d.month) == (y, m)]
    return sorted(out, key=lambda r: ngay(r["Ngày"]))

def bao_cao_nhom(db, y, m, days):
    le, note = ngay_le(db)
    nhom, td, lich = nhom_cua(db), tien_do_thang(db, y, m), rows(db, "04_ThoiKhoaBieu")
    hv = rows(db, "02_HocVien")
    out = []
    for g in ("Nhóm 1", "Nhóm 2", "Nhóm 3", "Nhóm 4"):
        ds = [h for h in hv if nhom.get(h["Mã HV"]) == g]
        hoc = {h["Mã HV"] for h in ds if h["Trạng thái"] == "Đang học"}
        thu = {THU[r["Thứ"]] for r in lich if r["Mã HV"] in hoc and r["Thứ"] in THU}
        buoi = [d for d in days if d.weekday() in thu]
        cap = [r for r in td if r["Mã HV"] in hoc]
        pct = [so(r["% hoàn thành"]) for r in cap if so(r["% hoàn thành"]) is not None]
        out.append([g, len(hoc), len(ds) - len(hoc), len(buoi), sum(d in le for d in buoi), len(cap),
                    f"{sum(pct)/len(pct):.0f}%" if pct else "chưa có dữ liệu"])
    return ("<h3>Báo cáo theo nhóm</h3>" + bang(["Nhóm", "Đang học", "Đã nghỉ", "Buổi theo lịch", "Buổi rơi vào nghỉ lễ", "Lượt cập nhật", "% TB"], out)
            + "<p><i>Chưa có sheet điểm danh: học/nghỉ chỉ suy ra từ lịch, trạng thái và kỳ nghỉ lễ.</i></p>" + luu_y(note))

def bao_cao_ph(db, p):
    y, m, days = thang_nam(p)
    td, ph, gv = tien_do_thang(db, y, m), theo(db, "03_PhuHuynh", "Mã PH"), None
    nhom, thieu = {}, []
    for h in dang_hoc(db):
        ds = [r for r in td if r["Mã HV"] == h["Mã HV"]]
        if ds: nhom.setdefault(h["Mã PH"], []).append((h, ds))
        else: thieu.append(f"{h['Mã HV']} {h['Họ tên']}: chưa có dữ liệu tiến độ trong tháng.")
    body, files = bao_cao_nhom(db, y, m, days) + luu_y(thieu) + "<h3>Nháp mail phụ huynh</h3>", {}
    for ma, ds in nhom.items():
        cha = ph.get(ma)
        if not cha: continue
        sub = f"Tiến độ học Piano tháng {m}/{y}"
        txt = f"Kính gửi {cha['Quan hệ']} {cha['Họ tên']},\n\nLớp Piano gửi tiến độ tháng {m}/{y}:\n"
        for h, rs in ds:
            txt += f"\n* {h['Họ tên']}\n"
            for r in rs:
                txt += (f"  - {vn(ngay(r['Ngày']))}: {r['Bài đã học']}, hoàn thành {r['% hoàn thành'] or 'chưa có dữ liệu'}%. "
                        f"Làm tốt: {r['Nội dung đã hoàn thành tốt'] or 'chưa có dữ liệu'}. "
                        f"Cần cải thiện: {r['Nội dung cần cải thiện'] or 'chưa có dữ liệu'}.\n")
        txt += "\nTrân trọng."
        body += khoi_mail(cha["Họ tên"], sub, txt)
        files[f"TienDo_{m}-{y}_{ma}.eml"] = mail(cha["Email"], sub, txt)
    return f"Báo cáo phụ huynh tháng {m}/{y}", body, files

# 3. Dashboard
def dashboard(db, p):
    y, m, days = thang_nam(p)
    chon, tat_ca = p.get("ma_hv", "").strip().upper(), rows(db, "05_TienDo")
    body = bao_cao_nhom(db, y, m, days) + "<h3>Tiến độ theo học viên</h3><div class='cards'>"
    for h in dang_hoc(db):
        if chon and h["Mã HV"] != chon: continue
        rs = sorted([r for r in tat_ca if r["Mã HV"] == h["Mã HV"] and ngay(r["Ngày"])], key=lambda r: ngay(r["Ngày"]))
        body += f"<div class='card'><b>{E(h['Mã HV'])} · {E(h['Họ tên'])}</b>"
        for r in rs[-6:]:
            v = max(0, min(100, so(r["% hoàn thành"]) or 0))
            body += (f"<div class='bar'><span>{ngay(r['Ngày']):%d/%m} {E(r['Bài đã học'])}</span><em>{E(r['% hoàn thành'] or '?')}%</em>"
                     f"<i><u style='width:{v}%'></u></i></div>")
        if rs:
            ct = next((r["Nội dung cần cải thiện"] for r in reversed(rs) if r["Nội dung cần cải thiện"]), "chưa có dữ liệu")
            body += f"<small>Cần cải thiện: {E(ct)}<br>Cập nhật gần nhất: {vn(ngay(rs[-1]['Ngày']))}</small>"
        if not any((ngay(r["Ngày"]).year, ngay(r["Ngày"]).month) == (y, m) for r in rs):
            body += "<p class='warn'>Chưa có cập nhật trong tháng</p>"
        body += "</div>"
    return f"Dashboard tháng {m}/{y}", body + "</div>", {}

# 4. Lịch và nghỉ lễ
def lich_le(db, p):
    y, m, days = thang_nam(p)
    le, note = ngay_le(db)
    active = {h["Mã HV"] for h in dang_hoc(db)}
    slot = {}
    for r in rows(db, "04_ThoiKhoaBieu"):
        if r["Mã HV"] in active and r["Thứ"] in THU:
            slot.setdefault((r["Nhóm"], THU[r["Thứ"]], r["Giờ bắt đầu"], r["Thời lượng"], r["Địa điểm/Hình thức"]), []).append(r["Mã HV"])
    ev, ics = [], ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//LopPiano//VN"]
    ic = lambda s: re.sub(r"[\r\n]+", " ", s).replace("\\", "\\\\").replace(",", "\\,").replace(";", "\\;")
    for d in days:
        if d in le: continue
        for (g, thu, gio, dai, noi), hvs in sorted(slot.items()):
            if d.weekday() != thu: continue
            a, b = re.match(r"(\d+)h(\d*)", gio), re.match(r"(\d+)h(\d*)", dai)
            if not a or not b: note.append(f"{g}: giờ '{gio}' / thời lượng '{dai}' không đọc được."); continue
            start = dt.datetime.combine(d, dt.time(int(a[1]), int(a[2] or 0)))
            end = start + dt.timedelta(hours=int(b[1]), minutes=int(b[2] or 0))
            ev.append([f"[{g}]", vn(d), TEN_THU[thu], gio, dai, noi, ", ".join(hvs)])
            ics += ["BEGIN:VEVENT", f"UID:{start:%Y%m%dT%H%M}-{g.replace(' ', '')}@lop-piano", f"DTSTAMP:{dt.datetime.utcnow():%Y%m%dT%H%M%SZ}",
                    f"DTSTART:{start:%Y%m%dT%H%M%S}", f"DTEND:{end:%Y%m%dT%H%M%S}", f"SUMMARY:{ic('['+g+']')}", f"LOCATION:{ic(noi)}", "END:VEVENT"]
    ics.append("END:VCALENDAR")
    files = {f"Lich_{m}-{y}.ics": "\r\n".join(ics).encode()}
    homnay = ngay(p.get("hom_nay", "")) or dt.date.today()
    ph, hv, gv = theo(db, "03_PhuHuynh", "Mã PH"), dang_hoc(db), rows(db, "01_GiaoVien")
    body = f"<h3>Xem trước {len(ev)} sự kiện tháng {m}/{y}</h3>" + bang(["Tiêu đề", "Ngày", "Thứ", "Giờ", "Thời lượng", "Địa điểm", "Học viên"], ev)
    body += "<h3>Thông báo nghỉ lễ</h3>" if p.get("phu_huynh") else "<h3>Nháp mail nghỉ lễ</h3>"
    co = False
    for i, k in enumerate(rows(db, "NghiLe")):
        a, b = ngay(k["Từ ngày"]), ngay(k["Đến ngày"])
        if not a or not b or a < homnay or (not p.get("tat_ca") and (a - homnay).days != 3): continue
        co = True
        body += f"<p><i>{E(k['Tên lễ'])}: ngày soạn nháp theo quy tắc là {vn(a - dt.timedelta(3))}.</i></p>"
        nghi = {r["Mã HV"] for r in rows(db, "04_ThoiKhoaBieu") if THU.get(r["Thứ"]) in {(a + dt.timedelta(j)).weekday() for j in range(min((b-a).days + 1, 7))}}
        for ma, c in ph.items():
            con = [h for h in hv if h["Mã PH"] == ma and h["Mã HV"] in nghi]
            if not con: continue
            sub = f"[Thông báo nghỉ lễ] Lớp Piano nghỉ {k['Tên lễ']} từ {vn(a)} đến {vn(b)}"
            txt = (f"Kính gửi {c['Quan hệ']} {c['Họ tên']},\n\nLớp Piano xin thông báo lớp sẽ nghỉ {k['Tên lễ']} từ ngày {vn(a)} đến ngày {vn(b)}.\n"
                   f"{k['Ghi chú']}\nHọc viên: {', '.join(h['Họ tên'] for h in con)}.\n\nTrân trọng,\n{gv[0]['Họ tên'] if gv else ''}")
            body += khoi_mail(c["Họ tên"], sub, txt)
            files[f"NghiLe{i+1}_{ma}.eml"] = mail(c["Email"], sub, txt)
    if not co: body += f"<p>Không có kỳ nghỉ nào cần soạn tính từ {vn(homnay)}.</p>"
    return f"Lịch và nghỉ lễ {m}/{y}", body + luu_y(note), files

# 5. Nhắc giáo viên
def nhac_gv(db, p):
    luong, gv = p.get("luong", "A"), rows(db, "01_GiaoVien")
    body, files, note = "", {}, []
    if luong == "C": gv = [g for g in gv if g["Mã GV"] == "GV_01"]
    td = rows(db, "05_TienDo")
    homnay = ngay(p.get("hom_nay", "")) or dt.date.today()
    dau_tuan = homnay - dt.timedelta(homnay.weekday())
    for g in gv:
        if luong == "A":
            sub, lines = "Nhắc cập nhật tiến độ học viên (05_TienDo)", []
            for h in dang_hoc(db):
                if h["Mã GV"] != g["Mã GV"]: continue
                ds = [d for r in td if r["Mã HV"] == h["Mã HV"] and (d := ngay(r["Ngày"]))]
                last = max(ds) if ds else None
                lines.append(f"- {h['Mã HV']} {h['Họ tên']}: {'gần nhất ' + vn(last) if last else 'chưa có dữ liệu'}")
                if not last or last < dau_tuan: note.append(f"{h['Mã HV']} {h['Họ tên']}: chưa có dòng tiến độ tuần này.")
            txt = "Vui lòng cập nhật 05_TienDo trong khung 8h-10h hôm nay cho:\n" + "\n".join(lines)
        elif luong == "B":
            sub, txt = "Nhắc cập nhật thời khóa biểu (04_ThoiKhoaBieu)", "Vui lòng cập nhật 04_ThoiKhoaBieu trước khi lịch được tạo vào ngày 1."
        else:
            sub, txt = "Nhắc cập nhật lịch nghỉ lễ (NghiLe_LopPiano)", "Vui lòng cập nhật lịch nghỉ lễ của tháng này."
        txt = f"Chào {g['Họ tên']},\n\n{txt}\n\nCảm ơn."
        body += khoi_mail(f"{g['Mã GV']} {g['Họ tên']}", sub, txt)
        files[f"Nhac_{luong}_{g['Mã GV']}.eml"] = mail(g["Email"], sub, txt)
    return "Nhắc giáo viên", body + luu_y(note), files

# 6. Giáo án tuần
def giao_an(db, p):
    start = ngay(p.get("tuan_tu", "")) or dt.date.today()
    start += dt.timedelta((7 - start.weekday()) % 7)
    le, note = ngay_le(db)
    ds, trung = danh_sach([r["Tên tài liệu"] for r in rows(db, "HocLieu")])
    anh_xa = {r["Tên bài trong 05_TienDo"].strip(): r["Tên tài liệu trong học liệu"].strip() for r in rows(db, "AnhXaBai")}
    if trung: note.append("Tên tài liệu trùng (tính là 1 bài): " + "; ".join(trung))
    chon, tong, chua, body = p.get("ma_hv", "").strip().upper(), [], [], ""
    for h in dang_hoc(db):
        if chon and h["Mã HV"] != chon: continue
        rs = [r for r in rows(db, "05_TienDo") if r["Mã HV"] == h["Mã HV"] and ngay(r["Ngày"])]
        last = max(reversed(rs), key=lambda r: ngay(r["Ngày"])) if rs else None
        td = {"bai": last["Bài đã học"], "pct": so(last["% hoàn thành"])} if last else {}
        loai, bai, tuan, ly_do = quyet_dinh({"tien_do": td}, ds, anh_xa)
        if not loai: chua.append([h["Mã HV"], h["Họ tên"], ly_do]); continue
        lich = [r for r in rows(db, "04_ThoiKhoaBieu") if r["Mã HV"] == h["Mã HV"] and r["Thứ"] in THU]
        buoi = []
        for w in range(tuan):
            mon = start + dt.timedelta(7 * w)
            cac = {mon + dt.timedelta(THU[r["Thứ"]]): (r["Giờ bắt đầu"], r["Thời lượng"]) for r in lich}
            for x in rows(db, "06_DangKyNghi"):
                if x["Mã HV"] != h["Mã HV"]: continue
                old, new = ngay(x["Ngày xin nghỉ"]), ngay(x["Ngày học mới"])
                dai = lich[0]["Thời lượng"] if lich else ""
                if x["Loại đăng ký"] in ("Nghỉ học", "Đổi lịch"): cac.pop(old, None)
                if x["Loại đăng ký"] == "Đổi lịch" and new and mon <= new < mon + dt.timedelta(7):
                    cac[new] = (x["Giờ học mới"], dai)
            buoi += [[w + 1, f"{TEN_THU[d.weekday()]}, {vn(d)}", g, l, ""] for d, (g, l) in sorted(cac.items()) if d not in le]
        tong.append([h["Mã HV"], h["Họ tên"], h["Mã GV"], bai, tuan])
        body += (f"<div class='page'><h3>{E(h['Mã HV'])} · {E(h['Họ tên'])} · {E(h['Trình độ'])}</h3>"
                 f"<p><b>Phần 1. Tiến độ gần nhất:</b> {E(last['Ngày'])}, {E(td['bai'])}, {E(last['% hoàn thành'])}%. "
                 f"Tốt: {E(last['Nội dung đã hoàn thành tốt'])}. Cần cải thiện: {E(last['Nội dung cần cải thiện'] or 'chưa có dữ liệu')}.</p>"
                 f"<p><b>Phần 2. Bài tuần tới:</b> {E(bai)}. {E(ly_do)}</p>" + bang(["Tuần", "Buổi", "Giờ", "Thời lượng", "Hoạt động (GV điền)"], buoi)
                 + "<p><b>Phần 3. Mục tiêu, bài tập, checklist:</b> ____________________</p><p>☐ Duyệt &nbsp; ☐ Cần sửa</p></div>")
    title = f"Kế hoạch tuần từ {vn(start)}"
    head = ("<p class='warn'>BẢN NHÁP - CHỜ GIÁO VIÊN PHÊ DUYỆT</p><h3>Tổng hợp</h3>" + bang(["Mã HV", "Họ tên", "GV", "Bài học tuần tới", "Số tuần"], tong))
    if chua:
        head += "<h3>Chưa soạn được</h3>" + bang(["Mã HV", "Họ tên", "Lý do"], chua)
        head += "<p class='noprint'>Nếu lý do là tên bài không có trong học liệu: vào <b>Dữ liệu → AnhXaBai</b>, thêm cặp tên tương ứng rồi chạy lại.</p>"
    doc = f"<html><meta charset='utf-8'><style>table{{border-collapse:collapse}}td,th{{border:1px solid #888;padding:4px}}</style><h1>{E(title)}</h1>{head}{body}</html>"
    return title, head + luu_y(note) + body, {f"KeHoachTuan_{start}_BanNhap.doc": doc.encode()} if body else {}

SKILLS = {
    "piano-hoc-phi-phu-huynh": {"ten": "Học phí tháng", "fn": hoc_phi, "fields": ["thang"],
        "prompt": "Dùng skill piano-hoc-phi-phu-huynh, tính học phí tháng {thang}, tạo PDF và nháp Gmail cho từng phụ huynh (không gửi)."},
    "piano-bao-cao-phu-huynh": {"ten": "Báo cáo & mail phụ huynh", "fn": bao_cao_ph, "fields": ["thang"],
        "prompt": "Dùng skill piano-bao-cao-phu-huynh cho tháng {thang}: nháp mail tiến độ và báo cáo nhóm lớp."},
    "piano-dashboard-bao-cao": {"ten": "Dashboard", "fn": dashboard, "fields": ["thang", "ma_hv"],
        "prompt": "Làm dashboard báo cáo tháng {thang} {ma_hv} theo skill piano-dashboard-bao-cao."},
    "piano-lich-va-nghi-le": {"ten": "Lịch & nghỉ lễ", "fn": lich_le, "fields": ["thang", "hom_nay", "tat_ca"],
        "prompt": "Dùng skill piano-lich-va-nghi-le: xem trước lịch [Nhóm n] tháng {thang} và nháp mail nghỉ lễ. Hỏi tôi trước khi tạo sự kiện Calendar."},
    "piano-nhac-nho-giao-vien": {"ten": "Nhắc giáo viên", "fn": nhac_gv, "fields": ["luong", "hom_nay"],
        "prompt": "Dùng skill piano-nhac-nho-giao-vien, luồng {luong}, tạo nháp Gmail (không gửi)."},
    "giao-an-tuan-hoc-vien": {"ten": "Giáo án tuần", "fn": giao_an, "fields": ["tuan_tu", "ma_hv"],
        "prompt": "Dùng skill giao-an-tuan-hoc-vien, soạn kế hoạch bài giảng tuần từ {tuan_tu} {ma_hv}: đọc học liệu, soạn bản nháp Word 3 phần."},
}
