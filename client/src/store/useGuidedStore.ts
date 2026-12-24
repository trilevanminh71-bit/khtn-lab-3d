/**
 * store/useGuidedStore.ts — Trạng thái "Hướng dẫn từng bước" của bài đang mở.
 * Đầu vào : theo dõi useLabStore (bài, số liệu, bảo hộ, kết quả…) và localStorage theo tài khoản + bài + lượt làm.
 * Đầu ra  : chế độ Hướng dẫn / Tự thực hành, trạng thái từng bước, thứ cần làm sáng, số gợi ý đã mở, cờ nhắc khi kẹt.
 * Ý nghĩa : tách khỏi useLabStore để không đụng tới số liệu, autosave và chấm điểm; hoàn toàn cục bộ (không gọi mạng).
 */
import { create } from 'zustand';
import type { GuidedMode, GuidedStep, GuidedTarget } from '../types/lab';
import { guidedStepsFor } from '../data/guidedSteps';
import { accountIdOf } from '../utils/accountKey';
import { activeTarget, guidedView, HINT_LEVELS, loadGuided, runOf, saveGuided, totalHints, withRun, type GuidedRecord, type GuidedRun, type GuidedView } from '../utils/guidedSteps';
import type { KeyValueStore } from '../utils/processSteps';
import { useLabStore, type LabState } from './useLabStore';

/** Số lần thao tác sai liên tiếp thì nhắc nhẹ */
export const FAILS_BEFORE_NUDGE = 2;

interface GuidedState {
  /** Tài khoản + bài + lượt làm mà trạng thái này thuộc về */
  key: string;
  rec: GuidedRecord;
  run: GuidedRun;
  view: GuidedView;
  /** Thứ cần làm sáng (null = không làm sáng gì) — luôn null ở chế độ Tự thực hành */
  target: GuidedTarget | null;
  fails: number;
  /** Đang nhắc "Bạn đang vướng ở bước này?" */
  nudge: boolean;
  /** Bước đã tắt lời nhắc → không nhắc lại */
  nudgeOff: string | null;

  setMode(mode: GuidedMode): void;
  /** Mở thêm một nấc gợi ý của bước hiện tại */
  revealHint(): void;
  /** Ghi nhận một thao tác đúng / sai của học sinh (trong cảnh 3D hoặc nút bấm) */
  noteAttempt(ok: boolean): void;
  /** Nhắc nhẹ nếu được phép (đang Hướng dẫn, còn bước, chưa tắt nhắc, chưa xem hết gợi ý) */
  nudgeNow(): void;
  /** Học sinh tự tắt lời nhắc: không nhắc lại ở bước này */
  closeNudge(): void;
}

const kv = (): KeyValueStore | null => (typeof localStorage === 'undefined' ? null : localStorage);
const keyOf = (s: LabState): string => `${accountIdOf(s.session)}|${s.plugin.id}|${s.startedAt}`;

export function currentGuidedStepOf(view: GuidedView): GuidedStep | null {
  return view.current >= 0 ? view.steps[view.current] : null;
}

/** Tính lại trạng thái từ bài đang mở; bước thông số vừa đạt được ghi nhớ để đổi thông số tiếp không làm lùi bước */
function compute(lab: LabState, rec: GuidedRecord, run: GuidedRun): Pick<GuidedState, 'rec' | 'run' | 'view' | 'target'> {
  const view = guidedView(guidedStepsFor(lab.plugin), lab, run.done);
  const limit = view.current < 0 ? view.steps.length : view.current;
  const reached = view.steps.filter((s, i) => i < limit && s.done.kind === 'param' && view.states[i] === 'done' && !run.done.includes(s.id)).map((s) => s.id);
  const nextRun = reached.length ? { ...run, done: [...run.done, ...reached] } : run;
  const nextRec = reached.length ? withRun(rec, nextRun) : rec;
  if (reached.length) saveGuided(kv(), accountIdOf(lab.session), lab.plugin.id, nextRec);
  const step = currentGuidedStepOf(view);
  return { rec: nextRec, run: nextRun, view, target: rec.mode === 'guided' && step ? activeTarget(step, lab) : null };
}

function openFor(lab: LabState) {
  const rec = loadGuided(kv(), accountIdOf(lab.session), lab.plugin.id);
  return { key: keyOf(lab), fails: 0, nudge: false, nudgeOff: null, ...compute(lab, rec, runOf(rec, lab.startedAt)) };
}

export const useGuidedStore = create<GuidedState>((set, get) => {
  const persist = (rec: GuidedRecord): void => {
    const lab = useLabStore.getState();
    saveGuided(kv(), accountIdOf(lab.session), lab.plugin.id, rec);
  };
  return {
    ...openFor(useLabStore.getState()),
    setMode(mode) {
      const rec = { ...get().rec, mode };
      persist(rec);
      set({ ...compute(useLabStore.getState(), rec, get().run), fails: 0, nudge: false });
    },
    revealHint() {
      const { run, rec, view } = get();
      const step = currentGuidedStepOf(view);
      if (!step) return;
      const level = run.hints[step.id] ?? 0;
      if (level >= HINT_LEVELS) return;
      const nextRun = { ...run, hints: { ...run.hints, [step.id]: level + 1 } };
      const nextRec = withRun(rec, nextRun);
      persist(nextRec);
      set({ run: nextRun, rec: nextRec, nudge: false, fails: 0 });
    },
    noteAttempt(ok) {
      if (get().rec.mode !== 'guided') return;
      const fails = ok ? 0 : get().fails + 1;
      set({ fails });
      if (fails >= FAILS_BEFORE_NUDGE) get().nudgeNow();
    },
    nudgeNow() {
      const { rec, view, run, nudgeOff } = get();
      const step = currentGuidedStepOf(view);
      if (rec.mode !== 'guided' || !step || nudgeOff === step.id || (run.hints[step.id] ?? 0) >= HINT_LEVELS) return;
      set({ nudge: true });
    },
    closeNudge: () => set({ nudge: false, fails: 0, nudgeOff: currentGuidedStepOf(get().view)?.id ?? null })
  };
});

/** Các trường của bài ảnh hưởng tới bước hướng dẫn (bỏ qua camera, hiệu năng, thông báo…) */
const WATCHED = ['plugin', 'session', 'startedAt', 'params', 'trials', 'pendingTrial', 'completedSteps', 'ppe', 'preSubmitted', 'preAnswers', 'postSubmitted', 'studentValue', 'conclusion', 'submitted', 'processSkipped', 'processMarked'] as const satisfies ReadonlyArray<keyof LabState>;

useLabStore.subscribe((lab, prev) => {
  if (WATCHED.every((k) => lab[k] === prev[k])) return;
  const g = useGuidedStore.getState();
  if (keyOf(lab) !== g.key || lab.plugin !== prev.plugin) {
    useGuidedStore.setState(openFor(lab));
    return;
  }
  const next = compute(lab, g.rec, g.run);
  const moved = next.view.current !== g.view.current;
  // Trạng thái không đổi → giữ nguyên object cũ để giao diện không vẽ lại khi kéo thanh trượt
  const same = !moved && next.view.states.every((s, i) => s === g.view.states[i]);
  if (same && next.target === g.target && next.run === g.run) return;
  useGuidedStore.setState({ ...next, view: same ? g.view : next.view, ...(moved ? { fails: 0, nudge: false, nudgeOff: null } : {}) });
});

/** Thông tin bước hướng dẫn gửi kèm cho Trợ lý AI và in trên phiếu — không chứa nội dung gợi ý hay đáp số */
export function currentGuidedSnapshot(): { mode: GuidedMode; totalHints: number; step: { title: string; order: number; total: number; hintsUsed: number } | null } {
  const { rec, run, view } = useGuidedStore.getState();
  const step = currentGuidedStepOf(view);
  return {
    mode: rec.mode,
    totalHints: totalHints(run),
    step: step ? { title: step.title, order: step.order, total: view.steps.length, hintsUsed: run.hints[step.id] ?? 0 } : null
  };
}
