import { describe, expect, it } from 'vitest';
import {
  computePRs, enqueueSyncOp, estimated1RM, generateSchedule,
  lastSetsForExercise, markSyncAttempt, prefillPlanFromHistory,
  autoFinishEndedAt, propagateSetToRemaining, removeSyncOp, scheduleKey,
  sessionElapsedSec, shouldAutoFinish, summaryRow, weeklyStats,
} from './logic';
import type { PlannedSet, SetRecord, SyncOp, TemplateExercise, WorkoutSession } from './types';
import { buildLibrary, effectiveLoadKg, similarExercises, toTemplateExercise } from './library';
import { DEFAULT_PROFILE, weeklyPlanFromProfile } from './profile';

function makePlan(sets: PlannedSet[]): TemplateExercise[] {
  return [{
    exerciseSlug: 'bench', nameEn: 'Bench Press', nameZh: '臥推', category: 'chest',
    notesZh: '', tempo: '', restSeconds: 90, supersetGroup: null, sortOrder: 0, sets,
  }];
}

const blankSet: PlannedSet = {
  targetReps: 10, targetWeightKg: null, targetWeightLeftKg: null,
  targetWeightRightKg: null, targetDurationSec: null,
};

function makeSet(partial: Partial<SetRecord>): SetRecord {
  return {
    id: Math.random().toString(36).slice(2),
    exerciseSlug: 'bench',
    exerciseNameZh: '臥推',
    exerciseNameEn: 'Bench Press',
    setIndex: 0,
    weightKg: 60,
    weightLeftKg: null,
    weightRightKg: null,
    reps: 8,
    durationSec: null,
    rpe: null,
    setType: 'normal',
    notes: '',
    completedAt: '2026-12-14T19:30:00.000Z',
    ...partial,
  };
}

function makeSession(partial: Partial<WorkoutSession>): WorkoutSession {
  return {
    id: 'session-1',
    templateSlug: 'chest-biceps',
    title: 'Chest & Biceps',
    titleZh: '胸＋二頭',
    scheduledId: null,
    startedAt: '2026-12-14T19:00:00.000Z',
    endedAt: '2026-12-14T19:48:00.000Z',
    status: 'completed',
    sets: [],
    cursorExercise: 0,
    cursorSet: 0,
    plan: [],
    syncedAt: null,
    ...partial,
  };
}

describe('generateSchedule（4+1 排程）', () => {
  it('週一至週六依規則產生、週三週日休、均 19:00', () => {
    // 2026-12-14 為週一
    const result = generateSchedule(new Date(2026, 11, 14), 1);
    expect(result.map((s) => [s.scheduledFor, s.templateSlug, s.optional])).toEqual([
      ['2026-12-14T19:00:00', 'chest-biceps', false],
      ['2026-12-15T19:00:00', 'back-triceps', false],
      ['2026-12-17T19:00:00', 'legs-knee-safe', false],
      ['2026-12-18T19:00:00', 'shoulders-arms', false],
      ['2026-12-19T19:00:00', 'weak-points', true],
    ]);
  });

  it('4 週共 20 筆且不重複產生既有排程', () => {
    const first = generateSchedule(new Date(2026, 11, 14), 4);
    expect(first).toHaveLength(20);
    const keys = new Set(first.map(scheduleKey));
    expect(generateSchedule(new Date(2026, 11, 14), 4, keys)).toHaveLength(0);
  });
});

describe('同步佇列', () => {
  const op = (id: string, sessionId: string): SyncOp => ({
    id, type: 'upsert_session', sessionId,
    payload: makeSession({ id: sessionId }),
    createdAt: '2026-12-14T19:00:00.000Z', attempts: 0,
  });

  it('同一 session 只保留最新 payload', () => {
    let q = enqueueSyncOp([], op('a', 's1'));
    q = enqueueSyncOp(q, op('b', 's1'));
    q = enqueueSyncOp(q, op('c', 's2'));
    expect(q.map((x) => x.id)).toEqual(['b', 'c']);
  });

  it('移除與嘗試次數標記', () => {
    let q = [op('a', 's1'), op('b', 's2')];
    q = markSyncAttempt(q, 'a');
    expect(q[0].attempts).toBe(1);
    q = removeSyncOp(q, 'a');
    expect(q.map((x) => x.id)).toEqual(['b']);
  });
});

describe('PR 計算', () => {
  it('Epley 推估，暖身與遞減組不計', () => {
    expect(estimated1RM(makeSet({ weightKg: 60, reps: 1 }))).toBe(60);
    expect(estimated1RM(makeSet({ weightKg: 60, reps: 10 }))).toBeCloseTo(80);
    expect(estimated1RM(makeSet({ weightKg: 100, reps: 10, setType: 'warmup' }))).toBe(0);
    expect(estimated1RM(makeSet({ weightKg: 100, reps: 10, setType: 'drop' }))).toBe(0);
  });

  it('左右單手加總，取最佳 1RM 與最大重量', () => {
    const session = makeSession({
      sets: [
        makeSet({ weightKg: null, weightLeftKg: 20, weightRightKg: 20, reps: 8 }),
        makeSet({ weightKg: null, weightLeftKg: 22, weightRightKg: 22, reps: 5 }),
        makeSet({ weightKg: 100, reps: 10, setType: 'warmup' }),
      ],
    });
    const prs = computePRs([session]);
    expect(prs).toHaveLength(1);
    expect(prs[0].maxWeightKg).toBe(44);
    expect(prs[0].best1RM).toBeCloseTo(44 * (1 + 5 / 30));
  });
});

describe('週量統計與上次重量', () => {
  it('以週一為週起點彙總組數與噸位', () => {
    const s1 = makeSession({ sets: [makeSet({}), makeSet({})] });
    const s2 = makeSession({
      id: 'session-2',
      startedAt: '2026-12-16T19:00:00.000Z',
      sets: [makeSet({ weightKg: 50, reps: 10 })],
    });
    const stats = weeklyStats([s1, s2]);
    expect(stats).toHaveLength(1);
    expect(stats[0].weekStart).toBe('2026-12-14');
    expect(stats[0].sessions).toBe(2);
    expect(stats[0].sets).toBe(3);
    expect(stats[0].volumeKg).toBe(60 * 8 * 2 + 500);
  });

  it('取最近一次完成訓練的該動作組別', () => {
    const older = makeSession({ id: 'old', sets: [makeSet({ weightKg: 50 })] });
    const newer = makeSession({
      id: 'new', startedAt: '2026-12-21T19:00:00.000Z',
      sets: [makeSet({ weightKg: 55, completedAt: '2026-12-21T19:30:00.000Z' }), makeSet({ weightKg: 55, setIndex: 1, completedAt: '2026-12-21T19:35:00.000Z' })],
    });
    expect(lastSetsForExercise([older, newer], 'bench')).toHaveLength(2);
    expect(lastSetsForExercise([older, newer], 'bench', 'new')[0].weightKg).toBe(50);
  });
});

describe('打勾套入與上次預填', () => {
  it('完成一組後重量與次數套入後續空格，已完成組不動', () => {
    const plan = makePlan([{ ...blankSet }, { ...blankSet }, { ...blankSet }]);
    const next = propagateSetToRemaining(plan, 0, 0, makeSet({ weightKg: 62.5, reps: 7 }));
    expect(next[0].sets[0].targetWeightKg).toBeNull();
    expect(next[0].sets[1]).toMatchObject({ targetWeightKg: 62.5, targetReps: 7 });
    expect(next[0].sets[2]).toMatchObject({ targetWeightKg: 62.5, targetReps: 7 });
    expect(plan[0].sets[1].targetWeightKg).toBeNull();
  });

  it('單手左右重量一併套入', () => {
    const plan = makePlan([{ ...blankSet }, { ...blankSet }]);
    const next = propagateSetToRemaining(plan, 0, 0,
      makeSet({ weightKg: null, weightLeftKg: 14, weightRightKg: 14, reps: 12 }));
    expect(next[0].sets[1]).toMatchObject({
      targetWeightLeftKg: 14, targetWeightRightKg: 14, targetReps: 12,
    });
  });

  it('開練預填上次同組序紀錄，超出沿用最後一組', () => {
    const history = makeSession({
      sets: [makeSet({ weightKg: 60, reps: 8 }), makeSet({ weightKg: 60, reps: 6, setIndex: 1 })],
    });
    const plan = makePlan([{ ...blankSet }, { ...blankSet }, { ...blankSet }]);
    const next = prefillPlanFromHistory(plan, [history]);
    expect(next[0].sets[0]).toMatchObject({ targetWeightKg: 60, targetReps: 8 });
    expect(next[0].sets[1]).toMatchObject({ targetWeightKg: 60, targetReps: 6 });
    expect(next[0].sets[2]).toMatchObject({ targetWeightKg: 60, targetReps: 6 });
  });

  it('無上次紀錄維持模板目標', () => {
    const plan = makePlan([{ ...blankSet }]);
    expect(prefillPlanFromHistory(plan, [])[0].sets[0].targetReps).toBe(10);
  });
});

describe('Sheets 彙總列', () => {
  it('來源識別碼與時數換算', () => {
    const row = summaryRow(makeSession({ sets: [makeSet({}), makeSet({})] }));
    expect(row.sourceId).toBe('FitTracker:session-1');
    expect(row.content).toBe('Chest & Biceps 胸＋二頭(2組)');
    expect(row.met).toBe(5.0);
    expect(row.hours).toBe(0.3); // 第一組 19:30 起算至 19:48
  });
});

describe('累積時間與自動結束', () => {
  const t0 = new Date('2026-12-16T19:05:00.000Z').getTime();
  const active = makeSession({
    status: 'active',
    endedAt: null,
    sets: [
      makeSet({ completedAt: new Date(t0).toISOString() }),
      makeSet({ completedAt: new Date(t0 + 20 * 60000).toISOString(), setIndex: 1 }),
    ],
  });

  it('第一筆紀錄起算，進行中至現在', () => {
    expect(sessionElapsedSec(active, t0 + 25 * 60000)).toBe(25 * 60);
    expect(sessionElapsedSec(makeSession({ sets: [] }), t0)).toBe(0);
  });

  it('閒置未滿 30 分鐘不自動結束，達 30 分鐘封頂於最後一筆 +5 分鐘', () => {
    expect(shouldAutoFinish(active, t0 + 49 * 60000)).toBe(false);
    expect(shouldAutoFinish(active, t0 + 50 * 60000)).toBe(true);
    expect(autoFinishEndedAt(active)).toBe(new Date(t0 + 25 * 60000).toISOString());
    expect(sessionElapsedSec(active, t0 + 90 * 60000)).toBe(25 * 60);
  });

  it('已完成至 endedAt 為止', () => {
    const done = { ...active, status: 'completed' as const, endedAt: new Date(t0 + 42 * 60000).toISOString() };
    expect(sessionElapsedSec(done, t0 + 90 * 60000)).toBe(42 * 60);
    expect(shouldAutoFinish(done, t0 + 90 * 60000)).toBe(false);
  });
});

describe('動作庫與相似推薦', () => {
  const seed: TemplateExercise[] = [{
    exerciseSlug: 'dumbbell-one-arm-row', nameEn: 'Dumbbell One Arm Row',
    nameZh: '單臂啞鈴划船', category: 'Compound', notesZh: '', tempo: '',
    restSeconds: 60, supersetGroup: null, sortOrder: 0,
    sets: Array.from({ length: 4 }, () => ({ ...blankSet, targetReps: 10 })),
  }];
  const library = buildLibrary(seed);

  it('動作庫含課表外動作且 slug 不重複', () => {
    expect(library.length).toBeGreaterThan(80);
    expect(new Set(library.map((e) => e.slug)).size).toBe(library.length);
    expect(library.some((e) => e.slug === 'chest-supported-row')).toBe(true);
  });

  it('單臂划船推薦先同模式水平拉、再同肌群', () => {
    const recs = similarExercises(library, 'dumbbell-one-arm-row');
    expect(recs[0].pattern).toBe('水平拉');
    expect(recs.every((e) => e.muscle === '背')).toBe(true);
    expect(recs.some((e) => e.slug === 'dumbbell-one-arm-row')).toBe(false);
    const firstNonPattern = recs.findIndex((e) => e.pattern !== '水平拉');
    expect(recs.slice(0, firstNonPattern).every((e) => e.pattern === '水平拉')).toBe(true);
  });

  it('換動作沿用組數', () => {
    const entry = library.find((e) => e.slug === 'chest-supported-row')!;
    expect(toTemplateExercise(entry, 4).sets).toHaveLength(4);
    expect(toTemplateExercise(library[0], 3).sets).toHaveLength(3);
  });
});

describe('輔助與自體重重量語意', () => {
  it('輔助引體實際負荷＝體重－輔助，輔助越少負荷越高', () => {
    expect(effectiveLoadKg('assisted-pull-up', 35)).toBe(34.9);
    expect(effectiveLoadKg('assisted-pull-up', 25)).toBe(44.9);
    expect(effectiveLoadKg('assisted-pull-up', 20)).toBeCloseTo(49.9);
    expect(effectiveLoadKg('assisted-pull-up', 0)).toBeCloseTo(69.9);
  });
  it('自體重動作實際負荷＝體重＋額外負重', () => {
    expect(effectiveLoadKg('pull-up', 0)).toBeCloseTo(69.9);
    expect(effectiveLoadKg('pull-up', 10)).toBeCloseTo(79.9);
    expect(effectiveLoadKg('chest-dip', null)).toBeCloseTo(69.9);
  });
  it('一般動作不變', () => {
    expect(effectiveLoadKg('barbell-row', 60)).toBe(60);
    expect(effectiveLoadKg('dumbbell-one-arm-row', null)).toBe(0);
  });
});

describe('參數化 profile', () => {
  it('預設 profile 維持 Frank 現行 4+1 與體重', () => {
    expect(DEFAULT_PROFILE.bodyWeightKg).toBe(69.9);
    const plan = weeklyPlanFromProfile(DEFAULT_PROFILE);
    expect(plan[1].templateSlug).toBe('chest-biceps');
    expect(plan[6].optional).toBe(true);
    expect(plan[3]).toBeUndefined();
  });
  it('自訂訓練日產生對應排程', () => {
    const custom = {
      ...DEFAULT_PROFILE,
      trainingDays: [
        { weekday: 2, templateSlug: 'full-body-a', optional: false },
        { weekday: 5, templateSlug: 'full-body-b', optional: false },
      ],
      trainingTime: '07:30',
    };
    const result = generateSchedule(
      new Date(2026, 11, 14), 1, new Set(),
      weeklyPlanFromProfile(custom), custom.trainingTime,
    );
    expect(result.map((s) => s.scheduledFor)).toEqual([
      '2026-12-15T07:30:00', '2026-12-18T07:30:00',
    ]);
  });
  it('輔助負荷依個人體重計算', () => {
    expect(effectiveLoadKg('assisted-pull-up', 25, 80)).toBe(55);
    expect(effectiveLoadKg('pull-up', 10, 60)).toBe(70);
  });
});

describe('複雜情境回歸（2026-12-27）', () => {
  it('隔日續用場次日期與時數以第一組起算，不用 startedAt', () => {
    const s = makeSession({
      startedAt: '2026-12-19T11:28:00.000Z',
      endedAt: '2026-12-20T12:36:00.000Z',
      sets: [makeSet({ completedAt: '2026-12-20T11:01:00.000Z' })],
    });
    const row = summaryRow(s);
    expect(row.hours).toBe(1.58);
  });

  it('金字塔逐組不同目標不被打勾套入覆蓋，已完成組不動', () => {
    const plan = makePlan([
      { ...blankSet, targetWeightKg: 60 },
      { ...blankSet, targetWeightKg: 70 },
      { ...blankSet, targetWeightKg: 60 },
    ]);
    const next = propagateSetToRemaining(
      plan, 0, 0, makeSet({ weightKg: 62.5, reps: 7 }), new Set([0, 2]));
    expect(next[0].sets[1].targetWeightKg).toBe(70);
    expect(next[0].sets[2].targetWeightKg).toBe(60);
  });
});
