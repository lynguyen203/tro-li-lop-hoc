#!/usr/bin/env python3
"""Cập nhật bộ câu hỏi cho website: python3 capnhat_hoidap.py <bo_cau_hoi.xlsx | .json> [tên người chạy]
File .json: danh sách các dòng, dòng đầu là tên cột."""
import json, sys
import app, chat, xlsx

def cap_nhat(grid, user):
    with app.LOCK:
        db = app.load()
        tom_tat = chat.nhap_bo(db["sheets"], grid)
        db["rev"] += 1; app.save(db)
    app.log(user, "Chạy skill", f"Cập nhật bộ câu hỏi: {tom_tat}")
    return tom_tat

if __name__ == "__main__":
    if len(sys.argv) < 2: sys.exit(__doc__)
    path = sys.argv[1]
    try:
        if path.lower().endswith(".json"):
            with open(path, encoding="utf-8") as f: grid = json.load(f)
        else:
            with open(path, "rb") as f: grid = chat.chon_sheet(xlsx.read(f.read()))
        app.init()
        print("Đã cập nhật.", cap_nhat(grid, sys.argv[2] if len(sys.argv) > 2 else "Claude (skill)"))
    except (ValueError, OSError) as e:
        sys.exit(f"LỖI: {e}")
