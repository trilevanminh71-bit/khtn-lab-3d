/**
 * components/LabHUD.tsx — Bảng điều khiển thí nghiệm, TỰ THÍCH ỨNG màn hình ngang/dọc:
 *  - Mỗi lúc chỉ một hành động chính theo bước; nội dung phụ nằm trong các mục mở rộng.
 *  - Ngang / máy tính: cột bên phải; Dọc / điện thoại: ngăn dưới cảnh 3D, chia tab.
 *  - Điện thoại (< 640 px): mặc định chỉ hiện thẻ thao tác gọn dưới cảnh 3D (cảnh chiếm phần lớn màn hình); bấm nút mũi tên để
 *    kéo bảng lên đầy đủ (tab, quy trình, thông số). Khi đo, bảng tự hạ xuống để nhìn thấy vật chuyển động.
 *  - Số đếm chính duy nhất: "Bước n/5" của quy trình; thao tác trên bàn chỉ nêu tên, không đánh số.
 *  - Thanh Quy trình thực hành 5 bước (Kiểm tra đầu giờ → Bảo hộ → Mô phỏng → Số liệu → Báo cáo), làm theo thứ tự, bỏ qua được.
 *  - Chọn bài, phiên học sinh, Pre-Quiz, quy trình các bước, thông số, nút Đo (chống bấm đúp),
 *    bảng số liệu + thống kê, kết quả & kết luận, nút Về góc nhìn chuẩn, Làm lại (xác nhận), Nộp bài.
 *  - Tự lưu nháp mỗi 5 giây vào IndexedDB; thẻ "Tiếp tục bài đang làm dở"; biểu đồ và phiếu thí nghiệm.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Bot, BookOpen, Boxes, Calculator, Camera, Check, CheckCircle2, ChevronsUpDown, ChevronDown, ChevronUp, Circle, ClipboardCheck, Eye, FileText, ListChecks, Loader2, PanelRightClose, PanelRightOpen, Lightbulb, Play, Printer, Repeat, RotateCcw, Ruler, ShieldAlert, SlidersHorizontal, TableProperties, Timer, TriangleAlert, UserRound, X } from 'lucide-react';
import { PPE_LABEL } from './SafetyPpeBar';
import { currentAccountId, useLabStore } from '../store/useLabStore';
import { APP_CONFIG, SUBJECT_COLORS } from '../config/appConfig';
import { clearDraft } from '../offline/db';
import { createGuard } from '../utils/debounceGuard';
import { absError, mean } from '../engines/statistics';
import { fmtVi } from '../services/appServices';
import { EquipmentNotesPanel } from './EquipmentNotesPanel';
import { EquipmentNotesDialog, useHasEquipmentNotes } from './EquipmentNotesDialog';
import { InsightPanel, Mc964Console, OxidationTool, ParamControls, PrincipleBox, ResumeCard, SummaryPanel } from './LessonPanels';
import { ManualRowForm, TrialTable } from './TrialTable';
import { SandboxPanel } from './SandboxPanel';
import { useIsSmallViewport, useMediaQuery } from '../utils/mobile';
import { ProcessStepper } from './ProcessStepper';
import { PROCESS_STEPS } from '../utils/processSteps';
import { GuidedModeToggle, useProcessPosition } from './GuidedCoach';
import { useGuidedStore } from '../store/useGuidedStore';
import { ModalShell } from './ModalShell';
import { createPortal } from 'react-dom';
import { parseViNumber, numberInputMode } from '../services/appServices';
import { ChartGrid } from './DataChart';
import type { TrialRecord } from '../types/lab';
import { computeResult, matchShowIf, rejectionMessage, trialNeed, validTrials } from '../utils/trialTable';
import { primaryAction } from '../utils/primaryAction';
import { checkSubmission } from '../utils/submitCheck';
import { conclusionProgress, FULL_CONCLUSION_CHARS } from '../utils/conclusionProgress';
import type { QuizQuestion } from '../types/lab';
import { ExtensionBadge } from './ExtensionBadge';
import { LessonText } from '../i18n/LessonText';
import { lessonMark } from '../i18n/userText';

const MEASURE_GUARD_MS = 700;
const measureGuard = createGuard(MEASURE_GUARD_MS);
/** Phép đo phải chờ ít nhất chừng này (ms) thì bảng mới thu — ngắn hơn mà thu rồi mở ngay chỉ làm giật mắt */
const WATCH_MIN_MS = 1500;
type Tab = 'steps' | 'data' | 'result';
const TABS: Tab[] = ['steps', 'data', 'result'];
/** Vị trí bước "Thực hành mô phỏng 3D" trong quy trình 5 bước */
const SIMULATE_INDEX = PROCESS_STEPS.findIndex((x) => x.id === 'simulate');

/* ------------------------------ Trắc nghiệm ------------------------------ */
export function QuizPanel({ phase, questions, onDone }: { phase: 'pre' | 'post'; questions: QuizQuestion[]; onDone: () => void }) {
  const answers = useLabStore((s) => (phase === 'pre' ? s.preAnswers : s.postAnswers));
  const submitted = useLabStore((s) => (phase === 'pre' ? s.preSubmitted : s.postSubmitted));
  const all = answers.every((a) => a >= 0);
  const plugin = useLabStore((s) => s.plugin);
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-300">
        {phase === 'pre' ? 'Kiểm tra nhanh TRƯỚC thí nghiệm (không tính vào điểm bài, dùng để đo mức tiến bộ).' : 'Kiểm tra SAU thí nghiệm — so sánh với lần trước để thấy em đã tiến bộ thế nào.'}
      </p>
      {questions.map((q, qi) => (
        <fieldset key={q.id} className="rounded-lg border border-slate-700 p-3">
          <legend className="px-1 text-sm font-semibold">
            Câu {qi + 1}. <LessonText plugin={plugin} text={q.prompt} />
          </legend>
          <div className="mt-1 grid gap-1">
            {q.options.map((o, oi) => {
              const chosen = answers[qi] === oi;
              const correct = submitted && oi === q.correctIndex;
              const wrong = submitted && chosen && oi !== q.correctIndex;
              return (
                <label key={oi} className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm ${chosen ? 'bg-slate-700' : 'hover:bg-slate-800'} ${correct ? 'ring-1 ring-[var(--ok)]' : ''} ${wrong ? 'ring-1 ring-[var(--danger)]' : ''}`}>
                  <input type="radio" name={`${phase}-${q.id}`} checked={chosen} disabled={submitted} onChange={() => useLabStore.getState().answerQuiz(phase, qi, oi)} />
                  <span {...lessonMark(plugin, o)}>{o}</span>
                  {correct && <Check size={16} className="ml-auto text-ok" aria-label="đúng" />}
                  {wrong && <X size={16} className="ml-auto text-danger" aria-label="sai" />}
                </label>
              );
            })}
          </div>
          {submitted && <p className="mt-1 text-xs text-slate-400"><Lightbulb size={13} className="mr-1 inline align-[-2px] text-amber-400" aria-hidden="true" /><LessonText plugin={plugin} text={q.explanation} /></p>}
        </fieldset>
      ))}
      <div className="flex justify-end gap-2">
        {!submitted ? (
          <>
            <button
              className="btn-ghost"
              onClick={() =>
                useLabStore.getState().askConfirm({
                  title: phase === 'pre' ? 'Bỏ qua bài kiểm tra đầu giờ?' : 'Bỏ qua bài kiểm tra cuối giờ?',
                  message:
                    phase === 'pre'
                      ? 'Kiểm tra đầu giờ sẽ ghi là "Đã bỏ qua" trên phiếu báo cáo, không so sánh được mức tiến bộ, và giáo viên sẽ thấy em đã bỏ qua.'
                      : 'Kiểm tra cuối giờ sẽ ghi là "Đã bỏ qua" trên phiếu báo cáo. Em vẫn xem điểm tổng kết và in phiếu PDF A4 được.',
                  confirmLabel: 'Bỏ qua bước này',
                  onConfirm: () => {
                    const st = useLabStore.getState();
                    // Bỏ qua = nộp trống: xóa lựa chọn dở dang để phiếu ghi đúng "Đã bỏ qua"
                    useLabStore.setState(phase === 'pre' ? { preAnswers: questions.map(() => -1) } : { postAnswers: questions.map(() => -1) });
                    st.submitQuiz(phase);
                    st.toast('info', phase === 'pre' ? 'Đã bỏ qua bài kiểm tra đầu giờ — chuyển sang Bước 2: kiểm tra bảo hộ.' : 'Đã bỏ qua bài kiểm tra cuối giờ.');
                    onDone();
                  }
                })
              }
            >
              Bỏ qua bước này
            </button>
            <button className="btn-primary" disabled={!all} onClick={() => useLabStore.getState().submitQuiz(phase)}>
              Nộp bài kiểm tra
            </button>
          </>
        ) : (
          <button className="btn-primary" onClick={onDone}>
            Tiếp tục
          </button>
        )}
      </div>
    </div>
  );
}

/** Mục mở rộng: giữ màn hình thoáng, nội dung phụ chỉ hiện khi cần */
function More({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="group rounded-lg border border-slate-700" open={open}>
      <summary className="flex min-h-[42px] cursor-pointer list-none items-center justify-between px-3 text-sm font-semibold text-slate-200 hover:bg-slate-800">
        {title}
        <ChevronDown size={16} className="text-slate-400 transition group-open:rotate-180" />
      </summary>
      <div className="space-y-2 p-2 pt-1">{children}</div>
    </details>
  );
}

const MODEL_NOTE = {
  physics: 'Mô phỏng đã làm đơn giản: bỏ qua sức cản không khí, ma sát nhỏ và độ rung của giá đỡ; số đo có thêm sai số ngẫu nhiên nhỏ giống khi đo thật.',
  chemistry: 'Mô phỏng đã làm đơn giản: coi dung dịch luôn khuấy đều, bỏ qua nhiệt toả ra ngoài và hao hụt khi rót; số đo có sai số ngẫu nhiên nhỏ.',
  biology: 'Mô phỏng đã làm đơn giản: tế bào và mẫu vật được vẽ theo mô hình; kết quả mang tính minh hoạ và có dao động ngẫu nhiên nhỏ như mẫu thật.'
} as const;

/** Biểu đồ nhỏ ngay dưới số đo: điểm mới hiện lên khi vật vừa qua cổng / kết thúc lần đo */
function LiveChart({ pending }: { pending: TrialRecord }) {
  const plugin = useLabStore((s) => s.plugin);
  const trials = useLabStore((s) => s.trials);
  const all = useMemo(() => [...trials, { ...pending, index: trials.length + 1 }], [trials, pending]);
  if (!plugin.charts?.length) return null;
  return (
    <div className="mt-1.5 rounded-lg bg-slate-950/60 p-1" aria-label="Biểu đồ cập nhật theo lần đo vừa xong">
      <p className="px-1 text-[11px] text-slate-400">Điểm cuối cùng là lần vừa đo (chưa ghi vào bảng)</p>
      <ChartGrid plugin={plugin} trials={all} limit={1} />
    </div>
  );
}

/** Đối chiếu sau khi nộp: giá trị em nhập – từ số liệu – lí thuyết – sai số tỉ đối */
function ResultCompare() {
  const plugin = useLabStore((s) => s.plugin);
  const trials = useLabStore((s) => s.trials);
  const studentValue = useLabStore((s) => s.studentValue);
  const rows = useMemo(() => {
    // Công thức bài lỗi → NaN, bảng hiện "không tính được" thay vì làm sập HUD
    const { truth, estimate: est } = computeResult(plugin, trials, useLabStore.getState().solveContext());
    return { truth, est, mine: parseViNumber(studentValue) };
  }, [plugin, trials, studentValue]);
  const d = plugin.result.decimals + 1;
  const pct = (x: number): string => (Number.isFinite(x) && Number.isFinite(rows.truth) && rows.truth !== 0 ? `${fmtVi((Math.abs(x - rows.truth) / Math.abs(rows.truth)) * 100, 1)} %` : '—');
  const val = (x: number): string => (Number.isFinite(x) ? fmtVi(x, d) : '—');
  return (
    <section className="rounded-lg border border-slate-700 p-2" aria-label="Đối chiếu kết quả">
      <h3 className="mb-1 text-sm font-semibold">Đối chiếu kết quả {plugin.result.unit ? `(${plugin.result.unit})` : ''}</h3>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-slate-400">
            <th className="p-1">Giá trị</th>
            <th className="p-1">Số</th>
            <th className="p-1">Sai số so với lí thuyết</th>
          </tr>
        </thead>
        <tbody className="font-mono">
          <tr><td className="p-1 font-sans">Em nhập</td><td className="p-1">{val(rows.mine)}</td><td className="p-1">{pct(rows.mine)}</td></tr>
          <tr><td className="p-1 font-sans">Từ số liệu đo</td><td className="p-1">{val(rows.est)}</td><td className="p-1">{pct(rows.est)}</td></tr>
          <tr><td className="p-1 font-sans">Lí thuyết</td><td className="p-1">{Number.isFinite(rows.truth) ? val(rows.truth) : <span className="font-sans text-amber-300">không tính được</span>}</td><td className="p-1">—</td></tr>
        </tbody>
      </table>
    </section>
  );
}

/* --------------------------------- HUD ---------------------------------- */
export function LabHUD() {
  const ppe = useLabStore((s) => s.ppe);
  const subject = useLabStore((s) => s.subject);
  const plugin = useLabStore((s) => s.plugin);
  const session = useLabStore((s) => s.session);
  const trials = useLabStore((s) => s.trials);
  const completed = useLabStore((s) => s.completedSteps);
  const studentValue = useLabStore((s) => s.studentValue);
  const conclusion = useLabStore((s) => s.conclusion);
  const submitted = useLabStore((s) => s.submitted);
  const postSubmitted = useLabStore((s) => s.postSubmitted);
  const pending = useLabStore((s) => s.pendingTrial);
  const sandboxOn = useLabStore((s) => s.sandboxOn);
  const hudCollapsed = useLabStore((s) => s.hudCollapsed);
  const sandboxSheetOpen = useLabStore((s) => s.sandboxSheetOpen);
  const sandboxCount = useLabStore((s) => s.sandboxItems.length);
  const isSmall = useIsSmallViewport();
  // Điện thoại: bảng có hai cỡ — gọn (mặc định, chỉ thẻ thao tác) và đầy đủ
  const phone = useMediaQuery('(max-width: 639px)');
  const [expanded, setExpanded] = useState(false);
  const position = useProcessPosition();
  const guided = useGuidedStore((s) => s.rec.mode === 'guided');
  const guideTarget = useGuidedStore((s) => s.target);
  const preSubmitted = useLabStore((s) => s.preSubmitted);
  const incidents = useLabStore((s) => s.activeIncidents);
  const manualOnly = useLabStore((s) => s.settings.requireManualMeasure === true);
  const readyAt = useLabStore((s) => s.pendingReadyAt);
  const paused = useLabStore((s) => s.simPaused);
  const [now, setNow] = useState(() => Date.now());
  // Chờ hoạt cảnh tới cổng/kết thúc rồi mới hiện số đo (khớp đồng hồ trong cảnh)
  useEffect(() => {
    if (!pending || paused || Date.now() >= readyAt) return;
    const id = setTimeout(() => setNow(Date.now()), readyAt - Date.now() + 30);
    return () => clearTimeout(id);
  }, [pending, readyAt, paused, now]);
  const pendingReady = !!pending && !paused && Math.max(now, Date.now()) >= readyAt;
  const params = useLabStore((s) => s.params);
  const [tab, setTabOnly] = useState<Tab>('steps');
  const setTab = (t: Tab): void => {
    setTabOnly(t);
    if (t !== 'steps') setExpanded(true);
  };
  const peek = phone && !expanded;
  // Bảng nằm DƯỚI khung 3D chỉ khi điện thoại cầm dọc — lúc đó thu bảng mới trả thêm chỗ cho cảnh
  const portrait = useMediaQuery('(orientation: portrait)');
  // Mở bảng và cuộn thẳng tới thanh trượt; biết thông số cần đổi thì đưa tiêu điểm tới đúng thanh đó và làm nó nhấp nháy
  const paramsRef = useRef<HTMLDivElement>(null);
  const [toParams, setToParams] = useState<{ n: number; key?: string }>({ n: 0 });
  useEffect(() => {
    if (!toParams.n) return;
    const el = toParams.key ? asideRef.current?.querySelector<HTMLElement>(`[data-guide~="param-${toParams.key}"]`) : null;
    if (!el) {
      paramsRef.current?.scrollIntoView({ block: 'start' });
      return;
    }
    el.scrollIntoView({ block: 'center' });
    el.querySelector<HTMLElement>('input:not([disabled]), select, [role="radio"][aria-checked="true"]')?.focus({ preventScroll: true });
    el.classList.add('ppe-flash');
    const id = window.setTimeout(() => el.classList.remove('ppe-flash'), 2200);
    return () => {
      window.clearTimeout(id);
      el.classList.remove('ppe-flash');
    };
  }, [toParams]);
  const openParams = (key?: string): void => {
    setTabOnly('steps');
    setExpanded(true);
    setToParams((x) => ({ n: x.n + 1, key }));
  };
  const [quizOpen, setQuizOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const hasNotes = useHasEquipmentNotes();
  const savedAt = useLabStore((s) => s.lastSavedAt);
  const st = useLabStore.getState;
  /** Mũi tên trái / phải, Home, End đổi mục và đưa tiêu điểm theo */
  const onTabKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    const i = TABS.indexOf(tab);
    const next = e.key === 'ArrowRight' ? (i + 1) % TABS.length : e.key === 'ArrowLeft' ? (i + TABS.length - 1) % TABS.length : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    setTab(TABS[next]);
    e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  };
  const stepIdx = Math.min(plugin.steps.length, plugin.steps.findIndex((s) => !completed.includes(s.id)) === -1 ? plugin.steps.length : plugin.steps.findIndex((s) => !completed.includes(s.id)));
  const currentStep = plugin.steps[stepIdx];
  const lastPluginId = useRef<string>('');

  // Mở bài / bắt đầu lượt mới ("Làm lại", khôi phục nháp): đi đúng thứ tự quy trình — bước 1 bài kiểm tra đầu giờ tự mở nếu chưa làm
  // (bài làm dở đã có số liệu thì không che). Khóa theo bài + thời điểm bắt đầu lượt làm.
  const startedAt = useLabStore((s) => s.startedAt);
  // Chờ màn hình chọn chế độ / sảnh / hướng dẫn đóng rồi mới hiện bài kiểm tra đầu giờ (không che lên nhau); Thí nghiệm tự do thì không hiện
  const blockedByOverlay = useLabStore((s) => s.modeChooser || s.lobbyOpen || s.settings.showOnboarding || s.sandboxOn || !s.lessonPicked);
  const lessonPicked = useLabStore((s) => s.lessonPicked);
  useEffect(() => {
    const key = `${plugin.id}:${startedAt}`;
    if (lastPluginId.current === key) return;
    lastPluginId.current = key;
    setTabOnly('steps');
    setExpanded(false);
    const s = useLabStore.getState();
    setQuizOpen(!s.preSubmitted && plugin.preQuiz.length > 0 && s.trials.length === 0 && s.completedSteps.length === 0);
  }, [plugin, startedAt]);


  // Tự lưu nháp mỗi 5 giây (flushDraft tự bỏ qua khi chưa có gì để lưu / đã nộp, và cập nhật chip "Đã lưu lúc …")
  useEffect(() => {
    const id = setInterval(() => {
      void useLabStore.getState().flushDraft();
    }, APP_CONFIG.autosaveMs);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (submitted) void clearDraft(currentAccountId(), plugin.id).catch(() => undefined);
  }, [submitted, plugin.id]);

  // Không có phiên học sinh → mời nhập thông tin
  useEffect(() => {
    const s0 = useLabStore.getState();
    if (!s0.session && !s0.settings.showOnboarding && !s0.modeChooser && !s0.lobbyOpen && !s0.sandboxOn) st().openLobby('student');
  }, [st]);

  const doStep = (): void => {
    const r = st().performCurrentStep();
    useGuidedStore.getState().noteAttempt(r.ok);
    st().toast(r.ok ? 'success' : 'warning', r.message);
  };
  // Trong lúc khóa chống bấm đúp: nút Đo hiện trạng thái bận (aria-busy + chữ "Đang đo…") rồi tự mở lại
  const [measureBusy, setMeasureBusy] = useState(false);
  const busyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (busyTimer.current) clearTimeout(busyTimer.current);
    };
  }, []);
  const markMeasureBusy = (): void => {
    setMeasureBusy(true);
    if (busyTimer.current) clearTimeout(busyTimer.current);
    busyTimer.current = setTimeout(() => setMeasureBusy(false), MEASURE_GUARD_MS + 30);
  };
  const doMeasure = (): void => {
    if (measureGuard.isLocked()) return;
    markMeasureBusy();
    void measureGuard.run(() => {
      const r = st().takeMeasurement();
      if (r.ok) setExpanded(false);
      useGuidedStore.getState().noteAttempt(r.ok);
      st().toast(r.ok ? 'info' : 'warning', r.message);
    });
  };
  const doCommit = (): void => {
    const r = st().commitPending();
    useGuidedStore.getState().noteAttempt(r.ok);
    st().toast(r.ok ? 'success' : 'warning', r.message);
  };
  const doAuto = (n: number): void => {
    if (measureGuard.isLocked()) return;
    markMeasureBusy();
    void measureGuard.run(() => {
      const r = st().autoMeasure(n);
      useGuidedStore.getState().noteAttempt(r.ok);
      st().toast(r.ok ? 'success' : 'warning', r.message);
    });
  };
  const doReset = (): void =>
    st().askConfirm({
      title: 'Làm lại thí nghiệm?',
      message: 'Toàn bộ số liệu đo, các bước đã làm và kết quả sẽ bị xóa. Không thể hoàn tác.',
      confirmLabel: 'Làm lại',
      onConfirm: () => {
        void clearDraft(currentAccountId(), plugin.id).catch(() => undefined);
        st().resetLab();
      }
    });

  /** Đã nộp rồi muốn làm lại: lượt mới, bài đã nộp không bị đụng tới */
  const doNewAttempt = (): void =>
    st().askConfirm({
      title: 'Làm lại bài này?',
      message: 'Bài đã nộp vẫn được giữ. Em bắt đầu một lượt mới từ bước 1 và nộp thành một bài riêng.',
      confirmLabel: 'Làm lượt mới',
      onConfirm: () => st().resetLab()
    });

  const valid = useMemo(() => validTrials(plugin, trials), [plugin, trials]);
  const stats = useMemo(
    () =>
      plugin.measurements.map((m) => {
        const xs = valid.map((t) => t.values[m.key]).filter((x) => Number.isFinite(x));
        return { m, mean: mean(xs), err: absError(xs), n: xs.length };
      }),
    [valid, plugin]
  );

  // Sang thao tác mới → đưa bảng về đầu để thẻ thao tác và nút chính không bị trôi lên khỏi khung nhìn
  const asideRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    asideRef.current?.scrollTo({ top: 0 });
    bodyRef.current?.scrollTo({ top: 0 });
  }, [currentStep?.id]);

  const missingPpe = currentStep?.requiresPpe ? plugin.ppeRequired.filter((k) => !ppe[k]) : [];
  const ppeBlocked = missingPpe.length > 0 && !submitted && !!session;
  /** Bấm nút đang khóa vì thiếu bảo hộ → làm nhấp nháy thanh PPE phía trên và nói rõ còn thiếu gì */
  const pointToPpe = (): void => {
    flashPpe();
    useGuidedStore.getState().noteAttempt(false);
    st().toast('warning', `Bấm các nút bảo hộ trên thanh phía trên: còn thiếu ${missingPpe.map((k) => PPE_LABEL[k]).join(', ')}.`);
  };
  /** Làm nhấp nháy thanh bảo hộ phía trên (dùng cho nút khóa và bước 2 của quy trình) */
  function flashPpe(): void {
    const bar = document.querySelector<HTMLElement>('[data-tour="ppe"]');
    if (bar) {
      bar.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      bar.classList.remove('ppe-flash');
      void bar.offsetWidth;
      bar.classList.add('ppe-flash');
      window.setTimeout(() => bar.classList.remove('ppe-flash'), 2200);
    }
  }
  const { more: need, varyMessage } = useMemo(() => trialNeed(plugin, trials), [plugin, trials]);
  const pendingIssue = pending ? rejectionMessage(plugin, pending, st().solveContext()) : null;
  const check = useMemo(() => {
    const s = useLabStore.getState();
    return checkSubmission({ plugin, trials, studentValue, conclusion, startedAt: s.startedAt, preAnswers: s.preAnswers, ctx: s.solveContext(), sandbox: s.sandboxOn });
  }, [plugin, trials, studentValue, conclusion, sandboxOn]);
  const submitBlocked = !submitted && check.blockers.length > 0;
  const conc = conclusionProgress(conclusion);
  /** Một hành động chính duy nhất cho bước hiện tại (luật ở utils/primaryAction) */
  const action = primaryAction({ plugin, trials, params, completedSteps: completed, activeIncidents: incidents, pendingTrial: pending, pendingReady, paused, submitted, hasSession: !!session, ctx: st().solveContext() });
  const primary: { label: string; run: () => void; icon: typeof Play } = {
    label: action.label,
    ...{
      report: { run: () => st().openModal('report'), icon: FileText },
      session: { run: () => st().openLobby('student'), icon: UserRound },
      waiting: { run: doCommit, icon: TableProperties },
      commit: { run: doCommit, icon: TableProperties },
      remeasure: { run: doMeasure, icon: Ruler },
      measure: { run: doMeasure, icon: Ruler },
      step: { run: doStep, icon: currentStep && ['adjust', 'record'].includes(currentStep.action) ? CheckCircle2 : Play },
      result: { run: () => setTab('result'), icon: CheckCircle2 },
      adjust: { run: () => openParams(action.param), icon: SlidersHorizontal }
    }[action.kind]
  };
  /** Câu chỉ cách làm đặt ngay TRÊN nút: học sinh đọc trước khi bấm, không bị khuất trên điện thoại */
  const hint = action.help ?? (!pending && session && !submitted && currentStep?.action === 'record' ? varyMessage : null);
  const PrimaryIcon = primary.icon;
  const primaryBusy = measureBusy && primary.run === doMeasure;
  /** Đang chờ hoạt cảnh đo: nút chính đứng yên nhưng vẫn giữ tiêu điểm bàn phím (aria-disabled, không dùng disabled) */
  const primaryWaiting = primaryBusy || (!!pending && !!session && !pendingReady);
  // Điện thoại dọc đang đo, không có sự cố → bảng chỉ còn một dải (nút chính + nút mở bảng) để nhìn thí nghiệm.
  // Chỉ ẩn bằng CSS, không tháo phần tử; phần đang giữ tiêu điểm bàn phím thì không ẩn. Không có chuyển động.
  const watching = peek && portrait && !!session && !!pending && !pendingReady && readyAt - pending.at >= WATCH_MIN_MS && !paused && !incidents.some((id) => plugin.incidents.find((d) => d.id === id)?.severity !== 'info');
  const quiet = watching ? '[&:not(:focus-within)]:hidden' : '';
  const tuning = !currentStep || ['adjust', 'measure', 'record'].includes(currentStep.action);
  /** Còn thông số học sinh được đổi ở bước này → bảng gọn có lối tắt tới thanh trượt */
  const adjustable = !!currentStep && tuning && plugin.params.some((p) => matchShowIf(p.showIf, params) && !currentStep.lockParams?.includes(p.key));
  const measured = plugin.steps.some((x) => x.action === 'measure' && completed.includes(x.id));
  const peekPretest = position === 0 && !preSubmitted && plugin.preQuiz.length > 0;
  // Bảng gọn đang giấu thứ mà hướng dẫn cần chỉ (thanh trượt, ô kết quả…) → làm sáng nút mở bảng đầy đủ
  const peekHides = peek && !!guideTarget && ((guideTarget.startsWith('param:') && action.kind !== 'adjust') || ['ui:result', 'ui:conclusion', 'ui:report'].includes(guideTarget));
  const conceptual = ['molecule', 'cell', 'membrane', 'signal'].includes(plugin.sceneTemplate);
  // Bảng gọn thấp: chữ phía trên nút dài ra (lí do chưa ghi được, gợi ý) thì cuộn vừa đủ để nút chính không bị khuất.
  // Theo cả cỡ bảng vì thẻ hướng dẫn phía trên khung 3D có thể cao lên sau đó.
  const primaryRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const body = bodyRef.current;
    if (!peek || !body) return;
    const reveal = (): void => {
      const button = primaryRef.current;
      if (!button) return;
      const over = button.getBoundingClientRect().bottom + 8 - body.getBoundingClientRect().bottom;
      if (over > 0) body.scrollTop += over;
    };
    reveal();
    if (typeof ResizeObserver === 'undefined') return;
    const watcher = new ResizeObserver(reveal);
    watcher.observe(body);
    return () => watcher.disconnect();
  }, [peek, tab, action.label, hint, pendingIssue, pendingReady, currentStep?.id]);

  // Chế độ Tự do thí nghiệm trên mobile (< lg): Tủ dụng cụ chuyển thành bottom sheet trượt mượt từ dưới lên để không che bàn 3D
  if (sandboxOn && isSmall) {
    return (
      <>
        <button
          type="button"
          className="btn-primary no-print fixed bottom-[calc(max(0.5rem,env(safe-area-inset-bottom))+3.75rem)] right-[max(0.5rem,env(safe-area-inset-right))] z-30 min-h-[44px] min-w-[44px] rounded-full px-3.5 shadow-xl"
          onClick={() => st().setSandboxSheetOpen(true)}
          aria-label="Mở Tủ dụng cụ"
          aria-expanded={sandboxSheetOpen}
          data-tour="hud"
        >
          <Boxes size={18} aria-hidden="true" />
          <span>Tủ dụng cụ</span>
          {sandboxCount > 0 && (
            <span className="rounded-full bg-slate-950/70 px-1.5 py-0.5 text-[11px] font-bold leading-none">
              {sandboxCount}
            </span>
          )}
        </button>
        <div
          className={`no-print fixed inset-0 z-40 transition-[opacity,visibility] duration-200 ${sandboxSheetOpen ? 'pointer-events-auto visible opacity-100' : 'pointer-events-none invisible opacity-0'}`}
          aria-hidden={!sandboxSheetOpen}
        >
          <div className="absolute inset-0 bg-black/50" onClick={() => st().setSandboxSheetOpen(false)} />
          <aside
            className={`panel absolute inset-x-0 bottom-0 flex h-[78vh] h-[78dvh] landscape:h-[88dvh] flex-col rounded-b-none rounded-t-2xl border-t border-slate-700 bg-slate-900 shadow-2xl transition-transform duration-300 ease-out ${sandboxSheetOpen ? 'translate-y-0' : 'translate-y-full'}`}
            data-tour="hud"
            aria-label="Tủ dụng cụ thí nghiệm tự do"
          >
            <div className="flex justify-center pt-2" aria-hidden="true">
              <span className="h-1 w-10 rounded-full bg-slate-600" />
            </div>
            <SandboxPanel onCloseSheet={() => st().setSandboxSheetOpen(false)} />
          </aside>
        </div>
      </>
    );
  }

  // Bảng thu gọn: chỉ còn một dải hẹp với nút mở lại và nút chính của bước → cảnh 3D chiếm gần hết màn hình
  if (hudCollapsed && !sandboxOn) {
    return (
      <aside className="panel no-print m-1 flex items-center lg:m-0 lg:rounded-none gap-1.5 p-1.5 landscape:w-auto landscape:flex-col lg:w-auto lg:flex-col" data-tour="hud" aria-label="Bảng điều khiển thí nghiệm (đang thu gọn)">
        <button className="btn min-h-[44px] px-2.5" data-guide="hud-open" onClick={() => st().setHudCollapsed(false)} aria-label="Mở bảng điều khiển" title="Mở bảng điều khiển">
          <PanelRightOpen size={18} />
        </button>
        <span className="truncate text-xs text-slate-300 landscape:hidden lg:hidden" {...lessonMark(plugin, currentStep?.title)}>{currentStep ? currentStep.title : 'Tính và ghi kết quả'}</span>
      </aside>
    );
  }

  return (
    <aside ref={asideRef} className={`panel no-print m-1 flex min-h-0 ${watching ? 'flex-row items-center' : 'flex-col'} ${phone && expanded ? 'overflow-y-auto' : ''} landscape:w-[320px] lg:m-0 lg:w-[380px] lg:max-w-[40vw] lg:rounded-none xl:w-[420px] xl:landscape:w-[420px] ${phone && expanded ? 'portrait:max-h-[70dvh]' : 'portrait:max-h-[54vh] portrait:max-h-[54dvh]'}`} data-expanded={phone && expanded} data-watching={watching || undefined} data-tour="hud" aria-label="Bảng điều khiển thí nghiệm">
      {sandboxOn ? (
        <SandboxPanel />
      ) : !lessonPicked ? (
        <div className="flex flex-1 flex-col justify-center gap-3 p-4">
          <h2 className="text-base font-semibold">Em chưa chọn bài</h2>
          <p className="text-sm text-slate-400">Chọn một bài thực hành để bắt đầu.</p>
          <button className="btn-primary min-h-[48px]" onClick={() => st().openLessons(subject)}>
            <ListChecks size={18} /> Chọn bài
          </button>
        </div>
      ) : (
      <>
      <div className={`flex gap-1.5 ${watching ? 'order-2 shrink-0 py-1.5 pr-1.5' : 'px-2 pt-2'} ${phone && expanded ? 'sticky top-0 z-10 bg-slate-900 pb-1.5' : ''}`}>
          <button className={`btn min-h-[44px] min-w-0 flex-1 justify-between text-left max-sm:px-2 ${quiet}`} onClick={() => st().openLessons(subject)} aria-label={`Đổi bài. Đang mở: ${plugin.shortTitle}`} style={{ borderLeft: `4px solid ${SUBJECT_COLORS[subject]}` }}>
            {/* Điện thoại: tên bài được 2 dòng, nhãn "Mở rộng" xuống dòng dưới, chữ "Đổi bài" thay bằng biểu tượng; bảng đầy đủ có thêm 2 nút nên bỏ nhãn để nhường chỗ (vẫn ở aria-label) */}
            <span className="flex min-w-0 items-center gap-1.5 max-sm:flex-col max-sm:items-start max-sm:gap-0"><span className={phone && expanded ? 'line-clamp-2 text-xs font-semibold leading-tight' : 'font-semibold max-sm:line-clamp-2 max-sm:leading-tight sm:truncate'} data-testid="hud-lesson-title" {...lessonMark(plugin, plugin.shortTitle)}>{plugin.shortTitle}</span>{!(phone && expanded) && <ExtensionBadge plugin={plugin} />}</span>
            {!(phone && expanded) && <span className="hidden shrink-0 text-xs text-lab-400 sm:inline">Đổi bài</span>}
            {!(phone && expanded) && <ChevronsUpDown size={15} className="shrink-0 text-lab-400 sm:hidden" aria-hidden="true" />}
          </button>
          {hasNotes && !peek && (
            <button className="btn min-h-[44px] min-w-[44px] shrink-0 px-2.5 sm:hidden" onClick={() => setNotesOpen(true)} aria-label="Chú thích dụng cụ" title="Chú thích dụng cụ" aria-haspopup="dialog" data-testid="equipment-notes-button-icon">
              <BookOpen size={17} aria-hidden="true" />
            </button>
          )}
          {!peek && <GuidedModeToggle compact className="sm:hidden" />}
          {phone && (
            <button className="btn min-h-[44px] min-w-[44px] shrink-0 px-2.5" onClick={() => (expanded ? (setTabOnly('steps'), setExpanded(false)) : setExpanded(true))} aria-expanded={expanded} aria-label={expanded ? 'Hạ bảng bài học xuống' : 'Mở đầy đủ bảng bài học'} title={expanded ? 'Hạ bảng bài học xuống' : 'Mở đầy đủ bảng bài học'} data-guide={peekHides ? 'hud-open' : undefined}>
              {expanded ? <ChevronDown size={18} aria-hidden="true" /> : <ChevronUp size={18} aria-hidden="true" />}
            </button>
          )}
          <button className={`btn min-h-[44px] px-2 ${quiet}`} onClick={() => st().setHudCollapsed(true)} aria-label="Thu gọn bảng điều khiển" title="Thu gọn bảng để xem cảnh 3D rộng hơn">
            <PanelRightClose size={17} />
          </button>
      </div>
      {!peek && (
      <div className="space-y-1.5 border-b border-slate-700 p-2 pt-1.5">
        <div className="hidden gap-1.5 sm:flex">
          <GuidedModeToggle className="flex-1" />
        {hasNotes && (
          <button className="btn flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1.5 border-lab-500 px-1.5 text-xs font-semibold" onClick={() => setNotesOpen(true)} aria-label="Chú thích dụng cụ" title="Chú thích dụng cụ: chức năng, tác dụng, lưu ý của dụng cụ và đồ bảo hộ" aria-haspopup="dialog" data-testid="equipment-notes-button">
            <BookOpen size={16} className="shrink-0" aria-hidden="true" /> Chú thích dụng cụ
          </button>
        )}
        </div>
        <div className="grid grid-cols-3 gap-1" role="tablist" aria-label="Mục bảng điều khiển" onKeyDown={onTabKey}>
          {(
            [
              ['steps', 'Làm thí nghiệm', ClipboardCheck],
              ['data', `Bảng số liệu (${trials.length})`, FileText],
              ['result', 'Kết quả', CheckCircle2]
            ] as const
          ).map(([k, label, Icon]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} tabIndex={tab === k ? 0 : -1} data-guide={tab === k ? undefined : `tab-${k}`} className={`btn min-h-[40px] px-1 text-xs ${tab === k ? 'border-lab-400 bg-slate-700' : 'border-transparent'}`} onClick={() => setTab(k)}>
              <Icon size={14} className="max-sm:hidden" /> {label}
            </button>
          ))}
        </div>
        <ProcessStepper
          key={plugin.id}
          validTrials={valid.length}
          onPretest={() => {
            setTab('steps');
            setQuizOpen(true);
          }}
          onPreSkipped={() => setQuizOpen(false)}
          onPpe={flashPpe}
          onTab={setTab}
        />
      </div>
      )}

      <div ref={bodyRef} key={`${plugin.id}-${tab}`} className={phone && expanded ? 'shrink-0 space-y-2.5 p-2' : `min-h-0 flex-1 overflow-y-auto ${watching ? 'min-w-0 p-1.5' : `p-2 ${peek ? 'space-y-1.5' : 'space-y-2.5'}`}`}>
        <ResumeCard />
        {/* Bước 1 bài kiểm tra đầu giờ: hộp thoại GIỮA màn hình (portal ra body để không bị khung panel cắt) — học sinh thấy ngay khi vào bài */}
        {quizOpen &&
          !blockedByOverlay &&
          createPortal(
            <ModalShell center title={`Bước 1/5 · Kiểm tra đầu giờ — ${plugin.title}`} icon={<ClipboardCheck size={18} className="text-lab-400" />} onClose={() => setQuizOpen(false)}>
              <QuizPanel phase="pre" questions={plugin.preQuiz} onDone={() => setQuizOpen(false)} />
            </ModalShell>,
            document.body
          )}
        {notesOpen && createPortal(<EquipmentNotesDialog onClose={() => setNotesOpen(false)} />, document.body)}
        {tab === 'steps' ? (
          <>

            {/* Bảng gọn: lối tắt tới bài đầu giờ (nút gốc nằm trong thanh quy trình ở bảng đầy đủ) */}
            {peek && peekPretest && (
              <button type="button" className={`btn min-h-[44px] w-full ${quiet}`} data-guide="pretest" onClick={() => setQuizOpen(true)}>
                <ClipboardCheck size={16} aria-hidden="true" /> Làm bài kiểm tra đầu giờ
              </button>
            )}
            {/* Bước hiện tại: một thẻ, một nút chính */}
            <section className={watching ? '' : `rounded-xl border-2 border-lab-500 bg-lab-900/40 ${peek ? 'px-2.5 py-2' : 'p-3'}`} aria-label="Bước hiện tại">
              {/* Không đánh số thao tác: "Bước n/5" (thẻ hướng dẫn / thanh quy trình) là bộ đếm duy nhất */}
              {(!peek || !guided) && (
                <p className={`flex items-center gap-2 text-xs font-bold text-lab-400 ${quiet}`}>
                  {peek && position >= 0 && <span className="rounded-full bg-lab-700 px-2 py-0.5 text-white">{`Bước ${position + 1}/5`}</span>}
                  <span>{!currentStep ? 'Đã làm xong phần trên bàn' : position >= 0 && position < SIMULATE_INDEX ? 'Thao tác sắp tới trên bàn' : 'Thao tác trên bàn'}</span>
                </p>
              )}
              <h2 className={watching ? 'sr-only' : peek ? 'truncate text-sm font-bold' : 'mt-1 text-base font-bold leading-snug'} {...lessonMark(plugin, currentStep?.title)}>{currentStep ? currentStep.title : 'Tính và ghi kết quả'}</h2>
              <p className={watching ? 'sr-only' : peek ? (guided ? 'hidden' : 'line-clamp-2 text-xs text-slate-300') : 'mt-0.5 text-sm text-slate-200'} {...lessonMark(plugin, currentStep?.instruction)}>{currentStep ? currentStep.instruction : 'Mở thẻ Kết quả, ghi con số em tính được và vài câu nhận xét.'}</p>
              {missingPpe.length > 0 && (
                <button type="button" className="mt-1.5 flex w-full items-center gap-1.5 rounded bg-amber-900/50 p-1.5 text-left text-sm text-amber-100 hover:bg-amber-900/70" role="status" onClick={pointToPpe}>
                  <ShieldAlert size={16} className="shrink-0" aria-hidden="true" />
                  <span className="flex-1">
                    Bảo hộ {plugin.ppeRequired.length - missingPpe.length}/{plugin.ppeRequired.length} — đeo đủ đồ bảo hộ ở thanh phía trên rồi mới làm nhé.
                  </span>
                  <span className="shrink-0 text-xs underline">Chỉ cho em</span>
                </button>
              )}
              {!peek && tuning && currentStep?.action === 'adjust' && (
                <div ref={paramsRef} className="mt-2 scroll-mt-16 space-y-2">
                  {plugin.tools?.includes('mc964') && <Mc964Console />}
                  <ParamControls />
                </div>
              )}
              {!session && <p className="mt-1.5 rounded bg-sky-900/40 p-1.5 text-sm text-sky-100">Ghi tên, mã học sinh và lớp của em trước đã nhé.</p>}
              {pending && session && !pendingReady && <p className={watching ? 'sr-only' : 'mt-1.5 animate-pulse rounded bg-slate-800 p-1.5 text-sm text-slate-200'} role="status"><Timer size={14} className="mr-1 inline align-[-2px]" aria-hidden="true" />Đang đo – nhìn vật chuyển động và đồng hồ trong khung 3D…</p>}
              {pending && session && pendingReady && (
                <p className="mt-1.5 rounded bg-slate-800 p-1.5 font-mono text-sm text-amber-200" role="status">
                  Số đo vừa có: {Object.entries(pending.values).map(([k, v]) => { const m = plugin.measurements.find((x) => x.key === k); return `${m?.label ?? k} = ${m?.valueLabels?.[String(v)] ?? fmtVi(v, m?.decimals ?? 3)}${m?.unit ? ` ${m.unit}` : ''}`; }).join('; ')}
                </p>
              )}
              {/* Vì sao số đo chưa ghi được và cách sửa: đứng trước mọi nút */}
              {pending && session && pendingReady && pendingIssue && (
                <p className="mt-1.5 rounded border border-amber-500/70 bg-amber-900/40 p-1.5 text-sm text-amber-100" role="alert">
                  <TriangleAlert size={14} className="mr-1 inline shrink-0 align-[-2px]" aria-hidden="true" />{pendingIssue}
                </p>
              )}
              {/* Bảng gọn: thanh trượt nằm trong bảng đầy đủ */}
              {peek && !!session && !submitted && !ppeBlocked && adjustable && (!pending || (pendingReady && !!pendingIssue)) && action.kind !== 'adjust' && (
                <button type="button" className="btn mt-1.5 min-h-[44px] w-full" data-guide={peekHides ? 'hud-open' : undefined} onClick={() => openParams()}>
                  <SlidersHorizontal size={16} aria-hidden="true" /> Mở thanh trượt để chỉnh
                </button>
              )}
              {/* Bảng gọn, còn thiếu bảo hộ: dòng nhắc phía trên đã là nút bấm → bớt nút khóa cho cảnh 3D thêm chỗ */}
              {!(peek && ppeBlocked) && hint && <p className={watching ? 'sr-only' : 'mt-1.5 text-sm text-warn'} role="status">{hint}</p>}
              {!(peek && ppeBlocked) && (
              <button
                ref={primaryRef}
                className={`btn-primary w-full text-base ${watching ? 'min-h-[44px]' : peek ? 'mt-1.5 min-h-[46px]' : 'mt-2.5 min-h-[50px]'} ${ppeBlocked ? 'cursor-not-allowed opacity-40' : ''} ${primaryWaiting ? 'cursor-wait opacity-60' : ''}`}
                data-guide="primary"
                onClick={ppeBlocked ? pointToPpe : primaryWaiting ? undefined : primary.run}
                aria-disabled={ppeBlocked || primaryWaiting}
                aria-busy={primaryBusy}
                title={ppeBlocked ? 'Cần đeo đủ đồ bảo hộ trước' : undefined}
              >
                {primaryBusy ? <Loader2 size={19} className="animate-spin" aria-hidden="true" /> : <PrimaryIcon size={19} />} {primaryBusy ? 'Đang đo…' : primary.label}
              </button>
              )}
              {pending && session && pendingReady && !pendingIssue && !peek && <LiveChart pending={pending} />}
              {pending && session && (
                <button className={`btn-ghost mt-1 w-full text-xs ${quiet}`} onClick={() => st().discardPending()} title="Lần đo bất thường — không ghi vào bảng">
                  Bỏ lần này (đo lỗi)
                </button>
              )}
              {!pending && session && measured && !submitted && (action.kind === 'result' || (action.kind === 'step' && currentStep?.action === 'record')) && (
                <button className={`btn mt-1.5 w-full ${measureBusy ? 'cursor-wait opacity-60' : ''}`} onClick={doMeasure} disabled={measureBusy} aria-busy={measureBusy}>
                  {measureBusy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Ruler size={16} />} {measureBusy ? 'Đang đo…' : 'Đo thêm lần nữa'}
                </button>
              )}
              {!peek && !pending && session && !submitted && !manualOnly && currentStep && ['measure', 'record'].includes(currentStep.action) && missingPpe.length === 0 && (
                <div className="mt-1.5 grid grid-cols-2 gap-1">
                  {[3, 5].map((n) => (
                    <button key={n} className={`btn text-xs ${measureBusy ? 'cursor-wait opacity-60' : ''}`} disabled={measureBusy} aria-busy={measureBusy} onClick={() => doAuto(n)} title={`Đo và ghi tự động ${n} lần liên tiếp với thông số đang chọn`}>
                      <Repeat size={14} /> Đo lặp ×{n}
                    </button>
                  ))}
                </div>
              )}
            </section>

            {!peek && (
            <>
            {/* Thanh trượt đứng TRƯỚC chú thích dụng cụ: trên điện thoại danh sách chú thích rất dài */}
            {tuning && currentStep?.action !== 'adjust' && (
              <section className="space-y-2 rounded-lg border border-slate-700 p-2" aria-label="Thông số">
                {plugin.tools?.includes('mc964') && <Mc964Console />}
                <div ref={paramsRef} className="scroll-mt-16 space-y-2">
                  <ParamControls />
                </div>
                {phone && currentStep && !ppeBlocked && !submitted && !!session && action.kind !== 'adjust' && (
                  <button type="button" className="btn-primary min-h-[46px] w-full" onClick={primary.run} disabled={primaryBusy || (!!pending && !pendingReady)} aria-busy={primaryBusy}>
                    <PrimaryIcon size={18} aria-hidden="true" /> {primary.label}
                  </button>
                )}
                <PrincipleBox />
              </section>
            )}
            <EquipmentNotesPanel key={plugin.id} />

            <More title="Vì sao lại thế? (công thức, giải thích)" open={conceptual}>
              <InsightPanel />
              <div className="space-y-1 text-sm text-slate-300">
                <p className="font-semibold text-slate-100" {...lessonMark(plugin, plugin.title)}>{plugin.title}</p>
                <p className="text-xs text-slate-400" {...lessonMark(plugin, plugin.sgkRef)}>{plugin.sgkRef}</p>
                <ul className="list-disc pl-4">
                  {plugin.objectives.map((o) => (
                    <li key={o} {...lessonMark(plugin, o)}>{o}</li>
                  ))}
                </ul>
                <p {...lessonMark(plugin, plugin.theory)}>{plugin.theory}</p>
                {plugin.equation && <p className="rounded bg-slate-950 p-1 text-center font-sans text-base text-amber-200" {...lessonMark(plugin, plugin.equation)}>{plugin.equation}</p>}
                <p className="rounded border border-slate-700 p-1.5 text-xs text-slate-400">
                  <b>Lưu ý về mô phỏng:</b> {MODEL_NOTE[plugin.subject]}
                </p>
              </div>
            </More>
            {plugin.tools?.includes('oxidation') && (
              <More title="Tính số oxi hóa">
                <OxidationTool />
              </More>
            )}
            <More title="Các thao tác trên bàn thí nghiệm">
              <ul className="space-y-1">
                {plugin.steps.map((s, i) => {
                  const done = completed.includes(s.id);
                  return (
                    <li key={s.id} className="flex gap-2 text-sm">
                      {done ? <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-ok" /> : <Circle size={17} className={`mt-0.5 shrink-0 ${i === stepIdx ? 'text-lab-400' : 'text-slate-600'}`} />}
                      <span className={done ? 'text-slate-400' : i === stepIdx ? 'font-semibold' : ''} {...lessonMark(plugin, s.title)}>
                        {s.title}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </More>
            <More title="Thêm lựa chọn">
              <div className="grid gap-1.5">
                {!tuning && (
                  <div className="space-y-2">
                    <PrincipleBox />
                    <ParamControls />
                  </div>
                )}
                {plugin.meniscusSkill && (
                  <button className="btn" onClick={() => st().openModal('meniscus')}>
                    <Camera size={15} /> Luyện đọc mặt khum
                  </button>
                )}
                <button className="btn" onClick={() => st().resetCamera()}>
                  <Eye size={15} /> Về góc nhìn ban đầu
                </button>
                <button className="btn" onClick={doReset}>
                  <RotateCcw size={15} /> Làm lại từ đầu
                </button>
                <p className="text-xs text-slate-400">{savedAt ? `Đã tự lưu lúc ${new Date(savedAt).toLocaleTimeString('vi-VN')}` : 'Bài được tự lưu, không lo mất.'}</p>
              </div>
            </More>
            </>
            )}
          </>
        ) : tab === 'data' ? (
          trials.length === 0 ? (
            <div className="space-y-2 text-sm text-slate-300">
              <p className="text-center">Bảng còn trống. Đo xong, bấm “Ghi vào bảng” là số liệu hiện ở đây.</p>
              <TrialTable plugin={plugin} trials={trials} example={params} />
              <button className="btn-primary min-h-[46px] w-full" onClick={() => setTab('steps')}>
                Đi tới thí nghiệm
              </button>
              <ManualRowForm />
            </div>
          ) : (
            <>
              <p className={`text-sm font-semibold ${need > 0 ? 'text-warn' : 'text-ok'}`}>{plugin.validity || trials.length > valid.length ? `${valid.length}/${plugin.minTrials} lần đo hợp lệ${trials.length > valid.length ? ` (loại ${trials.length - valid.length} lần)` : ''}${need > 0 ? ` – cần thêm ${need} lần.` : ' – đủ.'}` : need > 0 ? `Đã có ${trials.length} lần đo, cần thêm ${need} lần nữa.` : `Đủ rồi: ${trials.length} lần đo.`}</p>
              {varyMessage && <p className="text-sm text-warn">{varyMessage}</p>}
              <TrialTable plugin={plugin} trials={trials} onDelete={(i) => st().deleteTrial(i)} onFlag={(i) => st().toggleTrialFlag(i)} />
              <ManualRowForm />
              <ChartGrid plugin={plugin} trials={trials} limit={1} />
              <SummaryPanel wrap={(body) => <More title="Cách tính chi tiết (công thức, sai số)">{body}</More>} />
              <More title="Biểu đồ khác">
                <ChartGrid plugin={plugin} trials={trials} skip={1} empty="Bài này chỉ có một biểu đồ." />
              </More>
              <More title="Trung bình và sai số">
                <div className="space-y-1 text-sm">
                  {stats
                    .filter((x) => x.n > 0 && !x.m.valueLabels)
                    .map(({ m, mean: mu, err, n }) => (
                      <div key={m.key}>
                        <LessonText plugin={plugin} text={m.label} />: trung bình <b className="font-mono">{fmtVi(mu, m.decimals + 1)}</b> {m.unit}, sai số <span className="font-mono">{fmtVi(err, m.decimals + 1)}</span> ({n} lần)
                      </div>
                    ))}
                  <p className="text-xs text-slate-400">Chỉ tính các lần đo hợp lệ (bỏ qua lần bị loại).</p>
                </div>
              </More>
              <button className="btn min-h-[44px] w-full" onClick={() => st().openModal('worksheet')}>
                <Printer size={16} /> In hoặc lưu phiếu
              </button>
            </>
          )
        ) : (
          <>
            <div>
              <label className="mb-1 block text-sm font-semibold" htmlFor="student-value">
                <LessonText plugin={plugin} text={plugin.result.label} />
                {plugin.result.unit ? ` (${plugin.result.unit})` : ''}
              </label>
              <input id="student-value" data-guide="result" className="input min-h-[46px] font-mono text-base" inputMode={numberInputMode(plugin.solverId, 'result')} value={studentValue} onChange={(e) => st().setStudentValue(e.target.value)} placeholder="Nhập số em tính được" disabled={submitted} />
              {submitted ? (
                <p className="mt-1 text-sm text-slate-400"><Lightbulb size={13} className="mr-1 inline align-[-2px] text-amber-400" aria-hidden="true" />Cách tính: <LessonText plugin={plugin} text={plugin.result.hint} /></p>
              ) : (
                !plugin.validity?.hideHintUntilSubmit && (
                  <details className="mt-1 text-sm text-slate-400">
                    <summary className="cursor-pointer">Bí quá? Xem gợi ý cách tính</summary>
                    <p className="mt-0.5"><Lightbulb size={13} className="mr-1 inline align-[-2px] text-amber-400" aria-hidden="true" /><LessonText plugin={plugin} text={plugin.result.hint} /></p>
                  </details>
                )
              )}
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold" htmlFor="conclusion">
                Em rút ra được gì?
              </label>
              <textarea id="conclusion" data-guide="conclusion" className="input min-h-[90px]" value={conclusion} onChange={(e) => st().setConclusion(e.target.value)} placeholder={plugin.conclusionPrompt} disabled={submitted} aria-describedby="conclusion-help" />
              {!submitted && (
                <div id="conclusion-help" className="mt-1 space-y-1 text-xs text-slate-300">
                  <p className={conc.status === 'ok' ? 'text-ok' : 'text-warn'} data-testid="conclusion-count">
                    {conc.count}/{FULL_CONCLUSION_CHARS} kí tự{conc.status === 'ok' ? ' – đủ dài' : ' – viết thêm để không bị trừ điểm'}
                  </p>
                  {conclusion.trim() !== '' && <p {...lessonMark(plugin, plugin.conclusionPrompt)}>{plugin.conclusionPrompt}</p>}
                  {/* Không dịch các từ khóa: bộ chấm so khớp đúng các từ này (hoặc cách nói tiếng Anh trong KEYWORD_EN) */}
                  {plugin.conclusionKeywords.length > 0 && (
                    <p>
                      Các ý cần nhắc tới: <b data-no-i18n>{plugin.conclusionKeywords.join(', ')}</b>
                    </p>
                  )}
                </div>
              )}
            </div>
            {!submitted && (
              <div className="space-y-1 text-sm" role="status">
                <p className={`font-semibold ${valid.length < plugin.minTrials ? 'text-warn' : 'text-ok'}`}>
                  {valid.length}/{plugin.minTrials} lần đo hợp lệ{valid.length >= plugin.minTrials && <Check size={15} className="ml-1 inline align-[-2px]" aria-label="đủ" />}
                </p>
                {check.blockers.length > 0 && (
                  <ul className="list-disc rounded border border-amber-500/60 bg-amber-900/30 py-1 pl-6 pr-2 text-amber-100">
                    {check.blockers.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                )}
                {check.blockers.length === 0 && check.warnings.map((w) => (
                  <p key={w} className="text-xs text-amber-200"><TriangleAlert size={14} className="mr-1 inline shrink-0 align-[-2px]" aria-hidden="true" />{w}</p>
                ))}
              </div>
            )}
            {!submitted && postSubmitted && !submitBlocked && (
              <p className="rounded border border-amber-500/70 bg-amber-900/40 p-2 text-sm text-amber-100" role="status">
                <TriangleAlert size={14} className="mr-1 inline shrink-0 align-[-2px]" aria-hidden="true" />
                Em chưa nộp bài. Mở phiếu, chấm sao khảo sát rồi bấm “Xác nhận nộp bài”.
              </p>
            )}
            <button className="btn-primary min-h-[50px] w-full text-base" data-guide="report" onClick={() => st().openModal('report')} disabled={submitBlocked}>
              <FileText size={18} /> {submitted ? 'Xem phiếu báo cáo' : 'Nộp bài'}
            </button>
            {submitted && (
              <button type="button" className="btn min-h-[44px] w-full" onClick={doNewAttempt}>
                <RotateCcw size={16} aria-hidden="true" /> Làm lại bài này
              </button>
            )}
            {submitted && <ResultCompare />}
            <More title="Cần trợ giúp?">
              <div className="grid gap-1.5">
                <button className="btn" onClick={() => st().setToolsOpen(true)}>
                  <Calculator size={15} /> Máy tính và sổ tay
                </button>
                <button className="btn" onClick={() => st().setTutorOpen(true)}>
                  <Bot size={15} /> Hỏi trợ lý AI
                </button>
                <button className="btn" onClick={() => st().openModal('worksheet')}>
                  <Printer size={15} /> In hoặc lưu phiếu
                </button>
              </div>
            </More>
          </>
        )}
      </div>
      </>
      )}
    </aside>
  );
}
