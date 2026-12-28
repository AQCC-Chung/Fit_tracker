/**
 * 重量單位：儲存一律 kg（唯一權威），lb 只存在於顯示與輸入換算。
 * 1 lb = 0.45359237 kg（國際磅定義）。
 */
export type WeightUnit = 'kg' | 'lb';

export const LB_PER_KG = 1 / 0.45359237;
const UNIT_KEY = 'ft2_weight_unit';

export function loadUnit(): WeightUnit {
  return localStorage.getItem(UNIT_KEY) === 'lb' ? 'lb' : 'kg';
}

export function saveUnit(unit: WeightUnit): void {
  localStorage.setItem(UNIT_KEY, unit);
  window.dispatchEvent(new Event('ft2-unit-change'));
}

const round = (v: number, digits: number) => {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
};

/** kg → 顯示數值（lb 取 1 位小數，kg 原值）。 */
export function kgToDisplay(kg: number, unit: WeightUnit): number {
  return unit === 'lb' ? round(kg * LB_PER_KG, 1) : kg;
}

/** 輸入數值 → kg 儲存值（lb 換算後取 2 位小數，避免浮點長尾）。 */
export function displayToKg(value: number, unit: WeightUnit): number {
  return unit === 'lb' ? round(value / LB_PER_KG, 2) : value;
}

/** 顯示字串，如 "60kg"／"132.3lb"。 */
export function fmtWeight(kg: number, unit: WeightUnit): string {
  return `${kgToDisplay(kg, unit)}${unit}`;
}

/** 預填輸入框字串：kg 原值，lb 換算 1 位小數；null/undefined 回空字串。 */
export function prefillWeight(kg: number | null | undefined, unit: WeightUnit): string {
  return kg == null ? '' : String(kgToDisplay(kg, unit));
}

/** 單次輸入單位切換：已輸入值在 kg/lb 間換算（空字串維持空）。 */
export function convertInputValue(value: string, from: WeightUnit, to: WeightUnit): string {
  if (value === '' || from === to) return value;
  const n = Number(value);
  if (!Number.isFinite(n)) return value;
  const kg = displayToKg(n, from);
  return String(to === 'lb' ? kgToDisplay(kg, 'lb') : round(kg, 1));
}
