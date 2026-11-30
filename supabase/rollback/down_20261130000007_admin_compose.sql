-- ย้อน 0007 ด้วยมือ (อยู่นอกโฟลเดอร์ migrations จึงไม่ถูกรันอัตโนมัติ): ใช้เมื่อต้องถอยกลับก่อนสอบ
-- ⚠️ ลบตาราง form_blueprints / item_choice_texts ทั้งหมด และชุดชนิดใหม่ต้องถูกลบก่อนจึงจะใส่ check เดิมกลับได้
begin;
drop table if exists public.item_choice_texts;
drop table if exists public.form_blueprints;
delete from public.form_items where form_id in (select id from public.exam_forms where kind not in ('pretest','mock'));
delete from public.exam_forms where kind not in ('pretest','mock');
delete from public.items where item_type = 'imported_mcq';
alter table public.items drop constraint if exists items_item_type_check;
alter table public.items add constraint items_item_type_check check (item_type in ('mcq','match','true_false','pick_pinyin','listen_pick_image','word_order'));
alter table public.exam_forms drop constraint if exists exam_forms_kind_check;
alter table public.exam_forms add constraint exam_forms_kind_check check (kind in ('pretest','mock'));
delete from public.schema_migrations where version = '20261130000007_admin_compose';
commit;
