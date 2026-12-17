import React, { useMemo, useState } from 'react';
import { loadProfile, type TrainingDay } from './profile';
import { buildTrainingDays, type DayAssignment } from './schedule';
import type { Template } from './types';

/**
 * 排程編輯器：改每週訓練日（星期多選）、訓練時間，
 * 以及每一天要練哪一份課表（逐日下拉選擇，可重複、可標選修）。
 * 儲存會清未來未完成排程並重產 4 週（已完成／進行中不動），由父層執行與同步。
 */

const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六'];
// 顯示順序週一到週日
const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

interface Props {
  templates: Template[];
  onClose: () => void;
  /** 回傳結果訊息（本機套用與雲端同步狀態） */
  onSave: (trainingDays: TrainingDay[], trainingTime: string) => Promise<string>;
}

const ScheduleEditorModal: React.FC<Props> = ({ templates, onClose, onSave }) => {
  const profile = useMemo(() => loadProfile(), []);
  const [weekdays, setWeekdays] = useState<number[]>(
    () => profile.trainingDays.map((d) => d.weekday),
  );
  const [time, setTime] = useState(profile.trainingTime);
  // 逐日課表對應：初始值為現行設定；取消星期不清除，選回時保留原對應
  const [assignments, setAssignments] = useState<Record<number, DayAssignment>>(() =>
    Object.fromEntries(profile.trainingDays.map((d) => [
      d.weekday,
      { templateSlug: d.templateSlug, optional: d.optional },
    ])),
  );
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const previewDays = buildTrainingDays(weekdays, assignments, profile.trainingDays);
  const titleOf = (slug: string) =>
    templates.find((t) => t.slug === slug)?.titleZh ?? slug;
  const canSave = weekdays.length >= 1 && /^\d{2}:\d{2}$/.test(time);

  const toggleWeekday = (d: number) => {
    if (weekdays.includes(d)) {
      setWeekdays(weekdays.filter((x) => x !== d));
    } else {
      setWeekdays([...weekdays, d]);
      // 新加入的星期若無既有對應，預設給尚未排入的課表（沒有則第一份），之後可再改
      if (!assignments[d] && templates.length) {
        const used = new Set(
          weekdays.map((w) => assignments[w]?.templateSlug).filter(Boolean),
        );
        const unused = templates.find((t) => !used.has(t.slug)) ?? templates[0];
        setAssignments({ ...assignments, [d]: { templateSlug: unused.slug, optional: false } });
      }
    }
    setMsg('');
  };

  const setAssignment = (weekday: number, patch: Partial<DayAssignment>) => {
    const current = assignments[weekday]
      ?? previewDays.find((d) => d.weekday === weekday)
      ?? { templateSlug: templates[0]?.slug ?? '', optional: false };
    setAssignments({ ...assignments, [weekday]: { ...current, ...patch } });
    setMsg('');
  };

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    const result = await onSave(previewDays, time);
    setMsg(result);
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-slate-900/40 backdrop-blur-sm" onClick={onClose}>
      <div
        className="bg-slate-50 w-full max-w-md rounded-t-[2.5rem] sm:rounded-[2.5rem] shadow-2xl p-6 space-y-5 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center px-1">
          <h2 className="text-xl font-black text-slate-800">編輯排程</h2>
          <button onClick={onClose} aria-label="關閉" className="w-8 h-8 rounded-full bg-slate-200 text-slate-500 flex items-center justify-center">
            ✕
          </button>
        </div>

        <div className="space-y-2">
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">
            每週訓練日（已選 {weekdays.length} 天）
          </p>
          <div className="flex gap-2">
            {WEEKDAY_ORDER.map((d) => (
              <button
                key={d}
                aria-pressed={weekdays.includes(d)}
                onClick={() => toggleWeekday(d)}
                className={`flex-1 py-2 rounded-xl text-xs font-black transition-all ${
                  weekdays.includes(d)
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white text-slate-500 border border-slate-200'
                }`}
              >
                {WEEKDAY_LABELS[d]}
              </button>
            ))}
          </div>
          {weekdays.length === 0 && (
            <p className="text-[10px] font-black text-rose-500">至少選一天</p>
          )}
        </div>

        <div className="space-y-2">
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">訓練時間</p>
          <input
            type="time"
            value={time}
            onChange={(e) => { setTime(e.target.value); setMsg(''); }}
            className="w-full bg-white border-2 border-slate-100 p-3 rounded-2xl text-sm font-black text-slate-700 text-center focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div className="bg-white p-4 rounded-3xl border border-slate-100 space-y-2">
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">每一天練哪份課表</p>
          {previewDays.length === 0 && (
            <p className="text-xs font-bold text-slate-400">尚未選擇訓練日</p>
          )}
          {previewDays.map((d) => (
            <div key={d.weekday} className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-700 w-20 shrink-0">
                週{WEEKDAY_LABELS[d.weekday]} {time}
              </span>
              <select
                aria-label={`週${WEEKDAY_LABELS[d.weekday]}課表`}
                value={d.templateSlug}
                onChange={(e) => setAssignment(d.weekday, { templateSlug: e.target.value })}
                className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-xl px-2 py-2 text-sm font-bold text-slate-700 focus:outline-none focus:border-indigo-500"
              >
                {!templates.some((t) => t.slug === d.templateSlug) && (
                  <option value={d.templateSlug}>{titleOf(d.templateSlug)}</option>
                )}
                {templates.map((t) => (
                  <option key={t.slug} value={t.slug}>{t.titleZh}</option>
                ))}
              </select>
              <button
                aria-pressed={d.optional}
                onClick={() => setAssignment(d.weekday, { optional: !d.optional })}
                className={`shrink-0 px-2 py-2 rounded-xl text-xs font-black transition-all ${
                  d.optional
                    ? 'bg-amber-100 text-amber-700 border border-amber-200'
                    : 'bg-white text-slate-400 border border-slate-200'
                }`}
              >
                選修
              </button>
            </div>
          ))}
          <p className="text-[10px] text-slate-400">
            每一天可自行選擇課表，同一份課表可排多天；標記「選修」的天不練也不算缺席。
          </p>
        </div>

        <p className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-100 rounded-2xl p-3">
          儲存後會清除未來未完成排程（含單次移動／跳過的例外），依新設定重產未來 4 週；
          已完成與進行中的訓練不受影響。
        </p>

        <button
          disabled={!canSave || saving}
          onClick={() => void handleSave()}
          className="w-full p-3 bg-indigo-600 text-white rounded-2xl text-sm font-black disabled:opacity-40"
        >
          {saving ? '儲存中…' : '儲存排程設定'}
        </button>
        {msg && <p className="text-[11px] font-black text-emerald-600">{msg}</p>}
      </div>
    </div>
  );
};

export default ScheduleEditorModal;
