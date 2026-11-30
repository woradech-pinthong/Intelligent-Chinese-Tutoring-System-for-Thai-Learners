"""หลังบ้าน (แอดมิน) — ปุ่ม "เจน" ชุดข้อสอบจากคลังคำ · เจนชุดก่อน-หลังเรียน · import ข้อสอบวัดระดับ · เปิดใช้ชุด

ตามขั้นตอนที่อาจารย์วาง (นัดรอบ 9 · 19 พ.ย. 2569): เลือกชนิดชุด → หมวด → รูปแบบข้อ/ทักษะ + จำนวน → กด "เจน"
→ ได้ชุดมีเลขรัน (code + version) → ติ๊กเปิดใช้ · ข้อทุกข้อเป็นแถวในตาราง items อ้างรหัสคำ (ไม่ปั้นสดในเบราว์เซอร์)

ตารางที่ใช้ (ชื่อไทยตามผังฐานข้อมูล): exam_forms = 19 ชุดข้อสอบ · form_blueprints = 20 พิมพ์เขียว · form_items = 21 ข้อในชุด
items = 13 ข้อสอบ (choices = รหัสคำ + ป้าย ≈ 16 ตัวเลือกคำ) · item_skills = 18 หน่วยความรู้ของข้อ · item_choice_texts = 34 ตัวเลือกข้อความ (ข้อ import)
สิทธิ์: ทุกปลายทางต้องส่งหัว X-Admin-Token ให้ตรงกับ ADMIN_TOKEN ใน env (ยังไม่มีล็อกอิน — ชั่วคราวจนกว่าจะมี Auth)
"""
from __future__ import annotations

import math
import random
import re
from typing import Literal, Optional

import psycopg
from fastapi import APIRouter, Depends, Header, HTTPException
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field, field_validator

from . import config

router = APIRouter(prefix="/admin", tags=["หลังบ้าน"])

# ── รูปแบบข้อ (ค่าในช่อง items/form_blueprints.item_format) → ทางเดินในโค้ด ──
FORMATS: dict[str, dict] = {
    "listen_word":   dict(label="ฟังเสียง แล้วเลือกคำที่ได้ยิน",        module="listening", item_type="mcq",               skill="SKILL-LISTEN", needs="audio"),
    "listen_tone":   dict(label="ฟังเสียง แล้วเลือกพินอินที่ถูก (แยกวรรณยุกต์)", module="listening", item_type="pick_pinyin", skill="SKILL-LISTEN", needs="tone"),
    "read_meaning":  dict(label="อ่านตัวจีน แล้วเลือกคำแปล",             module="reading",   item_type="mcq",               skill="SKILL-READ",   needs=None),
    "meaning_hanzi": dict(label="อ่านคำแปล แล้วเลือกตัวจีน",             module="vocab",     item_type="mcq",               skill="SKILL-READ",   needs=None),
    "true_false":    dict(label="ตัวจีนกับคำแปลตรงกันไหม (จริง/เท็จ)",   module="reading",   item_type="true_false",        skill="SKILL-READ",   needs=None),
    "word_order":    dict(label="เรียงคำให้เป็นประโยค",                  module="grammar",   item_type="word_order",        skill="SKILL-ORDER",  needs="sentence"),
    "listen_image":  dict(label="ฟังเสียง แล้วเลือกรูป",                 module="listening", item_type="listen_pick_image", skill="SKILL-LISTEN", needs="image"),
    # ชุดที่ 2 (1 ธ.ค. 2569) — ให้ชุดฝึกในหมวดออกข้อได้ครบทุกแบบฝึกที่ตรวจคำตอบได้ในแอป
    "listen_initial": dict(label="ฟังเสียง แล้วเลือกพินอินที่ถูก (แยกเสียงม้วนลิ้น zh ch sh r)", module="listening", item_type="pick_pinyin", skill="SKILL-LISTEN", needs="retro"),
    "listen_sentence_tf": dict(label="ฟังประโยค แล้วตัดสินว่าข้อความตรงไหม (จริง/เท็จ)", module="listening", item_type="sentence_tf", skill="SKILL-LISTEN", needs="sentence_audio"),
    "read_sentence": dict(label="อ่านประโยค แล้วเลือกคำแปล",              module="reading",   item_type="sentence_mcq",      skill="SKILL-READ",   needs="sentence"),
    "fill_blank":    dict(label="เติมคำในช่องว่าง (มีคำแปลไทยกำกับ)",     module="reading",   item_type="fill_blank",        skill="SKILL-READ",   needs="sentence"),
}
SENTENCE_FORMATS = {"word_order", "read_sentence", "fill_blank", "listen_sentence_tf"}   # 1 ประโยคใช้ได้ข้อเดียวต่อชุด (ไม่งั้นข้อหนึ่งเฉลยอีกข้อ)
# แบบฝึกในแอปที่ยังออกข้อจากหลังบ้านไม่ได้ เพราะยังไม่มีเนื้อหาในฐานข้อมูล — โชว์เป็นตัวเลือกปิดพร้อมเหตุผล
BLOCKED_FORMATS = {
    "read_image": ("อ่านตัวจีน แล้วเลือกรูป", "reading", "ยังไม่มีรูปในคลังคำ (words.image_path ว่างทุกคำ) — หน้าฝึกผู้เรียนตอนนี้ใช้รูปชั่วคราว"),
    "dialogue":   ("ฟังบทสนทนา แล้วตอบคำถาม", "listening", "ยังไม่มีคลังบทสนทนาในฐานข้อมูล — หน้าฝึกผู้เรียนตอนนี้ใช้เนื้อหาสมมุติ"),
    "qa_match":   ("จับคู่คำถาม-คำตอบ", "reading", "ยังไม่มีคลังคู่ถาม-ตอบในฐานข้อมูล — หน้าฝึกผู้เรียนตอนนี้ใช้เนื้อหาสมมุติ"),
}
KINDS = {"quiz": "ควิซท้ายหมวด", "practice": "ชุดฝึกในหมวด", "pretest": "แบบทดสอบก่อน-หลังเรียน", "mock": "ข้อสอบจำลอง", "placement": "แบบทดสอบวัดระดับ"}   # ชื่อตามร่างตะวัน
NAME_PREFIX = {"quiz": "ควิซท้ายหมวด", "practice": "ชุดฝึก", "pretest": "แบบทดสอบก่อน-หลังเรียน", "mock": "ข้อสอบจำลอง", "placement": "แบบทดสอบวัดระดับ"}  # ชื่อชุดอัตโนมัติ
Kind = Literal["quiz", "practice", "pretest", "mock", "placement"]
# กติกาต่อชนิดชุด — ร่างหน้าผู้ดูแลของตะวันฉบับที่ 26 (ตัดสิน 1 ธ.ค. 2569) + บันทึก 19 พ.ย. (เวลาทำ)
#   scope one = ชุดอยู่ในหมวดเดียว · all = ดึงจากทุกหมวด หมวดละเท่ากัน · min = จำนวนข้อขั้นต่ำ · exact = ต้องพอดี (ข้อสอบจำลอง ฟัง 20 อ่าน 20 ตาม MK-01)
RULES: dict[str, dict] = {
    "quiz":      dict(minutes=15, min=10, scope="one", clock=True),
    "practice":  dict(minutes=30, min=10, scope="one", clock=False),
    "pretest":   dict(minutes=35, min=20, scope="all", clock=True),
    "mock":      dict(minutes=35, min=40, exact=40, listen=20, scope="all", clock=True),
    "placement": dict(minutes=35, min=10, scope="all", clock=True, pass_pct=60),   # ถูก ≥60% (120/200) → แนะนำ HSK 2
}
STATUS_TH = {"draft": "ร่าง", "approved": "เปิดให้ผู้เรียน", "closed": "ปิด", "suspended": "เลิกใช้", "pending": "รอตรวจ", "rejected": "ตีกลับ"}


# ── สิทธิ์ ──
def require_admin(x_admin_token: str | None = Header(default=None)):
    token = config.get("ADMIN_TOKEN")
    if not token:
        raise HTTPException(503, "ยังไม่ตั้ง ADMIN_TOKEN ใน apps/api/.env (หรือ env ของ Render)")
    if x_admin_token != token:
        raise HTTPException(401, "ต้องส่งหัว X-Admin-Token ให้ตรงกับ ADMIN_TOKEN")


def connect():
    if not config.DB_URL:
        raise HTTPException(500, "SUPABASE_DB_URL ยังไม่ตั้งใน apps/api/.env")
    return psycopg.connect(config.DB_URL, row_factory=dict_row, connect_timeout=10)


# ── แบบคำขอ ──
class BlueprintRow(BaseModel):
    item_format: str = Field(description="รูปแบบข้อ — ค่าหนึ่งใน FORMATS")
    category: Optional[int] = Field(default=None, ge=1, le=5, description="หมวด 1–5 · ว่าง = สุ่มจากทุกหมวด")
    item_count: int = Field(ge=1, le=60)


class ComposeIn(BaseModel):
    kind: Kind
    hsk_level: int = Field(default=1, ge=1, le=2)
    name_th: Optional[str] = None
    code: Optional[str] = Field(default=None, description="รหัสย่อชุด เช่น QUIZ-C1 · ว่าง = ตั้งให้อัตโนมัติ · ชุดใหม่รหัสเดิม = ฉบับที่ +1")
    blueprint: list[BlueprintRow] = Field(min_length=1)
    time_limit_s: Optional[int] = None
    seed: Optional[int] = Field(default=None, description="เลขสุ่ม — ใส่ซ้ำได้ชุดเดิม")
    dry_run: bool = Field(default=False, description="ลองประกอบดู ไม่บันทึก")


class PrePostIn(BaseModel):
    hsk_level: int = Field(default=1, ge=1, le=2)
    per_category: int = Field(default=4, ge=4, le=20, description="หยิบกี่ข้อต่อหมวด (ขั้นต่ำ 4 = รวม 20 ข้อ · อาจารย์: ~10% ของหมวด)")
    formats: list[str] = Field(default=["listen_word", "read_meaning"])
    name_th: Optional[str] = None
    seed: Optional[int] = None
    dry_run: bool = False


class ImportItem(BaseModel):
    stem: str = Field(min_length=1, max_length=200, description="โจทย์ ไม่เกิน 200 ตัวอักษร")
    choices: list[str] = Field(min_length=4, max_length=4, description="ตัวเลือก 4 ตัว ตัวละไม่เกิน 60 ตัวอักษร ห้ามซ้ำ")
    answer_index: int = Field(ge=0, le=3, description="ตำแหน่งเฉลย เริ่ม 0")
    audio_path: Optional[str] = None

    @field_validator("stem")
    @classmethod
    def _stem(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("ไม่มีโจทย์")
        return v

    @field_validator("choices")
    @classmethod
    def _choices(cls, v: list[str]) -> list[str]:
        v = [c.strip() for c in v]
        if any(not c for c in v):
            raise ValueError("มีตัวเลือกว่าง")
        if any(len(c) > 60 for c in v):
            raise ValueError("ตัวเลือกยาวเกิน 60 ตัวอักษร")
        if len(set(v)) < len(v):
            raise ValueError("มีตัวเลือกซ้ำกัน")
        return v


class ImportIn(BaseModel):
    kind: Literal["placement", "mock"] = "placement"
    hsk_level: int = Field(default=1, ge=1, le=2)
    name_th: str
    code: Optional[str] = None
    source_note: str = Field(default="AI ร่าง (Gemini) · รอทีมตรวจ", description="บอกที่มาตรง ๆ ตามอาจารย์: 'ให้ AI เจนนะ'")
    ai_drafted: bool = Field(default=True, description="ติ๊ก 'สร้างโดย AI' → ชุดมีป้าย AI ร่าง (CG-09)")
    time_limit_s: Optional[int] = None
    items: list[ImportItem] = Field(min_length=1)
    dry_run: bool = False


# ── ตัวช่วย ──
def _skills(cur) -> dict[str, int]:
    cur.execute("select code, id from public.skills")
    return {r["code"]: r["id"] for r in cur.fetchall()}


def _words(cur, level: int) -> list[dict]:
    cur.execute(
        """select id, hanzi, pinyin, meaning_th, audio_path, image_path, category
             from public.words
            where hsk_level <= %s and meaning_th is not null and meaning_th <> ''
              and (th_reviewed or review_status = 'approved')
            order by id""",
        (level,),
    )
    return cur.fetchall()


# ── วรรณยุกต์ (ข้อฟังแยกวรรณยุกต์ — วินิจฉัยจุดผิดคนไทยกลุ่ม TL-TONE) ──
TONE_MARKS = {"a": "āáǎà", "e": "ēéěè", "i": "īíǐì", "o": "ōóǒò", "u": "ūúǔù", "ü": "ǖǘǚǜ"}
_MARK = {ch: (base, i + 1) for base, s in TONE_MARKS.items() for i, ch in enumerate(s)}


def _syl_tone(s: str) -> tuple[int, int, str | None]:
    """พยางค์ → (เสียง 0–4, ตำแหน่งตัวที่มีเครื่องหมาย, สระฐาน) · 0 = เสียงเบา"""
    for i, ch in enumerate(s):
        if ch in _MARK:
            b, t = _MARK[ch]
            return t, i, b
    return 0, -1, None


def _with_tone(s: str, t: int) -> str:
    _, i, b = _syl_tone(s)
    return s[:i] + TONE_MARKS[b][t - 1] + s[i + 1:]


def _tone_ok(w: dict) -> bool:
    """ใช้ออกข้อฟังแยกวรรณยุกต์ได้ไหม — ตัดคำที่เสียงจริงไม่ตรงพินอินที่เขียน (变调: 3+3 → 2+3 · 一/不 ในคำหลายพยางค์) ไม่งั้นเฉลยกำกวม"""
    if not w.get("audio_path"):
        return False
    syl = w["pinyin"].split()
    if any(sum(ch in _MARK for ch in s) > 1 for s in syl):   # พินอินไม่เว้นวรรคต่อพยางค์ → แยกพยางค์ไม่ได้
        return False
    tones = [_syl_tone(s)[0] for s in syl]
    if not any(tones):
        return False
    if len(w["hanzi"]) > 1 and any(ch in "一不" for ch in w["hanzi"]):
        return False
    if any(a == 3 and b == 3 for a, b in zip(tones, tones[1:])):
        return False
    return True


def _tone_variants(rng, w: dict) -> list[tuple[str, str | None]] | None:
    """ตัวลวง 3 ตัว = พินอินเดิมที่เปลี่ยนวรรณยุกต์ 1 พยางค์ · ให้ความสำคัญคู่ 2↔3 ก่อน (จุดผิดคนไทยที่พบบ่อยสุด) → คืน (ป้าย, รหัสหน่วยความรู้ที่ดัก)"""
    syl = w["pinyin"].split()
    cands = []
    for i, s in enumerate(syl):
        t = _syl_tone(s)[0]
        if t == 0:
            continue
        for nt in (1, 2, 3, 4):
            if nt == t:
                continue
            lab = " ".join(syl[:i] + [_with_tone(s, nt)] + syl[i + 1:])
            trap = "TL-TONE-T2AS3" if (t, nt) == (2, 3) else "TL-TONE-T3AS2" if (t, nt) == (3, 2) else None
            cands.append((0 if trap else 1, rng.random(), lab, trap))
    cands.sort()
    picked, seen = [], {w["pinyin"]}
    for _, _, lab, trap in cands:
        if lab in seen:
            continue
        seen.add(lab)
        picked.append((lab, trap))
        if len(picked) == 3:
            break
    return picked if len(picked) == 3 else None


# ── เสียงม้วนลิ้น (ข้อฟังแยกเสียง zh/ch/sh/r — วินิจฉัยกลุ่ม TL-RETRO) ──
# ทิศ "ฟัง" ใช้ KC ระดับการรับรู้ TL-RETRO-FLAT-MERGE ทั้งสองทิศ ตามหน้าเกมแยกเสียงของผู้เรียน (apps/web/src/lib/thai-l1-rules.ts)
#   SH-S / ZH-JZ / CH-CQ บรรยายการ "ออกเสียง" — ข้อฟังไม่ควรบันทึกว่าออกเสียงผิด · l→r ยังไม่มี KC ในคลัง → ไม่ผูก
RETRO_SWAP = {"zh": "z", "ch": "c", "sh": "s", "z": "zh", "c": "ch", "s": "sh", "r": "l", "l": "r"}
RETRO_TRAP = {"zh>z": "TL-RETRO-FLAT-MERGE", "z>zh": "TL-RETRO-FLAT-MERGE", "ch>c": "TL-RETRO-FLAT-MERGE", "c>ch": "TL-RETRO-FLAT-MERGE",
              "sh>s": "TL-RETRO-FLAT-MERGE", "s>sh": "TL-RETRO-FLAT-MERGE", "r>l": "TL-RETRO-R-L"}
# พยางค์ที่ไม่มีในภาษาจีนกลาง — สลับเสียงต้นแล้วได้พยางค์พวกนี้ = ตัวลวงที่ตัดทิ้งง่ายเกิน ไม่ใช้
NO_SUCH_SYL = {"zua", "cua", "sua", "zuai", "cuai", "suai", "zuang", "cuang", "suang", "shong", "sei", "cei", "chei", "len", "lui", "lua"}


def _plain(s: str) -> str:
    return "".join(_MARK[ch][0] if ch in _MARK else ch for ch in s).lower()


def _retro_swaps(w: dict) -> list[tuple[str, str | None]]:
    """พินอินที่สลับเสียงต้นม้วนลิ้น↔ไม่ม้วน 1 พยางค์ (วรรณยุกต์เดิม) → [(ป้าย, รหัสที่ดัก)]"""
    syl = w["pinyin"].split()
    out = []
    for i, s in enumerate(syl):
        low = s.lower()
        ini = next((p for p in ("zh", "ch", "sh", "z", "c", "s", "r", "l") if low.startswith(p)), None)
        if not ini:
            continue
        rest = s[len(ini):]
        if not re.search(r"[aeiouü]", _plain(rest)):   # "r" ท้ายคำ (儿化 เช่น hǎo wán r) ไม่ใช่เสียงต้น
            continue
        if ini == "l" and _plain(rest)[:1] in ("i", "ü"):   # li lian lü … → ri rian rü ไม่มีจริง
            continue
        new = RETRO_SWAP[ini] + rest
        if _plain(new) in NO_SUCH_SYL:
            continue
        if s[:1].isupper():
            new = new[:1].upper() + new[1:]
        out.append((" ".join(syl[:i] + [new] + syl[i + 1:]), RETRO_TRAP.get(f"{ini}>{RETRO_SWAP[ini]}")))
    return out


def _retro_ok(w: dict) -> bool:
    return _tone_ok(w) and bool(_retro_swaps(w))


def _retro_variants(rng, w: dict) -> list[tuple[str, str | None]] | None:
    """ตัวลวง 3 ตัว: เสียงต้นสลับม้วนลิ้นก่อน → เติมด้วยวรรณยุกต์ใกล้ (2↔3 ก่อน) ของคำเดิม → ของพินอินที่สลับแล้ว"""
    picked, seen = [], {w["pinyin"]}
    swaps = _retro_swaps(w)
    pools = [swaps, _tone_variants(rng, w) or []] + [_tone_variants(rng, {"pinyin": lab}) or [] for lab, _ in swaps[:1]]
    for pool in pools:
        for lab, trap in pool:
            if len(picked) == 3:
                break
            if lab not in seen:
                seen.add(lab)
                picked.append((lab, trap))
    return picked if swaps and len(picked) == 3 else None


def _sentences(cur) -> list[dict]:
    """ประโยคที่ทีมอนุมัติแล้ว (ใช้ออกข้อเรียงคำ/อ่านประโยค/เติมคำ/ฟังประโยค) + รหัสคำตามลำดับ"""
    cur.execute(
        """select s.id, s.category, s.tokens, s.meaning_th, s.pinyin, s.focus_th, s.audio_path, sk.code as skill_code,
                  array(select sw.word_id from public.sentence_words sw where sw.sentence_id = s.id order by sw.position) as word_ids
             from public.sentences s left join public.skills sk on sk.id = s.skill_id
            where s.status = 'approved' order by s.id"""
    )
    return [s for s in cur.fetchall() if len(s["word_ids"]) == len(s["tokens"]) >= 2]


def _build_order_item(rng, s: dict) -> dict | None:
    """ข้อเรียงประโยค: โจทย์ = คำแปลไทย · ตัวเลือก = คำของประโยคสลับลำดับ (อ้างรหัสคำ) · เฉลย = ลำดับที่ถูก"""
    pairs = list(zip(s["word_ids"], s["tokens"]))
    shuf = pairs
    for _ in range(12):
        shuf = rng.sample(pairs, len(pairs))
        if [t for _, t in shuf] != s["tokens"]:
            break
    return dict(module="grammar", item_type="word_order", category=s["category"], audio_path=None, stem=s["meaning_th"],
                choices=[{"word_id": i, "label": tk} for i, tk in shuf], answer_key={"order": s["tokens"], "sentence_id": s["id"]},
                item_format="word_order", target_id=None, kcs=[s["skill_code"]] if s["skill_code"] else [])


# ── ข้อเติมคำ — ตรรกะเดียวกับหน้าเติมคำของผู้เรียน (apps/web/src/app/(app)/practice/fill) ──
# ช่องที่เจาะ: คำของ KC ประโยค → คำไวยากรณ์ที่ "จุดที่ฝึก" เอ่ยถึง → คำไวยากรณ์ตัวอื่น → คำเนื้อหาที่ไม่ใช่คำแรก/สรรพนาม
# โจทย์มีคำแปลไทยกำกับ ให้เฉลยมีข้อเดียว (ไม่มีคำแปล "我＿＿喜欢你" เติม 也/很/不 ก็ถูกหมด)
GRAM_CLASS = {
    "MW": ["个", "本", "块", "口", "岁", "些", "件", "张"],
    "ADV": ["也", "都", "很", "不", "没", "太", "还", "正在"],
    "FINAL": ["吗", "呢", "吧", "了"],
    "STRUCT": ["的", "得"],
    "VERB": ["是", "在", "有", "和", "想", "要", "会", "能"],
    "QW": ["什么", "几", "多少", "谁", "哪", "哪儿", "怎么"],
}
CLASS_OF = {w: c for c, ws in GRAM_CLASS.items() for w in ws}
KC_WORDS = {"TL-GRAM-DE-ORDER": ["的"], "TL-GRAM-MW": GRAM_CLASS["MW"], "TL-GRAM-ADV": GRAM_CLASS["ADV"], "TL-GRAM-LE": ["了"], "TL-GRAM-COMPL": ["得"]}
# เติมแทนกันได้ในบางบริบท หรือคำแปลไทยซ้อนกัน → ห้ามเป็นตัวลวงของกันและกัน (กันเฉลยกำกวม)
CONFUSABLE = [{"不", "没"}, {"很", "太", "真", "非常"}, {"和", "跟"}, {"想", "要"}, {"会", "能"}, {"吗", "吧"}, {"在", "正在"}, {"几", "多少"}, {"个", "块"}]
PRONOUNS = {"我", "你", "您", "他", "她", "它", "我们", "你们", "他们", "她们"}


def _senses(w: dict) -> set[str]:
    return {x.strip() for x in re.split(r"[,/;、()（）]", w.get("meaning_th") or "") if x.strip()}


def _pick_blank(rng, s: dict) -> int | None:
    toks = s["tokens"]
    kcw = KC_WORDS.get(s.get("skill_code") or "", [])
    focus = s.get("focus_th") or ""
    for test in (lambda i, t: t in kcw, lambda i, t: t in CLASS_OF and t in focus, lambda i, t: i > 0 and t in CLASS_OF):
        hit = next((i for i, t in enumerate(toks) if test(i, t)), None)
        if hit is not None:
            return hit
    rest = [i for i, t in enumerate(toks) if i > 0 and t not in PRONOUNS]
    return rng.choice(rest) if rest else None


def _fill_distractors(rng, s: dict, ans: str, everyone: list, same_cat: list) -> list | None:
    """ตัวลวง 3 คำจากคลังคำ: คำไวยากรณ์กลุ่มเดียวกับคำตอบก่อน · ไม่ซ้ำคำในประโยค · ไม่ใช่คู่ที่เติมแทนกันได้/คำแปลซ้อน"""
    by_hz = {w["hanzi"]: w for w in everyone}
    ans_w = by_hz.get(ans, {"meaning_th": ""})
    own = set(s["tokens"])

    def bad(w):
        h = w["hanzi"]
        return (h in own or h in PRONOUNS or any(ans in g and h in g for g in CONFUSABLE)
                or (CLASS_OF.get(ans) == "MW" and ans != "个" and h == "个")   # 个 ใช้แทนลักษณนามอื่นได้ในภาษาพูด
                or bool(_senses(w) & _senses(ans_w)))
    cls = CLASS_OF.get(ans)
    if cls:
        tiers = [[by_hz[h] for h in GRAM_CLASS[cls] if h in by_hz], [by_hz[h] for h in CLASS_OF if h in by_hz and CLASS_OF[h] != cls]]
    else:
        tiers = [[w for w in same_cat if w["hanzi"] not in CLASS_OF], [w for w in everyone if w["hanzi"] not in CLASS_OF]]
    out, seen = [], set()
    for tier in tiers:
        for w in rng.sample(tier, len(tier)):
            if len(out) == 3:
                break
            if w["hanzi"] not in seen and not bad(w):
                seen.add(w["hanzi"])
                out.append(w)
    return out if len(out) == 3 else None


def _near_sentences(rng, s: dict, sentences: list) -> list:
    """ประโยคอื่นเรียงจากคล้ายสุด (ใช้คำร่วมกันมาก → หมวดเดียวกัน) — ตัวลวงที่ต้องอ่าน/ฟังจริงถึงแยกออก"""
    own = set(s["tokens"])
    return sorted((o for o in sentences if o["id"] != s["id"] and o["meaning_th"] != s["meaning_th"]),
                  key=lambda o: (-len(own & set(o["tokens"])), o["category"] != s["category"], rng.random()))


def _build_sentence_item(rng, fmt: str, s: dict, sentences: list, everyone: list, by_cat: dict) -> dict | None:
    """ข้อจากประโยคที่ทีมอนุมัติแล้ว 1 ประโยค — answer_key มี sentence_id เสมอ (กันใช้ประโยคซ้ำในชุด) + kcs ที่ผูกชัดเจน"""
    if fmt == "word_order":
        return _build_order_item(rng, s)
    spec = FORMATS[fmt]
    hz = "".join(s["tokens"])
    row = dict(module=spec["module"], item_type=spec["item_type"], category=s["category"], audio_path=None, item_format=fmt, target_id=None, kcs=[])
    if fmt == "read_sentence":
        ds = _near_sentences(rng, s, sentences)[:3]
        if len(ds) < 3:
            return None
        ch = [{"sentence_id": x["id"], "label": x["meaning_th"]} for x in [s, *ds]]
        rng.shuffle(ch)
        row.update(stem=hz, choices=ch, answer_key={"sentence_id": s["id"], "kcs": []})
    elif fmt == "listen_sentence_tf":
        if not s.get("audio_path"):
            return None
        shown = s
        if rng.random() < 0.5:
            shown = next(iter(_near_sentences(rng, s, sentences)), s)
        row.update(stem=shown["meaning_th"], audio_path=s["audio_path"],
                   choices=[{"sentence_id": s["id"], "label": hz, "role": "audio"}, {"sentence_id": shown["id"], "label": shown["meaning_th"], "role": "shown"}],
                   answer_key={"answer": shown["id"] == s["id"], "sentence_id": s["id"], "kcs": []})
    elif fmt == "fill_blank":
        b = _pick_blank(rng, s)
        if b is None:
            return None
        ans, ans_id = s["tokens"][b], s["word_ids"][b]
        ds = _fill_distractors(rng, s, ans, everyone, by_cat.get(s["category"], []))
        if not ds:
            return None
        ch = [{"word_id": ans_id, "label": ans}] + [{"word_id": w["id"], "label": w["hanzi"]} for w in ds]
        rng.shuffle(ch)
        kcs = [s["skill_code"]] if s.get("skill_code") and ans in KC_WORDS.get(s["skill_code"], []) else []
        blanked = "".join("＿＿" if i == b else t for i, t in enumerate(s["tokens"]))
        row.update(stem=f"{blanked} — {s['meaning_th']}", choices=ch, kcs=kcs,
                   answer_key={"word_id": ans_id, "sentence_id": s["id"], "blank": b, "kcs": kcs})
    else:
        return None
    return row


def _sync_kcs(cur, item_id: int, answer_key: dict) -> None:
    """ป้ายหน่วยความรู้จุดผิดคนไทยของข้อ ให้ตรงกับเนื้อข้อปัจจุบัน (หลังสุ่มใหม่/เลิกทำ)"""
    codes = set((answer_key or {}).get("traps", {}).values()) | set((answer_key or {}).get("kcs", []))
    sid = (answer_key or {}).get("sentence_id")
    if sid and "kcs" not in (answer_key or {}):   # ข้อเรียงคำ (รุ่นแรก) ไม่เก็บ kcs → ใช้ KC ของประโยค
        cur.execute("select sk.code from public.sentences s join public.skills sk on sk.id = s.skill_id where s.id = %s", (sid,))
        r = cur.fetchone()
        if r:
            codes.add(r["code"])
    cur.execute("delete from public.item_skills where item_id = %s and skill_id in (select id from public.skills where type = 'thai_l1')", (item_id,))
    for c in codes:
        cur.execute("insert into public.item_skills (item_id, skill_id) select %s, id from public.skills where code = %s on conflict do nothing", (item_id, c))


def _next_version(cur, code: str) -> int:
    """เลขฉบับใหม่ = เลขสูงสุดที่เคยใช้กับรหัสนี้ + 1 — จำไว้ในตาราง exam_form_counters จึงไม่ซ้ำแม้ลบชุดกลางทาง"""
    cur.execute(
        """insert into public.exam_form_counters as c (code, last_version)
           values (%(code)s, (select coalesce(max(version), 0) + 1 from public.exam_forms where code = %(code)s))
           on conflict (code) do update
              set last_version = greatest(c.last_version + 1, (select coalesce(max(version), 0) + 1 from public.exam_forms where code = %(code)s))
           returning last_version as v""",
        {"code": code},
    )
    return cur.fetchone()["v"]


def _check_counts(kind: str, rows: list[tuple[str, Optional[int], int]], label: str = "ขอ") -> None:
    """ตรวจจำนวนข้อตามกติกาชนิดชุด · rows = (รูปแบบข้อ, หมวด, จำนวน)"""
    r = RULES[kind]
    total = sum(n for _, _, n in rows)
    if r.get("exact") and total != r["exact"]:
        raise HTTPException(422, f"{KINDS[kind]} ต้องมี {r['exact']} ข้อพอดี (ฟัง {r['listen']} อ่าน {r['exact'] - r['listen']}) — {label} {total} ข้อ")
    if r.get("listen") is not None:
        listen = sum(n for f, _, n in rows if FORMATS.get(f, {}).get("module") == "listening")
        if listen != r["listen"]:
            raise HTTPException(422, f"{KINDS[kind]} ต้องเป็นข้อฟัง {r['listen']} ข้อ อ่าน {r['exact'] - r['listen']} ข้อ — {label}ฟัง {listen} อ่าน {total - listen}")
    if total < r["min"]:
        raise HTTPException(422, f"{KINDS[kind]} ต้องมีอย่างน้อย {r['min']} ข้อ — {label} {total} ข้อ")


def _distractors(rng, target, same_cat, everyone, label, n=3):
    used = {label(target)}
    out = []
    for pool in (same_cat, everyone):
        for w in rng.sample(pool, len(pool)):
            if len(out) >= n:
                break
            if w["id"] == target["id"] or label(w) in used:
                continue
            used.add(label(w))
            out.append(w)
        if len(out) >= n:
            break
    return out if len(out) >= n else None


def _build_item(rng, fmt: str, target: dict, same_cat: list, everyone: list) -> dict | None:
    """ประกอบ 1 ข้อ → dict พร้อมลงตาราง items (choices เก็บ รหัสคำ + ป้าย · answer_key = เฉลยตายตัว)"""
    spec = FORMATS[fmt]
    row = dict(module=spec["module"], item_type=spec["item_type"], category=target["category"],
               audio_path=None, choices=None, answer_key=None, stem="", item_format=fmt, target_id=target["id"])
    if fmt == "listen_word":
        ds = _distractors(rng, target, same_cat, everyone, lambda w: w["hanzi"])
        if not ds or not target["audio_path"]:
            return None
        ch = [{"word_id": w["id"], "label": w["hanzi"]} for w in [target, *ds]]
        rng.shuffle(ch)
        row.update(stem="ฟังเสียง แล้วเลือกคำที่ได้ยิน", audio_path=target["audio_path"], choices=ch, answer_key={"word_id": target["id"]})
    elif fmt == "read_meaning":
        ds = _distractors(rng, target, same_cat, everyone, lambda w: w["meaning_th"])
        if not ds:
            return None
        ch = [{"word_id": w["id"], "label": w["meaning_th"]} for w in [target, *ds]]
        rng.shuffle(ch)
        row.update(stem=target["hanzi"], choices=ch, answer_key={"word_id": target["id"]})
    elif fmt == "meaning_hanzi":
        ds = _distractors(rng, target, same_cat, everyone, lambda w: w["hanzi"])
        if not ds:
            return None
        ch = [{"word_id": w["id"], "label": w["hanzi"]} for w in [target, *ds]]
        rng.shuffle(ch)
        row.update(stem=target["meaning_th"], choices=ch, answer_key={"word_id": target["id"]})
    elif fmt == "true_false":
        shown = target
        if rng.random() < 0.5:
            others = [w for w in (same_cat or everyone) if w["id"] != target["id"] and w["meaning_th"] != target["meaning_th"]]
            if others:
                shown = rng.choice(others)
        row.update(
            stem=f"{target['hanzi']}  =  {shown['meaning_th']}",
            choices=[{"word_id": target["id"], "label": target["hanzi"], "role": "stem"},
                     {"word_id": shown["id"], "label": shown["meaning_th"], "role": "shown"}],
            answer_key={"answer": shown["id"] == target["id"]},
        )
    elif fmt == "listen_tone":
        if not _tone_ok(target):
            return None
        v = _tone_variants(rng, target)
        if not v:
            return None
        ch = [{"word_id": target["id"], "label": target["pinyin"]}] + [{"word_id": None, "label": lab} for lab, _ in v]
        rng.shuffle(ch)
        traps = {lab: trap for lab, trap in v if trap}
        row.update(stem="ฟังเสียง แล้วเลือกพินอินที่ถูก", audio_path=target["audio_path"], choices=ch,
                   answer_key={"word_id": target["id"], "traps": traps}, kcs=sorted(set(traps.values())))
    elif fmt == "listen_initial":
        if not _retro_ok(target):
            return None
        v = _retro_variants(rng, target)
        if not v:
            return None
        ch = [{"word_id": target["id"], "label": target["pinyin"]}] + [{"word_id": None, "label": lab} for lab, _ in v]
        rng.shuffle(ch)
        traps = {lab: trap for lab, trap in v if trap}
        row.update(stem="ฟังเสียง แล้วเลือกพินอินที่ถูก (ม้วนลิ้นหรือไม่ม้วน)", audio_path=target["audio_path"], choices=ch,
                   answer_key={"word_id": target["id"], "traps": traps, "variant": "retro"}, kcs=sorted(set(traps.values())))
    elif fmt == "listen_image":
        pool_img = [w for w in same_cat if w["image_path"]]
        ds = _distractors(rng, target, pool_img, [w for w in everyone if w["image_path"]], lambda w: w["image_path"])
        if not ds or not target["audio_path"] or not target["image_path"]:
            return None
        ch = [{"word_id": w["id"], "label": w["image_path"]} for w in [target, *ds]]
        rng.shuffle(ch)
        row.update(stem="ฟังเสียง แล้วเลือกรูป", audio_path=target["audio_path"], choices=ch, answer_key={"word_id": target["id"]})
    else:
        return None
    return row


def compose_form(cur, spec: ComposeIn) -> dict:
    """ประกอบชุดตามพิมพ์เขียว → เขียน exam_forms + form_blueprints + items + item_skills + form_items (ใน transaction ของผู้เรียก)"""
    for b in spec.blueprint:
        if b.item_format in BLOCKED_FORMATS:
            label, _, note = BLOCKED_FORMATS[b.item_format]
            raise HTTPException(422, f"{label}: ยังสร้างไม่ได้ — {note}")
        if b.item_format not in FORMATS:
            raise HTTPException(422, f"ไม่รู้จักรูปแบบข้อ '{b.item_format}' — ใช้: {', '.join(FORMATS)}")
    if spec.kind == "placement":
        raise HTTPException(422, "ข้อสอบวัดระดับนำเข้าจากไฟล์เท่านั้น (POST /admin/forms/import)")
    if spec.kind == "mock" and any(b.item_format == "word_order" for b in spec.blueprint):
        raise HTTPException(422, "ข้อสอบจำลอง HSK 1 มีแต่ฟังกับอ่าน — ไม่มีข้อเรียงประโยค")
    rule = RULES[spec.kind]
    bp_cats = [b.category for b in spec.blueprint]
    if rule["scope"] == "one":
        if None in bp_cats or len(set(bp_cats)) != 1:
            raise HTTPException(422, f"{KINDS[spec.kind]} ต้องอยู่ในหมวดเดียว — เลือกหลายหมวดให้สร้างหมวดละ 1 ชุด")
    else:
        per = {}
        for b in spec.blueprint:
            if b.category is None:
                raise HTTPException(422, f"{KINDS[spec.kind]} ต้องระบุหมวดทุกแถว (ดึงจากทุกหมวด หมวดละเท่ากัน)")
            per[b.category] = per.get(b.category, 0) + b.item_count
        if sorted(per) != [1, 2, 3, 4, 5] or len(set(per.values())) != 1:
            raise HTTPException(422, f"{KINDS[spec.kind]} ต้องดึงจากหมวด 1–5 หมวดละเท่ากัน — ตอนนี้ {per}")
    _check_counts(spec.kind, [(b.item_format, b.category, b.item_count) for b in spec.blueprint])
    time_limit_s = spec.time_limit_s or rule["minutes"] * 60
    rng = random.Random(spec.seed)
    skills = _skills(cur)
    everyone = _words(cur, spec.hsk_level)
    by_cat: dict[int, list] = {}
    for w in everyone:
        by_cat.setdefault(w["category"], []).append(w)

    cats = sorted({b.category for b in spec.blueprint if b.category})
    code = spec.code or (f"HSK{spec.hsk_level}-{spec.kind.upper()}-" + (f"C{cats[0]}" if len(cats) == 1 else "ALL"))
    version = _next_version(cur, code)
    name = spec.name_th or (f"{NAME_PREFIX[spec.kind]}" + (f" หมวด {cats[0]}" if len(cats) == 1 else " รวมทุกหมวด") + f" ฉบับ {version}")

    cur.execute(
        """insert into public.exam_forms (code, version, name_th, kind, hsk_level, time_limit_s, research_use_only, status)
           values (%s, %s, %s, %s, %s, %s, %s, 'draft') returning id""",
        (code, version, name, spec.kind, spec.hsk_level, time_limit_s, spec.kind == "pretest"),
    )
    form_id = cur.fetchone()["id"]

    used_targets: set[int] = set()
    used_sentences: set[int] = set()
    sentences = _sentences(cur) if any(b.item_format in SENTENCE_FORMATS for b in spec.blueprint) else []
    built: list[dict] = []
    shortages: list[str] = []
    for b in spec.blueprint:
        f = FORMATS[b.item_format]
        cur.execute(
            "insert into public.form_blueprints (form_id, module, item_format, category, skill_id, item_count) values (%s,%s,%s,%s,%s,%s)",
            (form_id, f["module"], b.item_format, b.category, skills.get(f["skill"]), b.item_count),
        )
    # แถวที่ต้องใช้ประโยคมีเสียงเลือกประโยคก่อน (ประโยคมีเสียงมีจำกัด) · ลำดับข้อในชุดยังตามพิมพ์เขียว (เรียงคืนด้วย bp ตอนท้าย)
    order_rows = sorted(range(len(spec.blueprint)), key=lambda i: FORMATS[spec.blueprint[i].item_format]["needs"] != "sentence_audio")
    for bi in order_rows:
        b = spec.blueprint[bi]
        f = FORMATS[b.item_format]
        if b.item_format in SENTENCE_FORMATS:
            pool_s = [s for s in sentences if (s["category"] == b.category or not b.category) and s["id"] not in used_sentences]
            if f["needs"] == "sentence_audio":
                pool_s = [s for s in pool_s if s["audio_path"]]
            made = 0
            for s in rng.sample(pool_s, len(pool_s)):
                if made >= b.item_count:
                    break
                item = _build_sentence_item(rng, b.item_format, s, sentences, everyone, by_cat)
                if item:
                    built.append({**item, "bp": bi})
                    used_sentences.add(s["id"])
                    made += 1
            if made < b.item_count:
                why = "ประโยคที่มีไฟล์เสียงไม่พอ" if f["needs"] == "sentence_audio" else "ประโยคที่ทีมอนุมัติแล้วไม่พอ"
                shortages.append(f"{f['label']} หมวด {b.category or 'รวม'}: ขอ {b.item_count} ได้ {made} ({why} — 1 ประโยคใช้ได้ข้อเดียวต่อชุด)")
            continue
        pool = by_cat.get(b.category, []) if b.category else everyone
        if f["needs"] == "retro":
            pool = [w for w in pool if _retro_ok(w)]
        if f["needs"] == "tone":
            pool = [w for w in pool if _tone_ok(w)]
        if f["needs"] == "audio":
            pool = [w for w in pool if w["audio_path"]]
        if f["needs"] == "image":
            pool = [w for w in pool if w["image_path"]]
        fresh = [w for w in pool if w["id"] not in used_targets] or pool
        order = rng.sample(fresh, len(fresh))
        if not b.category:  # ทุกหมวด → กระจายให้ครบหมวดก่อน
            order.sort(key=lambda w: (sum(1 for x in built if x["category"] == w["category"]), rng.random()))
        made = 0
        for w in order:
            if made >= b.item_count:
                break
            item = _build_item(rng, b.item_format, w, by_cat.get(w["category"], []), everyone)
            if item:
                built.append({**item, "bp": bi})
                used_targets.add(w["id"])
                made += 1
        if made < b.item_count:
            shortages.append(f"{FORMATS[b.item_format]['label']} หมวด {b.category or 'รวม'}: ขอ {b.item_count} ได้ {made} (คำที่ใช้ได้ไม่พอ)")
    built.sort(key=lambda it: it["bp"])   # stable → ข้อในแถวเดียวกันคงลำดับเดิม

    if not built:
        raise HTTPException(422, "ประกอบไม่ได้สักข้อ: " + " · ".join(shortages))
    if shortages:   # ได้ไม่ครบ → ตรวจกติกากับจำนวนที่ได้จริง (ไม่ผ่าน = ยกเลิกทั้งชุด)
        _check_counts(spec.kind, [(it["item_format"], it["category"], 1) for it in built], label="คำในคลังพอทำได้แค่")

    preview = []
    for pos, it in enumerate(built, start=1):
        cur.execute(
            """insert into public.items (module, item_type, category, stem, choices, answer_key, audio_path, hsk_level, status)
               values (%s,%s,%s,%s,%s,%s,%s,%s,'approved') returning id""",
            (it["module"], it["item_type"], it["category"], it["stem"], Jsonb(it["choices"]), Jsonb(it["answer_key"]), it["audio_path"], spec.hsk_level),
        )
        item_id = cur.fetchone()["id"]
        sk = ({skills.get(FORMATS[it["item_format"]]["skill"]), skills.get(f"VOCAB-C{it['category']}")} | {skills.get(k) for k in it.get("kcs", [])}) - {None}
        for s in sk:
            cur.execute("insert into public.item_skills (item_id, skill_id) values (%s,%s) on conflict do nothing", (item_id, s))
        cur.execute("insert into public.form_items (form_id, item_id, position) values (%s,%s,%s)", (form_id, item_id, pos))
        ans = it["answer_key"]
        answer_label = (" ".join(ans["order"]) if "order" in ans
                        else ("จริง" if ans["answer"] else "เท็จ") if "answer" in ans
                        else next((c["label"] for c in it["choices"] if c.get("word_id") == ans["word_id"]), None) if "word_id" in ans
                        else next((c["label"] for c in it["choices"] if c.get("sentence_id") == ans.get("sentence_id")), None))
        preview.append(dict(position=pos, item_id=item_id, item_format=it["item_format"], category=it["category"], stem=it["stem"],
                            audio_path=it["audio_path"], choices=[c["label"] for c in it["choices"]], answer=answer_label))
    cur.execute("update public.exam_forms set item_count = %s where id = %s", (len(built), form_id))
    return dict(form=dict(id=form_id, code=code, version=version, name_th=name, kind=spec.kind, hsk_level=spec.hsk_level, item_count=len(built),
                          time_limit_s=time_limit_s, status="draft"),
                shortages=shortages, items=preview)


def import_form(cur, spec: ImportIn) -> dict:
    """รับข้อสอบที่ AI ร่าง (ไฟล์ JSON) → ชุด draft + ข้อ 'pending' (รอทีมตรวจ CG-09) + ช้อยส์ข้อความ (ตาราง 34)"""
    rule = RULES[spec.kind]
    if spec.kind == "mock" and len(spec.items) != rule["exact"]:
        raise HTTPException(422, f"ข้อสอบจำลองต้องมี {rule['exact']} ข้อพอดี — ไฟล์มี {len(spec.items)} ข้อ")
    if len(spec.items) < rule["min"]:
        raise HTTPException(422, f"{KINDS[spec.kind]} ต้องมีอย่างน้อย {rule['min']} ข้อ (แนะนำ 25) — ไฟล์มี {len(spec.items)} ข้อ")
    stems = [it.stem for it in spec.items]
    dup = next((i for i, s in enumerate(stems) if s in stems[:i]), None)
    if dup is not None:
        raise HTTPException(422, f"ข้อ {dup + 1}: โจทย์ซ้ำกับข้อ {stems.index(stems[dup]) + 1}")
    time_limit_s = spec.time_limit_s or rule["minutes"] * 60
    code = spec.code or f"HSK{spec.hsk_level}-{spec.kind.upper()}-IMPORT"
    version = _next_version(cur, code)
    cur.execute(
        """insert into public.exam_forms (code, version, name_th, kind, hsk_level, time_limit_s, research_use_only, status)
           values (%s,%s,%s,%s,%s,%s,false,'draft') returning id""",
        (code, version, spec.name_th.strip() or f"{KINDS[spec.kind]} ฉบับ {version}", spec.kind, spec.hsk_level, time_limit_s),
    )
    form_id = cur.fetchone()["id"]
    n = 0
    for pos, it in enumerate(spec.items, start=1):
        if it.answer_index >= len(it.choices):
            raise HTTPException(422, f"ข้อ {pos}: answer_index {it.answer_index} เกินจำนวนช้อยส์ {len(it.choices)}")
        cur.execute(
            """insert into public.items (module, item_type, stem, choices, answer_key, audio_path, hsk_level, status)
               values ('reading', 'imported_mcq', %s, null, %s, %s, %s, 'pending') returning id""",
            (it.stem, Jsonb({"position": it.answer_index + 1, "source": spec.source_note, "ai": spec.ai_drafted}), it.audio_path, spec.hsk_level),
        )
        item_id = cur.fetchone()["id"]
        for i, text in enumerate(it.choices, start=1):
            cur.execute("insert into public.item_choice_texts (item_id, position, text, is_correct) values (%s,%s,%s,%s)",
                        (item_id, i, text, i == it.answer_index + 1))
        cur.execute("insert into public.form_items (form_id, item_id, position) values (%s,%s,%s)", (form_id, item_id, pos))
        n += 1
    cur.execute("update public.exam_forms set item_count = %s where id = %s", (n, form_id))
    return dict(form=dict(id=form_id, code=code, version=version, name_th=spec.name_th, kind=spec.kind, hsk_level=spec.hsk_level, item_count=n,
                          time_limit_s=time_limit_s, status="draft"),
                items_pending=n, note="ข้อทั้งหมดสถานะ 'รอตรวจ' — ทีมตรวจแล้วค่อยเปิดใช้ชุด (CG-09)")


def _run(fn, spec, dry_run: bool):
    with connect() as conn:
        with conn.cursor() as cur:
            out = fn(cur, spec)
        if dry_run:
            conn.rollback()
            out["dry_run"] = True
        else:
            conn.commit()
    return out


# ── ปลายทาง ──
@router.get("/catalog", dependencies=[Depends(require_admin)])
def catalog():
    """ตัวเลือกสำหรับหน้าสร้างชุด: ชนิดชุด · หมวด (จำนวนคำที่ใช้ได้) · รูปแบบข้อ (พร้อมใช้ไหม)"""
    with connect() as conn, conn.cursor() as cur:
        cur.execute(
            """select c.id, c.name_th, count(w.id) filter (where w.meaning_th <> '' and (w.th_reviewed or w.review_status='approved')) as words_ready,
                      count(w.audio_path) as words_with_audio, count(w.image_path) as words_with_image,
                      (select count(*) from public.sentences s where s.category = c.id and s.status = 'approved') as sentences_ready,
                      (select count(*) from public.sentences s where s.category = c.id and s.status in ('draft','pending')) as sentences_pending,
                      (select count(*) from public.sentences s where s.category = c.id and s.status = 'approved' and s.audio_path is not null) as sentences_audio
                 from public.categories c left join public.words w on w.category = c.id group by c.id, c.name_th order by c.id"""
        )
        cats = cur.fetchall()
        tone_ok, retro_ok = {}, {}
        for w in _words(cur, 1):
            if _tone_ok(w):
                tone_ok[w["category"]] = tone_ok.get(w["category"], 0) + 1
            if _retro_ok(w):
                retro_ok[w["category"]] = retro_ok.get(w["category"], 0) + 1
        for c in cats:
            c["tone_ready"] = tone_ok.get(c["id"], 0)
            c["retro_ready"] = retro_ok.get(c["id"], 0)
        cur.execute("select id, code, name_th, type from public.skills where type in ('skill','vocab') order by id")
        skills = cur.fetchall()
    img = sum(c["words_with_image"] for c in cats)
    sen = sum(c["sentences_ready"] for c in cats)
    pend = sum(c["sentences_pending"] for c in cats)
    sen_audio = sum(c["sentences_audio"] for c in cats)

    def avail(v):
        if v["needs"] == "image" and img == 0:
            return False, "ยังไม่มีรูปในคลังคำ (words.image_path ว่างทั้ง 300 คำ)"
        if v["needs"] in ("sentence", "sentence_audio") and sen == 0:
            return False, f"ยังไม่มีประโยคที่ทีมอนุมัติ (รอตรวจ {pend} ประโยค — ตรวจได้ที่ คลังคำศัพท์ › ประโยค)"
        if v["needs"] == "sentence_audio" and sen_audio == 0:
            return False, "ประโยคที่อนุมัติแล้วยังไม่มีไฟล์เสียง (สร้างด้วย scripts/generate_audio.py --sentences)"
        return True, None
    fmts = [dict(id=k, label=v["label"], module=v["module"], skill=v["skill"], needs=v["needs"], available=avail(v)[0], note=avail(v)[1]) for k, v in FORMATS.items()]
    fmts += [dict(id=k, label=lab, module=mod, skill=None, needs="content", available=False, note=note) for k, (lab, mod, note) in BLOCKED_FORMATS.items()]
    return dict(kinds=[dict(id=k, label=v, **RULES[k]) for k, v in KINDS.items()], categories=cats, formats=fmts, skills=skills, status_th=STATUS_TH)


@router.get("/forms", dependencies=[Depends(require_admin)])
def list_forms():
    """รายการชุดทั้งหมด (เลขรัน = code + version) พร้อมหมวดจากพิมพ์เขียว"""
    with connect() as conn, conn.cursor() as cur:
        cur.execute(
            """select f.id, f.code, f.version, f.name_th, f.kind, f.hsk_level, f.item_count, f.status, f.published_at, f.created_at,
                      (select string_agg(distinct coalesce(b.category::text, 'รวม'), ',') from public.form_blueprints b where b.form_id = f.id) as categories,
                      (select count(*) from public.sessions s where s.form_id = f.id) as sessions,
                      (select count(*) from public.form_items fi join public.items i on i.id = fi.item_id where fi.form_id = f.id and i.status <> 'approved') as pending_items,
                      (select count(*) from public.form_items fi join public.items i on i.id = fi.item_id where fi.form_id = f.id and i.item_type = 'imported_mcq') as imported_items,
                      (select count(*) from public.form_items fi join public.items i on i.id = fi.item_id where fi.form_id = f.id and i.item_type = 'imported_mcq'
                          and coalesce((i.answer_key->>'ai')::boolean, true)) as ai_items
                 from public.exam_forms f order by f.created_at desc, f.id desc"""
        )
        return dict(forms=cur.fetchall())


@router.get("/forms/{form_id}", dependencies=[Depends(require_admin)])
def form_detail(form_id: int):
    with connect() as conn, conn.cursor() as cur:
        cur.execute(
            """select f.*,
                      (select string_agg(distinct coalesce(b.category::text, 'รวม'), ',') from public.form_blueprints b where b.form_id = f.id) as categories,
                      (select count(*) from public.sessions s where s.form_id = f.id) as sessions,
                      (select count(*) from public.form_items fi join public.items i on i.id = fi.item_id where fi.form_id = f.id and i.status <> 'approved') as pending_items,
                      (select count(*) from public.form_items fi join public.items i on i.id = fi.item_id where fi.form_id = f.id and i.item_type = 'imported_mcq') as imported_items,
                      (select count(*) from public.form_items fi join public.items i on i.id = fi.item_id where fi.form_id = f.id and i.item_type = 'imported_mcq'
                          and coalesce((i.answer_key->>'ai')::boolean, true)) as ai_items
                 from public.exam_forms f where f.id = %s""",
            (form_id,),
        )
        form = cur.fetchone()
        if not form:
            raise HTTPException(404, f"ไม่พบชุด id={form_id}")
        cur.execute("select id, module, item_format, category, skill_id, item_count from public.form_blueprints where form_id = %s order by id", (form_id,))
        bp = cur.fetchall()
        cur.execute(
            """select fi.position, i.id, i.module, i.item_type, i.category, i.stem, i.choices, i.answer_key, i.audio_path, i.status,
                      (select json_agg(json_build_object('position', t.position, 'text', t.text, 'is_correct', t.is_correct) order by t.position)
                         from public.item_choice_texts t where t.item_id = i.id) as choice_texts
                 from public.form_items fi join public.items i on i.id = fi.item_id where fi.form_id = %s order by fi.position""",
            (form_id,),
        )
        items = cur.fetchall()
    return dict(form=form, blueprint=bp, items=items)


@router.post("/forms/compose", dependencies=[Depends(require_admin)])
def compose(body: ComposeIn):
    """ปุ่ม "เจน": ประกอบชุดจากพิมพ์เขียว — ข้อทุกข้อลงตาราง items อ้างรหัสคำ · ได้ชุด draft มีเลขรัน · dry_run=true = ดูตัวอย่างไม่บันทึก"""
    return _run(compose_form, body, body.dry_run)


@router.post("/forms/prepost", dependencies=[Depends(require_admin)])
def prepost(body: PrePostIn):
    """ปุ่ม "เจน pre/post": หยิบคำจากทุกหมวดตามสัดส่วนที่กำหนด แล้วปั้นเป็นข้อของชุดก่อน-หลังเรียนแยกต่างหาก (PL-09 ข้อไม่ซ้ำชุดฝึก)
    ชุดเดียวใช้ทั้ง pre และ post (sessions.kind แยก) · เจนครั้งเดียว"""
    fmts = [f for f in body.formats if f in FORMATS] or ["listen_word", "read_meaning"]
    rows = []
    with connect() as conn, conn.cursor() as cur:
        cur.execute("select id from public.categories order by id")
        cat_ids = [r["id"] for r in cur.fetchall()]
    for c in cat_ids:
        base, extra = divmod(body.per_category, len(fmts))
        for i, f in enumerate(fmts):
            n = base + (1 if i < extra else 0)
            if n:
                rows.append(BlueprintRow(item_format=f, category=c, item_count=n))
    spec = ComposeIn(kind="pretest", hsk_level=body.hsk_level, name_th=body.name_th, code=f"HSK{body.hsk_level}-PREPOST",
                     blueprint=rows, seed=body.seed, dry_run=body.dry_run)
    return _run(compose_form, spec, body.dry_run)


@router.post("/forms/import", dependencies=[Depends(require_admin)])
def import_items(body: ImportIn):
    """นำเข้าข้อสอบที่ AI ร่างเป็นไฟล์ JSON (ข้อสอบวัดระดับ / ข้อสอบจำลอง) → ชุด draft + ข้อ 'รอตรวจ' + ช้อยส์ข้อความ"""
    return _run(import_form, body, body.dry_run)


class ReviewIn(BaseModel):
    status: Literal["approved", "rejected", "pending"]
    approved_by: Optional[str] = Field(default=None, description="uuid ผู้อนุมัติ (บัญชี role approver) — บังคับโดย trigger RO-03")
    reject_reason: Optional[str] = None


@router.post("/items/{item_id}/review", dependencies=[Depends(require_admin)])
def review_item(item_id: int, body: ReviewIn):
    """ทีมตรวจข้อ import: อนุมัติ/ตีกลับ — อนุมัติต้องระบุผู้อนุมัติ (trigger ตรวจว่าเป็น approver จริง)"""
    with connect() as conn, conn.cursor() as cur:
        try:
            cur.execute("update public.items set status = %s, approved_by = %s, reject_reason = %s where id = %s returning id, status",
                        (body.status, body.approved_by, body.reject_reason, item_id))
        except psycopg.Error as e:
            raise HTTPException(409, str(e).splitlines()[0])
        row = cur.fetchone()
        conn.commit()
    if not row:
        raise HTTPException(404, f"ไม่พบข้อ id={item_id}")
    return row


def _form_row(cur, form_id: int) -> dict:
    cur.execute(
        """select f.id, f.code, f.version, f.kind, f.status, f.published_at, f.name_th,
                  (select count(*) from public.sessions s where s.form_id = f.id) as sessions,
                  (select count(*) from public.form_items fi where fi.form_id = f.id) as items,
                  (select count(*) from public.form_items fi join public.items i on i.id = fi.item_id where fi.form_id = f.id and i.status <> 'approved') as pending
             from public.exam_forms f where f.id = %s""",
        (form_id,),
    )
    f = cur.fetchone()
    if not f:
        raise HTTPException(404, f"ไม่พบชุด id={form_id}")
    return f


def _min_ok_or_409(f: dict) -> None:
    r = RULES[f["kind"]]
    if r.get("exact") and f["items"] != r["exact"]:
        raise HTTPException(409, f"{KINDS[f['kind']]} ต้องมี {r['exact']} ข้อพอดี — ชุดนี้มี {f['items']} ข้อ")
    if f["items"] < r["min"]:
        raise HTTPException(409, f"{KINDS[f['kind']]} ต้องมีอย่างน้อย {r['min']} ข้อ — ชุดนี้มี {f['items']} ข้อ")


@router.post("/forms/{form_id}/publish", dependencies=[Depends(require_admin)])
def publish(form_id: int):
    """เปิดให้ผู้เรียน: ชุดนี้ approved + แช่แข็ง (published_at) · เปิดได้ทีละ 1 ฉบับต่อรหัสชุด (= ชนิด × หมวด) — ฉบับที่เปิดอยู่ถูก "ปิด" อัตโนมัติ
    เปิดไม่ได้ถ้ายังมีข้อรอตรวจ (CG-02) · จำนวนข้อไม่ถึงขั้นต่ำของชนิดชุด · หรือชุดเลิกใช้อยู่ (ต้องนำกลับมาใช้ก่อน)"""
    with connect() as conn, conn.cursor() as cur:
        f = _form_row(cur, form_id)
        if f["status"] == "approved":
            raise HTTPException(409, "ชุดนี้เปิดให้ผู้เรียนอยู่แล้ว")
        if f["status"] == "suspended":
            raise HTTPException(409, "ชุดนี้เลิกใช้อยู่ — กด 'นำกลับมาใช้' ก่อน")
        if f["pending"]:
            raise HTTPException(409, f"ยังมีข้อที่ไม่ผ่านการตรวจ {f['pending']} ข้อ — ให้ทีมตรวจก่อนเปิดใช้ (CG-02)")
        _min_ok_or_409(f)
        cur.execute("update public.exam_forms set status = 'closed' where code = %s and id <> %s and status = 'approved' returning id", (f["code"], form_id))
        closed = [r["id"] for r in cur.fetchall()]
        cur.execute("update public.exam_forms set status = 'approved', published_at = coalesce(published_at, now()) where id = %s returning id, code, version, status, published_at", (form_id,))
        out = cur.fetchone()
        conn.commit()
    out["closed_other_versions"] = closed
    return out


@router.post("/forms/{form_id}/close", dependencies=[Depends(require_admin)])
def close_form(form_id: int):
    """ปิด: ผู้เรียนไม่เห็นชุดนี้ (ไม่ต้องเปิดชุดอื่นแทน) · ชุดยังแช่แข็ง เปิดใหม่ได้ทันที · ผู้ที่ทำก่อนเรียนด้วยชุดนี้ยังได้ชุดนี้ตอนหลังเรียน (PL-10)"""
    with connect() as conn, conn.cursor() as cur:
        f = _form_row(cur, form_id)
        if f["status"] != "approved":
            raise HTTPException(409, f"ปิดได้เฉพาะชุดที่เปิดให้ผู้เรียนอยู่ — ชุดนี้สถานะ '{STATUS_TH.get(f['status'], f['status'])}'")
        cur.execute("update public.exam_forms set status = 'closed' where id = %s returning id, code, version, status", (form_id,))
        out = cur.fetchone()
        conn.commit()
    return out


@router.post("/forms/{form_id}/unpublish", dependencies=[Depends(require_admin)], include_in_schema=False)
def unpublish(form_id: int):
    """ชื่อเดิมของ "ปิด" (เก็บไว้ให้หน้าเก่าที่ยังเรียกอยู่)"""
    return close_form(form_id)


@router.post("/forms/{form_id}/retire", dependencies=[Depends(require_admin)])
def retire_form(form_id: int):
    """เลิกใช้: ชุดที่มีผู้เรียนทำแล้วจึงลบไม่ได้ → ย้ายไปกลุ่ม "ชุดที่เลิกใช้แล้ว" เก็บชุดและผลไว้ นำกลับมาใช้ได้ (กติกาตะวัน ①)
    ต้องปิดก่อน · ชุดก่อน-หลังเรียนที่มีคนทำก่อนเรียนแล้วเลิกใช้ไม่ได้ เพราะผู้เรียนต้องทำชุดเดิมตอนหลังเรียน (PL-10)"""
    with connect() as conn, conn.cursor() as cur:
        f = _form_row(cur, form_id)
        if f["status"] == "approved":
            raise HTTPException(409, "ชุดนี้เปิดให้ผู้เรียนอยู่ — ปิดก่อนแล้วจึงเลิกใช้")
        if f["status"] == "suspended":
            raise HTTPException(409, "ชุดนี้เลิกใช้อยู่แล้ว")
        if f["kind"] == "pretest" and f["sessions"]:
            raise HTTPException(409, f"ชุดก่อน-หลังเรียนนี้มีผู้เรียนทำก่อนเรียนแล้ว {f['sessions']} รอบ — เลิกใช้ไม่ได้ เพราะต้องใช้ชุดเดิมตอนหลังเรียน (PL-10)")
        cur.execute("update public.exam_forms set status = 'suspended' where id = %s returning id, code, version, status", (form_id,))
        out = cur.fetchone()
        conn.commit()
    return out


@router.post("/forms/{form_id}/restore", dependencies=[Depends(require_admin)])
def restore_form(form_id: int):
    """นำกลับมาใช้: ชุดที่เลิกใช้กลับเป็น "ปิด" (ถ้าเคยเปิดแล้ว) หรือ "ร่าง" (ถ้ายังไม่เคยเปิด) — จะให้ผู้เรียนเห็นต้องกดเปิดอีกครั้ง"""
    with connect() as conn, conn.cursor() as cur:
        f = _form_row(cur, form_id)
        if f["status"] != "suspended":
            raise HTTPException(409, "นำกลับมาใช้ได้เฉพาะชุดที่เลิกใช้อยู่")
        new = "closed" if f["published_at"] else "draft"
        cur.execute("update public.exam_forms set status = %s where id = %s returning id, code, version, status", (new, form_id))
        out = cur.fetchone()
        conn.commit()
    return out

@router.get("/approvers", dependencies=[Depends(require_admin)])
def approvers():
    """บัญชีที่กดอนุมัติข้อได้ (role = approver — RO-03) ไว้ให้หน้าแอดมินเลือกตอน "อนุมัติทุกข้อในชุด" """
    with connect() as conn, conn.cursor() as cur:
        cur.execute("select id, display_name, role from public.users where role in ('approver','admin') and anonymized_at is null order by role, display_name")
        return dict(approvers=cur.fetchall())


class ApproveAllIn(BaseModel):
    approved_by: str = Field(description="uuid ของบัญชีผู้ตรวจ (role approver) — trigger RO-03 ตรวจซ้ำฝั่งฐานข้อมูล")


@router.post("/forms/{form_id}/approve-all", dependencies=[Depends(require_admin)])
def approve_all(form_id: int, body: ApproveAllIn):
    """ทีมตรวจไฟล์ที่ import แล้วกด "อนุมัติทุกข้อในชุด" (ตามร่างหน้าของตะวัน: ตรวจทั้งไฟล์แล้วบันทึกทีเดียว) — ข้อที่ถูกตีกลับ (rejected) ไม่ถูกแตะ"""
    with connect() as conn, conn.cursor() as cur:
        f = _form_row(cur, form_id)
        _min_ok_or_409(f)   # วัดระดับ ≥10 ข้อ · จำลอง 40 พอดี (ตัดข้อจนต่ำกว่าขั้นต่ำแล้วอนุมัติไม่ได้)
        try:
            cur.execute(
                """update public.items i set status = 'approved', approved_by = %s
                     from public.form_items fi where fi.item_id = i.id and fi.form_id = %s and i.status = 'pending' returning i.id""",
                (body.approved_by, form_id),
            )
        except psycopg.Error as e:
            conn.rollback()
            raise HTTPException(409, "อนุมัติไม่ได้: " + str(e).splitlines()[0])
        ids = [r["id"] for r in cur.fetchall()]
        conn.commit()
    return dict(form_id=form_id, approved=len(ids), item_ids=ids)


@router.delete("/forms/{form_id}", dependencies=[Depends(require_admin)])
def delete_form(form_id: int):
    """ลบชุดได้เฉพาะชุดที่ยังไม่มีผู้เรียนทำ (ร่าง/พัก และไม่มี sessions) — ชุดที่มีคนทำแล้วใช้ "เลิกใช้" แทน (กติกาตะวัน ①)
    ข้อที่สร้างให้ชุดนี้และไม่ได้อยู่ในชุดอื่น/ไม่มีคำตอบ ถูกลบไปด้วย (ไม่ทิ้งข้อกำพร้า)"""
    with connect() as conn, conn.cursor() as cur:
        cur.execute("select id, status, (select count(*) from public.sessions s where s.form_id = f.id) as n from public.exam_forms f where id = %s", (form_id,))
        f = cur.fetchone()
        if not f:
            raise HTTPException(404, f"ไม่พบชุด id={form_id}")
        if f["status"] == "approved":
            raise HTTPException(409, "ชุดนี้เปิดให้ผู้เรียนอยู่ — ปิดก่อนแล้วจึงลบ")
        if f["n"]:
            raise HTTPException(409, f"ชุดนี้มีผู้เรียนทำแล้ว {f['n']} รอบ — ลบไม่ได้ ใช้ 'เลิกใช้' แทน")
        cur.execute(
            """select fi.item_id from public.form_items fi where fi.form_id = %s
                 and not exists (select 1 from public.form_items o where o.item_id = fi.item_id and o.form_id <> %s)
                 and not exists (select 1 from public.attempts a where a.item_id = fi.item_id)""",
            (form_id, form_id),
        )
        orphan = [r["item_id"] for r in cur.fetchall()]
        cur.execute("delete from public.exam_forms where id = %s", (form_id,))   # cascade: form_items · form_blueprints
        if orphan:
            cur.execute("delete from public.items where id = any(%s)", (orphan,))  # cascade: item_skills · item_choice_texts
        conn.commit()
    return dict(deleted_form=form_id, deleted_items=len(orphan))


# ── แก้รายข้อในชุดที่ยังเป็นร่าง (ตามร่างหน้าของตะวัน: "สร้างใหม่" · "ลบ" ต่อข้อ) ──
def _format_of(item: dict) -> str | None:
    """เดารูปแบบข้อจาก module/item_type (ตาราง items ไม่เก็บรูปแบบข้อ — พิมพ์เขียวเก็บ)"""
    if item["item_type"] == "true_false": return "true_false"
    if item["item_type"] == "pick_pinyin":
        return "listen_initial" if (item.get("answer_key") or {}).get("variant") == "retro" else "listen_tone"
    if item["item_type"] == "word_order": return "word_order"
    if item["item_type"] == "sentence_mcq": return "read_sentence"
    if item["item_type"] == "fill_blank": return "fill_blank"
    if item["item_type"] == "sentence_tf": return "listen_sentence_tf"
    if item["item_type"] == "listen_pick_image": return "listen_image"
    if item["item_type"] == "mcq":
        return {"listening": "listen_word", "reading": "read_meaning", "vocab": "meaning_hanzi"}.get(item["module"])
    return None


def _draft_form_or_409(cur, form_id: int) -> dict:
    cur.execute("select id, status, hsk_level, published_at, (select count(*) from public.sessions s where s.form_id = f.id) as n from public.exam_forms f where id = %s", (form_id,))
    f = cur.fetchone()
    if not f:
        raise HTTPException(404, f"ไม่พบชุด id={form_id}")
    if f["status"] != "draft" or f["published_at"] or f["n"]:
        raise HTTPException(409, "แก้รายข้อได้เฉพาะชุดที่ยังเป็น 'ร่าง' — ชุดที่เคยเปิดให้ผู้เรียนแล้วถูกแช่แข็ง (PL-09) ให้สร้างฉบับใหม่แทน")
    return f


@router.post("/forms/{form_id}/items/{item_id}/regenerate", dependencies=[Depends(require_admin)])
def regenerate_item(form_id: int, item_id: int):
    """สุ่มคำเป้าหมาย/ตัวลวงใหม่เฉพาะข้อนี้ (รูปแบบ+หมวดเดิม · เลขข้อเดิม) — ข้ออื่นในชุดไม่เปลี่ยน · ใช้ได้เฉพาะชุดร่าง · ไม่ใช้กับข้อ import"""
    with connect() as conn, conn.cursor() as cur:
        f = _draft_form_or_409(cur, form_id)
        cur.execute("select i.* from public.items i join public.form_items fi on fi.item_id = i.id where fi.form_id = %s and i.id = %s", (form_id, item_id))
        it = cur.fetchone()
        if not it:
            raise HTTPException(404, f"ข้อ {item_id} ไม่อยู่ในชุด {form_id}")
        fmt = _format_of(it)
        if not fmt or it["item_type"] == "imported_mcq":
            raise HTTPException(409, "ข้อ import สุ่มใหม่ไม่ได้ — แก้ในไฟล์แล้วนำเข้าใหม่")
        rng = random.Random()
        if fmt in SENTENCE_FORMATS:   # ข้อจากประโยค → ประโยคอื่นที่อนุมัติแล้วในหมวดเดียวกัน (ไม่ซ้ำข้ออื่นในชุด) · หมดแล้ว = ประโยคเดิม สุ่มช่อง/ตัวลวง/ลำดับใหม่
            cur.execute("select (i.answer_key->>'sentence_id')::bigint as sid from public.items i join public.form_items fi on fi.item_id = i.id where fi.form_id = %s and i.id <> %s", (form_id, item_id))
            old_sid = (it["answer_key"] or {}).get("sentence_id")
            used_s = {r["sid"] for r in cur.fetchall() if r["sid"]} | {old_sid}
            sents = _sentences(cur)
            ok_s = [s for s in sents if s["category"] == it["category"] and (FORMATS[fmt]["needs"] != "sentence_audio" or s["audio_path"])]
            pool_s = [s for s in ok_s if s["id"] not in used_s] or [s for s in ok_s if s["id"] == old_sid]
            everyone = _words(cur, f["hsk_level"])
            by_cat_s: dict[int, list] = {}
            for w in everyone:
                by_cat_s.setdefault(w["category"], []).append(w)
            new = None
            for s in rng.sample(pool_s, len(pool_s)):
                new = _build_sentence_item(rng, fmt, s, sents, everyone, by_cat_s)
                if new: break
            if not new:
                raise HTTPException(422, "ไม่มีประโยคที่ทีมอนุมัติแล้วในหมวดนี้ให้สุ่มใหม่")
            cur.execute("update public.items set stem = %s, choices = %s, answer_key = %s, audio_path = %s, category = %s where id = %s",
                        (new["stem"], Jsonb(new["choices"]), Jsonb(new["answer_key"]), new["audio_path"], new["category"], item_id))
            _sync_kcs(cur, item_id, new["answer_key"])
            conn.commit()
            previous = dict(stem=it["stem"], choices=it["choices"], answer_key=it["answer_key"], audio_path=it["audio_path"], category=it["category"])
            return dict(item_id=item_id, item_format=fmt, stem=new["stem"], choices=[c["label"] for c in new["choices"]], previous=previous)
        # คำเป้าหมายที่ข้ออื่นในชุดใช้อยู่ → ไม่ซ้ำ
        cur.execute("select i.answer_key, i.choices from public.items i join public.form_items fi on fi.item_id = i.id where fi.form_id = %s and i.id <> %s", (form_id, item_id))
        used = set()
        for r in cur.fetchall():
            ak = r["answer_key"] or {}
            if "word_id" in ak: used.add(ak["word_id"])
            for c in (r["choices"] or []):
                if c.get("role") == "stem": used.add(c.get("word_id"))
        old_target = (it["answer_key"] or {}).get("word_id") or next((c.get("word_id") for c in (it["choices"] or []) if c.get("role") == "stem"), None)
        used.add(old_target)
        everyone = _words(cur, f["hsk_level"])
        by_cat: dict[int, list] = {}
        for w in everyone:
            by_cat.setdefault(w["category"], []).append(w)
        pool = by_cat.get(it["category"], []) if it["category"] else everyone
        need = FORMATS[fmt]["needs"]
        if need == "audio": pool = [w for w in pool if w["audio_path"]]
        if need == "tone": pool = [w for w in pool if _tone_ok(w)]
        if need == "retro": pool = [w for w in pool if _retro_ok(w)]
        if need == "image": pool = [w for w in pool if w["image_path"]]
        fresh = [w for w in pool if w["id"] not in used] or [w for w in pool if w["id"] != old_target]
        new = None
        for w in rng.sample(fresh, len(fresh)):
            new = _build_item(rng, fmt, w, by_cat.get(w["category"], []), everyone)
            if new: break
        if not new:
            raise HTTPException(422, "ไม่มีคำในหมวดนี้ให้สุ่มใหม่แล้ว")
        cur.execute(
            "update public.items set stem = %s, choices = %s, answer_key = %s, audio_path = %s, category = %s where id = %s",
            (new["stem"], Jsonb(new["choices"]), Jsonb(new["answer_key"]), new["audio_path"], new["category"], item_id),
        )
        _sync_kcs(cur, item_id, new["answer_key"])
        conn.commit()
    previous = dict(stem=it["stem"], choices=it["choices"], answer_key=it["answer_key"], audio_path=it["audio_path"], category=it["category"])
    return dict(item_id=item_id, item_format=fmt, stem=new["stem"], choices=[c["label"] for c in new["choices"]], previous=previous)


class UndoItemIn(BaseModel):
    stem: str
    choices: list[dict]
    answer_key: dict
    audio_path: Optional[str] = None
    category: Optional[int] = None


@router.post("/forms/{form_id}/items/{item_id}/undo", dependencies=[Depends(require_admin)])
def undo_item(form_id: int, item_id: int, body: UndoItemIn):
    """เลิกทำการสุ่มใหม่: ใส่เนื้อข้อเดิม (ที่ regenerate ส่งกลับมาใน previous) คืนให้ข้อนี้ — ชุดร่างเท่านั้น · ตัวเลือกต้องเป็นคำในคลังจริง"""
    with connect() as conn, conn.cursor() as cur:
        _draft_form_or_409(cur, form_id)
        cur.execute("select i.item_type from public.items i join public.form_items fi on fi.item_id = i.id where fi.form_id = %s and i.id = %s", (form_id, item_id))
        row = cur.fetchone()
        if not row:
            raise HTTPException(404, f"ข้อ {item_id} ไม่อยู่ในชุด {form_id}")
        ids = {c.get("word_id") for c in body.choices} | ({body.answer_key["word_id"]} if "word_id" in body.answer_key else set())
        ids.discard(None)
        cur.execute("select count(*) as n from public.words where id = any(%s)", (list(ids),))
        if cur.fetchone()["n"] != len(ids):
            raise HTTPException(422, "ข้อเดิมอ้างคำที่ไม่มีในคลัง — เลิกทำไม่ได้")
        cur.execute(
            "update public.items set stem = %s, choices = %s, answer_key = %s, audio_path = %s, category = %s where id = %s",
            (body.stem, Jsonb(body.choices), Jsonb(body.answer_key), body.audio_path, body.category, item_id),
        )
        _sync_kcs(cur, item_id, body.answer_key)
        conn.commit()
    return dict(item_id=item_id, restored=True)


@router.get("/words", dependencies=[Depends(require_admin)])
def list_words(level: int = 1):
    """คลังคำศัพท์ (ดู/ค้นหาในหน้าผู้ดูแล) — คลังคือรายการคำ HSK 3.0 ที่นำเข้าทั้งชุด ไม่มีการเพิ่มคำจากหน้านี้ (เอกสารความต้องการ)"""
    with connect() as conn, conn.cursor() as cur:
        cur.execute(
            """select id, hanzi, pinyin, meaning_th, category, audio_path, th_reviewed, review_status, hsk_level
                 from public.words where hsk_level <= %s order by category nulls last, id""",
            (level,),
        )
        return dict(words=cur.fetchall())


@router.delete("/forms/{form_id}/items/{item_id}", dependencies=[Depends(require_admin)])
def remove_item(form_id: int, item_id: int):
    """ตัดข้อออกจากชุดร่าง (เลขข้อถัดไปเลื่อนขึ้น) — ข้อที่ไม่ได้อยู่ในชุดอื่น/ไม่มีคำตอบ ถูกลบทิ้งด้วย"""
    with connect() as conn, conn.cursor() as cur:
        _draft_form_or_409(cur, form_id)
        cur.execute("delete from public.form_items where form_id = %s and item_id = %s returning position", (form_id, item_id))
        row = cur.fetchone()
        if not row:
            raise HTTPException(404, f"ข้อ {item_id} ไม่อยู่ในชุด {form_id}")
        cur.execute("select item_id, position from public.form_items where form_id = %s and position > %s order by position", (form_id, row["position"]))
        for r in cur.fetchall():   # เลื่อนทีละแถวเรียงจากน้อยไปมาก กัน unique (form_id, position) ชน
            cur.execute("update public.form_items set position = position - 1 where form_id = %s and item_id = %s", (form_id, r["item_id"]))
        cur.execute(
            """select not exists (select 1 from public.form_items o where o.item_id = %s)
                  and not exists (select 1 from public.attempts a where a.item_id = %s) as orphan""", (item_id, item_id))
        orphan = cur.fetchone()["orphan"]
        if orphan:
            cur.execute("delete from public.items where id = %s", (item_id,))
        cur.execute("update public.exam_forms set item_count = (select count(*) from public.form_items where form_id = %s) where id = %s returning item_count", (form_id, form_id))
        n = cur.fetchone()["item_count"]
        conn.commit()
    return dict(form_id=form_id, removed_item=item_id, item_deleted=orphan, item_count=n)


# ── คลังประโยค (ทีมตรวจประโยคที่ AI ร่างก่อนใช้ออกข้อเรียงประโยค — CG-01) ──
@router.get("/sentences", dependencies=[Depends(require_admin)])
def list_sentences():
    with connect() as conn, conn.cursor() as cur:
        cur.execute(
            """select s.id, s.category, s.tokens, s.pinyin, s.meaning_th, s.focus_th, s.status, s.approved_at, s.source_attribution,
                      sk.code as skill_code, sk.name_th as skill_name, u.display_name as approved_by_name,
                      (select count(*) from public.items i where i.item_type = 'word_order' and (i.answer_key->>'sentence_id')::bigint = s.id) as used_in_items
                 from public.sentences s left join public.skills sk on sk.id = s.skill_id left join public.users u on u.id = s.approved_by
                order by (s.status = 'approved'), s.category nulls first, s.id"""
        )
        return dict(sentences=cur.fetchall())


class SentenceEditIn(BaseModel):
    category: Optional[int] = Field(default=None, ge=1, le=5)
    tokens: Optional[list[str]] = Field(default=None, min_length=2, max_length=12, description="คำเรียงตามลำดับที่ถูก — ทุกคำต้องอยู่ในคลังคำ HSK 1")
    pinyin: Optional[str] = Field(default=None, max_length=200)
    meaning_th: Optional[str] = Field(default=None, min_length=1, max_length=200)
    focus_th: Optional[str] = Field(default=None, max_length=200)


@router.patch("/sentences/{sid}", dependencies=[Depends(require_admin)])
def edit_sentence(sid: int, body: SentenceEditIn):
    """แก้ประโยคก่อนอนุมัติ (หมวด · คำ · พินอิน · คำแปล · จุดที่ฝึก) — ประโยคที่อนุมัติแล้วต้อง 'ถอนอนุมัติ' ก่อน · ข้อที่ออกไปแล้วไม่เปลี่ยนตาม (แช่แข็งในข้อ)"""
    with connect() as conn, conn.cursor() as cur:
        cur.execute("select id, status from public.sentences where id = %s", (sid,))
        s = cur.fetchone()
        if not s:
            raise HTTPException(404, f"ไม่พบประโยค id={sid}")
        if s["status"] == "approved":
            raise HTTPException(409, "ประโยคนี้อนุมัติแล้ว — กด 'ถอนอนุมัติ' ก่อนแก้")
        fields, vals = [], []
        if body.tokens is not None:
            toks = [x.strip() for x in body.tokens if x.strip()]
            cur.execute("select hanzi, id from public.words where hsk_level = 1 and hanzi = any(%s)", (toks,))
            ids = dict((r["hanzi"], r["id"]) for r in cur.fetchall())
            missing = [x for x in toks if x not in ids]
            if missing:
                raise HTTPException(422, f"คำนอกคลังคำ HSK 1: {' '.join(missing)} — ใช้ได้เฉพาะคำในคลัง (แยกคำด้วยช่องว่าง)")
            cur.execute("delete from public.sentence_words where sentence_id = %s", (sid,))
            for pos, x in enumerate(toks, start=1):
                cur.execute("insert into public.sentence_words (sentence_id, word_id, position) values (%s,%s,%s)", (sid, ids[x], pos))
            fields.append("tokens = %s"); vals.append(Jsonb(toks))
            fields.append("audio_path = %s"); vals.append(None)   # คำเปลี่ยน → เสียงเดิมไม่ตรงแล้ว ต้องสร้างใหม่
        for k in ("category", "pinyin", "meaning_th", "focus_th"):
            v = getattr(body, k)
            if v is not None:
                fields.append(f"{k} = %s"); vals.append(v.strip() if isinstance(v, str) else v)
        if fields:
            cur.execute(f"update public.sentences set {', '.join(fields)} where id = %s", (*vals, sid))
        conn.commit()
    return dict(id=sid, updated=len(fields))


class SentenceReviewIn(BaseModel):
    status: Literal["approved", "rejected", "pending"]
    approved_by: Optional[str] = Field(default=None, description="uuid บัญชีผู้ตรวจ (role approver) — ต้องมีเมื่ออนุมัติ · trigger ตรวจซ้ำ (RO-03)")


@router.post("/sentences/{sid}/review", dependencies=[Depends(require_admin)])
def review_sentence(sid: int, body: SentenceReviewIn):
    """อนุมัติ / ตีกลับ / ถอนอนุมัติ (กลับเป็นรอตรวจ) — อนุมัติแล้วจึงใช้ออกข้อเรียงประโยคได้"""
    with connect() as conn, conn.cursor() as cur:
        cur.execute("select id, category from public.sentences where id = %s", (sid,))
        s = cur.fetchone()
        if not s:
            raise HTTPException(404, f"ไม่พบประโยค id={sid}")
        if body.status == "approved":
            if not body.approved_by:
                raise HTTPException(422, "เลือกบัญชีผู้ตรวจก่อนอนุมัติ")
            if not s["category"]:
                raise HTTPException(422, "ใส่หมวดของประโยคก่อนอนุมัติ")
        try:
            cur.execute("update public.sentences set status = %s, approved_by = %s where id = %s returning id, status, approved_at",
                        (body.status, body.approved_by if body.status == "approved" else None, sid))
        except psycopg.Error as e:
            conn.rollback()
            raise HTTPException(409, "อนุมัติไม่ได้: " + str(e).splitlines()[0])
        out = cur.fetchone()
        conn.commit()
    return out
