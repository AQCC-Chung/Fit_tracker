import { buildLibrary, type LibraryExercise, type MuscleGroup } from './library';
import type { TrainingDay, UserProfile } from './profile';
import { EXTRA_EXERCISES, SEED_TEMPLATES } from './seedData';
import type { PlannedSet, Template, TemplateExercise } from './types';

/**
 * 課表產生器：確定性規則引擎（同輸入同輸出，不靠 AI 即興）。
 * 2026-12-17 依 35 組實測調整：時間預算模型、focus 保證出現、
 * 傷病排除補全、同日不重複、主項限定複合、器材定義收緊、核心週上限。
 */

export interface GeneratedPlan {
  templates: Template[];
  trainingDays: TrainingDay[];
  /** 預覽提示（有氧獨立日、通用弱點、新手天數提醒等） */
  notes: string[];
}

type Role = 'main' | 'assist' | 'iso' | 'core' | 'cardio';

interface Slot {
  muscles: MuscleGroup[];
  patterns?: string[];
  role: Role;
  /** focus 保證出現而新增的位置，不可被時間修剪移除 */
  guaranteed?: boolean;
}

interface DayPlan {
  slug: string;
  title: string;
  titleZh: string;
  slots: Slot[];
  optional?: boolean;
}

const LIBRARY: LibraryExercise[] = buildLibrary([
  ...SEED_TEMPLATES.flatMap((t) => t.exercises),
  ...EXTRA_EXERCISES,
]);

/**
 * 器材環境允許清單；大型健身房全開。
 * small-studio＝啞鈴／槓鈴／滑輪／史密斯／臥推椅，排除大型器械；
 * home-dumbbell＝啞鈴＋臥推椅＋自體重；bodyweight＝純自體重。
 */
const EQUIPMENT_ALLOWED: Record<UserProfile['equipment'], string[] | null> = {
  'full-gym': null,
  'small-studio': ['啞鈴', '槓鈴', '滑輪', '史密斯', '自體重', 'EZ 槓', '壺鈴', '健腹輪'],
  'home-dumbbell': ['啞鈴', '自體重', '健腹輪'],
  bodyweight: ['自體重'],
};

/** 需單槓／雙槓／羅馬椅／抗力球等固定設施，居家與徒手環境排除。 */
const NEEDS_FIXTURE = new Set([
  'pull-up', 'chest-dip', 'triceps-dip', 'hyperextension',
  'hanging-knee-raises', 'hanging-leg-raise',
]);
const BODYWEIGHT_EXCLUDED = new Set([...NEEDS_FIXTURE, 'dead-bug', 'nordic-curl', 'ab-wheel-rollout']);

function equipmentAllowed(ex: LibraryExercise, profile: UserProfile): boolean {
  const allowed = EQUIPMENT_ALLOWED[profile.equipment];
  if (allowed && !allowed.includes(ex.equipment)) return false;
  // 名稱含「器械」者屬大型器械（如器械直臂下壓分類為滑輪），小型工作室排除
  if (profile.equipment === 'small-studio' && ex.nameZh.includes('器械')) return false;
  if (profile.equipment === 'home-dumbbell' && NEEDS_FIXTURE.has(ex.slug)) return false;
  if (profile.equipment === 'bodyweight' && BODYWEIGHT_EXCLUDED.has(ex.slug)) return false;
  return true;
}

/** 傷病排除：avoid 值接受中文（膝／肩／腰／手腕／頸）或英文鍵。 */
const AVOID_ALIASES: Record<string, string> = {
  knee: '膝', shoulder: '肩', lowerback: '腰', 'lower-back': '腰',
  wrist: '手腕', neck: '頸',
};

function avoidSet(profile: UserProfile): Set<string> {
  return new Set(profile.avoid.map((a) => AVOID_ALIASES[a] ?? a));
}

const KNEE_EXCLUDED = new Set([
  'box-jump', 'barbell-squat', 'smith-squat', 'sissy-squat', 'box-squat',
  'bulgarian-split-squat', 'dumbbell-split-squat', 'step-up', 'reverse-lunge',
  'hack-squat', 'jumping-jack', 'seated-leg-extension',
]);

function excludedByInjury(ex: LibraryExercise, avoid: Set<string>): boolean {
  if (avoid.has('膝') && KNEE_EXCLUDED.has(ex.slug)) return true;
  // 肩：排除過頭推舉（地雷管推舉為替代，保留）與雙槓撐體
  if (avoid.has('肩') && ((ex.muscle === '肩' && ex.pattern === '推舉' && ex.slug !== 'landmine-press')
    || ['chest-dip', 'triceps-dip', 'arnold-press', 'pike-push-up'].includes(ex.slug))) return true;
  // 腰：排除傳統硬舉、槓鈴划船等髖鉸鏈負重，改胸靠划船／臀推／器械
  if (avoid.has('腰') && ['deadlift', 'rack-pull', 'barbell-row', 'landmine-row',
    'barbell-romanian-deadlift', 'dumbbell-romanian-deadlift', 'kettlebell-swing',
    'barbell-squat', 'trap-bar-deadlift', 'good-morning'].includes(ex.slug)) return true;
  // 手腕：排除槓鈴彎舉類，改錘式／滑輪
  if (avoid.has('手腕') && ['barbell-curl', 'ez-bar-preacher-curl',
    'incline-ez-bar-skull-crusher', 'close-grip-bench-press'].includes(ex.slug)) return true;
  // 頸：排除聳肩、農夫走路、過頭推舉（頸後下拉／推舉與倒立撐動作庫無此類，
  // 以肩推舉模式一併排除，地雷管推舉保留）
  if (avoid.has('頸') && (['barbell-shrug', 'dumbbell-shrug', 'farmer-carry',
    'arnold-press', 'pike-push-up', 'cable-rope-face-pull'].includes(ex.slug)
    || (ex.muscle === '肩' && ex.pattern === '推舉' && ex.slug !== 'landmine-press'))) return true;
  return false;
}

/** 經驗過濾：新手排除高技術動作（深蹲改史密斯／腿推、引體改輔助、臥推改啞鈴／器械）。 */
const BEGINNER_EXCLUDED = new Set([
  'deadlift', 'barbell-squat', 'pull-up', 'barbell-row', 'kettlebell-swing',
  'box-jump', 'nordic-curl', 'sissy-squat', 'rack-pull', 'chest-dip',
  'barbell-bench-press', 'incline-barbell-press', 'close-grip-bench-press',
  'barbell-overhead-press', 'trap-bar-deadlift',
]);

/** 孤立動作：不得占主項位。 */
const ISO_PATTERNS = new Set([
  '夾胸', '側束', '後束', '彎舉', '錘式彎舉', '下壓', '過頭伸展',
  '小腿', '捲腹', '旋轉', '抗旋轉', '抗伸展', '抗側屈', '內收', '斜方',
]);
const ISO_SLUGS = new Set([
  'hip-abduction-machine', 'hip-adduction-machine', 'seated-leg-curl',
  'lying-leg-curl', 'standing-leg-curl', 'seated-leg-extension',
  'hyperextension', 'machine-back-extension', 'straight-arm-pulldown',
  'nordic-curl', 'superman', 'cable-kickback', 'donkey-kick',
  'side-lying-abduction', 'prone-y-raise', 'prone-t-raise', 'wall-angel',
]);
const isIsolation = (ex: LibraryExercise) => ISO_PATTERNS.has(ex.pattern) || ISO_SLUGS.has(ex.slug);

/** 主項複合動作不得被排進孤立位（臀推類例外，focus 臀需要）。 */
const MAIN_ONLY = new Set([
  'barbell-squat', 'smith-squat', 'hack-squat', 'box-squat', 'deadlift',
  'trap-bar-deadlift', 'barbell-bench-press', 'incline-barbell-press',
  'barbell-overhead-press', 'barbell-row', 'leg-press', 'pull-up',
]);

/** 器材偏好序：新手器械優先、進階自由重量優先。 */
const EQUIPMENT_RANK: Record<UserProfile['experience'], string[]> = {
  beginner: ['器械', '滑輪', '史密斯', '啞鈴', '自體重', 'EZ 槓', '健腹輪', '槓鈴'],
  intermediate: ['器械', '滑輪', '啞鈴', '史密斯', '自體重', 'EZ 槓', '槓鈴', '健腹輪'],
  advanced: ['槓鈴', '啞鈴', '自體重', '滑輪', '器械', '史密斯', 'EZ 槓', '健腹輪'],
};

/** 主項優先序：同位置多候選時先挑這些（其餘依器材偏好與 slug 排序）。 */
const PRIORITY = [
  'barbell-squat', 'leg-press', 'smith-squat', 'goblet-squat', 'bodyweight-squat',
  'lat-pulldown', 'assisted-pull-up', 'pull-up', 'inverted-row',
  'machine-chest-press', 'dumbbell-bench-press', 'barbell-bench-press', 'push-up',
  'dumbbell-incline-bench-press', 'incline-machine-press', 'smith-incline-press',
  'chest-supported-row', 'cable-seated-row', 'chest-supported-t-bar-row',
  'dumbbell-one-arm-row', 'machine-shoulder-press', 'dumbbell-seated-shoulder-press',
  'barbell-overhead-press', 'landmine-press', 'pike-push-up',
  'barbell-romanian-deadlift', 'dumbbell-romanian-deadlift',
  'hip-thrust-machine', 'barbell-hip-thrust', 'smith-hip-thrust',
  'dumbbell-hip-thrust', 'single-leg-glute-bridge', 'glute-bridge',
  'trap-bar-deadlift', 'deadlift', 'seated-leg-curl',
  'bulgarian-split-squat', 'dumbbell-split-squat',
];

/** 肌力主項：自由重量優先（避膝時深蹲已被排除，改六角槓／腿推；避肩改地雷管）。 */
const STRENGTH_MAIN_PRIORITY = [
  'barbell-bench-press', 'barbell-squat', 'deadlift', 'trap-bar-deadlift',
  'pull-up', 'barbell-overhead-press', 'barbell-row', 'barbell-hip-thrust',
  'dumbbell-bench-press', 'dumbbell-incline-bench-press', 'landmine-press',
  'smith-squat', 'leg-press', 'lat-pulldown', 'assisted-pull-up',
  'machine-chest-press', 'machine-shoulder-press', 'hip-thrust-machine',
  'push-up', 'inverted-row', 'goblet-squat', 'bodyweight-squat',
];

function candidateRank(
  ex: LibraryExercise, profile: UserProfile, role: Role,
): [number, number, string] {
  if (role === 'main' && profile.goal === 'strength') {
    const p = STRENGTH_MAIN_PRIORITY.indexOf(ex.slug);
    const e = EQUIPMENT_RANK[profile.experience].indexOf(ex.equipment);
    return [p === -1 ? 999 : p, e === -1 ? 99 : e, ex.slug];
  }
  const p = PRIORITY.indexOf(ex.slug);
  if ((role === 'iso' || role === 'core') && p !== -1) return [500, 0, ex.slug];
  const e = EQUIPMENT_RANK[profile.experience].indexOf(ex.equipment);
  return [p === -1 ? 999 : p, e === -1 ? 99 : e, ex.slug];
}

const FOCUS_MUSCLES: Record<string, MuscleGroup[]> = {
  胸: ['胸'], 背: ['背'], 肩: ['肩'], 手臂: ['二頭', '三頭'],
  二頭: ['二頭'], 三頭: ['三頭'], 腿: ['腿'], 臀: ['腿'], 核心: ['核心'],
};

function focusMuscles(profile: UserProfile): MuscleGroup[] {
  return [...new Set(profile.focus.flatMap((f) => FOCUS_MUSCLES[f] ?? []))];
}

// ---------- 分化定義 ----------

const S = (muscles: MuscleGroup[], role: Role, patterns?: string[]): Slot => ({ muscles, role, patterns });

const FULL_A: DayPlan = {
  slug: 'gen-full-a', title: 'Full Body A', titleZh: '全身 A',
  slots: [
    S(['腿'], 'main', ['股四頭', '髖鉸鏈']), S(['胸'], 'assist', ['水平推']),
    S(['背'], 'assist', ['水平拉']), S(['腿'], 'assist', ['腿後', '臀']),
    S(['肩'], 'iso', ['側束']), S(['二頭'], 'iso'), S(['核心'], 'core'),
  ],
};
const FULL_B: DayPlan = {
  slug: 'gen-full-b', title: 'Full Body B', titleZh: '全身 B',
  slots: [
    S(['背'], 'main', ['垂直拉']), S(['腿'], 'main', ['臀', '髖鉸鏈', '腿後']),
    S(['胸'], 'assist', ['上斜推', '水平推']), S(['肩'], 'assist', ['推舉']),
    S(['三頭'], 'iso'), S(['腿'], 'iso', ['小腿']), S(['核心'], 'core'),
  ],
};
const FULL_C: DayPlan = {
  slug: 'gen-full-c', title: 'Full Body C', titleZh: '全身 C',
  slots: [
    S(['腿'], 'main', ['臀', '股四頭', '髖鉸鏈']), S(['背'], 'assist', ['水平拉']),
    S(['胸'], 'assist', ['水平推', '上斜推']), S(['肩'], 'iso', ['側束', '後束']),
    S(['三頭'], 'iso'), S(['二頭'], 'iso'), S(['核心'], 'core'),
  ],
};
const PUSH = (suffix: string, zh: string): DayPlan => ({
  slug: `gen-push${suffix}`, title: `Push${suffix ? ' B' : ''}`, titleZh: zh,
  slots: [
    S(['胸'], 'main', ['水平推']), S(['胸'], 'assist', ['上斜推']),
    S(['肩'], 'assist', ['推舉']), S(['胸'], 'iso', ['夾胸']),
    S(['肩'], 'iso', ['側束']), S(['三頭'], 'iso'), S(['核心'], 'core'),
  ],
});
const PULL = (suffix: string, zh: string): DayPlan => ({
  slug: `gen-pull${suffix}`, title: `Pull${suffix ? ' B' : ''}`, titleZh: zh,
  slots: [
    S(['背'], 'main', ['垂直拉']), S(['背'], 'assist', ['水平拉']),
    S(['背'], 'assist', ['水平拉', '垂直拉']), S(['肩'], 'iso', ['後束']),
    S(['二頭'], 'iso', ['彎舉']), S(['二頭'], 'iso', ['錘式彎舉']), S(['核心'], 'core'),
  ],
});
const LEGS = (suffix: string, zh: string): DayPlan => ({
  slug: `gen-legs${suffix}`, title: `Legs${suffix ? ' B' : ''}`, titleZh: zh,
  slots: [
    S(['腿'], 'main', ['股四頭', '髖鉸鏈']), S(['腿'], 'assist', ['腿後']),
    S(['腿'], 'assist', ['臀']), S(['腿'], 'iso', ['股四頭']),
    S(['腿'], 'iso', ['小腿']), S(['核心'], 'core'),
  ],
});
const UPPER_A: DayPlan = {
  slug: 'gen-upper-a', title: 'Upper A', titleZh: '上肢 A',
  slots: [
    S(['胸'], 'main', ['水平推']), S(['背'], 'assist', ['水平拉']),
    S(['肩'], 'assist', ['推舉']), S(['背'], 'assist', ['垂直拉']),
    S(['二頭'], 'iso'), S(['三頭'], 'iso'), S(['核心'], 'core'),
  ],
};
const UPPER_B: DayPlan = {
  slug: 'gen-upper-b', title: 'Upper B', titleZh: '上肢 B',
  slots: [
    S(['背'], 'main', ['垂直拉']), S(['胸'], 'assist', ['上斜推']),
    S(['背'], 'assist', ['水平拉']), S(['肩'], 'iso', ['側束']),
    S(['三頭'], 'iso'), S(['二頭'], 'iso'), S(['核心'], 'core'),
  ],
};
const LOWER_B: DayPlan = {
  slug: 'gen-lower-b', title: 'Lower B', titleZh: '下肢 B',
  slots: [
    S(['腿'], 'main', ['臀', '髖鉸鏈']), S(['腿'], 'assist', ['股四頭']),
    S(['腿'], 'assist', ['腿後']), S(['腿'], 'iso', ['臀', '內收']),
    S(['腿'], 'iso', ['小腿']), S(['核心'], 'core'),
  ],
};

function weakPointsPlan(profile: UserProfile): DayPlan {
  const focus = focusMuscles(profile);
  const muscles: MuscleGroup[] = focus.length ? focus : ['肩', '二頭', '三頭'];
  const slots: Slot[] = muscles
    .filter((m) => m !== '核心')
    .map((m, i) => ({ ...S([m], i === 0 ? 'assist' : 'iso'), guaranteed: focus.length > 0 }));
  // 補齊至至少 5 個位置，避免只加強單一部位時弱點日量過低
  for (const m of ['肩', '三頭', '二頭'] as MuscleGroup[]) {
    if (slots.length >= 5) break;
    if (!muscles.includes(m)) slots.push(S([m], 'iso'));
  }
  if (focus.includes('腿')) slots.push(S(['腿'], 'iso', ['小腿']));
  slots.push(S(['核心'], 'core'));
  return { slug: 'gen-weak-points', title: 'Weak Points', titleZh: '弱點加強', slots, optional: true };
}

function splitFor(profile: UserProfile, days: number): DayPlan[] {
  switch (days) {
    case 2: return [FULL_A, FULL_B];
    case 3:
      return profile.experience === 'beginner'
        ? [FULL_A, FULL_B, FULL_C]
        : [PUSH('', '推'), PULL('', '拉'), LEGS('', '腿')];
    case 4: return [UPPER_A, { ...LEGS('', '下肢 A'), slug: 'gen-lower-a', title: 'Lower A' }, UPPER_B, LOWER_B];
    case 5: return [
      {
        slug: 'gen-chest-biceps', title: 'Chest & Biceps', titleZh: '胸＋二頭',
        slots: [
          S(['胸'], 'main', ['水平推']), S(['胸'], 'assist', ['上斜推']),
          S(['胸'], 'iso', ['夾胸']), S(['二頭'], 'iso', ['彎舉']),
          S(['二頭'], 'iso', ['錘式彎舉']), S(['核心'], 'core'),
        ],
      },
      {
        slug: 'gen-back-triceps', title: 'Back & Triceps', titleZh: '背＋三頭',
        slots: [
          S(['背'], 'main', ['垂直拉']), S(['背'], 'assist', ['水平拉']),
          S(['背'], 'assist', ['水平拉', '垂直拉']), S(['三頭'], 'iso', ['下壓']),
          S(['三頭'], 'iso', ['過頭伸展']), S(['核心'], 'core'),
        ],
      },
      LEGS('', '腿'),
      {
        slug: 'gen-shoulders-arms', title: 'Shoulders & Arms', titleZh: '肩膀手臂',
        slots: [
          S(['肩'], 'main', ['推舉']), S(['肩'], 'iso', ['側束']),
          S(['肩'], 'iso', ['後束']), S(['二頭'], 'iso'),
          S(['三頭'], 'iso'), S(['二頭', '三頭'], 'iso'), S(['核心'], 'core'),
        ],
      },
      weakPointsPlan(profile),
    ];
    default: // 6 天推拉腿 ×2，第二輪換變式、孤立量略低
      return [PUSH('', '推 A'), PULL('', '拉 A'), LEGS('', '腿 A'),
        PUSH('-b', '推 B'), PULL('-b', '拉 B'), LEGS('-b', '腿 B')];
  }
}

// ---------- 組數／次數／休息 ----------

interface RoleSpec { sets: number; reps: number; repsRange: string; rest: number }

function roleSpec(profile: UserProfile, role: Role): RoleSpec {
  const base: Record<UserProfile['goal'], Record<Role, RoleSpec>> = {
    hypertrophy: {
      main: { sets: 4, reps: 8, repsRange: '6–10', rest: 150 },
      assist: { sets: 3, reps: 10, repsRange: '8–12', rest: 120 },
      iso: { sets: 3, reps: 13, repsRange: '12–15', rest: 75 },
      core: { sets: 3, reps: 12, repsRange: '10–15', rest: 60 },
      cardio: { sets: 1, reps: 0, repsRange: '10–20 分鐘', rest: 0 },
    },
    'fat-loss': { // 組數同增肌（時間預算控量），休息縮短 15 秒
      main: { sets: 4, reps: 8, repsRange: '6–10', rest: 135 },
      assist: { sets: 3, reps: 10, repsRange: '8–12', rest: 105 },
      iso: { sets: 3, reps: 13, repsRange: '12–15', rest: 60 },
      core: { sets: 3, reps: 12, repsRange: '10–15', rest: 45 },
      cardio: { sets: 1, reps: 0, repsRange: '10–20 分鐘', rest: 0 },
    },
    strength: {
      main: { sets: 5, reps: 5, repsRange: '3–6', rest: 180 },
      assist: { sets: 3, reps: 7, repsRange: '6–8', rest: 120 },
      iso: { sets: 2, reps: 11, repsRange: '10–12', rest: 60 },
      core: { sets: 2, reps: 12, repsRange: '10–15', rest: 60 },
      cardio: { sets: 1, reps: 0, repsRange: '10–20 分鐘', rest: 0 },
    },
    fitness: { // 循環取向：統一 3×12–15、動作間休息 30 秒
      main: { sets: 3, reps: 14, repsRange: '12–15', rest: 45 },
      assist: { sets: 3, reps: 14, repsRange: '12–15', rest: 45 },
      iso: { sets: 3, reps: 14, repsRange: '12–15', rest: 45 },
      core: { sets: 3, reps: 14, repsRange: '12–15', rest: 45 },
      cardio: { sets: 1, reps: 0, repsRange: '10–20 分鐘', rest: 0 },
    },
  };
  return { ...base[profile.goal][role] };
}

const RPE_CAP: Record<UserProfile['experience'], string> = {
  beginner: 'RPE ≤8', intermediate: 'RPE ≤9', advanced: '最後一組可至 RPE 9–10',
};

function notesFor(ex: LibraryExercise, spec: RoleSpec, profile: UserProfile): string {
  if (spec.reps === 0) return `${ex.nameZh}｜訓練後有氧 ${spec.repsRange}，強度以能說話但微喘為準`;
  const circuit = profile.goal === 'fitness'
    ? '｜循環方式：依序做完所有動作算一輪，動作間休息 30 秒、輪間休息 2 分鐘'
    : '';
  return `${ex.nameZh}｜目標 ${spec.repsRange} 下｜第一週以 RPE 7 找重量（還能做 3 下）`
    + `｜雙重漸進：做到上限且 RPE ≤8 下次加重（上肢 +2.5kg／下肢 +5kg／啞鈴單手 +2kg／輔助引體輔助 -5kg）`
    + `；連續兩次未達下限降重 10%｜${RPE_CAP[profile.experience]}${circuit}`;
}

// ---------- 時間預算模型 ----------

/** 每組成本＝動作約 40 秒＋休息；換動作＋60 秒。 */
const SET_WORK_SEC = 40;
const TRANSITION_SEC = 60;
const EXPERIENCE_BUDGET: Record<UserProfile['experience'], number> = {
  beginner: 0.85, intermediate: 1, advanced: 1.1,
};
const MAX_EXERCISES: Record<UserProfile['sessionMinutes'], number> = {
  45: 5, 60: 6, 75: 8, 90: 9,
};

interface Built {
  ex: TemplateExercise;
  role: Role;
  muscle: MuscleGroup;
  isFocus: boolean;
  guaranteed: boolean;
}

const setCost = (b: Built) => SET_WORK_SEC + b.ex.restSeconds;
const builtCost = (built: Built[]) =>
  built.reduce((n, b) => n + b.ex.sets.length * setCost(b), 0)
  + Math.max(0, built.length - 1) * TRANSITION_SEC;

/** 估算課表分鐘數（不含計時有氧收尾）。 */
export function estimateTemplateMinutes(t: Template): number {
  const secs = t.exercises
    .filter((e) => e.sets[0]?.targetDurationSec == null)
    .reduce((n, e) => n + e.sets.length * (SET_WORK_SEC + e.restSeconds), 0)
    + Math.max(0, t.exercises.length - 1) * TRANSITION_SEC;
  return Math.round((secs / 60) * 10) / 10;
}

function setCapFor(profile: UserProfile, b: Built, dayIndex: number, days: number): number {
  if (b.role === 'core') return 4;
  if (profile.goal === 'fitness') return 4;
  if (profile.goal === 'strength' && b.role === 'iso') return 3;
  if (b.role === 'main') return profile.goal === 'strength' ? 5 : 6;
  if (b.role === 'assist') return days === 2 ? 5 : 4;
  // iso：6 天第二輪略低
  return days === 6 && dayIndex >= 3 ? 3 : 4;
}

/** 依時間預算增減組數：先修剪超支，再把餘裕補到 focus／主項／輔助／孤立。 */
function fitToBudget(
  built: Built[], profile: UserProfile, dayIndex: number, days: number,
): Built[] {
  const budget = profile.sessionMinutes * 60 * EXPERIENCE_BUDGET[profile.experience];
  // 2 天全身：單次量拉高，確保每肌群週量保底約 8 組
  const target = days === 2 ? budget * 1.1 : budget;

  // 超支修剪：非加強孤立／核心先砍組數（保底 2 組），再移除非保證動作
  const trimOrder = [...built].reverse()
    .sort((a, b) => Number(a.isFocus || a.guaranteed) - Number(b.isFocus || b.guaranteed));
  for (const b of trimOrder) {
    const floor = b.role === 'main' ? 3 : 2;
    while (builtCost(built) > target * 1.1 && b.ex.sets.length > floor) {
      b.ex.sets.pop();
    }
    if (builtCost(built) <= target * 1.1) break;
  }
  while (builtCost(built) > target * 1.1 && built.length > 4) {
    // 先移除非保證動作；仍嚴重超支（>1.25 倍）時保證動作也可移除，
    // 使用者選的時長是硬承諾，加強部位改由其他訓練日涵蓋
    const severe = builtCost(built) > target * 1.25;
    const idx = [...built].reverse()
      .findIndex((b) => b.role !== 'main' && (severe || !b.guaranteed));
    if (idx === -1) break;
    built.splice(built.length - 1 - idx, 1);
  }

  // 補量：輪流加組至接近預算（核心不補、受週上限約束）
  const fillOrder = [...built].sort((a, b) => {
    const rank = (x: Built) => (x.isFocus ? 0 : x.role === 'main' ? 1 : x.role === 'assist' ? 2 : 3);
    return rank(a) - rank(b);
  });
  let progressed = true;
  while (builtCost(built) < target * 0.9 && progressed) {
    progressed = false;
    for (const b of fillOrder) {
      if (b.role === 'core') continue;
      if (b.ex.sets.length >= setCapFor(profile, b, dayIndex, days)) continue;
      if (builtCost(built) + setCost(b) > target * 1.1) continue;
      b.ex.sets.push({ ...b.ex.sets[0] });
      progressed = true;
      if (builtCost(built) >= target * 0.9) break;
    }
  }

  // 單次工作組數封頂 40：超額先砍非加強孤立／核心，再砍輔助（主項不砍）
  const workSets = () => built.reduce((n, b) => n + b.ex.sets.length, 0);
  const capOrder = [...built].reverse().sort((a, b) => {
    const rank = (x: Built) => (x.role === 'main' ? 3 : x.isFocus || x.guaranteed ? 2
      : x.role === 'assist' ? 1 : 0);
    return rank(a) - rank(b);
  });
  for (const b of capOrder) {
    while (workSets() > 40 && b.role !== 'main' && b.ex.sets.length > 2) b.ex.sets.pop();
    if (workSets() <= 40) break;
  }
  return built;
}

/** 極端組合保底：至少 3 個動作、8 組（放寬模式／經驗次要過濾，不違反避開與器材）。 */
function ensureFloor(
  built: Built[], profile: UserProfile, usedWeek: Set<string>, usedToday: Set<string>,
): void {
  const focus = focusMuscles(profile);
  if (built.length < 3) {
    const fallbackSlots: Slot[] = [
      S(['胸'], 'assist', ['水平推']), S(['背'], 'assist', ['水平拉']),
      S(['腿'], 'assist', ['股四頭', '腿後', '臀']), S(['肩'], 'iso', ['側束']),
      S(['二頭'], 'iso'), S(['三頭'], 'iso'),
    ];
    for (const slot of fallbackSlots) {
      if (built.length >= 3) break;
      if (built.some((b) => b.muscle === slot.muscles[0])) continue;
      const entry = pickExercise(slot, profile, usedWeek, usedToday);
      if (!entry) continue;
      usedWeek.add(entry.slug);
      usedToday.add(entry.slug);
      const spec = roleSpec(profile, slot.role);
      built.push({
        role: slot.role,
        muscle: entry.muscle,
        isFocus: focus.includes(entry.muscle),
        guaranteed: false,
        ex: {
          exerciseSlug: entry.slug,
          nameEn: entry.nameEn,
          nameZh: entry.nameZh,
          category: entry.pattern,
          notesZh: notesFor(entry, spec, profile),
          tempo: '2-0-1-0',
          restSeconds: spec.rest,
          supersetGroup: null,
          sortOrder: built.length,
          sets: Array.from({ length: 3 }, () => ({
            targetReps: spec.reps, targetWeightKg: null,
            targetWeightLeftKg: null, targetWeightRightKg: null,
            targetDurationSec: null,
          })),
        },
      });
    }
  }
  // 組數保底 8：輪流加組（核心除外，避免突破週上限）
  let total = built.reduce((n, b) => n + b.ex.sets.length, 0);
  let guard = 0;
  while (total < 8 && built.length && guard < 40) {
    guard += 1;
    for (const b of built) {
      if (total >= 8) break;
      if (b.role === 'core' || b.ex.sets.length >= 6) continue;
      b.ex.sets.push({ ...b.ex.sets[0] });
      total += 1;
    }
  }
}

// ---------- 動作挑選 ----------

function pickExercise(
  slot: Slot,
  profile: UserProfile,
  usedWeek: Set<string>,
  usedToday: Set<string>,
): LibraryExercise | null {
  const avoid = avoidSet(profile);
  const base = LIBRARY.filter((ex) =>
    slot.muscles.includes(ex.muscle)
    && equipmentAllowed(ex, profile)
    && !excludedByInjury(ex, avoid)
    && !(profile.experience === 'beginner' && BEGINNER_EXCLUDED.has(ex.slug))
    // 同日同動作禁止重複（動作池耗盡也不放寬）
    && !usedToday.has(ex.slug)
    // 主項位限定複合；孤立位不排主項複合
    && !(slot.role === 'main' && isIsolation(ex))
    && !((slot.role === 'iso' || slot.role === 'core') && MAIN_ONLY.has(ex.slug)));
  const tiers: LibraryExercise[][] = [
    base.filter((ex) => (!slot.patterns || slot.patterns.includes(ex.pattern)) && !usedWeek.has(ex.slug)),
    base.filter((ex) => !slot.patterns || slot.patterns.includes(ex.pattern)),
    base.filter((ex) => !usedWeek.has(ex.slug)), // 放寬模式
    base,
  ];
  for (const tier of tiers) {
    if (!tier.length) continue;
    return [...tier].sort((a, b) => {
      const ra = candidateRank(a, profile, slot.role);
      const rb = candidateRank(b, profile, slot.role);
      return ra[0] - rb[0] || ra[1] - rb[1] || ra[2].localeCompare(rb[2]);
    })[0];
  }
  return null;
}

const CARDIO_SLUGS = [
  'rowing-machine', 'assault-bike', 'stair-climber', 'battle-rope',
  'kettlebell-swing', 'farmer-carry', 'marching-in-place', 'jumping-jack',
];

/** 有氧專屬避開：登階機傷膝、划船機需髖鉸鏈負重（避腰）、戰繩肩負荷高（避肩）。 */
const CARDIO_AVOID: Record<string, string[]> = {
  'stair-climber': ['膝'],
  'rowing-machine': ['腰'],
  'battle-rope': ['肩'],
};

function pickCardio(
  profile: UserProfile, dayIndex: number, usedToday: Set<string>,
): LibraryExercise | null {
  const avoid = avoidSet(profile);
  const available = CARDIO_SLUGS
    .map((slug) => LIBRARY.find((e) => e.slug === slug))
    .filter((ex): ex is LibraryExercise =>
      !!ex && equipmentAllowed(ex, profile) && !excludedByInjury(ex, avoid)
      && !(CARDIO_AVOID[ex.slug] ?? []).some((a) => avoid.has(a))
      // 有氧收尾不得與當日已排動作重複（如農夫走路）
      && !usedToday.has(ex.slug)
      && !(profile.experience === 'beginner' && BEGINNER_EXCLUDED.has(ex.slug)));
  if (!available.length) return null;
  // 依日輪替，避免每天同一種有氧；徒手以原地踏步／開合跳計時（不用棒式）
  return available[dayIndex % available.length];
}

// ---------- focus 保證出現 ----------

function injectFocusSlots(plan: DayPlan, profile: UserProfile): Slot[] {
  const slots = plan.slots.map((s) => ({ ...s }));
  const has = (m: MuscleGroup) => slots.some((s) => s.muscles.includes(m));
  const insertBeforeCore = (slot: Slot) => {
    const coreIdx = slots.findIndex((s) => s.role === 'core');
    if (coreIdx === -1) slots.push(slot);
    else slots.splice(coreIdx, 0, slot);
  };
  const isUpperOrFull = slots.some((s) => ['胸', '背', '肩'].includes(s.muscles[0]));
  const isLegDay = slots.some((s) => s.muscles[0] === '腿')
    && !slots.some((s) => ['胸', '背'].includes(s.muscles[0]));

  // 加強手臂：上肢／全身／推／拉日保證二頭與三頭都出現
  if (profile.focus.includes('手臂') && isUpperOrFull) {
    if (!has('二頭')) insertBeforeCore({ ...S(['二頭'], 'iso'), guaranteed: true });
    if (!has('三頭')) insertBeforeCore({ ...S(['三頭'], 'iso'), guaranteed: true });
  }
  // 加強臀：有腿部位置的日子保證臀模式動作（臀推／髖外展類）
  if (profile.focus.includes('臀') && slots.some((s) => s.muscles.includes('腿'))) {
    if (!slots.some((s) => s.patterns?.length === 1 && s.patterns[0] === '臀')) {
      insertBeforeCore({ ...S(['腿'], 'iso', ['臀']), guaranteed: true });
    }
  }
  // 加強腿：全身日保證股四頭／腿後模式位置（避膝時選腿推／腿彎舉類，
  // 避免只剩臀推／六角槓而腿部刺激缺席）
  if (profile.focus.includes('腿') && isUpperOrFull
    && slots.some((s) => s.muscles.includes('腿'))
    && !slots.some((s) => s.patterns?.length
      && s.patterns.every((pt) => pt === '股四頭' || pt === '腿後'))) {
    insertBeforeCore({ ...S(['腿'], 'assist', ['股四頭', '腿後']), guaranteed: true });
  }
  // 其他加強肌群在混合日（全身／上肢）缺席時補孤立位；分化日靠該肌群專日＋弱點日
  for (const m of focusMuscles(profile)) {
    if (['二頭', '三頭', '核心', '腿'].includes(m)) continue;
    if (!has(m) && isUpperOrFull && !isLegDay) {
      insertBeforeCore({ ...S([m], 'iso'), guaranteed: true });
    }
  }
  // 每個加強肌群的第一個位置標記保證，時間修剪時不可移除
  for (const m of focusMuscles(profile)) {
    const first = slots.find((s) => s.muscles.includes(m));
    if (first) first.guaranteed = true;
  }
  return slots;
}

// ---------- 主函式 ----------

/**
 * 依 profile 與選定星期幾產生課表。
 * weekdays 長度即每週天數（2–6）；未給時依 profile.trainingDays，
 * 再沒有則用預設星期（週一三五…）。
 */
export function generatePlan(profile: UserProfile, weekdays?: number[]): GeneratedPlan {
  const fallback: Record<number, number[]> = {
    2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 4, 5, 6], 6: [1, 2, 3, 4, 5, 6],
  };
  let days = [...new Set(weekdays ?? profile.trainingDays.map((d) => d.weekday))]
    .filter((d) => d >= 0 && d <= 6)
    .sort((a, b) => a - b);
  if (days.length < 2 || days.length > 6) days = fallback[3];
  const plans = splitFor(profile, days.length);
  const focus = focusMuscles(profile);
  const usedWeek = new Set<string>();

  const notes: string[] = [];
  if (profile.cardio === 'separate-day') {
    notes.push('有氧獨立日建議：於非訓練日每週 1–2 次、每次 20–40 分鐘中低強度有氧（快走／飛輪／划船機，能說話但微喘），不排進課表。');
  }
  if (days.length === 5 && focus.length === 0) {
    notes.push('弱點加強日為通用組合（肩＋手臂＋提踵＋核心）；在問卷選加強部位可改為針對該部位。');
  }
  if (profile.experience === 'beginner' && days.length >= 5) {
    notes.push('提醒：新手每週 5–6 天恢復壓力較大，建議先以 3–4 天建立習慣，睡眠或關節不適時減天數。');
  }

  // 核心週上限 6 組（focus 核心時 8 組），隔日排
  const coreWeeklyCap = profile.focus.includes('核心') ? 8 : 6;
  let coreUsed = 0;

  const templates: Template[] = plans.map((plan, dayIndex) => {
    let slots = injectFocusSlots(plan, profile);

    // 核心隔日排且受週上限約束；45 分鐘非 focus 核心不排
    const coreSlot = slots.find((s) => s.role === 'core');
    const coreDay = dayIndex % 2 === 0;
    const coreSets = coreSlot && coreDay
      && (profile.sessionMinutes >= 60 || profile.focus.includes('核心'))
      ? Math.min(profile.focus.includes('核心') ? 4 : 3, coreWeeklyCap - coreUsed)
      : 0;
    if (coreSets < 2) slots = slots.filter((s) => s.role !== 'core');
    else coreUsed += coreSets;

    // 動作數上限：保證位置與核心保留，其餘依序取捨
    const maxEx = MAX_EXERCISES[profile.sessionMinutes]
      - (profile.goal === 'strength' ? 2 : 0);
    if (slots.length > maxEx) {
      const order = new Map(slots.map((s, i) => [s, i]));
      const keep = slots.filter((s) => s.guaranteed || s.role === 'core' || s.role === 'main');
      const rest = slots.filter((s) => !keep.includes(s));
      slots = [...keep, ...rest.slice(0, Math.max(0, maxEx - keep.length))]
        .sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
      // 核心維持最後
      slots.sort((a, b) => Number(a.role === 'core') - Number(b.role === 'core'));
    }
    // 長時長補孤立位（依當日肌群輪替），讓時間預算有足夠動作可填
    if (slots.length < maxEx) {
      const dayMuscles = [...new Set(slots.filter((s) => s.role !== 'core')
        .flatMap((s) => s.muscles))];
      let i = 0;
      while (slots.length < maxEx && dayMuscles.length) {
        const m = dayMuscles[i % dayMuscles.length];
        const coreIdx = slots.findIndex((s) => s.role === 'core');
        const extra = S([m], 'iso');
        if (coreIdx === -1) slots.push(extra);
        else slots.splice(coreIdx, 0, extra);
        i += 1;
      }
    }
    // 加強部位排前段（主項之後、核心之前）
    if (focus.length && slots.length > 1) {
      const core = slots.filter((s) => s.role === 'core');
      const body = slots.filter((s) => s.role !== 'core');
      const [first, ...rest] = body;
      const focusSlots = rest.filter((s) => s.muscles.some((m) => focus.includes(m)));
      const otherSlots = rest.filter((s) => !focusSlots.includes(s));
      slots = [first, ...focusSlots, ...otherSlots, ...core];
    }

    const usedToday = new Set<string>();
    const built: Built[] = [];
    for (const slot of slots) {
      const entry = pickExercise(slot, profile, usedWeek, usedToday);
      if (!entry) continue;
      usedWeek.add(entry.slug);
      usedToday.add(entry.slug);
      const spec = roleSpec(profile, slot.role);
      if (days.length === 6 && dayIndex >= 3 && slot.role === 'iso') {
        spec.sets = Math.max(2, spec.sets - 1);
      }
      const isFocus = focus.includes(entry.muscle)
        || (profile.focus.includes('臀') && entry.pattern === '臀');
      if (isFocus && slot.role !== 'core') {
        const cap = slot.role === 'main'
          ? (profile.goal === 'strength' ? 5 : 6)
          : slot.role === 'assist' ? 5 : 4;
        spec.sets = Math.min(spec.sets + 1, cap);
      }
      if (slot.role === 'core') spec.sets = coreSets;
      // 拉日二頭保底 3 組
      if (profile.focus.includes('手臂') && entry.muscle === '二頭') {
        spec.sets = Math.max(3, spec.sets);
      }
      const sets: PlannedSet[] = Array.from({ length: spec.sets }, () => ({
        targetReps: spec.reps,
        targetWeightKg: null, // 起始重量不猜，RPE 7 找重量
        targetWeightLeftKg: null,
        targetWeightRightKg: null,
        targetDurationSec: null,
      }));
      built.push({
        role: slot.role,
        muscle: entry.muscle,
        isFocus,
        guaranteed: slot.guaranteed ?? false,
        ex: {
          exerciseSlug: entry.slug,
          nameEn: entry.nameEn,
          nameZh: entry.nameZh,
          category: entry.pattern,
          notesZh: notesFor(entry, spec, profile),
          tempo: slot.role === 'main' ? '3-0-1-0' : '2-0-1-0',
          restSeconds: spec.rest,
          supersetGroup: null,
          sortOrder: built.length,
          sets,
        },
      });
    }

    fitToBudget(built, profile, dayIndex, days.length);
    ensureFloor(built, profile, usedWeek, usedToday);
    built.forEach((b, i) => { b.ex.sortOrder = i; });

    const exercises = built.map((b) => b.ex);
    if (profile.cardio === 'after') {
      const cardio = pickCardio(profile, dayIndex, usedToday);
      if (cardio) {
        const spec = roleSpec(profile, 'cardio');
        exercises.push({
          exerciseSlug: cardio.slug,
          nameEn: cardio.nameEn,
          nameZh: cardio.nameZh,
          category: cardio.pattern,
          notesZh: notesFor(cardio, spec, profile),
          tempo: '',
          restSeconds: 0,
          supersetGroup: null,
          sortOrder: exercises.length,
          sets: [{
            targetReps: null, targetWeightKg: null,
            targetWeightLeftKg: null, targetWeightRightKg: null,
            targetDurationSec: 600,
          }],
        });
      }
    }

    return {
      slug: plan.slug,
      title: plan.title,
      titleZh: plan.titleZh,
      movemateWorkoutId: '',
      exercises,
    };
  });

  return {
    templates,
    trainingDays: days.map((weekday, i) => ({
      weekday,
      templateSlug: plans[i].slug,
      optional: plans[i].optional ?? false,
    })),
    notes,
  };
}

/** 本機保存產生課表（套用後 GuidedWorkout 優先載入）。 */
export const GENERATED_TEMPLATES_KEY = 'ft2_generated_templates';

export function loadGeneratedTemplates(): Template[] | null {
  try {
    const raw = localStorage.getItem(GENERATED_TEMPLATES_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Template[];
    return Array.isArray(parsed) && parsed.length ? parsed : null;
  } catch {
    return null;
  }
}

export function saveGeneratedTemplates(templates: Template[]): void {
  try {
    localStorage.setItem(GENERATED_TEMPLATES_KEY, JSON.stringify(templates));
  } catch {
    // 儲存失敗時維持本次工作階段行為
  }
}
