import { describe, expect, it } from 'vitest';
import { generateSchedule } from './logic';
import { DEFAULT_PROFILE } from './profile';
import {
  buildTrainingDays, moveScheduledSession, rebuildFutureSchedule, restoreScheduledSession,
  scheduleExclusionKeys, skipScheduledSession, trainingDaysForWeekdays,
} from './schedule';
import type { ScheduledSession } from './types';

// 2026-12-14 為週一
const MONDAY = new Date(2026, 11, 14);

function entry(partial: Partial<ScheduledSession>): ScheduledSession {
  return {
    id: 'sched-x',
    templateSlug: 'chest-biceps',
    scheduledFor: '2026-12-14T19:00:00',
    optional: false,
    status: 'planned',
    ...partial,
  };
}

describe('trainingDaysForWeekdays（課表順序輪替）', () => {
  it('維持現有星期時對應不變（Frank 4+1）', () => {
    expect(trainingDaysForWeekdays(DEFAULT_PROFILE.trainingDays, [6, 1, 2, 4, 5]))
      .toEqual(DEFAULT_PROFILE.trainingDays);
  });

  it('改星期：課表依順序對應到新星期（週一到週日排序）', () => {
    const result = trainingDaysForWeekdays(DEFAULT_PROFILE.trainingDays, [0, 3, 5]);
    expect(result.map((d) => [d.weekday, d.templateSlug])).toEqual([
      [3, 'chest-biceps'],
      [5, 'back-triceps'],
      [0, 'legs-knee-safe'],
    ]);
  });

  it('天數多於課表時從第一份輪替，選修不重複標記', () => {
    const result = trainingDaysForWeekdays(DEFAULT_PROFILE.trainingDays, [1, 2, 3, 4, 5, 6]);
    expect(result.map((d) => d.templateSlug)).toEqual([
      'chest-biceps', 'back-triceps', 'legs-knee-safe',
      'shoulders-arms', 'weak-points', 'chest-biceps',
    ]);
    expect(result.filter((d) => d.optional).map((d) => d.templateSlug))
      .toEqual(['weak-points']);
  });

  it('未選星期或無課表時回空陣列', () => {
    expect(trainingDaysForWeekdays(DEFAULT_PROFILE.trainingDays, [])).toEqual([]);
    expect(trainingDaysForWeekdays([], [1, 2])).toEqual([]);
  });
});

describe('buildTrainingDays（逐日指定課表）', () => {
  it('使用者指定哪天練哪份就照指定，不依順序輪替', () => {
    const result = buildTrainingDays([1, 2, 5, 6], {
      1: { templateSlug: 'chest-biceps', optional: false },
      2: { templateSlug: 'back-triceps', optional: false },
      5: { templateSlug: 'shoulders-arms', optional: false },
      6: { templateSlug: 'legs-knee-safe', optional: false },
    }, DEFAULT_PROFILE.trainingDays);
    expect(result.map((d) => [d.weekday, d.templateSlug])).toEqual([
      [1, 'chest-biceps'],
      [2, 'back-triceps'],
      [5, 'shoulders-arms'],
      [6, 'legs-knee-safe'],
    ]);
  });

  it('同一份課表可排多天，選修標記照指定保留', () => {
    const result = buildTrainingDays([1, 4, 6], {
      1: { templateSlug: 'legs-knee-safe', optional: false },
      4: { templateSlug: 'legs-knee-safe', optional: false },
      6: { templateSlug: 'weak-points', optional: true },
    }, DEFAULT_PROFILE.trainingDays);
    expect(result.map((d) => d.templateSlug)).toEqual([
      'legs-knee-safe', 'legs-knee-safe', 'weak-points',
    ]);
    expect(result[2].optional).toBe(true);
  });

  it('未指定的星期以現有課表順序輪替補上', () => {
    const result = buildTrainingDays([3], {}, DEFAULT_PROFILE.trainingDays);
    expect(result).toEqual([
      { weekday: 3, templateSlug: 'chest-biceps', optional: false },
    ]);
  });
});

describe('rebuildFutureSchedule（重產 4 週）', () => {
  const existing = generateSchedule(MONDAY, 4);

  it('依新訓練日與時間重產，舊未來排程全清', () => {
    const days = trainingDaysForWeekdays(DEFAULT_PROFILE.trainingDays, [2, 4, 6]);
    const { schedule, removedIds, added } = rebuildFutureSchedule(
      existing, days, '07:30', MONDAY,
    );
    expect(removedIds).toHaveLength(existing.length);
    expect(added).toHaveLength(12); // 3 天 × 4 週
    expect(schedule).toHaveLength(12);
    expect(schedule.every((s) => s.scheduledFor.endsWith('T07:30:00'))).toBe(true);
    expect(schedule[0]).toMatchObject({
      scheduledFor: '2026-12-15T07:30:00', templateSlug: 'chest-biceps',
    });
  });

  it('過去、已完成與進行中（protected）排程不動', () => {
    const past = entry({ id: 'past', scheduledFor: '2026-12-11T19:00:00', status: 'planned' });
    const doneToday = entry({ id: 'done', scheduledFor: '2026-12-14T19:00:00', status: 'completed' });
    const active = entry({
      id: 'active', templateSlug: 'back-triceps', scheduledFor: '2026-12-15T19:00:00',
    });
    const futureSkipped = entry({
      id: 'skipped', templateSlug: 'legs-knee-safe', scheduledFor: '2026-12-17T19:00:00',
      status: 'skipped',
    });
    const { schedule, removedIds } = rebuildFutureSchedule(
      [past, doneToday, active, futureSkipped],
      DEFAULT_PROFILE.trainingDays, '19:00', MONDAY, new Set(['active']),
    );
    expect(schedule.map((s) => s.id)).toContain('past');
    expect(schedule.map((s) => s.id)).toContain('done');
    expect(schedule.map((s) => s.id)).toContain('active');
    expect(removedIds).toEqual(['skipped']);
    // 已完成／進行中的同日同課表不重複產生
    expect(schedule.filter((s) => s.scheduledFor.startsWith('2026-12-14'))).toHaveLength(1);
    expect(schedule.filter((s) => s.scheduledFor.startsWith('2026-12-15'))).toHaveLength(1);
  });
});

describe('單次移動／跳過', () => {
  const existing = generateSchedule(MONDAY, 4);
  const target = existing.find((s) => s.scheduledFor.startsWith('2026-12-17'))!;

  it('移動只改該筆，其他週不動，並記錄 movedFrom', () => {
    const next = moveScheduledSession(existing, target.id, '2026-12-20T10:00:00');
    const moved = next.find((s) => s.id === target.id)!;
    expect(moved.scheduledFor).toBe('2026-12-20T10:00:00');
    expect(moved.movedFrom).toEqual(['2026-12-17T19:00:00']);
    const othersBefore = existing.filter((s) => s.id !== target.id);
    const othersAfter = next.filter((s) => s.id !== target.id);
    expect(othersAfter).toEqual(othersBefore);
  });

  it('移動後自動產生不會把原日期補回來', () => {
    const next = moveScheduledSession(existing, target.id, '2026-12-20T10:00:00');
    const added = generateSchedule(
      MONDAY, 4, scheduleExclusionKeys(next),
      { 4: { templateSlug: 'legs-knee-safe', optional: false } }, '19:00',
    );
    expect(added.map((s) => s.scheduledFor)).not.toContain('2026-12-17T19:00:00');
    expect(added).toHaveLength(0);
  });

  it('已完成排程不可移動', () => {
    const done = entry({ id: 'done', status: 'completed' });
    expect(moveScheduledSession([done], 'done', '2026-12-20T10:00:00')).toEqual([done]);
  });

  it('跳過保留紀錄標記 skipped，可恢復，其他筆不動', () => {
    const skipped = skipScheduledSession(existing, target.id);
    expect(skipped).toHaveLength(existing.length);
    expect(skipped.find((s) => s.id === target.id)?.status).toBe('skipped');
    expect(skipped.filter((s) => s.id !== target.id))
      .toEqual(existing.filter((s) => s.id !== target.id));
    const restored = restoreScheduledSession(skipped, target.id);
    expect(restored).toEqual(existing);
  });
});
