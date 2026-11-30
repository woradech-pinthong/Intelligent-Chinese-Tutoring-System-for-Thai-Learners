-- 20261201000009_sentence_review.sql — ทีมตรวจประโยคผ่านหลังบ้าน (บอลสั่งทำข้อเรียงประโยคแบบเต็ม 1 ธ.ค. 2569)
--   ตามผัง 35 ตาราง (ตาราง 5 ประโยค มี สถานะตรวจ · รหัสผู้อนุมัติ · อนุมัติเมื่อ) และกฎ CG-01: ของที่ AI ร่างต้องผ่านทีมก่อนถึงผู้เรียน
--   อนุมัติได้เฉพาะบัญชี approver (หรือผู้รับโอนสิทธิ์) เหมือน items_approver_guard (RO-03)
begin;

alter table public.sentences add column if not exists approved_by uuid references public.users(id);
alter table public.sentences add column if not exists approved_at timestamptz;

create or replace function public.sentences_approver_guard() returns trigger
language plpgsql as $$
begin
  if new.status = 'approved' and new.status is distinct from coalesce(old.status, '') then
    if new.approved_by is null or not exists (
         select 1 from public.users u
          where u.id = new.approved_by
            and (u.role = 'approver'
                 or exists (select 1 from public.approval_transfers t where t.to_user_id = u.id and t.revoked_at is null))) then
      raise exception 'sentences.approved_by must be the approver or an active transferee (RO-03)';
    end if;
    new.approved_at := coalesce(new.approved_at, now());
  end if;
  if new.status <> 'approved' then
    new.approved_by := null;
    new.approved_at := null;
  end if;
  return new;
end $$;
drop trigger if exists sentences_approver_guard on public.sentences;
create trigger sentences_approver_guard before insert or update on public.sentences
  for each row execute function public.sentences_approver_guard();

commit;
