import { describe, expect, it } from 'vitest';
import { isDumbbellPairSlug } from './library';

describe('isDumbbellPairSlug', () => {
  it('雙啞鈴動作回 true', () => {
    for (const slug of [
      'dumbbell-incline-bench-press', 'dumbbell-bench-press',
      'dumbbell-lateral-raises', 'dumbbell-seated-shoulder-press',
      'incline-db-curl', 'farmer-carry', 'dumbbell-romanian-deadlift',
    ]) expect(isDumbbellPairSlug(slug)).toBe(true);
  });
  it('單顆啞鈴與非啞鈴動作回 false', () => {
    for (const slug of [
      'dumbbell-one-arm-row', 'dumbbell-one-arm-seated-preacher-curl',
      'concentration-curl', 'goblet-squat', 'dumbbell-hip-thrust',
      'dumbbell-russian-twist', 'barbell-bench-press', 'lat-pulldown',
    ]) expect(isDumbbellPairSlug(slug)).toBe(false);
  });
});

import {
  addCustomExercise, buildLibrary, completeCustomExercise,
  findExerciseByName, loadCustomExercises, validateExerciseEntry,
} from './library';
import { SEED_TEMPLATES } from './seedData';

describe('新增動作補齊流程', () => {
  const library = buildLibrary(SEED_TEMPLATES.flatMap((t) => t.exercises));

  it('別名對應既有完整動作，不建重複 custom', () => {
    expect(findExerciseByName(library, '腿部伸展機')?.slug).toBe('seated-leg-extension');
    expect(findExerciseByName(library, '腿部彎舉機')?.slug).toBe('seated-leg-curl');
    expect(findExerciseByName(library, '軀幹旋轉機')?.slug).toBe('torso-rotation-machine');
    const entry = addCustomExercise('腿部伸展機', '腿', '器械', library);
    expect(entry.slug).toBe('seated-leg-extension');
    expect(validateExerciseEntry(entry)).toEqual([]);
  });

  it('自建動作欄位完整，器材依名稱推斷', () => {
    const machine = completeCustomExercise('臀推機', '腿');
    expect(machine.equipment).toBe('器械');
    expect(validateExerciseEntry(machine)).toEqual([]);
    const cable = completeCustomExercise('滑輪側平舉', '肩');
    expect(cable.equipment).toBe('滑輪');
    expect(validateExerciseEntry(cable)).toEqual([]);
    const explicit = completeCustomExercise('某動作', '背', '啞鈴');
    expect(explicit.equipment).toBe('啞鈴');
  });

  it('缺欄位被 validate 擋下', () => {
    expect(validateExerciseEntry({ slug: 'x', nameZh: 'x' })).toContain('equipment');
    expect(validateExerciseEntry({
      slug: 'x', nameZh: 'x', nameEn: 'x', muscle: '腿', pattern: '自建動作',
      equipment: '', restSeconds: 90, defaultReps: 10, weightMode: 'external',
    })).toEqual(expect.arrayContaining(['pattern', 'equipment']));
  });

  it('本機舊半成品讀取時自動補齊', () => {
    localStorage.setItem('ft2_custom_exercises', JSON.stringify([{
      slug: 'custom-old', nameZh: '腿部伸展機', nameEn: '腿部伸展機', muscle: '腿',
      pattern: '自建動作', equipment: '', restSeconds: 90, defaultReps: 10,
      weightMode: 'external', template: null,
    }]));
    const loaded = loadCustomExercises();
    expect(loaded).toHaveLength(1);
    expect(validateExerciseEntry(loaded[0])).toEqual([]);
    expect(loaded[0].equipment).toBe('器械');
    localStorage.removeItem('ft2_custom_exercises');
  });

  it('動作庫全部條目欄位完整', () => {
    for (const e of library) {
      expect(validateExerciseEntry(e), e.slug).toEqual([]);
    }
  });
});
