/**
 * 使用者檔案（參數化核心）：體重／身高／年齡與訓練偏好。
 * 本機 localStorage 為即時來源，登入後同步至 Supabase profiles 表
 * （表不存在時靜默略過，migration 見 supabase/migrations）。
 * 預設值為 Frank 現行參數，確保既有使用不變。
 */

export interface TrainingDay {
  /** 0=週日 … 6=週六 */
  weekday: number;
  templateSlug: string;
  optional: boolean;
}

export interface UserProfile {
  bodyWeightKg: number;
  heightCm: number;
  age: number;
  sex: 'male' | 'female' | 'other';
  goal: 'hypertrophy' | 'fat-loss' | 'strength' | 'fitness';
  sessionMinutes: 45 | 60 | 75 | 90;
  experience: 'beginner' | 'intermediate' | 'advanced';
  equipment: 'full-gym' | 'small-studio' | 'home-dumbbell' | 'bodyweight';
  avoid: string[];
  focus: string[];
  cardio: 'none' | 'after' | 'separate-day';
  trainingDays: TrainingDay[];
  trainingTime: string; // HH:MM
}

export const DEFAULT_PROFILE: UserProfile = {
  bodyWeightKg: 69.9,
  heightCm: 175,
  age: 31,
  sex: 'male',
  goal: 'hypertrophy',
  sessionMinutes: 75,
  experience: 'intermediate',
  equipment: 'full-gym',
  avoid: ['膝'], // Frank 護膝預設
  focus: [],
  cardio: 'none',
  trainingDays: [
    { weekday: 1, templateSlug: 'chest-biceps', optional: false },
    { weekday: 2, templateSlug: 'back-triceps', optional: false },
    { weekday: 4, templateSlug: 'legs-knee-safe', optional: false },
    { weekday: 5, templateSlug: 'shoulders-arms', optional: false },
    { weekday: 6, templateSlug: 'weak-points', optional: true },
  ],
  trainingTime: '19:00',
};

const PROFILE_KEY = 'ft2_profile';

/** 是否已存過個人檔案（問卷或設定頁）。未存過＝新使用者，問卷用中性預設。 */
export function hasSavedProfile(): boolean {
  return localStorage.getItem(PROFILE_KEY) != null;
}

/** 新使用者問卷中性預設：不帶任何人的身體數據與傷病假設。 */
export const NEUTRAL_PROFILE: UserProfile = {
  ...DEFAULT_PROFILE,
  bodyWeightKg: 65,
  heightCm: 170,
  age: 30,
  experience: 'beginner',
  avoid: [],
  trainingDays: [],
};

export function loadProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return DEFAULT_PROFILE;
    }
    // 逐欄位驗證：損壞值回退預設，避免產生器 crash 或靜默放寬限制
    const merged = { ...DEFAULT_PROFILE, ...parsed };
    const oneOf = <T,>(v: unknown, allowed: T[], fallback: T): T =>
      allowed.includes(v as T) ? (v as T) : fallback;
    const num = (v: unknown, fallback: number) =>
      typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : fallback;
    const strArr = (v: unknown, fallback: string[]) =>
      Array.isArray(v) && v.every((x) => typeof x === 'string') ? v : fallback;
    merged.bodyWeightKg = num(merged.bodyWeightKg, DEFAULT_PROFILE.bodyWeightKg);
    merged.heightCm = num(merged.heightCm, DEFAULT_PROFILE.heightCm);
    merged.age = num(merged.age, DEFAULT_PROFILE.age);
    merged.sex = oneOf(merged.sex, ['male', 'female', 'other'], DEFAULT_PROFILE.sex);
    merged.goal = oneOf(merged.goal,
      ['hypertrophy', 'fat-loss', 'strength', 'fitness'], DEFAULT_PROFILE.goal);
    merged.sessionMinutes = oneOf(merged.sessionMinutes, [45, 60, 75, 90],
      DEFAULT_PROFILE.sessionMinutes);
    merged.experience = oneOf(merged.experience,
      ['beginner', 'intermediate', 'advanced'], DEFAULT_PROFILE.experience);
    merged.equipment = oneOf(merged.equipment,
      ['full-gym', 'small-studio', 'home-dumbbell', 'bodyweight'], DEFAULT_PROFILE.equipment);
    merged.cardio = oneOf(merged.cardio, ['none', 'after', 'separate-day'], DEFAULT_PROFILE.cardio);
    merged.avoid = strArr(merged.avoid, DEFAULT_PROFILE.avoid);
    merged.focus = strArr(merged.focus, DEFAULT_PROFILE.focus);
    merged.trainingDays = Array.isArray(merged.trainingDays)
      && merged.trainingDays.every((d) => d && typeof d === 'object'
        && Number.isInteger(d.weekday) && d.weekday >= 0 && d.weekday <= 6
        && typeof d.templateSlug === 'string')
      ? merged.trainingDays : DEFAULT_PROFILE.trainingDays;
    merged.trainingTime = typeof merged.trainingTime === 'string'
      && /^([01]\d|2[0-3]):[0-5]\d$/.test(merged.trainingTime)
      ? merged.trainingTime : DEFAULT_PROFILE.trainingTime;
    return merged;
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function saveProfile(profile: UserProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // 儲存失敗時維持本次工作階段行為
  }
}

export function loadBodyWeightKg(): number {
  const w = loadProfile().bodyWeightKg;
  return w > 0 ? w : DEFAULT_PROFILE.bodyWeightKg;
}

/** 排程產生用的 weekday → 課表對照（取代寫死的 4+1）。 */
export function weeklyPlanFromProfile(
  profile: UserProfile,
): Record<number, { templateSlug: string; optional: boolean }> {
  const plan: Record<number, { templateSlug: string; optional: boolean }> = {};
  for (const day of profile.trainingDays) {
    plan[day.weekday] = { templateSlug: day.templateSlug, optional: day.optional };
  }
  return plan;
}
