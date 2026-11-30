-- 20261201000008_admin_states.sql — หลังบ้านตามร่างตะวันฉบับที่ 26 (บอลสั่ง "ทำให้ครบ" 1 ธ.ค. 2569)
--   ① exam_forms.status เพิ่ม 'closed' = "ปิด" (เคยเปิดแล้ว ผู้เรียนไม่เห็น เปิดใหม่ได้ทันที) แยกจาก 'suspended' = "เลิกใช้" (ซ่อนในกลุ่มที่เลิกใช้แล้ว นำกลับมาใช้ได้)
--      ความหมายสถานะชุด: draft ร่าง · approved เปิดให้ผู้เรียน · closed ปิด · suspended เลิกใช้ · (pending/rejected สงวนไว้)
--   ② exam_form_counters = เลขฉบับสูงสุดที่เคยใช้ต่อรหัสชุด → ฉบับใหม่ = สูงสุด + 1 ไม่ซ้ำแม้ลบชุดกลางทาง (กติกาตะวันข้อ 5)
begin;

alter table public.exam_forms drop constraint if exists exam_forms_status_check;
alter table public.exam_forms add constraint exam_forms_status_check
  check (status in ('draft','pending','approved','closed','rejected','suspended'));
comment on column public.exam_forms.status is 'draft ร่าง · approved เปิดให้ผู้เรียน · closed ปิด (เคยเปิด ผู้เรียนไม่เห็น) · suspended เลิกใช้ · pending/rejected สงวน';

-- ชุดที่ถูกพักอัตโนมัติตอนเปิดฉบับใหม่ (ก่อนมีสถานะปิด) = ความหมาย "ปิด"
update public.exam_forms set status = 'closed' where status = 'suspended' and published_at is not null;

create table if not exists public.exam_form_counters (
  code         text primary key,
  last_version smallint not null
);
insert into public.exam_form_counters (code, last_version)
  select code, max(version) from public.exam_forms group by code
on conflict (code) do update set last_version = greatest(public.exam_form_counters.last_version, excluded.last_version);
alter table public.exam_form_counters enable row level security;   -- service role (API) เท่านั้น

commit;
