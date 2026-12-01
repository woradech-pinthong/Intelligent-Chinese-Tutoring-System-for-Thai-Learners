# -*- coding: utf-8 -*-
"""แปลงหน้าของไฟล์ผังฐานข้อมูล (.drawio) เป็นภาพ PNG โดยวาดตามพิกัดกล่องและเส้นที่อยู่ในไฟล์
ไม่เพิ่ม ไม่ลบ และไม่ย้ายตารางหรือเส้น · ข้อความหัวเรื่องและคำอธิบายสัญลักษณ์ของแต่ละหน้า (ช่อง title กับ legend) ไม่วาด
เพราะในเล่มใช้ชื่อภาพและคำอธิบายในเนื้อหาแทน
ใช้ได้กับผังที่กล่องเป็น swimlane มีแถวข้อความซ้อนข้างใน และเส้นกำหนดจุดหักไว้ครบ (แบบที่ไฟล์นี้ใช้)

วิธีรัน (จากโฟลเดอร์โปรเจกต์ · ต้องมี pip install pymupdf และฟอนต์ TH Sarabun New ในเครื่อง):
  python scripts/render_er_drawio.py "docs/08_สเปค-พัฒนา/ผังฐานข้อมูล.drawio" "docs/01_เอกสารโครงงาน/เล่ม-รูป" 0-6
ได้ไฟล์ ผังER-หน้า0.png ถึง ผังER-หน้า6.png (กว้างอย่างน้อย 2400 จุดภาพ)
"""
import os, re, sys, math, html
import xml.etree.ElementTree as ET
import fitz

SRC, OUTDIR = sys.argv[1], sys.argv[2]
PAGES = sys.argv[3] if len(sys.argv) > 3 else "0-6"
MIN_W = 2400
# ฟอนต์อาจติดตั้งแบบทั้งเครื่องหรือเฉพาะผู้ใช้ จึงหาทั้งสองที่
FONTDIR = next(d for d in [os.path.expandvars(r"%LOCALAPPDATA%\Microsoft\Windows\Fonts"), r"C:\Windows\Fonts"]
               if os.path.exists(os.path.join(d, "THSarabunNew.ttf")))
# คัดลอกฟอนต์ 4 แบบไปโฟลเดอร์ชั่วคราวด้วยชื่อสั้น เพราะตัววาดหาไฟล์ที่ชื่อมีช่องว่างไม่เจอ
import shutil, tempfile
_FD = tempfile.mkdtemp(prefix="erfont")
for _src, _dst in [("THSarabunNew.ttf", "sb.ttf"), ("THSarabunNew Bold.ttf", "sbb.ttf"),
                   ("THSarabunNew Italic.ttf", "sbi.ttf"), ("THSarabunNew BoldItalic.ttf", "sbbi.ttf")]:
    shutil.copyfile(os.path.join(FONTDIR, _src), os.path.join(_FD, _dst))
ARCH = fitz.Archive(_FD)
CSS = ("@font-face{font-family:sb;src:url(sb.ttf);}"
       "@font-face{font-family:sb;font-weight:bold;src:url(sbb.ttf);}"
       "@font-face{font-family:sb;font-style:italic;src:url(sbi.ttf);}"
       "@font-face{font-family:sb;font-weight:bold;font-style:italic;src:url(sbbi.ttf);}"
       "body{font-family:sb;margin:0;padding:0;} p{margin:0;padding:0;}")
FS = 1.36      # ตัว TH Sarabun New เล็กกว่าฟอนต์ตั้งต้นของ draw.io ที่ขนาดเดียวกัน จึงขยายให้อ่านได้เท่ากัน
MARGIN = 24


def sty(cell):
    d = {}
    for part in (cell.get("style") or "").split(";"):
        if "=" in part:
            k, v = part.split("=", 1)
            d[k] = v
        elif part:
            d[part] = "1"
    return d


def col(v, default=None):
    if not v or v == "none":
        return default
    v = v.lstrip("#")
    if len(v) != 6:
        return default
    return tuple(int(v[i:i + 2], 16) / 255 for i in (0, 2, 4))


def geo(cell):
    g = cell.find("mxGeometry")
    f = lambda k: float(g.get(k) or 0)
    return f("x"), f("y"), f("width"), f("height")


def text_box(page, rect, text, size, bold=False, italic=False, color=(0, 0, 0), align="left"):
    if not text:
        return
    t = html.escape(html.unescape(re.sub(r"<[^>]+>", "", text)))
    if bold:
        t = "<b>%s</b>" % t
    if italic:
        t = "<i>%s</i>" % t
    c = "#%02x%02x%02x" % tuple(int(round(v * 255)) for v in color)
    lh = size * FS * 1.0
    # จัดให้อยู่กลางกล่องในแนวตั้ง
    top = rect.y0 + (rect.height - lh * 1.18) / 2
    r = fitz.Rect(rect.x0, top, rect.x1, max(rect.y1, top + lh * 1.6))
    page.insert_htmlbox(r, '<p style="font-size:%.1fpx;line-height:1.18;color:%s;text-align:%s;white-space:nowrap;">%s</p>'
                        % (size * FS, c, align, t), css=CSS, archive=ARCH, scale_low=0.45)


def wrapped_box(page, rect, text, size, color=(0.2, 0.2, 0.2)):
    t = html.escape(html.unescape(re.sub(r"<[^>]+>", "", text)))
    c = "#%02x%02x%02x" % tuple(int(round(v * 255)) for v in color)
    page.insert_htmlbox(rect, '<p style="font-size:%.1fpx;line-height:1.2;color:%s;">%s</p>' % (size * FS, c, t),
                        css=CSS, archive=ARCH, scale_low=0.45)


def unit(a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    n = math.hypot(dx, dy) or 1.0
    return dx / n, dy / n


def marker(shape, kind, tip, nxt, color):
    """วาดสัญลักษณ์ปลายเส้น tip = ปลายที่ติดกล่อง · nxt = จุดถัดเข้าไปในเส้น"""
    ux, uy = unit(tip, nxt)
    px, py = -uy, ux
    P = lambda d, s=0.0: fitz.Point(tip[0] + ux * d + px * s, tip[1] + uy * d + py * s)
    w = 5.0
    if kind == "ERmandOne":
        for d in (4.5, 9.0):
            shape.draw_line(P(d, -w), P(d, w))
        shape.finish(color=color, width=1.1)
    elif kind == "ERone":
        shape.draw_line(P(6, -w), P(6, w))
        shape.finish(color=color, width=1.1)
    elif kind == "ERzeroToOne":
        shape.draw_line(P(5, -w), P(5, w))
        shape.finish(color=color, width=1.1)
        shape.draw_circle(P(12.5), 3.8)
        shape.finish(color=color, fill=(1, 1, 1), width=1.1)
    elif kind in ("ERzeroToMany", "ERoneToMany", "ERmany"):
        shape.draw_line(P(9), P(0, -w))
        shape.draw_line(P(9), P(0, w))
        shape.finish(color=color, width=1.1)
        if kind == "ERzeroToMany":
            shape.draw_circle(P(13), 3.8)
            shape.finish(color=color, fill=(1, 1, 1), width=1.1)
        elif kind == "ERoneToMany":
            shape.draw_line(P(12, -w), P(12, w))
            shape.finish(color=color, width=1.1)


def polyline(shape, pts, color, rounded, dashed):
    r0 = 8.0
    shape.draw_line(fitz.Point(pts[0]), fitz.Point(pts[0]))
    cur = fitz.Point(pts[0])
    for i in range(1, len(pts)):
        p = pts[i]
        if rounded and i < len(pts) - 1:
            a, b = pts[i - 1], pts[i + 1]
            l1 = math.hypot(p[0] - a[0], p[1] - a[1])
            l2 = math.hypot(b[0] - p[0], b[1] - p[1])
            r = min(r0, l1 / 2, l2 / 2)
            u1, u2 = unit(a, p), unit(p, b)
            q1 = fitz.Point(p[0] - u1[0] * r, p[1] - u1[1] * r)
            q2 = fitz.Point(p[0] + u2[0] * r, p[1] + u2[1] * r)
            shape.draw_line(cur, q1)
            shape.draw_bezier(q1, fitz.Point(p), fitz.Point(p), q2)
            cur = q2
        else:
            shape.draw_line(cur, fitz.Point(p))
            cur = fitz.Point(p)
    shape.finish(color=color, width=1.0, closePath=False, dashes="[4 3] 0" if dashed else None)


def along(pts, t):
    """จุดบนเส้นที่สัดส่วน t (0 = ต้นเส้น 1 = ปลายเส้น) วัดตามความยาวจริง"""
    seg = [math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) for i in range(len(pts) - 1)]
    total = sum(seg) or 1.0
    d = max(0.0, min(1.0, t)) * total
    for i, s in enumerate(seg):
        if d <= s or i == len(seg) - 1:
            k = d / s if s else 0.0
            return (pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k)
        d -= s


def render(diagram, out_png):
    cells = diagram.findall(".//mxCell")
    byid = {c.get("id"): c for c in cells}

    def abs_rect(c):
        x, y, w, h = geo(c)
        p = byid.get(c.get("parent"))
        if p is not None and p.get("vertex") == "1":
            px, py, _, _ = abs_rect(p)
            x, y = x + px, y + py
        return x, y, w, h

    def edge_points(e):
        s = sty(e)
        a, b = byid.get(e.get("source")), byid.get(e.get("target"))
        g = e.find("mxGeometry")
        pts = []
        if a is not None:
            x, y, w, h = abs_rect(a)
            pts.append((x + w * float(s.get("exitX", 1)), y + h * float(s.get("exitY", 0.5))))
        else:
            sp = g.find("mxPoint[@as='sourcePoint']")
            pts.append((float(sp.get("x") or 0), float(sp.get("y") or 0)))
        arr = g.find("Array[@as='points']")
        if arr is not None:
            pts += [(float(p.get("x") or 0), float(p.get("y") or 0)) for p in arr.findall("mxPoint")]
        if b is not None:
            x, y, w, h = abs_rect(b)
            pts.append((x + w * float(s.get("entryX", 0)), y + h * float(s.get("entryY", 0.5))))
        else:
            tp = g.find("mxPoint[@as='targetPoint']")
            pts.append((float(tp.get("x") or 0), float(tp.get("y") or 0)))
        return pts

    # ขอบเขตของภาพ = กล่องและเส้นทั้งหมด (ไม่รวมช่องชื่อหน้า)
    xs, ys = [], []
    for c in cells:
        cid = c.get("id") or ""
        if c.get("vertex") == "1" and c.get("parent") == "1" and not cid.endswith(("title", "legend")):
            x, y, w, h = geo(c)
            xs += [x, x + w]
            ys += [y, y + h]
        elif c.get("edge") == "1":
            for p in edge_points(c):
                xs.append(p[0])
                ys.append(p[1])
    x0, y0, x1, y1 = min(xs) - MARGIN, min(ys) - MARGIN, max(xs) + MARGIN, max(ys) + MARGIN
    W, H = x1 - x0, y1 - y0
    doc = fitz.open()
    page = doc.new_page(width=W, height=H)
    T = lambda p: (p[0] - x0, p[1] - y0)
    R = lambda x, y, w, h: fitz.Rect(x - x0, y - y0, x - x0 + w, y - y0 + h)

    for c in cells:
        s = sty(c)
        cid = c.get("id") or ""
        if c.get("edge") == "1":
            pts = [T(p) for p in edge_points(c)]
            color = col(s.get("strokeColor"), (0.4, 0.4, 0.4))
            sh = page.new_shape()
            polyline(sh, pts, color, s.get("rounded") == "1", s.get("dashed") == "1")
            if s.get("startArrow", "none") != "none":
                marker(sh, s["startArrow"], pts[0], pts[1], color)
            if s.get("endArrow", "none") != "none":
                marker(sh, s["endArrow"], pts[-1], pts[-2], color)
            sh.commit()
            continue
        if c.get("vertex") != "1":
            continue
        parent = byid.get(c.get("parent"))
        if "edgeLabel" in s:
            if parent is None or parent.get("edge") != "1":
                continue
            g = c.find("mxGeometry")
            pts = [T(p) for p in edge_points(parent)]
            px, py = along(pts, (float(g.get("x") or 0) + 1) / 2)
            off = g.find("mxPoint[@as='offset']")
            if off is not None:
                px += float(off.get("x") or 0)
                py += float(off.get("y") or 0)
            size = float(s.get("fontSize", 11))
            txt = html.unescape(c.get("value") or "")
            wbox = max(16.0, len(txt) * size * 0.62 + 6)
            hbox = size * 1.35
            rect = fitz.Rect(px - wbox / 2, py - hbox / 2, px + wbox / 2, py + hbox / 2)
            bg = col(s.get("labelBackgroundColor"))
            if bg is not None:
                page.draw_rect(rect, color=None, fill=bg, width=0)
            text_box(page, rect, txt, size, bold=s.get("fontStyle") in ("1", "3"),
                     italic=s.get("fontStyle") in ("2", "3"), color=col(s.get("fontColor"), (0, 0, 0)), align="center")
            continue
        x, y, w, h = abs_rect(c)
        if "swimlane" in s:
            stroke = col(s.get("strokeColor"), (0, 0, 0))
            fill = col(s.get("fillColor"), (1, 1, 1))
            head = float(s.get("startSize", 26))
            dashes = "[5 4] 0" if s.get("dashed") == "1" else None
            page.draw_rect(R(x, y, w, h), color=None, fill=col(s.get("swimlaneFillColor"), (1, 1, 1)), width=0)
            page.draw_rect(R(x, y, w, head), color=None, fill=fill, width=0)
            page.draw_rect(R(x, y, w, h), color=stroke, width=1.0, dashes=dashes)
            page.draw_line(fitz.Point(x - x0, y - y0 + head), fitz.Point(x - x0 + w, y - y0 + head), color=stroke, width=1.0)
            text_box(page, R(x + 3, y, w - 6, head), c.get("value") or "", float(s.get("fontSize", 12)),
                     bold=s.get("fontStyle", "1") in ("1", "3"), italic=s.get("fontStyle") in ("2", "3"),
                     color=col(s.get("fontColor"), (0, 0, 0)), align="center")
        elif parent is not None and parent.get("vertex") == "1":
            fill = col(s.get("fillColor"))
            if fill is not None:
                page.draw_rect(R(x + 0.6, y, w - 1.2, h), color=None, fill=fill, width=0)
            pad = float(s.get("spacingLeft", 4))
            text_box(page, R(x + pad, y, w - pad - 3, h), c.get("value") or "", float(s.get("fontSize", 12)),
                     bold=s.get("fontStyle") in ("1", "3"), italic=s.get("fontStyle") in ("2", "3"),
                     color=col(s.get("fontColor"), (0, 0, 0)), align=s.get("align", "left"))
        elif cid.endswith(("title", "legend")):
            continue  # ชื่อหน้าและคำอธิบายสัญลักษณ์ไม่วาด ในเล่มใช้ชื่อภาพและคำอธิบายในเนื้อหาแทน
        else:
            # ข้อความหรือกล่องอื่นที่วางบนผังโดยตรง
            stroke, fill = col(s.get("strokeColor")), col(s.get("fillColor"))
            if "text" not in s and (stroke or fill):
                page.draw_rect(R(x, y, w, h), color=stroke, fill=fill, width=1.0,
                               dashes="[5 4] 0" if s.get("dashed") == "1" else None)
            if s.get("whiteSpace") == "wrap":
                wrapped_box(page, R(x + 4, y + 2, w - 8, h + 20), c.get("value") or "", float(s.get("fontSize", 12)),
                            color=col(s.get("fontColor"), (0.2, 0.2, 0.2)))
            else:
                text_box(page, R(x + 4, y, w - 8, h), c.get("value") or "", float(s.get("fontSize", 12)),
                         bold=s.get("fontStyle") in ("1", "3"), italic=s.get("fontStyle") in ("2", "3"),
                         color=col(s.get("fontColor"), (0, 0, 0)), align=s.get("align", "left"))

    zoom = max(2.0, MIN_W / W)
    pix = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom), alpha=False)
    pix.save(out_png)
    return pix.width, pix.height


def main():
    root = ET.parse(SRC).getroot()
    diagrams = root.findall("diagram")
    a, _, b = PAGES.partition("-")
    lo, hi = int(a), int(b or a)
    os.makedirs(OUTDIR, exist_ok=True)
    for i in range(lo, hi + 1):
        out = os.path.join(OUTDIR, "ผังER-หน้า%d.png" % i)
        w, h = render(diagrams[i], out)
        print("page", i, w, "x", h)


main()
