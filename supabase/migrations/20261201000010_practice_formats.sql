-- 20261201000010_practice_formats.sql — ชุดฝึกในหมวดออกข้อได้ครบทุกแบบฝึกที่ตรวจคำตอบได้ในแอป (บอลสั่ง 1 ธ.ค. 2569)
--   ชนิดข้อใหม่ 3 แบบ (ข้อจากประโยคที่ทีมอนุมัติแล้ว):
--     sentence_mcq = อ่านประโยค แล้วเลือกคำแปล · fill_blank = เติมคำในช่องว่าง (มีคำแปลไทยกำกับ) · sentence_tf = ฟังประโยค แล้วตัดสินจริง/เท็จ
--   ข้อแยกเสียงม้วนลิ้นใช้ชนิดเดิม pick_pinyin (answer_key.variant = 'retro')
begin;

alter table public.items drop constraint if exists items_item_type_check;
alter table public.items add constraint items_item_type_check
  check (item_type in ('mcq','match','true_false','pick_pinyin','listen_pick_image','word_order','imported_mcq',
                       'sentence_mcq','fill_blank','sentence_tf'));

commit;
