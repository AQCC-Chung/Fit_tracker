export type SetType = 'warmup' | 'normal' | 'failure' | 'drop';

export interface PlannedSet {
  targetReps: number | null;
  targetWeightKg: number | null;
  targetWeightLeftKg: number | null;
  targetWeightRightKg: number | null;
  targetDurationSec: number | null;
}

export interface TemplateExercise {
  exerciseSlug: string;
  nameEn: string;
  nameZh: string;
  category: string;
  notesZh: string;
  tempo: string;
  restSeconds: number;
  supersetGroup: string | null;
  sortOrder: number;
  sets: PlannedSet[];
}

export interface Template {
  slug: string;
  title: string;
  titleZh: string;
  movemateWorkoutId: string;
  exercises: TemplateExercise[];
}

export interface ScheduledSession {
  id: string;
  templateSlug: string;
  scheduledFor: string; // ISO local datetime
  optional: boolean;
  status: 'planned' | 'completed' | 'skipped' | 'postponed';
  /** 單次移動的原日期時間（累積）；自動產生排程時排除，避免原日期被補回來 */
  movedFrom?: string[];
}

export interface SetRecord {
  id: string;
  exerciseSlug: string;
  exerciseNameZh: string;
  exerciseNameEn: string;
  setIndex: number;
  weightKg: number | null;
  weightLeftKg: number | null;
  weightRightKg: number | null;
  reps: number | null;
  durationSec: number | null;
  rpe: number | null;
  setType: SetType;
  notes: string;
  completedAt: string;
}

export interface WorkoutSession {
  id: string;
  templateSlug: string;
  title: string;
  titleZh: string;
  scheduledId: string | null;
  startedAt: string;
  endedAt: string | null;
  status: 'active' | 'completed';
  sets: SetRecord[];
  /** 目前引導進度：動作索引與組索引，中斷續練用 */
  cursorExercise: number;
  cursorSet: number;
  /** 訓練中換動作／加組後的實際課表快照 */
  plan: TemplateExercise[];
  syncedAt: string | null;
}

export interface SyncOp {
  id: string;
  type: 'upsert_session';
  sessionId: string;
  payload: WorkoutSession;
  createdAt: string;
  attempts: number;
}
