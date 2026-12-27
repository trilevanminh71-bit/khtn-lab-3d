/**
 * components/ProcessStepper.tsx — Thanh "Quy trình thực hành 5 bước" ở đầu bảng điều khiển bài (chế độ Làm bài tập):
 * 1) bài kiểm tra đầu giờ → 2) PPE Gate → 3) Mô phỏng 3D → 4) Xử lí số liệu & sai số → 5) bài kiểm tra cuối giờ & báo cáo PDF A4.
 * - 4 trạng thái: Đang làm (nổi bật), Đã hoàn thành (dấu tick), Đã bỏ qua (gạch ngang + nhãn "Bỏ qua"), Chưa tới.
 * - Dưới thanh là khung hướng dẫn của bước đang xem: việc cần làm, nút làm bước, nút "Bỏ qua bước này".
 * - Bấm ô bước bất kì để xem / quay lại bước đó (bổ sung bước lỡ bỏ qua).
 * - Trạng thái bỏ qua / hoàn thành lưu theo tài khoản + bài (localStorage, qua useLabStore) và in trên Phiếu báo cáo A4.
 * An toàn: bỏ qua PPE Gate bị trừ điểm an toàn; nút Đo ở bước cần bảo hộ vẫn khóa tới khi đeo đủ.
 */
import { useEffect, useState } from 'react';
import { Bot, Check, ChevronRight, FileText, Minus, Play, ShieldCheck, SkipForward, TableProperties } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useLabStore } from '../store/useLabStore';
import { useGuidedStore } from '../store/useGuidedStore';
import { useProcessPosition } from './GuidedCoach';
import { PPE_LABEL } from './SafetyPpeBar';
import { PROCESS_STEPS, processInputOf, processStatus, type ProcessStepId } from '../utils/processSteps';

/** Nhãn rút gọn cho màn hình hẹp (< 640 px) để không bị cắt thành "Mô ph…" */
const MOBILE_SHORT: Record<ProcessStepId, string> = { pretest: 'Đầu giờ', ppe: 'Bảo hộ', simulate: 'Làm', data: 'Số liệu', report: 'Nộp' };

export interface ProcessStepperProps {
  /** Mở câu hỏi trước thí nghiệm */
  onPretest(): void;
  /** Đóng câu hỏi trước thí nghiệm sau khi bỏ qua */
  onPreSkipped(): void;
  /** Làm nhấp nháy thanh bảo hộ */
  onPpe(): void;
  onTab(tab: 'steps' | 'data' | 'result'): void;
  /** Số lần đo hợp lệ hiện có */
  validTrials: number;
}

const STATE_STYLE = {
  done: 'border-emerald-500 bg-emerald-900/50 text-emerald-100',
  skipped: 'border-slate-500 border-dashed bg-slate-800 text-slate-400',
  current: 'border-lab-400 bg-lab-700 text-white ring-2 ring-lab-400/40',
  todo: 'border-slate-700 bg-slate-900 text-slate-400'
} as const;
const STATE_TEXT = { done: 'đã hoàn thành', skipped: 'đã bỏ qua', current: 'đang làm', todo: 'chưa tới' } as const;
/** Số lần đo khuyến khích trước khi sang xử lí số liệu */
const RECOMMENDED_TRIALS = 3;

export function ProcessStepper({ onPretest, onPreSkipped, onPpe, onTab, validTrials }: ProcessStepperProps) {
  // Chỉ các trường của quy trình — không vẽ lại theo camera, thông báo, hiệu năng, thanh trượt…
  const s = useLabStore(
    useShallow((x) => ({
      plugin: x.plugin, ppe: x.ppe, trials: x.trials, completedSteps: x.completedSteps, studentValue: x.studentValue, submitted: x.submitted,
      preSubmitted: x.preSubmitted, preAnswers: x.preAnswers, postSubmitted: x.postSubmitted, processSkipped: x.processSkipped, processMarked: x.processMarked
    }))
  );
  const st = useLabStore.getState;
  const plugin = s.plugin;
  const missing = plugin.ppeRequired.filter((k) => !s.ppe[k]);
  const status = processStatus(processInputOf(s));
  // Ô "đang làm" luôn trùng với "Bước n/5" ở thẻ hướng dẫn (chỉ là cách hiển thị — trạng thái lưu và in phiếu không đổi)
  const current = useProcessPosition();
  const states = status.states.map((x, i) => (i === current && x === 'todo' ? 'current' : i !== current && x === 'current' ? 'todo' : x));
  const [focus, setFocus] = useState<number | null>(null);
  const [hintExpanded, setHintExpanded] = useState(false);
  // Thẻ Hướng dẫn từng bước đã nói việc cần làm → thu gọn đoạn mô tả để không có hai lời chỉ dẫn cùng lúc
  const guided = useGuidedStore((g) => g.rec.mode === 'guided');
  // Bước hiện tại đổi (làm xong / bỏ qua) → khung hướng dẫn theo bước mới
  useEffect(() => {
    setFocus(null);
  }, [current]);
  const view = focus ?? (current >= 0 ? current : null);
  useEffect(() => {
    setHintExpanded(false);
  }, [view]);
  const needTrials = Math.max(RECOMMENDED_TRIALS, plugin.minTrials);

  const go = (id: ProcessStepId): void => {
    switch (id) {
      case 'pretest':
        if (!s.preSubmitted) onPretest();
        break;
      case 'ppe':
        if (missing.length) onPpe();
        break;
      case 'simulate':
        onTab('steps');
        break;
      case 'data':
        onTab('data');
        break;
      case 'report':
        onTab('result');
        break;
      default:
    }
  };

  const openStep = (i: number): void => {
    setFocus(i);
    go(PROCESS_STEPS[i].id);
  };

  /** Sau khi xong / bỏ qua một bước: đưa tới khu vực của bước kế tiếp */
  const advanceFrom = (id: ProcessStepId): void => {
    const next = PROCESS_STEPS[PROCESS_STEPS.findIndex((x) => x.id === id) + 1];
    setFocus(null);
    if (next) go(next.id);
  };

  const skip = (id: ProcessStepId): void => {
    const title = PROCESS_STEPS.find((x) => x.id === id)?.title ?? '';
    const messages: Record<ProcessStepId, string> = {
      pretest: 'Kiểm tra đầu giờ sẽ ghi là "Đã bỏ qua" trên phiếu báo cáo và không so sánh được mức tiến bộ. Em vẫn làm thí nghiệm bình thường.',
      ppe: `Bỏ qua kiểm tra bảo hộ sẽ bị TRỪ ĐIỂM AN TOÀN trong phiếu báo cáo (nếu đeo đủ trước lần đo đầu tiên thì không bị trừ). Nút Đo ở bước cần bảo hộ vẫn khóa tới khi em đeo đủ${missing.length ? `: ${missing.map((k) => PPE_LABEL[k]).join(', ')}` : ''}.`,
      simulate: 'Bước mô phỏng sẽ ghi là "Đã bỏ qua". Thiếu số liệu đo thì điểm quy trình và số lần đo sẽ thấp.',
      data: 'Bước xử lí số liệu sẽ ghi là "Đã bỏ qua". Em vẫn quay lại ghi kết quả và kết luận được.',
      report: 'Bước 5 sẽ ghi là "Đã bỏ qua". Em vẫn mở lại để làm bài kiểm tra cuối giờ và in phiếu được.'
    };
    st().askConfirm({
      title: `Bỏ qua: ${title}?`,
      message: messages[id],
      confirmLabel: 'Bỏ qua bước này',
      onConfirm: () => {
        if (id === 'pretest') {
          // Bỏ qua = nộp trống (xóa lựa chọn dở dang để phiếu ghi đúng "Đã bỏ qua")
          useLabStore.setState({ preAnswers: plugin.preQuiz.map(() => -1) });
          st().submitQuiz('pre');
          onPreSkipped();
        } else st().skipProcessStep(id);
        st().toast(id === 'ppe' ? 'warning' : 'info', id === 'ppe' ? 'Đã bỏ qua bước kiểm tra bảo hộ — phiếu báo cáo sẽ trừ điểm an toàn.' : 'Đã bỏ qua bước này — bấm vào ô bước để quay lại khi cần.');
        advanceFrom(id);
      }
    });
  };

  const finishSimulate = (): void => {
    const done = (): void => {
      st().markProcessStep('simulate');
      advanceFrom('simulate');
    };
    if (validTrials >= needTrials) done();
    else
      st().askConfirm({
        title: 'Sang Bước 4 khi chưa đủ số lần đo?',
        message: `Em mới có ${validTrials} lần đo hợp lệ — nên đo tối thiểu ${needTrials} lần để tính trung bình và sai số. Vẫn sang Bước 4?`,
        confirmLabel: 'Vẫn sang Bước 4',
        onConfirm: done
      });
  };

  const finishData = (): void => {
    st().markProcessStep('data');
    advanceFrom('data');
  };

  const reopenPretest = (): void => {
    if (s.trials.length > 0) {
      st().toast('info', 'Em đã bắt đầu đo nên không làm lại bài kiểm tra đầu giờ được nữa (bài này phải làm trước khi đo thì mới so được mức tiến bộ).');
      return;
    }
    st().reopenPretest();
    onPretest();
  };

  const info = view !== null ? PROCESS_STEPS[view] : null;
  const viewState = view !== null ? states[view] : null;
  const small = 'btn min-h-[38px] px-2 text-xs sm:min-h-[32px]';
  const skipBtn = (id: ProcessStepId) =>
    viewState !== 'done' && viewState !== 'skipped' ? (
      // Hành động phụ: chữ nhỏ, mờ, dồn về bên phải (không tranh chỗ với nút chính của bước)
      <button type="button" className="ml-auto inline-flex min-h-[36px] items-center gap-1 whitespace-nowrap rounded px-1.5 text-[11px] text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline sm:min-h-[28px]" onClick={() => skip(id)}>
        <SkipForward size={11} aria-hidden="true" /> Bỏ qua bước này
      </button>
    ) : null;

  const body = (id: ProcessStepId) => {
    switch (id) {
      case 'pretest':
        return {
          hint: !plugin.preQuiz.length
            ? 'Bài này không có câu hỏi đầu vào.'
            : s.preSubmitted
              ? viewState === 'skipped'
                ? 'Em đã bỏ qua bài kiểm tra đầu giờ.'
                : `Đã nộp bài kiểm tra đầu giờ (${s.preAnswers.filter((a, i) => a === plugin.preQuiz[i]?.correctIndex).length}/${plugin.preQuiz.length} câu đúng).`
              : `Trả lời nhanh ${plugin.preQuiz.length} câu trắc nghiệm đầu vào rồi bấm "Nộp bài kiểm tra". Phần này không tính điểm, chỉ để so với cuối giờ xem em tiến bộ bao nhiêu.`,
          actions: (
            <>
              {!s.preSubmitted && plugin.preQuiz.length > 0 && (
                <button type="button" className={small} onClick={onPretest} data-guide="pretest">
                  <Play size={12} aria-hidden="true" /> Làm bài kiểm tra
                </button>
              )}
              {viewState === 'skipped' && (
                <button type="button" className={small} onClick={reopenPretest}>
                  Làm bổ sung bài kiểm tra
                </button>
              )}
              {!s.preSubmitted && plugin.preQuiz.length > 0 && skipBtn('pretest')}
            </>
          )
        };
      case 'ppe':
        return {
          hint: !plugin.ppeRequired.length
            ? 'Bài này không yêu cầu trang bị bảo hộ đặc biệt.'
            : missing.length
              ? `Bấm các nút bảo hộ trên thanh phía trên: còn thiếu ${missing.map((k) => PPE_LABEL[k]).join(', ')}. Đeo đủ sẽ tự mở Bước 3.`
              : viewState === 'skipped'
                ? 'Đã đeo đủ bảo hộ, nhưng em đã bỏ qua bước kiểm tra bảo hộ sau khi bắt đầu đo → vẫn trừ điểm an toàn.'
                : 'Đã đeo đủ bảo hộ cho bài này.',
          actions: (
            <>
              {missing.length > 0 && (
                <button type="button" className={small} onClick={onPpe}>
                  <ShieldCheck size={12} aria-hidden="true" /> Chỉ chỗ đeo bảo hộ
                </button>
              )}
              {missing.length > 0 && skipBtn('ppe')}
            </>
          )
        };
      case 'simulate':
        return {
          hint: `Làm theo thẻ hướng dẫn bên dưới trên bàn 3D, đo và ghi số liệu vào bảng. Đã có ${validTrials}/${needTrials} lần đo hợp lệ (khuyến khích ≥ ${needTrials}).`,
          actions: (
            <>
              <button type="button" className={small} onClick={() => onTab('steps')}>
                <Play size={12} aria-hidden="true" /> Bàn thí nghiệm
              </button>
              {viewState !== 'done' && (
                <button type="button" className="btn-primary min-h-[38px] px-2 text-xs sm:min-h-[32px]" onClick={finishSimulate}>
                  Hoàn thành đo &amp; sang Bước 4
                </button>
              )}
              {skipBtn('simulate')}
            </>
          )
        };
      case 'data':
        return {
          hint: 'Xem bảng số liệu (giá trị trung bình, sai số tuyệt đối / tỉ đối), hỏi Trợ lý AI nếu cần gợi mở, rồi ghi kết quả và kết luận ở tab Kết quả.',
          actions: (
            <>
              <button type="button" className={small} onClick={() => onTab('data')}>
                <TableProperties size={12} aria-hidden="true" /> Bảng số liệu
              </button>
              <button type="button" className={small} onClick={() => st().setTutorOpen(true)}>
                <Bot size={12} aria-hidden="true" /> Hỏi Trợ lý AI
              </button>
              <button type="button" className={small} onClick={() => onTab('result')}>
                Ghi kết quả
              </button>
              {viewState !== 'done' && (
                <button type="button" className="btn-primary min-h-[38px] px-2 text-xs sm:min-h-[32px]" onClick={finishData}>
                  Tiếp tục sang Bước 5
                </button>
              )}
              {skipBtn('data')}
            </>
          )
        };
      case 'report':
        return {
          hint: 'Làm bài kiểm tra cuối giờ (bỏ qua được), xem điểm tổng kết và biểu đồ, rồi bấm "In / Lưu PDF" để xuất Phiếu báo cáo A4.',
          actions: (
            <>
              <button type="button" className="btn-primary min-h-[38px] px-2 text-xs sm:min-h-[32px]" onClick={() => st().openModal('report')}>
                <FileText size={12} aria-hidden="true" /> Kiểm tra cuối giờ &amp; in phiếu
              </button>
              {skipBtn('report')}
            </>
          )
        };
      default:
        return { hint: '', actions: null };
    }
  };

  const b = info ? body(info.id) : null;
  return (
    <section className="rounded-lg border border-slate-700 bg-slate-950/40 p-1.5" aria-label="Quy trình thực hành 5 bước">
      <ol className="flex items-center gap-1 md:gap-0.5">
        {PROCESS_STEPS.map((x, i) => (
          <li key={x.id} className="flex min-w-0 flex-auto items-center gap-0.5">
            <button
              type="button"
              className={`flex min-h-[44px] w-full min-w-0 flex-col items-center justify-center rounded border px-0.5 text-[10px] leading-tight md:min-h-[38px] ${STATE_STYLE[states[i]]} ${view === i && states[i] !== 'current' ? 'outline outline-2 outline-offset-1 outline-lab-400' : ''}`}
              onClick={() => openStep(i)}
              title={`Bước ${i + 1}: ${x.title} (${STATE_TEXT[states[i]]})`}
              aria-current={states[i] === 'current' ? 'step' : undefined}
              aria-label={`Bước ${i + 1}: ${x.title} — ${STATE_TEXT[states[i]]}`}
            >
              <span className="flex items-center gap-0.5 font-bold">
                {states[i] === 'done' ? <Check size={11} aria-hidden="true" /> : states[i] === 'skipped' ? <Minus size={11} aria-hidden="true" /> : null}
                {i + 1}
              </span>
              <span className={`w-full truncate whitespace-nowrap text-center ${states[i] === 'skipped' ? 'line-through' : ''}`}>
                {states[i] === 'skipped' ? 'Bỏ qua' : (<><span className="sm:hidden">{MOBILE_SHORT[x.id]}</span><span className="hidden sm:inline">{x.short}</span></>)}
              </span>
            </button>
            {i < PROCESS_STEPS.length - 1 && <ChevronRight size={10} className="hidden shrink-0 text-slate-600 sm:block" aria-hidden="true" />}
          </li>
        ))}
      </ol>
      {info && b ? (
        <div className="mt-1.5 space-y-1 text-xs">
          <div className="flex items-baseline justify-between gap-2">
            <p className="min-w-0 flex-1 text-slate-200">
              <b className="text-lab-400">
                Bước {(view ?? 0) + 1}/5{viewState && viewState !== 'current' ? ` (${STATE_TEXT[viewState]})` : ''}:
              </b>{' '}
              {info.title}
            </p>
            <button
              type="button"
              className={`shrink-0 text-[11px] font-medium text-lab-400 underline underline-offset-2 ${guided ? '' : 'md:hidden'}`}
              onClick={() => setHintExpanded((v) => !v)}
              aria-expanded={hintExpanded}
            >
              {hintExpanded ? 'Ẩn' : 'Chi tiết'}
            </button>
          </div>
          <p className={`text-slate-400 ${hintExpanded ? 'block' : guided ? 'hidden' : 'hidden md:block'}`}>{b.hint}</p>
          <div className="flex flex-wrap items-center gap-1">{b.actions}</div>
        </div>
      ) : (
        <p className="mt-1 text-xs text-emerald-200">
          Đã đi hết quy trình 5 bước{states.includes('skipped') ? ' (có bước đã bỏ qua — bấm vào ô bước để quay lại bổ sung)' : ''}.
          <button type="button" className="btn ml-1 min-h-[28px] px-2 text-xs" onClick={() => st().openModal('report')}>
            <FileText size={12} aria-hidden="true" /> Phiếu báo cáo A4
          </button>
        </p>
      )}
    </section>
  );
}
