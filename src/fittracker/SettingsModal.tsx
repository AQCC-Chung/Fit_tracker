import React, { useEffect, useRef, useState } from 'react';
import { loadEffectsEnabled, saveEffectsEnabled } from './effects';
import {
  AUTO_FINISH_OPTIONS,
  loadAutoFinishMin,
  loadRestVibrate,
  loadShowRpe,
  saveAutoFinishMin,
  saveRestVibrate,
  saveShowRpe,
} from './settings';
import { flushSyncQueue, loadQueue } from './store';
import { getSupabase } from './supabaseClient';
import { loadProfile, saveProfile, type UserProfile } from './profile';
import {
  backendSetupLink, clearBackendConfig, getBackendConfig, saveBackendConfig,
} from './supabaseClient';
import QuestionnaireModal from './QuestionnaireModal';
import { displayToKg, kgToDisplay, loadUnit, saveUnit, type WeightUnit } from './units';
// 一鍵建置 SQL 唯一來源為 supabase/setup.sql，build 時以 ?raw 內嵌，
// 前端複製到的永遠與 repo 同一份，不另存副本避免漂移。
import setupSql from '../../supabase/setup.sql?raw';


interface Props {
  onClose: () => void;
  onDownload: () => void;
  onImport: (file: File) => void;
}

const Toggle: React.FC<{
  icon: string;
  title: string;
  desc: string;
  value: boolean;
  onToggle: () => void;
}> = ({ icon, title, desc, value, onToggle }) => (
  <div className="flex items-center justify-between ft-bg p-4 rounded-2xl">
    <div className="flex items-center gap-3">
      <span className="text-lg">{icon}</span>
      <div>
        <p className="text-xs font-extrabold ft-text">{title}</p>
        <p className="text-[11px] ft-sub">{desc}</p>
      </div>
    </div>
    <button
      onClick={onToggle}
      aria-pressed={value}
      aria-label={`切換${title}`}
      className={`w-12 h-7 rounded-full transition-all relative shrink-0 ${value ? 'ft-accent' : 'ft-muted-bg'}`}
    >
      <div className={`w-5 h-5 ft-card-bg rounded-full shadow absolute top-1 transition-all ${value ? 'left-6' : 'left-1'}`} />
    </button>
  </div>
);

const SettingsModal: React.FC<Props> = ({ onClose, onDownload, onImport }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [effectsEnabled, setEffectsEnabled] = useState<boolean>(() => loadEffectsEnabled());
  const [restVibrate, setRestVibrate] = useState<boolean>(() => loadRestVibrate());
  const [showRpe, setShowRpe] = useState<boolean>(() => loadShowRpe());
  const [autoFinishMin, setAutoFinishMin] = useState<number>(() => loadAutoFinishMin());
  const [syncEmail, setSyncEmail] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [unit, setUnitState] = useState<WeightUnit>(() => loadUnit());
  const [bodyWeightText, setBodyWeightText] = useState<string | null>(null);
  const [deleteAccountMsg, setDeleteAccountMsg] = useState('');
  const deleteAccount = async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    const { data, error } = await supabase.functions.invoke('delete-account');
    if (error || data?.error) {
      setDeleteAccountMsg(data?.error ?? '刪除失敗，請稍後再試');
      return;
    }
    await supabase.auth.signOut();
    localStorage.clear();
    window.location.reload();
  };
  const [inviteMsg, setInviteMsg] = useState('');
  const [inviting, setInviting] = useState(false);
  const [queueCount, setQueueCount] = useState<number>(() => loadQueue().length);
  const [syncMsg, setSyncMsg] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [profile, setProfile] = useState<UserProfile>(() => loadProfile());
  const [profileMsg, setProfileMsg] = useState('');
  const backend = getBackendConfig();
  const [backendUrl, setBackendUrl] = useState(backend?.custom ? backend.url : '');
  const [backendKey, setBackendKey] = useState(backend?.custom ? backend.anonKey : '');
  const [backendMsg, setBackendMsg] = useState('');
  const [showQuestionnaire, setShowQuestionnaire] = useState(false);
  const [sqlMsg, setSqlMsg] = useState('');
  const [showSqlFallback, setShowSqlFallback] = useState(false);
  const sqlTextareaRef = useRef<HTMLTextAreaElement>(null);

  const handleCopySetupSql = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable');
      await navigator.clipboard.writeText(setupSql);
      setShowSqlFallback(false);
      setSqlMsg('建置 SQL 已複製，貼進自己 Supabase 的 SQL Editor 執行一次即可');
    } catch {
      // 剪貼簿不可用（權限／非安全環境）時顯示全文供手動全選複製
      setShowSqlFallback(true);
      setSqlMsg('自動複製失敗，請在下方文字框全選複製');
      requestAnimationFrame(() => {
        sqlTextareaRef.current?.focus();
        sqlTextareaRef.current?.select();
      });
    }
  };

  const handleSaveProfile = async () => {
    saveProfile(profile);
    // 同步至 Supabase profiles 表（表未建立時靜默略過，本機已生效）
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
      // 本機已儲存
    }
    setProfileMsg('已儲存，輔助／自體重負荷計算即時生效');
  };

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    void supabase.auth.getUser().then(({ data }) => {
      setSyncEmail(data.user?.email ?? null);
    });
  }, []);

  const handleSyncNow = async () => {
    setSyncing(true);
    setSyncMsg('');
    const done = await flushSyncQueue();
    const remaining = loadQueue().length;
    setQueueCount(remaining);
    setSyncMsg(
      remaining === 0
        ? done.length > 0
          ? `已同步 ${done.length} 筆，佇列清空`
          : '沒有待同步資料'
        : `仍有 ${remaining} 筆待同步（可能未登入或離線）`,
    );
    setSyncing(false);
  };

  const handleInvite = async () => {
    const supabase = getSupabase();
    if (!supabase) { setInviteMsg('尚未連接後端'); return; }
    setInviting(true);
    setInviteMsg('');
    try {
      const { data, error } = await supabase.functions.invoke('invite-user', {
        body: { email: inviteEmail.trim() },
      });
      if (error) {
        // Edge Function 回的中文錯誤訊息在 response body
        let msg = '邀請失敗，請稍後再試';
        try {
          const body = await (error as { context?: Response }).context?.json();
          if (body?.error) msg = body.error;
        } catch { /* 維持預設訊息 */ }
        setInviteMsg(msg);
      } else {
        setInviteMsg(`已寄出邀請信至 ${data?.email ?? inviteEmail.trim()}，對方點連結設密碼後即可登入`);
        setInviteEmail('');
      }
    } catch {
      setInviteMsg('邀請失敗（網路或函式未部署），請稍後再試');
    }
    setInviting(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImport(file);
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm animate-in fade-in" onClick={onClose}>
      <div
        className="ft-sheet ft-bg w-full max-w-md h-[90vh] sm:h-auto sm:max-h-[90vh] rounded-t-[2rem] sm:rounded-[2rem] shadow-2xl p-6 sm:p-8 space-y-4 overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-2 px-2">
          <h2 className="text-2xl font-extrabold ft-text tracking-tight">設定</h2>
          <button onClick={onClose} className="w-8 h-8 rounded-full ft-muted-bg ft-sub flex items-center justify-center hover:ft-muted-bg hover:ft-text transition-colors">
            <span className="sr-only">關閉</span>
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        {/* Profile (parameterized) */}
        <div className="ft-card-bg p-5 rounded-3xl shadow-sm border ft-border space-y-3">
          <p className="text-[11px] font-extrabold ft-accent-text uppercase tracking-widest ml-1">個人檔案</p>
          <div className="grid grid-cols-3 gap-3">
            {([
              { label: `體重 (${unit})`, key: 'bodyWeightKg', step: '0.1' },
              { label: '身高 (cm)', key: 'heightCm', step: '1' },
              { label: '年齡 (y)', key: 'age', step: '1' },
            ] as const).map((item) => (
              <div key={item.key} className="space-y-1">
                <label className="text-[11px] font-extrabold ft-sub uppercase tracking-widest ml-1">{item.label}</label>
                <input
                  type="number"
                  inputMode="decimal"
                  step={item.step}
                  value={item.key === 'bodyWeightKg'
                    ? (bodyWeightText ?? (profile.bodyWeightKg ? String(kgToDisplay(profile.bodyWeightKg, unit)) : ''))
                    : (profile[item.key] || '')}
                  onChange={(e) => {
                    if (item.key === 'bodyWeightKg') {
                      setBodyWeightText(e.target.value);
                      setProfile({ ...profile, bodyWeightKg: displayToKg(Number(e.target.value) || 0, unit) });
                    } else {
                      setProfile({ ...profile, [item.key]: Number(e.target.value) });
                    }
                  }}
                  className="w-full ft-bg border-2 ft-border p-3 rounded-2xl text-sm font-extrabold ft-text focus:outline-none focus:ft-border-accent transition-all text-center"
                />
              </div>
            ))}
          </div>
          <p className="text-[11px] ft-sub ml-1">
            體重用於輔助引體與自體重動作的實際負荷計算；熱量計算以試算表公式為準。
          </p>
          <button
            onClick={() => void handleSaveProfile()}
            className="w-full p-3 ft-accent rounded-2xl text-xs font-extrabold"
          >
            儲存個人檔案
          </button>
          {profileMsg && <p className="text-[11px] font-extrabold ft-success-text ml-1">{profileMsg}</p>}
          <button
            onClick={() => setShowQuestionnaire(true)}
            className="w-full flex items-center gap-3 p-4 ft-accent-soft rounded-2xl hover:ft-accent-soft transition-all"
          >
            <span className="text-lg">📋</span>
            <div className="text-left">
              <span className="text-xs font-extrabold ft-accent-text block">問卷產生課表</span>
              <span className="text-[11px] ft-accent-text">
                依目標／天數／器材／傷病產生課表，預覽後才套用
              </span>
            </div>
          </button>
        </div>

        {/* Guided Workout */}
        <div className="ft-card-bg p-5 rounded-3xl shadow-sm border ft-border space-y-4">
          <p className="text-[11px] font-extrabold ft-sub uppercase tracking-widest ml-1">引導訓練</p>
          <Toggle
            icon="✨"
            title="完成效果"
            desc="每組閃亮、動作完成鼓勵語、完成訓練掌聲"
            value={effectsEnabled}
            onToggle={() => {
              const next = !effectsEnabled;
              saveEffectsEnabled(next);
              setEffectsEnabled(next);
            }}
          />
          <Toggle
            icon="📳"
            title="休息結束震動"
            desc="倒數歸零或鎖屏期間結束、回到畫面時震動提醒"
            value={restVibrate}
            onToggle={() => {
              const next = !restVibrate;
              saveRestVibrate(next);
              setRestVibrate(next);
            }}
          />
          <Toggle
            icon="🎚️"
            title="RPE 欄位"
            desc="每組輸入區顯示自覺用力程度（選填）"
            value={showRpe}
            onToggle={() => {
              const next = !showRpe;
              saveShowRpe(next);
              setShowRpe(next);
            }}
          />
          <div className="ft-bg p-4 rounded-2xl">
            <div className="flex items-center gap-3">
              <span className="text-lg">🏁</span>
              <div>
                <p className="text-xs font-extrabold ft-text">自動結束閒置時間</p>
                <p className="text-[11px] ft-sub">
                  最後一筆紀錄後無新增達此時間，自動結束訓練（結束時間為最後一筆後 5 分鐘）
                </p>
              </div>
            </div>
            <div className="flex gap-2 mt-3">
              {AUTO_FINISH_OPTIONS.map((min) => (
                <button
                  key={min}
                  onClick={() => {
                    saveAutoFinishMin(min);
                    setAutoFinishMin(min);
                  }}
                  className={`flex-1 py-2 rounded-xl text-xs font-extrabold transition-all ${
                    autoFinishMin === min
                      ? 'ft-accent'
                      : 'ft-card-bg ft-sub border ft-border'
                  }`}
                >
                  {min} 分鐘
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Weight unit */}
        <div className="ft-card-bg p-5 rounded-3xl shadow-sm border ft-border space-y-3">
          <p className="text-[11px] font-extrabold ft-sub uppercase tracking-widest ml-1">重量單位</p>
          <div className="flex gap-2">
            {(['kg', 'lb'] as WeightUnit[]).map((u) => (
              <button key={u}
                onClick={() => { saveUnit(u); setUnitState(u); setBodyWeightText(null); }}
                aria-pressed={unit === u}
                className={`flex-1 py-2 rounded-xl text-xs font-extrabold transition-all ${
                  unit === u ? 'ft-accent' : 'ft-bg ft-sub border ft-border'
                }`}>
                {u === 'kg' ? '公斤 kg' : '磅 lb'}
              </button>
            ))}
          </div>
          <p className="text-[11px] ft-sub ml-1">只改顯示與輸入單位，紀錄一律以 kg 儲存，切換不影響既有數據。</p>
        </div>

        {/* Sync Status */}
        <div className="ft-card-bg p-5 rounded-3xl shadow-sm border ft-border space-y-3">
          <p className="text-[11px] font-extrabold ft-sub uppercase tracking-widest ml-1">同步狀態</p>
          <div className="ft-bg p-4 rounded-2xl space-y-1">
            <p className="text-xs font-extrabold ft-text">
              {syncEmail ? `已登入：${syncEmail}` : '尚未登入 Supabase'}
            </p>
            <p className="text-[11px] ft-sub">
              待同步 {queueCount} 筆。訓練紀錄會自動上傳雲端，換裝置登入同一帳號即可接續。
            </p>
            {syncMsg && <p className="text-[11px] font-extrabold ft-accent-text">{syncMsg}</p>}
          </div>
          <button
            onClick={() => void handleSyncNow()}
            disabled={syncing}
            className="w-full flex items-center gap-3 p-4 ft-accent-soft rounded-2xl hover:ft-accent-soft transition-all disabled:opacity-50"
          >
            <span className="text-lg">{syncing ? '⏳' : '🔄'}</span>
            <div className="text-left">
              <span className="text-xs font-extrabold ft-accent-text block">
                {syncing ? '同步中...' : '立即同步'}
              </span>
              <span className="text-[11px] ft-accent-text">把待同步佇列送上 Supabase</span>
            </div>
          </button>
        </div>

        {/* Invite (owner only; function enforces) */}
        {syncEmail === 'aqwezc12@gmail.com' && (
        <div className="ft-card-bg p-5 rounded-3xl shadow-sm border ft-border space-y-3">
          <p className="text-[11px] font-extrabold ft-accent-text uppercase tracking-widest ml-1">邀請熟人</p>
          <p className="text-[11px] ft-sub ml-1">
            輸入對方 email 寄出邀請信，對方設密碼後登入即可使用自己的課表，資料彼此隔離。
            此功能僅專案擁有者可用，不開放受邀者再邀請別人。
          </p>
          <input
            type="email"
            inputMode="email"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="受邀者 email"
            className="w-full ft-bg border-2 ft-border p-3 rounded-2xl text-xs font-bold ft-text focus:outline-none focus:ft-border-accent"
          />
          <button
            onClick={() => void handleInvite()}
            disabled={inviting || !inviteEmail.trim()}
            className="w-full p-3 ft-accent rounded-2xl text-xs font-extrabold disabled:opacity-50"
          >
            {inviting ? '寄送中...' : '寄出邀請'}
          </button>
          {inviteMsg && <p className="text-[11px] font-extrabold ft-accent-text ml-1">{inviteMsg}</p>}
        </div>
        )}

        {/* Data Section */}
        <div className="ft-card-bg p-5 rounded-3xl shadow-sm border ft-border space-y-3">
          <p className="text-[11px] font-extrabold ft-accent-text uppercase tracking-widest ml-1">資料管理</p>

          <button
            onClick={onDownload}
            className="w-full flex items-center gap-3 p-4 ft-accent-soft rounded-2xl hover:ft-accent-soft transition-all"
          >
            <span className="text-lg">📥</span>
            <div className="text-left">
              <span className="text-xs font-extrabold ft-accent-text block">下載備份檔</span>
              <span className="text-[11px] ft-accent-text">匯出 JSON：本機訓練紀錄、排程與個人檔案</span>
            </div>
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-full flex items-center gap-3 p-4 bg-amber-50 rounded-2xl hover:bg-amber-100 transition-all"
          >
            <span className="text-lg">📤</span>
            <div className="text-left">
              <span className="text-xs font-extrabold text-amber-700 block">匯入資料</span>
              <span className="text-[11px] text-amber-400">從 JSON 備份檔還原（舊版備份亦可）</span>
            </div>
          </button>
          <input ref={fileInputRef} type="file" accept=".json" onChange={handleFileChange} className="hidden" />
        </div>

        {/* Advanced: self-hosted backend */}
        <div className="ft-card-bg p-5 rounded-3xl shadow-sm border ft-border space-y-3">
          <button
            onClick={() => setShowAdvanced((v) => !v)}
            aria-expanded={showAdvanced}
            className="w-full flex items-center justify-between"
          >
            <span className="text-[11px] font-extrabold ft-accent-text uppercase tracking-widest ml-1">
              進階：自建後端
            </span>
            <span className="text-xs font-extrabold ft-sub">{showAdvanced ? '收起 ▲' : '展開 ▼'}</span>
          </button>
          {!showAdvanced && (
            <p className="text-[11px] ft-sub ml-1">
              使用預設後端或受邀加入者不需更動；想把資料存進自己的 Supabase 專案再展開。
            </p>
          )}
          {showAdvanced && (
            <div className="space-y-4">
        {/* Backend Connection (bring your own Supabase) */}
        <div className="ft-card-bg p-5 rounded-3xl shadow-sm border ft-border space-y-3">
          <p className="text-[11px] font-extrabold ft-accent-text uppercase tracking-widest ml-1">後端連線</p>
          <p className="text-[11px] ft-sub ml-1">
            目前：{backend?.custom ? `自訂後端 ${backend.url}` : '預設後端'}。
            填入自己的 Supabase Project URL 與 anon key 後，資料存入自己的專案（anon key 為公開金鑰，保護靠 RLS）。
          </p>
          <input
            value={backendUrl}
            onChange={(e) => setBackendUrl(e.target.value)}
            placeholder="Supabase Project URL"
            className="w-full ft-bg border-2 ft-border p-3 rounded-2xl text-xs font-bold ft-text focus:outline-none focus:ft-border-accent"
          />
          <input
            value={backendKey}
            onChange={(e) => setBackendKey(e.target.value)}
            placeholder="anon key"
            className="w-full ft-bg border-2 ft-border p-3 rounded-2xl text-xs font-bold ft-text focus:outline-none focus:ft-border-accent"
          />
          <div className="flex gap-2">
            <button
              onClick={() => {
                if (!backendUrl.trim() || !backendKey.trim()) {
                  setBackendMsg('URL 與 anon key 都要填');
                  return;
                }
                saveBackendConfig(backendUrl, backendKey);
                setBackendMsg('已儲存，重新整理後連到自訂後端');
              }}
              className="flex-1 p-3 ft-accent rounded-2xl text-xs font-extrabold"
            >
              儲存後端設定
            </button>
            <button
              onClick={() => {
                clearBackendConfig();
                setBackendUrl('');
                setBackendKey('');
                setBackendMsg('已清除，重新整理後回到預設後端');
              }}
              className="flex-1 p-3 ft-muted-bg ft-sub rounded-2xl text-xs font-extrabold"
            >
              回到預設
            </button>
          </div>
          {backendUrl.trim() && backendKey.trim() && (
            <button
              onClick={() => {
                void navigator.clipboard?.writeText(backendSetupLink(backendUrl.trim(), backendKey.trim()));
                setBackendMsg('設定連結已複製，對方點開即自動填入');
              }}
              className="w-full p-3 ft-accent-soft ft-accent-text rounded-2xl text-xs font-extrabold"
            >
              複製設定連結（給其他裝置／使用者）
            </button>
          )}
          {backendMsg && <p className="text-[11px] font-extrabold ft-success-text ml-1">{backendMsg}</p>}
        </div>

        {/* Setup SQL (bring your own Supabase) */}
        <div className="ft-card-bg p-5 rounded-3xl shadow-sm border ft-border space-y-3">
          <p className="text-[11px] font-extrabold ft-accent-text uppercase tracking-widest ml-1">建置 SQL</p>
          <p className="text-[11px] ft-sub ml-1">
            自建後端用：複製全文，貼進自己 Supabase 專案的 SQL Editor 執行一次（建表＋RLS＋動作庫）。
            SQL 隨網站更新，複製到的永遠是最新版；日後有更新時重跑一次即可（冪等，不傷既有資料）。
          </p>
          <button
            onClick={() => void handleCopySetupSql()}
            className="w-full flex items-center gap-3 p-4 ft-accent-soft rounded-2xl hover:ft-accent-soft transition-all"
          >
            <span className="text-lg">🗄️</span>
            <div className="text-left">
              <span className="text-xs font-extrabold ft-accent-text block">複製建置 SQL 全文</span>
              <span className="text-[11px] ft-accent-text">貼進自己 Supabase SQL Editor，按 Run</span>
            </div>
          </button>
          {sqlMsg && <p className="text-[11px] font-extrabold ft-success-text ml-1">{sqlMsg}</p>}
          {showSqlFallback && (
            <textarea
              ref={sqlTextareaRef}
              readOnly
              value={setupSql}
              rows={8}
              aria-label="建置 SQL 全文"
              onFocus={(e) => e.target.select()}
              className="w-full ft-bg border-2 ft-border p-3 rounded-2xl text-[11px] font-mono ft-sub focus:outline-none focus:ft-border-accent"
            />
          )}
        </div>

            </div>
          )}
        </div>

        {syncEmail && syncEmail !== 'aqwezc12@gmail.com' && (
          <div className="ft-card-bg p-5 rounded-3xl shadow-sm border ft-border space-y-3">
            <p className="text-[11px] font-extrabold text-red-600 uppercase tracking-widest ml-1">刪除帳號</p>
            <p className="text-[11px] ft-sub ml-1">
              刪除你的帳號與全部雲端資料（訓練紀錄、課表、排程），無法復原。
              本機資料也會一併清除。
            </p>
            {confirmDeleteAccount ? (
              <div className="flex gap-2">
                <button onClick={() => void deleteAccount()}
                  className="rounded-xl bg-red-600 px-4 py-2 text-sm font-extrabold text-white">
                  確定刪除我的帳號
                </button>
                <button onClick={() => setConfirmDeleteAccount(false)}
                  className="rounded-xl ft-muted-bg px-4 py-2 text-sm font-extrabold ft-text">取消</button>
              </div>
            ) : (
              <button onClick={() => setConfirmDeleteAccount(true)}
                className="text-sm font-extrabold text-red-600 underline">刪除我的帳號…</button>
            )}
            {deleteAccountMsg && (
              <p className="text-[11px] font-extrabold text-red-600 ml-1">{deleteAccountMsg}</p>
            )}
          </div>
        )}

      </div>
      {showQuestionnaire && (
        <QuestionnaireModal onClose={() => setShowQuestionnaire(false)} />
      )}
    </div>
  );
};

export default SettingsModal;
