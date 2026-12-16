/** 引導訓練設定（localStorage，觸發時即時讀取，切換不用重新整理）。 */

function loadBool(key: string, fallback: boolean): boolean {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : raw === 'true';
  } catch {
    return fallback;
  }
}

function saveBool(key: string, value: boolean): void {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // 儲存失敗時維持本次工作階段的預設行為
  }
}

const REST_VIBRATE_KEY = 'ft2_rest_vibrate';
export const loadRestVibrate = (): boolean => loadBool(REST_VIBRATE_KEY, true);
export const saveRestVibrate = (v: boolean): void => saveBool(REST_VIBRATE_KEY, v);

const SHOW_RPE_KEY = 'ft2_show_rpe';
export const loadShowRpe = (): boolean => loadBool(SHOW_RPE_KEY, true);
export const saveShowRpe = (v: boolean): void => saveBool(SHOW_RPE_KEY, v);

const AUTO_FINISH_MIN_KEY = 'ft2_auto_finish_min';
export const AUTO_FINISH_OPTIONS = [15, 30, 45, 60] as const;

export function loadAutoFinishMin(): number {
  try {
    const raw = Number(localStorage.getItem(AUTO_FINISH_MIN_KEY));
    return (AUTO_FINISH_OPTIONS as readonly number[]).includes(raw) ? raw : 30;
  } catch {
    return 30;
  }
}

export function saveAutoFinishMin(minutes: number): void {
  try {
    localStorage.setItem(AUTO_FINISH_MIN_KEY, String(minutes));
  } catch {
    // 同上
  }
}
