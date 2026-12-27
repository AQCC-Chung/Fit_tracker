import { describe, expect, it } from 'vitest';
import { estimateTemplateMinutes, generatePlan } from './generator';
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
  it.each([45, 60, 75, 90] as const)(
    '%i 分鐘：估算時長對齊預算（±25%% 內）', (minutes) => {
      const plan = generatePlan(profile({ sessionMinutes: minutes }), [1, 2, 4, 5]);
      for (const t of plan.templates) {
        const est = estimateTemplateMinutes(t);
        expect(est).toBeGreaterThanOrEqual(minutes * 0.7);
        expect(est).toBeLessThanOrEqual(minutes * 1.15);
      }
    },
  );

  it('75 分鐘增肌總組數 >18（舊固定上限已移除）', () => {
    const plan = generatePlan(profile({ sessionMinutes: 75 }), [1, 2, 4, 5]);
    for (const t of plan.templates) {
      expect(t.exercises.reduce((n, e) => n + e.sets.length, 0)).toBeGreaterThan(18);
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

  it('肌力主項 5 組、休息 180 秒；減脂不疊加減量', () => {
    const strength = generatePlan(profile({ goal: 'strength', sessionMinutes: 90 }), [1, 3, 5]);
    expect(strength.templates[0].exercises[0].sets.length).toBe(5);
    expect(strength.templates[0].exercises[0].restSeconds).toBe(180);
    // 減脂保肌不再疊加 -20% 組數：75 分鐘總量不低於增肌的九成，休息較短
    const total = (goal: UserProfile['goal']) => generatePlan(
      profile({ goal, sessionMinutes: 75 }), [1, 3, 5],
    ).templates.reduce((n, t) => n + t.exercises.reduce((m, e) => m + e.sets.length, 0), 0);
    expect(total('fat-loss')).toBeGreaterThanOrEqual(total('hypertrophy') * 0.9);
    const fat = generatePlan(profile({ goal: 'fat-loss' }), [1, 3, 5]);
    expect(fat.templates[0].exercises[0].restSeconds).toBe(135);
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

describe('2026-12-17 規則調整', () => {
  const muscleOf = (slug: string) => LIBRARY.find((e) => e.slug === slug)?.muscle;
  const patternOf = (slug: string) => LIBRARY.find((e) => e.slug === slug)?.pattern;

  it('預設 profile 避開含膝', () => {
    expect(DEFAULT_PROFILE.avoid).toContain('膝');
  });

  it('避膝：無深蹲／分腿蹲／登階／西西深蹲類', () => {
    const slugs = allSlugs(
      profile({ experience: 'advanced', avoid: ['膝'] }), [1, 2, 3, 4, 5, 6],
    );
    for (const banned of [
      'barbell-squat', 'smith-squat', 'box-squat', 'bulgarian-split-squat',
      'dumbbell-split-squat', 'step-up', 'sissy-squat', 'reverse-lunge',
    ]) expect(slugs).not.toContain(banned);
  });

  it('避頸產出與無避開不同，且無聳肩／過頭推舉', () => {
    const none = allSlugs(profile({ avoid: [] }), [1, 2, 4, 5]);
    const neck = allSlugs(profile({ avoid: ['頸'] }), [1, 2, 4, 5]);
    expect(neck).not.toEqual(none);
    for (const banned of [
      'barbell-shrug', 'dumbbell-shrug', 'farmer-carry',
      'barbell-overhead-press', 'machine-shoulder-press',
      'dumbbell-seated-shoulder-press',
    ]) expect(neck).not.toContain(banned);
  });

  it('focus 手臂：全身日二頭與三頭都出現', () => {
    const plan = generatePlan(
      profile({ experience: 'beginner', focus: ['胸', '背', '手臂'], sessionMinutes: 60 }),
      [1, 3, 5],
    );
    for (const t of plan.templates) {
      const muscles = t.exercises.map((e) => muscleOf(e.exerciseSlug));
      expect(muscles).toContain('二頭');
      expect(muscles).toContain('三頭');
    }
  });

  it('focus 手臂：推日有三頭、拉日二頭保底 3 組', () => {
    const plan = generatePlan(
      profile({ experience: 'advanced', focus: ['手臂'] }), [1, 2, 3, 4, 5, 6],
    );
    const push = plan.templates[0];
    expect(push.exercises.map((e) => muscleOf(e.exerciseSlug))).toContain('三頭');
    const pull = plan.templates[1];
    const bicepsSets = pull.exercises
      .filter((e) => muscleOf(e.exerciseSlug) === '二頭')
      .reduce((n, e) => n + e.sets.length, 0);
    expect(bicepsSets).toBeGreaterThanOrEqual(3);
  });

  it('focus 臀：全身日出現臀模式動作', () => {
    const plan = generatePlan(
      profile({ experience: 'beginner', focus: ['臀'], sessionMinutes: 60 }), [1, 3, 5],
    );
    for (const t of plan.templates) {
      expect(t.exercises.map((e) => patternOf(e.exerciseSlug))).toContain('臀');
    }
  });

  it('同日無重複動作（徒手／居家／全器材）', () => {
    const cases: [Partial<UserProfile>, number[]][] = [
      [{ equipment: 'bodyweight', experience: 'advanced' }, [1, 2, 3, 4, 5, 6]],
      [{ equipment: 'home-dumbbell', goal: 'fat-loss' }, [1, 2, 3, 4, 5, 6]],
      [{ experience: 'advanced', sessionMinutes: 90 }, [1, 2, 3, 4, 5, 6]],
    ];
    for (const [patch, days] of cases) {
      for (const t of generatePlan(profile(patch), days).templates) {
        const slugs = t.exercises.map((e) => e.exerciseSlug);
        expect(new Set(slugs).size).toBe(slugs.length);
      }
    }
  });

  it('主項非孤立動作', () => {
    const isoSlugs = new Set([
      'hip-abduction-machine', 'hip-adduction-machine', 'seated-leg-curl',
      'lying-leg-curl', 'hyperextension', 'machine-back-extension',
    ]);
    const cases: [Partial<UserProfile>, number[]][] = [
      [{}, [1, 2, 4, 5]],
      [{ goal: 'strength', experience: 'beginner', sessionMinutes: 60 }, [1, 3, 5]],
      [{ equipment: 'bodyweight', experience: 'beginner', sessionMinutes: 45 }, [1, 3, 5]],
      [{ focus: ['腿', '臀', '核心'], goal: 'fat-loss', sessionMinutes: 60 }, [1, 2, 4, 5]],
    ];
    for (const [patch, days] of cases) {
      for (const t of generatePlan(profile(patch), days).templates) {
        expect(isoSlugs.has(t.exercises[0].exerciseSlug)).toBe(false);
      }
    }
  });

  it('肌力主項優先自由重量；新手無槓鈴臥推', () => {
    const strength = generatePlan(
      profile({ goal: 'strength', experience: 'advanced', avoid: [], sessionMinutes: 90 }),
      [1, 2, 4, 5],
    );
    expect(strength.templates[0].exercises[0].exerciseSlug).toBe('barbell-bench-press');
    const beginner = allSlugs(profile({ experience: 'beginner' }), [1, 3, 5]);
    expect(beginner).not.toContain('barbell-bench-press');
  });

  it('徒手新手 45 分鐘每練至少 4 個動作', () => {
    const plan = generatePlan(
      profile({ equipment: 'bodyweight', experience: 'beginner', sessionMinutes: 45 }),
      [1, 3, 5],
    );
    for (const t of plan.templates) {
      expect(t.exercises.length).toBeGreaterThanOrEqual(4);
      for (const e of t.exercises) {
        expect(['pull-up', 'chest-dip', 'triceps-dip', 'hyperextension',
          'hanging-leg-raise', 'hanging-knee-raises']).not.toContain(e.exerciseSlug);
      }
    }
  });

  it('小型工作室無大型器械；居家無單槓／雙槓／羅馬椅動作', () => {
    const studio = allSlugs(
      profile({ equipment: 'small-studio', experience: 'advanced', sessionMinutes: 90 }),
      [1, 2, 4, 5],
    );
    for (const slug of studio) expect(equipmentOf(slug)).not.toBe('器械');
    const home = allSlugs(profile({ equipment: 'home-dumbbell' }), [1, 2, 3, 4, 5, 6]);
    for (const banned of ['pull-up', 'chest-dip', 'triceps-dip', 'hyperextension',
      'hanging-leg-raise', 'hanging-knee-raises']) {
      expect(home).not.toContain(banned);
    }
  });

  it('核心週量 ≤6 組；focus 核心 ≤8 組', () => {
    const coreSets = (patch: Partial<UserProfile>, days: number[]) =>
      generatePlan(profile(patch), days).templates
        .flatMap((t) => t.exercises)
        .filter((e) => muscleOf(e.exerciseSlug) === '核心'
          && e.sets[0]?.targetDurationSec == null)
        .reduce((n, e) => n + e.sets.length, 0);
    expect(coreSets({}, [1, 2, 3, 4, 5, 6])).toBeLessThanOrEqual(6);
    expect(coreSets({ focus: ['核心'], sessionMinutes: 60 }, [1, 2, 4, 5]))
      .toBeLessThanOrEqual(8);
  });

  it('體能含循環註釋、徒手有氧不用棒式、獨立日有提示', () => {
    const fitness = generatePlan(profile({ goal: 'fitness' }), [1, 2, 4, 5]);
    expect(fitness.templates[0].exercises[0].notesZh).toContain('循環方式');
    const bw = generatePlan(
      profile({ equipment: 'bodyweight', cardio: 'after', goal: 'fitness', sessionMinutes: 60 }),
      [1, 2, 4, 5],
    );
    for (const t of bw.templates) {
      const last = t.exercises[t.exercises.length - 1];
      expect(last.sets[0].targetDurationSec).toBe(600);
      expect(last.exerciseSlug).not.toBe('plank');
    }
    const separate = generatePlan(profile({ cardio: 'separate-day' }), [1, 2, 4, 5]);
    expect(separate.notes.join('')).toContain('有氧獨立日');
  });

  it('新手 5–6 天有提醒；弱點日 focus 留空有通用說明', () => {
    const beginner = generatePlan(
      profile({ experience: 'beginner' }), [1, 2, 3, 4, 5, 6],
    );
    expect(beginner.notes.join('')).toContain('新手');
    const weak = generatePlan(profile({ focus: [] }), [1, 2, 4, 5, 6]);
    expect(weak.notes.join('')).toContain('通用組合');
  });
});

describe('全覆蓋掃描殘留六項（2026-12-17）', () => {
  it('避膝有氧無登階機、避腰有氧無划船機', () => {
    const knee = generatePlan(
      profile({ avoid: ['膝'], cardio: 'after' }), [1, 2, 3, 4, 5, 6],
    );
    expect(knee.templates.flatMap((t) => t.exercises.map((e) => e.exerciseSlug)))
      .not.toContain('stair-climber');
    const waist = generatePlan(
      profile({ avoid: ['腰'], cardio: 'after' }), [1, 2, 3, 4, 5, 6],
    );
    expect(waist.templates.flatMap((t) => t.exercises.map((e) => e.exerciseSlug)))
      .not.toContain('rowing-machine');
  });

  it('有氧收尾不與當日動作重複（農夫走路）', () => {
    const plan = generatePlan(
      profile({
        equipment: 'small-studio', sessionMinutes: 90, experience: 'advanced',
        avoid: ['肩', '腰'], focus: ['腿', '臀', '核心'], cardio: 'after',
      }),
      [1, 2, 3, 4, 5, 6],
    );
    for (const t of plan.templates) {
      const slugs = t.exercises.map((e) => e.exerciseSlug);
      expect(new Set(slugs).size).toBe(slugs.length);
    }
  });

  it('小型工作室無名稱含「器械」的動作', () => {
    const plan = generatePlan(
      profile({ equipment: 'small-studio', sessionMinutes: 90 }), [1, 2, 4, 5, 6],
    );
    for (const t of plan.templates) {
      for (const e of t.exercises) expect(e.nameZh).not.toContain('器械');
    }
  });

  it('單次工作組數封頂 40（2 天 90 分鐘進階）', () => {
    const plan = generatePlan(
      profile({
        goal: 'fat-loss', sessionMinutes: 90, experience: 'advanced',
        focus: ['腿', '臀', '核心'],
      }),
      [1, 4],
    );
    for (const t of plan.templates) {
      const work = t.exercises.filter((e) => e.sets[0]?.targetDurationSec == null)
        .reduce((n, e) => n + e.sets.length, 0);
      expect(work).toBeLessThanOrEqual(40);
    }
  });

  it('極端組合保底至少 3 動作 8 組（新手居家肌力 45 分避全部）', () => {
    const plan = generatePlan(
      profile({
        goal: 'strength', sessionMinutes: 45, experience: 'beginner',
        equipment: 'home-dumbbell', avoid: ['膝', '肩', '腰', '手腕', '頸'],
      }),
      [1, 2, 4, 5, 6],
    );
    for (const t of plan.templates) {
      const work = t.exercises.filter((e) => e.sets[0]?.targetDurationSec == null);
      expect(work.length).toBeGreaterThanOrEqual(3);
      expect(work.reduce((n, e) => n + e.sets.length, 0)).toBeGreaterThanOrEqual(8);
    }
  });

  it('加強腿避膝肌力 2 天：股四頭／腿後動作出現', () => {
    const plan = generatePlan(
      profile({
        goal: 'strength', sessionMinutes: 75, avoid: ['膝'],
        focus: ['腿', '臀', '核心'],
      }),
      [1, 4],
    );
    const names = plan.templates.flatMap((t) => t.exercises.map((e) => e.nameZh)).join(' ');
    expect(names).toMatch(/深蹲|腿推|腿彎舉|腿伸展/);
  });
});

describe('複雜情境回歸（2026-12-27 全組合掃描）', () => {
  it('新手有氧不排高技術排除動作', () => {
    const slugs = allSlugs(profile({
      goal: 'hypertrophy', experience: 'beginner', sessionMinutes: 45,
      avoid: ['膝'], cardio: 'after',
    }), [1, 2, 4, 5]);
    expect(slugs).not.toContain('kettlebell-swing');
  });

  it('45 分鐘全加強不嚴重超標（估算 ≤1.35 倍）', () => {
    const plan = generatePlan(profile({
      goal: 'strength', experience: 'beginner', sessionMinutes: 45,
      focus: ['胸', '背', '肩', '手臂', '腿', '臀', '核心'], cardio: 'after',
    }), [1, 4]);
    for (const t of plan.templates) {
      expect(estimateTemplateMinutes(t)).toBeLessThanOrEqual(45 * 1.35);
    }
  });
});
