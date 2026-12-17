import React, { useMemo, useState } from 'react';
import { loadProfile, type TrainingDay } from './profile';
import { trainingDaysForWeekdays } from './schedule';
import type { Template } from './types';

/**
 * 排程編輯器：改每週訓練日（星期多選）與訓練時間。
 * 課表依現有順序輪替對應到新星期，預覽確認後儲存；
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
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const previewDays = trainingDaysForWeekdays(profile.trainingDays, weekdays);
  const titleOf = (slug: string) =>
    templates.find((t) => t.slug === slug)?.titleZh ?? slug;
  const canSave = weekdays.length >= 1 && /^\d{2}:\d{2}$/.test(time);

  const toggleWeekday = (d: number) => {
    setWeekdays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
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
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">課表對應預覽</p>
          {previewDays.length === 0 && (
            <p className="text-xs font-bold text-slate-400">尚未選擇訓練日</p>
          )}
          {previewDays.map((d) => (
            <p key={d.weekday} className="text-sm font-bold text-slate-700 flex justify-between">
              <span>週{WEEKDAY_LABELS[d.weekday]} {time}</span>
              <span>
                {titleOf(d.templateSlug)}
                {d.optional && <span className="ml-2 text-xs text-amber-600">選修</span>}
              </span>
            </p>
          ))}
          <p className="text-[10px] text-slate-400">
            課表依現有順序輪替對應；天數比課表多時從第一份重新輪替，天數較少時後段課表不排入。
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
