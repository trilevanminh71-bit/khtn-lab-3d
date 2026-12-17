/**
 * core/xr/labVrBridge.ts — Cầu nối giữa bảng điều khiển trong kính VR và kho trạng thái bài thí nghiệm (Zustand).
 *
 * Đầu vào: useLabStore (bài, bước, bảo hộ, số đo, thông số), chú thích dụng cụ (data/equipmentNotes, tủ dụng cụ).
 * Đầu ra:
 *  - getState(prefs, noteTag): VrPanelState để vẽ bảng (bài & bước, lời dặn, nút bảo hộ, số đo gần nhất, thông số, chú thích).
 *  - run(action): làm bước / bật tắt bảo hộ / Đo / Ghi vào bảng / chọn & chỉnh thông số — gọi ĐÚNG các hành động của store
 *    mà giao diện phẳng đang dùng (performCurrentStep, togglePpe, takeMeasurement, commitPending, setParam) → tự lưu nháp,
 *    chấm điểm, sự cố an toàn hoạt động y như khi dùng chuột.
 *  - latestToast(): thông báo gần nhất của store (hiện trên bảng và bảng nổi trước mắt).
 */
import { useLabStore } from '../../store/useLabStore';
import { matchShowIf, optionLabel, valueIssue } from '../../utils/trialTable';
import { equipmentNoteForTrigger } from '../../data/equipmentNotes';
import { equipmentById } from '../../data/equipmentCatalog';
import { createGuard } from '../../utils/debounceGuard';
import type { ParamDef, PpeItem } from '../../types/lab';
import type { VrActionId, VrPanelState, VrPrefs } from './vrPanelLayout';

export type VrLabAction = Exclude<VrActionId, 'turn' | 'vignette' | 'anchor' | 'recenter' | 'exit'>;

export interface VrToast {
  id: number;
  text: string;
  kind: VrPanelState['toastKind'];
  at: number;
}

export interface VrLabBridge {
  getState(prefs: VrPrefs, noteTag: string | null): VrPanelState;
  run(action: VrLabAction): void;
  latestToast(): VrToast | null;
  dispose(): void;
}

/** Số kiểu Việt Nam: dấu phẩy thập phân, bỏ số 0 thừa */
function fmt(v: number, decimals = 3): string {
  if (!Number.isFinite(v)) return '—';
  return String(Number(v.toFixed(decimals))).replace('.', ',');
}

function paramText(p: ParamDef, v: number): string {
  const opt = optionLabel(p, v);
  if (opt) return opt;
  const decimals = Math.max(0, (String(p.step).split('.')[1] ?? '').length);
  return `${fmt(v, decimals)}${p.unit ? ` ${p.unit}` : ''}`;
}

/** Tham số đang hiển thị (theo showIf) của bài */
function visibleParams(): ParamDef[] {
  const st = useLabStore.getState();
  return st.plugin.params.filter((p) => matchShowIf(p.showIf, st.params));
}

/** Giá trị kế tiếp khi bấm + / −: tham số có lựa chọn → chuyển lựa chọn, còn lại cộng/trừ một bước */
export function nextParamValue(p: ParamDef, cur: number, dir: 1 | -1): number {
  if (p.options && p.options.length) {
    const vals = p.options.map((o) => o.value);
    const i = Math.max(0, vals.indexOf(cur));
    return vals[Math.min(vals.length - 1, Math.max(0, i + dir))];
  }
  const raw = Math.round((cur + dir * p.step) / p.step) * p.step;
  return Math.min(p.max, Math.max(p.min, Number(raw.toFixed(6))));
}

export function createLabVrBridge(): VrLabBridge {
  let paramIdx = 0;
  let toast: VrToast | null = null;
  let lastToastId = -1;
  // Bấm cò liên tục → không đo hai lần trong 0,6 s (giống khóa chống bấm đúp của nút Đo)
  const guard = createGuard(600);
  const unsub = useLabStore.subscribe((s) => {
    const t = s.toasts[s.toasts.length - 1];
    if (t && t.id !== lastToastId) {
      lastToastId = t.id;
      toast = { id: t.id, text: t.text, kind: t.kind === 'danger' ? 'error' : t.kind, at: Date.now() };
    }
  });

  const say = (ok: boolean, message: string): void => {
    useLabStore.getState().toast(ok ? 'success' : 'warning', message);
  };

  return {
    getState(prefs, noteTag) {
      const st = useLabStore.getState();
      const plugin = st.plugin;
      const ppe = st.ppe;
      let note: VrPanelState['note'] = null;
      if (noteTag) {
        if (st.sandboxOn && noteTag.startsWith('sb:')) {
          const def = equipmentById(noteTag.split(':')[2] ?? '');
          if (def) note = { title: def.name, lines: [def.description, def.action ? `Chạm: ${def.action}` : ''].filter(Boolean) };
        } else if (!st.sandboxOn) {
          const n = equipmentNoteForTrigger(plugin, noteTag);
          if (n) note = { title: n.name, lines: [`Chức năng: ${n.role}`, n.purpose ? `Tác dụng: ${n.purpose}` : '', n.caution ? `Lưu ý: ${n.caution}` : ''].filter(Boolean) };
        }
      }
      const t = toast && Date.now() - toast.at < 8000 ? toast : null;
      const base = { ppe, note, toast: t?.text ?? '', toastKind: t?.kind ?? 'info', prefs } as const;
      if (st.sandboxOn) {
        const selId = st.sandboxSel !== null ? st.sandboxItems[st.sandboxSel] : undefined;
        const sel = selId ? equipmentById(selId) : undefined;
        return {
          ...base,
          mode: 'sandbox',
          title: 'Thí nghiệm tự do',
          stepLabel: sel ? `Đang chọn: ${sel.name}` : `${st.sandboxItems.length} dụng cụ trên bàn`,
          instruction: 'Bóp nút cầm (grip) hoặc nắm tay để nhấc dụng cụ, đưa tới chỗ mới rồi thả; thả gần chỗ lắp sẽ tự lắp. Bóp cò để chọn dụng cụ. Rót hoá chất, bật lửa… dùng bảng bên trái sau khi thoát VR.',
          canDoStep: false,
          ppeRequired: [],
          canMeasure: false,
          canCommit: false,
          commitLabel: 'Ghi vào bảng',
          values: [],
          param: null
        };
      }
      if (!st.lessonPicked) {
        return {
          ...base,
          mode: 'empty',
          title: 'Chưa chọn bài',
          stepLabel: '',
          instruction: 'Thoát VR, chọn một bài trong danh sách rồi bấm "Kính VR" lại để làm thí nghiệm.',
          canDoStep: false,
          ppeRequired: [],
          canMeasure: false,
          canCommit: false,
          commitLabel: 'Ghi vào bảng',
          values: [],
          param: null
        };
      }
      const idx = st.currentStepIndex();
      const step = plugin.steps[idx];
      const measureIdx = plugin.steps.findIndex((s) => s.action === 'measure');
      const pending = st.pendingTrial;
      const ready = pending !== null && Date.now() >= st.pendingReadyAt;
      const shown = pending ?? st.trials[st.trials.length - 1] ?? null;
      const values = shown
        ? Object.entries(shown.values).map(([k, v]) => {
            const m = plugin.measurements.find((x) => x.key === k);
            const txt = m?.valueLabels?.[String(v)] ?? `${fmt(v, m?.decimals ?? 3)}${m?.unit ? ` ${m.unit}` : ''}`;
            return `${m?.label ?? k}: ${txt}`;
          })
        : [];
      if (shown) values.unshift(pending ? (ready ? 'Lần đo mới (chưa ghi):' : 'Đang đo…') : `Lần ${shown.index} (đã ghi):`);
      const params = visibleParams();
      if (paramIdx >= params.length) paramIdx = 0;
      const p = params[paramIdx];
      const locked = !!p && !!step?.lockParams?.includes(p.key);
      return {
        ...base,
        mode: 'lesson',
        title: plugin.shortTitle,
        stepLabel: step ? `Bước ${idx + 1}/${plugin.steps.length}: ${step.title}` : 'Đã xong mọi bước — thoát VR để ghi kết quả và nộp bài.',
        instruction: step ? step.instruction : '',
        canDoStep: !!step && !st.submitted,
        ppeRequired: plugin.ppeRequired as PpeItem[],
        canMeasure: !st.submitted && measureIdx >= 0 && idx >= measureIdx && !guard.isLocked(),
        canCommit: ready && !st.submitted && !(pending && valueIssue(plugin, pending.values)),
        commitLabel: pending ? (ready ? (valueIssue(plugin, pending.values) ? 'Chưa ghi được' : 'Ghi vào bảng') : 'Đang đo…') : 'Ghi vào bảng',
        values,
        param: p ? { label: p.label, valueText: paramText(p, st.params[p.key] ?? p.default), index: paramIdx, count: params.length, locked } : null
      };
    },
    run(action) {
      const st = useLabStore.getState();
      switch (action) {
        case 'step': {
          const r = st.performCurrentStep();
          say(r.ok, r.message);
          return;
        }
        case 'measure':
          void guard.run(() => {
            const r = useLabStore.getState().takeMeasurement();
            useLabStore.getState().toast(r.ok ? 'info' : 'warning', r.message);
          });
          return;
        case 'commit': {
          const r = st.commitPending();
          say(r.ok, r.message);
          return;
        }
        case 'ppe:goggles':
        case 'ppe:gloves':
        case 'ppe:labelCheck':
          st.togglePpe(action.slice(4) as PpeItem);
          return;
        case 'param-prev':
        case 'param-next': {
          const n = visibleParams().length;
          if (n > 0) paramIdx = (paramIdx + (action === 'param-next' ? 1 : n - 1)) % n;
          return;
        }
        case 'param-inc':
        case 'param-dec': {
          const p = visibleParams()[paramIdx];
          if (!p) return;
          const step = st.plugin.steps[st.currentStepIndex()];
          if (step?.lockParams?.includes(p.key)) {
            say(false, `Bước này cần giữ nguyên ${p.label}.`);
            return;
          }
          const cur = st.params[p.key] ?? p.default;
          const next = nextParamValue(p, cur, action === 'param-inc' ? 1 : -1);
          if (next !== cur) st.setParam(p.key, next);
          return;
        }
      }
    },
    latestToast: () => toast,
    dispose: () => unsub()
  };
}
