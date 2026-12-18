import type { SetRecord, TemplateExercise } from './types';

export interface NextCursor {
  exercise: number;
  set: number;
  /** 本組完成後是否啟動休息計時（超級組同輪內不休息，整輪完成才休息） */
  rest: boolean;
  /** 是否已無下一個動作（全部完成） */
  finished: boolean;
}

/**
 * 完成一組後計算下一個游標位置。
 * 一般動作：同動作下一組，滿了進下一個動作。
 * 超級組：同輪（相同 setIndex）依序輪替組內動作，組內不休息；
 * 整輪完成才休息並進下一輪；組內全部完成後進組後第一個動作。
 * doneSets 須包含剛完成的這一組。
 */
export function nextCursorAfterSet(
  plan: TemplateExercise[],
  doneSets: SetRecord[],
  curExercise: number,
  curSet: number,
): NextCursor {
  const done = (exIdx: number, setIdx: number) =>
    doneSets.some((s) => s.exerciseSlug === plan[exIdx].exerciseSlug && s.setIndex === setIdx);
  // 目標位置已完成（例如跳回舊動作加一組、做完後）→ 回到全課表第一個未完成的組
  const resolve = (next: NextCursor): NextCursor => {
    if (next.finished || !done(next.exercise, next.set)) return next;
    for (let i = 0; i < plan.length; i++) {
      for (let j = 0; j < plan[i].sets.length; j++) {
        if (!done(i, j)) return { ...next, exercise: i, set: j };
      }
    }
    return resolve({ exercise: curExercise, set: plan[curExercise].sets.length, rest: false, finished: true });
  };
  const group = plan[curExercise].supersetGroup;
  if (!group) {
    if (curSet + 1 < plan[curExercise].sets.length) {
      return resolve({ exercise: curExercise, set: curSet + 1, rest: true, finished: false });
    }
    if (curExercise + 1 < plan.length) {
      return resolve({ exercise: curExercise + 1, set: 0, rest: true, finished: false });
    }
    return resolve({ exercise: curExercise, set: plan[curExercise].sets.length, rest: false, finished: true });
  }
  const members = plan
    .map((e, i) => (e.supersetGroup === group ? i : -1))
    .filter((i) => i >= 0);
  // 同輪：組內下一個尚未完成本輪的動作（不休息）
  const pos = members.indexOf(curExercise);
  for (const idx of [...members.slice(pos + 1), ...members.slice(0, pos)]) {
    if (curSet < plan[idx].sets.length && !done(idx, curSet)) {
      return resolve({ exercise: idx, set: curSet, rest: false, finished: false });
    }
  }
  // 整輪完成：進下一輪第一個未完成的動作（休息）
  const nextRound = curSet + 1;
  for (const idx of members) {
    if (nextRound < plan[idx].sets.length && !done(idx, nextRound)) {
      return resolve({ exercise: idx, set: nextRound, rest: true, finished: false });
    }
  }
  // 超級組全部完成：進組後第一個動作
  const after = Math.max(...members) + 1;
  if (after < plan.length) {
    return resolve({ exercise: after, set: 0, rest: true, finished: false });
  }
  return resolve({ exercise: curExercise, set: plan[curExercise].sets.length, rest: false, finished: true });
}
