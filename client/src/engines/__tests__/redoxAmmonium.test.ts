/** C6: muối ammonium có N ở cả cation lẫn anion phải cho hai số oxi hóa riêng, không lấy trung bình. */
import { describe, expect, it } from 'vitest';
import { oxidationStates } from '../chemistry/redox';

describe('C6 – muối ammonium và nitrate', () => {
  it('NH₄NO₃: N −3 trong NH₄⁺, +5 trong NO₃⁻', () => {
    for (const f of ['NH4NO3', 'NH₄NO₃']) {
      const r = oxidationStates(f);
      expect(r.states).toEqual({ 'N (trong NH₄⁺)': -3, 'N (trong NO₃⁻)': 5, H: 1, O: -2 });
      expect(new Set(r.steps).size).toBe(r.steps.length);
    }
    expect(oxidationStates('NH4NO2').states['N (trong NO₂⁻)']).toBe(3);
  });
  it('gốc acid viết trong ngoặc: nhãn không thừa ngoặc', () => {
    expect(oxidationStates('NH4(NO3)')).toEqual(oxidationStates('NH4NO3'));
    expect(oxidationStates('(NH4)2(SO4)')).toEqual(oxidationStates('(NH4)2SO4'));
    expect(oxidationStates('(NH4)2Fe(SO4)2').states).toEqual({ N: -3, H: 1, Fe: 2, S: 6, O: -2 });
  });
  it('muối chỉ có N ở một chỗ giữ một giá trị', () => {
    expect(oxidationStates('NH4Cl').states).toEqual({ N: -3, H: 1, Cl: -1 });
    expect(oxidationStates('HNO3').states).toEqual({ H: 1, N: 5, O: -2 });
    expect(oxidationStates('Fe(NO3)3').states).toEqual({ Fe: 3, N: 5, O: -2 });
    expect(oxidationStates('NH4+').states).toEqual({ N: -3, H: 1 });
    expect(oxidationStates('NH3').states).toEqual({ N: -3, H: 1 });
  });
  it('muối ammonium có anion nhiều nguyên tố', () => {
    expect(oxidationStates('(NH4)2SO4').states).toEqual({ N: -3, H: 1, S: 6, O: -2 });
    expect(oxidationStates('(NH4)2Cr2O7').states).toEqual({ N: -3, H: 1, Cr: 6, O: -2 });
  });
});
