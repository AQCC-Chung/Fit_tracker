import type { TemplateExercise } from './types';

/**
 * 動作庫：健身工廠可做的動作，依「肌群 → 動作模式 → 器材」分類。
 * 器材依據基隆廠公開資訊（Life Fitness／Hammer Strength／Technogym／
 * PANATTA、自由重量區、滑輪區、草皮綜合訓練區）；逐台清單無公開資料，
 * 以大型連鎖廠館標準配備為準，現場差異由使用者回報後調整。
 * 課表既有動作（seedData）以 EXISTING_META 歸類，不重複建立；
 * 新增動作只進動作庫供換動作使用，不改課表。
 */

export const MUSCLE_GROUPS = [
  '胸', '背', '肩', '二頭', '三頭', '腿', '核心', '功能性',
] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

/** 體重快照（kg）：核心運算 2026-12-14 最新量測，與設定頁體態數據同步更新。 */
export const BODYWEIGHT_KG = 69.9;

/**
 * 重量語意：external 一般負重；assisted 輔助重量（越大越輕鬆，
 * 實際負荷＝體重－輔助）；bodyweight 自體重＋額外負重（填 0 為純自體重）。
 */
export type WeightMode = 'external' | 'assisted' | 'bodyweight';

const WEIGHT_MODES: Record<string, WeightMode> = {
  'assisted-pull-up': 'assisted',
  'pull-up': 'bodyweight',
  'chest-dip': 'bodyweight',
  'triceps-dip': 'bodyweight',
  'push-up': 'bodyweight',
  'inverted-row': 'bodyweight',
  'diamond-push-up': 'bodyweight',
  'pike-push-up': 'bodyweight',
  'incline-push-up': 'bodyweight',
  'decline-push-up': 'bodyweight',
  'wide-push-up': 'bodyweight',
  'archer-push-up': 'bodyweight',
};

export function weightModeForSlug(slug: string): WeightMode {
  return WEIGHT_MODES[slug] ?? 'external';
}

/**
 * 雙啞鈴動作：左右手各拿一顆，輸入格分左／右手 kg，
 * 有效重量為兩邊加總（logic.effectiveWeightKg）。
 * 單顆啞鈴動作（單臂划船、牧師椅彎舉、集中彎舉、俯身臂屈伸、
 * 高腳杯深蹲、啞鈴臀推、過頭臂屈伸、俄羅斯轉體、單腿硬舉）
 * 不在此列，維持單一重量格。
 */
const DUMBBELL_PAIR_SLUGS = new Set([
  'dumbbell-incline-bench-press', 'dumbbell-bench-press',
  'decline-dumbbell-press', 'dumbbell-fly',
  'dumbbell-seated-shoulder-press', 'arnold-press',
  'dumbbell-lateral-raises', 'chest-supported-rear-delt-fly',
  'dumbbell-shrug', 'farmer-carry',
  'incline-db-curl', 'dumbbell-alternating-curl',
  'dumbbell-hammer-curl', 'spider-curl',
  'bulgarian-split-squat', 'dumbbell-split-squat', 'step-up',
  'dumbbell-calf-raise', 'dumbbell-romanian-deadlift',
]);

export function isDumbbellPairSlug(slug: string): boolean {
  return DUMBBELL_PAIR_SLUGS.has(slug);
}

/** 把輸入的重量換算成實際負荷（kg）。 */
export function effectiveLoadKg(slug: string, enteredKg: number | null, bodyWeightKg: number = BODYWEIGHT_KG): number {
  const mode = weightModeForSlug(slug);
  const raw = mode === 'assisted'
    ? Math.max(0, bodyWeightKg - (enteredKg ?? 0))
    : mode === 'bodyweight'
      ? bodyWeightKg + (enteredKg ?? 0)
      : enteredKg ?? 0;
  // 四捨五入至 0.1kg，避免 69.9-25=44.900000000000006 之類浮點顯示
  return Math.round(raw * 10) / 10;
}

export interface LibraryExercise {
  slug: string;
  nameZh: string;
  nameEn: string;
  muscle: MuscleGroup;
  pattern: string;
  equipment: string;
  restSeconds: number;
  defaultReps: number;
  weightMode: WeightMode;
  /** 課表既有動作的完整模板（換動作時沿用其組數設定來源） */
  template: TemplateExercise | null;
}

/** 課表既有 39 動作的分類：slug → [肌群, 動作模式, 器材] */
const EXISTING_META: Record<string, [MuscleGroup, string, string]> = {
  'dumbbell-incline-bench-press': ['胸', '上斜推', '啞鈴'],
  'machine-chest-press': ['胸', '水平推', '器械'],
  'pec-deck-fly': ['胸', '夾胸', '器械'],
  'high-to-low-cable-fly': ['胸', '夾胸', '滑輪'],
  'low-to-high-cable-fly': ['胸', '夾胸', '滑輪'],
  'lat-pulldown': ['背', '垂直拉', '滑輪'],
  'cable-seated-row': ['背', '水平拉', '滑輪'],
  'dumbbell-one-arm-row': ['背', '水平拉', '啞鈴'],
  'straight-arm-pulldown': ['背', '垂直拉', '滑輪'],
  'chest-supported-t-bar-row': ['背', '水平拉', '器械'],
  'hyperextension': ['背', '髖鉸鏈', '自體重'],
  'barbell-romanian-deadlift': ['腿', '腿後', '槓鈴'],
  'dumbbell-seated-shoulder-press': ['肩', '推舉', '啞鈴'],
  'dumbbell-lateral-raises': ['肩', '側束', '啞鈴'],
  'cable-lateral-raise': ['肩', '側束', '滑輪'],
  'chest-supported-rear-delt-fly': ['肩', '後束', '啞鈴'],
  'cable-rope-face-pull': ['肩', '後束', '滑輪'],
  'incline-db-curl': ['二頭', '彎舉', '啞鈴'],
  'dumbbell-one-arm-seated-preacher-curl': ['二頭', '彎舉', '啞鈴'],
  'cable-rope-hammer-curl': ['二頭', '錘式彎舉', '滑輪'],
  'cable-rope-triceps-pushdown': ['三頭', '下壓', '滑輪'],
  'cable-overhead-extension-rope': ['三頭', '過頭伸展', '滑輪'],
  'incline-ez-bar-skull-crusher': ['三頭', '過頭伸展', 'EZ 槓'],
  'box-squat': ['腿', '股四頭', '槓鈴'],
  'leg-press': ['腿', '股四頭', '器械'],
  'seated-leg-extension': ['腿', '股四頭', '器械'],
  'seated-leg-curl': ['腿', '腿後', '器械'],
  'single-leg-romanian-deadlift-dumbbell': ['腿', '臀', '啞鈴'],
  'machine-seated-calf-raise': ['腿', '小腿', '器械'],
  'hanging-knee-raises': ['核心', '捲腹', '自體重'],
  'ab-wheel-rollout': ['核心', '抗伸展', '健腹輪'],
  'cable-standing-crunch': ['核心', '捲腹', '滑輪'],
  'machine-crunch': ['核心', '捲腹', '器械'],
  'lying-reverse-crunch': ['核心', '捲腹', '自體重'],
  'bicycle-crunches': ['核心', '旋轉', '自體重'],
  'dumbbell-russian-twist': ['核心', '旋轉', '啞鈴'],
  'dead-bug': ['核心', '抗伸展', '自體重'],
  'rkc-plank': ['核心', '抗伸展', '自體重'],
  'cable-pallof-press': ['核心', '抗旋轉', '滑輪'],
};

/** 新增動作：[slug, 中文, English, 肌群, 模式, 器材, 休息秒, 預設次數] */
type NewRow = [string, string, string, MuscleGroup, string, string, number, number];
const NEW_EXERCISES: NewRow[] = [
  // 胸
  ['barbell-bench-press', '槓鈴臥推', 'Barbell Bench Press', '胸', '水平推', '槓鈴', 120, 8],
  ['dumbbell-bench-press', '啞鈴臥推', 'Dumbbell Bench Press', '胸', '水平推', '啞鈴', 90, 10],
  ['smith-bench-press', '史密斯臥推', 'Smith Machine Bench Press', '胸', '水平推', '史密斯', 90, 10],
  ['floor-press', '地板臥推', 'Floor Press', '胸', '水平推', '槓鈴', 90, 8],
  ['incline-barbell-press', '上斜槓鈴臥推', 'Incline Barbell Press', '胸', '上斜推', '槓鈴', 120, 8],
  ['incline-machine-press', '上斜器械推胸', 'Incline Machine Chest Press', '胸', '上斜推', '器械', 90, 10],
  ['smith-incline-press', '史密斯上斜臥推', 'Smith Incline Press', '胸', '上斜推', '史密斯', 90, 10],
  ['decline-dumbbell-press', '下斜啞鈴臥推', 'Decline Dumbbell Press', '胸', '下斜推', '啞鈴', 90, 10],
  ['decline-machine-press', '下斜器械推胸', 'Decline Machine Chest Press', '胸', '下斜推', '器械', 90, 10],
  ['dumbbell-fly', '啞鈴飛鳥', 'Dumbbell Fly', '胸', '夾胸', '啞鈴', 60, 12],
  ['cable-fly', '滑輪飛鳥', 'Cable Fly', '胸', '夾胸', '滑輪', 60, 12],
  ['push-up', '伏地挺身', 'Push-Up', '胸', '水平推', '自體重', 60, 15],
  ['chest-dip', '雙槓撐體（胸向）', 'Chest Dip', '胸', '下斜推', '自體重', 90, 10],
  // 背
  ['pull-up', '引體向上', 'Pull-Up', '背', '垂直拉', '自體重', 120, 8],
  ['assisted-pull-up', '輔助引體向上', 'Assisted Pull-Up', '背', '垂直拉', '器械', 90, 10],
  ['lat-pulldown-close-grip', '窄握滑輪下拉', 'Close-Grip Lat Pulldown', '背', '垂直拉', '滑輪', 90, 10],
  ['single-arm-lat-pulldown', '單臂滑輪下拉', 'Single-Arm Lat Pulldown', '背', '垂直拉', '滑輪', 60, 12],
  ['machine-lat-pulldown', '器械高位下拉', 'Machine Lat Pulldown', '背', '垂直拉', '器械', 90, 10],
  ['barbell-row', '槓鈴划船', 'Barbell Row', '背', '水平拉', '槓鈴', 120, 8],
  ['machine-seated-row', '器械坐姿划船', 'Machine Seated Row', '背', '水平拉', '器械', 90, 10],
  ['chest-supported-row', '胸靠器械划船', 'Chest-Supported Row', '背', '水平拉', '器械', 90, 10],
  ['landmine-row', '地雷管划船', 'Landmine Row', '背', '水平拉', '槓鈴', 90, 10],
  ['single-arm-cable-row', '滑輪單臂划船', 'Single-Arm Cable Row', '背', '水平拉', '滑輪', 60, 12],
  ['inverted-row', '反向划船', 'Inverted Row', '背', '水平拉', '自體重', 60, 12],
  ['deadlift', '傳統硬舉', 'Deadlift', '背', '髖鉸鏈', '槓鈴', 180, 5],
  ['rack-pull', '架上硬舉', 'Rack Pull', '背', '髖鉸鏈', '槓鈴', 150, 6],
  ['machine-back-extension', '器械下背伸展', 'Machine Back Extension', '背', '髖鉸鏈', '器械', 60, 12],
  // 肩
  ['barbell-overhead-press', '槓鈴肩推', 'Barbell Overhead Press', '肩', '推舉', '槓鈴', 120, 8],
  ['machine-shoulder-press', '器械肩推', 'Machine Shoulder Press', '肩', '推舉', '器械', 90, 10],
  ['smith-shoulder-press', '史密斯肩推', 'Smith Shoulder Press', '肩', '推舉', '史密斯', 90, 10],
  ['landmine-press', '地雷管推舉', 'Landmine Press', '肩', '推舉', '槓鈴', 60, 10],
  ['arnold-press', '阿諾推舉', 'Arnold Press', '肩', '推舉', '啞鈴', 60, 10],
  ['machine-lateral-raise', '器械側平舉', 'Machine Lateral Raise', '肩', '側束', '器械', 60, 12],
  ['reverse-pec-deck', '反向蝴蝶機', 'Reverse Pec Deck', '肩', '後束', '器械', 60, 12],
  ['cable-rear-delt-fly', '滑輪後束飛鳥', 'Cable Rear Delt Fly', '肩', '後束', '滑輪', 60, 12],
  ['barbell-shrug', '槓鈴聳肩', 'Barbell Shrug', '肩', '斜方', '槓鈴', 60, 12],
  ['dumbbell-shrug', '啞鈴聳肩', 'Dumbbell Shrug', '肩', '斜方', '啞鈴', 60, 12],
  ['farmer-carry', '農夫走路', 'Farmer Carry', '肩', '斜方', '啞鈴', 90, 1],
  // 二頭
  ['barbell-curl', '槓鈴彎舉', 'Barbell Curl', '二頭', '彎舉', '槓鈴', 60, 10],
  ['dumbbell-alternating-curl', '啞鈴交替彎舉', 'Dumbbell Alternating Curl', '二頭', '彎舉', '啞鈴', 60, 12],
  ['ez-bar-preacher-curl', '牧師椅 EZ 槓彎舉', 'EZ-Bar Preacher Curl', '二頭', '彎舉', 'EZ 槓', 60, 10],
  ['cable-curl', '滑輪彎舉', 'Cable Curl', '二頭', '彎舉', '滑輪', 60, 12],
  ['dumbbell-hammer-curl', '啞鈴錘式彎舉', 'Dumbbell Hammer Curl', '二頭', '錘式彎舉', '啞鈴', 60, 12],
  ['concentration-curl', '集中彎舉', 'Concentration Curl', '二頭', '彎舉', '啞鈴', 45, 12],
  ['spider-curl', '蜘蛛彎舉', 'Spider Curl', '二頭', '彎舉', '啞鈴', 60, 12],
  ['machine-curl', '器械彎舉', 'Machine Curl', '二頭', '彎舉', '器械', 60, 12],
  // 三頭
  ['cable-pushdown-bar', '滑輪直槓下壓', 'Cable Bar Pushdown', '三頭', '下壓', '滑輪', 60, 12],
  ['dumbbell-overhead-extension', '啞鈴過頭臂屈伸', 'Dumbbell Overhead Extension', '三頭', '過頭伸展', '啞鈴', 60, 12],
  ['close-grip-bench-press', '窄握臥推', 'Close-Grip Bench Press', '三頭', '推舉', '槓鈴', 90, 8],
  ['triceps-dip', '雙槓撐體（三頭向）', 'Triceps Dip', '三頭', '下壓', '自體重', 90, 10],
  ['machine-triceps-extension', '器械三頭伸展', 'Machine Triceps Extension', '三頭', '下壓', '器械', 60, 12],
  ['dumbbell-kickback', '俯身啞鈴臂屈伸', 'Dumbbell Kickback', '三頭', '下壓', '啞鈴', 45, 12],
  // 腿
  ['barbell-squat', '槓鈴深蹲', 'Barbell Squat', '腿', '股四頭', '槓鈴', 180, 6],
  ['smith-squat', '史密斯深蹲', 'Smith Squat', '腿', '股四頭', '史密斯', 120, 8],
  ['hack-squat', '哈克深蹲', 'Hack Squat', '腿', '股四頭', '器械', 120, 10],
  ['bulgarian-split-squat', '保加利亞分腿蹲', 'Bulgarian Split Squat', '腿', '股四頭', '啞鈴', 90, 10],
  ['dumbbell-split-squat', '啞鈴分腿蹲', 'Dumbbell Split Squat', '腿', '股四頭', '啞鈴', 60, 12],
  ['sissy-squat', '西西深蹲', 'Sissy Squat', '腿', '股四頭', '自體重', 60, 12],
  ['lying-leg-curl', '俯臥腿彎舉', 'Lying Leg Curl', '腿', '腿後', '器械', 60, 12],
  ['standing-leg-curl', '站姿單腿彎舉', 'Standing Leg Curl', '腿', '腿後', '器械', 60, 12],
  ['nordic-curl', '北歐腿彎舉', 'Nordic Curl', '腿', '腿後', '自體重', 90, 6],
  ['hip-thrust-machine', '臀推機', 'Hip Thrust Machine', '腿', '臀', '器械', 90, 10],
  ['barbell-hip-thrust', '槓鈴臀推', 'Barbell Hip Thrust', '腿', '臀', '槓鈴', 120, 8],
  ['smith-hip-thrust', '史密斯臀推', 'Smith Hip Thrust', '腿', '臀', '史密斯', 90, 10],
  ['cable-kickback', '滑輪後踢', 'Cable Kickback', '腿', '臀', '滑輪', 45, 12],
  ['hip-abduction-machine', '器械髖外展', 'Hip Abduction Machine', '腿', '臀', '器械', 60, 12],
  ['hip-adduction-machine', '器械髖內收', 'Hip Adduction Machine', '腿', '內收', '器械', 60, 12],
  ['step-up', '登階', 'Step-Up', '腿', '臀', '啞鈴', 60, 12],
  ['standing-calf-raise', '站姿提踵', 'Standing Calf Raise', '腿', '小腿', '器械', 45, 15],
  ['leg-press-calf-raise', '腿推機提踵', 'Leg Press Calf Raise', '腿', '小腿', '器械', 45, 15],
  ['dumbbell-calf-raise', '啞鈴提踵', 'Dumbbell Calf Raise', '腿', '小腿', '啞鈴', 45, 15],
  // 核心
  ['hanging-leg-raise', '懸垂舉腿', 'Hanging Leg Raise', '核心', '捲腹', '自體重', 60, 12],
  ['plank', '棒式', 'Plank', '核心', '抗伸展', '自體重', 60, 1],
  ['side-plank', '側棒式', 'Side Plank', '核心', '抗側屈', '自體重', 45, 1],
  ['cable-woodchopper', '滑輪伐木', 'Cable Woodchopper', '核心', '旋轉', '滑輪', 60, 12],
  ['torso-rotation-machine', '軀幹旋轉機', 'Torso Rotation Machine', '核心', '旋轉', '器械', 45, 12],
  // 徒手／居家補充（產生器器材收緊後補齊動作池）
  ['diamond-push-up', '鑽石伏地挺身', 'Diamond Push-Up', '三頭', '下壓', '自體重', 60, 12],
  ['pike-push-up', '派克伏地挺身', 'Pike Push-Up', '肩', '推舉', '自體重', 60, 10],
  ['superman', '超人式', 'Superman', '背', '髖鉸鏈', '自體重', 45, 12],
  ['bodyweight-squat', '徒手深蹲', 'Bodyweight Squat', '腿', '股四頭', '自體重', 45, 15],
  ['reverse-lunge', '後跨步蹲', 'Reverse Lunge', '腿', '股四頭', '自體重', 60, 12],
  ['wall-sit', '靠牆深蹲', 'Wall Sit', '腿', '股四頭', '自體重', 45, 1],
  ['glute-bridge', '臀橋', 'Glute Bridge', '腿', '臀', '自體重', 45, 15],
  ['bodyweight-calf-raise', '徒手提踵', 'Bodyweight Calf Raise', '腿', '小腿', '自體重', 45, 15],
  ['bird-dog', '鳥狗式', 'Bird Dog', '核心', '抗伸展', '自體重', 45, 10],
  ['goblet-squat', '高腳杯深蹲', 'Goblet Squat', '腿', '股四頭', '啞鈴', 90, 10],
  ['dumbbell-romanian-deadlift', '啞鈴羅馬尼亞硬舉', 'Dumbbell Romanian Deadlift', '腿', '腿後', '啞鈴', 90, 10],
  ['dumbbell-hip-thrust', '啞鈴臀推', 'Dumbbell Hip Thrust', '腿', '臀', '啞鈴', 90, 12],
  ['trap-bar-deadlift', '六角槓硬舉', 'Trap Bar Deadlift', '腿', '髖鉸鏈', '槓鈴', 150, 6],
  ['marching-in-place', '原地踏步', 'Marching in Place', '功能性', '有氧', '自體重', 60, 1],
  ['jumping-jack', '開合跳', 'Jumping Jack', '功能性', '有氧', '自體重', 60, 1],
  ['incline-push-up', '上斜伏地挺身', 'Incline Push-Up', '胸', '水平推', '自體重', 45, 15],
  ['decline-push-up', '下斜伏地挺身', 'Decline Push-Up', '胸', '上斜推', '自體重', 60, 12],
  ['wide-push-up', '寬距伏地挺身', 'Wide Push-Up', '胸', '水平推', '自體重', 60, 12],
  ['archer-push-up', '弓箭手伏地挺身', 'Archer Push-Up', '胸', '水平推', '自體重', 60, 10],
  ['prone-y-raise', '俯臥 Y 字舉', 'Prone Y Raise', '肩', '後束', '自體重', 45, 12],
  ['prone-t-raise', '俯臥 T 字舉', 'Prone T Raise', '肩', '後束', '自體重', 45, 12],
  ['wall-angel', '靠牆天使', 'Wall Angel', '肩', '後束', '自體重', 45, 12],
  ['single-leg-glute-bridge', '單腿臀橋', 'Single-Leg Glute Bridge', '腿', '臀', '自體重', 45, 12],
  ['donkey-kick', '跪姿後踢', 'Donkey Kick', '腿', '臀', '自體重', 45, 15],
  ['side-lying-abduction', '側臥髖外展', 'Side-Lying Abduction', '腿', '臀', '自體重', 45, 15],
  ['mountain-climber', '登山者', 'Mountain Climber', '核心', '捲腹', '自體重', 45, 20],
  ['hollow-hold', '空心支撐', 'Hollow Hold', '核心', '抗伸展', '自體重', 45, 1],
  ['towel-row', '毛巾划船', 'Towel Row', '背', '水平拉', '自體重', 60, 12],
  ['doorframe-row', '門框划船', 'Doorframe Row', '背', '水平拉', '自體重', 60, 12],
  ['prone-snow-angel', '俯臥雪天使', 'Prone Snow Angel', '背', '垂直拉', '自體重', 45, 12],
  ['towel-curl', '毛巾彎舉', 'Towel Curl', '二頭', '彎舉', '自體重', 45, 12],
  ['self-resisted-curl', '自抗阻彎舉', 'Self-Resisted Curl', '二頭', '彎舉', '自體重', 45, 12],
  // 功能性
  ['sled-push', '雪橇推拉', 'Sled Push', '功能性', '推拉', '雪橇', 90, 1],
  ['battle-rope', '戰繩', 'Battle Rope', '功能性', '爆發', '戰繩', 60, 1],
  ['kettlebell-swing', '壺鈴擺盪', 'Kettlebell Swing', '功能性', '髖鉸鏈', '壺鈴', 90, 15],
  ['medicine-ball-slam', '藥球砸地', 'Medicine Ball Slam', '功能性', '爆發', '藥球', 60, 12],
  ['box-jump', '跳箱', 'Box Jump', '功能性', '爆發', '跳箱', 90, 8],
  ['rowing-machine', '划船機', 'Rowing Machine', '功能性', '有氧', '器械', 60, 1],
  ['assault-bike', '風扇車', 'Assault Bike', '功能性', '有氧', '器械', 60, 1],
  ['stair-climber', '登階機', 'Stair Climber', '功能性', '有氧', '器械', 60, 1],
];

/**
 * 新增動作補齊流程（固化規則，2026-12-30）：
 * 1. 先查別名／既有動作：同義名稱（如「腿部伸展機」＝坐姿腿屈伸）
 *    直接回傳既有完整動作，不建立重複的 custom 條目。
 * 2. 真正的新動作：依名稱關鍵字推斷器材／模式，補齊
 *    nameEn、pattern、equipment、restSeconds、defaultReps、weightMode，
 *    缺欄位由 validateExerciseEntry 擋下，不允許半成品進動作庫。
 * 3. 本機舊 custom 條目讀取時自動修復缺欄位（loadCustomExercises）。
 */
export const EXERCISE_ALIASES: Record<string, string> = {
  '腿部伸展機': 'seated-leg-extension',
  '腿伸展機': 'seated-leg-extension',
  '坐姿腿伸展': 'seated-leg-extension',
  '腿部彎舉機': 'seated-leg-curl',
  '腿彎舉機': 'seated-leg-curl',
  '坐姿腿彎舉機': 'seated-leg-curl',
  '軀幹旋轉機': 'torso-rotation-machine',
  '軀幹轉體機': 'torso-rotation-machine',
};

export const normalizeExerciseName = (name: string): string =>
  name.trim().replace(/[\s　]/g, '').toLowerCase();

/** 依名稱（或別名）找既有動作；找不到回 null。 */
export function findExerciseByName(
  library: LibraryExercise[], name: string,
): LibraryExercise | null {
  const key = normalizeExerciseName(name);
  const aliasSlug = EXERCISE_ALIASES[name.trim()] ?? EXERCISE_ALIASES[key];
  if (aliasSlug) {
    const hit = library.find((e) => e.slug === aliasSlug);
    if (hit) return hit;
  }
  return library.find((e) => normalizeExerciseName(e.nameZh) === key
    || normalizeExerciseName(e.nameEn) === key) ?? null;
}

/** 動作完整性檢查：回傳缺漏欄位清單，空陣列＝完整。 */
export function validateExerciseEntry(e: Partial<LibraryExercise>): string[] {
  const missing: string[] = [];
  if (!e.slug?.trim()) missing.push('slug');
  if (!e.nameZh?.trim()) missing.push('nameZh');
  if (!e.nameEn?.trim()) missing.push('nameEn');
  if (!e.muscle || !(MUSCLE_GROUPS as readonly string[]).includes(e.muscle)) missing.push('muscle');
  if (!e.pattern?.trim() || e.pattern === '自建動作') missing.push('pattern');
  if (!e.equipment?.trim()) missing.push('equipment');
  if (!e.restSeconds || e.restSeconds <= 0) missing.push('restSeconds');
  if (!e.defaultReps || e.defaultReps <= 0) missing.push('defaultReps');
  if (!e.weightMode) missing.push('weightMode');
  return missing;
}

const EQUIPMENT_HINTS: [RegExp, string, string][] = [
  [/啞鈴/, '啞鈴', '自由重量'], [/槓鈴|槓/, '槓鈴', '自由重量'],
  [/滑輪|纜繩|繩索/, '滑輪', '滑輪'], [/史密斯/, '史密斯', '器械'],
  [/壺鈴/, '壺鈴', '自由重量'], [/機|器械/, '器械', '器械'],
];

/** 補齊自建動作全部欄位（不寫入儲存，供 add 與修復共用）。 */
export function completeCustomExercise(
  nameZh: string, muscle: MuscleGroup, equipment?: string,
): LibraryExercise {
  const name = nameZh.trim();
  const hint = EQUIPMENT_HINTS.find(([re]) => re.test(name));
  const equip = equipment?.trim() || hint?.[1] || '器械';
  const entry: LibraryExercise = {
    slug: `custom-${Date.now().toString(36)}`,
    nameZh: name,
    nameEn: name,
    muscle,
    pattern: equip === '器械' || equip === '滑輪' ? 'Isolation' : '自由重量',
    equipment: equip,
    restSeconds: 90,
    defaultReps: 10,
    weightMode: 'external',
    template: null,
  };
  const missing = validateExerciseEntry(entry);
  if (missing.length) throw new Error(`自建動作缺欄位：${missing.join('、')}`);
  return entry;
}

export function buildLibrary(seedExercises: TemplateExercise[]): LibraryExercise[] {
  const out: LibraryExercise[] = [];
  const seen = new Set<string>();
  for (const e of seedExercises) {
    if (seen.has(e.exerciseSlug)) continue;
    seen.add(e.exerciseSlug);
    const meta = EXISTING_META[e.exerciseSlug];
    out.push({
      slug: e.exerciseSlug,
      nameZh: e.nameZh,
      nameEn: e.nameEn,
      muscle: meta?.[0] ?? '功能性',
      pattern: meta?.[1] ?? e.category,
      equipment: meta?.[2] ?? '',
      restSeconds: e.restSeconds,
      defaultReps: e.sets[0]?.targetReps ?? 10,
      weightMode: weightModeForSlug(e.exerciseSlug),
      template: e,
    });
  }
  for (const [slug, nameZh, nameEn, muscle, pattern, equipment, restSeconds, defaultReps] of NEW_EXERCISES) {
    if (seen.has(slug)) continue;
    seen.add(slug);
    out.push({
      slug, nameZh, nameEn, muscle, pattern, equipment,
      restSeconds, defaultReps, weightMode: weightModeForSlug(slug), template: null,
    });
  }
  return out;
}

/** 相似肌群推薦：同肌群同模式優先，其次同肌群其他模式。 */
export function similarExercises(
  library: LibraryExercise[],
  currentSlug: string,
): LibraryExercise[] {
  const current = library.find((e) => e.slug === currentSlug);
  if (!current) return [];
  const samePattern = library.filter(
    (e) => e.slug !== currentSlug && e.muscle === current.muscle && e.pattern === current.pattern,
  );
  const sameMuscle = library.filter(
    (e) => e.slug !== currentSlug && e.muscle === current.muscle && e.pattern !== current.pattern,
  );
  return [...samePattern, ...sameMuscle];
}

/** 把動作庫項目轉成可放進課表 plan 的 TemplateExercise（組數沿用被換動作）。 */
export function toTemplateExercise(
  entry: LibraryExercise,
  setCount: number,
): TemplateExercise {
  if (entry.template) {
    const base = JSON.parse(JSON.stringify(entry.template)) as TemplateExercise;
    while (base.sets.length < setCount) {
      base.sets.push({ ...base.sets[base.sets.length - 1] });
    }
    base.sets = base.sets.slice(0, setCount);
    return base;
  }
  return {
    exerciseSlug: entry.slug,
    nameEn: entry.nameEn,
    nameZh: entry.nameZh,
    category: entry.pattern,
    notesZh: `${entry.nameZh}｜${entry.muscle}｜${entry.pattern}｜${entry.equipment}`,
    tempo: '',
    restSeconds: entry.restSeconds,
    supersetGroup: null,
    sortOrder: 0,
    sets: Array.from({ length: setCount }, () => ({
      targetReps: entry.defaultReps,
      targetWeightKg: null,
      targetWeightLeftKg: null,
      targetWeightRightKg: null,
      targetDurationSec: null,
    })),
  };
}

/** 使用者自建動作：本機儲存，換動作清單一併顯示；登入時另同步雲端 exercises。 */
const CUSTOM_KEY = 'ft2_custom_exercises';

export function loadCustomExercises(): LibraryExercise[] {
  try {
    const raw = localStorage.getItem(CUSTOM_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LibraryExercise[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((e) => e && typeof e.slug === 'string' && typeof e.nameZh === 'string'
        && (MUSCLE_GROUPS as readonly string[]).includes(e.muscle))
      .map((e) => {
        // 舊版半成品自動補齊：pattern/equipment/nameEn 缺漏時依名稱推斷
        if (!validateExerciseEntry(e).length) return e;
        const completed = completeCustomExercise(e.nameZh, e.muscle, e.equipment || undefined);
        return {
          ...completed, slug: e.slug,
          nameEn: e.nameEn?.trim() || completed.nameEn,
          restSeconds: e.restSeconds > 0 ? e.restSeconds : completed.restSeconds,
          defaultReps: e.defaultReps > 0 ? e.defaultReps : completed.defaultReps,
        };
      });
  } catch {
    return [];
  }
}

export function addCustomExercise(
  nameZh: string, muscle: MuscleGroup, equipment?: string,
  library: LibraryExercise[] = [],
): LibraryExercise {
  // 別名／既有動作直接回傳完整條目，不建立重複 custom
  const existing = findExerciseByName(library, nameZh)
    ?? loadCustomExercises().find(
      (e) => normalizeExerciseName(e.nameZh) === normalizeExerciseName(nameZh));
  if (existing) return existing;
  const entry = completeCustomExercise(nameZh, muscle, equipment);
  const next = [...loadCustomExercises(), entry];
  localStorage.setItem(CUSTOM_KEY, JSON.stringify(next));
  return entry;
}
