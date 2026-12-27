/**
 * components/GuidedCoach.tsx — Thẻ "Bước tiếp theo" và công tắc Hướng dẫn | Tự thực hành.
 *  - Chỉ nêu MỘT việc cần làm ngay; số đếm duy nhất là "Bước n/5" của quy trình thực hành (cùng số với thanh 5 bước,
 *    hộp kiểm tra đầu giờ và phiếu báo cáo) — các việc nhỏ bên trong mỗi bước không đánh số để không có hai bộ đếm; làm xong thao tác thật thì hiện dấu tích rồi tự sang bước kế tiếp.
 *  - Gợi ý 3 nấc lấy từ dữ liệu có sẵn trong ứng dụng: không gọi AI, không trừ lượt hỏi, dùng được khi ngoại tuyến.
 *  - Điện thoại dọc: thanh gọn nằm TRONG dòng bố cục, trên khung 3D (không đè lên cảnh). Máy tính / ngang: thẻ nổi góc trái.
 *  - Nhắc nhẹ khi đứng yên lâu / thao tác sai liên tiếp nằm ngay trong thẻ, chờ thông báo cảnh báo tắt rồi mới hiện
 *    → không chồng nhiều hộp cùng lúc.
 *  - Làm sáng nút / thanh trượt bằng một luật CSS theo thuộc tính data-guide (không sửa DOM; tự hết khi sang bước).
 */
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Circle, CircleDot, Footprints, Lightbulb, ListChecks, Minus, X } from 'lucide-react';
import { useLabStore } from '../store/useLabStore';
import { currentGuidedStepOf, useGuidedStore } from '../store/useGuidedStore';
import { HINT_LEVELS, hintButtonLabel, shownHints, type GuidedStatus } from '../utils/guidedSteps';
import { useIsTouchOrMobile, useMediaQuery } from '../utils/mobile';
import { PROCESS_STEPS, processInputOf, processStatus } from '../utils/processSteps';
import type { GuidedMode, GuidedTarget } from '../types/lab';
import { authoredMark, lessonText } from '../i18n/userText';

/** Đứng yên bao lâu ở một bước thì nhắc (ms) */
const IDLE_MS = 35_000;
/** Thời gian hiện dấu tích của bước vừa xong trước khi sang bước kế tiếp (ms) */
const DONE_FLASH_MS = 1100;

const MODES: Array<[GuidedMode, string]> = [
  ['guided', 'Hướng dẫn'],
  ['self', 'Tự thực hành']
];

/**
 * Vị trí (0–4) trong quy trình 5 bước, dùng chung cho mọi nơi hiện "Bước n/5"; −1 = đã đi hết.
 * Hướng dẫn: theo giai đoạn của việc đang chỉ (có thể đã lướt qua bài đầu giờ); Tự thực hành: bước quy trình đầu tiên chưa xong
 * (bài đầu giờ chưa làm được lướt qua khi đã bắt đầu thao tác).
 */
export function useProcessPosition(): number {
  const current = useLabStore((s) => {
    const p = processStatus(processInputOf(s));
    // Đã bắt tay vào thí nghiệm mà chưa làm bài đầu giờ: không giữ lại ở bước 1 (cùng quy tắc với guidedView)
    if (p.current !== 0 || s.completedSteps.length === 0) return p.current;
    const next = p.states.findIndex((x, i) => i > 0 && x === 'todo');
    return next < 0 ? 0 : next;
  });
  const phase = useGuidedStore((s) => (s.rec.mode === 'guided' ? currentGuidedStepOf(s.view)?.phase : undefined));
  return phase ? PROCESS_STEPS.findIndex((x) => x.id === phase) : current;
}

/** Công tắc chế độ. compact = một nút biểu tượng (điện thoại) */
export function GuidedModeToggle({ compact = false, className = '' }: { compact?: boolean; className?: string }) {
  const mode = useGuidedStore((s) => s.rec.mode);
  const setMode = useGuidedStore.getState().setMode;
  if (compact) {
    const on = mode === 'guided';
    return (
      <button
        type="button"
        className={`btn min-h-[44px] min-w-[44px] shrink-0 px-2.5 ${on ? 'border-lab-400 bg-lab-700 text-white' : ''} ${className}`}
        onClick={() => setMode(on ? 'self' : 'guided')}
        aria-pressed={on}
        aria-label={on ? 'Đang bật Hướng dẫn. Bấm để chuyển sang Tự thực hành' : 'Đang Tự thực hành. Bấm để bật Hướng dẫn'}
        title={on ? 'Hướng dẫn: đang bật' : 'Hướng dẫn: đang tắt'}
      >
        <Footprints size={17} aria-hidden="true" />
      </button>
    );
  }
  return (
    <div className={`flex min-w-0 rounded-lg border border-slate-700 p-0.5 ${className}`} role="group" aria-label="Chế độ làm bài">
      {MODES.map(([k, label]) => (
        <button key={k} type="button" className={`min-h-[44px] flex-1 whitespace-nowrap rounded-md px-2 text-xs font-semibold lg:min-h-[38px] ${mode === k ? 'bg-lab-700 text-white' : 'text-slate-300 hover:bg-slate-800'}`} aria-pressed={mode === k} onClick={() => setMode(k)}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** Các phần tử cần sáng: chính nút / thanh trượt đó, hoặc thẻ phải mở trước mới thấy nó */
function glowSelectors(target: GuidedTarget): string[] {
  const cut = target.indexOf(':');
  const kind = target.slice(0, cut);
  const name = target.slice(cut + 1);
  if (kind === 'scene' || !/^[\w-]+$/.test(name)) return [];
  if (kind === 'param') return [`param-${name}`, 'tab-steps', 'hud-open'];
  if (name === 'ppe') return ['ppe'];
  if (name === 'primary' || name === 'pretest') return [name, 'tab-steps', 'hud-open'];
  return [name, 'tab-result', 'hud-open'];
}

/** Viền sáng cho nút / thanh trượt của bước hiện tại */
function GuideGlow() {
  const target = useGuidedStore((s) => s.target);
  const list = target ? glowSelectors(target).map((x) => `[data-guide~="${x}"]`) : [];
  if (!list.length) return null;
  return <style>{`${list.join(',')}{outline:2px solid var(--guide-glow);outline-offset:1px;animation:guide-glow 1.8s ease-in-out infinite}`}</style>;
}

const ICON: Record<GuidedStatus, JSX.Element> = {
  done: <Check size={15} className="mt-0.5 shrink-0 text-ok" aria-label="đã xong" />,
  passed: <Minus size={15} className="mt-0.5 shrink-0 text-slate-500" aria-label="đã lướt qua" />,
  current: <CircleDot size={15} className="mt-0.5 shrink-0 text-lab-400" aria-label="đang làm" />,
  todo: <Circle size={15} className="mt-0.5 shrink-0 text-slate-600" aria-label="chưa tới" />
};

/**
 * placement: 'bar' = dòng riêng phía trên khung 3D (điện thoại dọc); 'float' = thẻ nổi trong khung 3D (còn lại).
 * quiet = đang có cảnh báo sự cố trên khung 3D → nhường chỗ.
 */
export function GuidedCoach({ placement, quiet }: { placement: 'bar' | 'float'; quiet: boolean }) {
  const portraitPhone = useMediaQuery('(max-width: 1023px) and (orientation: portrait)');
  const shown = useLabStore((s) => s.lessonPicked && !s.sandboxOn && !s.modeChooser && !s.lobbyOpen && !s.settings.showOnboarding);
  const guided = useGuidedStore((s) => s.rec.mode === 'guided');
  if (!shown || !guided || portraitPhone !== (placement === 'bar')) return null;
  return (
    <>
      <GuideGlow />
      {(placement === 'bar' || !quiet) && <CoachCard bar={placement === 'bar'} quiet={quiet} />}
    </>
  );
}

function CoachCard({ bar, quiet }: { bar: boolean; quiet: boolean }) {
  const view = useGuidedStore((s) => s.view);
  const runKey = useGuidedStore((s) => s.key);
  const hints = useGuidedStore((s) => s.run.hints);
  const nudge = useGuidedStore((s) => s.nudge);
  const plugin = useLabStore((s) => s.plugin);
  const split = useLabStore((s) => s.splitScreen);
  const khkt = useLabStore((s) => s.khktMode);
  // Đang có thông báo cảnh báo / hộp khác → chờ, không hiện lời nhắc chồng lên
  const busy = useLabStore((s) => s.tutorOpen || s.modal !== null || s.confirm !== null || s.toasts.some((t) => t.kind === 'warning' || t.kind === 'danger'));
  const touch = useIsTouchOrMobile();
  const lowScreen = useMediaQuery('(max-height: 500px)');
  const [open, setOpen] = useState(!bar && !lowScreen);
  const [all, setAll] = useState(false);
  const [hintsOpen, setHintsOpen] = useState(true);
  const [flash, setFlash] = useState<string | null>(null);
  const step = currentGuidedStepOf(view);
  const stepId = step?.id ?? '';
  const last = useRef({ runKey, stepId });
  const guidedStore = useGuidedStore.getState;

  // Vừa làm xong một bước → hiện dấu tích ngắn rồi sang bước kế tiếp
  useEffect(() => {
    const before = last.current;
    last.current = { runKey, stepId };
    if (before.stepId === stepId && before.runKey === runKey) return;
    setHintsOpen(true);
    const i = view.steps.findIndex((s) => s.id === before.stepId);
    setFlash(before.runKey === runKey && i >= 0 && view.states[i] === 'done' ? view.steps[i].title : null);
  }, [runKey, stepId, view]);
  useEffect(() => {
    if (!flash) return;
    const id = setTimeout(() => setFlash(null), DONE_FLASH_MS);
    return () => clearTimeout(id);
  }, [flash]);

  // Đứng yên lâu ở một bước chưa xong → nhắc nhẹ
  useEffect(() => {
    if (!stepId) return;
    let id: ReturnType<typeof setTimeout> | undefined;
    const arm = (): void => {
      clearTimeout(id);
      id = setTimeout(() => {
        // Đang đọc hộp thoại (bài kiểm tra, nhãn hóa chất…) hoặc tab bị ẩn thì chưa tính là kẹt
        if (document.hidden || document.querySelector('[aria-modal="true"]')) arm();
        else guidedStore().nudgeNow();
      }, IDLE_MS);
    };
    arm();
    const events = ['pointerdown', 'keydown', 'wheel', 'input'] as const;
    events.forEach((e) => window.addEventListener(e, arm, { passive: true, capture: true }));
    return () => {
      clearTimeout(id);
      events.forEach((e) => window.removeEventListener(e, arm, { capture: true }));
    };
  }, [stepId, runKey, guidedStore]);

  const level = hints[stepId] ?? 0;
  const list = step ? shownHints(step, level, touch) : [];
  const total = PROCESS_STEPS.length;
  const position = useProcessPosition();
  const finished = step ? position : total;
  const onHint = (): void => {
    setOpen(true);
    if (level >= HINT_LEVELS) setHintsOpen(!hintsOpen || !open);
    else {
      setHintsOpen(true);
      guidedStore().revealHint();
    }
  };
  const openNudge = (): void => {
    setOpen(true);
    setHintsOpen(true);
    if (level === 0) guidedStore().revealHint();
    else guidedStore().closeNudge();
  };
  const label = step ? `Bước ${position + 1}/${total}` : 'Xong hết các bước';
  const place = bar
    ? 'relative shrink-0 border-b border-slate-700 bg-slate-900 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]'
    : `panel absolute w-[min(300px,calc(100%-1rem))] shadow-xl ${split ? 'top-14' : 'top-2'} ${khkt ? 'left-[15.5rem]' : 'left-2'}`;

  return (
    <section className={`no-print z-10 text-slate-100 ${place}`} aria-label="Hướng dẫn từng bước" data-testid="guided-coach" data-step={stepId}>
      <div className="flex items-center gap-1 px-1.5 py-0.5">
        <button type="button" className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded px-1 text-left" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`${label}${step ? `: ${lessonText(plugin, step.title)}` : ''}. ${open ? 'Thu gọn' : 'Mở rộng'} hướng dẫn`}>
          <span className={`flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${flash || !step ? 'bg-emerald-900/60 text-ok' : 'bg-lab-700 text-white'}`}>
            {flash || !step ? <Check size={13} aria-hidden="true" /> : <Footprints size={13} aria-hidden="true" />}
            {flash ? 'Xong' : label}
          </span>
          {(bar || !open) && <span className="min-w-0 flex-1 truncate text-sm font-semibold">{lessonText(plugin, flash ?? step?.title ?? '')}</span>}
          <span className={`${bar || !open ? '' : 'ml-auto'} shrink-0 text-slate-400`}>{open ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}</span>
        </button>
        {step && !open && (
          <button type="button" className="btn min-h-[44px] min-w-[44px] shrink-0 px-2" onClick={onHint} aria-label={hintButtonLabel(level)} title={hintButtonLabel(level)}>
            <Lightbulb size={17} className="text-amber-400" aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="mx-2 flex gap-1" role="progressbar" aria-label="Tiến độ quy trình 5 bước" aria-valuemin={0} aria-valuemax={total} aria-valuenow={finished}>
        {PROCESS_STEPS.map((x, i) => (
          <span key={x.id} className={`h-1 flex-1 rounded ${i < finished ? 'bg-lab-500' : i === finished ? 'bg-lab-400/50' : 'bg-slate-700'}`} />
        ))}
      </div>
      {open && (
        <div className={`space-y-2 overflow-y-auto p-2 ${bar ? 'max-h-[30dvh]' : 'max-h-[min(24rem,55dvh)]'}`}>
          <div key={flash ? `done-${flash}` : stepId} className="guide-step-in" aria-live="polite">
            {flash ? (
              <p className="flex items-center gap-1.5 text-sm font-semibold text-ok">
                <Check size={17} aria-hidden="true" /> {lessonText(plugin, flash)}
              </p>
            ) : step ? (
              <>
                {!bar && <h2 className="text-sm font-bold leading-snug" {...authoredMark(plugin, step.title)}>{step.title}</h2>}
                <p className="text-sm text-slate-300" {...authoredMark(plugin, step.instruction)}>{step.instruction}</p>
              </>
            ) : (
              <p className="text-sm text-slate-300">Em đã đi hết các bước của bài này. Chúc mừng em!</p>
            )}
          </div>
          {!flash && hintsOpen && list.length > 0 && (
            <ol className="space-y-1 rounded-lg bg-amber-950/40 p-2 text-xs text-amber-100" aria-label="Gợi ý đã mở" data-testid="guided-hints">
              {list.map((h, i) => (
                <li key={h} className="flex gap-1.5">
                  <b className="shrink-0">{i + 1}.</b> {lessonText(plugin, h)}
                </li>
              ))}
            </ol>
          )}
          <div className="flex flex-wrap gap-1.5">
            {step && (
              <button type="button" className="btn min-h-[44px] flex-1 whitespace-nowrap px-2 text-xs lg:min-h-[38px]" onClick={onHint} aria-expanded={level > 0 && hintsOpen}>
                <Lightbulb size={14} className="text-amber-400" aria-hidden="true" /> {hintButtonLabel(level)}
              </button>
            )}
            <button type="button" className="btn min-h-[44px] flex-1 whitespace-nowrap px-2 text-xs lg:min-h-[38px]" onClick={() => setAll(!all)} aria-expanded={all}>
              <ListChecks size={14} aria-hidden="true" /> {all ? 'Ẩn danh sách việc' : 'Xem các việc cần làm'}
            </button>
          </div>
          {all && (
            <ul className="space-y-1 text-xs" aria-label="Các việc cần làm">
              {view.steps.map((s, i) => (
                <li key={s.id} className={`flex gap-1.5 ${view.states[i] === 'current' ? 'font-semibold text-slate-100' : 'text-slate-400'}`}>
                  {ICON[view.states[i]]}
                  <span {...authoredMark(plugin, s.title)}>{s.title}</span>
                </li>
              ))}
            </ul>
          )}
          {bar && <GuidedModeToggle />}
        </div>
      )}
      {nudge && !busy && !quiet && !flash && step && (
        <div className="flex items-center gap-1 border-t border-amber-500/50 bg-amber-900/40 pl-2 text-xs text-amber-100" role="status" data-testid="guided-nudge">
          <button type="button" className="min-h-[44px] flex-1 text-left" onClick={openNudge}>
            Bạn đang vướng ở bước này? <b className="underline underline-offset-2">Xem gợi ý nhanh</b>
          </button>
          <button type="button" className="flex min-h-[44px] min-w-[44px] items-center justify-center" onClick={() => guidedStore().closeNudge()} aria-label="Đóng lời nhắc">
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}
    </section>
  );
}
