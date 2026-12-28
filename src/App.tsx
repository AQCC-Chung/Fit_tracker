import React, { useEffect, useState } from 'react';
import GuidedWorkout from './fittracker/GuidedWorkout';
import SettingsModal from './fittracker/SettingsModal';
import { loadSchedule, loadSessions, saveSchedule, saveSessions } from './fittracker/store';
import { sessionElapsedSec } from './fittracker/logic';
import { loadAutoFinishMin } from './fittracker/settings';
import { loadBodyWeightKg, loadProfile, saveProfile } from './fittracker/profile';
import { parseBackup, type ParsedBackup } from './fittracker/backup';

function todayStr(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
}

const App: React.FC = () => {
  const [showSettings, setShowSettings] = useState(false);
  const [notice, setNotice] = useState('');
  const [pendingImport, setPendingImport] = useState<ParsedBackup | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [updateReady, setUpdateReady] = useState(false);

  // 新版偵測：iOS 主畫面 App 會快取 index.html，重新整理不一定拿到新版。
  // 比對線上 index.html 的 bundle hash 與目前載入的，不同就提示更新。
  useEffect(() => {
    let lastCheck = 0;
    const check = async () => {
      if (Date.now() - lastCheck < 5 * 60 * 1000) return;
      lastCheck = Date.now();
      try {
        const current = document.querySelector('script[src*="assets/index-"]')
          ?.getAttribute('src')?.match(/assets\/index-[^"]+\.js/)?.[0];
        if (!current) return;
        const res = await fetch(`index.html?t=${Date.now()}`, { cache: 'no-store' });
        const html = await res.text();
        const latest = html.match(/assets\/index-[^"]+\.js/)?.[0];
        if (latest && latest !== current) setUpdateReady(true);
      } catch { /* 離線略過 */ }
    };
    void check();
    const onVisible = () => { if (document.visibilityState === 'visible') void check(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
  const today = todayStr();

  // 累積時間：引導訓練第一筆紀錄起算、每秒更新；
  // 閒置達自動結束門檻封頂於最後一筆 +5 分鐘，按完成訓練停在結束時間。
  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      const todaySessions = loadSessions().filter(
        (s) => s.sets.length > 0 && s.startedAt.slice(0, 10) === today,
      );
      setElapsedSec(
        todaySessions.reduce(
          (sum, s) => sum + sessionElapsedSec(s, now, loadAutoFinishMin() * 60000),
          0,
        ),
      );
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [today]);

  // 消耗估算：中等強度重訓 MET 5.0 × 體重 × 時數（試算表公式為正式計算）
  const kcal = Math.round(5.0 * loadBodyWeightKg() * (elapsedSec / 3600));

  const handleDownload = () => {
    const backup = {
      version: 1,
      exportedAt: new Date().toISOString(),
      sessions: loadSessions(),
      schedule: loadSchedule(),
      profile: loadProfile(),
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fittracker-backup-${today}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setNotice('備份檔已下載');
  };

  const handleImport = async (file: File) => {
    try {
      const backup = parseBackup(JSON.parse(await file.text()) as unknown);
      setPendingImport(backup);
    } catch (e) {
      setNotice(`匯入失敗：${(e as Error).message}`);
    }
  };

  const confirmImport = () => {
    if (!pendingImport) return;
    saveSessions(pendingImport.sessions);
    if (pendingImport.schedule) saveSchedule(pendingImport.schedule);
    if (pendingImport.profile) saveProfile(pendingImport.profile);
    setPendingImport(null);
    setNotice('資料已還原，重新整理後生效');
  };

  const now = new Date();
  const dateLabel = `${now.getMonth() + 1}月${now.getDate()}日 星期${'日一二三四五六'[now.getDay()]}`;
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const mondayStr = monday.toISOString().slice(0, 10);
  const weekDone = loadSessions().filter(
    (x) => x.status === 'completed' && x.startedAt.slice(0, 10) >= mondayStr,
  ).length;
  const weekTarget = loadProfile().trainingDays.length;

  return (
    <div className="ft-bg ft-text min-h-screen flex flex-col pb-36 relative">
      <header className="ft-safe-top mx-auto w-full max-w-xl px-5 pt-4">
        <p className="ft-sub text-[13px] font-semibold">{dateLabel}</p>
        <h1 className="text-[34px] font-extrabold tracking-tight leading-tight">今天</h1>
        <div className="ft-card-bg mt-3 flex justify-between rounded-3xl p-4">
          <div>
            <p className="text-[22px] font-extrabold leading-none">{kcal}</p>
            <p className="ft-sub mt-1 text-[11px] font-semibold">消耗 KCAL</p>
          </div>
          <div>
            <p className="text-[22px] font-extrabold leading-none">{formatTime(elapsedSec)}</p>
            <p className="ft-sub mt-1 text-[11px] font-semibold">累積時間</p>
          </div>
          <div>
            <p className="text-[22px] font-extrabold leading-none">{weekDone}/{weekTarget}</p>
            <p className="ft-sub mt-1 text-[11px] font-semibold">本週訓練</p>
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto w-full px-4 pt-4">
        <GuidedWorkout onOpenSettings={() => setShowSettings(true)} />
      </main>

      {updateReady && (
        <button onClick={() => window.location.reload()}
          className="ft-accent fixed left-1/2 top-[calc(16px+env(safe-area-inset-top))] z-[140] w-[min(92vw,26rem)] -translate-x-1/2 rounded-full px-5 py-3 text-sm font-extrabold shadow-2xl">
          有新版 FitTracker，點此更新（訓練紀錄不受影響）
        </button>
      )}

      {notice && (
        <button onClick={() => setNotice('')}
          className="ft-hero fixed left-1/2 top-[calc(16px+env(safe-area-inset-top))] z-[130] w-[min(92vw,26rem)] -translate-x-1/2 rounded-full px-5 py-3 text-sm font-bold shadow-2xl">
          {notice}
        </button>
      )}

      {pendingImport && (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/40 backdrop-blur-sm" onClick={() => setPendingImport(null)}>
          <div className="ft-sheet ft-bg w-full max-w-md rounded-t-[2rem] p-6 pb-[calc(24px+env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-extrabold">匯入備份？</h2>
            <p className="ft-sub mt-1 text-sm">
              匯出日期 {pendingImport.exportedAt ? pendingImport.exportedAt.slice(0, 10) : '未知（舊版備份）'}，
              訓練紀錄 {pendingImport.sessions.length} 筆。將覆蓋本機訓練紀錄，未同步紀錄可能遺失。
            </p>
            <button onClick={confirmImport} className="ft-accent mt-5 w-full rounded-full py-3.5 font-extrabold">確定匯入</button>
            <button onClick={() => setPendingImport(null)} className="ft-muted-bg mt-2 w-full rounded-full py-3.5 font-bold">取消</button>
          </div>
        </div>
      )}

      {showSettings && (
        <SettingsModal
          onClose={() => setShowSettings(false)}
          onDownload={handleDownload}
          onImport={handleImport}
        />
      )}
    </div>
  );
};

export default App;
