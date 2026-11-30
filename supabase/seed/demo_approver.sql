-- demo_approver.sql — บัญชีผู้ตรวจเนื้อหา (role approver) สำหรับเดโมหลังบ้าน 2 ธ.ค. 2569
-- ทำไมต้องมี: trigger items_approver_guard (RO-03) ยอมให้ข้อเป็น 'approved' เฉพาะเมื่อ approved_by เป็นบัญชี approver
-- ตอนนี้ยังไม่มีล็อกอิน → ใช้แถวนี้แทนบัญชีจริงของทีมเนื้อหา · ลบด้วย demo_approver_remove.sql เมื่อมี Auth จริง
insert into public.users (id, display_name, role, pdpa_consent_at, consent_version, cohort)
values ('00000000-0000-4000-8000-0000000b0001', 'ตะวัน (ผู้ตรวจเนื้อหา — บัญชีสาธิต)', 'approver', now(), 'demo', 'team')
on conflict (id) do update set role = 'approver', display_name = excluded.display_name;
