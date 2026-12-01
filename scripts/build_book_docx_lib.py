# -*- coding: utf-8 -*-
"""ตัวช่วยของ build_book_docx.py — สร้างไฟล์ .docx ด้วย XML ตรง ๆ (ใช้แค่ pythainlp ตัดคำ และ PIL อ่านขนาดรูป)
ค่าจัดหน้า: กระดาษ A4 · ขอบบน 1.5 นิ้ว ซ้าย 1.5 นิ้ว ขวา 1 นิ้ว ล่าง 1 นิ้ว · หัวกระดาษห่างขอบบน 0.75 นิ้ว
ฟอนต์ TH Sarabun New 16 พอยต์ (อักษรจีน SimSun 12 · พินอินมีวรรณยุกต์และลูกศร Times New Roman) · ระยะบรรทัดเดี่ยว
ย่อหน้าไทยจัดแบบกระจายแบบไทย เยื้องบรรทัดแรก 0.5 นิ้ว · แทรกจุดตัดบรรทัดที่มองไม่เห็น (U+200B) ระหว่างคำไทย
เลขหน้าอยู่กลางหัวกระดาษ: ส่วนนำใช้ ก ข ค เริ่มที่ปกใน · เนื้อหาใช้เลข 1 2 3 เริ่มที่บทที่ 1 · หน้าแรกของแต่ละบทไม่แสดงเลข
"""
import os, re, zipfile
from xml.sax.saxutils import escape as _esc
from PIL import Image
from pythainlp.tokenize import word_tokenize

FONT = "TH Sarabun New"
CJK = "SimSun"
SYM = "Times New Roman"
SZ = 32          # 16 pt
CJK_SZ = 24      # 12 pt
PAGE_W, PAGE_H = 11906, 16838
MAR_TOP, MAR_RIGHT, MAR_BOTTOM, MAR_LEFT = 2160, 1440, 1440, 2160
TEXT_W = PAGE_W - MAR_LEFT - MAR_RIGHT   # 8306

NS = ('xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
      'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" '
      'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
      'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"')

# ---------- ตัดคำไทย ใส่จุดตัดบรรทัดแบบไม่มีความกว้าง (U+200B) ----------
THAI_COMBINING = set("ัิีึืฺุู็่้๊๋์ํ๎ะาำๅๆ")
PROTECT = ["วรเดช", "ปิ่นทอง", "หฤทัย", "ยุวรัตน์", "สมนึก", "สินธุปวน", "พยุงศักดิ์", "เกษมสำราญ",
           "ปวีณ", "เขื่อนแก้ว", "แม่โจ้", "พินอิน", "วรรณยุกต์", "ตุลยนุสรญ์", "สุภาษา", "เสวียหง",
           "นพพล", "จันทร์กระจ่างแจ้ง", "ควิซ", "เบราว์เซอร์", "แอปพลิเคชัน", "เฟรมเวิร์ก", "ไลบรารี",
           "อัลกอริทึม", "พารามิเตอร์", "เซิร์ฟเวอร์", "คลาวด์", "สคริปต์", "ลักษณนาม",
           "เอชเอสเค", "ไทป์สคริปต์", "เน็กซ์เจเอส", "รีแอกต์", "เทลวินด์ซีเอสเอส", "ไพทอน",
           "ฟาสต์เอพีไอ", "โพสต์เกรสคิวแอล", "ซูปาเบส", "ทริกเกอร์", "โพรโทคอล"]
PROTECT_PATTERNS = [(w, re.compile("​?".join(re.escape(c) for c in w))) for w in PROTECT]
URL = re.compile(r'https?://[^\s​]+')


def is_thai(ch):
    return '฀' <= ch <= '๿'


def zwsp(text):
    toks = word_tokenize(text, engine="newmm", keep_whitespace=True)
    out = []
    for k, tok in enumerate(toks):
        if (k > 0 and tok and toks[k - 1] and is_thai(tok[0]) and is_thai(toks[k - 1][-1])
                and tok[0] not in THAI_COMBINING):
            out.append("​")
        out.append(tok)
    s = "".join(out)
    for w, pat in PROTECT_PATTERNS:
        s = pat.sub(w, s)
    return s


def soften_urls(text):
    return URL.sub(lambda m: re.sub(r'(?<!/)/(?!/)', '/​', m.group(0)), text)


# ---------- run ----------
PINYIN = "āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ"
SEG = re.compile(
    "([⺀-〿㐀-鿿＀-￯]+)"                       # อักษรจีน
    "|([A-Za-z" + PINYIN + "]*[" + PINYIN + "][A-Za-z" + PINYIN + "]*)"   # พินอินมีวรรณยุกต์
    "|([→←⇄≥≤−×])")
TAG = re.compile(r'(</?b>|</?i>|</?sub>|</?sup>|<tab/>|<br/>)')


def rpr(b=False, i=False, sz=None, va=None, font=None, hint=None, color=None):
    x = ''
    if font:
        x += '<w:rFonts w:ascii="%s" w:hAnsi="%s" w:eastAsia="%s" w:cs="%s"%s/>' % (
            font, font, font, font, (' w:hint="%s"' % hint) if hint else '')
    if b:
        x += '<w:b/><w:bCs/>'
    if i:
        x += '<w:i/><w:iCs/>'
    if color:
        x += '<w:color w:val="%s"/>' % color
    if sz:
        x += '<w:sz w:val="%d"/><w:szCs w:val="%d"/>' % (sz, sz)
    if va:
        x += '<w:vertAlign w:val="%s"/>' % va
    return '<w:rPr>%s</w:rPr>' % x if x else ''


def _t(s):
    return '<w:t xml:space="preserve">%s</w:t>' % _esc(s)


def _text_runs(text, b, i, sz, va, brk, color):
    out = []
    pos = 0
    for m in SEG.finditer(text):
        if m.start() > pos:
            seg = text[pos:m.start()]
            if brk:
                seg = zwsp(soften_urls(seg))
            out.append('<w:r>%s%s</w:r>' % (rpr(b, i, sz, va, color=color), _t(seg)))
        g = m.group(0)
        if m.group(1):
            csz = min(sz, CJK_SZ) if sz else CJK_SZ
            out.append('<w:r>%s%s</w:r>' % (rpr(b, i, csz, va, font=CJK, hint="eastAsia", color=color), _t(g)))
        else:
            ssz = (sz - 6) if sz else (SZ - 6)
            out.append('<w:r>%s%s</w:r>' % (rpr(b, i, ssz, va, font=SYM, color=color), _t(g)))
        pos = m.end()
    if pos < len(text):
        seg = text[pos:]
        if brk:
            seg = zwsp(soften_urls(seg))
        out.append('<w:r>%s%s</w:r>' % (rpr(b, i, sz, va, color=color), _t(seg)))
    return ''.join(out)


def runs(text, bold=False, italic=False, sz=None, brk=True, color=None):
    """แปลงข้อความ (รองรับ <b> <i> <sub> <sup> <tab/> <br/>) เป็น run"""
    out = []
    b, i, va = bold, italic, None
    for part in TAG.split(text):
        if not part:
            continue
        if part == '<b>':
            b = True
        elif part == '</b>':
            b = bold
        elif part == '<i>':
            i = True
        elif part == '</i>':
            i = italic
        elif part == '<sub>':
            va = 'subscript'
        elif part == '<sup>':
            va = 'superscript'
        elif part in ('</sub>', '</sup>'):
            va = None
        elif part == '<tab/>':
            out.append('<w:r><w:tab/></w:r>')
        elif part == '<br/>':
            out.append('<w:r><w:br/></w:r>')
        else:
            out.append(_text_runs(part, b, i, sz, va, brk, color))
    return ''.join(out)


# ---------- paragraph ----------
_bm_id = [100]
BOOKMARKS = set()


def P(inner='', jc="thaiDistribute", first=0, left=0, hanging=0, right=0, before=0, after=0,
      keep=False, keep_lines=False, tabs=None, pbb=False, bm=None, line=None):
    ppr = ''
    if keep:
        ppr += '<w:keepNext/>'
    if keep_lines:
        ppr += '<w:keepLines/>'
    if pbb:
        ppr += '<w:pageBreakBefore/>'
    if tabs:
        ppr += '<w:tabs>' + ''.join('<w:tab w:val="%s" w:pos="%d"/>' % (v, p) for v, p in tabs) + '</w:tabs>'
    ppr += '<w:spacing w:before="%d" w:after="%d"%s/>' % (
        before, after, (' w:line="%d" w:lineRule="auto"' % line) if line else '')
    if left or first or hanging or right:
        ppr += '<w:ind w:left="%d" w:right="%d"%s%s/>' % (
            left, right,
            (' w:firstLine="%d"' % first) if first else '',
            (' w:hanging="%d"' % hanging) if hanging else '')
    ppr += '<w:jc w:val="%s"/>' % jc
    if bm:
        assert bm not in BOOKMARKS, bm
        BOOKMARKS.add(bm)
        _bm_id[0] += 1
        inner = '<w:bookmarkStart w:id="%d" w:name="%s"/>%s<w:bookmarkEnd w:id="%d"/>' % (
            _bm_id[0], bm, inner, _bm_id[0])
    return '<w:p><w:pPr>%s</w:pPr>%s</w:p>' % (ppr, inner)


def blank(n=1, sz=None):
    r = ('<w:r>%s</w:r>' % rpr(sz=sz)) if sz else ''
    return P(r, jc="left") * n


def field(instr, cached="0", bold=False):
    rp = rpr(b=bold)
    return ('<w:r>%s<w:fldChar w:fldCharType="begin"/></w:r>'
            '<w:r>%s<w:instrText xml:space="preserve"> %s </w:instrText></w:r>'
            '<w:r>%s<w:fldChar w:fldCharType="separate"/></w:r>'
            '<w:r>%s<w:t>%s</w:t></w:r>'
            '<w:r>%s<w:fldChar w:fldCharType="end"/></w:r>') % (rp, rp, instr, rp, rp, cached, rp)


def pageref(bm, bold=False):
    return field('PAGEREF %s \\h' % bm, bold=bold)


# ---------- table ----------
BORDER = ''.join('<w:%s w:val="single" w:sz="4" w:space="0" w:color="000000"/>' % s
                 for s in ("top", "left", "bottom", "right", "insideH", "insideV"))


def _cell(c, width, sz, header, keep=False):
    if isinstance(c, str):
        c = dict(t=c)
    span = c.get('span', 1)
    tcpr = '<w:tcW w:w="%d" w:type="dxa"/>' % width
    if span > 1:
        tcpr += '<w:gridSpan w:val="%d"/>' % span
    if c.get('vm') == 'restart':
        tcpr += '<w:vMerge w:val="restart"/>'
    elif c.get('vm') == 'cont':
        tcpr += '<w:vMerge/>'
    if c.get('fill'):
        tcpr += '<w:shd w:val="clear" w:color="auto" w:fill="%s"/>' % c['fill']
    tcpr += '<w:vAlign w:val="%s"/>' % c.get('va', 'center' if header else 'top')
    jc = c.get('jc', 'center' if header else 'left')
    bold = c.get('b', header)
    paras = ''
    for line in c.get('t', '').split('\n'):
        paras += P(runs(line, bold=bold, sz=sz), jc=jc, keep=keep)
    return '<w:tc><w:tcPr>%s</w:tcPr>%s</w:tc>' % (tcpr, paras)


def table(widths, rows, header_rows=1, sz=SZ, height=None, keep=False):
    total = sum(widths)
    x = ('<w:tbl><w:tblPr><w:tblW w:w="%d" w:type="dxa"/><w:jc w:val="center"/>'
         '<w:tblBorders>%s</w:tblBorders><w:tblLayout w:type="fixed"/>'
         '<w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar>'
         '</w:tblPr><w:tblGrid>%s</w:tblGrid>') % (
        total, BORDER, ''.join('<w:gridCol w:w="%d"/>' % w for w in widths))
    for ri, row in enumerate(rows):
        header = ri < header_rows
        trpr = '<w:cantSplit/>'
        if height:
            trpr += '<w:trHeight w:val="%d" w:hRule="exact"/>' % height
        if header:
            trpr += '<w:tblHeader/>'
        x += '<w:tr><w:trPr>%s</w:trPr>' % trpr
        col = 0
        for c in row:
            span = c.get('span', 1) if isinstance(c, dict) else 1
            x += _cell(c, sum(widths[col:col + span]), sz, header, keep=(keep and ri < len(rows) - 1))
            col += span
        assert col == len(widths), (ri, col, len(widths))
        x += '</w:tr>'
    return x + '</w:tbl>'


# ---------- image ----------
MEDIA = []   # (ชื่อไฟล์ในแพ็กเกจ, พาธจริง)


def image(path, width_in, tmpdir, max_px=1800):
    im = Image.open(path)
    w, h = im.size
    if w > max_px:
        im = im.resize((max_px, round(h * max_px / w)), Image.LANCZOS)
    name = 'image%d.png' % (len(MEDIA) + 1)
    out = os.path.join(tmpdir, name)
    im.convert('RGB').save(out, optimize=True)
    MEDIA.append((name, out))
    n = len(MEDIA)
    cx = int(width_in * 914400)
    cy = int(cx * h / w)
    d = ('<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">'
         '<wp:extent cx="%d" cy="%d"/><wp:docPr id="%d" name="Picture %d"/>'
         '<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>'
         '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
         '<pic:pic><pic:nvPicPr><pic:cNvPr id="%d" name="%s"/><pic:cNvPicPr/></pic:nvPicPr>'
         '<pic:blipFill><a:blip r:embed="rIdImg%d"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'
         '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="%d" cy="%d"/></a:xfrm>'
         '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>'
         '</a:graphicData></a:graphic></wp:inline></w:drawing></w:r>') % (
        cx, cy, n, n, n, name, n, cx, cy)
    return P(d, jc="center", keep=True, before=120)


# ---------- section ----------
def sectpr(header=False, first_blank=False, fmt=None, start=None):
    x = '<w:sectPr>'
    if header:
        x += '<w:headerReference w:type="default" r:id="rIdHdr1"/>'
        x += '<w:headerReference w:type="first" r:id="rIdHdr2"/>'
    x += '<w:pgSz w:w="%d" w:h="%d"/>' % (PAGE_W, PAGE_H)
    x += ('<w:pgMar w:top="%d" w:right="%d" w:bottom="%d" w:left="%d" w:header="1080" w:footer="720" w:gutter="0"/>'
          % (MAR_TOP, MAR_RIGHT, MAR_BOTTOM, MAR_LEFT))
    if fmt:
        x += '<w:pgNumType w:fmt="%s"%s/>' % (fmt, (' w:start="%d"' % start) if start else '')
    if first_blank:
        x += '<w:titlePg/>'
    return x + '</w:sectPr>'


def close_section(xml, sp):
    """ฝัง sectPr ลงในย่อหน้าสุดท้ายของส่วน (ส่วนที่ไม่ใช่ส่วนสุดท้ายของเอกสาร)"""
    k = xml.rfind('</w:pPr>')
    assert k > 0 and xml.rstrip().endswith('</w:p>')
    return xml[:k] + sp + xml[k:]


# ---------- package ----------
CONTENT_TYPES = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                 '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                 '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                 '<Default Extension="xml" ContentType="application/xml"/>'
                 '<Default Extension="png" ContentType="image/png"/>'
                 '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
                 '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
                 '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>'
                 '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>'
                 '<Override PartName="/word/header2.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>'
                 '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
                 '</Types>')
RELS = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>'
        '</Relationships>')
STYLES = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
          '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
          '<w:docDefaults><w:rPrDefault><w:rPr>'
          '<w:rFonts w:ascii="{f}" w:hAnsi="{f}" w:eastAsia="{f}" w:cs="{f}"/>'
          '<w:sz w:val="{s}"/><w:szCs w:val="{s}"/>'
          '<w:lang w:val="en-US" w:eastAsia="zh-CN" w:bidi="th-TH"/>'
          '</w:rPr></w:rPrDefault>'
          '<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault>'
          '</w:docDefaults>'
          '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>'
          '<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/></w:style>'
          '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/>'
          '<w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>'
          '</w:styles>').format(f=FONT, s=SZ)
SETTINGS = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            '<w:zoom w:percent="100"/>%s<w:defaultTabStop w:val="720"/>'
            '<w:characterSpacingControl w:val="doNotCompress"/>'
            '<w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat>'
            '</w:settings>')
HDR1 = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr %s>%s</w:hdr>'
        % (NS, P(field('PAGE', cached='1'), jc="center")))
HDR2 = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr %s>%s</w:hdr>' % (NS, P('', jc="center"))


def write_docx(path, body_xml, title, update_fields=False):
    doc = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document %s><w:body>%s</w:body></w:document>'
           % (NS, body_xml))
    rels = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rIdSty" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
            '<Relationship Id="rIdSet" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>'
            '<Relationship Id="rIdHdr1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>'
            '<Relationship Id="rIdHdr2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header2.xml"/>')
    for n, (name, _) in enumerate(MEDIA, 1):
        rels += ('<Relationship Id="rIdImg%d" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/%s"/>'
                 % (n, name))
    rels += '</Relationships>'
    core = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" '
            'xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>%s</dc:title></cp:coreProperties>' % _esc(title))
    settings = SETTINGS % ('<w:updateFields w:val="true"/>' if update_fields else '')
    if os.path.exists(path):
        os.remove(path)
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml', CONTENT_TYPES)
        z.writestr('_rels/.rels', RELS)
        z.writestr('word/document.xml', doc)
        z.writestr('word/_rels/document.xml.rels', rels)
        z.writestr('word/styles.xml', STYLES)
        z.writestr('word/settings.xml', settings)
        z.writestr('word/header1.xml', HDR1)
        z.writestr('word/header2.xml', HDR2)
        z.writestr('docProps/core.xml', core)
        for name, real in MEDIA:
            z.write(real, 'word/media/' + name)
