import type { PlannedSet, ScheduledSession, SetRecord, SyncOp, TemplateExercise, WorkoutSession } from './types';
import { effectiveLoadKg } from './library';
import { loadBodyWeightKg } from './profile';

/** 4+1 制：週一胸、週二背、週四腿、週五肩手、週六 Weak Points 選修；週三、週日休。 */
export const WEEKLY_PLAN: Record<number, { templateSlug: string; optional: boolean }> = {
  1: { templateSlug: 'chest-biceps', optional: false },
  2: { templateSlug: 'back-triceps', optional: false },
  4: { templateSlug: 'legs-knee-safe', optional: false },
  5: { templateSlug: 'shoulders-arms', optional: false },
  6: { templateSlug: 'weak-points', optional: true },
};

function toLocalISODate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * 產生未來 weeks 週排程（均 19:00）。existingKeys 為已存在排程的
 * `${date}|${templateSlug}`，避免重複產生；回傳僅新增項目。
 */
export function generateSchedule(
  from: Date,
  weeks: number,
  existingKeys: Set<string> = new Set(),
  weeklyPlan: Record<number, { templateSlug: string; optional: boolean }> = WEEKLY_PLAN,
  trainingTime = '19:00',
): ScheduledSession[] {
  const out: ScheduledSession[] = [];
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const plan = weeklyPlan[d.getDay()];
    if (!plan) continue;
    const date = toLocalISODate(d);
    const key = `${date}|${plan.templateSlug}`;
    if (existingKeys.has(key)) continue;
    out.push({
      id: `sched-${date}-${plan.templateSlug}`,
      templateSlug: plan.templateSlug,
      scheduledFor: `${date}T${trainingTime}:00`,
      optional: plan.optional,
      status: 'planned',
    });
  }
  return out;
}

export function scheduleKey(s: ScheduledSession): string {
  return `${s.scheduledFor.slice(0, 10)}|${s.templateSlug}`;
}

/** 同步佇列：同一 session 只保留最新一筆 payload（本機為準覆蓋）。 */
export function enqueueSyncOp(queue: SyncOp[], op: SyncOp): SyncOp[] {
  return [...queue.filter((q) => q.sessionId !== op.sessionId), op];
}

export function removeSyncOp(queue: SyncOp[], opId: string): SyncOp[] {
  return queue.filter((q) => q.id !== opId);
}

export function markSyncAttempt(queue: SyncOp[], opId: string): SyncOp[] {
  return queue.map((q) => (q.id === opId ? { ...q, attempts: q.attempts + 1 } : q));
}


/** 場次日期基準：第一組完成時間（隔日續用未完成場次時 startedAt 為前一日，不可用）。 */
export function sessionDate(s: WorkoutSession): Date {
  const first = s.sets.length
    ? Math.min(...s.sets.map((x) => new Date(x.completedAt).getTime()))
    : NaN;
  return Number.isFinite(first) ? new Date(first) : new Date(s.startedAt);
}

export function sessionDateStr(s: WorkoutSession): string {
  return toLocalISODate(sessionDate(s));
}

/** 有效重量：左右單手優先加總，否則總重量。 */
export function effectiveWeightKg(s: SetRecord): number {
  if (s.weightLeftKg != null || s.weightRightKg != null) {
    return Math.round(((s.weightLeftKg ?? 0) + (s.weightRightKg ?? 0)) * 10) / 10;
  }
  // 輔助引體：實際負荷＝體重－輔助重量；自體重動作：體重＋額外負重
  return effectiveLoadKg(s.exerciseSlug, s.weightKg, loadBodyWeightKg());
}

export function setVolumeKg(s: SetRecord): number {
  return Math.round(effectiveWeightKg(s) * (s.reps ?? 0) * 10) / 10;
}

/** Epley 推估 1RM；暖身與遞減組不計入 PR。 */
export function estimated1RM(s: SetRecord): number {
  if (s.setType === 'warmup' || s.setType === 'drop') return 0;
  const w = effectiveWeightKg(s);
  const reps = s.reps ?? 0;
  if (w <= 0 || reps <= 0) return 0;
  return reps === 1 ? w : w * (1 + reps / 30);
}

export interface ExercisePR {
  exerciseSlug: string;
  nameZh: string;
  maxWeightKg: number;
  best1RM: number;
  bestSet: SetRecord | null;
  date: string | null;
}

export function computePRs(sessions: WorkoutSession[]): ExercisePR[] {
  const map = new Map<string, ExercisePR>();
  for (const session of sessions) {
    if (session.status !== 'completed') continue;
    for (const s of session.sets) {
      const e1 = estimated1RM(s);
      if (e1 <= 0) continue;
      const cur = map.get(s.exerciseSlug);
      if (!cur || e1 > cur.best1RM) {
        map.set(s.exerciseSlug, {
          exerciseSlug: s.exerciseSlug,
          nameZh: s.exerciseNameZh,
          maxWeightKg: Math.max(cur?.maxWeightKg ?? 0, effectiveWeightKg(s)),
          best1RM: e1,
          bestSet: s,
          date: sessionDateStr(session),
        });
      } else if (effectiveWeightKg(s) > cur.maxWeightKg) {
        cur.maxWeightKg = effectiveWeightKg(s);
      }
    }
  }
  return [...map.values()].sort((a, b) => b.best1RM - a.best1RM);
}

export interface WeeklyStat {
  weekStart: string; // 週一日期
  sessions: number;
  sets: number;
  volumeKg: number;
}

export function weeklyStats(sessions: WorkoutSession[]): WeeklyStat[] {
  const map = new Map<string, WeeklyStat>();
  for (const session of sessions) {
    if (session.status !== 'completed') continue;
    const d = sessionDate(session);
    const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const offset = (monday.getDay() + 6) % 7;
    monday.setDate(monday.getDate() - offset);
    const key = toLocalISODate(monday);
    const cur = map.get(key) ?? { weekStart: key, sessions: 0, sets: 0, volumeKg: 0 };
    cur.sessions += 1;
    cur.sets += session.sets.length;
    cur.volumeKg += session.sets.reduce((sum, s) => sum + setVolumeKg(s), 0);
    map.set(key, cur);
  }
  return [...map.values()].sort((a, b) => a.weekStart.localeCompare(b.weekStart));
}

/** 某動作最近一次完成訓練的各組紀錄（自動帶入上次重量用）。 */
export function lastSetsForExercise(
  sessions: WorkoutSession[],
  exerciseSlug: string,
  excludeSessionId?: string,
): SetRecord[] {
  const sorted = [...sessions]
    .filter((s) => s.status === 'completed' && s.id !== excludeSessionId)
    .sort((a, b) => sessionDate(b).getTime() - sessionDate(a).getTime());
  for (const session of sorted) {
    const sets = session.sets.filter((s) => s.exerciseSlug === exerciseSlug);
    if (sets.length) return [...sets].sort((a, b) => a.setIndex - b.setIndex);
  }
  return [];
}

/** 把一組實際紀錄寫成計畫組的預填值（重量／次數）。 */
export function plannedFromRecord(base: PlannedSet, r: SetRecord): PlannedSet {
  return {
    ...base,
    targetReps: r.reps ?? base.targetReps,
    targetWeightKg: r.weightKg ?? base.targetWeightKg,
    targetWeightLeftKg: r.weightLeftKg ?? base.targetWeightLeftKg,
    targetWeightRightKg: r.weightRightKg ?? base.targetWeightRightKg,
  };
}

/**
 * 打勾完成一組後，把該組重量與次數套入同動作後續所有未完成組的空格。
 * 已完成的組（index <= fromSetIndex）不動；回傳新 plan，不修改原陣列。
 */
export function propagateSetToRemaining(
  plan: TemplateExercise[],
  exerciseIndex: number,
  fromSetIndex: number,
  record: SetRecord,
  doneSetIndexes: Set<number> = new Set(),
): TemplateExercise[] {
  const from = plan[exerciseIndex]?.sets[fromSetIndex];
  return plan.map((e, i) => (i !== exerciseIndex ? e : {
    ...e,
    sets: e.sets.map((s, j) => {
      if (j <= fromSetIndex || doneSetIndexes.has(j)) return s;
      // 金字塔／遞減等逐組不同目標不覆蓋；目標相同或空白才套入實際值
      const sameTarget = from != null
        && s.targetWeightKg === from.targetWeightKg
        && s.targetWeightLeftKg === from.targetWeightLeftKg
        && s.targetWeightRightKg === from.targetWeightRightKg;
      return sameTarget ? plannedFromRecord(s, record) : s;
    }),
  }));
}

/**
 * 開始訓練時，把每個動作上次同組序的紀錄預填進計畫空格；
 * 上次組數較少時，超出部分沿用上次最後一組。無上次紀錄維持模板目標。
 */
export function prefillPlanFromHistory(
  plan: TemplateExercise[],
  sessions: WorkoutSession[],
): TemplateExercise[] {
  return plan.map((e) => {
    const last = lastSetsForExercise(sessions, e.exerciseSlug);
    if (!last.length) return e;
    return {
      ...e,
      sets: e.sets.map((s, j) => plannedFromRecord(s, last[j] ?? last[last.length - 1])),
    };
  });
}

export function sessionDurationMin(s: WorkoutSession): number {
  if (!s.endedAt) return 0;
  return Math.max(0, Math.round(
    (new Date(s.endedAt).getTime() - sessionDate(s).getTime()) / 60000));
}

/** 同步至核心運算運動分頁的彙總列（Muse 端依此寫入 Sheets）。 */
export function summaryRow(s: WorkoutSession): {
  date: string;
  content: string;
  met: number;
  hours: number;
  sourceId: string;
} {
  return {
    date: sessionDateStr(s),
    content: `${s.title} ${s.titleZh}(${s.sets.length}組)`,
    met: 5.0,
    hours: Math.round((sessionDurationMin(s) / 60) * 100) / 100,
    sourceId: `FitTracker:${s.id}`,
  };
}

/** 無新增紀錄達 30 分鐘視為訓練結束，結束時間回推為最後一筆紀錄後 5 分鐘。 */
export const AUTO_FINISH_IDLE_MS = 30 * 60 * 1000;
export const AUTO_FINISH_TAIL_MS = 5 * 60 * 1000;

export function firstSetAt(s: WorkoutSession): number | null {
  if (!s.sets.length) return null;
  return Math.min(...s.sets.map((x) => new Date(x.completedAt).getTime()));
}

export function lastSetAt(s: WorkoutSession): number | null {
  if (!s.sets.length) return null;
  return Math.max(...s.sets.map((x) => new Date(x.completedAt).getTime()));
}

export function shouldAutoFinish(
  s: WorkoutSession,
  nowMs: number,
  idleMs: number = AUTO_FINISH_IDLE_MS,
): boolean {
  if (s.status !== 'active') return false;
  const last = lastSetAt(s);
  return last !== null && nowMs - last >= idleMs;
}

export function autoFinishEndedAt(s: WorkoutSession): string | null {
  const last = lastSetAt(s);
  return last === null ? null : new Date(last + AUTO_FINISH_TAIL_MS).toISOString();
}

/**
 * 累積時間（秒）：第一筆紀錄起算。
 * 已完成 → 至 endedAt；進行中 → 至現在，但閒置達 30 分鐘後封頂於最後一筆 +5 分鐘。
 */
export function sessionElapsedSec(
  s: WorkoutSession,
  nowMs: number,
  idleMs: number = AUTO_FINISH_IDLE_MS,
): number {
  const first = firstSetAt(s);
  if (first === null) return 0;
  let end: number;
  if (s.status === 'completed' && s.endedAt) {
    end = new Date(s.endedAt).getTime();
  } else if (shouldAutoFinish(s, nowMs, idleMs)) {
    end = (lastSetAt(s) ?? first) + AUTO_FINISH_TAIL_MS;
  } else {
    end = nowMs;
  }
  return Math.max(0, Math.floor((end - first) / 1000));
}
