import type { ScheduledSession, SyncOp, WorkoutSession } from './types';
import { enqueueSyncOp, markSyncAttempt, removeSyncOp } from './logic';
import { getSupabase } from './supabaseClient';

/**
 * 本機優先儲存：localStorage 先行（規格第 8 段 IndexedDB 為目標，
 * MVP 先以 localStorage 實作相同語意：介面立即回應、背景同步佇列、
 * 同 session 本機為準；資料量為個人訓練紀錄，容量足夠）。
 * 鍵名與舊 FitTracker 區隔，舊資料不遷移、不刪除（規格第 9 段）。
 */
const KEYS = {
  sessions: 'ft2_sessions',
  schedule: 'ft2_schedule',
  queue: 'ft2_sync_queue',
} as const;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error('本機儲存失敗', e);
  }
}

// 型別損壞（非陣列）時回空陣列，避免下游 .filter throw 整頁掛掉
const readArray = <T,>(key: string): T[] => {
  const v = read<unknown>(key, []);
  return Array.isArray(v) ? (v as T[]) : [];
};
/** 同 id 去重，保留組數較多者（並行拉取競態曾把同一場複製多份進本機）。 */
export function dedupeSessions(sessions: WorkoutSession[]): WorkoutSession[] {
  const byId = new Map<string, WorkoutSession>();
  for (const s of sessions) {
    const prev = byId.get(s.id);
    if (!prev || (s.sets?.length ?? 0) >= (prev.sets?.length ?? 0)) byId.set(s.id, s);
  }
  return [...byId.values()];
}
export const loadSessions = (): WorkoutSession[] =>
  dedupeSessions(readArray<WorkoutSession>(KEYS.sessions).filter((s) => s && typeof s.id === 'string'));
export const saveSessions = (s: WorkoutSession[]): void =>
  write(KEYS.sessions, dedupeSessions(s));
export const loadSchedule = (): ScheduledSession[] => readArray(KEYS.schedule);
export const saveSchedule = (s: ScheduledSession[]): void => write(KEYS.schedule, s);
export const loadQueue = (): SyncOp[] => readArray(KEYS.queue);
export const saveQueue = (q: SyncOp[]): void => write(KEYS.queue, q);

/**
 * 從 Supabase 拉回遠端 sessions＋set_records，與本機合併：
 * 本機已有的 session 以本機為準（本機優先），遠端獨有的（如 MoveMate
 * 歷史匯入、其他裝置紀錄）補進本機顯示。未登入回傳 null。
 */
export async function pullRemoteSessions(
  local: WorkoutSession[],
): Promise<WorkoutSession[] | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data: remoteSessions, error } = await supabase
    .from('sessions')
    .select('*')
    .order('started_at', { ascending: true });
  if (error || !remoteSessions) return null;
  const localIds = new Set(local.map((s) => s.id));
  const missing = remoteSessions.filter((r) => !localIds.has(r.id));
  // 無遠端獨有紀錄回傳 null（不可回傳呼叫端傳入的舊 local 快照，
  // 否則呼叫端 setSessions(舊快照) 會覆蓋拉取期間剛完成的組）
  if (!missing.length) return null;
  const { data: remoteSets, error: setsError } = await supabase
    .from('set_records')
    .select('*')
    .in('session_id', missing.map((r) => r.id))
    .order('set_index', { ascending: true });
  if (setsError) return null;
  const added: WorkoutSession[] = missing.map((r) => ({
    id: r.id,
    templateSlug: r.template_slug,
    title: r.title,
    titleZh: r.title_zh,
    scheduledId: r.scheduled_id,
    startedAt: r.started_at,
    endedAt: r.ended_at,
    status: r.status,
    sets: (remoteSets ?? [])
      .filter((x) => x.session_id === r.id)
      .map((x) => ({
        id: x.id,
        exerciseSlug: x.exercise_slug,
        exerciseNameZh: x.exercise_name_zh,
        exerciseNameEn: x.exercise_name_en,
        setIndex: x.set_index,
        weightKg: x.weight_kg === null ? null : Number(x.weight_kg),
        weightLeftKg: x.weight_left_kg === null ? null : Number(x.weight_left_kg),
        weightRightKg: x.weight_right_kg === null ? null : Number(x.weight_right_kg),
        reps: x.reps,
        durationSec: x.duration_sec,
        rpe: x.rpe === null ? null : Number(x.rpe),
        setType: x.set_type,
        notes: x.notes ?? '',
        completedAt: x.completed_at,
      })),
    cursorExercise: r.cursor_exercise ?? 0,
    cursorSet: r.cursor_set ?? 0,
    plan: Array.isArray(r.plan_snapshot) ? r.plan_snapshot : [],
    syncedAt: r.updated_at ?? null,
  }));
  // 合併時重讀本機最新狀態：拉取期間（鎖屏回前景、token 刷新觸發）
  // 使用者可能剛完成一組，用傳入的舊快照合併會把該組與游標 revert，
  // 畫面看起來就是按完成沒反應、輸入重量被預填覆蓋。
  const fresh = loadSessions();
  const freshIds = new Set(fresh.map((s) => s.id));
  const toAdd = added.filter((s) => !freshIds.has(s.id));
  if (!toAdd.length) return null;
  const merged = [...fresh, ...toAdd]
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  saveSessions(merged);
  return merged;
}

export type ScheduleSyncResult = 'synced' | 'not-logged-in' | 'failed';

/**
 * 排程同步至 Supabase scheduled_sessions（僅使用者在排程編輯器操作時呼叫，
 * 開頁自動產生不觸發，避免未經操作就改動雲端資料）。
 * upsert 傳入的排程列，刪除 removedIds（重產時清除的未來未完成排程）。
 * 未登入回 'not-logged-in'，失敗回 'failed'，本機資料不受影響。
 */
export async function syncScheduleToSupabase(
  schedule: ScheduledSession[],
  removedIds: string[] = [],
): Promise<ScheduleSyncResult> {
  const supabase = getSupabase();
  if (!supabase) return 'not-logged-in';
  try {
    const { data: auth } = await supabase.auth.getUser();
    const user = auth.user;
    if (!user) return 'not-logged-in';
    // 先組列驗證日期（無效日期在此 throw，雲端尚未更動），
    // 再 upsert、最後才刪，避免部分失敗造成雲端已刪本機還在
    const rows = schedule.map((s) => {
      const when = new Date(s.scheduledFor);
      if (Number.isNaN(when.getTime())) throw new Error(`排程日期無效：${s.scheduledFor}`);
      return {
        id: s.id,
        user_id: user.id,
        template_slug: s.templateSlug,
        scheduled_for: when.toISOString(),
        optional: s.optional,
        status: s.status,
        updated_at: new Date().toISOString(),
      };
    });
    if (rows.length) {
      const { error } = await supabase.from('scheduled_sessions')
        .upsert(rows, { onConflict: 'user_id,id' });
      if (error) throw error;
    }
    if (removedIds.length) {
      const { error } = await supabase
        .from('scheduled_sessions')
        .delete()
        .eq('user_id', user.id)
        .in('id', removedIds);
      if (error) throw error;
    }
    return 'synced';
  } catch (e) {
    console.error('排程同步失敗，本機已套用', e);
    return 'failed';
  }
}

export function uuid(): string {
  return crypto.randomUUID();
}

export function queueSessionSync(session: WorkoutSession): SyncOp[] {
  const op: SyncOp = {
    id: uuid(),
    type: 'upsert_session',
    sessionId: session.id,
    payload: session,
    createdAt: new Date().toISOString(),
    attempts: 0,
  };
  const next = enqueueSyncOp(loadQueue(), op);
  saveQueue(next);
  return next;
}

/**
 * 背景同步：將佇列中的 session upsert 至 Supabase。
 * 未設定 Supabase 或未登入時直接回傳，佇列保留待之後補送。
 * 回傳成功同步的 session id 清單。
 */
let flushing = false;

export async function flushSyncQueue(): Promise<string[]> {
  // 互斥：並行 flush 會重送同一 op，且快照 saveQueue 會吞掉期間新入列的 op
  if (flushing) return [];
  flushing = true;
  try {
    return await flushSyncQueueInner();
  } finally {
    flushing = false;
  }
}

async function flushSyncQueueInner(): Promise<string[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return [];

  const done: string[] = [];
  for (const op of loadQueue()) {
    const s = op.payload;
    try {
      // sessions.scheduled_id 有 FK 指向 scheduled_sessions；本機排程未曾同步雲端時
      // 直接 upsert session 會被 FK 擋下、佇列永遠送不出去。先補上排程列。
      if (s.scheduledId) {
        const { error: schedError } = await supabase.from('scheduled_sessions').upsert({
          id: s.scheduledId,
          user_id: user.id,
          template_slug: s.templateSlug,
          scheduled_for: s.startedAt,
          optional: false,
          status: s.status === 'completed' ? 'completed' : 'planned',
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id,id' });
        if (schedError) throw schedError;
      }
      const { error: sessionError } = await supabase.from('sessions').upsert({
        id: s.id,
        user_id: user.id,
        template_slug: s.templateSlug,
        title: s.title,
        title_zh: s.titleZh,
        scheduled_id: s.scheduledId,
        started_at: s.startedAt,
        ended_at: s.endedAt,
        status: s.status,
        total_sets: s.sets.length,
        source_id: `FitTracker:${s.id}`,
        plan_snapshot: s.plan,
        cursor_exercise: s.cursorExercise,
        cursor_set: s.cursorSet,
      });
      if (sessionError) throw sessionError;

      // 本機為準：先刪後寫該 session 的 set_records
      const { error: deleteError } = await supabase
        .from('set_records')
        .delete()
        .eq('session_id', s.id);
      if (deleteError) throw deleteError;

      if (s.sets.length) {
        const { error: setsError } = await supabase.from('set_records').insert(
          s.sets.map((r) => ({
            id: r.id,
            user_id: user.id,
            session_id: s.id,
            exercise_slug: r.exerciseSlug,
            exercise_name_zh: r.exerciseNameZh,
            exercise_name_en: r.exerciseNameEn,
            set_index: r.setIndex,
            weight_kg: r.weightKg,
            weight_left_kg: r.weightLeftKg,
            weight_right_kg: r.weightRightKg,
            reps: r.reps,
            duration_sec: r.durationSec,
            rpe: r.rpe,
            set_type: r.setType,
            notes: r.notes,
            completed_at: r.completedAt,
          })),
        );
        if (setsError) throw setsError;
      }
      // 重讀最新佇列再移除本 op：同步期間新入列的紀錄不可被舊快照覆蓋
      saveQueue(removeSyncOp(loadQueue(), op.id));
      done.push(s.id);
    } catch (e) {
      console.error('同步失敗，保留佇列待補送', e);
      saveQueue(markSyncAttempt(loadQueue(), op.id));
    }
  }
  return done;
}
