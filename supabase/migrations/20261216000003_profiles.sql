-- FitTracker 參數化：使用者檔案（體重／目標／排程偏好）
-- 執行方式：Supabase Dashboard > SQL Editor 貼上執行（請對方 Muse 協助）。
-- 前端本機 profile 為即時來源，此表供跨裝置同步；未建表時前端靜默略過。

create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  body_weight_kg numeric,
  height_cm numeric,
  age int,
  sex text check (sex in ('male', 'female', 'other')),
  goal text check (goal in ('hypertrophy', 'fat-loss', 'strength', 'fitness')),
  session_minutes int check (session_minutes in (45, 60, 75, 90)),
  experience text check (experience in ('beginner', 'intermediate', 'advanced')),
  equipment text check (equipment in ('full-gym', 'small-studio', 'home-dumbbell', 'bodyweight')),
  avoid jsonb not null default '[]'::jsonb,
  focus jsonb not null default '[]'::jsonb,
  cardio text check (cardio in ('none', 'after', 'separate-day')),
  training_days jsonb not null default '[]'::jsonb,
  training_time text not null default '19:00',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles own rows" on public.profiles;
create policy "profiles own rows" on public.profiles
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
