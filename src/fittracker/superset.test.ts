import { describe, expect, it } from 'vitest';
import { nextCursorAfterSet } from './superset';
import type { SetRecord, TemplateExercise } from './types';

function ex(slug: string, sets: number, group: string | null = null): TemplateExercise {
  return {
    exerciseSlug: slug, nameEn: slug, nameZh: slug, category: '', notesZh: '',
    tempo: '', restSeconds: 60, supersetGroup: group, sortOrder: 0,
    sets: Array.from({ length: sets }, () => ({})),
  } as TemplateExercise;
}

function done(slug: string, setIndex: number): SetRecord {
  return { exerciseSlug: slug, setIndex } as SetRecord;
}

// 截圖情境：動作 5、6 為超級組 A 各 4 組，其後還有動作 7
const plan = [ex('curl', 4, 'A'), ex('overhead', 4, 'A'), ex('abwheel', 4)];

describe('nextCursorAfterSet 超級組輪替', () => {
  it('同輪切到組內下一個動作且不休息', () => {
    const next = nextCursorAfterSet(plan, [done('curl', 0)], 0, 0);
    expect(next).toEqual({ exercise: 1, set: 0, rest: false, finished: false });
  });

  it('整輪完成才休息並進下一輪第一個動作', () => {
    const next = nextCursorAfterSet(plan, [done('curl', 0), done('overhead', 0)], 1, 0);
    expect(next).toEqual({ exercise: 0, set: 1, rest: true, finished: false });
  });

  it('超級組最後一輪完成後進組後動作，不停在原地', () => {
    const sets = [0, 1, 2, 3].flatMap((i) => [done('curl', i), done('overhead', i)]);
    const next = nextCursorAfterSet(plan, sets, 1, 3);
    expect(next).toEqual({ exercise: 2, set: 0, rest: true, finished: false });
  });

  it('手動跳著做、組內進度不齊時仍找未完成者', () => {
    // curl 已做完 4 組、overhead 只做 3 組，補完 overhead 第 4 組後應離開超級組
    const sets = [0, 1, 2, 3].map((i) => done('curl', i))
      .concat([0, 1, 2, 3].map((i) => done('overhead', i)));
    const next = nextCursorAfterSet(plan, sets, 1, 3);
    expect(next.exercise).toBe(2);
  });

  it('一般動作維持原行為', () => {
    const plain = [ex('press', 4), ex('fly', 3)];
    expect(nextCursorAfterSet(plain, [done('press', 0)], 0, 0))
      .toEqual({ exercise: 0, set: 1, rest: true, finished: false });
    expect(nextCursorAfterSet(plain, [done('press', 3)], 0, 3))
      .toEqual({ exercise: 1, set: 0, rest: true, finished: false });
    expect(nextCursorAfterSet(plain, [0,1,2,3].map(i=>done('press',i)).concat([0,1,2].map(i=>done('fly',i))), 1, 2).finished).toBe(true);
  });
});

describe('加組後回到未完成處', () => {
  it('跳回已完成動作加一組做完後，回到下一個動作未完成的組', () => {
    const plain = [ex('press', 5), ex('fly', 3)];
    const sets = [0, 1, 2, 3, 4].map((i) => done('press', i)).concat([done('fly', 0)]);
    const next = nextCursorAfterSet(plain, sets, 0, 4);
    expect(next).toEqual({ exercise: 1, set: 1, rest: true, finished: false });
  });

  it('全部都完成時回報 finished，不停在已完成組', () => {
    const plain = [ex('press', 2), ex('fly', 1)];
    const sets = [done('press', 0), done('press', 1), done('fly', 0)];
    expect(nextCursorAfterSet(plain, sets, 0, 1).finished).toBe(true);
  });
});

describe('超級組循環優化（2026-12-27 模擬發現）', () => {
  it('先跳 B 開輪，下一輪維持 B 先，不連做 A 兩組', () => {
    const sets = [done('overhead', 0), done('curl', 0)];
    expect(nextCursorAfterSet(plan, sets, 0, 0))
      .toEqual({ exercise: 1, set: 1, rest: true, finished: false });
  });

  it('組員不相鄰時，中間動作不被跳過、不提早 finished', () => {
    const p = [ex('a', 2, 'S'), ex('x', 2), ex('b', 2, 'S')];
    const sets = [done('a', 0), done('b', 0), done('a', 1), done('b', 1)];
    expect(nextCursorAfterSet(p, sets, 2, 1))
      .toEqual({ exercise: 1, set: 0, rest: true, finished: false });
  });

  it('更正舊組後回到未完成進度，不誤報全部完成', () => {
    const sets = [done('curl', 0), done('overhead', 0), done('curl', 1), done('overhead', 1)];
    const next = nextCursorAfterSet(plan, sets, 0, 0);
    expect(next.finished).toBe(false);
    expect(next).toEqual({ exercise: 0, set: 2, rest: false, finished: false });
  });

  it('三人組與不等組數完整循環不漏組', () => {
    for (const p of [
      [ex('a', 3, 'S'), ex('b', 3, 'S'), ex('c', 3, 'S'), ex('d', 2)],
      [ex('a', 4, 'S'), ex('b', 2, 'S'), ex('c', 2)],
      [ex('a', 2, 'S'), ex('b', 4, 'S'), ex('c', 2)],
    ]) {
      const sets: SetRecord[] = [];
      let e = 0; let s = 0;
      for (let i = 0; i < 40; i++) {
        sets.push(done(p[e].exerciseSlug, s));
        const n = nextCursorAfterSet(p, sets, e, s);
        if (n.finished) break;
        e = n.exercise; s = n.set;
      }
      expect(sets.length).toBe(p.reduce((sum, x) => sum + x.sets.length, 0));
      expect(new Set(sets.map((x) => `${x.exerciseSlug}#${x.setIndex}`)).size).toBe(sets.length);
    }
  });
});
