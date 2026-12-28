#!/usr/bin/env python3
"""Trang quản lý lớp Piano. Chạy: python3 app.py  rồi mở http://localhost:8000"""
import argparse, datetime as dt, difflib, hashlib, json, os, re, secrets, shutil, threading, time
from http.cookies import SimpleCookie
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import unquote, quote, urlparse
import xlsx, skills_run, chat
from seed import seed

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA = os.environ.get("PIANO_DATA") or os.path.join(ROOT, "data")
OUT, BAK = os.path.join(DATA, "ket_qua"), os.path.join(DATA, "backup")
DB, LOG = os.path.join(DATA, "db.json"), os.path.join(DATA, "log.jsonl")
CHAT = os.path.join(DATA, "chat.json")
PHIEN_TV = os.path.join(DATA, "phien_tu_van.json")
LOCK = threading.RLock()
KIN = ("Email", "SĐT")
LAN = False
PHIEN = {}                       # mã phiên -> (vai trò, mã hoặc tên); mất khi tắt trang
QUYEN_CHAY = {"gv": set(skills_run.SKILLS), "ph": {"piano-hoc-phi-phu-huynh", "piano-lich-va-nghi-le"}, "khach": set(), "tv": set()}
PHUT_PHIEN = 15                  # thời lượng một phiên trò chuyện khách - tư vấn viên
CHO_PHUT = 30                    # quá số phút này chưa có phản hồi thì xin email/SĐT

def now(): return dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S")

def load():
    with open(DB, encoding="utf-8") as f: return json.load(f)

def save(db):
    if os.path.exists(DB):
        shutil.copy(DB, os.path.join(BAK, f"db_{dt.datetime.now():%Y%m%d_%H%M%S_%f}.json"))
    with open(DB + ".tmp", "w", encoding="utf-8") as f: json.dump(db, f, ensure_ascii=False, indent=1)
    os.replace(DB + ".tmp", DB)

def phien_ban():
    """Đổi khi file giao diện đổi: trang đang mở bản cũ sẽ tự tải lại."""
    return str(int(max(os.path.getmtime(os.path.join(ROOT, "static", n)) for n in os.listdir(os.path.join(ROOT, "static")))))

def init():
    for d in (DATA, OUT, BAK): os.makedirs(d, exist_ok=True)
    if not os.path.exists(DB): save({"rev": 1, "sheets": seed()})
    db = load()
    thieu = {k: v for k, v in chat.mau().items() if k not in db["sheets"]}
    if thieu:                      # dữ liệu từ bản cũ: thêm sheet chat, giữ nguyên phần còn lại
        db["sheets"].update(thieu); db["rev"] += 1; save(db)

def log(user, loai, noi_dung, link=""):
    with LOCK, open(LOG, "a", encoding="utf-8") as f:
        f.write(json.dumps({"luc": now(), "user": user, "loai": loai, "noi_dung": noi_dung, "link": link}, ensure_ascii=False) + "\n")

def diff(cols, old, new):
    an = lambda r: {c: ("***" if c in KIN and v else v) for c, v in zip(cols, r)}
    ten = lambda r: " / ".join(str(v) for v in r[:2])
    out = []
    sm = difflib.SequenceMatcher(a=[json.dumps(r) for r in old], b=[json.dumps(r) for r in new], autojunk=False)
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal": continue
        n = min(i2 - i1, j2 - j1)
        for k in range(n):
            a, b = old[i1 + k], new[j1 + k]
            ch = [f"{c}: {an(a)[c]!r} → {an(b)[c]!r}" + (" (đã đổi)" if c in KIN else "") for c, x, y in zip(cols, a, b) if x != y]
            out.append(f"sửa [{ten(b)}] " + "; ".join(ch))
        out += [f"xóa [{ten(r)}]" for r in old[i1 + n:i2]] + [f"thêm [{ten(r)}]" for r in new[j1 + n:j2]]
    return out

def nguoi_dung(vai, gia_tri):
    """Khớp với dữ liệu hiện có. Trả {role, code, name, label} hoặc None."""
    if vai == "khach":
        ten = " ".join(gia_tri.split())[:60]
        return {"role": vai, "code": "", "name": ten, "label": f"{ten} (khách)"} if ten else None
    if vai not in ("gv", "ph", "tv"): return None
    with LOCK: db = load()["sheets"]
    sheet, cot = {"gv": ("01_GiaoVien", "Mã GV"), "ph": ("03_PhuHuynh", "Mã PH"), "tv": ("07_TuVanVien", "Mã TV")}[vai]
    ma = gia_tri.strip().upper()
    for r in skills_run.rows(db, sheet):
        if ma and r[cot].strip().upper() == ma:
            return {"role": vai, "code": r[cot].strip(), "name": r["Họ tên"], "label": f"{r['Họ tên']} ({r[cot].strip()})"}
    return None

def cua_phu_huynh(db, ma):
    """Chỉ giữ dữ liệu của gia đình này trước khi chạy skill."""
    def loc(name, col, keep):
        s = db[name]; i = s["columns"].index(col)
        return {"columns": s["columns"], "rows": [r for r in s["rows"] if r[i].strip() in keep]}
    out = dict(db)
    out["02_HocVien"] = loc("02_HocVien", "Mã PH", {ma})
    con = {r[out["02_HocVien"]["columns"].index("Mã HV")].strip() for r in out["02_HocVien"]["rows"]}
    out["03_PhuHuynh"] = loc("03_PhuHuynh", "Mã PH", {ma})
    for n in ("04_ThoiKhoaBieu", "05_TienDo", "06_DangKyNghi"): out[n] = loc(n, "Mã HV", con)
    return out

def doc_chat():
    if not os.path.exists(CHAT): return []
    with open(CHAT, encoding="utf-8") as f: return json.load(f)

def ghi_chat(ds):
    with open(CHAT + ".tmp", "w", encoding="utf-8") as f: json.dump(ds, f, ensure_ascii=False, indent=1)
    os.replace(CHAT + ".tmp", CHAT)

def khoa_chat(who):
    """Mỗi người chỉ thấy hội thoại của mình. Khách tính theo lần đăng nhập."""
    return f"khach:{who['gid']}" if who["role"] == "khach" else f"{who['role']}:{who['code']}"

def db_chat(who):
    with LOCK: db = load()["sheets"]
    return cua_phu_huynh(db, who["code"]) if who["role"] == "ph" else db

def cau_hop_le(body):
    text = str(body.get("text", "")).strip()[:500]
    if not text: raise ValueError("Hãy nhập nội dung.")
    return text

def hoi(who, body):
    q = cau_hop_le(body)
    tl = chat.tra_loi(db_chat(who), who, q)
    m = {"id": secrets.token_hex(8), "khoa": khoa_chat(who), "user": who["label"], "luc": now(), "moc": time.time(), "hoi": q,
         "tro_ly": tl["agent"], "dap": tl["text"], "rieng": tl.get("rieng", False), "moi": False, "trang_thai": {"TV": "cho_tv", "GV": "goi_y_gv"}.get(tl["chuyen"], "xong"),
         "tv": "", "tv_dap": "", "gv": "", "gv_dap": "", "lien_he": ""}
    with LOCK: ghi_chat(doc_chat() + [m])
    log(who["label"], "Hỏi đáp", f"[{tl['agent']}] {q}" + (" → tư vấn viên" if tl["chuyen"] == "TV" else ""))
    return xem(m)

def xem(m):
    """Thêm cờ quá hạn: đang chờ mà quá CHO_PHUT kể từ lần phản hồi gần nhất."""
    cho = m["trang_thai"] in ("cho_tv", "cho_gv")
    return {**m, "qua_han": cho and time.time() - m.get("moc", time.time()) > CHO_PHUT * 60}

def doi_trang_thai(mid, dieu_kien, moi):
    with LOCK:
        ds = doc_chat()
        for m in ds:
            if m["id"] == mid and dieu_kien(m):
                m.update(moi); ghi_chat(ds); return m
    raise PermissionError("Không tìm thấy câu hỏi.")

# ---------- Phiên trò chuyện riêng: khách <-> tư vấn viên ----------
def doc_phien():
    if not os.path.exists(PHIEN_TV): return []
    with open(PHIEN_TV, encoding="utf-8") as f: return json.load(f)

def ghi_phien(ds):
    with open(PHIEN_TV + ".tmp", "w", encoding="utf-8") as f: json.dump(ds, f, ensure_ascii=False, indent=1)
    os.replace(PHIEN_TV + ".tmp", PHIEN_TV)

def dang_mo(p): return time.time() < p["het"]

def ben(who, p):
    """Người này là bên nào trong phiên: 'khach', 'tv' hoặc None."""
    if who["role"] == "khach" and p["khoa"] == khoa_chat(who): return "khach"
    if who["role"] == "tv" and p["tv"] == who["name"]: return "tv"
    return None

def phien_cua(who):
    out = []
    with LOCK: ds = doc_phien()
    for p in ds:
        b = ben(who, p)
        if not b or p[f"an_{b}"]: continue
        mo = dang_mo(p)
        out.append({"id": p["id"], "khach": p["khach"], "tv": p["tv"], "dong": not mo, "con_lai": max(0, int(p["het"] - time.time())),
                    "tin": p["tin"] if mo else [], "moi": mo and p[f"moi_{b}"]})     # hết phiên: đóng toàn bộ nội dung
    return out

def mo_phien(m, tv, tra_loi_tv):
    """Tư vấn viên trả lời khách: mở phiên mới, hoặc nối vào phiên đang mở của hai người."""
    with LOCK:
        ds = doc_phien()
        p = next((x for x in ds if x["khoa"] == m["khoa"] and x["tv"] == tv and dang_mo(x)), None)
        if not p:
            p = {"id": secrets.token_hex(8), "khoa": m["khoa"], "khach": m["user"], "tv": tv, "het": time.time() + PHUT_PHIEN * 60,
                 "tin": [], "moi_khach": False, "moi_tv": False, "an_khach": False, "an_tv": False}
            ds.append(p)
        p["tin"] += [{"ai": "khach", "noi_dung": m["hoi"], "luc": m["luc"]}, {"ai": "tv", "noi_dung": tra_loi_tv, "luc": now()}]
        p["moi_khach"] = True
        ghi_phien(ds)
        return p["id"]

def cho_nguoi_hoi(m, phien):
    """Câu đã tách sang phiên riêng thì không hiện lại câu trả lời ở khung trợ lý."""
    if not m.get("phien"): return xem(m)
    p = next((x for x in phien if x["id"] == m["phien"]), None)
    return {**xem(m), "tv_dap": "", "moi": False, "phien_dong": not (p and dang_mo(p))}

def cho_nhan_vien(m, ds):
    """Thẻ câu hỏi cho tư vấn viên/giáo viên, kèm câu trả lời hệ thống đã gửi người này trước đó.
    Câu trả lời chứa số liệu riêng của gia đình thì không hiển thị."""
    def an(x):
        rieng = x.get("rieng", x["khoa"].startswith("ph:"))
        return "(thông tin riêng của gia đình, không hiển thị)" if rieng else x["dap"]
    truoc = [x for x in ds[:ds.index(m)] if x["khoa"] == m["khoa"]]
    return {**xem(m), "dap": an(m), "truoc": {"hoi": truoc[-1]["hoi"], "dap": truoc[-1].get("tv_dap") or truoc[-1].get("gv_dap") or an(truoc[-1])} if truoc else None}

def run_skill(who, ten, params):
    sk = skills_run.SKILLS[ten]
    if ten not in QUYEN_CHAY[who["role"]]: raise PermissionError("Tài khoản này chưa được chạy tính năng đó.")
    user = who["label"]
    p = {k: params[k] for k in sk["fields"] if k in params}
    with LOCK: db = load()["sheets"]
    try:
        if who["role"] == "ph":
            title, body, files = sk["fn"](cua_phu_huynh(db, who["code"]), {**p, "phu_huynh": True})
        else:
            title, body, files = sk["fn"](db, p)
    except Exception as e:
        log(user, "Chạy skill", f"{sk['ten']}: LỖI {type(e).__name__}: {e}")
        raise ValueError(f"Không chạy được, kiểm tra dữ liệu/tham số ({type(e).__name__}: {e})")
    rid = f"{dt.datetime.now():%Y%m%d_%H%M%S_%f}"
    os.makedirs(os.path.join(OUT, rid))
    with open(os.path.join(OUT, rid, "owner"), "w", encoding="utf-8") as f: f.write(f"{who['role']}:{who['code']}")
    for n, content in files.items():
        with open(os.path.join(OUT, rid, re.sub(r"[^\w.\-]", "_", n)), "wb") as f: f.write(content)
    safe = lambda n: re.sub(r"[^\w.\-]", "_", n)
    links = "".join(f"<a download href='/ket_qua/{rid}/{quote(safe(n))}'>⬇ {skills_run.E(n)}</a> " for n in files)
    page = ("<!doctype html><meta charset='utf-8'><link rel='stylesheet' href='/static/report.css'>"
            f"<title>{skills_run.E(title)}</title><h1>{skills_run.E(title)}</h1>"
            f"<p class='meta'>Người chạy: {skills_run.E(user)} · {now()} · skill {ten}</p>"
            + (f"<div class='files noprint'>{links}</div>" if links else "") + body)
    with open(os.path.join(OUT, rid, "index.html"), "w", encoding="utf-8") as f: f.write(page)
    url = f"/ket_qua/{rid}/index.html"
    log(user, "Chạy skill", f"{sk['ten']} ({', '.join(f'{k}={v}' for k, v in p.items() if v not in ('', False))}) → {len(files)} file", url)
    return {"url": url, "title": title, "files": len(files)}

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def send(self, code, body, ctype="application/json; charset=utf-8", extra=()):
        if not isinstance(body, bytes): body = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        for k, v in (("Content-Type", ctype), ("Content-Length", str(len(body))), ("X-Content-Type-Options", "nosniff"),
                     ("Cache-Control", "no-store")) + tuple(extra):
            self.send_header(k, v)
        self.end_headers(); self.wfile.write(body)

    def host_ok(self):  # chặn website lạ gọi vào máy (DNS rebinding)
        return LAN or (self.headers.get("Host", "").rsplit(":", 1)[0] in ("localhost", "127.0.0.1"))

    def file(self, path, extra=()):
        types = {".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".eml": "message/rfc822",
                 ".ics": "text/calendar", ".doc": "application/msword", ".md": "text/plain"}
        with open(path, "rb") as f:
            self.send(200, f.read(), types.get(os.path.splitext(path)[1], "application/octet-stream") + "; charset=utf-8", extra)

    def nguoi_tu_ma(self, sid):
        p = PHIEN.get(sid)
        who = nguoi_dung(*p) if p else None
        if who:
            c = SimpleCookie(self.headers.get("Cookie", ""))
            ma = c["gid"].value if "gid" in c else sid               # gid: nhận lại khách trên cùng trình duyệt
            who["gid"] = hashlib.sha256((ma + "|" + who["name"]).encode()).hexdigest()[:16]
        return who

    def phien(self):
        """Người đăng nhập của TAB đang gọi (header X-Phien), nên nhiều tab dùng nhiều vai cùng lúc được."""
        return self.nguoi_tu_ma(self.headers.get("X-Phien", ""))

    def phien_trinh_duyet(self):
        """Mở file trực tiếp (iframe, tải về) không gửi được header: xét các phiên trong cookie."""
        c = SimpleCookie(self.headers.get("Cookie", ""))
        return [w for k, v in c.items() if k.startswith("sid_") if (w := self.nguoi_tu_ma(v.value))]

    def nhat_ky(self, who):
        rs = []
        if os.path.exists(LOG):
            with open(LOG, encoding="utf-8") as f: rs = [json.loads(l) for l in f if l.strip()]
        if who["role"] != "gv": rs = [r for r in rs if r["user"] == who["label"]]
        return rs[::-1][:1000]

    def do_GET(self):
        if not self.host_ok(): return self.send(403, {"error": "Host không hợp lệ"})
        p = unquote(urlparse(self.path).path)
        if p == "/":
            with open(os.path.join(ROOT, "static", "index.html"), encoding="utf-8") as f:
                trang = f.read().replace("</head>", f'<meta name="ban" content="{phien_ban()}"></head>', 1)
            return self.send(200, trang.encode(), "text/html; charset=utf-8")
        if m := re.fullmatch(r"/static/([\w\-]+\.(css|js))", p):
            return self.file(os.path.join(ROOT, "static", m[1]))
        cam = self.send
        if m := re.fullmatch(r"/ket_qua/(\d+_\d+_\d+)/([\w\-]+\.\w+)", p):
            f, chu = os.path.join(OUT, m[1], m[2]), os.path.join(OUT, m[1], "owner")
            ds = self.phien_trinh_duyet()
            if not ds: return cam(401, {"error": "Chưa đăng nhập"})
            owner = open(chu, encoding="utf-8").read() if os.path.isfile(chu) else ""
            if not any(w["role"] == "gv" or owner == f"{w['role']}:{w['code']}" for w in ds):
                return cam(403, {"error": "Bạn không có quyền xem kết quả này"})
            if os.path.isfile(f):
                return self.file(f, [("Content-Security-Policy", "default-src 'none'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com")])
            return cam(404, {"error": "Không tìm thấy"})
        if p == "/api/export.xlsx":
            if not any(w["role"] == "gv" for w in self.phien_trinh_duyet()): return cam(403, {"error": "Chỉ giáo viên được xem dữ liệu"})
            with LOCK: data = xlsx.write(load()["sheets"])
            return self.send(200, data, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                             [("Content-Disposition", "attachment; filename=LopPiano_DuLieu.xlsx")])
        who = self.phien()
        if not who: return self.send(401, {"error": "Chưa đăng nhập"})
        role = who["role"]
        if p == "/api/me": return self.send(200, who)
        if p == "/api/chat":
            with LOCK: ds = doc_chat()
            with LOCK: pd = doc_phien()
            out = {"tin": [cho_nguoi_hoi(m, pd) for m in ds if m["khoa"] == khoa_chat(who)][-30:], "goi_y": chat.goi_y(db_chat(who), who),
                   "phien": phien_cua(who), "ban": phien_ban()}
            if role in ("gv", "tv"): out["cho"] = [cho_nhan_vien(m, ds) for m in ds if m["trang_thai"] == f"cho_{role}"]
            if role == "tv": out["lich_su"] = [cho_nhan_vien(m, ds) for m in ds if m.get("tv") == who["name"]][-20:][::-1]
            return self.send(200, out)
        if p == "/api/skills":
            return self.send(200, [{"id": k, "ten": v["ten"], "fields": v["fields"], "prompt": v["prompt"] if role == "gv" else "",
                                    "duoc_chay": k in QUYEN_CHAY[role]} for k, v in skills_run.SKILLS.items()])
        if p == "/api/summary":
            with LOCK: db = load()["sheets"]
            out = {"hoc_vien": len(skills_run.dang_hoc(cua_phu_huynh(db, who["code"]) if role == "ph" else db))}
            if role == "gv": out["bang"] = len(db)
            if role != "khach": out["luot_chay"] = sum(r["loai"] == "Chạy skill" for r in self.nhat_ky(who))
            return self.send(200, out)
        if p == "/api/log" and role != "khach": return self.send(200, self.nhat_ky(who))
        if p == "/api/guide" and role != "khach":
            with open(os.path.join(ROOT, "HUONG_DAN.md"), encoding="utf-8") as f: return self.send(200, {"md": f.read()})
        if p == "/api/data":
            if role != "gv": return cam(403, {"error": "Chỉ giáo viên được xem dữ liệu"})
            with LOCK: return self.send(200, load())
        if p in ("/api/log", "/api/guide"): return cam(403, {"error": "Khách không xem được mục này"})
        self.send(404, {"error": "Không tìm thấy"})

    def do_POST(self):
        origin = self.headers.get("Origin")
        if not self.host_ok() or (origin and urlparse(origin).netloc != self.headers.get("Host")):
            return self.send(403, {"error": "Yêu cầu bị từ chối"})
        try:
            n = int(self.headers.get("Content-Length", 0))
            if n > 10_000_000: return self.send(413, {"error": "File quá lớn"})
            raw = self.rfile.read(n)
            if self.path == "/api/login":
                body = json.loads(raw)
                vai, gia_tri = str(body.get("role", "")), str(body.get("value", ""))
                who = nguoi_dung(vai, gia_tri)
                if not who:
                    return self.send(401, {"error": "Tên đăng nhập không hợp lệ" if vai != "khach" else "Hãy nhập tên."})
                sid = secrets.token_urlsafe(32)
                PHIEN[sid] = (vai, who["code"] or who["name"])
                log(who["label"], "Đăng nhập", "vào trang")
                cookie = [("Set-Cookie", f"sid_{secrets.token_hex(6)}={sid}; Path=/; HttpOnly; SameSite=Strict")]
                if vai == "khach" and "gid" not in SimpleCookie(self.headers.get("Cookie", "")):
                    cookie.append(("Set-Cookie", f"gid={secrets.token_urlsafe(24)}; Path=/; Max-Age=2592000; HttpOnly; SameSite=Strict"))
                return self.send(200, {**who, "phien": sid}, extra=cookie)
            if self.path == "/api/logout":
                sid = self.headers.get("X-Phien", "")
                PHIEN.pop(sid, None)
                c = SimpleCookie(self.headers.get("Cookie", ""))
                xoa = [("Set-Cookie", f"{k}=; Path=/; Max-Age=0") for k, v in c.items() if k.startswith("sid_") and v.value == sid]
                return self.send(200, {"ok": True}, extra=xoa)
            who = self.phien()
            if not who: return self.send(401, {"error": "Chưa đăng nhập"})
            user = who["label"]
            if self.path in ("/api/save", "/api/import") and who["role"] != "gv":
                return self.send(403, {"error": "Chỉ giáo viên được sửa dữ liệu"})
            if self.path == "/api/import": return self.send(200, self.do_import(user, raw))
            if self.path == "/api/chat/update":
                if who["role"] != "gv": return self.send(403, {"error": "Chỉ giáo viên được cập nhật bộ câu hỏi"})
                grid = chat.chon_sheet(xlsx.read(raw))
                with LOCK:
                    db = load(); tom_tat = chat.nhap_bo(db["sheets"], grid); db["rev"] += 1; save(db)
                log(user, "Chạy skill", f"Cập nhật bộ câu hỏi: {tom_tat}")
                return self.send(200, {"tom_tat": tom_tat})
            body = json.loads(raw or b"{}")
            if self.path == "/api/chat":
                if who["role"] == "tv": return self.send(403, {"error": "Tư vấn viên trả lời ở mục Chờ trả lời"})
                return self.send(200, hoi(who, body))
            mid, cua_toi = body.get("id"), lambda m: m["khoa"] == khoa_chat(who)
            if self.path == "/api/chat/seen":          # người hỏi đã xem câu trả lời mới
                with LOCK:
                    ds = doc_chat()
                    for m in ds:
                        if m["khoa"] == khoa_chat(who): m["moi"] = False
                    ghi_chat(ds)
                    pd = doc_phien()
                    for p in pd:
                        if b := ben(who, p): p[f"moi_{b}"] = False
                    ghi_phien(pd)
                return self.send(200, {"ok": True})
            if self.path in ("/api/chat/phien/gui", "/api/chat/phien/dong"):
                gui = self.path.endswith("gui")
                text = cau_hop_le(body) if gui else ""
                with LOCK:
                    pd = doc_phien()
                    p = next((p for p in pd if p["id"] == mid and ben(who, p)), None)
                    if not p: return self.send(403, {"error": "Bạn không ở trong phiên này"})
                    b = ben(who, p)
                    if gui:
                        if not dang_mo(p): return self.send(409, {"error": "Phiên đã kết thúc, hãy bắt đầu phiên mới."})
                        p["tin"].append({"ai": b, "noi_dung": text, "luc": now()})
                        p["moi_tv" if b == "khach" else "moi_khach"] = True
                    else:
                        if dang_mo(p): return self.send(409, {"error": "Phiên vẫn đang mở."})
                        p[f"an_{b}"] = True
                    ghi_phien(pd)
                if gui: log(user, "Hỏi đáp", f"nhắn trong phiên {p['khach']} - {p['tv']}")
                return self.send(200, {"ok": True})
            if self.path == "/api/chat/send":          # người hỏi chuyển câu hỏi cho giáo viên
                them = str(body.get("them", "")).strip()[:300]
                m = doi_trang_thai(mid, lambda m: cua_toi(m) and m["trang_thai"] == "goi_y_gv",
                                   {"trang_thai": "cho_gv", "them": them, "moc": time.time()})
                log(user, "Hỏi đáp", f"chuyển giáo viên: {m['hoi']}")
                return self.send(200, xem(m))
            if self.path == "/api/chat/forward":       # tư vấn viên chuyển cho giáo viên
                if who["role"] != "tv": return self.send(403, {"error": "Chỉ tư vấn viên được chuyển câu hỏi"})
                m = doi_trang_thai(mid, lambda m: m["trang_thai"] == "cho_tv",
                                   {"trang_thai": "cho_gv", "tv": who["name"], "moc": time.time(), "moi": True})
                log(user, "Hỏi đáp", f"chuyển giáo viên câu của {m['user']}: {m['hoi']}")
                return self.send(200, xem(m))
            if self.path == "/api/chat/reply":
                vai = who["role"]
                if vai not in ("gv", "tv"): return self.send(403, {"error": "Bạn không được trả lời câu hỏi này"})
                m = doi_trang_thai(mid, lambda m: m["trang_thai"] == f"cho_{vai}",
                                   {"trang_thai": f"{vai}_da_dap", f"{vai}_dap": cau_hop_le(body), vai: who["name"], "moi": True})
                if vai == "tv" and m["khoa"].startswith("khach:"):
                    pid = mo_phien(m, who["name"], m["tv_dap"])
                    m = doi_trang_thai(mid, lambda m: True, {"phien": pid, "moi": False})
                log(user, "Hỏi đáp", f"trả lời {m['user']}: {m['hoi']}")
                return self.send(200, xem(m))
            if self.path == "/api/chat/contact":       # để lại email/SĐT khi quá hạn
                lh = str(body.get("lien_he", "")).strip()[:100]
                if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+|\+?[\d .\-]{8,15}", lh):
                    raise ValueError("Hãy nhập email hoặc số điện thoại hợp lệ.")
                m = doi_trang_thai(mid, lambda m: cua_toi(m) and xem(m)["qua_han"], {"lien_he": lh})
                log(user, "Hỏi đáp", f"để lại liên hệ cho câu: {m['hoi']}")
                return self.send(200, xem(m))
            if self.path == "/api/run":
                return self.send(200, run_skill(who, body["skill"], body.get("params", {})))
            if self.path == "/api/save":
                with LOCK:
                    db = load(); s = db["sheets"][body["sheet"]]
                    if body["rev"] != db["rev"]:
                        return self.send(409, {"error": "Người khác vừa lưu dữ liệu. Tải lại trang rồi sửa lại."})
                    new = [[str(v) for v in r] for r in body["rows"]]
                    if any(len(r) != len(s["columns"]) for r in new): raise ValueError("Sai số cột")
                    ch = diff(s["columns"], s["rows"], new)
                    if ch:
                        s["rows"] = new; db["rev"] += 1; save(db)
                        log(user, "Sửa dữ liệu", f"{body['sheet']}: " + " | ".join(ch[:20]) + (f" … (+{len(ch)-20})" if len(ch) > 20 else ""))
                    return self.send(200, {"rev": db["rev"], "changes": len(ch)})
            self.send(404, {"error": "Không tìm thấy"})
        except PermissionError as e:
            self.send(403, {"error": str(e)})
        except Exception as e:
            self.send(400, {"error": str(e)})

    def do_import(self, user, raw):
        book = xlsx.read(raw)
        with LOCK:
            db = load(); done = []
            for name, grid in book.items():
                s = db["sheets"].get(name)
                if not s or not grid: continue
                head = [h.strip() for h in grid[0]]
                if not set(head) & set(s["columns"]): continue
                missing = [c for c in s["columns"] if c not in head]
                if missing: raise ValueError(f"Sheet {name} thiếu cột: {', '.join(missing)}. Chưa nhập gì.")
                idx = [head.index(c) for c in s["columns"]]
                rows = [[r[i] if i < len(r) else "" for i in idx] for r in grid[1:]]
                for j, c in enumerate(s["columns"]):
                    if c in ("Ngày", "Từ ngày", "Đến ngày", "Ngày xin nghỉ", "Ngày học mới"):
                        for r in rows: r[j] = xlsx.serial_to_iso(r[j])
                s["rows"] = [r for r in rows if any(v.strip() for v in r)]
                done.append(f"{name} ({len(s['rows'])} dòng)")
            if not done: raise ValueError("Không có sheet nào khớp tên (01_GiaoVien, 02_HocVien, ...).")
            db["rev"] += 1; save(db)
        log(user, "Nhập Excel", ", ".join(done))
        return {"done": done, "rev": db["rev"]}

if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--port", type=int, default=8000)
    a.add_argument("--lan", action="store_true", help="cho máy khác cùng Wi-Fi truy cập (không có mật khẩu)")
    a = a.parse_args(); LAN = a.lan
    init()
    try:
        srv = ThreadingHTTPServer(("0.0.0.0" if LAN else "127.0.0.1", a.port), H)
    except OSError:
        raise SystemExit(f"KHÔNG khởi động được: cổng {a.port} đang có một trang khác chạy (có thể là bản cũ). "
                         "Đóng cửa sổ Terminal đó (hoặc bấm Ctrl+C) rồi chạy lại.")
    print(f"Trang lớp Piano: http://localhost:{a.port}   (Ctrl+C để dừng)")
    srv.serve_forever()
