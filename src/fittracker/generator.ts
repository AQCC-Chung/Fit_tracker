import { buildLibrary, type LibraryExercise, type MuscleGroup } from './library';
import type { TrainingDay, UserProfile } from './profile';
import { EXTRA_EXERCISES, SEED_TEMPLATES } from './seedData';
import type { PlannedSet, Template, TemplateExercise } from './types';

/**
 * 課表產生器：確定性規則引擎（同輸入同輸出，不靠 AI 即興）。
 * 規則依 fittracker-parameterization-plan.md 附錄：
 * 分化依天數、每日結構依時長、動作依肌群＋模式／器材／傷病／經驗過濾、
 * 組數次數休息依目標、起始重量不猜（RPE 7 找重量＋雙重漸進提示）。
 */

export interface GeneratedPlan {
  templates: Template[];
  trainingDays: TrainingDay[];
}

type Role = 'main' | 'assist' | 'iso' | 'core' | 'cardio';

interface Slot {
  muscles: MuscleGroup[];
  patterns?: string[];
  role: Role;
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

/** 器材環境允許清單；大型健身房全開。 */
const EQUIPMENT_ALLOWED: Record<UserProfile['equipment'], string[] | null> = {
  'full-gym': null,
  'small-studio': ['啞鈴', '滑輪', '器械', '史密斯', '自體重', 'EZ 槓', '健腹輪', '壺鈴'],
  'home-dumbbell': ['啞鈴', '自體重', '健腹輪'],
  bodyweight: ['自體重'],
};

/** 傷病排除：avoid 值接受中文（膝／肩／腰／手腕／頸）或英文鍵。 */
const AVOID_ALIASES: Record<string, string> = {
  knee: '膝', shoulder: '肩', lowerback: '腰', 'lower-back': '腰',
  wrist: '手腕', neck: '頸',
};

function avoidSet(profile: UserProfile): Set<string> {
  return new Set(profile.avoid.map((a) => AVOID_ALIASES[a] ?? a));
}

function excludedByInjury(ex: LibraryExercise, avoid: Set<string>): boolean {
  if (avoid.has('膝') && ['box-jump', 'barbell-squat', 'smith-squat', 'sissy-squat'].includes(ex.slug)) return true;
  // 肩：排除過頭推舉（地雷管推舉為替代，保留）與雙槓撐體
  if (avoid.has('肩') && ((ex.muscle === '肩' && ex.pattern === '推舉' && ex.slug !== 'landmine-press')
    || ['chest-dip', 'triceps-dip', 'arnold-press'].includes(ex.slug))) return true;
  // 腰：排除傳統硬舉、槓鈴划船等髖鉸鏈負重，改胸靠划船／臀推／器械
  if (avoid.has('腰') && ['deadlift', 'rack-pull', 'barbell-row', 'landmine-row',
    'barbell-romanian-deadlift', 'kettlebell-swing', 'barbell-squat'].includes(ex.slug)) return true;
  // 手腕：排除槓鈴彎舉類，改錘式／滑輪
  if (avoid.has('手腕') && ['barbell-curl', 'ez-bar-preacher-curl',
    'incline-ez-bar-skull-crusher', 'close-grip-bench-press'].includes(ex.slug)) return true;
  if (avoid.has('頸') && ['barbell-shrug', 'dumbbell-shrug', 'farmer-carry',
    'barbell-overhead-press'].includes(ex.slug)) return true;
  return false;
}

/** 經驗過濾：新手排除高技術動作（深蹲改史密斯／腿推、引體改輔助）。 */
const BEGINNER_EXCLUDED = new Set([
  'deadlift', 'barbell-squat', 'pull-up', 'barbell-row', 'kettlebell-swing',
  'box-jump', 'nordic-curl', 'sissy-squat', 'rack-pull', 'chest-dip',
]);

/** 器材偏好序：新手器械優先、進階自由重量優先。 */
const EQUIPMENT_RANK: Record<UserProfile['experience'], string[]> = {
  beginner: ['器械', '滑輪', '史密斯', '啞鈴', '自體重', 'EZ 槓', '健腹輪', '槓鈴'],
  intermediate: ['器械', '滑輪', '啞鈴', '史密斯', '自體重', 'EZ 槓', '槓鈴', '健腹輪'],
  advanced: ['槓鈴', '啞鈴', '自體重', '滑輪', '器械', '史密斯', 'EZ 槓', '健腹輪'],
};

/** 主項優先序：同位置多候選時先挑這些（其餘依器材偏好與 slug 排序）。 */
const PRIORITY = [
  'leg-press', 'barbell-squat', 'smith-squat', 'lat-pulldown', 'assisted-pull-up',
  'machine-chest-press', 'barbell-bench-press', 'dumbbell-bench-press',
  'dumbbell-incline-bench-press', 'incline-machine-press',
  'chest-supported-row', 'cable-seated-row', 'chest-supported-t-bar-row',
  'machine-shoulder-press', 'dumbbell-seated-shoulder-press', 'barbell-overhead-press',
  'barbell-romanian-deadlift', 'seated-leg-curl', 'hip-thrust-machine',
  'dumbbell-one-arm-row', 'pull-up', 'push-up', 'inverted-row',
  'bulgarian-split-squat', 'dumbbell-split-squat',
];

function candidateRank(
  ex: LibraryExercise, profile: UserProfile, role: Role,
): [number, number, string] {
  const p = PRIORITY.indexOf(ex.slug);
  // 孤立／核心位置不挑主項複合動作（如腿日孤立位不排槓鈴深蹲）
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
    S(['腿'], 'main', ['股四頭']), S(['胸'], 'assist', ['水平推']),
    S(['背'], 'assist', ['水平拉']), S(['腿'], 'assist', ['腿後', '臀']),
    S(['肩'], 'iso', ['側束']), S(['二頭'], 'iso'), S(['核心'], 'core'),
  ],
};
const FULL_B: DayPlan = {
  slug: 'gen-full-b', title: 'Full Body B', titleZh: '全身 B',
  slots: [
    S(['背'], 'main', ['垂直拉']), S(['腿'], 'main', ['臀', '腿後']),
    S(['胸'], 'assist', ['上斜推']), S(['肩'], 'assist', ['推舉']),
    S(['三頭'], 'iso'), S(['腿'], 'iso', ['小腿']), S(['核心'], 'core'),
  ],
};
const FULL_C: DayPlan = {
  slug: 'gen-full-c', title: 'Full Body C', titleZh: '全身 C',
  slots: [
    S(['腿'], 'main', ['臀', '股四頭']), S(['背'], 'assist', ['水平拉']),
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
    S(['腿'], 'main', ['股四頭']), S(['腿'], 'assist', ['腿後']),
    S(['腿'], 'assist', ['臀']), S(['腿'], 'iso', ['股四頭']),
    S(['腿'], 'iso', ['小腿']), S(['核心'], 'core'), S(['核心'], 'core', ['抗旋轉', '旋轉']),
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
    S(['腿'], 'main', ['臀']), S(['腿'], 'assist', ['股四頭']),
    S(['腿'], 'assist', ['腿後']), S(['腿'], 'iso', ['臀', '內收']),
    S(['腿'], 'iso', ['小腿']), S(['核心'], 'core'), S(['核心'], 'core', ['抗伸展']),
  ],
};

function weakPointsPlan(profile: UserProfile): DayPlan {
  const focus = focusMuscles(profile);
  const muscles: MuscleGroup[] = focus.length ? focus : ['肩', '二頭', '三頭'];
  const slots: Slot[] = muscles.map((m, i) => S([m], i === 0 ? 'assist' : 'iso'));
  slots.push(S(['腿'], 'iso', ['小腿']), S(['核心'], 'core'), S(['核心'], 'core', ['抗旋轉', '旋轉']));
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
    default: // 6 天推拉腿 ×2，第二輪換變式（同週不重複動作自然達成）、量略低
      return [PUSH('', '推 A'), PULL('', '拉 A'), LEGS('', '腿 A'),
        PUSH('-b', '推 B'), PULL('-b', '拉 B'), LEGS('-b', '腿 B')];
  }
}

// ---------- 組數／次數／休息 ----------

const MINUTES_PLAN: Record<UserProfile['sessionMinutes'], { exercises: number; setCap: number }> = {
  45: { exercises: 4, setCap: 12 },
  60: { exercises: 5, setCap: 15 },
  75: { exercises: 6, setCap: 18 },
  90: { exercises: 7, setCap: 21 },
};

interface RoleSpec { sets: number; reps: number; repsRange: string; rest: number }

function roleSpec(profile: UserProfile, role: Role): RoleSpec {
  const base: Record<UserProfile['goal'], Record<Role, RoleSpec>> = {
    hypertrophy: {
      main: { sets: 4, reps: 8, repsRange: '6–10', rest: 90 },
      assist: { sets: 3, reps: 10, repsRange: '8–12', rest: 60 },
      iso: { sets: 3, reps: 13, repsRange: '12–15', rest: 45 },
      core: { sets: 3, reps: 12, repsRange: '10–15', rest: 45 },
      cardio: { sets: 1, reps: 0, repsRange: '10–20 分鐘', rest: 0 },
    },
    'fat-loss': { // 同增肌，總組數約 -20%、休息縮短 15 秒
      main: { sets: 3, reps: 8, repsRange: '6–10', rest: 75 },
      assist: { sets: 2, reps: 10, repsRange: '8–12', rest: 45 },
      iso: { sets: 2, reps: 13, repsRange: '12–15', rest: 30 },
      core: { sets: 2, reps: 12, repsRange: '10–15', rest: 30 },
      cardio: { sets: 1, reps: 0, repsRange: '10–20 分鐘', rest: 0 },
    },
    strength: {
      main: { sets: 5, reps: 5, repsRange: '3–6', rest: 180 },
      assist: { sets: 3, reps: 7, repsRange: '6–8', rest: 120 },
      iso: { sets: 2, reps: 11, repsRange: '10–12', rest: 60 },
      core: { sets: 2, reps: 12, repsRange: '10–15', rest: 60 },
      cardio: { sets: 1, reps: 0, repsRange: '10–20 分鐘', rest: 0 },
    },
    fitness: { // 全身循環取向：統一 3×12–15、休息 45 秒
      main: { sets: 3, reps: 14, repsRange: '12–15', rest: 45 },
      assist: { sets: 3, reps: 14, repsRange: '12–15', rest: 45 },
      iso: { sets: 3, reps: 14, repsRange: '12–15', rest: 45 },
      core: { sets: 3, reps: 14, repsRange: '12–15', rest: 45 },
      cardio: { sets: 1, reps: 0, repsRange: '10–20 分鐘', rest: 0 },
    },
  };
  const spec = { ...base[profile.goal][role] };
  if (profile.experience === 'beginner' && role === 'iso') spec.sets = Math.max(2, spec.sets - 1);
  return spec;
}

const RPE_CAP: Record<UserProfile['experience'], string> = {
  beginner: 'RPE ≤8', intermediate: 'RPE ≤9', advanced: '最後一組可至 RPE 9–10',
};

function notesFor(ex: LibraryExercise, spec: RoleSpec, profile: UserProfile): string {
  if (spec.reps === 0) return `${ex.nameZh}｜訓練後有氧 ${spec.repsRange}，強度以能說話但微喘為準`;
  return `${ex.nameZh}｜目標 ${spec.repsRange} 下｜第一週以 RPE 7 找重量（還能做 3 下）`
    + `｜雙重漸進：做到上限且 RPE ≤8 下次加重（上肢 +2.5kg／下肢 +5kg／啞鈴單手 +2kg／輔助引體輔助 -5kg）`
    + `；連續兩次未達下限降重 10%｜${RPE_CAP[profile.experience]}`;
}

// ---------- 動作挑選 ----------

function pickExercise(
  slot: Slot,
  profile: UserProfile,
  used: Set<string>,
): LibraryExercise | null {
  const allowed = EQUIPMENT_ALLOWED[profile.equipment];
  const avoid = avoidSet(profile);
  const base = LIBRARY.filter((ex) =>
    slot.muscles.includes(ex.muscle)
    && (!allowed || allowed.includes(ex.equipment))
    && !excludedByInjury(ex, avoid)
    && !(profile.experience === 'beginner' && BEGINNER_EXCLUDED.has(ex.slug)));
  const tiers: LibraryExercise[][] = [
    base.filter((ex) => (!slot.patterns || slot.patterns.includes(ex.pattern)) && !used.has(ex.slug)),
    base.filter((ex) => !used.has(ex.slug)), // 放寬模式
    base.filter((ex) => !slot.patterns || slot.patterns.includes(ex.pattern)), // 放寬同週不重複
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

const CARDIO_SLUGS = ['rowing-machine', 'assault-bike', 'stair-climber', 'battle-rope', 'sled-push', 'farmer-carry'];

function pickCardio(profile: UserProfile): LibraryExercise | null {
  const allowed = EQUIPMENT_ALLOWED[profile.equipment];
  const avoid = avoidSet(profile);
  for (const slug of CARDIO_SLUGS) {
    const ex = LIBRARY.find((e) => e.slug === slug);
    if (ex && (!allowed || allowed.includes(ex.equipment)) && !excludedByInjury(ex, avoid)) return ex;
  }
  // 徒手環境無有氧器材：以棒式計時收尾
  return LIBRARY.find((e) => e.slug === 'plank') ?? null;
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
  const { exercises: exerciseCount, setCap } = MINUTES_PLAN[profile.sessionMinutes];
  const focus = focusMuscles(profile);
  const used = new Set<string>();

  const templates: Template[] = plans.map((plan, dayIndex) => {
    // 每日結構：依時長取前段動作，核心保留在最後（45 分鐘不排核心）
    let slots = plan.slots.slice(0, exerciseCount);
    const coreSlot = plan.slots.find((s) => s.role === 'core');
    if (exerciseCount >= 5 && coreSlot && !slots.includes(coreSlot)) {
      slots = [...plan.slots.slice(0, exerciseCount - 1), coreSlot];
    }
    // 加強部位排前段（主項之後）
    if (focus.length) {
      const [first, ...rest] = slots;
      const focusSlots = rest.filter((s) => s.muscles.some((m) => focus.includes(m)) && s.role !== 'core');
      const otherSlots = rest.filter((s) => !focusSlots.includes(s));
      slots = [first, ...focusSlots, ...otherSlots];
    }

    interface Built { ex: TemplateExercise; role: Role; isFocus: boolean }
    const built: Built[] = [];
    for (const slot of slots) {
      const entry = pickExercise(slot, profile, used);
      if (!entry) continue;
      used.add(entry.slug);
      const spec = roleSpec(profile, slot.role);
      // 6 天第二輪量略低
      if (days.length === 6 && dayIndex >= 3 && slot.role === 'iso') {
        spec.sets = Math.max(2, spec.sets - 1);
      }
      const isFocus = focus.includes(entry.muscle);
      if (isFocus) spec.sets += 1; // 加強部位每週 +2–4 組（受總量上限約束）
      const sets: PlannedSet[] = Array.from({ length: spec.sets }, () => ({
        targetReps: spec.reps,
        targetWeightKg: null, // 起始重量不猜，RPE 7 找重量
        targetWeightLeftKg: null,
        targetWeightRightKg: null,
        targetDurationSec: null,
      }));
      built.push({
        role: slot.role,
        isFocus,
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

    // 總組數上限：超時先砍非加強孤立／核心組數，再砍動作，不砍主項
    const totalSets = () => built.reduce((n, b) => n + b.ex.sets.length, 0);
    const trimOrder = [...built].reverse()
      .sort((a, b) => Number(a.isFocus) - Number(b.isFocus));
    for (const b of trimOrder) {
      while (totalSets() > setCap && b.role !== 'main' && b.ex.sets.length > 2) b.ex.sets.pop();
      if (totalSets() <= setCap) break;
    }
    while (totalSets() > setCap && built.length > 3) {
      const idx = [...built].reverse().findIndex((b) => b.role !== 'main');
      if (idx === -1) break;
      built.splice(built.length - 1 - idx, 1);
    }
    built.forEach((b, i) => { b.ex.sortOrder = i; });

    const exercises = built.map((b) => b.ex);
    // 有氧：訓練後加功能性有氧收尾；獨立日不加
    if (profile.cardio === 'after') {
      const cardio = pickCardio(profile);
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
