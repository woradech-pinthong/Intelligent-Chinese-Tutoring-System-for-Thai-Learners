-- ย้อน 0008 ด้วยมือ (อยู่นอกโฟลเดอร์ migrations จึงไม่ถูกรันอัตโนมัติ)
begin;
update public.exam_forms set status = 'suspended' where status = 'closed';
alter table public.exam_forms drop constraint if exists exam_forms_status_check;
alter table public.exam_forms add constraint exam_forms_status_check check (status in ('draft','pending','approved','rejected','suspended'));
drop table if exists public.exam_form_counters;
delete from public.schema_migrations where version = '20261201000008_admin_states';
commit;
