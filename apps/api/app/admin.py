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
from typing import Literal, Optional

import psycopg
from fastapi import APIRouter, Depends, Header, HTTPException
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

from . import config

router = APIRouter(prefix="/admin", tags=["หลังบ้าน"])

# ── รูปแบบข้อ (ค่าในช่อง items/form_blueprints.item_format) → ทางเดินในโค้ด ──
FORMATS: dict[str, dict] = {
    "listen_word":   dict(label="ฟังเสียง แล้วเลือกคำที่ได้ยิน",        module="listening", item_type="mcq",               skill="SKILL-LISTEN", needs="audio"),
    "read_meaning":  dict(label="อ่านตัวจีน แล้วเลือกคำแปล",             module="reading",   item_type="mcq",               skill="SKILL-READ",   needs=None),
    "meaning_hanzi": dict(label="อ่านคำแปล แล้วเลือกตัวจีน",             module="vocab",     item_type="mcq",               skill="SKILL-READ",   needs=None),
    "true_false":    dict(label="ตัวจีนกับคำแปลตรงกันไหม (จริง/เท็จ)",   module="reading",   item_type="true_false",        skill="SKILL-READ",   needs=None),
    "listen_image":  dict(label="ฟังเสียง แล้วเลือกรูป",                 module="listening", item_type="listen_pick_image", skill="SKILL-LISTEN", needs="image"),
}
KINDS = {"quiz": "ควิซท้ายหมวด", "practice": "ชุดฝึก", "pretest": "ชุดก่อน-หลังเรียน (ชุดเดียวกัน)", "mock": "ข้อสอบจำลอง", "placement": "ข้อสอบวัดระดับ"}
Kind = Literal["quiz", "practice", "pretest", "mock", "placement"]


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
    per_category: int = Field(default=4, ge=1, le=20, description="หยิบกี่ข้อต่อหมวด (อาจารย์: ~10% ของหมวด)")
    formats: list[str] = Field(default=["listen_word", "read_meaning"])
    name_th: Optional[str] = None
    seed: Optional[int] = None
    dry_run: bool = False


class ImportItem(BaseModel):
    stem: str
    choices: list[str] = Field(min_length=2, max_length=6)
    answer_index: int = Field(ge=0, description="ตำแหน่งเฉลย เริ่ม 0")
    audio_path: Optional[str] = None


class ImportIn(BaseModel):
    kind: Literal["placement", "mock"] = "placement"
    hsk_level: int = Field(default=1, ge=1, le=2)
    name_th: str
    code: Optional[str] = None
    source_note: str = Field(default="AI ร่าง (Gemini) · รอทีมตรวจ", description="บอกที่มาตรง ๆ ตามอาจารย์: 'ให้ AI เจนนะ'")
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


def _next_version(cur, code: str) -> int:
    cur.execute("select coalesce(max(version), 0) + 1 as v from public.exam_forms where code = %s", (code,))
    return cur.fetchone()["v"]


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
        if b.item_format not in FORMATS:
            raise HTTPException(422, f"ไม่รู้จักรูปแบบข้อ '{b.item_format}' — ใช้: {', '.join(FORMATS)}")
    rng = random.Random(spec.seed)
    skills = _skills(cur)
    everyone = _words(cur, spec.hsk_level)
    by_cat: dict[int, list] = {}
    for w in everyone:
        by_cat.setdefault(w["category"], []).append(w)

    cats = sorted({b.category for b in spec.blueprint if b.category})
    code = spec.code or (f"HSK{spec.hsk_level}-{spec.kind.upper()}-" + (f"C{cats[0]}" if len(cats) == 1 else "ALL"))
    version = _next_version(cur, code)
    name = spec.name_th or (f"{KINDS[spec.kind]}" + (f" หมวด {cats[0]}" if len(cats) == 1 else " รวมทุกหมวด") + f" ฉบับ {version}")

    cur.execute(
        """insert into public.exam_forms (code, version, name_th, kind, hsk_level, time_limit_s, research_use_only, status)
           values (%s, %s, %s, %s, %s, %s, %s, 'draft') returning id""",
        (code, version, name, spec.kind, spec.hsk_level, spec.time_limit_s, spec.kind == "pretest"),
    )
    form_id = cur.fetchone()["id"]

    used_targets: set[int] = set()
    built: list[dict] = []
    shortages: list[str] = []
    for b in spec.blueprint:
        f = FORMATS[b.item_format]
        cur.execute(
            "insert into public.form_blueprints (form_id, module, item_format, category, skill_id, item_count) values (%s,%s,%s,%s,%s,%s)",
            (form_id, f["module"], b.item_format, b.category, skills.get(f["skill"]), b.item_count),
        )
        pool = by_cat.get(b.category, []) if b.category else everyone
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
                built.append(item)
                used_targets.add(w["id"])
                made += 1
        if made < b.item_count:
            shortages.append(f"{FORMATS[b.item_format]['label']} หมวด {b.category or 'รวม'}: ขอ {b.item_count} ได้ {made} (คำที่ใช้ได้ไม่พอ)")

    if not built:
        raise HTTPException(422, "ประกอบไม่ได้สักข้อ: " + " · ".join(shortages))

    preview = []
    for pos, it in enumerate(built, start=1):
        cur.execute(
            """insert into public.items (module, item_type, category, stem, choices, answer_key, audio_path, hsk_level, status)
               values (%s,%s,%s,%s,%s,%s,%s,%s,'approved') returning id""",
            (it["module"], it["item_type"], it["category"], it["stem"], Jsonb(it["choices"]), Jsonb(it["answer_key"]), it["audio_path"], spec.hsk_level),
        )
        item_id = cur.fetchone()["id"]
        sk = {skills.get(FORMATS[it["item_format"]]["skill"]), skills.get(f"VOCAB-C{it['category']}")} - {None}
        for s in sk:
            cur.execute("insert into public.item_skills (item_id, skill_id) values (%s,%s) on conflict do nothing", (item_id, s))
        cur.execute("insert into public.form_items (form_id, item_id, position) values (%s,%s,%s)", (form_id, item_id, pos))
        ans = it["answer_key"]
        answer_label = next((c["label"] for c in it["choices"] if c.get("word_id") == ans.get("word_id")), None) if "word_id" in ans else ("จริง" if ans.get("answer") else "เท็จ")
        preview.append(dict(position=pos, item_id=item_id, item_format=it["item_format"], category=it["category"], stem=it["stem"],
                            audio_path=it["audio_path"], choices=[c["label"] for c in it["choices"]], answer=answer_label))
    cur.execute("update public.exam_forms set item_count = %s where id = %s", (len(built), form_id))
    return dict(form=dict(id=form_id, code=code, version=version, name_th=name, kind=spec.kind, hsk_level=spec.hsk_level, item_count=len(built), status="draft"),
                shortages=shortages, items=preview)


def import_form(cur, spec: ImportIn) -> dict:
    """รับข้อสอบที่ AI ร่าง (ไฟล์ JSON) → ชุด draft + ข้อ 'pending' (รอทีมตรวจ CG-09) + ช้อยส์ข้อความ (ตาราง 34)"""
    code = spec.code or f"HSK{spec.hsk_level}-{spec.kind.upper()}-IMPORT"
    version = _next_version(cur, code)
    cur.execute(
        """insert into public.exam_forms (code, version, name_th, kind, hsk_level, time_limit_s, research_use_only, status)
           values (%s,%s,%s,%s,%s,%s,false,'draft') returning id""",
        (code, version, spec.name_th, spec.kind, spec.hsk_level, spec.time_limit_s),
    )
    form_id = cur.fetchone()["id"]
    n = 0
    for pos, it in enumerate(spec.items, start=1):
        if it.answer_index >= len(it.choices):
            raise HTTPException(422, f"ข้อ {pos}: answer_index {it.answer_index} เกินจำนวนช้อยส์ {len(it.choices)}")
        cur.execute(
            """insert into public.items (module, item_type, stem, choices, answer_key, audio_path, hsk_level, status)
               values ('reading', 'imported_mcq', %s, null, %s, %s, %s, 'pending') returning id""",
            (it.stem, Jsonb({"position": it.answer_index + 1, "source": spec.source_note}), it.audio_path, spec.hsk_level),
        )
        item_id = cur.fetchone()["id"]
        for i, text in enumerate(it.choices, start=1):
            cur.execute("insert into public.item_choice_texts (item_id, position, text, is_correct) values (%s,%s,%s,%s)",
                        (item_id, i, text, i == it.answer_index + 1))
        cur.execute("insert into public.form_items (form_id, item_id, position) values (%s,%s,%s)", (form_id, item_id, pos))
        n += 1
    cur.execute("update public.exam_forms set item_count = %s where id = %s", (n, form_id))
    return dict(form=dict(id=form_id, code=code, version=version, name_th=spec.name_th, kind=spec.kind, hsk_level=spec.hsk_level, item_count=n, status="draft"),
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
                      count(w.audio_path) as words_with_audio, count(w.image_path) as words_with_image
                 from public.categories c left join public.words w on w.category = c.id group by c.id, c.name_th order by c.id"""
        )
        cats = cur.fetchall()
        cur.execute("select id, code, name_th, type from public.skills where type in ('skill','vocab') order by id")
        skills = cur.fetchall()
    img = sum(c["words_with_image"] for c in cats)
    fmts = [dict(id=k, label=v["label"], module=v["module"], skill=v["skill"],
                 available=not (v["needs"] == "image" and img == 0),
                 note=None if not (v["needs"] == "image" and img == 0) else "ยังไม่มีรูปในคลังคำ (words.image_path ว่างทั้ง 300 คำ)")
            for k, v in FORMATS.items()]
    return dict(kinds=[dict(id=k, label=v) for k, v in KINDS.items()], categories=cats, formats=fmts, skills=skills)


@router.get("/forms", dependencies=[Depends(require_admin)])
def list_forms():
    """รายการชุดทั้งหมด (เลขรัน = code + version) พร้อมหมวดจากพิมพ์เขียว"""
    with connect() as conn, conn.cursor() as cur:
        cur.execute(
            """select f.id, f.code, f.version, f.name_th, f.kind, f.hsk_level, f.item_count, f.status, f.published_at, f.created_at,
                      (select string_agg(distinct coalesce(b.category::text, 'รวม'), ',') from public.form_blueprints b where b.form_id = f.id) as categories,
                      (select count(*) from public.sessions s where s.form_id = f.id) as sessions,
                      (select count(*) from public.form_items fi join public.items i on i.id = fi.item_id where fi.form_id = f.id and i.status <> 'approved') as pending_items,
                      (select count(*) from public.form_items fi join public.items i on i.id = fi.item_id where fi.form_id = f.id and i.item_type = 'imported_mcq') as imported_items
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
                      (select count(*) from public.form_items fi join public.items i on i.id = fi.item_id where fi.form_id = f.id and i.item_type = 'imported_mcq') as imported_items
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


@router.post("/forms/{form_id}/publish", dependencies=[Depends(require_admin)])
def publish(form_id: int):
    """ติ๊ก "เปิดใช้": ชุดนี้สถานะ approved + แช่แข็ง (published_at) · ฉบับอื่นของรหัสเดียวกันที่เปิดอยู่ถูกพักอัตโนมัติ (ใช้งานได้ทีละ 1 ฉบับ)
    เปิดไม่ได้ถ้ายังมีข้อ 'รอตรวจ' ในชุด (CG-02)"""
    with connect() as conn, conn.cursor() as cur:
        cur.execute("select id, code, status from public.exam_forms where id = %s", (form_id,))
        f = cur.fetchone()
        if not f:
            raise HTTPException(404, f"ไม่พบชุด id={form_id}")
        cur.execute("select count(*) as n from public.form_items fi join public.items i on i.id = fi.item_id where fi.form_id = %s and i.status <> 'approved'", (form_id,))
        pending = cur.fetchone()["n"]
        if pending:
            raise HTTPException(409, f"ยังมีข้อที่ไม่ผ่านการตรวจ {pending} ข้อ — ให้ทีมตรวจก่อนเปิดใช้ (CG-02)")
        cur.execute("update public.exam_forms set status = 'suspended' where code = %s and id <> %s and status = 'approved' returning id", (f["code"], form_id))
        suspended = [r["id"] for r in cur.fetchall()]
        cur.execute("update public.exam_forms set status = 'approved', published_at = coalesce(published_at, now()) where id = %s returning id, code, version, status, published_at", (form_id,))
        out = cur.fetchone()
        conn.commit()
    out["suspended_other_versions"] = suspended
    return out


@router.post("/forms/{form_id}/unpublish", dependencies=[Depends(require_admin)])
def unpublish(form_id: int):
    """พักชุด (ไม่ลบ — ชุดที่มีคนทำแล้วห้ามแก้อยู่ดี PL-09)"""
    with connect() as conn, conn.cursor() as cur:
        cur.execute("update public.exam_forms set status = 'suspended' where id = %s returning id, code, version, status", (form_id,))
        out = cur.fetchone()
        conn.commit()
    if not out:
        raise HTTPException(404, f"ไม่พบชุด id={form_id}")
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
        if need == "image": pool = [w for w in pool if w["image_path"]]
        rng = random.Random()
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
        conn.commit()
    return dict(item_id=item_id, item_format=fmt, stem=new["stem"], choices=[c["label"] for c in new["choices"]])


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
