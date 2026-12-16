// 完成效果（✨ 每組閃亮／動作完成鼓勵語／👏 完成訓練掌聲）共用開關
// 設定頁（SettingsModal）寫入、引導訓練（GuidedWorkout）觸發時即時讀取，
// 這樣在設定頁切換後不用重新整理就生效。
export const EFFECTS_KEY = 'ft2_sparkle_enabled';

export function loadEffectsEnabled(): boolean {
  return localStorage.getItem(EFFECTS_KEY) !== 'off';
}

export function saveEffectsEnabled(enabled: boolean): void {
  localStorage.setItem(EFFECTS_KEY, enabled ? 'on' : 'off');
}
