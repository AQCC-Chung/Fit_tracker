-- FitTracker 分享版一鍵建置 SQL（全新 Supabase 專案貼上一次執行）
-- 內容：建表（exercises/templates/template_exercises/scheduled_sessions/
--       sessions/set_records/profiles）＋ RLS（user_id 隔離，僅本人可讀寫）
--       ＋ 動作庫 seed 154 個動作（不含任何個人課表或個人數據）。
-- 執行順序（重要）：
--   1. 先在 Supabase Dashboard > Authentication > Users 建立你的登入帳號
--      （或先在 app 註冊），動作 seed 會寫入「目前所有已存在使用者」名下；
--      若執行時尚無使用者，表會建好但動作 seed 為 0 筆，建立帳號後重跑本檔即可。
--   2. Dashboard > SQL Editor 貼上整份執行。
-- 冪等：可重複執行（create if not exists / on conflict do update）。
-- anon key 為公開金鑰、靠 RLS 保護；service_role key 永不進前端或聊天。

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
  id text not null, -- 前端確定性 id：sched-YYYY-MM-DD-<template_slug>
  user_id uuid not null references auth.users (id) on delete cascade,
  primary key (user_id, id), -- 多用戶：同一天同一課表不同使用者不撞號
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
  scheduled_id text, -- FK 於下方以複合鍵 (user_id, scheduled_id) 建立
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

-- ============================================================
-- 動作庫 seed（154 個動作，來源：前端 library.ts 動作庫）
-- category=肌群、equipment=器材、notes_zh=動作模式。
-- 課表（templates）不預置：登入後用 app 設定頁「問卷產生課表」產生自己的課表。
-- ============================================================
insert into public.exercises
  (user_id, slug, name_en, name_zh, category, equipment, default_rest_seconds, notes_zh)
select u.id, v.slug, v.name_en, v.name_zh, v.category, v.equipment,
       v.default_rest_seconds, v.notes_zh
from auth.users u
cross join (values
    ('dumbbell-incline-bench-press', 'Dumbbell Incline Bench Press', '30度上斜啞鈴臥推', '胸', '啞鈴', 120, '上斜推'),
    ('machine-chest-press', 'Machine Chest Press', '坐姿器械推胸', '胸', '器械', 90, '水平推'),
    ('pec-deck-fly', 'Pec Deck Fly', '坐姿蝴蝶機夾胸', '胸', '器械', 60, '夾胸'),
    ('high-to-low-cable-fly', 'High-to-Low Cable Fly', '高位滑輪夾胸', '胸', '滑輪', 60, '夾胸'),
    ('dumbbell-one-arm-seated-preacher-curl', 'Dumbbell One Arm Seated Preacher Curl', '單臂牧師椅啞鈴彎舉', '二頭', '啞鈴', 60, '彎舉'),
    ('cable-rope-hammer-curl', 'Cable Rope Hammer Curl', '滑輪繩索錘式彎舉', '二頭', '滑輪', 60, '錘式彎舉'),
    ('hanging-knee-raises', 'Hanging Knee Raises', '懸垂屈膝捲腹', '核心', '自體重', 60, '捲腹'),
    ('cable-pallof-press', 'Cable Pallof Press', '滑輪抗旋轉推舉', '核心', '滑輪', 45, '抗旋轉'),
    ('lat-pulldown', 'Lat Pulldown', '寬握滑輪下拉', '背', '滑輪', 120, '垂直拉'),
    ('chest-supported-t-bar-row', 'Chest-Supported T-Bar Row', '胸靠墊T槓划船', '背', '器械', 90, '水平拉'),
    ('cable-seated-row', 'Cable Seated Row', '坐姿窄距滑輪划船', '背', '滑輪', 90, '水平拉'),
    ('dumbbell-one-arm-row', 'Dumbbell One Arm Row', '單臂啞鈴划船', '背', '啞鈴', 60, '水平拉'),
    ('incline-ez-bar-skull-crusher', 'Incline EZ-Bar Skull Crusher', '上斜板EZ槓臂屈伸', '三頭', 'EZ 槓', 75, '過頭伸展'),
    ('cable-rope-triceps-pushdown', 'Cable Rope Triceps Pushdown', '滑輪繩索下壓', '三頭', '滑輪', 60, '下壓'),
    ('cable-standing-crunch', 'Cable Standing Crunch', '跪姿滑輪捲腹', '核心', '滑輪', 60, '捲腹'),
    ('hyperextension', 'Hyperextension', '羅馬椅背伸展', '背', '自體重', 45, '髖鉸鏈'),
    ('box-squat', 'Box Squat', '寬站距箱式深蹲', '腿', '槓鈴', 120, '股四頭'),
    ('barbell-romanian-deadlift', 'Barbell Romanian Deadlift', '羅馬尼亞硬舉', '腿', '槓鈴', 120, '腿後'),
    ('leg-press', 'Leg Press', '高位寬距腿推舉', '腿', '器械', 90, '股四頭'),
    ('seated-leg-curl', 'Seated Leg Curl', '坐姿腿彎舉', '腿', '器械', 60, '腿後'),
    ('seated-leg-extension', 'Seated Leg Extension', '短行程坐姿腿屈伸', '腿', '器械', 60, '股四頭'),
    ('lying-reverse-crunch', 'Lying Reverse Crunch', '仰臥反向捲腹', '核心', '自體重', 60, '捲腹'),
    ('dead-bug', 'Dead Bug', '死蟲式＋抗力球擠壓', '核心', '自體重', 45, '抗伸展'),
    ('dumbbell-seated-shoulder-press', 'Dumbbell Seated Shoulder Press', '坐姿啞鈴推舉', '肩', '啞鈴', 90, '推舉'),
    ('dumbbell-lateral-raises', 'Dumbbell Lateral Raises', '啞鈴側平舉', '肩', '啞鈴', 60, '側束'),
    ('chest-supported-rear-delt-fly', 'Chest-Supported Rear Delt Fly', '俯臥上斜椅啞鈴飛鳥', '肩', '啞鈴', 60, '後束'),
    ('cable-rope-face-pull', 'Cable Rope Face Pull', '滑輪面拉', '肩', '滑輪', 60, '後束'),
    ('incline-db-curl', 'Incline DB Curl', '上斜啞鈴彎舉', '二頭', '啞鈴', 75, '彎舉'),
    ('cable-overhead-extension-rope', 'Cable Overhead Extension (Rope)', '滑輪過頭臂屈伸', '三頭', '滑輪', 75, '過頭伸展'),
    ('ab-wheel-rollout', 'Ab Wheel Rollout', '跪姿健腹輪', '核心', '健腹輪', 60, '抗伸展'),
    ('dumbbell-russian-twist', 'Dumbbell Russian Twist', '俄羅斯轉體', '核心', '啞鈴', 45, '旋轉'),
    ('low-to-high-cable-fly', 'Low to High Cable Fly', '低位滑輪上斜夾胸', '胸', '滑輪', 60, '夾胸'),
    ('straight-arm-pulldown', 'Straight-Arm Pulldown', '器械直臂下壓', '背', '滑輪', 60, '垂直拉'),
    ('cable-lateral-raise', 'Cable Lateral Raise', '單臂滑輪側平舉', '肩', '滑輪', 45, '側束'),
    ('single-leg-romanian-deadlift-dumbbell', 'Single Leg Romanian Deadlift (Dumbbell)', '單腿羅馬尼亞硬舉', '腿', '啞鈴', 75, '臀'),
    ('machine-seated-calf-raise', 'Machine Seated Calf Raise', '坐姿提踵', '腿', '器械', 45, '小腿'),
    ('bicycle-crunches', 'Bicycle Crunches', '仰臥單車捲腹', '核心', '自體重', 60, '旋轉'),
    ('rkc-plank', 'RKC Plank', 'RKC強力棒式支撐', '核心', '自體重', 45, '抗伸展'),
    ('barbell-bench-press', 'Barbell Bench Press', '槓鈴臥推', '胸', '槓鈴', 120, '水平推'),
    ('dumbbell-bench-press', 'Dumbbell Bench Press', '啞鈴臥推', '胸', '啞鈴', 90, '水平推'),
    ('smith-bench-press', 'Smith Machine Bench Press', '史密斯臥推', '胸', '史密斯', 90, '水平推'),
    ('floor-press', 'Floor Press', '地板臥推', '胸', '槓鈴', 90, '水平推'),
    ('incline-barbell-press', 'Incline Barbell Press', '上斜槓鈴臥推', '胸', '槓鈴', 120, '上斜推'),
    ('incline-machine-press', 'Incline Machine Chest Press', '上斜器械推胸', '胸', '器械', 90, '上斜推'),
    ('smith-incline-press', 'Smith Incline Press', '史密斯上斜臥推', '胸', '史密斯', 90, '上斜推'),
    ('decline-dumbbell-press', 'Decline Dumbbell Press', '下斜啞鈴臥推', '胸', '啞鈴', 90, '下斜推'),
    ('decline-machine-press', 'Decline Machine Chest Press', '下斜器械推胸', '胸', '器械', 90, '下斜推'),
    ('dumbbell-fly', 'Dumbbell Fly', '啞鈴飛鳥', '胸', '啞鈴', 60, '夾胸'),
    ('cable-fly', 'Cable Fly', '滑輪飛鳥', '胸', '滑輪', 60, '夾胸'),
    ('push-up', 'Push-Up', '伏地挺身', '胸', '自體重', 60, '水平推'),
    ('chest-dip', 'Chest Dip', '雙槓撐體（胸向）', '胸', '自體重', 90, '下斜推'),
    ('pull-up', 'Pull-Up', '引體向上', '背', '自體重', 120, '垂直拉'),
    ('assisted-pull-up', 'Assisted Pull-Up', '輔助引體向上', '背', '器械', 90, '垂直拉'),
    ('lat-pulldown-close-grip', 'Close-Grip Lat Pulldown', '窄握滑輪下拉', '背', '滑輪', 90, '垂直拉'),
    ('single-arm-lat-pulldown', 'Single-Arm Lat Pulldown', '單臂滑輪下拉', '背', '滑輪', 60, '垂直拉'),
    ('machine-lat-pulldown', 'Machine Lat Pulldown', '器械高位下拉', '背', '器械', 90, '垂直拉'),
    ('barbell-row', 'Barbell Row', '槓鈴划船', '背', '槓鈴', 120, '水平拉'),
    ('machine-seated-row', 'Machine Seated Row', '器械坐姿划船', '背', '器械', 90, '水平拉'),
    ('chest-supported-row', 'Chest-Supported Row', '胸靠器械划船', '背', '器械', 90, '水平拉'),
    ('landmine-row', 'Landmine Row', '地雷管划船', '背', '槓鈴', 90, '水平拉'),
    ('single-arm-cable-row', 'Single-Arm Cable Row', '滑輪單臂划船', '背', '滑輪', 60, '水平拉'),
    ('inverted-row', 'Inverted Row', '反向划船', '背', '自體重', 60, '水平拉'),
    ('deadlift', 'Deadlift', '傳統硬舉', '背', '槓鈴', 180, '髖鉸鏈'),
    ('rack-pull', 'Rack Pull', '架上硬舉', '背', '槓鈴', 150, '髖鉸鏈'),
    ('machine-back-extension', 'Machine Back Extension', '器械下背伸展', '背', '器械', 60, '髖鉸鏈'),
    ('barbell-overhead-press', 'Barbell Overhead Press', '槓鈴肩推', '肩', '槓鈴', 120, '推舉'),
    ('machine-shoulder-press', 'Machine Shoulder Press', '器械肩推', '肩', '器械', 90, '推舉'),
    ('smith-shoulder-press', 'Smith Shoulder Press', '史密斯肩推', '肩', '史密斯', 90, '推舉'),
    ('landmine-press', 'Landmine Press', '地雷管推舉', '肩', '槓鈴', 60, '推舉'),
    ('arnold-press', 'Arnold Press', '阿諾推舉', '肩', '啞鈴', 60, '推舉'),
    ('machine-lateral-raise', 'Machine Lateral Raise', '器械側平舉', '肩', '器械', 60, '側束'),
    ('reverse-pec-deck', 'Reverse Pec Deck', '反向蝴蝶機', '肩', '器械', 60, '後束'),
    ('cable-rear-delt-fly', 'Cable Rear Delt Fly', '滑輪後束飛鳥', '肩', '滑輪', 60, '後束'),
    ('barbell-shrug', 'Barbell Shrug', '槓鈴聳肩', '肩', '槓鈴', 60, '斜方'),
    ('dumbbell-shrug', 'Dumbbell Shrug', '啞鈴聳肩', '肩', '啞鈴', 60, '斜方'),
    ('farmer-carry', 'Farmer Carry', '農夫走路', '肩', '啞鈴', 90, '斜方'),
    ('barbell-curl', 'Barbell Curl', '槓鈴彎舉', '二頭', '槓鈴', 60, '彎舉'),
    ('dumbbell-alternating-curl', 'Dumbbell Alternating Curl', '啞鈴交替彎舉', '二頭', '啞鈴', 60, '彎舉'),
    ('ez-bar-preacher-curl', 'EZ-Bar Preacher Curl', '牧師椅 EZ 槓彎舉', '二頭', 'EZ 槓', 60, '彎舉'),
    ('cable-curl', 'Cable Curl', '滑輪彎舉', '二頭', '滑輪', 60, '彎舉'),
    ('dumbbell-hammer-curl', 'Dumbbell Hammer Curl', '啞鈴錘式彎舉', '二頭', '啞鈴', 60, '錘式彎舉'),
    ('concentration-curl', 'Concentration Curl', '集中彎舉', '二頭', '啞鈴', 45, '彎舉'),
    ('spider-curl', 'Spider Curl', '蜘蛛彎舉', '二頭', '啞鈴', 60, '彎舉'),
    ('machine-curl', 'Machine Curl', '器械彎舉', '二頭', '器械', 60, '彎舉'),
    ('cable-pushdown-bar', 'Cable Bar Pushdown', '滑輪直槓下壓', '三頭', '滑輪', 60, '下壓'),
    ('dumbbell-overhead-extension', 'Dumbbell Overhead Extension', '啞鈴過頭臂屈伸', '三頭', '啞鈴', 60, '過頭伸展'),
    ('close-grip-bench-press', 'Close-Grip Bench Press', '窄握臥推', '三頭', '槓鈴', 90, '推舉'),
    ('triceps-dip', 'Triceps Dip', '雙槓撐體（三頭向）', '三頭', '自體重', 90, '下壓'),
    ('machine-triceps-extension', 'Machine Triceps Extension', '器械三頭伸展', '三頭', '器械', 60, '下壓'),
    ('dumbbell-kickback', 'Dumbbell Kickback', '俯身啞鈴臂屈伸', '三頭', '啞鈴', 45, '下壓'),
    ('barbell-squat', 'Barbell Squat', '槓鈴深蹲', '腿', '槓鈴', 180, '股四頭'),
    ('smith-squat', 'Smith Squat', '史密斯深蹲', '腿', '史密斯', 120, '股四頭'),
    ('hack-squat', 'Hack Squat', '哈克深蹲', '腿', '器械', 120, '股四頭'),
    ('bulgarian-split-squat', 'Bulgarian Split Squat', '保加利亞分腿蹲', '腿', '啞鈴', 90, '股四頭'),
    ('dumbbell-split-squat', 'Dumbbell Split Squat', '啞鈴分腿蹲', '腿', '啞鈴', 60, '股四頭'),
    ('sissy-squat', 'Sissy Squat', '西西深蹲', '腿', '自體重', 60, '股四頭'),
    ('lying-leg-curl', 'Lying Leg Curl', '俯臥腿彎舉', '腿', '器械', 60, '腿後'),
    ('standing-leg-curl', 'Standing Leg Curl', '站姿單腿彎舉', '腿', '器械', 60, '腿後'),
    ('nordic-curl', 'Nordic Curl', '北歐腿彎舉', '腿', '自體重', 90, '腿後'),
    ('hip-thrust-machine', 'Hip Thrust Machine', '臀推機', '腿', '器械', 90, '臀'),
    ('barbell-hip-thrust', 'Barbell Hip Thrust', '槓鈴臀推', '腿', '槓鈴', 120, '臀'),
    ('smith-hip-thrust', 'Smith Hip Thrust', '史密斯臀推', '腿', '史密斯', 90, '臀'),
    ('cable-kickback', 'Cable Kickback', '滑輪後踢', '腿', '滑輪', 45, '臀'),
    ('hip-abduction-machine', 'Hip Abduction Machine', '器械髖外展', '腿', '器械', 60, '臀'),
    ('hip-adduction-machine', 'Hip Adduction Machine', '器械髖內收', '腿', '器械', 60, '內收'),
    ('step-up', 'Step-Up', '登階', '腿', '啞鈴', 60, '臀'),
    ('standing-calf-raise', 'Standing Calf Raise', '站姿提踵', '腿', '器械', 45, '小腿'),
    ('leg-press-calf-raise', 'Leg Press Calf Raise', '腿推機提踵', '腿', '器械', 45, '小腿'),
    ('dumbbell-calf-raise', 'Dumbbell Calf Raise', '啞鈴提踵', '腿', '啞鈴', 45, '小腿'),
    ('hanging-leg-raise', 'Hanging Leg Raise', '懸垂舉腿', '核心', '自體重', 60, '捲腹'),
    ('plank', 'Plank', '棒式', '核心', '自體重', 60, '抗伸展'),
    ('side-plank', 'Side Plank', '側棒式', '核心', '自體重', 45, '抗側屈'),
    ('cable-woodchopper', 'Cable Woodchopper', '滑輪伐木', '核心', '滑輪', 60, '旋轉'),
    ('diamond-push-up', 'Diamond Push-Up', '鑽石伏地挺身', '三頭', '自體重', 60, '下壓'),
    ('pike-push-up', 'Pike Push-Up', '派克伏地挺身', '肩', '自體重', 60, '推舉'),
    ('superman', 'Superman', '超人式', '背', '自體重', 45, '髖鉸鏈'),
    ('bodyweight-squat', 'Bodyweight Squat', '徒手深蹲', '腿', '自體重', 45, '股四頭'),
    ('reverse-lunge', 'Reverse Lunge', '後跨步蹲', '腿', '自體重', 60, '股四頭'),
    ('wall-sit', 'Wall Sit', '靠牆深蹲', '腿', '自體重', 45, '股四頭'),
    ('glute-bridge', 'Glute Bridge', '臀橋', '腿', '自體重', 45, '臀'),
    ('bodyweight-calf-raise', 'Bodyweight Calf Raise', '徒手提踵', '腿', '自體重', 45, '小腿'),
    ('bird-dog', 'Bird Dog', '鳥狗式', '核心', '自體重', 45, '抗伸展'),
    ('goblet-squat', 'Goblet Squat', '高腳杯深蹲', '腿', '啞鈴', 90, '股四頭'),
    ('dumbbell-romanian-deadlift', 'Dumbbell Romanian Deadlift', '啞鈴羅馬尼亞硬舉', '腿', '啞鈴', 90, '腿後'),
    ('dumbbell-hip-thrust', 'Dumbbell Hip Thrust', '啞鈴臀推', '腿', '啞鈴', 90, '臀'),
    ('trap-bar-deadlift', 'Trap Bar Deadlift', '六角槓硬舉', '腿', '槓鈴', 150, '髖鉸鏈'),
    ('marching-in-place', 'Marching in Place', '原地踏步', '功能性', '自體重', 60, '有氧'),
    ('jumping-jack', 'Jumping Jack', '開合跳', '功能性', '自體重', 60, '有氧'),
    ('incline-push-up', 'Incline Push-Up', '上斜伏地挺身', '胸', '自體重', 45, '水平推'),
    ('decline-push-up', 'Decline Push-Up', '下斜伏地挺身', '胸', '自體重', 60, '上斜推'),
    ('wide-push-up', 'Wide Push-Up', '寬距伏地挺身', '胸', '自體重', 60, '水平推'),
    ('archer-push-up', 'Archer Push-Up', '弓箭手伏地挺身', '胸', '自體重', 60, '水平推'),
    ('prone-y-raise', 'Prone Y Raise', '俯臥 Y 字舉', '肩', '自體重', 45, '後束'),
    ('prone-t-raise', 'Prone T Raise', '俯臥 T 字舉', '肩', '自體重', 45, '後束'),
    ('wall-angel', 'Wall Angel', '靠牆天使', '肩', '自體重', 45, '後束'),
    ('single-leg-glute-bridge', 'Single-Leg Glute Bridge', '單腿臀橋', '腿', '自體重', 45, '臀'),
    ('donkey-kick', 'Donkey Kick', '跪姿後踢', '腿', '自體重', 45, '臀'),
    ('side-lying-abduction', 'Side-Lying Abduction', '側臥髖外展', '腿', '自體重', 45, '臀'),
    ('mountain-climber', 'Mountain Climber', '登山者', '核心', '自體重', 45, '捲腹'),
    ('hollow-hold', 'Hollow Hold', '空心支撐', '核心', '自體重', 45, '抗伸展'),
    ('towel-row', 'Towel Row', '毛巾划船', '背', '自體重', 60, '水平拉'),
    ('doorframe-row', 'Doorframe Row', '門框划船', '背', '自體重', 60, '水平拉'),
    ('prone-snow-angel', 'Prone Snow Angel', '俯臥雪天使', '背', '自體重', 45, '垂直拉'),
    ('towel-curl', 'Towel Curl', '毛巾彎舉', '二頭', '自體重', 45, '彎舉'),
    ('self-resisted-curl', 'Self-Resisted Curl', '自抗阻彎舉', '二頭', '自體重', 45, '彎舉'),
    ('sled-push', 'Sled Push', '雪橇推拉', '功能性', '雪橇', 90, '推拉'),
    ('battle-rope', 'Battle Rope', '戰繩', '功能性', '戰繩', 60, '爆發'),
    ('kettlebell-swing', 'Kettlebell Swing', '壺鈴擺盪', '功能性', '壺鈴', 90, '髖鉸鏈'),
    ('medicine-ball-slam', 'Medicine Ball Slam', '藥球砸地', '功能性', '藥球', 60, '爆發'),
    ('box-jump', 'Box Jump', '跳箱', '功能性', '跳箱', 90, '爆發'),
    ('rowing-machine', 'Rowing Machine', '划船機', '功能性', '器械', 60, '有氧'),
    ('assault-bike', 'Assault Bike', '風扇車', '功能性', '器械', 60, '有氧'),
    ('stair-climber', 'Stair Climber', '登階機', '功能性', '器械', 60, '有氧'),
    ('machine-crunch', 'Machine Crunch', '器械捲腹', '核心', '器械', 60, '捲腹')
) as v(slug, name_en, name_zh, category, equipment, default_rest_seconds, notes_zh)
on conflict (user_id, slug) do update set
  name_en = excluded.name_en,
  name_zh = excluded.name_zh,
  category = excluded.category,
  equipment = excluded.equipment,
  default_rest_seconds = excluded.default_rest_seconds,
  notes_zh = excluded.notes_zh;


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
