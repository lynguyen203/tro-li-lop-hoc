"""Đọc/ghi .xlsx bằng thư viện chuẩn (không cần cài thêm)."""
import io, re, zipfile, datetime as dt
import xml.etree.ElementTree as ET
from xml.sax.saxutils import escape, quoteattr

NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
R = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"

def _col(ref):
    n = 0
    for c in re.match(r"[A-Z]+", ref).group():
        n = n * 26 + ord(c) - 64
    return n - 1

def read(data):
    z = zipfile.ZipFile(io.BytesIO(data))
    if sum(i.file_size for i in z.infolist()) > 50_000_000:
        raise ValueError("File quá lớn")
    x = lambda p: ET.fromstring(z.read(p))
    ss = []
    if "xl/sharedStrings.xml" in z.namelist():
        ss = ["".join(t.text or "" for t in si.iter("{%s}t" % NS["m"])) for si in x("xl/sharedStrings.xml").findall("m:si", NS)]
    rels = {r.get("Id"): r.get("Target") for r in x("xl/_rels/workbook.xml.rels")}
    out = {}
    for s in x("xl/workbook.xml").find("m:sheets", NS):
        target = rels[s.get(R)].lstrip("/")
        rows = []
        for row in x(target if target.startswith("xl/") else "xl/" + target).iter("{%s}row" % NS["m"]):
            vals = []
            for c in row.findall("m:c", NS):
                i = _col(c.get("r")) if c.get("r") else len(vals)
                vals += [""] * (i + 1 - len(vals))
                v = c.find("m:v", NS)
                if c.get("t") == "s" and v is not None:
                    vals[i] = ss[int(v.text)]
                elif c.get("t") == "inlineStr":
                    vals[i] = "".join(t.text or "" for t in c.iter("{%s}t" % NS["m"]))
                elif v is not None:
                    vals[i] = v.text[:-2] if v.text.endswith(".0") else v.text
            rows.append(vals)
        out[s.get("name")] = rows
    return out

def serial_to_iso(v):
    if re.fullmatch(r"\d{5}(\.\d+)?", v):
        return (dt.date(1899, 12, 30) + dt.timedelta(days=int(float(v)))).isoformat()
    return v

def write(sheets):
    """Tạo .xlsx chuẩn (sharedStrings + styles) để Excel, Google Drive đều đọc được. Dòng tiêu đề in đậm, ô tự xuống dòng."""
    b = io.BytesIO()
    main, pkg = NS["m"], "http://schemas.openxmlformats.org/package/2006"
    od = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
    ct = "application/vnd.openxmlformats-officedocument.spreadsheetml."
    head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    ctrl = re.compile("[\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f]")
    strings, idx, total = [], {}, 0

    def col(j):
        s = ""
        while j:
            j, r = divmod(j - 1, 26)
            s = chr(65 + r) + s
        return s

    names, parts = list(sheets), []
    for n in names:
        sh = sheets[n]
        grid = [sh["columns"]] + sh["rows"]
        xml = head + f'<worksheet xmlns="{main}"><dimension ref="A1:{col(max(len(sh["columns"]), 1))}{len(grid)}"/>'
        cols = "".join(f'<col min="{j}" max="{j}" width="{w}" customWidth="1"/>' for j, w in enumerate(sh.get("widths", []), 1))
        xml += (f"<cols>{cols}</cols>" if cols else "") + "<sheetData>"
        for i, row in enumerate(grid, 1):
            xml += f'<row r="{i}">'
            for j, v in enumerate(row, 1):
                v = ctrl.sub("", str(v))
                if v not in idx:
                    idx[v] = len(strings); strings.append(v)
                total += 1
                xml += f'<c r="{col(j)}{i}" s="{1 if i == 1 else 2}" t="s"><v>{idx[v]}</v></c>'
            xml += "</row>"
        parts.append(xml + "</sheetData></worksheet>")

    styles = (head + f'<styleSheet xmlns="{main}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
              '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
              '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
              '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
              '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
              '<xf numFmtId="49" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/>'
              '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs>'
              '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>')
    with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
        over = lambda part, kind: f'<Override PartName="{part}" ContentType="{ct}{kind}+xml"/>'
        z.writestr("[Content_Types].xml", head + f'<Types xmlns="{pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
                   + over("/xl/workbook.xml", "sheet.main") + over("/xl/styles.xml", "styles") + over("/xl/sharedStrings.xml", "sharedStrings")
                   + "".join(over(f"/xl/worksheets/sheet{i+1}.xml", "worksheet") for i in range(len(names))) + "</Types>")
        z.writestr("_rels/.rels", head + f'<Relationships xmlns="{pkg}/relationships"><Relationship Id="rId1" Type="{od}/officeDocument" Target="xl/workbook.xml"/></Relationships>')
        z.writestr("xl/workbook.xml", head + f'<workbook xmlns="{main}" xmlns:r="{od}"><sheets>'
                   + "".join(f'<sheet name={quoteattr(n)} sheetId="{i+1}" r:id="rId{i+1}"/>' for i, n in enumerate(names)) + "</sheets></workbook>")
        k = len(names)
        z.writestr("xl/_rels/workbook.xml.rels", head + f'<Relationships xmlns="{pkg}/relationships">'
                   + "".join(f'<Relationship Id="rId{i+1}" Type="{od}/worksheet" Target="worksheets/sheet{i+1}.xml"/>' for i in range(k))
                   + f'<Relationship Id="rId{k+1}" Type="{od}/styles" Target="styles.xml"/><Relationship Id="rId{k+2}" Type="{od}/sharedStrings" Target="sharedStrings.xml"/></Relationships>')
        z.writestr("xl/styles.xml", styles)
        z.writestr("xl/sharedStrings.xml", head + f'<sst xmlns="{main}" count="{total}" uniqueCount="{len(strings)}">'
                   + "".join(f'<si><t xml:space="preserve">{escape(v)}</t></si>' for v in strings) + "</sst>")
        for i, xml in enumerate(parts):
            z.writestr(f"xl/worksheets/sheet{i+1}.xml", xml)
    return b.getvalue()
