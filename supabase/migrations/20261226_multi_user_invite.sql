-- FitTracker 多用戶遷移（邀請制開放，2026-12-26）
-- 在 Supabase Dashboard > SQL Editor 整份執行；冪等，可重跑。
-- 內容：scheduled_sessions 主鍵改 (user_id,id)、sessions 複合 FK、
--       新使用者自動 seed 動作庫 trigger。

-- 多用戶遷移（邀請制開放註冊，2026-12-26）：既有專案把
-- scheduled_sessions 全域主鍵改為 (user_id, id) 複合主鍵，
-- sessions 以複合 FK 指向同使用者的排程列。冪等，可重跑。
do $$
begin
  -- 移除舊 FK（單欄 scheduled_id → scheduled_sessions.id）
  if exists (select 1 from pg_constraint
             where conname = 'sessions_scheduled_id_fkey'
               and conrelid = 'public.sessions'::regclass) then
    alter table public.sessions drop constraint sessions_scheduled_id_fkey;
  end if;
  -- 主鍵改複合（僅當現行主鍵不是複合時）
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.scheduled_sessions'::regclass and contype = 'p'
      and array_length(conkey, 1) = 2
  ) then
    alter table public.scheduled_sessions
      drop constraint scheduled_sessions_pkey;
    alter table public.scheduled_sessions
      add primary key (user_id, id);
  end if;
  -- 複合 FK：刪排程只清 scheduled_id，不動 user_id
  if not exists (select 1 from pg_constraint
                 where conname = 'sessions_user_scheduled_fk'
                   and conrelid = 'public.sessions'::regclass) then
    alter table public.sessions
      add constraint sessions_user_scheduled_fk
      foreign key (user_id, scheduled_id)
      references public.scheduled_sessions (user_id, id)
      on delete set null (scheduled_id);
  end if;
end;
$$;


-- 新使用者自動 seed 動作庫：複製目前動作最完整的使用者名下動作庫，
-- 邀請制新註冊者不用重跑本檔。前端動作庫為內建，此為雲端資料完整性。
create or replace function public.seed_exercises_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  source_user uuid;
begin
  select user_id into source_user
  from public.exercises
  group by user_id
  order by count(*) desc
  limit 1;
  if source_user is not null and source_user <> new.id then
    insert into public.exercises
      (user_id, slug, name_en, name_zh, category, equipment,
       default_rest_seconds, notes_zh)
    select new.id, slug, name_en, name_zh, category, equipment,
           default_rest_seconds, notes_zh
    from public.exercises
    where user_id = source_user
    on conflict (user_id, slug) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_seed_exercises_on_signup on auth.users;
create trigger trg_seed_exercises_on_signup
  after insert on auth.users
  for each row execute function public.seed_exercises_for_new_user();
