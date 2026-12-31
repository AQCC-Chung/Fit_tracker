import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Line, XAxis, YAxis, Tooltip, ResponsiveContainer,
  BarChart, Bar, CartesianGrid, ComposedChart, Legend,
} from 'recharts';
import { EXTRA_EXERCISES, SEED_TEMPLATES } from './seedData';
import type {
  ScheduledSession, SetRecord, SetType, Template, TemplateExercise, WorkoutSession,
} from './types';
import {
  autoFinishEndedAt, computePRs, effectiveWeightKg, generateSchedule,
  lastSetsForExercise, prefillPlanFromHistory, propagateSetToRemaining,
  sessionDate, sessionDateStr, sessionDurationMin, setVolumeKg, shouldAutoFinish, weeklyStats,
} from './logic';
import {
  flushSyncQueue, loadQueue, loadSchedule, loadSessions, pullRemoteSessions,
  queueSessionSync, saveQueue, saveSchedule, saveSessions, syncScheduleToSupabase, uuid,
} from './store';
import {
  moveScheduledSession, rebuildFutureSchedule, restoreScheduledSession,
  scheduleExclusionKeys, skipScheduledSession,
} from './schedule';
import ScheduleEditorModal from './ScheduleEditorModal';
import QuestionnaireModal from './QuestionnaireModal';
import { getSupabase, isSupabaseConfigured, pendingPasswordSetup } from './supabaseClient';
import { loadEffectsEnabled } from './effects';
import { loadAutoFinishMin, loadRestVibrate, loadShowRpe } from './settings';
import {
  loadBodyWeightKg, loadProfile, saveProfile, weeklyPlanFromProfile,
  type TrainingDay,
} from './profile';
import {
  EXERCISE_ALIASES, MUSCLE_GROUPS, addCustomExercise, buildLibrary, loadCustomExercises,
  similarExercises, toTemplateExercise,
  weightModeForSlug, isDumbbellPairSlug,
  type LibraryExercise, type MuscleGroup,
} from './library';
import { loadGeneratedTemplates } from './generator';
import { nextCursorAfterSet } from './superset';
import {
  convertInputValue, displayToKg, fmtWeight, kgToDisplay, loadUnit, prefillWeight,
  type WeightUnit,
} from './units';

type Tab = 'today' | 'history' | 'progress';

const SET_TYPE_LABEL: Record<SetType, string> = {
  warmup: '暖身', normal: '正式', failure: '力竭', drop: '遞減',
};

// 完成這組的 ✨ 效果：粒子位移（px）與延遲，固定陣列避免每次 render 亂跳
const SPARKLES: { dx: number; dy: number; delay: number; size: number; char: string }[] = [
  { dx: -90, dy: -46, delay: 0, size: 18, char: '✨' },
  { dx: -52, dy: -68, delay: 40, size: 14, char: '✦' },
  { dx: -14, dy: -78, delay: 0, size: 20, char: '✨' },
  { dx: 26, dy: -70, delay: 60, size: 13, char: '✦' },
  { dx: 64, dy: -56, delay: 20, size: 17, char: '✨' },
  { dx: 96, dy: -30, delay: 50, size: 13, char: '✦' },
  { dx: -104, dy: -8, delay: 70, size: 12, char: '✦' },
  { dx: 108, dy: 4, delay: 10, size: 15, char: '✨' },
  { dx: -38, dy: -34, delay: 90, size: 11, char: '✦' },
  { dx: 44, dy: -26, delay: 80, size: 12, char: '✨' },
];

// 每完成一個動作的鼓勵語，依動作順序輪替不重複
const ENCOURAGEMENTS: string[] = [
  '漂亮，這個動作拿下了，節奏保持住！',
  '穩！照這個狀態往下一個動作推進。',
  '做得好，肌肉已經熱開了，繼續！',
  '這一關過了，下一關一樣穩穩來。',
  '很好，呼吸調整一下，準備下一個動作。',
  '進度在走，你的狀態比想像中好，繼續！',
  '完成！不要停太久，趁熱打鐵。',
  '紮實的一組組累積起來了，往下一個邁進。',
  '漂亮收尾，下一個動作也這樣處理。',
  '很好，這就是訓練該有的樣子，繼續！',
  '又完成一個，離收工越來越近了。',
  '穩住核心、保持專注，下一個動作開始！',
];

// 完成訓練的 👏：水平位置（%）、延遲、大小，固定陣列
const CLAPS: { left: number; delay: number; size: number }[] = [
  { left: 4, delay: 0, size: 30 }, { left: 12, delay: 180, size: 24 },
  { left: 20, delay: 60, size: 36 }, { left: 28, delay: 300, size: 26 },
  { left: 36, delay: 120, size: 32 }, { left: 44, delay: 420, size: 24 },
  { left: 52, delay: 40, size: 38 }, { left: 60, delay: 240, size: 27 },
  { left: 68, delay: 90, size: 33 }, { left: 76, delay: 360, size: 25 },
  { left: 84, delay: 150, size: 35 }, { left: 92, delay: 480, size: 28 },
  { left: 8, delay: 560, size: 26 }, { left: 24, delay: 640, size: 30 },
  { left: 40, delay: 540, size: 25 }, { left: 56, delay: 700, size: 31 },
  { left: 72, delay: 600, size: 26 }, { left: 88, delay: 740, size: 30 },
];

const ALL_EXERCISES: TemplateExercise[] = (() => {
  const map = new Map<string, TemplateExercise>();
  for (const t of SEED_TEMPLATES) for (const e of t.exercises) {
    if (!map.has(e.exerciseSlug)) map.set(e.exerciseSlug, e);
  }
  for (const e of EXTRA_EXERCISES) {
    if (!map.has(e.exerciseSlug)) map.set(e.exerciseSlug, e);
  }
  return [...map.values()];
})();

const LIBRARY: LibraryExercise[] = buildLibrary(ALL_EXERCISES);

function findTemplate(list: Template[], slug: string): Template {
  return list.find((t) => t.slug === slug) ?? list[0] ?? SEED_TEMPLATES[0];
}

const TAB_ICONS: Record<string, React.ReactNode> = {
  today: (<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>),
  history: (<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>),
  progress: (<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 20V10M10 20V4M16 20v-8M22 20H2" /></svg>),
  settings: (<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="3.2" /><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" /></svg>),
};

const GuidedWorkout: React.FC<{ onOpenSettings: () => void }> = ({ onOpenSettings }) => {
  const [tab, setTab] = useState<Tab>('today');
  // 問卷產生課表（本機）優先；未套用者維持內建範例，行為不變
  const [templates, setTemplates] = useState<Template[]>(
    () => loadGeneratedTemplates() ?? SEED_TEMPLATES,
  );
  const [sessions, setSessions] = useState<WorkoutSession[]>(() => loadSessions());
  const [schedule, setSchedule] = useState<ScheduledSession[]>(() => loadSchedule());
  const [queueCount, setQueueCount] = useState<number>(() => loadQueue().length);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [authForm, setAuthForm] = useState({ email: '', password: '' });
  const [needPasswordSetup, setNeedPasswordSetup] = useState(pendingPasswordSetup);
  const [showQuestionnaire, setShowQuestionnaire] = useState(false);
  const [customExercises, setCustomExercises] = useState<LibraryExercise[]>(() => loadCustomExercises());
  const library = useMemo(() => [...LIBRARY, ...customExercises], [customExercises]);
  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState<MuscleGroup>('胸');
  const [customEquipment, setCustomEquipment] = useState('器械');
  const [editingSet, setEditingSet] = useState<
    { sessionId: string; setId: string; weight: string; reps: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [unit, setUnit] = useState<WeightUnit>(() => loadUnit());
  // 單次輸入單位：預設跟隨全域，某器材用磅時就地切換，不改全域設定
  const [inputUnit, setInputUnit] = useState<WeightUnit>(() => loadUnit());
  const switchInputUnit = (next: WeightUnit) => {
    if (next === inputUnit) return;
    setInput((prev) => ({
      ...prev,
      weight: convertInputValue(prev.weight, inputUnit, next),
      left: convertInputValue(prev.left, inputUnit, next),
      right: convertInputValue(prev.right, inputUnit, next),
    }));
    setInputUnit(next);
  };
  useEffect(() => {
    const onUnit = () => { setUnit(loadUnit()); setInputUnit(loadUnit()); };
    window.addEventListener('ft2-unit-change', onUnit);
    return () => window.removeEventListener('ft2-unit-change', onUnit);
  }, []);
  const [bodyWeights, setBodyWeights] = useState<{ date: string; kg: number }[]>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem('ft2_body_weights') ?? '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
  });
  const [bodyWeightInput, setBodyWeightInput] = useState('');
  const addBodyWeight = () => {
    const kg = displayToKg(Number(bodyWeightInput), unit);
    if (!Number.isFinite(kg) || kg <= 0) return;
    const today = new Date().toISOString().slice(0, 10);
    const next = [...bodyWeights.filter((w) => w.date !== today), { date: today, kg }]
      .sort((a, b) => a.date.localeCompare(b.date));
    setBodyWeights(next);
    localStorage.setItem('ft2_body_weights', JSON.stringify(next));
    setBodyWeightInput('');
    // 同步個人檔案體重（本機＋雲端 profiles）
    const profile = loadProfile();
    saveProfile({ ...profile, bodyWeightKg: kg });
    void (async () => {
      try {
        const supabase = getSupabase();
        const { data } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
        if (supabase && data.user) {
          await supabase.from('profiles').upsert(
            { user_id: data.user.id, body_weight_kg: kg }, { onConflict: 'user_id' });
        }
      } catch { /* 本機已存 */ }
    })();
  };
  const [onboardDismissed, setOnboardDismissed] = useState(
    () => localStorage.getItem('ft2_onboard_dismissed') === '1');
  const [installDismissed, setInstallDismissed] = useState(
    () => localStorage.getItem('ft2_install_dismissed') === '1');
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches
    || (navigator as { standalone?: boolean }).standalone === true;
  const [newPassword, setNewPassword] = useState('');
  const [authMsg, setAuthMsg] = useState('');
  const [restLeft, setRestLeft] = useState<number | null>(null);
  const [swapOpen, setSwapOpen] = useState(false);
  const [swapTab, setSwapTab] = useState<'推薦' | MuscleGroup>('推薦');
  const [swapQuery, setSwapQuery] = useState('');
  const [historyOpenId, setHistoryOpenId] = useState<string | null>(null);
  const [scheduleEditorOpen, setScheduleEditorOpen] = useState(false);
  const [movingId, setMovingId] = useState<string | null>(null);
  const [moveValue, setMoveValue] = useState('');
  const [scheduleMsg, setScheduleMsg] = useState('');
  const [trendSlug, setTrendSlug] = useState<string>('');
  const [trendMuscle, setTrendMuscle] = useState<MuscleGroup | null>(null);
  const [sparkleBurst, setSparkleBurst] = useState<number | null>(null);
  const [clapBurst, setClapBurst] = useState<number | null>(null);
  const [toast, setToast] = useState<{ id: number; title: string; body: string } | null>(null);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [workoutOpen, setWorkoutOpen] = useState(false);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const restTimer = useRef<number | null>(null);
  const sparkleTimer = useRef<number | null>(null);
  const clapTimer = useRef<number | null>(null);
  const toastTimer = useRef<number | null>(null);

  const active = sessions.find((s) => s.status === 'active') ?? null;
  const completed = useMemo(
    () => sessions.filter((s) => s.status === 'completed')
      .sort((a, b) => sessionDate(b).getTime() - sessionDate(a).getTime()),
    [sessions],
  );

  // 排程自動產生未來 4 週（規格第 4 段）
  useEffect(() => {
    if (!loadSessions().length && !loadGeneratedTemplates() && !loadSchedule().length) return;
    setSchedule((prev) => {
      const keys = scheduleExclusionKeys(prev);
      const profile = loadProfile();
      const added = generateSchedule(
        new Date(), 4, keys, weeklyPlanFromProfile(profile), profile.trainingTime,
      );
      if (!added.length) return prev;
      const next = [...prev, ...added].sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor));
      saveSchedule(next);
      return next;
    });
  }, []);

  // Auth 狀態
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    let syncing = false;
    const syncBothWays = async () => {
      if (syncing) return;
      syncing = true;
      try { await syncBothWaysInner(); } finally { syncing = false; }
    };
    const syncBothWaysInner = async () => {
      await tryFlush();
      const merged = await pullRemoteSessions(loadSessions());
      if (merged) setSessions(merged);
      // 課表改讀資料庫 templates（參數化）；無資料時維持內建範例課表
      try {
        const { data: tplRows } = await supabase
          .from('templates').select('*').order('slug');
        if (tplRows?.length) {
          const { data: exRows } = await supabase
            .from('template_exercises').select('*').order('sort_order');
          const loaded: Template[] = tplRows.map((t) => ({
            slug: t.slug,
            title: t.title,
            titleZh: t.title_zh,
            movemateWorkoutId: t.movemate_workout_id ?? '',
            exercises: (exRows ?? [])
              .filter((e) => e.template_id === t.id)
              .map((e) => ({
                exerciseSlug: e.exercise_slug,
                nameEn: e.name_en,
                nameZh: e.name_zh,
                category: e.category ?? '',
                notesZh: e.notes_zh ?? '',
                tempo: e.tempo ?? '',
                restSeconds: e.rest_seconds,
                supersetGroup: e.superset_group,
                sortOrder: e.sort_order,
                sets: e.planned_sets ?? [],
              })),
          })).filter((t) => t.exercises.length > 0);
          if (loaded.length) {
            // profile 訓練日的課表全在資料庫時只顯示那些，避免新舊課表混雜；
            // 否則本機產生課表優先，再不行才用資料庫全部課表
            const profileSlugs = loadProfile().trainingDays.map((d) => d.templateSlug);
            const bySlug = new Map(loaded.map((t) => [t.slug, t]));
            if (profileSlugs.length && profileSlugs.every((s) => bySlug.has(s))) {
              setTemplates([...new Set(profileSlugs)].map((s) => bySlug.get(s)!));
            } else if (!loadGeneratedTemplates()) {
              setTemplates(loaded);
            }
          }
        }
      } catch {
        // 讀不到課表維持內建範例
      }
    };
    supabase.auth.getUser().then(({ data }) => {
      setUserEmail(data.user?.email ?? null);
      if (data.user) void syncBothWays();
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      setUserEmail(session?.user?.email ?? null);
      // TOKEN_REFRESHED（鎖屏回前景／每小時刷新）不重跑雙向同步，
      // 避免訓練中拉取遠端與剛完成的組競態
      if (session && event !== 'TOKEN_REFRESHED') void syncBothWays();
    });
    return () => sub.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persist = useCallback((next: WorkoutSession[]) => {
    setSessions(next);
    saveSessions(next);
  }, []);

  const tryFlush = useCallback(async () => {
    const done = await flushSyncQueue();
    setQueueCount(loadQueue().length);
    if (done.length) {
      setSessions((prev) => {
        const next = prev.map((s) =>
          done.includes(s.id) ? { ...s, syncedAt: new Date().toISOString() } : s);
        saveSessions(next);
        return next;
      });
    }
  }, []);

  // 網路恢復時補送同步佇列
  useEffect(() => {
    const onOnline = () => void tryFlush();
    window.addEventListener('online', onOnline);
    void tryFlush();
    return () => window.removeEventListener('online', onOnline);
  }, [tryFlush]);

  const updateActive = useCallback((updater: (s: WorkoutSession) => WorkoutSession) => {
    setSessions((prev) => {
      const next = prev.map((s) => (s.status === 'active' ? updater(s) : s));
      saveSessions(next);
      return next;
    });
  }, []);

  const startSession = (templateSlug: string, scheduledId: string | null) => {
    const t = findTemplate(templates, templateSlug);
    const session: WorkoutSession = {
      id: uuid(),
      templateSlug: t.slug,
      title: t.title,
      titleZh: t.titleZh,
      scheduledId,
      startedAt: new Date().toISOString(),
      endedAt: null,
      status: 'active',
      sets: [],
      cursorExercise: 0,
      cursorSet: 0,
      // 開練即把上次同動作紀錄預填進各組空格
      plan: prefillPlanFromHistory(
        JSON.parse(JSON.stringify(t.exercises)) as TemplateExercise[], sessions),
      syncedAt: null,
    };
    persist([...sessions, session]);
    setWorkoutOpen(true);
    queueSessionSync(session);
    setQueueCount(loadQueue().length);
    void tryFlush();
  };

  // 休息倒數以「結束時間戳」為準，不用 setInterval 逐秒遞減：
  // iOS 螢幕鎖定／切到背景時 JS 計時器會被凍結，逐秒遞減會暫停；
  // 改存結束時間後，回到畫面立刻算出正確剩餘秒數（或已結束）。
  // 結束時間也存 localStorage，重新整理或 app 被系統回收後仍可還原。
  const REST_END_KEY = 'ft2_rest_ends_at';
  const restEndsAt = useRef<number | null>(null);
  const restWasHidden = useRef(false);
  const wakeLock = useRef<{ release: () => Promise<void> } | null>(null);

  const requestWakeLock = useCallback(async () => {
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (nav.wakeLock && !wakeLock.current) {
        wakeLock.current = await nav.wakeLock.request('screen');
      }
    } catch {
      // 不支援或被拒絕就放棄，不影響倒數本身
    }
  }, []);

  const releaseWakeLock = useCallback(() => {
    void wakeLock.current?.release().catch(() => undefined);
    wakeLock.current = null;
  }, []);

  const clearRest = useCallback(() => {
    if (restTimer.current) window.clearInterval(restTimer.current);
    restTimer.current = null;
    restEndsAt.current = null;
    restWasHidden.current = false;
    localStorage.removeItem(REST_END_KEY);
    setRestLeft(null);
    releaseWakeLock();
  }, [releaseWakeLock]);

  const tickRest = useCallback(() => {
    if (restEndsAt.current === null) return;
    const leftMs = restEndsAt.current - Date.now();
    if (leftMs <= 0) {
      const wasHidden = restWasHidden.current;
      clearRest();
      if (loadRestVibrate()) navigator.vibrate?.([200, 100, 200]);
      if (wasHidden) {
        setToast({
          id: Date.now(),
          title: '⏰ 休息結束',
          body: '休息時間已到，開始下一組吧！',
        });
        if (toastTimer.current) window.clearTimeout(toastTimer.current);
        toastTimer.current = window.setTimeout(() => setToast(null), 4000);
      }
      return;
    }
    setRestLeft(Math.ceil(leftMs / 1000));
  }, [clearRest]);

  const startRest = useCallback((seconds: number) => {
    restEndsAt.current = Date.now() + seconds * 1000;
    restWasHidden.current = false;
    localStorage.setItem(REST_END_KEY, String(restEndsAt.current));
    if (restTimer.current) window.clearInterval(restTimer.current);
    restTimer.current = window.setInterval(tickRest, 250);
    tickRest();
    void requestWakeLock(); // 休息期間保持螢幕亮著，避免自動鎖定
  }, [tickRest, requestWakeLock]);

  const extendRest = useCallback((seconds: number) => {
    if (restEndsAt.current === null) return;
    restEndsAt.current += seconds * 1000;
    localStorage.setItem(REST_END_KEY, String(restEndsAt.current));
    tickRest();
  }, [tickRest]);

  // 還原未結束的休息（重新整理／app 被回收後）＋回到畫面時立即校正
  useEffect(() => {
    const saved = Number(localStorage.getItem(REST_END_KEY) ?? '');
    if (saved > Date.now()) {
      restEndsAt.current = saved;
      restTimer.current = window.setInterval(tickRest, 250);
      tickRest();
    } else if (saved) {
      localStorage.removeItem(REST_END_KEY);
    }
    const onVisible = () => {
      if (document.visibilityState === 'hidden') {
        if (restEndsAt.current !== null) restWasHidden.current = true;
        wakeLock.current = null; // 系統會自動釋放，回到前景需重新申請
      } else if (restEndsAt.current !== null) {
        tickRest();
        void requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [tickRest, requestWakeLock]);

  // 目前組的輸入狀態
  const curExercise = active?.plan[active.cursorExercise] ?? null;
  const curPlanned = curExercise?.sets[active?.cursorSet ?? 0] ?? null;
  const lastSets = useMemo(
    () => (curExercise ? lastSetsForExercise(sessions, curExercise.exerciseSlug, active?.id) : []),
    [sessions, curExercise, active?.id],
  );
  const lastSet = lastSets[active?.cursorSet ?? 0] ?? lastSets[lastSets.length - 1] ?? null;
  // 超級組預覽：完成本組後接哪個動作、要不要休息（訓練中不用猜）
  const supersetNext = (() => {
    if (!active || !curExercise?.supersetGroup) return null;
    if (active.cursorSet >= curExercise.sets.length) return null;
    const hypothetical = [
      ...active.sets.filter(
        (r) => !(r.exerciseSlug === curExercise.exerciseSlug && r.setIndex === active.cursorSet)),
      { exerciseSlug: curExercise.exerciseSlug, setIndex: active.cursorSet } as SetRecord,
    ];
    const n = nextCursorAfterSet(active.plan, hypothetical, active.cursorExercise, active.cursorSet);
    if (n.finished) return '完成本組後：全部動作完成';
    const target = active.plan[n.exercise];
    return `完成本組後：${n.rest ? '休息後' : '不休息直接'}接 ${target.nameZh} 第 ${n.set + 1} 組`;
  })();

  const [input, setInput] = useState({ weight: '', left: '', right: '', reps: '', rpe: '', setType: 'normal' as SetType, notes: '' });
  const inputKey = active ? `${active.id}-${active.cursorExercise}-${active.cursorSet}` : '';
  const lastInputKey = useRef('');
  useEffect(() => {
    if (!active || !curExercise || lastInputKey.current === inputKey) return;
    lastInputKey.current = inputKey;
    const isDumbbellPair = isDumbbellPairSlug(curExercise.exerciseSlug) || curPlanned?.targetWeightLeftKg != null;
    // 本組已完成（跳回更正）時預填已記錄值，避免用計畫值靜默覆蓋
    const existing = active.sets.find(
      (r) => r.exerciseSlug === curExercise.exerciseSlug && r.setIndex === active.cursorSet);
    // 雙啞鈴舊紀錄只有單一重量時，該值為單手重量，左右各預填一份
    const pairFallback = isDumbbellPair
      ? (existing?.weightKg ?? curPlanned?.targetWeightKg ?? lastSet?.weightKg ?? '')
      : '';
    setInput({
      weight: prefillWeight(existing?.weightKg ?? curPlanned?.targetWeightKg ?? lastSet?.weightKg, inputUnit),
      left: prefillWeight(existing?.weightLeftKg ?? curPlanned?.targetWeightLeftKg ?? lastSet?.weightLeftKg
        ?? (pairFallback === '' ? null : Number(pairFallback)), inputUnit),
      right: prefillWeight(existing?.weightRightKg ?? curPlanned?.targetWeightRightKg ?? lastSet?.weightRightKg
        ?? (pairFallback === '' ? null : Number(pairFallback)), inputUnit),
      reps: String(existing?.reps ?? curPlanned?.targetReps ?? lastSet?.reps ?? ''),
      rpe: '',
      setType: 'normal',
      notes: '',
    });
  }, [inputKey, active, curExercise, curPlanned, lastSet]);

  const completeSet = () => {
    if (!active || !curExercise) return;
    // 全部完成後游標停在 sets.length，再按完成不應多記一組，但要給回饋
    if (active.cursorSet >= curExercise.sets.length) {
      setToast({ id: Date.now(), title: '全部動作已完成', body: '按右上角「完成訓練」收工。' });
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(null), 4000);
      return;
    }
    // 重量與次數都空著不記錄，避免誤觸把一組記成空重量
    if (input.weight === '' && input.left === '' && input.right === '' && input.reps === '') {
      setToast({ id: Date.now(), title: '尚未填重量與次數', body: '填好再按完成這組，這一組沒有被記錄。' });
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(null), 4000);
      return;
    }
    // 輸入驗證：負數／NaN 不記錄（type=number 仍可輸入負號與異常值）
    const numericInputs = [input.weight, input.left, input.right, input.reps, input.rpe]
      .filter((v) => v !== '');
    if (numericInputs.some((v) => !Number.isFinite(Number(v)) || Number(v) < 0)) {
      setToast({ id: Date.now(), title: '數值不正確', body: '重量與次數不可為負數，這一組沒有被記錄。' });
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(null), 4000);
      return;
    }
    const isPair = isDumbbellPairSlug(curExercise.exerciseSlug) || curPlanned?.targetWeightLeftKg != null || input.left !== '' || input.right !== '';
    const record: SetRecord = {
      id: uuid(),
      exerciseSlug: curExercise.exerciseSlug,
      exerciseNameZh: curExercise.nameZh,
      exerciseNameEn: curExercise.nameEn,
      setIndex: active.cursorSet,
      weightKg: isPair ? null : (input.weight === '' ? null : displayToKg(Number(input.weight), inputUnit)),
      weightLeftKg: isPair && input.left !== '' ? displayToKg(Number(input.left), inputUnit) : null,
      weightRightKg: isPair && input.right !== '' ? displayToKg(Number(input.right), inputUnit) : null,
      reps: input.reps === '' ? null : Number(input.reps),
      durationSec: curPlanned?.targetDurationSec ?? null,
      rpe: input.rpe === '' ? null : Number(input.rpe),
      setType: input.setType,
      notes: input.notes,
      completedAt: new Date().toISOString(),
    };
    // 同動作同組重按完成＝更正該組，不重複累計（避免 5/4 組）
    const sets = [
      ...active.sets.filter(
        (s) => !(s.exerciseSlug === record.exerciseSlug && s.setIndex === record.setIndex)),
      record,
    ];
    const next = nextCursorAfterSet(active.plan, sets, active.cursorExercise, active.cursorSet);
    const nextEx = next.exercise;
    const exerciseDone = sets.filter(
      (s) => s.exerciseSlug === curExercise.exerciseSlug).length >= curExercise.sets.length;
    const updated: WorkoutSession = {
      ...active,
      // 打勾後把本組重量與次數套入同動作後續空格
      plan: propagateSetToRemaining(
        active.plan, active.cursorExercise, active.cursorSet, record,
        new Set(sets.filter((r) => r.exerciseSlug === curExercise.exerciseSlug)
          .map((r) => r.setIndex)),
      ),
      sets,
      cursorExercise: nextEx,
      cursorSet: next.set,
    };
    updateActive(() => updated);
    if (loadEffectsEnabled()) {
      setSparkleBurst(Date.now());
      if (sparkleTimer.current) window.clearTimeout(sparkleTimer.current);
      sparkleTimer.current = window.setTimeout(() => setSparkleBurst(null), 900);
      // 完成一個動作（最後一組）→ 鼓勵語提示
      if (exerciseDone) {
        const doneExercises = active.cursorExercise + 1;
        const totalExercises = active.plan.length;
        const nextExercise = next.finished ? null : active.plan[nextEx];
        setToast({
          id: Date.now(),
          title: `✓ ${curExercise.nameZh} 完成（${doneExercises}／${totalExercises}）`,
          body: nextExercise
            ? `${ENCOURAGEMENTS[active.cursorExercise % ENCOURAGEMENTS.length]} 下一個：${nextExercise.nameZh}`
            : '全部動作完成！按「完成訓練」收工，辛苦了！',
        });
        if (toastTimer.current) window.clearTimeout(toastTimer.current);
        toastTimer.current = window.setTimeout(() => setToast(null), 4000);
      }
    }
    queueSessionSync(updated);
    setQueueCount(loadQueue().length);
    void tryFlush();
    // 超級組同輪內不休息，整輪完成才啟動休息計時
    if (!next.finished && next.rest) {
      const restSec = curExercise.supersetGroup
        ? Math.max(...active.plan
            .filter((e) => e.supersetGroup === curExercise.supersetGroup)
            .map((e) => e.restSeconds))
        : curExercise.restSeconds;
      startRest(restSec);
    }
    else clearRest();
  };

  const jumpTo = (exIdx: number) => {
    if (!active) return;
    const slug = active.plan[exIdx].exerciseSlug;
    const doneIdx = new Set(
      active.sets.filter((s) => s.exerciseSlug === slug).map((s) => s.setIndex));
    const firstUndone = active.plan[exIdx].sets.findIndex((_, i) => !doneIdx.has(i));
    updateActive((s) => ({
      ...s, cursorExercise: exIdx,
      cursorSet: firstUndone === -1 ? s.plan[exIdx].sets.length - 1 : firstUndone,
    }));
    lastInputKey.current = '';
  };

  const addSet = () => {
    if (!active || !curExercise) return;
    updateActive((s) => {
      const plan = s.plan.map((e, i) => i === s.cursorExercise
        ? { ...e, sets: [...e.sets, { ...e.sets[e.sets.length - 1] }] } : e);
      // 已全部完成時加一組，游標移到新增的那組
      const cursorSet = s.cursorSet >= s.plan[s.cursorExercise].sets.length
        ? s.plan[s.cursorExercise].sets.length : s.cursorSet;
      return { ...s, plan, cursorSet };
    });
  };

  const swapExercise = (entry: LibraryExercise) => {
    if (!active) return;
    updateActive((s) => {
      const plan = s.plan.map((e, i) => i === s.cursorExercise
        ? prefillPlanFromHistory(
          [{ ...toTemplateExercise(entry, e.sets.length), sortOrder: e.sortOrder, supersetGroup: e.supersetGroup }],
          sessions,
        )[0]
        : e);
      // 換動作後移除原動作已記的組，避免孤兒紀錄灌水總組數與容量
      const oldSlug = s.plan[s.cursorExercise].exerciseSlug;
      const sets = s.sets.filter((r) => r.exerciseSlug !== oldSlug);
      return { ...s, plan, sets, cursorSet: 0 };
    });
    lastInputKey.current = '';
    setSwapOpen(false);
    setSwapQuery('');
    setSwapTab('推薦');
  };

  const completeSession = useCallback((done: WorkoutSession, celebrate: boolean) => {
    setWorkoutOpen(false);
    setSessions((prev) => {
      const next = prev.map((s) => (s.id === done.id ? done : s));
      saveSessions(next);
      return next;
    });
    if (done.scheduledId) {
      setSchedule((prev) => {
        const next = prev.map((sc) => sc.id === done.scheduledId
          ? { ...sc, status: 'completed' as const } : sc);
        saveSchedule(next);
        return next;
      });
    }
    // 寫入 Supabase 後，Muse 的晚間同步排程會主動把彙總記錄到核心運算
    queueSessionSync(done);
    setQueueCount(loadQueue().length);
    void tryFlush();
    clearRest();
    if (celebrate && loadEffectsEnabled()) {
      setToast(null);
      setClapBurst(Date.now());
      if (clapTimer.current) window.clearTimeout(clapTimer.current);
      clapTimer.current = window.setTimeout(() => setClapBurst(null), 2600);
    }
  }, [clearRest, tryFlush]);

  const finishSession = () => {
    if (!active) return;
    setConfirmFinish(true);
  };

  const confirmFinishSession = () => {
    if (!active) return;
    setConfirmFinish(false);
    completeSession(
      { ...active, status: 'completed', endedAt: new Date().toISOString() },
      true,
    );
  };

  // 放棄訓練：刪除本機 session、清掉待同步佇列，並 best-effort 刪雲端列
  // （set_records 由 FK cascade 一併刪除）。誤按開始、或練錯課表時使用。
  const abandonSession = async () => {
    if (!active) return;
    const id = active.id;
    setConfirmAbandon(false);
    setWorkoutOpen(false);
    clearRest();
    setSessions((prev) => {
      const next = prev.filter((x) => x.id !== id);
      saveSessions(next);
      return next;
    });
    saveQueue(loadQueue().filter((op) => op.sessionId !== id));
    setQueueCount(loadQueue().length);
    try {
      const supabase = getSupabase();
      if (supabase) await supabase.from('sessions').delete().eq('id', id);
    } catch {
      // 本機已刪除；雲端殘留的 active 列不影響彙總同步
    }
  };

  // 歷史更正：刪整場（本機＋佇列＋雲端）或改單組重量／次數後重新同步
  const deleteHistorySession = async (id: string) => {
    setConfirmDeleteId(null);
    setHistoryOpenId(null);
    persist(sessions.filter((x) => x.id !== id));
    saveQueue(loadQueue().filter((op) => op.sessionId !== id));
    setQueueCount(loadQueue().length);
    try {
      const supabase = getSupabase();
      if (supabase) await supabase.from('sessions').delete().eq('id', id);
    } catch { /* 本機已刪；雲端殘留列下次拉取會再出現，需登入狀態下刪除 */ }
  };

  const saveSetEdit = () => {
    if (!editingSet) return;
    const weight = displayToKg(Number(editingSet.weight), unit);
    const reps = Number(editingSet.reps);
    if (!Number.isFinite(weight) || weight < 0 || !Number.isFinite(reps) || reps < 0) return;
    let updated: WorkoutSession | null = null;
    const next = sessions.map((sess) => {
      if (sess.id !== editingSet.sessionId) return sess;
      updated = {
        ...sess,
        syncedAt: null,
        sets: sess.sets.map((r) => {
          if (r.id !== editingSet.setId) return r;
          return r.weightLeftKg != null || r.weightRightKg != null
            ? { ...r, weightKg: weight, weightLeftKg: weight / 2, weightRightKg: weight / 2, reps }
            : { ...r, weightKg: weight, reps };
        }),
      };
      return updated;
    });
    persist(next);
    if (updated) {
      queueSessionSync(updated);
      setQueueCount(loadQueue().length);
      void tryFlush();
    }
    setEditingSet(null);
  };

  const deleteSet = (sessionId: string, setId: string) => {
    let updated: WorkoutSession | null = null;
    const next = sessions.map((sess) => {
      if (sess.id !== sessionId) return sess;
      updated = { ...sess, syncedAt: null, sets: sess.sets.filter((r) => r.id !== setId) };
      return updated;
    });
    persist(next);
    if (updated) {
      queueSessionSync(updated);
      setQueueCount(loadQueue().length);
      void tryFlush();
    }
    setEditingSet(null);
  };

  // 閒置自動結束：最後一筆紀錄後 30 分鐘無新增 → 結束時間定為最後一筆 +5 分鐘。
  // 開頁、回到前景與每 15 秒檢查一次（鎖屏期間計時器凍結，回到畫面立即補判定）。
  useEffect(() => {
    const check = () => {
      const current = loadSessions().find((s) => s.status === 'active');
      if (!current || !shouldAutoFinish(current, Date.now(), loadAutoFinishMin() * 60000)) return;
      const endedAt = autoFinishEndedAt(current);
      if (!endedAt) return;
      completeSession({ ...current, status: 'completed', endedAt }, false);
      setToast({
        id: Date.now(),
        title: '🏁 訓練已自動結束',
        body: `最後一筆紀錄後 ${loadAutoFinishMin()} 分鐘無新增，結束時間定為最後一筆後 5 分鐘（共 ${current.sets.length} 組）。數據已同步，Muse 會主動記錄到核心運算。`,
      });
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(null), 6000);
    };
    check();
    const timer = window.setInterval(check, 15000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') check();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [completeSession]);

  // 排程編輯：本機先套用，登入時同步 Supabase；失敗明示雲端未同步
  const applyScheduleChange = async (
    next: ScheduledSession[],
    removedIds: string[] = [],
    syncRows: ScheduledSession[] = next,
  ): Promise<string> => {
    setSchedule(next);
    saveSchedule(next);
    const result = await syncScheduleToSupabase(syncRows, removedIds);
    return result === 'synced'
      ? '已套用並同步至雲端'
      : result === 'not-logged-in'
        ? '已套用至本機（未登入，雲端未同步）'
        : '已套用至本機；雲端同步失敗，之後可再編輯一次補同步';
  };

  const handleSaveScheduleSettings = async (
    trainingDays: TrainingDay[], trainingTime: string,
  ): Promise<string> => {
    const profile = { ...loadProfile(), trainingDays, trainingTime };
    saveProfile(profile);
    const protectedIds = new Set(
      sessions.filter((x) => x.status === 'active' && x.scheduledId)
        .map((x) => x.scheduledId as string),
    );
    const { schedule: next, removedIds } = rebuildFutureSchedule(
      loadSchedule(), trainingDays, trainingTime, new Date(), protectedIds,
    );
    const msg = await applyScheduleChange(next, removedIds);
    // 訓練日／時間同步至 profiles 表（失敗不影響本機，訊息已涵蓋雲端狀態）
    try {
      const supabase = getSupabase();
      const { data } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
      if (supabase && data.user) {
        await supabase.from('profiles').upsert({
          user_id: data.user.id,
          body_weight_kg: profile.bodyWeightKg,
          height_cm: profile.heightCm,
          age: profile.age,
          sex: profile.sex,
          goal: profile.goal,
          session_minutes: profile.sessionMinutes,
          experience: profile.experience,
          equipment: profile.equipment,
          avoid: profile.avoid,
          focus: profile.focus,
          cardio: profile.cardio,
          training_days: profile.trainingDays,
          training_time: profile.trainingTime,
        });
      }
    } catch {
      // 本機已套用
    }
    return msg;
  };

  const handleMoveSchedule = async (entry: ScheduledSession) => {
    if (!moveValue) return;
    const next = moveScheduledSession(loadSchedule(), entry.id, `${moveValue}:00`);
    const moved = next.find((x) => x.id === entry.id);
    setMovingId(null);
    setScheduleMsg(await applyScheduleChange(next, [], moved ? [moved] : []));
  };

  const handleSkipSchedule = async (entry: ScheduledSession) => {
    const next = skipScheduledSession(loadSchedule(), entry.id);
    const changed = next.find((x) => x.id === entry.id);
    setScheduleMsg(await applyScheduleChange(next, [], changed ? [changed] : []));
  };

  const handleRestoreSchedule = async (entry: ScheduledSession) => {
    const next = restoreScheduledSession(loadSchedule(), entry.id);
    const changed = next.find((x) => x.id === entry.id);
    setScheduleMsg(await applyScheduleChange(next, [], changed ? [changed] : []));
  };

  const signIn = async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    const { error } = await supabase.auth.signInWithPassword(authForm);
    setAuthMsg(error ? `登入失敗：${error.message}` : '登入成功');
  };

  const signOut = async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    await supabase.auth.signOut();
    setUserEmail(null);
    setAuthMsg('已登出。本機紀錄保留，重新登入後繼續同步。');
  };

  const forgotPassword = async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    if (!authForm.email.trim()) { setAuthMsg('先輸入 email，再按忘記密碼'); return; }
    const { error } = await supabase.auth.resetPasswordForEmail(authForm.email.trim(), {
      redirectTo: window.location.origin + window.location.pathname,
    });
    setAuthMsg(error
      ? `寄送失敗：${error.message}`
      : '重設密碼信已寄出，點信中連結回來設定新密碼');
  };

  const setupPassword = async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    if (newPassword.length < 6) { setAuthMsg('密碼至少 6 碼'); return; }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) { setAuthMsg(`設定密碼失敗：${error.message}`); return; }
    setNeedPasswordSetup(false);
    setNewPassword('');
    setAuthMsg('密碼設定完成，之後用 email＋密碼登入即可。接著到設定頁「問卷產生課表」建立你的課表。');
  };

  const signUp = async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    const { error } = await supabase.auth.signUp(authForm);
    setAuthMsg(error ? `註冊失敗：${error.message}` : '註冊完成，請登入（若專案開啟信箱確認，請先點確認信）');
  };

  const todayStr = new Date().toISOString().slice(0, 10);
  const upcoming = schedule.filter((s) => s.scheduledFor.slice(0, 10) >= todayStr).slice(0, 12);
  const prs = useMemo(() => computePRs(sessions), [sessions]);
  const weekly = useMemo(() => weeklyStats(sessions), [sessions]);
  // 趨勢選單只列已有歷史紀錄的動作，依肌群分頁
  const trendExercises = useMemo(() => {
    const seen = new Map<string, string>();
    for (const session of completed) {
      for (const set of session.sets) {
        if (!seen.has(set.exerciseSlug)) seen.set(set.exerciseSlug, set.exerciseNameZh);
      }
    }
    return [...seen.entries()].map(([slug, nameZh]) => {
      const lib = library.find((e) => e.slug === slug);
      return { slug, nameZh: lib?.nameZh ?? nameZh, muscle: lib?.muscle ?? '功能性' as MuscleGroup };
    });
  }, [completed]);
  const trendMuscles = MUSCLE_GROUPS.filter(
    (m) => trendExercises.some((e) => e.muscle === m),
  );
  const activeTrendMuscle = trendMuscle && trendMuscles.includes(trendMuscle)
    ? trendMuscle
    : trendMuscles[0];
  const trendList = trendExercises.filter((e) => e.muscle === activeTrendMuscle);
  const effectiveTrendSlug = trendList.some((e) => e.slug === trendSlug)
    ? trendSlug
    : trendList[0]?.slug ?? '';
  const trendData = useMemo(() => {
    return [...completed].reverse().flatMap((session) => {
      const sets = session.sets.filter((s) => s.exerciseSlug === effectiveTrendSlug);
      if (!sets.length) return [];
      return [{
        date: sessionDateStr(session).slice(5, 10),
        maxWeight: Math.max(...sets.map(effectiveWeightKg)),
        volume: sets.reduce((sum, s) => sum + setVolumeKg(s), 0),
      }];
    });
  }, [completed, effectiveTrendSlug]);

  const numField = (
    label: string, value: string, onChange: (v: string) => void, step = '0.5',
  ) => (
    <label className="flex flex-col gap-1 text-xs font-bold ft-sub">
      {label}
      <input
        type="number" inputMode="decimal" step={step} value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-xl border ft-border px-3 py-3 text-lg font-extrabold ft-text"
      />
    </label>
  );

  return (
    <div className="space-y-4">
      <style>{`
        @keyframes ft-sparkle-pop {
          0% { opacity: 0; transform: translate(-50%, -50%) scale(0.4) rotate(0deg); }
          25% { opacity: 1; }
          100% { opacity: 0; transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--dy))) scale(1.15) rotate(40deg); }
        }
        .ft-sparkle {
          position: absolute; left: 50%; top: 50%; pointer-events: none; z-index: 10;
          animation: ft-sparkle-pop 0.85s ease-out forwards;
        }
        @keyframes ft-clap-rise {
          0% { opacity: 0; transform: translateY(0) scale(0.5) rotate(-8deg); }
          15% { opacity: 1; }
          100% { opacity: 0; transform: translateY(-72vh) scale(1.2) rotate(10deg); }
        }
        .ft-clap {
          position: fixed; bottom: 6vh; pointer-events: none; z-index: 90;
          animation: ft-clap-rise 1.9s ease-out forwards;
        }
        @keyframes ft-toast-in {
          from { opacity: 0; transform: translateY(-10px) scale(0.97); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .ft-toast { animation: ft-toast-in 0.25s ease-out; }
        @media (prefers-reduced-motion: reduce) { .ft-sparkle, .ft-clap { display: none; } }
      `}</style>
      {clapBurst !== null && CLAPS.map((clap, i) => (
        <span key={`${clapBurst}-${i}`} className="ft-clap" aria-hidden="true"
          style={{ left: `${clap.left}%`, fontSize: clap.size, animationDelay: `${clap.delay}ms` }}>
          👏
        </span>
      ))}
      {toast && (
        <div key={toast.id} aria-live="polite"
          className="ft-toast ft-hero pointer-events-none fixed left-1/2 top-[calc(16px+env(safe-area-inset-top))] z-[80] w-[min(92vw,26rem)] -translate-x-1/2 rounded-3xl px-5 py-4 text-left shadow-2xl">
          <p className="font-extrabold ft-success-text">{toast.title}</p>
          <p className="mt-1 text-sm font-bold opacity-80">{toast.body}</p>
        </div>
      )}
      {completed.length === 0 && !loadGeneratedTemplates() && !onboardDismissed && (
        <div className="rounded-2xl ft-card-bg p-4 shadow-sm border ft-border text-sm space-y-2">
          <p className="font-extrabold ft-text">第一次使用？先產生你的課表</p>
          <p className="text-xs font-bold ft-sub">
            回答目標、天數、器材與傷病問題，系統依你的條件產生課表與排程。
            在此之前畫面上的課表只是範例。
          </p>
          <div className="flex gap-2">
            <button onClick={() => setShowQuestionnaire(true)}
              className="rounded-xl ft-accent px-4 py-2 font-extrabold">開始問卷</button>
            <button onClick={() => {
              localStorage.setItem('ft2_onboard_dismissed', '1');
              setOnboardDismissed(true);
            }} className="rounded-xl ft-muted-bg px-4 py-2 font-extrabold ft-text">先逛逛</button>
          </div>
        </div>
      )}
      {!isStandalone && !installDismissed && (
        <div className="rounded-2xl ft-card-bg p-4 shadow-sm border ft-border text-sm space-y-2">
          <p className="font-extrabold ft-text">把 FitTracker 加到主畫面</p>
          <p className="text-xs font-bold ft-sub">
            iPhone：Safari 分享按鈕 →「加入主畫面」；Android：瀏覽器選單 →「安裝應用程式」。
            加到主畫面後像 App 一樣全螢幕開啟，登入狀態也與瀏覽器分開保存。
          </p>
          <button onClick={() => {
            localStorage.setItem('ft2_install_dismissed', '1');
            setInstallDismissed(true);
          }} className="rounded-xl ft-muted-bg px-4 py-2 font-extrabold ft-text">知道了</button>
        </div>
      )}
      {needPasswordSetup && (
        <div className="rounded-2xl ft-card-bg p-4 shadow-sm border ft-border text-sm space-y-2">
          <p className="font-extrabold ft-text">歡迎加入 FitTracker，請先設定你的密碼</p>
          <p className="text-xs font-bold ft-sub">設定完成後，之後用 email＋密碼登入即可，不需再註冊。</p>
          <div className="flex gap-2 flex-wrap">
            <input type="password" placeholder="設定密碼（至少 6 碼）" value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="rounded-xl border ft-border px-3 py-2" />
            <button onClick={() => void setupPassword()}
              className="rounded-xl ft-accent px-4 py-2 font-extrabold">設定密碼</button>
          </div>
          {authMsg && <p className="text-xs font-bold ft-sub">{authMsg}</p>}
        </div>
      )}
      {/* 同步與登入狀態 */}
      <div className="rounded-2xl ft-card-bg p-4 shadow-sm border ft-border text-sm">
        {!isSupabaseConfigured() ? (
          <p className="font-bold text-amber-600">
            本機模式：尚未設定 Supabase（VITE_SUPABASE_URL／VITE_SUPABASE_ANON_KEY），
            紀錄保存在此裝置，設定後自動補同步。待同步 {queueCount} 筆。
          </p>
        ) : userEmail ? (
          <p className="font-bold ft-sub">
            已登入 {userEmail}｜待同步 {queueCount} 筆
            <button className="ml-3 ft-accent-text underline" onClick={() => void tryFlush()}>立即同步</button>
            <button className="ml-3 ft-accent-text underline" onClick={() => void signOut()}>登出</button>
          </p>
        ) : (
          <div className="space-y-2">
            <p className="font-bold ft-sub">登入後同步至 Supabase（未登入仍可本機記錄）</p>
            <div className="flex gap-2 flex-wrap">
              <input type="email" placeholder="Email" value={authForm.email}
                onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                className="rounded-xl border ft-border px-3 py-2" />
              <input type="password" placeholder="密碼" value={authForm.password}
                onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                className="rounded-xl border ft-border px-3 py-2" />
              <button onClick={signIn} className="rounded-xl ft-accent px-4 py-2 font-extrabold">登入</button>
              <button onClick={signUp} className="rounded-xl ft-muted-bg px-4 py-2 font-extrabold ft-text">註冊</button>
              <button onClick={() => void forgotPassword()} className="rounded-xl px-2 py-2 font-extrabold ft-accent-text underline">忘記密碼</button>
            </div>
            {authMsg && <p className="text-xs font-bold ft-sub">{authMsg}</p>}
          </div>
        )}
      </div>

      <nav aria-label="主導航" className="ft-glass ft-tabbar fixed left-4 right-4 z-40 mx-auto flex max-w-md rounded-full p-1.5">
        {([['today', '今日'], ['history', '歷史'], ['progress', '趨勢']] as [Tab, string][]).map(([key, label]) => (
          <button key={key} onClick={() => setTab(key)} aria-pressed={tab === key}
            className={`flex flex-1 flex-col items-center gap-0.5 rounded-full py-1.5 text-[10px] font-bold ${tab === key ? 'ft-accent' : 'ft-sub'}`}>
            {TAB_ICONS[key]}
            {label}
          </button>
        ))}
        <button onClick={onOpenSettings} aria-label="設定"
          className="ft-sub flex flex-1 flex-col items-center gap-0.5 rounded-full py-1.5 text-[10px] font-bold">
          {TAB_ICONS.settings}
          設定
        </button>
      </nav>

      {confirmFinish && active && (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/40 backdrop-blur-sm" onClick={() => setConfirmFinish(false)}>
          <div className="ft-sheet ft-bg w-full max-w-md rounded-t-[2rem] p-6 pb-[calc(24px+env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
            <h2 className="ft-text text-lg font-extrabold">完成訓練？</h2>
            <p className="ft-sub mt-1 text-sm">共 {active.sets.length} 組，完成後將同步並彙總到健康紀錄。</p>
            <button onClick={confirmFinishSession} className="ft-accent mt-5 w-full rounded-full py-3.5 font-extrabold">完成訓練</button>
            <button onClick={() => setConfirmFinish(false)} className="ft-muted-bg ft-text mt-2 w-full rounded-full py-3.5 font-bold">繼續訓練</button>
          </div>
        </div>
      )}

      {confirmAbandon && active && (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/40 backdrop-blur-sm" onClick={() => setConfirmAbandon(false)}>
          <div className="ft-sheet ft-bg w-full max-w-md rounded-t-[2rem] p-6 pb-[calc(24px+env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
            <h2 className="ft-text text-lg font-extrabold">放棄這次訓練？</h2>
            <p className="ft-sub mt-1 text-sm">{active.titleZh}｜已完成 {active.sets.length} 組，放棄後紀錄將刪除、無法復原。</p>
            <button onClick={() => void abandonSession()} className="mt-5 w-full rounded-full bg-red-600 py-3.5 font-extrabold text-white">放棄並刪除</button>
            <button onClick={() => setConfirmAbandon(false)} className="ft-muted-bg ft-text mt-2 w-full rounded-full py-3.5 font-bold">繼續訓練</button>
          </div>
        </div>
      )}

      {tab === 'today' && (!active || !workoutOpen) && (
        <div className="space-y-3">
          {active && (
            <div className="ft-hero rounded-3xl p-5">
              <p className="ft-hero-sub text-xs font-bold">訓練進行中｜已完成 {active.sets.length} 組</p>
              <h3 className="text-2xl font-extrabold tracking-tight">{active.titleZh}</h3>
              <div className="mt-4 flex gap-2">
                <button onClick={() => setWorkoutOpen(true)}
                  className="ft-accent flex-1 rounded-full py-3 font-extrabold">繼續訓練</button>
                <button onClick={() => setConfirmAbandon(true)}
                  className="rounded-full border border-current px-5 py-3 font-bold opacity-80">放棄</button>
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            {templates.map((t) => (
              <button key={t.slug} onClick={() => startSession(t.slug, null)}
                className="rounded-2xl ft-card-bg border ft-border p-4 text-left shadow-sm">
                <p className="font-extrabold ft-text">{t.titleZh}</p>
                <p className="text-xs font-bold ft-sub">{t.title}｜{t.exercises.length} 動作</p>
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold ft-text">未來排程（依訓練日自動產生）</h3>
            <button onClick={() => setScheduleEditorOpen(true)}
              className="rounded-xl ft-muted-bg px-3 py-2 text-xs font-extrabold ft-sub">
              編輯排程
            </button>
          </div>
          {scheduleMsg && (
            <p className="text-xs font-extrabold ft-success-text">{scheduleMsg}</p>
          )}
          {upcoming.map((s) => (
            <div key={s.id} className="rounded-2xl ft-card-bg border ft-border p-3 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-extrabold ft-text">
                    {s.scheduledFor.slice(0, 10)} {s.scheduledFor.slice(11, 16)}{' '}
                    {findTemplate(templates, s.templateSlug).titleZh}
                    {s.optional && <span className="ml-2 text-xs text-amber-600">選修</span>}
                  </p>
                  <p className="text-xs font-bold ft-sub">
                    {s.status === 'completed' ? '已完成' : s.status === 'skipped' ? '已跳過' : '待練'}
                  </p>
                </div>
                {s.status === 'planned' && (
                  <button onClick={() => startSession(s.templateSlug, s.id)}
                    className="rounded-xl ft-accent px-4 py-2 font-extrabold">開始</button>
                )}
              </div>
              {s.status === 'planned' && (
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      setMovingId(movingId === s.id ? null : s.id);
                      setMoveValue(s.scheduledFor.slice(0, 16));
                    }}
                    className="rounded-lg ft-muted-bg px-3 py-1.5 text-xs font-extrabold ft-sub">
                    移動
                  </button>
                  <button onClick={() => void handleSkipSchedule(s)}
                    className="rounded-lg ft-muted-bg px-3 py-1.5 text-xs font-extrabold ft-sub">
                    跳過這次
                  </button>
                </div>
              )}
              {s.status === 'skipped' && (
                <button onClick={() => void handleRestoreSchedule(s)}
                  className="rounded-lg ft-muted-bg px-3 py-1.5 text-xs font-extrabold ft-sub">
                  恢復這次
                </button>
              )}
              {movingId === s.id && s.status === 'planned' && (
                <div className="flex gap-2 flex-wrap items-center">
                  <input
                    type="datetime-local"
                    value={moveValue}
                    onChange={(e) => setMoveValue(e.target.value)}
                    aria-label="移動到日期時間"
                    className="rounded-xl border ft-border px-3 py-2 text-sm font-bold ft-text"
                  />
                  <button onClick={() => void handleMoveSchedule(s)}
                    className="rounded-xl ft-accent px-3 py-2 text-xs font-extrabold">
                    確認移動
                  </button>
                  <button onClick={() => setMovingId(null)}
                    className="rounded-xl ft-muted-bg px-3 py-2 text-xs font-extrabold ft-sub">
                    取消
                  </button>
                  <p className="w-full text-[11px] font-bold ft-sub">
                    只移動這一次，不影響其他週的排程。
                  </p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'today' && active && workoutOpen && curExercise && (
        <div className="space-y-3">
          <div className="ft-hero rounded-3xl p-5">
            <div className="flex items-center justify-between">
              <button onClick={() => setWorkoutOpen(false)} aria-label="返回今日頁"
                className="rounded-full border border-current px-3 py-1.5 text-xs font-extrabold opacity-80">‹ 返回</button>
              <button onClick={finishSession} aria-label="完成整場訓練"
                className="rounded-full border border-current px-3 py-1.5 text-xs font-extrabold">完成訓練</button>
            </div>
            <p className="ft-hero-sub mt-2 text-right text-xs font-bold">{active.title}｜已完成 {active.sets.length} 組</p>
            <h3 className="mt-2 text-2xl font-extrabold tracking-tight">{curExercise.nameZh}</h3>
            <p className="ft-hero-sub text-xs">{curExercise.notesZh}</p>
            <a className="ft-hero-sub text-xs font-extrabold underline underline-offset-2"
              href={`https://www.youtube.com/results?search_query=${encodeURIComponent(curExercise.nameZh + ' 動作教學')}`}
              target="_blank" rel="noreferrer">看動作教學 ↗</a>
            {curExercise.supersetGroup && (
              <p className="ft-hero-sub text-xs font-extrabold underline underline-offset-2">超級組 {curExercise.supersetGroup}｜第 {active.cursorSet + 1} 輪{supersetNext ? `｜${supersetNext}` : ''}</p>
            )}
          </div>

          {restLeft !== null && (
            <div className="ft-glass ft-accessory pointer-events-none fixed left-4 right-4 z-40 mx-auto flex max-w-md items-center gap-3 rounded-full px-5 py-3">
              <span className="ft-sub text-sm font-bold">休息</span>
              <span className="text-lg font-extrabold">{restLeft} 秒</span>
              <span className="flex-1" />
              <button className="ft-muted-bg pointer-events-auto rounded-full px-3 py-1.5 text-xs font-bold"
                onClick={() => extendRest(30)}>+30 秒</button>
              <button className="ft-accent pointer-events-auto rounded-full px-3 py-1.5 text-xs font-extrabold"
                onClick={clearRest}>跳過</button>
            </div>
          )}

          <div className="rounded-2xl ft-card-bg border ft-border p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
            <p className="font-extrabold ft-text">
              第 {active.cursorSet + 1}／{curExercise.sets.length} 組
              {curPlanned?.targetReps != null && <span className="ft-sub">｜目標 {curPlanned.targetReps} 下</span>}
              {lastSet && <span className="ft-sub">｜上次 {fmtWeight(effectiveWeightKg(lastSet), unit)}×{lastSet.reps ?? '-'}</span>}
            </p>
            <div className="flex shrink-0 rounded-full ft-muted-bg p-0.5" role="group" aria-label="本組輸入單位">
              {(['kg', 'lb'] as WeightUnit[]).map((u) => (
                <button key={u} onClick={() => switchInputUnit(u)} aria-pressed={inputUnit === u}
                  className={`rounded-full px-3 py-1 text-xs font-extrabold ${inputUnit === u ? 'ft-accent' : 'ft-sub'}`}>
                  {u}
                </button>
              ))}
            </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {isDumbbellPairSlug(curExercise.exerciseSlug) || curPlanned?.targetWeightLeftKg != null ? (
                <>
                  {numField(`左手 ${inputUnit}`, input.left, (v) => setInput((prev) => ({ ...prev, left: v })))}
                  {numField(`右手 ${inputUnit}`, input.right, (v) => setInput((prev) => ({ ...prev, right: v })))}
                </>
              ) : (
                numField(
                  weightModeForSlug(curExercise.exerciseSlug) === 'assisted'
                    ? `輔助重量 ${inputUnit}`
                    : weightModeForSlug(curExercise.exerciseSlug) === 'bodyweight'
                      ? `額外負重 ${inputUnit}`
                      : `重量 ${inputUnit}`,
                  input.weight,
                  (v) => setInput((prev) => ({ ...prev, weight: v })),
                )
              )}
              {numField('次數', input.reps, (v) => setInput((prev) => ({ ...prev, reps: v })), '1')}
              {loadShowRpe() && numField('RPE（選填）', input.rpe, (v) => setInput((prev) => ({ ...prev, rpe: v })), '0.5')}
            </div>
            {weightModeForSlug(curExercise.exerciseSlug) === 'assisted' && (
              <p className="text-xs font-bold text-amber-600">
                輔助重量越大越輕鬆；實際負荷＝體重 {fmtWeight(loadBodyWeightKg(), unit)}－輔助重量，進步是輔助越來越少。
              </p>
            )}
            {weightModeForSlug(curExercise.exerciseSlug) === 'bodyweight' && (
              <p className="text-xs font-bold ft-sub">
                自體重動作：填額外負重，純自體重填 0；實際負荷＝體重 {fmtWeight(loadBodyWeightKg(), unit)}＋額外負重。
              </p>
            )}
            <div className="flex gap-2 items-center flex-wrap">
              {(Object.keys(SET_TYPE_LABEL) as SetType[]).map((t) => (
                <button key={t} onClick={() => setInput((prev) => ({ ...prev, setType: t }))}
                  className={`rounded-full px-3 py-1 text-xs font-extrabold ${input.setType === t ? 'ft-accent' : 'ft-muted-bg ft-sub'}`}>
                  {SET_TYPE_LABEL[t]}
                </button>
              ))}
              <input placeholder="備註（選填）" value={input.notes}
                onChange={(e) => setInput((prev) => ({ ...prev, notes: e.target.value }))}
                className="flex-1 min-w-32 rounded-xl border ft-border px-3 py-2 text-sm" />
            </div>
            <div className="relative">
              <button onClick={completeSet}
                className="w-full rounded-2xl ft-accent py-4 font-extrabold text-lg active:scale-[0.99] transition-transform">
                完成這組
              </button>
              {sparkleBurst !== null && SPARKLES.map((sp, i) => (
                <span key={`${sparkleBurst}-${i}`} className="ft-sparkle" aria-hidden="true"
                  style={{
                    fontSize: sp.size,
                    animationDelay: `${sp.delay}ms`,
                    ['--dx' as string]: `${sp.dx}px`,
                    ['--dy' as string]: `${sp.dy}px`,
                  }}>
                  {sp.char}
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <button onClick={addSet} className="flex-1 rounded-xl ft-muted-bg py-2 font-extrabold ft-sub">加一組</button>
              <button onClick={() => setSwapOpen(!swapOpen)} className="flex-1 rounded-xl ft-muted-bg py-2 font-extrabold ft-sub">換動作</button>
            </div>
            {swapOpen && (() => {
              const current = library.find((e) => e.slug === curExercise.exerciseSlug);
              const query = swapQuery.trim().toLowerCase();
              const inPlan = new Set(active.plan.map((e) => e.exerciseSlug));
              const list = query
                ? library.filter((e) => !inPlan.has(e.slug)
                  && (e.nameZh.includes(swapQuery.trim())
                    || e.nameEn.toLowerCase().includes(query)
                    || e.muscle.includes(swapQuery.trim())
                    || e.pattern.includes(swapQuery.trim())
                    || e.equipment.includes(swapQuery.trim())
                    || Object.entries(EXERCISE_ALIASES).some(
                      ([alias, slug]) => slug === e.slug && alias.includes(swapQuery.trim()))))
                : swapTab === '推薦'
                  ? similarExercises(library, curExercise.exerciseSlug).filter((e) => !inPlan.has(e.slug))
                  : library.filter((e) => e.muscle === swapTab && !inPlan.has(e.slug));
              return (
                <div className="space-y-2">
                  <p className="text-xs font-extrabold ft-sub">
                    目前：{curExercise.nameZh}
                    {current ? `（${current.muscle}｜${current.pattern}）` : ''}
                    ，推薦為相似肌群動作
                  </p>
                  <input
                    value={swapQuery}
                    onChange={(e) => setSwapQuery(e.target.value)}
                    placeholder="搜尋動作／肌群／器材"
                    className="w-full rounded-xl border ft-border px-3 py-2 text-sm font-bold ft-text"
                  />
                  <div className="flex gap-1 overflow-x-auto pb-1">
                    {(['推薦', ...MUSCLE_GROUPS] as const).map((tab) => (
                      <button key={tab}
                        onClick={() => { setSwapTab(tab); setSwapQuery(''); }}
                        className={`shrink-0 rounded-full px-3 py-1 text-xs font-extrabold ${
                          swapTab === tab && !query
                            ? 'ft-accent'
                            : 'ft-muted-bg ft-sub'
                        }`}>
                        {tab}
                      </button>
                    ))}
                  </div>
                  <div className="max-h-72 overflow-y-auto space-y-1">
                    {list.length === 0 && (
                      <p className="text-sm font-bold ft-sub px-1 py-2">沒有符合的動作</p>
                    )}
                    {list.map((e) => (
                      <button key={e.slug} onClick={() => swapExercise(e)}
                        className="flex w-full items-center justify-between rounded-lg ft-bg px-3 py-2 text-left">
                        <span className="text-sm font-bold ft-text">{e.nameZh}</span>
                        <span className="text-[11px] font-extrabold ft-sub">
                          {e.muscle}｜{e.pattern}｜{e.equipment}
                        </span>
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2 pt-1">
                    <input value={customName} onChange={(e) => setCustomName(e.target.value)}
                      placeholder="找不到？自建動作名稱"
                      className="flex-1 rounded-xl border ft-border px-3 py-2 text-sm font-bold ft-text" />
                    <select value={customMuscle}
                      onChange={(e) => setCustomMuscle(e.target.value as MuscleGroup)}
                      aria-label="自建動作肌群"
                      className="rounded-xl border ft-border px-2 py-2 text-sm font-bold ft-text">
                      {MUSCLE_GROUPS.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                    <select value={customEquipment}
                      onChange={(e) => setCustomEquipment(e.target.value)}
                      aria-label="自建動作器材"
                      className="rounded-xl border ft-border px-2 py-2 text-sm font-bold ft-text">
                      {['器械', '滑輪', '啞鈴', '槓鈴', '史密斯', '自體重'].map(
                        (m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                    <button disabled={!customName.trim()}
                      onClick={() => {
                        const entry = addCustomExercise(customName, customMuscle, customEquipment, library);
                        // 登入時同步雲端動作庫，換裝置也找得到
                        void (async () => {
                          try {
                            const supabase = getSupabase();
                            const { data } = supabase
                              ? await supabase.auth.getUser() : { data: { user: null } };
                            if (supabase && data.user) {
                              await supabase.from('exercises').upsert({
                                user_id: data.user.id, slug: entry.slug,
                                name_en: entry.nameEn, name_zh: entry.nameZh,
                                category: entry.pattern, equipment: entry.equipment,
                                default_rest_seconds: entry.restSeconds,
                                notes_zh: `${entry.nameZh}｜${entry.muscle}｜${entry.pattern}｜${entry.equipment}`, 
                              }, { onConflict: 'user_id,slug' });
                            }
                          } catch { /* 本機已存，雲端同步失敗不擋使用 */ }
                        })();
                        setCustomExercises(loadCustomExercises());
                        setCustomName('');
                        swapExercise(entry);
                      }}
                      className="rounded-xl ft-accent px-3 py-2 text-sm font-extrabold disabled:opacity-40">
                      新增並換上
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>

          <div className="rounded-2xl ft-card-bg border ft-border p-3 space-y-1">
            <p className="text-xs font-extrabold ft-sub">{curExercise.nameZh} 各組（打勾後自動套入後續空格）</p>
            {curExercise.sets.map((s, j) => {
              const rec = active.sets.find(
                (r) => r.exerciseSlug === curExercise.exerciseSlug && r.setIndex === j);
              const plannedKg = s.targetWeightLeftKg != null
                ? `${kgToDisplay(s.targetWeightLeftKg, unit)}+${kgToDisplay(s.targetWeightRightKg ?? s.targetWeightLeftKg, unit)}`
                : (s.targetWeightKg != null ? kgToDisplay(s.targetWeightKg, unit) : '-');
              return (
                <div key={j} className={`flex justify-between rounded-lg px-3 py-1.5 text-sm font-bold ${j === active.cursorSet && !rec ? 'ft-accent-soft ft-accent-text' : 'ft-bg ft-sub'}`}>
                  <span>第 {j + 1} 組</span>
                  {rec
                    ? <span>✓ {fmtWeight(effectiveWeightKg(rec), unit)} × {rec.reps ?? '-'}</span>
                    : <span className="ft-sub">{plannedKg}{unit} × {s.targetReps ?? '-'}</span>}
                </div>
              );
            })}
          </div>

          <div className="space-y-1">
            {active.plan.map((e, i) => {
              const done = active.sets.filter((s) => s.exerciseSlug === e.exerciseSlug).length;
              return (
                <button key={`${e.exerciseSlug}-${i}`} onClick={() => jumpTo(i)}
                  className={`flex w-full justify-between rounded-xl px-3 py-2 text-sm font-bold ${i === active.cursorExercise ? 'ft-accent-soft ft-accent-text' : 'ft-card-bg ft-sub border ft-border'}`}>
                  <span>{i + 1}. {e.nameZh}{e.supersetGroup ? `（超級組 ${e.supersetGroup}）` : ''}</span>
                  <span>{Math.min(done, e.sets.length)}／{e.sets.length} 組</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-2">
          {completed.length === 0 && <p className="font-bold ft-sub">尚無完成紀錄</p>}
          {completed.map((s) => (
            <div key={s.id} className="rounded-2xl ft-card-bg border ft-border p-4">
              <button className="w-full text-left" onClick={() => setHistoryOpenId(historyOpenId === s.id ? null : s.id)}>
                <p className="font-extrabold ft-text">
                  {sessionDateStr(s)} {s.titleZh}
                  <span className="ml-2 text-xs ft-sub">
                    {s.sets.length} 組｜{sessionDurationMin(s)} 分鐘｜{s.syncedAt ? '已同步' : '待同步'}
                  </span>
                </p>
              </button>
              {historyOpenId === s.id && (() => {
                // 依動作分組（首次出現順序），組內依組序；超級組交錯紀錄不再散列
                const groups: { name: string; sets: typeof s.sets }[] = [];
                for (const r of s.sets) {
                  const g = groups.find((x) => x.name === r.exerciseNameZh);
                  if (g) g.sets.push(r);
                  else groups.push({ name: r.exerciseNameZh, sets: [r] });
                }
                for (const g of groups) g.sets.sort((a, b) => a.setIndex - b.setIndex);
                return (
                <div className="mt-3 space-y-3">
                  {groups.map((g) => (
                    <div key={g.name}>
                      <p className="text-sm font-extrabold ft-text">{g.name}</p>
                      <ul className="mt-1 space-y-1">
                        {g.sets.map((r) => (
                          <li key={r.id}>
                            <button
                              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-bold ${
                                editingSet?.setId === r.id ? 'ft-accent-soft ft-accent-text' : 'ft-bg ft-sub'}`}
                              onClick={() => setEditingSet(editingSet?.setId === r.id ? null : {
                                sessionId: s.id, setId: r.id,
                                weight: prefillWeight(effectiveWeightKg(r), unit),
                                reps: String(r.reps ?? ''),
                              })}>
                              <span>第 {r.setIndex + 1} 組</span>
                              <span>
                                {fmtWeight(effectiveWeightKg(r), unit)} × {r.reps ?? '-'}
                                {r.setType !== 'normal' && `（${SET_TYPE_LABEL[r.setType]}）`}
                                {r.rpe != null && ` RPE ${r.rpe}`}
                                <span className="ml-2 text-xs opacity-60">更正</span>
                              </span>
                            </button>
                            {editingSet?.setId === r.id && (
                              <div className="mt-1 flex items-end gap-2 px-1">
                                <label className="space-y-1">
                                  <span className="block text-[11px] font-extrabold ft-sub">重量 {unit}</span>
                                  <input type="number" inputMode="decimal" aria-label={`更正重量 ${unit}`}
                                    value={editingSet.weight}
                                    onChange={(e) => setEditingSet({ ...editingSet, weight: e.target.value })}
                                    className="w-24 rounded-xl border ft-border px-3 py-2 text-sm font-bold ft-text" />
                                </label>
                                <label className="space-y-1">
                                  <span className="block text-[11px] font-extrabold ft-sub">次數</span>
                                  <input type="number" inputMode="numeric" aria-label="更正次數"
                                    value={editingSet.reps}
                                    onChange={(e) => setEditingSet({ ...editingSet, reps: e.target.value })}
                                    className="w-20 rounded-xl border ft-border px-3 py-2 text-sm font-bold ft-text" />
                                </label>
                                <button onClick={saveSetEdit}
                                  className="rounded-xl ft-accent px-3 py-2 text-sm font-extrabold">儲存</button>
                                <button onClick={() => deleteSet(s.id, r.id)}
                                  className="rounded-xl bg-red-600 px-3 py-2 text-sm font-extrabold text-white">刪此組</button>
                                <button onClick={() => setEditingSet(null)}
                                  className="rounded-xl ft-muted-bg px-3 py-2 text-sm font-extrabold ft-text">取消</button>
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                  {confirmDeleteId === s.id ? (
                    <div className="flex gap-2 pt-1">
                      <button onClick={() => void deleteHistorySession(s.id)}
                        className="rounded-xl bg-red-600 px-3 py-2 text-sm font-extrabold text-white">
                        確定刪除整場（無法復原）
                      </button>
                      <button onClick={() => setConfirmDeleteId(null)}
                        className="rounded-xl ft-muted-bg px-3 py-2 text-sm font-extrabold ft-text">取消</button>
                    </div>
                  ) : (
                    <button onClick={() => setConfirmDeleteId(s.id)}
                      className="pt-1 text-xs font-extrabold text-red-600 underline">刪除整場紀錄</button>
                  )}
                </div>
                );
              })()}
            </div>
          ))}
        </div>
      )}

      {tab === 'progress' && (
        <div className="space-y-4">
          <div className="rounded-2xl ft-card-bg border ft-border p-4">
            <h3 className="font-extrabold ft-text mb-2">體重紀錄</h3>
            <div className="flex gap-2">
              <input type="number" inputMode="decimal" placeholder={`今日體重 ${unit}`}
                value={bodyWeightInput} onChange={(e) => setBodyWeightInput(e.target.value)}
                className="flex-1 rounded-xl border ft-border px-3 py-2 text-sm font-bold ft-text" />
              <button onClick={addBodyWeight}
                className="rounded-xl ft-accent px-4 py-2 text-sm font-extrabold">記錄</button>
            </div>
            {bodyWeights.length === 0 ? (
              <p className="mt-2 text-sm font-bold ft-sub">尚無體重紀錄</p>
            ) : (
              <p className="mt-2 text-sm font-bold ft-sub">
                最新 {fmtWeight(bodyWeights[bodyWeights.length - 1].kg, unit)}（{bodyWeights[bodyWeights.length - 1].date}）
                {bodyWeights.length > 1 && (() => {
                  const first = bodyWeights[0];
                  const last = bodyWeights[bodyWeights.length - 1];
                  const diff = Math.round((kgToDisplay(last.kg, unit) - kgToDisplay(first.kg, unit)) * 10) / 10;
                  return `｜自 ${first.date} ${diff > 0 ? '+' : ''}${diff}${unit}`;
                })()}
              </p>
            )}
            {bodyWeights.length > 1 && (
              <ul className="mt-1 space-y-0.5 text-xs font-bold ft-sub">
                {[...bodyWeights].slice(-7).reverse().map((w) => (
                  <li key={w.date}>{w.date}　{fmtWeight(w.kg, unit)}</li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-2xl ft-card-bg border ft-border p-4">
            <h3 className="font-extrabold ft-text mb-2">每動作趨勢</h3>
            {trendExercises.length === 0 ? (
              <p className="font-bold ft-sub">尚無訓練紀錄，完成訓練後這裡會出現趨勢</p>
            ) : (
              <>
                <div className="flex gap-1 overflow-x-auto pb-1 mb-2">
                  {trendMuscles.map((m) => (
                    <button key={m}
                      onClick={() => setTrendMuscle(m)}
                      aria-pressed={activeTrendMuscle === m}
                      className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-extrabold ${
                        activeTrendMuscle === m
                          ? 'ft-accent'
                          : 'ft-muted-bg ft-sub'
                      }`}>
                      {m}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {trendList.map((e) => (
                    <button key={e.slug}
                      onClick={() => setTrendSlug(e.slug)}
                      aria-pressed={effectiveTrendSlug === e.slug}
                      className={`rounded-full px-3 py-1.5 text-xs font-extrabold ${
                        effectiveTrendSlug === e.slug
                          ? 'ft-accent'
                          : 'ft-muted-bg ft-sub'
                      }`}>
                      {e.nameZh}
                    </button>
                  ))}
                </div>
                {trendData.length ? (
                  <ResponsiveContainer width="100%" height={220}>
                    <ComposedChart data={trendData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" fontSize={11} />
                      <YAxis yAxisId="weight" orientation="left" fontSize={11}
                        stroke="#4f46e5" width={36} />
                      <YAxis yAxisId="volume" orientation="right" fontSize={11}
                        stroke="#10b981" width={44} />
                      <Tooltip formatter={(value, name) => [`${kgToDisplay(Number(value), unit)} ${unit}`, name]} />
                      <Legend wrapperStyle={{ fontSize: 11, fontWeight: 700 }} />
                      <Bar yAxisId="volume" dataKey="volume" name="總量（右軸）"
                        fill="#10b981" fillOpacity={0.45} />
                      <Line yAxisId="weight" type="monotone" dataKey="maxWeight"
                        name="最大重量（左軸）" stroke="#4f46e5" strokeWidth={2} />
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : <p className="font-bold ft-sub">此動作尚無紀錄</p>}
              </>
            )}
          </div>

          <div className="rounded-2xl ft-card-bg border ft-border p-4">
            <h3 className="font-extrabold ft-text mb-2">每週訓練量</h3>
            {weekly.length ? (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={weekly}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="weekStart" fontSize={11} />
                  <YAxis fontSize={11} />
                  <Tooltip />
                  <Bar dataKey="sets" name="組數" fill="#4f46e5" />
                  <Bar dataKey="volumeKg" name={`總量 ${unit}`} fill="#10b981" />
                </BarChart>
              </ResponsiveContainer>
            ) : <p className="font-bold ft-sub">尚無資料</p>}
          </div>

          <div className="rounded-2xl ft-card-bg border ft-border p-4">
            <h3 className="font-extrabold ft-text mb-2">PR 牆</h3>
            {prs.length === 0 && <p className="font-bold ft-sub">尚無 PR</p>}
            <div className="grid grid-cols-2 gap-2">
              {prs.map((pr) => (
                <div key={pr.exerciseSlug} className="rounded-xl ft-bg p-3">
                  <p className="font-extrabold ft-text text-sm">{pr.nameZh}</p>
                  <p className="text-xs font-bold ft-sub whitespace-nowrap">
                    最大 {fmtWeight(pr.maxWeightKg, unit)}
                  </p>
                  <p className="text-xs font-bold ft-sub whitespace-nowrap">
                    推估 1RM {fmtWeight(Math.round(pr.best1RM * 10) / 10, unit)}
                  </p>
                  <p className="text-xs font-bold ft-sub">{pr.date}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {showQuestionnaire && (
        <QuestionnaireModal onClose={() => setShowQuestionnaire(false)} />
      )}
      {scheduleEditorOpen && (
        <ScheduleEditorModal
          templates={templates}
          onClose={() => setScheduleEditorOpen(false)}
          onSave={handleSaveScheduleSettings}
        />
      )}
    </div>
  );
};

export default GuidedWorkout;
