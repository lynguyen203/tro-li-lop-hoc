"""Kiểm tra nhanh, dùng thư mục dữ liệu tạm: python3 test.py"""
import os, tempfile
os.environ["PIANO_DATA"] = tempfile.mkdtemp()
import app, xlsx, skills_run
app.init(); db = app.load()["sheets"]
assert [len(db[k]["rows"]) for k in ("01_GiaoVien","02_HocVien","03_PhuHuynh","04_ThoiKhoaBieu","05_TienDo","06_DangKyNghi")] == [2,12,5,36,30,6]
base = {"thang": "2026-12", "hom_nay": "2026-12-28", "tuan_tu": "2026-12-28"}
for k in skills_run.SKILLS:
    r = app.run_skill(app.nguoi_dung("gv", "gv_01"), k, base)
    print("OK", k, r["files"], "file")
_, html, files = skills_run.hoc_phi(db, base)
for tong in ("3.900.000", "2.600.000", "4.160.000", "1.560.000"): assert tong in html, tong
assert len(files) == 5
assert len(skills_run.lich_le(db, base)[2]) == 6   # 1 .ics + 5 nháp nghỉ lễ
book = xlsx.read(xlsx.write(db))
for name, s in db.items():
    got = [r + [""] * (len(s["columns"]) - len(r)) for r in book[name][1:]]
    assert book[name][0] == s["columns"] and got == s["rows"], name

# ---- phân quyền qua HTTP
import json, threading, urllib.request, urllib.error
srv = app.ThreadingHTTPServer(("127.0.0.1", 0), app.H)
threading.Thread(target=srv.serve_forever, daemon=True).start()
def goi(path, body=None, sid=""):
    tok, _, cookie = sid.partition("|")
    req = urllib.request.Request(f"http://127.0.0.1:{srv.server_port}{path}", headers={"X-Phien": tok, "Cookie": cookie},
                                 data=None if body is None else json.dumps(body).encode())
    try:
        with urllib.request.urlopen(req) as r: return r.status, r.read().decode("utf-8", "replace"), "\n".join(r.headers.get_all("Set-Cookie") or [])
    except urllib.error.HTTPError as e: return e.code, e.read().decode(), ""
def vao(role, value, cookie_cu=""):
    code, body, cookie = goi("/api/login", {"role": role, "value": value}, "|" + cookie_cu)
    moi = "; ".join(x.split(";")[0] for x in cookie.split("\n") if x)
    return code, f"{json.loads(body).get('phien', '')}|{'; '.join(filter(None, [cookie_cu, moi]))}"
def chay(sid, skill): return goi("/api/run", {"skill": skill, "params": base}, sid)
assert vao("gv", "GV_99")[0] == 401 and vao("ph", "GV_01")[0] == 401 and vao("khach", " ")[0] == 401
assert goi("/api/data")[0] == 401
for role, sai in (("gv", "GV_99"), ("ph", "PH_99")):
    assert "Tên đăng nhập không hợp lệ" in goi("/api/login", {"role": role, "value": sai})[1]
gv, ph, khach = vao("gv", "GV_01")[1], vao("ph", "ph_01")[1], vao("khach", "Lan")[1]
assert goi("/api/data", sid=gv)[0] == 200
for sid in (ph, khach):
    for path in ("/api/data", "/api/export.xlsx"): assert goi(path, sid=sid)[0] == 403, path
    assert goi("/api/save", {"sheet": "DonGia", "rev": 1, "rows": []}, sid)[0] == 403
assert goi("/api/log", sid=khach)[0] == 403 and goi("/api/guide", sid=khach)[0] == 403
for k in skills_run.SKILLS:
    assert chay(khach, k)[0] == 403, k
    assert chay(ph, k)[0] == (200 if k in app.QUYEN_CHAY["ph"] else 403), k
con = {r[1] for r in db["02_HocVien"]["rows"] if r[5] == "PH_01"}
khac = [r[1] for r in db["02_HocVien"]["rows"] if r[5] != "PH_01"]
for k in app.QUYEN_CHAY["ph"]:
    url = json.loads(chay(ph, k)[1])["url"]
    page = goi(url, sid=ph)[1]
    assert not [n for n in khac if n in page], (k, "lộ học viên khác")
    assert "PH_02" not in page and goi(url, sid=khach)[0] == 403
url_gv = json.loads(chay(gv, "piano-hoc-phi-phu-huynh")[1])["url"]
assert goi(url_gv, sid=ph)[0] == 403
assert all("(PH_01)" in r["user"] for r in json.loads(goi("/api/log", sid=ph)[1]))
# ---- chatbox
def hoi(sid, text): return json.loads(goi("/api/chat", {"text": text}, sid)[1])
m = hoi(ph, "Học phí tháng này bao nhiêu?")
assert m["tro_ly"] == "Học phí" and "Tổng:" in m["dap"] and not [n for n in khac if n in m["dap"]]
assert hoi(ph, "lịch học của con")["tro_ly"] == "Lịch học"
assert hoi(ph, "con tôi tiến độ ra sao")["tro_ly"] == "Tiến độ"
k = hoi(khach, "hoc phi bao nhieu")
assert k["trang_thai"] == "cho_tv" and "Tổng:" not in k["dap"]
assert hoi(khach, "con tôi học đến đâu rồi")["dap"].find("hoàn thành") < 0
assert hoi(gv, "cập nhật dữ liệu thế nào")["tro_ly"] == "Giáo vụ"
assert hoi(khach, "mèo ăn gì")["tro_ly"] == "Lễ tân"
trang = goi("/")[1]; assert f'content="{app.phien_ban()}"' in trang and json.loads(goi("/api/chat", sid=khach)[1])["ban"] == app.phien_ban()
# ---- tư vấn viên
tv = vao("tv", "tv_01")[1]
assert vao("tv", "TV_99")[0] == 401 and goi("/api/data", sid=tv)[0] == 403
assert chay(tv, "piano-hoc-phi-phu-huynh")[0] == 403 and goi("/api/chat", {"text": "a"}, tv)[0] == 403
def xemc(sid): return json.loads(goi("/api/chat", sid=sid)[1])
def cua(sid, mid, khoa="tin"): return [x for x in xemc(sid)[khoa] if x["id"] == mid]
u = hoi(khach, "mèo ăn gì vậy")
assert u["dap"] == app.chat.DA_GUI_TV and u["trang_thai"] == "cho_tv" and cua(tv, u["id"], "cho") and not cua(gv, u["id"], "cho")
assert goi("/api/chat/forward", {"id": u["id"]}, gv)[0] == 403
assert goi("/api/chat/reply", {"id": u["id"], "text": "x"}, gv)[0] == 403     # chưa chuyển cho giáo viên
assert goi("/api/chat/forward", {"id": u["id"]}, tv)[0] == 200
assert cua(khach, u["id"])[0]["trang_thai"] == "cho_gv" and cua(gv, u["id"], "cho") and not cua(tv, u["id"], "cho")
assert goi("/api/chat/reply", {"id": u["id"], "text": "Cô trả lời"}, gv)[0] == 200
assert cua(khach, u["id"])[0]["gv_dap"] == "Cô trả lời"
assert goi("/api/chat/reply", {"id": k["id"], "text": "Tư vấn trả lời"}, ph)[0] == 403
assert goi("/api/chat/reply", {"id": k["id"], "text": "Tư vấn trả lời"}, tv)[0] == 200
# phiên riêng 15 phút giữa khách và tư vấn viên
assert cua(khach, k["id"])[0]["tv_dap"] == "" and cua(khach, k["id"])[0]["phien"]
p = xemc(khach)["phien"][0]; assert p["moi"] and 880 < p["con_lai"] <= 900
assert [t["noi_dung"] for t in p["tin"]][-1] == "Tư vấn trả lời" and xemc(tv)["phien"][0]["id"] == p["id"]
assert goi("/api/chat/seen", {}, khach)[0] == 200 and not xemc(khach)["phien"][0]["moi"]
def gui(sid, t): return goi("/api/chat/phien/gui", {"id": p["id"], "text": t}, sid)[0]
assert gui(khach, "cho em hỏi thêm") == 200 and gui(tv, "dạ vâng") == 200
assert gui(gv, "x") == 403 and gui(ph, "x") == 403 and gui(vao("khach", "người lạ")[1], "x") == 403
assert len(xemc(tv)["phien"][0]["tin"]) == 4
assert goi("/api/chat/phien/dong", {"id": p["id"]}, khach)[0] == 409         # đang mở thì không đóng
pd = app.doc_phien(); pd[0]["het"] -= 16 * 60; app.ghi_phien(pd)
assert gui(khach, "x") == 409 and gui(tv, "x") == 409
for sid in (khach, tv):
    x = xemc(sid)["phien"][0]; assert x["dong"] and x["tin"] == []
    assert goi("/api/chat/phien/dong", {"id": p["id"]}, sid)[0] == 200 and xemc(sid)["phien"] == []
assert cua(khach, k["id"])[0]["phien_dong"]
ls = xemc(tv)["lich_su"]; assert {u["id"], k["id"]} <= {x["id"] for x in ls} and ls[0]["truoc"]
hoi(ph, "Học phí tháng này bao nhiêu?"); hoi(ph, "câu lạ của phụ huynh")
the = [x for x in xemc(tv)["cho"] if x["hoi"] == "câu lạ của phụ huynh"][0]
assert "không hiển thị" in the["truoc"]["dap"] and "Tổng:" not in json.dumps(the, ensure_ascii=False)
# quá 30 phút
w = hoi(khach, "con chó sủa thế nào")
assert not w["qua_han"] and goi("/api/chat/contact", {"id": w["id"], "lien_he": "a@b.vn"}, khach)[0] == 403
ds = app.doc_chat(); [m.update(moc=m["moc"] - 31 * 60) for m in ds if m["id"] == w["id"]]; app.ghi_chat(ds)
assert cua(khach, w["id"])[0]["qua_han"] and cua(tv, w["id"], "cho")[0]["qua_han"]
assert goi("/api/chat/contact", {"id": w["id"], "lien_he": "abc"}, khach)[0] == 400
assert goi("/api/chat/contact", {"id": w["id"], "lien_he": "0900000000"}, khach)[0] == 200
assert cua(tv, w["id"], "cho")[0]["lien_he"] == "0900000000"
# khách đăng nhập lại trên cùng trình duyệt vẫn thấy câu trả lời
gid = [c for c in khach.partition("|")[2].split("; ") if c.startswith("gid=")][0]
assert cua(vao("khach", "Lan", gid)[1], u["id"])
# hai tab cùng trình duyệt: tư vấn viên đăng nhập sau không làm hỏng tab khách
tab_khach = vao("khach", "Tab A")[1]
tab_tv = vao("tv", "TV_01", tab_khach.partition("|")[2])[1]
tab_khach = tab_khach.partition("|")[0] + "|" + tab_tv.partition("|")[2]
q = hoi(tab_khach, "câu hỏi từ tab khách")
assert q["user"] == "Tab A (khách)" and q["trang_thai"] == "cho_tv" and cua(tab_tv, q["id"], "cho")
khach2 = vao("khach", "Lan")[1]
assert json.loads(goi("/api/chat", sid=khach2)[1])["tin"] == [] and "cho" not in json.loads(goi("/api/chat", sid=ph)[1])
# cập nhật bộ câu hỏi từ Excel
def up(sid, grid):
    req = urllib.request.Request(f"http://127.0.0.1:{srv.server_port}/api/chat/update",
                                 data=xlsx.write({"BoCauHoi": {"columns": grid[0], "rows": grid[1:]}}))
    req.add_header("X-Phien", sid.partition("|")[0]); req.add_header("Cookie", sid.partition("|")[2])
    try:
        with urllib.request.urlopen(req) as r: return r.status, r.read().decode()
    except urllib.error.HTTPError as e: return e.code, e.read().decode()
bo = [app.chat.COT_BO] + app.chat.xuat_bo(app.load()["sheets"])
assert up(ph, bo)[0] == 403
code, body = up(gv, bo); assert code == 200 and "sửa 0, bỏ 0" in body, body
assert up(gv, bo + [["Ai đó", "Học phí", "a", "", "b", ""]])[0] == 400
code, body = up(gv, bo + [["Phụ huynh", "Đàn và thiết bị", "Nên mua đàn gì?", "mua đàn", "Đàn điện 88 phím.", "Trả lời luôn"]])
assert code == 200 and "thêm 1" in body, body
x = hoi(ph, "nên mua đàn gì"); assert x["tro_ly"] == "Đàn và thiết bị" and "88" in x["dap"]
# chuyển giữa hai trợ lý
tam = app.load()["sheets"]
tam["Chat_HoiDap"]["rows"].append(["TL_CHUNG", "khach", "thử chuyển", "thử chuyển", "Để mình chuyển.", "TL_TUYENSINH"])
r = app.chat.tra_loi(tam, {"role": "khach", "name": "x"}, "thử chuyển")
assert r["agent"] == "Tư vấn ghi danh" and "Chuyển cho" in r["text"]
goi("/api/logout", {}, gv); assert goi("/api/data", sid=gv)[0] == 401
srv.shutdown()
print("Tất cả kiểm tra đạt.")
