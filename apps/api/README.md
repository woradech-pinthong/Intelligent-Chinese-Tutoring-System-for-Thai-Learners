---
title: 星航 API
emoji: 🐉
colorFrom: blue
colorTo: pink
sdk: docker
app_port: 7860
pinned: false
---

# apps/api — 星航 Backend (FastAPI)

> frontmatter ข้างบนเป็น config ของ Hugging Face Space (Docker SDK) — HF อ่านตอน deploy

## รันในเครื่อง
```
cd apps/api
python -m venv .venv
.venv\Scripts\activate        # Windows
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
เปิด http://localhost:8000/docs (Swagger) · /health (เช็กสถานะ)

## Deploy: Hugging Face Spaces (Docker SDK)
- ใช้ Dockerfile นี้ตรง ๆ — พอร์ต 7860
- ตั้ง secrets ในหน้า Settings → Variables and secrets ของ Space:
  `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_URL`
- ห้าม commit `.env` — ค่าจริงอยู่ใน HF secrets เท่านั้น

## หลังบ้าน `/admin/*` (เพิ่ม 30 พ.ย. 2569 — ตามนัดอาจารย์รอบ 9)
ทุกปลายทางต้องส่งหัว `X-Admin-Token: <ADMIN_TOKEN>` (ค่าใน `.env` / Environment ของ Render) — ชั่วคราวจนกว่าจะมีล็อกอิน
| ปลายทาง | ทำอะไร |
|---|---|
| `GET /admin/catalog` | ตัวเลือกหน้าสร้างชุด: ชนิดชุด · หมวด (คำที่ใช้ได้) · รูปแบบข้อ (พร้อมใช้ไหม) |
| `POST /admin/forms/compose` | ปุ่ม **"เจน"**: `{kind, hsk_level, blueprint:[{item_format, category, item_count}], dry_run}` → ชุด draft มีเลขรัน (code + version) · ข้อทุกข้อลง `items` อ้างรหัสคำ |
| `POST /admin/forms/prepost` | ปุ่ม **"เจน pre/post"**: หยิบคำทุกหมวด `per_category` ข้อ → ชุด `pretest` (ชุดเดียวใช้ทั้งก่อน-หลัง · ข้อไม่ซ้ำชุดฝึก PL-09) |
| `POST /admin/forms/import` | นำเข้าไฟล์ข้อสอบที่ AI ร่าง (วัดระดับ/จำลอง): `{name_th, kind, items:[{stem, choices[], answer_index}]}` → ข้อสถานะ **รอตรวจ** + ช้อยส์ลง `item_choice_texts` |
| `POST /admin/items/{id}/review` | ทีมตรวจข้อ import: approved / rejected (อนุมัติต้องส่ง `approved_by` ของบัญชี approver — trigger RO-03) |
| `POST /admin/forms/{id}/publish` | **เปิดให้ผู้เรียน**: ชุด approved + แช่แข็ง · ฉบับอื่นรหัสเดียวกันถูก "ปิด" · มีข้อรอตรวจ/จำนวนข้อไม่ถึงขั้นต่ำ = เปิดไม่ได้ |
| `POST /admin/forms/{id}/close` · `/retire` · `/restore` | **ปิด** (ผู้เรียนไม่เห็น เปิดใหม่ได้) · **เลิกใช้** (ชุดที่มีคนทำแล้ว ลบไม่ได้) · **นำกลับมาใช้** (= ปิด) — `/unpublish` เดิม = close |
| `POST /admin/forms/{id}/items/{item_id}/regenerate` · `/undo` · `DELETE …/items/{item_id}` | ชุดร่าง: สุ่มข้อใหม่ (ส่งของเดิมกลับใน `previous`) · เลิกทำ · ตัดข้อ |
| `GET /admin/words` | คลังคำศัพท์ (ดู/ค้นหา) |
| `GET /admin/sentences` · `PATCH /admin/sentences/{id}` · `POST /admin/sentences/{id}/review` | คลังประโยค: ดู · แก้ก่อนอนุมัติ (คำต้องอยู่ในคลัง HSK 1) · อนุมัติ/ตีกลับ/ถอน (`approved_by` = บัญชี approver) |
| `GET /admin/forms` · `GET /admin/forms/{id}` | รายการชุด / รายละเอียดชุด (พิมพ์เขียว + ข้อ + เฉลย) |
| `GET /admin/approvers` | บัญชีที่อนุมัติข้อได้ (role approver) — ใช้เลือกตอนอนุมัติ |
| `POST /admin/forms/{id}/approve-all` | ทีมตรวจไฟล์ import แล้วอนุมัติทุกข้อในชุดทีเดียว `{approved_by}` (trigger RO-03 ตรวจซ้ำ) |
| `DELETE /admin/forms/{id}` | ลบชุดที่ยังไม่มีผู้เรียนทำ (ร่าง/พัก) พร้อมข้อกำพร้าของชุดนั้น — ชุดที่มีคนทำแล้วใช้ unpublish แทน |
หน้าเว็บที่เรียกใช้: `apps/web/src/app/admin/page.tsx` (เส้นทาง `/admin`) · บัญชีผู้ตรวจสาธิต: `supabase/seed/demo_approver.sql` · ย้อน 0007: `supabase/rollback/down_20261130000007_admin_compose.sql`
compose/prepost/import รองรับ `"dry_run": true` = ลองดูผลไม่บันทึก · กติกาต่อชนิดชุด (ขั้นต่ำ · เวลาทำ · จำลอง 40 พอดี) อยู่ใน `RULES` และส่งให้หน้าเว็บผ่าน `/admin/catalog` · migration ที่ต้องรันก่อน: `20261130000007_admin_compose.sql` + `20261201000008_admin_states.sql` + `20261201000009_sentence_review.sql` (`python scripts/db_migrate.py --apply`)

รูปแบบข้อที่ประกอบได้ (`FORMATS` ใน admin.py): ฟังเลือกคำ `listen_word` · **ฟังเลือกพินอิน `listen_tone`** (ตัวลวง = เปลี่ยนวรรณยุกต์ 1 พยางค์ เน้นคู่ 2↔3 · `answer_key.traps` บอกว่าตัวลวงไหนดักจุดผิดอะไร · ป้ายหน่วยความรู้ TL-TONE ลง item_skills) · อ่านความหมาย `read_meaning` · ความหมาย→ตัวจีน `meaning_hanzi` · จริง/เท็จ `true_false` · **เรียงประโยค `word_order`** (จากประโยคที่อนุมัติ · `answer_key.order` = ลำดับที่ถูก · ป้ายหน่วยความรู้จากประโยค) · ฟังเลือกรูป `listen_image` (รอรูปในคลัง)
