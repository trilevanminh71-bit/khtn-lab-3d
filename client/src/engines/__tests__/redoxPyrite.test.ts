/** C3: số oxi hóa trong pyrite FeS₂ (disulfide S–S) là Fe +2, S −1; FeS và các sulfide khác không đổi. */
import { describe, expect, it } from 'vitest';
import { oxidationStates } from '../chemistry/redox';

describe('C3 – FeS₂', () => {
  it('Fe +2, S −1', () => {
    expect(oxidationStates('FeS2').states).toEqual({ Fe: 2, S: -1 });
    expect(oxidationStates('FeS₂').states).toEqual({ Fe: 2, S: -1 });
  });
  it('sulfide thường vẫn là S −2', () => {
    expect(oxidationStates('FeS').states).toEqual({ Fe: 2, S: -2 });
    expect(oxidationStates('Fe2S3').states).toEqual({ Fe: 3, S: -2 });
    expect(oxidationStates('SnS2').states).toEqual({ Sn: 4, S: -2 });
    expect(oxidationStates('H2S').states).toEqual({ H: 1, S: -2 });
  });
});
