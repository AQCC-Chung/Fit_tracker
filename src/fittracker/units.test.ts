import { describe, expect, it } from 'vitest';
import { convertInputValue, displayToKg, fmtWeight, kgToDisplay, prefillWeight } from './units';

describe('units kg/lb 換算', () => {
  it('kg 模式恆等', () => {
    for (const kg of [0, 2.5, 20, 60, 100, 142.5]) {
      expect(kgToDisplay(kg, 'kg')).toBe(kg);
      expect(displayToKg(kg, 'kg')).toBe(kg);
      expect(fmtWeight(kg, 'kg')).toBe(`${kg}kg`);
    }
  });

  it('已知換算值', () => {
    expect(kgToDisplay(1, 'lb')).toBe(2.2);
    expect(displayToKg(1, 'lb')).toBe(0.45);
    expect(displayToKg(100, 'lb')).toBe(45.36);
    expect(kgToDisplay(45.36, 'lb')).toBe(100);
    expect(fmtWeight(60, 'lb')).toBe('132.3lb');
  });

  it('lb 輸入→kg 儲存→lb 顯示往返不漂移（常見槓片重量）', () => {
    for (const lb of [5, 10, 25, 35, 45, 55, 65, 75, 95, 115, 135, 155, 185, 225, 275, 315]) {
      const kg = displayToKg(lb, 'lb');
      expect(kgToDisplay(kg, 'lb')).toBe(lb);
      // 再存一次仍穩定
      expect(displayToKg(kgToDisplay(kg, 'lb'), 'lb')).toBe(kg);
    }
  });

  it('kg 儲存→lb 顯示→回存誤差 ≤0.05kg', () => {
    for (let kg = 0; kg <= 200; kg += 0.25) {
      const back = displayToKg(kgToDisplay(kg, 'lb'), 'lb');
      expect(Math.abs(back - kg)).toBeLessThanOrEqual(0.05);
    }
  });

  it('雙啞鈴左右各換算後加總與總重換算一致（誤差 ≤0.1lb）', () => {
    for (const eachLb of [10, 15, 20, 25, 30, 40, 50]) {
      const eachKg = displayToKg(eachLb, 'lb');
      const totalDisplay = kgToDisplay(eachKg * 2, 'lb');
      expect(Math.abs(totalDisplay - eachLb * 2)).toBeLessThanOrEqual(0.1);
    }
  });

  it('prefill 空值與換算', () => {
    expect(prefillWeight(null, 'lb')).toBe('');
    expect(prefillWeight(undefined, 'kg')).toBe('');
    expect(prefillWeight(60, 'kg')).toBe('60');
    expect(prefillWeight(60, 'lb')).toBe('132.3');
    expect(prefillWeight(0, 'lb')).toBe('0');
  });
  it('單次切換：已輸入值即時換算且來回穩定', () => {
    expect(convertInputValue('', 'kg', 'lb')).toBe('');
    expect(convertInputValue('20', 'kg', 'kg')).toBe('20');
    expect(convertInputValue('20', 'kg', 'lb')).toBe('44.1');
    expect(convertInputValue('44.1', 'lb', 'kg')).toBe('20');
    expect(convertInputValue('135', 'lb', 'kg')).toBe('61.2');
    expect(convertInputValue('61.2', 'kg', 'lb')).toBe('134.9');
    for (const lb of [10, 25, 45, 95, 135, 225]) {
      const kgText = convertInputValue(String(lb), 'lb', 'kg');
      const back = convertInputValue(kgText, 'kg', 'lb');
      expect(Math.abs(Number(back) - lb)).toBeLessThanOrEqual(0.2);
    }
    expect(convertInputValue('abc', 'kg', 'lb')).toBe('abc');
  });
});
