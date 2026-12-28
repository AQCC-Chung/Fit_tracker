import React, { useRef, useState } from 'react';
import { loadEffectsEnabled } from './effects';
import {
  generatePlan, saveGeneratedTemplates, type GeneratedPlan,
} from './generator';
import { generateSchedule, scheduleKey } from './logic';
import {
  hasSavedProfile, loadProfile, NEUTRAL_PROFILE, saveProfile, weeklyPlanFromProfile, type UserProfile,
} from './profile';
import { loadSchedule, saveSchedule } from './store';
import { getSupabase } from './supabaseClient';
import { displayToKg, kgToDisplay, loadUnit } from './units';

/**
 * 問卷產生課表：填答 → 預覽 → 按「套用課表」才寫入。
 * 套用會取代目前課表按鈕與未來排程；舊訓練紀錄不受影響。
 */

const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六'];
const AVOID_OPTIONS = ['膝', '肩', '腰', '手腕', '頸'];
const FOCUS_OPTIONS = ['胸', '背', '肩', '手臂', '腿', '臀', '核心'];

const GOALS: { value: UserProfile['goal']; label: string }[] = [
  { value: 'hypertrophy', label: '增肌' },
  { value: 'fat-loss', label: '減脂保肌' },
  { value: 'strength', label: '肌力' },
  { value: 'fitness', label: '體能' },
];
const EXPERIENCE: { value: UserProfile['experience']; label: string }[] = [
  { value: 'beginner', label: '新手（<1 年）' },
  { value: 'intermediate', label: '中階（1–3 年）' },
  { value: 'advanced', label: '進階（3 年+）' },
];
const EQUIPMENT: { value: UserProfile['equipment']; label: string }[] = [
  { value: 'full-gym', label: '大型健身房' },
  { value: 'small-studio', label: '小型工作室' },
  { value: 'home-dumbbell', label: '居家啞鈴' },
  { value: 'bodyweight', label: '徒手' },
];
const CARDIO: { value: UserProfile['cardio']; label: string }[] = [
  { value: 'none', label: '不要' },
  { value: 'after', label: '訓練後 10–20 分' },
  { value: 'separate-day', label: '獨立日' },
];

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="space-y-2">
    <p className="text-[11px] font-extrabold ft-sub uppercase tracking-widest ml-1">{title}</p>
    {children}
  </div>
);

function ChipRow<T extends string | number>(props: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {props.options.map((o) => (
        <button
          key={String(o.value)}
          onClick={() => props.onChange(o.value)}
          className={`px-3 py-2 rounded-xl text-xs font-extrabold transition-all ${
            props.value === o.value
              ? 'ft-accent'
              : 'ft-card-bg ft-sub border ft-border'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const MultiChips: React.FC<{
  options: string[];
  value: string[];
  onChange: (v: string[]) => void;
}> = ({ options, value, onChange }) => (
  <div className="flex flex-wrap gap-2">
    {options.map((o) => {
      const active = value.includes(o);
      return (
        <button
          key={o}
          aria-pressed={active}
          onClick={() => onChange(active ? value.filter((v) => v !== o) : [...value, o])}
          className={`px-3 py-2 rounded-xl text-xs font-extrabold transition-all ${
            active ? 'ft-accent' : 'ft-card-bg ft-sub border ft-border'
          }`}
        >
          {o}
        </button>
      );
    })}
  </div>
);

/** 套用產生課表：本機 profile＋課表、未來排程重產，登入時同步 Supabase。 */
async function applyPlan(form: UserProfile, plan: GeneratedPlan): Promise<string> {
  const nextProfile: UserProfile = { ...form, trainingDays: plan.trainingDays };
  saveProfile(nextProfile);
  saveGeneratedTemplates(plan.templates);

  // 清除未來未完成排程，依新訓練日重產未來 4 週
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const kept = loadSchedule().filter(
    (s) => !(s.status === 'planned' && s.scheduledFor.slice(0, 10) >= todayStr),
  );
  const added = generateSchedule(
    today, 4, new Set(kept.map(scheduleKey)),
    weeklyPlanFromProfile(nextProfile), nextProfile.trainingTime,
  );
  saveSchedule([...kept, ...added].sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor)));

  // 登入時 upsert 至 Supabase（templates 衝突鍵 user_id+slug）
  try {
    const supabase = getSupabase();
    const { data } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
    if (!supabase || !data.user) return '已套用至本機（未登入，雲端未同步）';
    const userId = data.user.id;
    await supabase.from('profiles').upsert({
      user_id: userId,
      body_weight_kg: nextProfile.bodyWeightKg,
      height_cm: nextProfile.heightCm,
      age: nextProfile.age,
      sex: nextProfile.sex,
      goal: nextProfile.goal,
      session_minutes: nextProfile.sessionMinutes,
      experience: nextProfile.experience,
      equipment: nextProfile.equipment,
      avoid: nextProfile.avoid,
      focus: nextProfile.focus,
      cardio: nextProfile.cardio,
      training_days: nextProfile.trainingDays,
      training_time: nextProfile.trainingTime,
    });
    const { data: tplRows, error: tplError } = await supabase
      .from('templates')
      .upsert(
        plan.templates.map((t) => ({
          user_id: userId, slug: t.slug, title: t.title, title_zh: t.titleZh,
        })),
        { onConflict: 'user_id,slug' },
      )
      .select('id, slug');
    if (tplError || !tplRows) return '已套用至本機；雲端課表同步失敗，之後可重新套用';
    const idBySlug = new Map(tplRows.map((r) => [r.slug, r.id]));
    await supabase.from('template_exercises').delete()
      .in('template_id', tplRows.map((r) => r.id));
    const { error: exError } = await supabase.from('template_exercises').insert(
      plan.templates.flatMap((t) => t.exercises.map((e) => ({
        user_id: userId,
        template_id: idBySlug.get(t.slug),
        exercise_slug: e.exerciseSlug,
        name_en: e.nameEn,
        name_zh: e.nameZh,
        category: e.category,
        notes_zh: e.notesZh,
        tempo: e.tempo,
        rest_seconds: e.restSeconds,
        superset_group: e.supersetGroup,
        sort_order: e.sortOrder,
        planned_sets: e.sets,
      }))),
    );
    return exError
      ? '已套用至本機；雲端動作明細同步失敗，之後可重新套用'
      : '已套用並同步至雲端';
  } catch {
    return '已套用至本機；雲端同步失敗，之後可重新套用';
  }
}

const QuestionnaireModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [form, setForm] = useState<UserProfile>(() => (hasSavedProfile() ? loadProfile() : NEUTRAL_PROFILE));
  const [dayCount, setDayCount] = useState<number>(() =>
    Math.min(6, Math.max(2, loadProfile().trainingDays.length || 3)));
  const [weekdays, setWeekdays] = useState<number[]>(() =>
    loadProfile().trainingDays.map((d) => d.weekday));
  const [preview, setPreview] = useState<GeneratedPlan | null>(null);
  const unit = loadUnit();
  const [bodyWeightText, setBodyWeightText] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [applying, setApplying] = useState(false);
  const [celebrating, setCelebrating] = useState(0);
  const previewRef = useRef<HTMLDivElement>(null);

  const handleGenerate = () => {
    setPreview(generatePlan(form, weekdays));
    if (loadEffectsEnabled()) {
      setCelebrating((n) => n + 1);
      window.setTimeout(() => setCelebrating(0), 2600);
    }
    window.setTimeout(() => {
      previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 350);
  };

  const update = (patch: Partial<UserProfile>) => {
    setForm((f) => ({ ...f, ...patch }));
    setPreview(null);
  };

  const toggleWeekday = (d: number) => {
    setWeekdays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort()));
    setPreview(null);
  };

  const canGenerate = weekdays.length === dayCount;

  const handleApply = async () => {
    if (!preview) return;
    setApplying(true);
    const result = await applyPlan(form, preview);
    setMsg(`${result}，即將重新整理…`);
    window.setTimeout(() => window.location.reload(), 1200);
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div
        className="ft-sheet ft-bg w-full max-w-md h-[92vh] sm:h-auto sm:max-h-[92vh] rounded-t-[2rem] sm:rounded-[2rem] shadow-2xl p-6 space-y-5 overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center px-1">
          <h2 className="text-xl font-extrabold ft-text">問卷產生課表</h2>
          <button onClick={onClose} aria-label="關閉" className="w-8 h-8 rounded-full ft-muted-bg ft-sub flex items-center justify-center">
            ✕
          </button>
        </div>

        <p className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-100 rounded-2xl p-3">
          產生後先預覽，按「套用課表」才會寫入。套用會取代目前課表按鈕與未來排程，
          舊訓練紀錄不受影響。
        </p>

        <Section title="目標">
          <ChipRow options={GOALS} value={form.goal} onChange={(v) => update({ goal: v })} />
        </Section>

        <Section title="每週天數">
          <ChipRow
            options={[2, 3, 4, 5, 6].map((n) => ({ value: n, label: `${n} 天` }))}
            value={dayCount}
            onChange={(n) => { setDayCount(n); setPreview(null); }}
          />
        </Section>

        <Section title={`星期幾（已選 ${weekdays.length}／${dayCount}）`}>
          <div className="flex gap-2">
            {WEEKDAY_LABELS.map((label, d) => (
              <button
                key={d}
                aria-pressed={weekdays.includes(d)}
                onClick={() => toggleWeekday(d)}
                className={`flex-1 py-2 rounded-xl text-xs font-extrabold transition-all ${
                  weekdays.includes(d)
                    ? 'ft-accent'
                    : 'ft-card-bg ft-sub border ft-border'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {!canGenerate && (
            <p className="text-[11px] font-extrabold text-rose-500">勾選數量須等於每週天數</p>
          )}
        </Section>

        {form.experience === 'beginner' && dayCount >= 5 && (
          <p className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-100 rounded-2xl p-3">
            提醒：新手每週 {dayCount} 天恢復壓力較大，建議先以 3–4 天建立習慣；仍可照此產生。
          </p>
        )}

        <Section title="單次時長">
          <ChipRow
            options={([45, 60, 75, 90] as const).map((n) => ({ value: n, label: `${n} 分鐘` }))}
            value={form.sessionMinutes}
            onChange={(v) => update({ sessionMinutes: v })}
          />
        </Section>

        <Section title="經驗">
          <ChipRow options={EXPERIENCE} value={form.experience} onChange={(v) => update({ experience: v })} />
        </Section>

        <Section title="器材環境">
          <ChipRow options={EQUIPMENT} value={form.equipment} onChange={(v) => update({ equipment: v })} />
        </Section>

        <Section title="避開部位（傷病）">
          <MultiChips options={AVOID_OPTIONS} value={form.avoid} onChange={(v) => update({ avoid: v })} />
        </Section>

        <Section title="加強部位">
          <MultiChips options={FOCUS_OPTIONS} value={form.focus} onChange={(v) => update({ focus: v })} />
        </Section>

        <Section title="有氧">
          <ChipRow options={CARDIO} value={form.cardio} onChange={(v) => update({ cardio: v })} />
        </Section>

        <Section title="體態（預填個人檔案）">
          <div className="grid grid-cols-4 gap-2">
            {([
              { label: `體重 ${unit}`, key: 'bodyWeightKg' },
              { label: '身高 cm', key: 'heightCm' },
              { label: '年齡', key: 'age' },
            ] as const).map((item) => (
              <label key={item.key} className="space-y-1">
                <span className="text-[11px] font-extrabold ft-sub">{item.label}</span>
                <input
                  type="number"
                  inputMode="decimal"
                  value={item.key === 'bodyWeightKg'
                    ? (bodyWeightText ?? (form.bodyWeightKg ? String(kgToDisplay(form.bodyWeightKg, unit)) : ''))
                    : (form[item.key] || '')}
                  onChange={(e) => {
                    if (item.key === 'bodyWeightKg') {
                      setBodyWeightText(e.target.value);
                      update({ bodyWeightKg: displayToKg(Number(e.target.value) || 0, unit) });
                    } else {
                      update({ [item.key]: Number(e.target.value) });
                    }
                  }}
                  className="w-full ft-card-bg border-2 ft-border p-2 rounded-xl text-sm font-extrabold ft-text text-center focus:outline-none focus:ft-border-accent"
                />
              </label>
            ))}
            <label className="space-y-1">
              <span className="text-[11px] font-extrabold ft-sub">性別</span>
              <select
                value={form.sex}
                onChange={(e) => update({ sex: e.target.value as UserProfile['sex'] })}
                className="w-full ft-card-bg border-2 ft-border p-2 rounded-xl text-sm font-extrabold ft-text text-center focus:outline-none focus:ft-border-accent"
              >
                <option value="male">男</option>
                <option value="female">女</option>
                <option value="other">其他</option>
              </select>
            </label>
          </div>
        </Section>

        <button
          disabled={!canGenerate}
          onClick={handleGenerate}
          className="w-full p-3 ft-accent rounded-2xl text-sm font-extrabold disabled:opacity-40"
        >
          產生課表預覽
        </button>

        {celebrating > 0 && (
          <>
            <style>{`
              @keyframes ft-gen-rise {
                0% { transform: translateY(0) scale(0.6); opacity: 0; }
                15% { opacity: 1; }
                100% { transform: translateY(-42vh) scale(1.15); opacity: 0; }
              }
              @keyframes ft-gen-toast {
                0% { transform: translate(-50%, 16px) scale(0.92); opacity: 0; }
                12% { transform: translate(-50%, 0) scale(1); opacity: 1; }
                85% { transform: translate(-50%, 0) scale(1); opacity: 1; }
                100% { transform: translate(-50%, -10px) scale(0.97); opacity: 0; }
              }
              .ft-gen-particle { animation: ft-gen-rise 1.9s ease-out forwards; }
              .ft-gen-toast { animation: ft-gen-toast 2.6s ease-out forwards; }
              @media (prefers-reduced-motion: reduce) {
                .ft-gen-particle, .ft-gen-toast { animation: none; }
              }
            `}</style>
            <div className="pointer-events-none fixed inset-0 z-[130]" aria-hidden="true">
              {Array.from({ length: 18 }).map((_, i) => (
                <span
                  key={`${celebrating}-${i}`}
                  className="ft-gen-particle absolute bottom-24 text-2xl"
                  style={{
                    left: `${6 + (i * 53) % 88}%`,
                    animationDelay: `${(i % 6) * 0.09}s`,
                  }}
                >
                  {i % 3 === 0 ? '✨' : i % 3 === 1 ? '💪' : '🎉'}
                </span>
              ))}
            </div>
            <div
              role="status"
              className="ft-gen-toast pointer-events-none fixed left-1/2 bottom-28 z-[131] -translate-x-1/2 whitespace-nowrap ft-hero rounded-full px-5 py-3 text-sm font-extrabold shadow-2xl"
            >
              🎉 課表已產生了，請往下滑瀏覽 ↓
            </div>
          </>
        )}

        {preview && (
          <div ref={previewRef} className="space-y-3 scroll-mt-4">
            {preview.templates.map((t, i) => (
              <div key={t.slug} className="ft-card-bg p-4 rounded-3xl border ft-border space-y-2">
                <p className="text-sm font-extrabold ft-text">
                  週{WEEKDAY_LABELS[preview.trainingDays[i].weekday]}｜{t.titleZh}
                  {preview.trainingDays[i].optional && (
                    <span className="text-[11px] ft-sub">（選修）</span>
                  )}
                  <span className="text-[11px] ft-sub">
                    {' '}共 {t.exercises
                      .filter((e) => e.sets[0]?.targetDurationSec == null)
                      .reduce((n, e) => n + e.sets.length, 0)} 組
                    {t.exercises.some((e) => e.sets[0]?.targetDurationSec != null)
                      && '＋有氧 10 分鐘'}
                  </span>
                </p>
                <ul className="space-y-1">
                  {t.exercises.map((e) => (
                    <li key={e.sortOrder} className="text-xs ft-sub flex justify-between">
                      <span>{e.nameZh}</span>
                      <span className="font-extrabold ft-sub">
                        {e.sets[0]?.targetDurationSec
                          ? `${Math.round(e.sets[0].targetDurationSec / 60)} 分鐘`
                          : `${e.sets.length} 組 × ${e.sets[0]?.targetReps} 下`}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {preview.notes.map((n) => (
              <p key={n} className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-100 rounded-2xl p-3">
                {n}
              </p>
            ))}
            <p className="text-[11px] ft-sub">
              起始重量不預填：第一週以 RPE 7 找重量，之後依紀錄自動預填＋雙重漸進。
            </p>
            <button
              disabled={applying}
              onClick={() => void handleApply()}
              className="w-full p-3 ft-hero rounded-2xl text-sm font-extrabold disabled:opacity-50"
            >
              {applying ? '套用中…' : '套用課表'}
            </button>
          </div>
        )}
        {msg && <p className="text-[11px] font-extrabold ft-success-text">{msg}</p>}
      </div>
    </div>
  );
};

export default QuestionnaireModal;
