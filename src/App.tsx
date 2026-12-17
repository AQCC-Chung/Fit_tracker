import React, { useEffect, useState } from 'react';
import GuidedWorkout from './fittracker/GuidedWorkout';
import SettingsModal from './fittracker/SettingsModal';
import { loadSchedule, loadSessions, saveSchedule, saveSessions } from './fittracker/store';
import { sessionElapsedSec } from './fittracker/logic';
import { loadAutoFinishMin } from './fittracker/settings';
import { loadBodyWeightKg, loadProfile, saveProfile } from './fittracker/profile';
import { parseBackup } from './fittracker/backup';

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
  const [elapsedSec, setElapsedSec] = useState(0);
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
    alert('備份檔已下載！');
  };

  const handleImport = async (file: File) => {
    try {
      const backup = parseBackup(JSON.parse(await file.text()) as unknown);
      const exportedOn = backup.exportedAt
        ? backup.exportedAt.slice(0, 10)
        : '未知（舊版備份）';
      const confirmed = window.confirm(
        `備份資訊：匯出日期 ${exportedOn}，訓練紀錄 ${backup.sessions.length} 筆。\n` +
          '將覆蓋本機訓練紀錄，未同步紀錄可能遺失。確定要匯入嗎？',
      );
      if (!confirmed) return;
      saveSessions(backup.sessions);
      if (backup.schedule) saveSchedule(backup.schedule);
      if (backup.profile) saveProfile(backup.profile);
      alert('資料已成功還原！重新整理後生效。');
    } catch (e) {
      alert(`匯入失敗：${(e as Error).message}`);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col pb-10 pt-28 relative">
      <header className="fixed top-0 left-0 right-0 z-40 bg-[#0f172a] text-white shadow-2xl border-b border-slate-800">
        <div className="px-5 pt-5 pb-3 flex justify-between items-center max-w-xl mx-auto">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowSettings(true)}
              className="p-2 bg-slate-800 rounded-xl hover:bg-slate-700 transition-colors"
              aria-label="設定"
            >
              ⚙️
            </button>
            <div className="flex flex-col">
              <h1 className="text-xl font-black tracking-tight text-white flex items-center gap-2">
                <span className="bg-indigo-600 px-2 py-0.5 rounded italic text-sm">FIT</span>
                <span>TRACKER</span>
              </h1>
              <p className="text-[9px] font-bold text-slate-500 uppercase tracking-widest mt-1">{today}</p>
            </div>
          </div>
          <div className="flex gap-4">
            <div className="flex flex-col items-end">
              <span className="text-[9px] font-bold text-slate-500 uppercase tracking-tighter">消耗估算</span>
              <p className="text-lg font-black text-indigo-400 leading-none mt-1">
                {kcal} <small className="text-[8px]">KCAL</small>
              </p>
            </div>
            <div className="w-px h-8 bg-slate-800" />
            <div className="flex flex-col items-end">
              <span className="text-[9px] font-bold text-slate-500 uppercase tracking-tighter">累積時間</span>
              <p className="text-lg font-black text-white leading-none mt-1">{formatTime(elapsedSec)}</p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto w-full px-4">
        <GuidedWorkout />
      </main>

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
