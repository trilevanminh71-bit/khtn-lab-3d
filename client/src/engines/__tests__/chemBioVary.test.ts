/** Q3: Bài 7 cần 4 bán kính khác nhau, bài enzyme cần đủ 4 điều kiện; đo lặp một giá trị không được coi là đủ. */
import { describe, expect, it } from 'vitest';
import { enzymeConditionsPlugin, prokaryotePlugin } from '../../plugins/biology/conceptPlugins';
import type { LabPluginDef, TrialRecord } from '../../types/lab';
import { trialNeed } from '../../utils/trialTable';

const trials = (p: LabPluginDef, key: string, list: number[]): TrialRecord[] =>
  list.map((v, i) => ({ index: i + 1, params: { ...Object.fromEntries(p.params.map((x) => [x.key, x.default])), [key]: v }, values: Object.fromEntries(p.measurements.map((m) => [m.key, 1])), at: i }));

describe('Q3 – số giá trị khác nhau', () => {
  it.each([
    [prokaryotePlugin, 'r', [0.5, 1, 2, 4]],
    [enzymeConditionsPlugin, 'cond', [0, 1, 2, 3]]
  ] as Array<[LabPluginDef, string, number[]]>)('$shortTitle', (p, key, good) => {
    expect(p.validity?.varyParam).toMatchObject({ key, minDistinct: 4 });
    expect(trialNeed(p, trials(p, key, [good[0], good[0], good[0], good[0]])).more).toBe(3);
    expect(trialNeed(p, trials(p, key, good)).more).toBe(0);
  });
});
