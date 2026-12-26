/**
 * Kiểm thử mức sự cố 'info' (hiện tượng bài học yêu cầu quan sát, vd. tế bào động vật vỡ, ống nghiệm đun sôi):
 * vẫn hiện cho học sinh, nhưng không còi báo động, không rung cảnh báo, không tăng incidentCount (không trừ điểm an toàn).
 * Mức 'warning' / 'danger' giữ nguyên hành vi cũ.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { soundEngine } from '../../audio/soundEngine';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import { useLabStore } from '../../store/useLabStore';
import { getActionLog } from '../../utils/bugSnapshot';
import type { IncidentDef, LabPluginDef } from '../../types/lab';

const membrane = BUILTIN_PLUGINS.find((p) => p.solverId === 'membrane-transport') as LabPluginDef;

/** Tế bào động vật trong nước cất → bộ giải báo 'cell-burst'; mức độ do dữ liệu bài quyết định */
function burstWith(severity: IncidentDef['severity']): { ok: boolean } {
  const plugin: LabPluginDef = { ...membrane, incidents: membrane.incidents.map((d) => ({ ...d, severity })) };
  const st = useLabStore.getState();
  useLabStore.setState({
    plugin,
    params: { ...st.params, ...Object.fromEntries(plugin.params.map((p) => [p.key, p.default])), process: 2, cell: 1, Cout: 0 },
    trials: [],
    pendingTrial: null,
    completedSteps: plugin.steps.map((s) => s.id),
    activeIncidents: [],
    incidentCount: 0,
    sandboxOn: false
  });
  return useLabStore.getState().takeMeasurement();
}

describe("Sự cố mức 'info'", () => {
  const play = vi.spyOn(soundEngine, 'play');
  beforeEach(() => play.mockClear());
  afterEach(() => useLabStore.setState({ plugin: BUILTIN_PLUGINS[0], activeIncidents: [], incidentCount: 0 }));

  it('info: hiện cho học sinh, đo bình thường, không báo động, không tính sự cố', () => {
    const logged = getActionLog().filter((e) => e.type === 'incident').length;
    expect(burstWith('info').ok).toBe(true);
    const s = useLabStore.getState();
    expect(s.activeIncidents).toEqual(['cell-burst']);
    expect(s.pendingTrial).not.toBeNull();
    expect(s.incidentCount).toBe(0);
    expect(play).not.toHaveBeenCalledWith('alarm');
    expect(getActionLog().filter((e) => e.type === 'incident').length).toBe(logged);
  });

  it('warning: vẫn báo động và tính một sự cố, vẫn đo được', () => {
    expect(burstWith('warning').ok).toBe(true);
    expect(useLabStore.getState().incidentCount).toBe(1);
    expect(play).toHaveBeenCalledWith('alarm');
  });

  it('danger: vẫn dừng đo và tính một sự cố', () => {
    expect(burstWith('danger').ok).toBe(false);
    expect(useLabStore.getState().incidentCount).toBe(1);
    expect(play).toHaveBeenCalledWith('alarm');
  });
});
