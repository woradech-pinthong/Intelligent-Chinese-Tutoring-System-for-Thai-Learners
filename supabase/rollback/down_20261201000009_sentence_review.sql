-- ย้อน 0009 ด้วยมือ (อยู่นอกโฟลเดอร์ migrations จึงไม่ถูกรันอัตโนมัติ)
begin;
drop trigger if exists sentences_approver_guard on public.sentences;
drop function if exists public.sentences_approver_guard();
alter table public.sentences drop column if exists approved_at;
alter table public.sentences drop column if exists approved_by;
delete from public.schema_migrations where version = '20261201000009_sentence_review';
commit;
