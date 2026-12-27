import type { ScheduledSession, WorkoutSession } from './types';
import type { UserProfile } from './profile';

export interface ParsedBackup {
  sessions: WorkoutSession[];
  schedule?: ScheduledSession[];
  profile?: UserProfile;
  exportedAt?: string;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isNonEmptyString = (v: unknown): v is string =>
  typeof v === 'string' && v.length > 0;

/**
 * 解析並驗證備份檔（新格式與舊 guided 格式）。
 * 型別不符直接 throw，呼叫端不得寫入任何資料。
 */
export function parseBackup(data: unknown): ParsedBackup {
  if (!isRecord(data)) throw new Error('檔案格式不正確，缺少訓練紀錄。');

  let rawSessions: unknown = data.sessions;
  let rawSchedule: unknown = data.schedule;
  if (rawSessions === undefined && data.guided !== undefined) {
    if (!isRecord(data.guided)) throw new Error('檔案格式不正確，guided 欄位應為物件。');
    rawSessions = data.guided.sessions;
    rawSchedule = rawSchedule ?? data.guided.schedule;
  }

  if (!Array.isArray(rawSessions)) {
    throw new Error('檔案格式不正確，訓練紀錄應為陣列。');
  }
  if (rawSessions.length > 10000) throw new Error('檔案格式不正確，訓練紀錄筆數異常。');
  const seenIds = new Set<string>();
  for (const [i, s] of rawSessions.entries()) {
    if (!isRecord(s)) throw new Error(`檔案格式不正確，第 ${i + 1} 筆訓練紀錄應為物件。`);
    if (!isNonEmptyString(s.id)) throw new Error(`檔案格式不正確，第 ${i + 1} 筆訓練紀錄缺少 id。`);
    if (seenIds.has(s.id)) throw new Error(`檔案格式不正確，第 ${i + 1} 筆訓練紀錄 id 重複。`);
    seenIds.add(s.id);
    if (!isNonEmptyString(s.startedAt) || Number.isNaN(Date.parse(s.startedAt))) {
      throw new Error(`檔案格式不正確，第 ${i + 1} 筆訓練紀錄 startedAt 無效。`);
    }
    if (s.status !== undefined && s.status !== 'active' && s.status !== 'completed') {
      throw new Error(`檔案格式不正確，第 ${i + 1} 筆訓練紀錄 status 無效。`);
    }
    if (!Array.isArray(s.sets)) throw new Error(`檔案格式不正確，第 ${i + 1} 筆訓練紀錄的 sets 應為陣列。`);
    for (const [j, r] of s.sets.entries()) {
      if (!isRecord(r) || !isNonEmptyString(r.exerciseSlug)
        || typeof r.setIndex !== 'number'
        || !isNonEmptyString(r.completedAt) || Number.isNaN(Date.parse(r.completedAt))) {
        throw new Error(`檔案格式不正確，第 ${i + 1} 筆訓練紀錄第 ${j + 1} 組資料無效。`);
      }
      for (const k of ['weightKg', 'weightLeftKg', 'weightRightKg', 'reps', 'rpe'] as const) {
        if (r[k] != null && (typeof r[k] !== 'number' || !Number.isFinite(r[k] as number))) {
          throw new Error(`檔案格式不正確，第 ${i + 1} 筆訓練紀錄第 ${j + 1} 組 ${k} 無效。`);
        }
      }
    }
    if (s.plan !== undefined && !Array.isArray(s.plan)) {
      throw new Error(`檔案格式不正確，第 ${i + 1} 筆訓練紀錄 plan 應為陣列。`);
    }
  }

  let schedule: ScheduledSession[] | undefined;
  if (rawSchedule !== undefined) {
    if (!Array.isArray(rawSchedule)) throw new Error('檔案格式不正確，排程應為陣列。');
    for (const [i, s] of rawSchedule.entries()) {
      if (!isRecord(s)) throw new Error(`檔案格式不正確，第 ${i + 1} 筆排程應為物件。`);
      if (!isNonEmptyString(s.id) || !isNonEmptyString(s.templateSlug)
        || !isNonEmptyString(s.scheduledFor) || Number.isNaN(Date.parse(s.scheduledFor))) {
        throw new Error(`檔案格式不正確，第 ${i + 1} 筆排程缺少必要欄位或日期無效。`);
      }
      if (s.status !== undefined && !['planned', 'completed', 'skipped'].includes(s.status as string)) {
        throw new Error(`檔案格式不正確，第 ${i + 1} 筆排程 status 無效。`);
      }
      if (s.movedFrom !== undefined
        && (!Array.isArray(s.movedFrom) || s.movedFrom.some((x) => typeof x !== 'string'))) {
        throw new Error(`檔案格式不正確，第 ${i + 1} 筆排程 movedFrom 無效。`);
      }
    }
    schedule = rawSchedule as ScheduledSession[];
  }

  let profile: UserProfile | undefined;
  if (data.profile !== undefined) {
    if (!isRecord(data.profile)) throw new Error('檔案格式不正確，個人檔案應為物件。');
    if (data.profile.trainingDays !== undefined && !Array.isArray(data.profile.trainingDays)) {
      throw new Error('檔案格式不正確，個人檔案 trainingDays 應為陣列。');
    }
    profile = data.profile as unknown as UserProfile;
  }

  return {
    sessions: rawSessions as WorkoutSession[],
    schedule,
    profile,
    exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : undefined,
  };
}
