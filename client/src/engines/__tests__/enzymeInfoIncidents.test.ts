/**
 * C1: hiện tượng mà bài học yêu cầu quan sát (đun sôi enzyme, tế bào động vật vỡ, nước nóng) vẫn nhắc an toàn nhưng không trừ điểm.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import { useLabStore } from '../../store/useLabStore';
import type { LabPluginDef } from '../../types/lab';
import { gradeSubmission } from '../gradingEngine';

const PPE = { goggles: true, gloves: true, labelCheck: true };
const byId = (id: string) => BUILTIN_PLUGINS.find((p) => p.id === id) as LabPluginDef;

/** Đo lần lượt các bộ thông số trong ứng dụng thật, trả về điểm an toàn và các sự cố đã hiện */
function run(plugin: LabPluginDef, sets: Array<Record<string, number>>): { safety: number; seen: string[] } {
  useLabStore.setState({ plugin, ppe: PPE, trials: [], pendingTrial: null, completedSteps: plugin.steps.map((s) => s.id), activeIncidents: [], incidentCount: 0, sandboxOn: false });
  const seen: string[] = [];
  const defaults = Object.fromEntries(plugin.params.map((p) => [p.key, p.default]));
  for (const s of sets) {
    useLabStore.setState({ params: { ...defaults, ...s }, pendingTrial: null });
    expect(useLabStore.getState().takeMeasurement().ok).toBe(true);
    seen.push(...useLabStore.getState().activeIncidents);
    useLabStore.getState().commitPending();
  }
  const { trials, incidentCount } = useLabStore.getState();
  expect(trials).toHaveLength(sets.length);
  const r = gradeSubmission({ plugin, trials, studentValue: 1, trueValue: 1, completedSteps: [], ppe: PPE, incidentCount, conclusion: '', meniscusErrorMl: null }, 1);
  return { safety: r.criteria.find((c) => c.id === 'safety')?.earned ?? -1, seen };
}

describe('C1 – sự cố mức info trong bài Sinh học', () => {
  afterEach(() => useLabStore.setState({ plugin: BUILTIN_PLUGINS[0], trials: [], pendingTrial: null, activeIncidents: [], incidentCount: 0, completedSteps: [] }));

  it('đủ 4 điều kiện enzyme với đủ bảo hộ: 15/15 điểm an toàn, vẫn hiện cảnh báo nước sôi', () => {
    for (const enzyme of [0, 1]) {
      const r = run(byId('sh10-enzyme-protease-amylase'), [0, 1, 2, 3].map((cond) => ({ enzyme, cond })));
      expect(r.safety).toBe(15);
      expect(r.seen).toContain('boiling');
    }
  });
  it('tế bào động vật trong nước cất và amylase ở 90 °C: 15/15, vẫn hiện cho học sinh', () => {
    const burst = run(byId('sh10-trao-doi-chat-qua-mang'), [{ process: 2, cell: 1, Cout: 0 }]);
    expect(burst).toEqual({ safety: 15, seen: ['cell-burst'] });
    const hot = run(byId('sh10-enzyme-amylase'), [{ T: 90 }]);
    expect(hot).toEqual({ safety: 15, seen: ['hot-water'] });
  });
});
