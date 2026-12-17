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
  for (const [i, s] of rawSessions.entries()) {
    if (!isRecord(s)) throw new Error(`檔案格式不正確，第 ${i + 1} 筆訓練紀錄應為物件。`);
    if (!isNonEmptyString(s.id)) throw new Error(`檔案格式不正確，第 ${i + 1} 筆訓練紀錄缺少 id。`);
    if (!isNonEmptyString(s.startedAt)) throw new Error(`檔案格式不正確，第 ${i + 1} 筆訓練紀錄缺少 startedAt。`);
    if (!Array.isArray(s.sets)) throw new Error(`檔案格式不正確，第 ${i + 1} 筆訓練紀錄的 sets 應為陣列。`);
  }

  let schedule: ScheduledSession[] | undefined;
  if (rawSchedule !== undefined) {
    if (!Array.isArray(rawSchedule)) throw new Error('檔案格式不正確，排程應為陣列。');
    for (const [i, s] of rawSchedule.entries()) {
      if (!isRecord(s)) throw new Error(`檔案格式不正確，第 ${i + 1} 筆排程應為物件。`);
      if (!isNonEmptyString(s.id) || !isNonEmptyString(s.templateSlug) || !isNonEmptyString(s.scheduledFor)) {
        throw new Error(`檔案格式不正確，第 ${i + 1} 筆排程缺少必要欄位。`);
      }
    }
    schedule = rawSchedule as ScheduledSession[];
  }

  let profile: UserProfile | undefined;
  if (data.profile !== undefined) {
    if (!isRecord(data.profile)) throw new Error('檔案格式不正確，個人檔案應為物件。');
    profile = data.profile as unknown as UserProfile;
  }

  return {
    sessions: rawSessions as WorkoutSession[],
    schedule,
    profile,
    exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : undefined,
  };
}
