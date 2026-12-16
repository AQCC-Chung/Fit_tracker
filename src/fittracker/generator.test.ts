import { describe, expect, it } from 'vitest';
import { generatePlan } from './generator';
import { buildLibrary } from './library';
import { DEFAULT_PROFILE, type UserProfile } from './profile';
import { EXTRA_EXERCISES, SEED_TEMPLATES } from './seedData';

const LIBRARY = buildLibrary([
  ...SEED_TEMPLATES.flatMap((t) => t.exercises),
  ...EXTRA_EXERCISES,
]);
const equipmentOf = (slug: string) => LIBRARY.find((e) => e.slug === slug)?.equipment ?? '';

function profile(patch: Partial<UserProfile> = {}): UserProfile {
  return { ...DEFAULT_PROFILE, trainingDays: [], ...patch };
}

const allSlugs = (p: UserProfile, days: number[]) =>
  generatePlan(p, days).templates.flatMap((t) => t.exercises.map((e) => e.exerciseSlug));

describe('分化依天數', () => {
  it('2 天全身 A/B', () => {
    const plan = generatePlan(profile(), [1, 4]);
    expect(plan.templates.map((t) => t.titleZh)).toEqual(['全身 A', '全身 B']);
    expect(plan.trainingDays).toEqual([
      { weekday: 1, templateSlug: 'gen-full-a', optional: false },
      { weekday: 4, templateSlug: 'gen-full-b', optional: false },
    ]);
  });

  it('3 天中階推拉腿、新手全身×3', () => {
    expect(generatePlan(profile(), [1, 3, 5]).templates.map((t) => t.titleZh))
      .toEqual(['推', '拉', '腿']);
    expect(generatePlan(profile({ experience: 'beginner' }), [1, 3, 5])
      .templates.map((t) => t.titleZh)).toEqual(['全身 A', '全身 B', '全身 C']);
  });

  it('4 天上下肢×2', () => {
    expect(generatePlan(profile(), [1, 2, 4, 5]).templates.map((t) => t.titleZh))
      .toEqual(['上肢 A', '下肢 A', '上肢 B', '下肢 B']);
  });

  it('5 天近似 4+1，弱點選修', () => {
    const plan = generatePlan(profile(), [1, 2, 4, 5, 6]);
    expect(plan.templates.map((t) => t.titleZh))
      .toEqual(['胸＋二頭', '背＋三頭', '腿', '肩膀手臂', '弱點加強']);
    expect(plan.trainingDays[4].optional).toBe(true);
    expect(plan.templates.every((t) => t.slug.startsWith('gen-'))).toBe(true);
  });

  it('6 天推拉腿×2 且同週不重複動作', () => {
    const plan = generatePlan(profile({ sessionMinutes: 90 }), [1, 2, 3, 4, 5, 6]);
    expect(plan.templates.map((t) => t.titleZh))
      .toEqual(['推 A', '拉 A', '腿 A', '推 B', '拉 B', '腿 B']);
    const slugs = plan.templates.flatMap((t) => t.exercises.map((e) => e.exerciseSlug));
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});

describe('器材與傷病過濾', () => {
  it('居家啞鈴無槓鈴／器械／滑輪', () => {
    const slugs = allSlugs(profile({ equipment: 'home-dumbbell' }), [1, 2, 4, 5]);
    for (const slug of slugs) {
      expect(['啞鈴', '自體重', '健腹輪']).toContain(equipmentOf(slug));
    }
  });

  it('徒手只有自體重動作', () => {
    const slugs = allSlugs(profile({ equipment: 'bodyweight' }), [1, 4]);
    for (const slug of slugs) expect(equipmentOf(slug)).toBe('自體重');
  });

  it('腰避開：無傳統硬舉與槓鈴划船', () => {
    const slugs = allSlugs(
      profile({ experience: 'advanced', avoid: ['腰'] }), [1, 2, 3, 4, 5, 6],
    );
    expect(slugs).not.toContain('deadlift');
    expect(slugs).not.toContain('barbell-row');
    expect(slugs).not.toContain('barbell-romanian-deadlift');
  });

  it('肩避開：無過頭推舉', () => {
    const slugs = allSlugs(profile({ avoid: ['肩'] }), [1, 2, 4, 5, 6]);
    expect(slugs).not.toContain('barbell-overhead-press');
    expect(slugs).not.toContain('machine-shoulder-press');
    expect(slugs).not.toContain('dumbbell-seated-shoulder-press');
  });

  it('新手無傳統硬舉／槓鈴深蹲／引體向上', () => {
    const slugs = allSlugs(profile({ experience: 'beginner' }), [1, 3, 5]);
    expect(slugs).not.toContain('deadlift');
    expect(slugs).not.toContain('barbell-squat');
    expect(slugs).not.toContain('pull-up');
  });
});

describe('時長與目標', () => {
  it.each([
    [45, 4, 12], [60, 5, 15], [75, 6, 18], [90, 7, 21],
  ] as const)('%i 分鐘：動作數 ≤%i、總組數 ≤%i', (minutes, maxEx, maxSets) => {
    const plan = generatePlan(profile({ sessionMinutes: minutes }), [1, 2, 4, 5]);
    for (const t of plan.templates) {
      expect(t.exercises.length).toBeLessThanOrEqual(maxEx);
      expect(t.exercises.reduce((n, e) => n + e.sets.length, 0)).toBeLessThanOrEqual(maxSets);
    }
  });

  it('起始重量不猜，notesZh 含 RPE 7 與雙重漸進', () => {
    const plan = generatePlan(profile(), [1, 3, 5]);
    for (const t of plan.templates) {
      for (const e of t.exercises) {
        for (const s of e.sets) expect(s.targetWeightKg).toBeNull();
        expect(e.notesZh).toContain('RPE 7');
        expect(e.notesZh).toContain('雙重漸進');
      }
    }
  });

  it('肌力主項 5 組、休息 180 秒；減脂總量低於增肌', () => {
    const strength = generatePlan(profile({ goal: 'strength', sessionMinutes: 90 }), [1, 3, 5]);
    expect(strength.templates[0].exercises[0].sets.length).toBe(5);
    expect(strength.templates[0].exercises[0].restSeconds).toBe(180);
    const total = (goal: UserProfile['goal']) => generatePlan(
      profile({ goal, sessionMinutes: 75 }), [1, 3, 5],
    ).templates.reduce((n, t) => n + t.exercises.reduce((m, e) => m + e.sets.length, 0), 0);
    expect(total('fat-loss')).toBeLessThan(total('hypertrophy'));
  });

  it('有氧 after 加收尾、separate-day 與 none 不加', () => {
    const after = generatePlan(profile({ cardio: 'after' }), [1, 4]);
    for (const t of after.templates) {
      expect(t.exercises[t.exercises.length - 1].sets[0].targetDurationSec).toBe(600);
    }
    for (const cardio of ['separate-day', 'none'] as const) {
      const plan = generatePlan(profile({ cardio }), [1, 4]);
      for (const t of plan.templates) {
        expect(t.exercises.every((e) => e.sets[0].targetDurationSec === null)).toBe(true);
      }
    }
  });

  it('確定性：同輸入同輸出', () => {
    const p = profile({ focus: ['胸'], avoid: ['膝'] });
    expect(generatePlan(p, [1, 2, 4, 5])).toEqual(generatePlan(p, [1, 2, 4, 5]));
  });
});
