-- ย้อน 0010 ด้วยมือ (อยู่นอกโฟลเดอร์ migrations จึงไม่ถูกรันอัตโนมัติ) — ต้องไม่มีข้อชนิดใหม่เหลือในตาราง items ก่อน
begin;
alter table public.items drop constraint if exists items_item_type_check;
alter table public.items add constraint items_item_type_check
  check (item_type in ('mcq','match','true_false','pick_pinyin','listen_pick_image','word_order','imported_mcq'));
delete from public.schema_migrations where version = '20261201000010_practice_formats';
commit;
