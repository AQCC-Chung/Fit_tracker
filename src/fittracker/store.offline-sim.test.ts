import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkoutSession } from './types';

// 暫時模擬：以假 Supabase 驗證離線佇列保留與恢復連線後補送（不連正式後端）
const state = vi.hoisted(() => ({
  mode: 'offline-auth' as 'offline-auth' | 'fail-upsert' | 'online',
  calls: [] as string[],
}));

vi.mock('./supabaseClient', () => ({
  getSupabase: () => ({
    auth: {
      getUser: async () => {
        state.calls.push('auth.getUser');
        if (state.mode === 'offline-auth') {
          return { data: { user: null }, error: new Error('Failed to fetch') };
        }
        return { data: { user: { id: 'user-1' } }, error: null };
      },
    },
    from: (table: string) => ({
      upsert: async () => {
        state.calls.push(`${table}.upsert`);
        if (state.mode === 'fail-upsert' && table === 'sessions') {
          return { error: new Error('network dropped') };
        }
        return { error: null };
      },
      delete: () => ({
        eq: async () => {
          state.calls.push(`${table}.delete`);
          return { error: null };
        },
      }),
      insert: async (rows: unknown[]) => {
        state.calls.push(`${table}.insert:${rows.length}`);
        return { error: null };
      },
    }),
  }),
}));

import { flushSyncQueue, loadQueue, queueSessionSync } from './store';

const session: WorkoutSession = {
  id: 'sim-session-1',
  templateSlug: 'weak-points',
  title: 'Weak Points',
  titleZh: '弱點加強',
  scheduledId: 'sim-scheduled-1',
  startedAt: '2026-12-19T19:00:00.000Z',
  endedAt: '2026-12-19T20:00:00.000Z',
  status: 'completed',
  sets: [{
    id: 'sim-set-1', exerciseSlug: 'bench', exerciseNameZh: '臥推',
    exerciseNameEn: 'Bench Press', setIndex: 0, weightKg: 60,
    weightLeftKg: null, weightRightKg: null, reps: 8,
    durationSec: null, rpe: null, setType: 'normal', notes: '',
    completedAt: '2026-12-19T19:05:00.000Z',
  }],
  cursorExercise: 0,
  cursorSet: 0,
  plan: [],
  syncedAt: null,
};

describe('離線佇列模擬（假後端）', () => {
  beforeEach(() => {
    localStorage.clear();
    state.calls = [];
    state.mode = 'offline-auth';
    queueSessionSync(session);
  });

  it('離線完成：auth 失敗時佇列保留 1 筆、不遺失', async () => {
    const done = await flushSyncQueue();
    expect(done).toEqual([]);
    expect(loadQueue()).toHaveLength(1);
    expect(loadQueue()[0].sessionId).toBe('sim-session-1');
    expect(state.calls).toEqual(['auth.getUser']);
  });

  it('恢復連線但中途斷線：佇列保留且 attempts +1', async () => {
    state.mode = 'fail-upsert';
    const done = await flushSyncQueue();
    expect(done).toEqual([]);
    expect(loadQueue()).toHaveLength(1);
    expect(loadQueue()[0].attempts).toBe(1);
  });

  it('恢復連線：先補排程列、再 session、刪舊組後寫入，佇列歸零', async () => {
    state.mode = 'online';
    const done = await flushSyncQueue();
    expect(done).toEqual(['sim-session-1']);
    expect(loadQueue()).toHaveLength(0);
    expect(state.calls).toEqual([
      'auth.getUser',
      'scheduled_sessions.upsert',
      'sessions.upsert',
      'set_records.delete',
      'set_records.insert:1',
    ]);
  });
});
