import { generateSchedule, scheduleKey } from './logic';
import type { TrainingDay } from './profile';
import type { ScheduledSession } from './types';

/**
 * 排程編輯邏輯（純函式，可單元測試）：
 * - 每週訓練日編輯：課表依現有 trainingDays 順序輪替對應到新星期。
 * - 重產：清未來未完成排程，依新設定產生未來 4 週；
 *   過去、已完成與進行中（protectedIds）排程不動。
 * - 單次移動／跳過：只改該筆，不影響其他週的週期排程。
 *   移動會記錄 movedFrom，避免自動產生把原日期的排程補回來；
 *   跳過以 status='skipped' 保留紀錄（不刪除），可恢復。
 */

/** 依現有課表順序輪替，把課表對應到選定的星期（星期由週一到週日排序）。 */
export function trainingDaysForWeekdays(
  existing: TrainingDay[],
  weekdays: number[],
): TrainingDay[] {
  if (!existing.length || !weekdays.length) return [];
  // 週一到週日排序（週日排最後），與課表順序對應較直觀
  const sorted = [...new Set(weekdays)].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  return sorted.map((weekday, i) => {
    const source = existing[i % existing.length];
    return {
      weekday,
      templateSlug: source.templateSlug,
      // 選修只保留在原本就是選修的課表上，且不重複標記輪替回來的課表
      optional: source.optional && i < existing.length,
    };
  });
}

export interface DayAssignment {
  templateSlug: string;
  optional: boolean;
}

/**
 * 依使用者逐日指定的課表對應組裝訓練日（星期由週一到週日排序）。
 * 同一份課表可排在多天；未指定對應的星期以現有課表順序輪替補上。
 */
export function buildTrainingDays(
  weekdays: number[],
  assignments: Record<number, DayAssignment | undefined>,
  fallback: TrainingDay[],
): TrainingDay[] {
  const sorted = [...new Set(weekdays)].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  const rotated = new Map(
    trainingDaysForWeekdays(fallback, sorted).map((d) => [d.weekday, d]),
  );
  return sorted.flatMap((weekday) => {
    const assigned = assignments[weekday];
    if (assigned?.templateSlug) {
      return [{ weekday, templateSlug: assigned.templateSlug, optional: assigned.optional }];
    }
    const suggestion = rotated.get(weekday);
    return suggestion ? [suggestion] : [];
  });
}

/**
 * 自動產生排程時要排除的 key：現有排程本身，加上單次移動的原日期，
 * 避免移動後原日期又被補產生一筆。
 */
export function scheduleExclusionKeys(schedule: ScheduledSession[]): Set<string> {
  const keys = new Set<string>();
  for (const s of schedule) {
    keys.add(scheduleKey(s));
    for (const from of s.movedFrom ?? []) {
      keys.add(`${from.slice(0, 10)}|${s.templateSlug}`);
    }
  }
  return keys;
}

function localDateStr(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export interface RebuildResult {
  schedule: ScheduledSession[];
  /** 被清除的未來未完成排程 id（雲端同步刪除用） */
  removedIds: string[];
  added: ScheduledSession[];
}

/**
 * 依新訓練日／時間重產未來 4 週排程。
 * 保留：過去排程、已完成排程、protectedIds（進行中訓練連結的排程）。
 * 清除：今天起未完成（planned／skipped／postponed）的排程，含單次移動與跳過的例外。
 */
export function rebuildFutureSchedule(
  existing: ScheduledSession[],
  trainingDays: TrainingDay[],
  trainingTime: string,
  today: Date = new Date(),
  protectedIds: Set<string> = new Set(),
): RebuildResult {
  const todayStr = localDateStr(today);
  const kept = existing.filter(
    (s) =>
      s.scheduledFor.slice(0, 10) < todayStr
      || s.status === 'completed'
      || protectedIds.has(s.id),
  );
  const keptIds = new Set(kept.map((s) => s.id));
  const removedIds = existing.filter((s) => !keptIds.has(s.id)).map((s) => s.id);
  const weeklyPlan: Record<number, { templateSlug: string; optional: boolean }> = {};
  for (const day of trainingDays) {
    weeklyPlan[day.weekday] = { templateSlug: day.templateSlug, optional: day.optional };
  }
  const added = generateSchedule(
    today, 4, scheduleExclusionKeys(kept), weeklyPlan, trainingTime,
  );
  const schedule = [...kept, ...added]
    .sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor));
  return { schedule, removedIds, added };
}

/**
 * 單次移動：改該筆日期時間，記錄原日期至 movedFrom（累積），
 * 其他排程完全不動。newScheduledFor 為本機 ISO（YYYY-MM-DDTHH:MM:00）。
 */
export function moveScheduledSession(
  schedule: ScheduledSession[],
  id: string,
  newScheduledFor: string,
): ScheduledSession[] {
  return schedule
    .map((s) => {
      if (s.id !== id || s.status === 'completed') return s;
      const movedFrom = [...new Set([...(s.movedFrom ?? []), s.scheduledFor])];
      return { ...s, scheduledFor: newScheduledFor, status: 'planned' as const, movedFrom };
    })
    .sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor));
}

/** 單次跳過：標記 skipped 保留紀錄，不刪除；已完成不動。 */
export function skipScheduledSession(
  schedule: ScheduledSession[],
  id: string,
): ScheduledSession[] {
  return schedule.map((s) =>
    s.id === id && s.status === 'planned' ? { ...s, status: 'skipped' as const } : s);
}

/** 恢復已跳過的排程為待練。 */
export function restoreScheduledSession(
  schedule: ScheduledSession[],
  id: string,
): ScheduledSession[] {
  return schedule.map((s) =>
    s.id === id && s.status === 'skipped' ? { ...s, status: 'planned' as const } : s);
}
