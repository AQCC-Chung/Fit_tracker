import { describe, expect, it } from 'vitest';
import { parseBackup } from './backup';

const session = { id: 's1', startedAt: '2026-12-16T20:27:00', sets: [] };
const scheduleItem = { id: 'sch1', templateSlug: 'back-triceps', scheduledFor: '2026-12-16T19:00' };

describe('parseBackup', () => {
  it('接受新格式並回傳匯出日期與筆數', () => {
    const parsed = parseBackup({
      version: 1,
      exportedAt: '2026-12-17T01:00:00.000Z',
      sessions: [session],
      schedule: [scheduleItem],
      profile: { bodyWeightKg: 69.9 },
    });
    expect(parsed.sessions).toHaveLength(1);
    expect(parsed.schedule).toHaveLength(1);
    expect(parsed.profile).toBeDefined();
    expect(parsed.exportedAt).toBe('2026-12-17T01:00:00.000Z');
  });

  it('接受舊 guided 格式', () => {
    const parsed = parseBackup({ guided: { sessions: [session], schedule: [scheduleItem] } });
    expect(parsed.sessions).toHaveLength(1);
    expect(parsed.schedule).toHaveLength(1);
    expect(parsed.exportedAt).toBeUndefined();
  });

  it('接受空 sessions 陣列', () => {
    expect(parseBackup({ sessions: [] }).sessions).toEqual([]);
  });

  it.each([
    ['非物件', 'sessions'],
    ['陣列頂層', [session]],
    ['sessions 為物件', { sessions: { s1: session } }],
    ['sessions 為字串', { sessions: 's1' }],
    ['缺少 sessions', { schedule: [] }],
    ['session 非物件', { sessions: ['s1'] }],
    ['session 缺 id', { sessions: [{ startedAt: session.startedAt, sets: [] }] }],
    ['session id 非字串', { sessions: [{ ...session, id: 1 }] }],
    ['session 缺 startedAt', { sessions: [{ id: 's1', sets: [] }] }],
    ['session sets 非陣列', { sessions: [{ ...session, sets: {} }] }],
    ['guided 非物件', { guided: 'x' }],
    ['guided sessions 非陣列', { guided: { sessions: {} } }],
    ['schedule 非陣列', { sessions: [session], schedule: {} }],
    ['schedule 項目缺欄位', { sessions: [session], schedule: [{ id: 'sch1' }] }],
    ['profile 非物件', { sessions: [session], profile: 'x' }],
    ['profile 為陣列', { sessions: [session], profile: [] }],
  ])('拒絕%s', (_name, data) => {
    expect(() => parseBackup(data)).toThrow('檔案格式不正確');
  });
});

describe('parseBackup 深層驗證（2026-12-27）', () => {
  const good = { ...session, status: 'completed' };
  it.each([
    ['sets 含 null', { sessions: [{ ...good, sets: [null] }] }],
    ['sets 重量非數字', { sessions: [{ ...good, sets: [{ exerciseSlug: 'a', setIndex: 0, completedAt: session.startedAt, weightKg: 'abc' }] }] }],
    ['重複 session id', { sessions: [good, good] }],
    ['status 無效', { sessions: [{ ...good, status: 'hacked' }] }],
    ['schedule status 無效', { sessions: [good], schedule: [{ ...scheduleItem, status: 'hacked' }] }],
    ['movedFrom 非陣列', { sessions: [good], schedule: [{ ...scheduleItem, movedFrom: 123 }] }],
    ['trainingDays 非陣列', { sessions: [good], profile: { trainingDays: 'Mon' } }],
  ])('拒絕%s', (_n, data) => {
    expect(() => parseBackup(data)).toThrow('檔案格式不正確');
  });
});
