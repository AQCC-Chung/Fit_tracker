import { describe, expect, it } from 'vitest';
import { dedupeSessions } from './store';
import type { WorkoutSession } from './types';

const sess = (id: string, sets: number): WorkoutSession => ({
  id, templateSlug: 'x', title: 'X', titleZh: 'X', scheduledId: null,
  startedAt: '2026-12-28T00:00:00Z', endedAt: null, status: 'completed',
  sets: Array.from({ length: sets }, (_, i) => ({ id: `${id}-${i}` })) as WorkoutSession['sets'],
  cursorExercise: 0, cursorSet: 0, plan: [], syncedAt: null,
});

describe('dedupeSessions', () => {
  it('同 id 多份只留一份', () => {
    const out = dedupeSessions([sess('a', 29), sess('a', 29), sess('a', 29), sess('b', 10)]);
    expect(out.map((s) => s.id).sort()).toEqual(['a', 'b']);
  });
  it('保留組數較多者', () => {
    const out = dedupeSessions([sess('a', 0), sess('a', 29), sess('a', 5)]);
    expect(out).toHaveLength(1);
    expect(out[0].sets).toHaveLength(29);
  });
  it('無重複不變', () => {
    expect(dedupeSessions([sess('a', 1), sess('b', 2)])).toHaveLength(2);
    expect(dedupeSessions([])).toEqual([]);
  });
});
