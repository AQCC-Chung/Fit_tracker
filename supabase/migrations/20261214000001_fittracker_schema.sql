-- FitTracker 取代 MoveMate：訓練明細操作資料庫（規格第 2、3 段）
-- 執行方式：Supabase Dashboard > SQL Editor 貼上執行，或 supabase db push。
-- 所有表啟用 RLS，僅本人可讀寫；service role key 繞過 RLS 供 Muse 同步。

create extension if not exists pgcrypto;

-- 動作庫
create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  slug text not null,
  name_en text not null,
  name_zh text not null,
  category text,
  equipment text,
  default_rest_seconds int not null default 60,
  notes_zh text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, slug)
);

-- 課表模板
create table if not exists public.templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  slug text not null,
  title text not null,
  title_zh text not null,
  movemate_workout_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, slug)
);

-- 模板動作（順序、目標組數、超級組）
create table if not exists public.template_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  template_id uuid not null references public.templates (id) on delete cascade,
  exercise_slug text not null,
  name_en text not null,
  name_zh text not null,
  category text,
  notes_zh text,
  tempo text,
  rest_seconds int not null default 60,
  superset_group text,
  sort_order int not null,
  -- 目標組：[{targetReps,targetWeightKg,targetWeightLeftKg,targetWeightRightKg,targetDurationSec}]
  planned_sets jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (template_id, sort_order)
);

-- 排程（4+1 自動產生，例外由 Muse 代改）
create table if not exists public.scheduled_sessions (
  id text primary key, -- 前端確定性 id：sched-YYYY-MM-DD-<template_slug>
  user_id uuid not null references auth.users (id) on delete cascade,
  template_slug text not null,
  scheduled_for timestamptz not null,
  optional boolean not null default false,
  status text not null default 'planned'
    check (status in ('planned', 'completed', 'skipped', 'postponed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 實際訓練 session
create table if not exists public.sessions (
  id uuid primary key, -- 前端產生，本機優先
  user_id uuid not null references auth.users (id) on delete cascade,
  template_slug text not null,
  title text not null,
  title_zh text not null,
  scheduled_id text references public.scheduled_sessions (id) on delete set null,
  started_at timestamptz not null,
  ended_at timestamptz,
  status text not null default 'active' check (status in ('active', 'completed')),
  total_sets int not null default 0,
  source_id text not null, -- FitTracker:<session_id>，同步 Sheets 防重複
  plan_snapshot jsonb,
  cursor_exercise int not null default 0,
  cursor_set int not null default 0,
  sheets_synced_at timestamptz, -- Muse 彙總同步至核心運算後回填
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 逐組紀錄（完整欄位：左右單手、RPE、組別類型、備註）
create table if not exists public.set_records (
  id uuid primary key, -- 前端產生
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null references public.sessions (id) on delete cascade,
  exercise_slug text not null,
  exercise_name_zh text not null,
  exercise_name_en text not null,
  set_index int not null,
  weight_kg numeric,
  weight_left_kg numeric,
  weight_right_kg numeric,
  reps int,
  duration_sec int,
  rpe numeric check (rpe is null or (rpe >= 1 and rpe <= 10)),
  set_type text not null default 'normal'
    check (set_type in ('warmup', 'normal', 'failure', 'drop')),
  notes text,
  completed_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_exercises_user on public.exercises (user_id);
create index if not exists idx_templates_user on public.templates (user_id);
create index if not exists idx_template_exercises_template
  on public.template_exercises (template_id, sort_order);
create index if not exists idx_scheduled_user_time
  on public.scheduled_sessions (user_id, scheduled_for);
create index if not exists idx_sessions_user_started
  on public.sessions (user_id, started_at desc);
create index if not exists idx_sessions_unsynced
  on public.sessions (status, sheets_synced_at)
  where status = 'completed' and sheets_synced_at is null;
create index if not exists idx_set_records_session
  on public.set_records (session_id, set_index);
create index if not exists idx_set_records_exercise
  on public.set_records (user_id, exercise_slug, completed_at desc);

-- updated_at 自動更新
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_exercises_updated on public.exercises;
create trigger trg_exercises_updated before update on public.exercises
  for each row execute function public.set_updated_at();
drop trigger if exists trg_templates_updated on public.templates;
create trigger trg_templates_updated before update on public.templates
  for each row execute function public.set_updated_at();
drop trigger if exists trg_scheduled_updated on public.scheduled_sessions;
create trigger trg_scheduled_updated before update on public.scheduled_sessions
  for each row execute function public.set_updated_at();
drop trigger if exists trg_sessions_updated on public.sessions;
create trigger trg_sessions_updated before update on public.sessions
  for each row execute function public.set_updated_at();

-- RLS：僅本人資料
alter table public.exercises enable row level security;
alter table public.templates enable row level security;
alter table public.template_exercises enable row level security;
alter table public.scheduled_sessions enable row level security;
alter table public.sessions enable row level security;
alter table public.set_records enable row level security;

do $$
declare t text;
begin
  foreach t in array array[
    'exercises', 'templates', 'template_exercises',
    'scheduled_sessions', 'sessions', 'set_records'
  ] loop
    execute format('drop policy if exists %I on public.%I', t || '_own_all', t);
    execute format(
      'create policy %I on public.%I for all to authenticated '
      || 'using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      t || '_own_all', t
    );
  end loop;
end;
$$;
