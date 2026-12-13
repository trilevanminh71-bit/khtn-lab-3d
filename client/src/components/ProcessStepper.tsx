/**
 * components/ProcessStepper.tsx — Thanh "Quy trình thực hành 5 bước" ở đầu bảng điều khiển bài:
 * 1) Pre-test → 2) PPE Gate → 3) Mô phỏng 3D → 4) Xử lí số liệu & sai số → 5) Post-test & báo cáo PDF A4.
 * Đi theo thứ tự: bước hiện tại được tô sáng, có nút "Làm bước này" và "Bỏ qua". Bấm vào ô bước bất kì để tới bước đó
 * (kể cả bước đã bỏ qua). Bỏ qua Pre-test được ghi nhận vào phiếu báo cáo (giáo viên thấy).
 * Lưu ý an toàn: bỏ qua bước Bảo hộ chỉ để đi tiếp — nút Đo ở bước cần bảo hộ vẫn khóa tới khi đeo đủ.
 */
import { useState } from 'react';
import { Check, ChevronRight, SkipForward } from 'lucide-react';
import { useLabStore } from '../store/useLabStore';
import { PPE_LABEL } from './SafetyPpeBar';
import { PROCESS_STEPS, processStatus, type ProcessStepId } from '../utils/processSteps';

export interface ProcessStepperProps {
  /** Mở câu hỏi trước thí nghiệm */
  onPretest(): void;
  /** Đóng câu hỏi trước thí nghiệm sau khi bỏ qua */
  onPreSkipped(): void;
  /** Làm nhấp nháy thanh bảo hộ */
  onPpe(): void;
  onTab(tab: 'steps' | 'data' | 'result'): void;
  simDone: boolean;
  submitBlocked: boolean;
}

const STATE_STYLE = {
  done: 'border-emerald-500 bg-emerald-900/50 text-emerald-100',
  skipped: 'border-slate-500 border-dashed bg-slate-800 text-slate-400',
  current: 'border-lab-400 bg-lab-700 text-white ring-2 ring-lab-400/40',
  todo: 'border-slate-700 bg-slate-900 text-slate-400'
} as const;
const STATE_TEXT = { done: 'đã xong', skipped: 'đã bỏ qua', current: 'đang làm', todo: 'chưa tới' } as const;

export function ProcessStepper({ onPretest, onPreSkipped, onPpe, onTab, simDone, submitBlocked }: ProcessStepperProps) {
  const plugin = useLabStore((s) => s.plugin);
  const ppe = useLabStore((s) => s.ppe);
  const preSubmitted = useLabStore((s) => s.preSubmitted);
  const preAnswers = useLabStore((s) => s.preAnswers);
  const postSubmitted = useLabStore((s) => s.postSubmitted);
  const studentValue = useLabStore((s) => s.studentValue);
  const submitted = useLabStore((s) => s.submitted);
  const [skipped, setSkipped] = useState<ProcessStepId[]>([]);
  const st = useLabStore.getState;
  const missing = plugin.ppeRequired.filter((k) => !ppe[k]);
  const { states, current } = processStatus({
    hasPreQuiz: plugin.preQuiz.length > 0,
    preSubmitted,
    preAnswered: preAnswers.some((a) => a >= 0),
    missingPpe: missing.length,
    simDone,
    hasResult: studentValue.trim() !== '',
    submitted,
    hasPostQuiz: plugin.postQuiz.length > 0,
    postSubmitted,
    skipped
  });

  const go = (id: ProcessStepId): void => {
    switch (id) {
      case 'pretest':
        if (preSubmitted) st().toast('info', preAnswers.some((a) => a >= 0) ? 'Em đã làm Pre-test rồi.' : 'Em đã bỏ qua Pre-test — phần này được ghi trong phiếu báo cáo.');
        else onPretest();
        break;
      case 'ppe':
        if (missing.length) onPpe();
        else st().toast('success', 'Đã đeo đủ bảo hộ cho bài này.');
        break;
      case 'simulate':
        onTab('steps');
        break;
      case 'data':
        onTab('result');
        break;
      case 'report':
        if (submitBlocked) {
          onTab('result');
          st().toast('info', 'Ghi kết quả và kết luận để nộp bài — sau đó làm Post-test và in/lưu phiếu PDF A4.');
        } else st().openModal('report');
        break;
      default:
    }
  };

  const skip = (id: ProcessStepId): void => {
    if (id === 'pretest') {
      st().askConfirm({
        title: 'Bỏ qua Pre-test?',
        message: 'Phần "tiến bộ" trong phiếu báo cáo sẽ ghi là CHƯA LÀM và giáo viên sẽ thấy em đã bỏ qua. Em vẫn làm thí nghiệm bình thường.',
        confirmLabel: 'Bỏ qua',
        onConfirm: () => {
          st().submitQuiz('pre');
          onPreSkipped();
          st().toast('info', 'Đã bỏ qua Pre-test — làm tiếp bước kế tiếp trên thanh quy trình.');
        }
      });
      return;
    }
    setSkipped((x) => (x.includes(id) ? x : [...x, id]));
    const next = PROCESS_STEPS[PROCESS_STEPS.findIndex((s) => s.id === id) + 1];
    st().toast(
      'info',
      id === 'ppe'
        ? `Đã bỏ qua bước bảo hộ — nút Đo ở bước cần bảo hộ vẫn khóa tới khi em đeo đủ (${missing.map((k) => PPE_LABEL[k]).join(', ')}).`
        : next
          ? `Đã bỏ qua — chuyển sang bước: ${next.title}.`
          : 'Đã bỏ qua bước cuối.'
    );
    if (next) go(next.id);
  };

  const cur = current >= 0 ? PROCESS_STEPS[current] : null;
  return (
    <section className="rounded-lg border border-slate-700 bg-slate-950/40 p-1.5" aria-label="Quy trình thực hành 5 bước">
      <ol className="flex items-center gap-0.5">
        {PROCESS_STEPS.map((s, i) => (
          <li key={s.id} className="flex min-w-0 flex-1 items-center gap-0.5">
            <button
              type="button"
              className={`flex min-h-[38px] w-full min-w-0 flex-col items-center justify-center rounded border px-0.5 text-[10px] leading-tight ${STATE_STYLE[states[i]]}`}
              onClick={() => go(s.id)}
              title={`Bước ${i + 1}: ${s.title} (${STATE_TEXT[states[i]]})`}
              aria-current={states[i] === 'current' ? 'step' : undefined}
            >
              <span className="flex items-center gap-0.5 font-bold">
                {states[i] === 'done' ? <Check size={11} aria-hidden="true" /> : states[i] === 'skipped' ? <SkipForward size={11} aria-hidden="true" /> : null}
                {i + 1}
              </span>
              <span className="w-full truncate text-center">{s.short}</span>
            </button>
            {i < PROCESS_STEPS.length - 1 && <ChevronRight size={10} className="shrink-0 text-slate-600" aria-hidden="true" />}
          </li>
        ))}
      </ol>
      {cur ? (
        <div className="mt-1 flex flex-wrap items-center gap-1 text-xs">
          <span className="min-w-[140px] flex-1 text-slate-200">
            <b className="text-lab-400">Quy trình {current + 1}/5:</b> {cur.title}
            {cur.id === 'ppe' && missing.length > 0 && <span className="text-amber-200"> — còn thiếu {missing.map((k) => PPE_LABEL[k]).join(', ')}</span>}
          </span>
          <button type="button" className="btn min-h-[32px] px-2 text-xs" onClick={() => go(cur.id)}>
            Làm bước này
          </button>
          <button type="button" className="btn-ghost min-h-[32px] px-2 text-xs" onClick={() => skip(cur.id)}>
            <SkipForward size={12} aria-hidden="true" /> Bỏ qua
          </button>
        </div>
      ) : (
        <p className="mt-1 text-xs text-emerald-200">Đã đi hết quy trình 5 bước{states.includes('skipped') ? ' (có bước đã bỏ qua — bấm vào ô bước để quay lại làm)' : ''}.</p>
      )}
    </section>
  );
}
