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
