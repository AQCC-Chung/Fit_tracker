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

export function loadProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    return { ...DEFAULT_PROFILE, ...parsed };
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
