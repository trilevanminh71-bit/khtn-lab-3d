/**
 * components/LabReportModal.tsx — Phiếu báo cáo thí nghiệm khổ A4:
 *  1) Câu hỏi sau thí nghiệm (Post-Quiz) → 2) Chấm điểm chi tiết từng tiêu chí + GIẢI THÍCH LÍ DO TRỪ ĐIỂM
 *  → 3) Khảo sát Likert 5 sao → 4) Nộp: lưu IndexedDB, xếp hàng đồng bộ LAN, sinh MÃ QR < 180 ký tự để GV quét offline.
 * Dải trên cùng luôn nói rõ ĐÃ NỘP hay CHƯA NỘP; chỉ báo "đã lưu" / "đã nhận" khi đọc lại được đúng bài đó.
 */
import { computeResult, validTrials } from '../utils/trialTable';
import { checkSubmission } from '../utils/submitCheck';
import { getActionLog } from '../utils/bugSnapshot';
import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { ArrowRight, CheckCircle2, CircleAlert, ListChecks, Printer, Send, ThumbsUp, TrendingUp, TriangleAlert, Wrench } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useLabStore, type LabState } from '../store/useLabStore';
import { gradeQuiz, gradeSubmission, rankOf } from '../engines/gradingEngine';
import { audit, db, flushSyncQueue, listSubmissionsOf, storeSubmission } from '../offline/db';
import { completedLessonIds } from '../utils/completedLessons';
import { nextLesson, resultAdvice } from '../utils/resultCard';
import { openLesson } from '../utils/openLesson';
import { encodeQrPayload } from '../utils/qrSyncCodec';
import { misconceptionsToMask, getMisconception } from '../data/misconceptionKB';
import { pluginIndexOf } from '../plugins/pluginRegistry';
import { currentApiUrl, fmtVi, parseViNumber } from '../services/appServices';
import { sheetHeading } from '../utils/lessonMeta';
import { ExtensionBadge } from './ExtensionBadge';
import { createGuard } from '../utils/debounceGuard';
import { soundEngine } from '../audio/soundEngine';
import { vibrate } from '../utils/haptics';
import { ModalShell } from './ModalShell';
import { StarRating } from './StarRating';
import { QuizPanel } from './LabHUD';
import { TrialTable } from './TrialTable';
import { ChartGrid } from './DataChart';
import { printElement } from '../utils/printSheet';
import { processInputOf, processReportLines } from '../utils/processSteps';
import { currentGuidedSnapshot } from '../store/useGuidedStore';
import { guidedReportLine } from '../utils/guidedSteps';
import { equipmentLinesFor } from '../data/equipmentNotes';
import type { SubmissionRecord, SurveyRecord } from '../types/lab';
import { LessonText } from '../i18n/LessonText';
import { authoredMark, lessonMark, nameMark, NO_I18N } from '../i18n/userText';

const LIKERT_QUESTIONS = [
  'Thí nghiệm 3D giúp em hiểu bài rõ hơn',
  'Giao diện dễ sử dụng trên thiết bị của em',
  'Em tự tin hơn khi làm thí nghiệm thật',
  'Trợ lý AI / gợi ý giúp ích cho em',
  'Em muốn tiếp tục học bằng KHTN-Lab 3D'
];

/** Chống bấm đúp: khóa trong lúc đang nộp; khoảng nghỉ ngắn để bấm lại ngay sau thông báo vẫn có tác dụng */
const submitGuard = createGuard(400);
/** Nút "Thử lưu lại": chỉ khóa trong lúc đang lưu */
const retryGuard = createGuard(0);
/** Bài vừa nộp: saved = đã ghi vào bộ nhớ máy; delivery = máy chủ lớp đã nhận / từ chối / còn chờ gửi */
interface Submitted {
  rec: SubmissionRecord;
  qrText: string;
  qrUrl: string;
  comment: string;
  /** Dấu nhận dạng phần bài làm lúc bấm nộp (workOf) */
  source: string;
  saved: boolean;
  delivery: 'waiting' | 'sent' | 'rejected';
  reasons?: string[];
}
/** Khóa = uid của lượt làm */
const submittedCache = new Map<string, Submitted>();

/** Mã của lượt làm đang mở */
const uidOf = (x: Pick<LabState, 'session' | 'plugin' | 'startedAt'>): string => `${x.session?.classCode ?? 'TUDO'}-${x.session?.studentCode ?? 'KHACH'}-${x.plugin.id}-${x.startedAt}`;

const surveyOf = (rec: SubmissionRecord, comment: string): Omit<SurveyRecord, 'id'> => ({ pluginId: rec.pluginId, studentCode: rec.studentCode, ratings: rec.likert, comment, createdAt: rec.createdAt });

/** Phần bài làm học sinh còn sửa được khi lần lưu hỏng */
const workOf = (x: Pick<LabState, 'trials' | 'studentValue' | 'conclusion'>): string => JSON.stringify([x.trials, x.studentValue, x.conclusion]);

/** Dải tình trạng nộp bài ở đầu phiếu (không in) */
function SubmitBanner({ done, missing, onSurvey, onRetry }: { done: Submitted | null; missing: number; onSurvey: () => void; onRetry: () => void }) {
  const box = 'mb-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-lg border-2 p-2.5 text-sm';
  if (!done)
    return (
      <div className={`${box} border-amber-500 bg-amber-50 text-amber-950`} role="status" data-testid="submit-banner">
        <TriangleAlert size={18} className="shrink-0" aria-hidden="true" />
        <p className="min-w-0 flex-1 basis-48">
          <b className="block">Em CHƯA nộp bài.</b>
          <span>{missing > 0 ? `Còn ${missing} câu khảo sát chưa chấm sao. Chấm xong, bấm "Xác nhận nộp bài" ở cuối phiếu.` : 'Xem lại phiếu rồi bấm "Xác nhận nộp bài" ở cuối phiếu.'}</span>
        </p>
        {missing > 0 && (
          <button type="button" className="btn min-h-[44px]" onClick={onSurvey}>
            Tới câu chưa chấm
          </button>
        )}
      </div>
    );
  if (!done.saved || done.delivery === 'rejected')
    return (
      <div className={`${box} border-red-600 bg-red-50 text-red-950`} role="alert" data-testid="submit-banner">
        <CircleAlert size={18} className="shrink-0" aria-hidden="true" />
        <p className="min-w-0 flex-1 basis-48">
          <b className="block">{done.saved ? 'Máy chủ lớp không nhận bài này.' : 'Chưa lưu được bài trên máy này.'}</b>
          <span>{done.saved ? `${(done.reasons ?? []).join(' ')} Bài vẫn được giữ trên máy; hãy báo thầy cô.` : 'Bộ nhớ trình duyệt bị chặn hoặc đã đầy. Đưa mã QR ở cuối phiếu cho thầy cô quét trước khi đóng trang.'}</span>
        </p>
        {!done.saved && (
          <button type="button" className="btn min-h-[44px]" onClick={onRetry}>
            Thử lưu lại
          </button>
        )}
      </div>
    );
  return (
    <div className={`${box} border-emerald-600 bg-emerald-50 text-emerald-950`} role="status" data-testid="submit-banner">
      <CheckCircle2 size={18} className="shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1 basis-48">
        <b className="block">Đã nộp bài.</b>
        <span>
          {done.rec.classCode === 'DEMO'
            ? 'Bài xem thử chỉ lưu trên máy này, không gửi lên máy chủ lớp.'
            : done.delivery === 'sent'
              ? 'Máy chủ lớp đã nhận bài.'
              : 'Bài đã lưu trên máy này và sẽ tự gửi khi kết nối được máy chủ lớp. Em cũng có thể đưa mã QR ở cuối phiếu cho thầy cô quét.'}
        </span>
      </p>
    </div>
  );
}

/** Thẻ kết quả ngay sau khi nộp (không in): điểm, một lời khen, việc nên sửa và lối đi tiếp */
function ResultCard({ rec }: { rec: SubmissionRecord }) {
  const plugins = useLabStore((s) => s.plugins);
  const session = useLabStore((s) => s.session);
  const [passed, setPassed] = useState<Set<string>>(() => new Set([rec.pluginId]));
  useEffect(() => {
    void listSubmissionsOf(session?.studentCode)
      .then((records) => setPassed(new Set([...completedLessonIds(records, session), rec.pluginId])))
      .catch(() => undefined);
  }, [session, rec.pluginId]);
  const advice = resultAdvice(rec.sheet?.criteria ?? [], plugins.find((p) => p.id === rec.pluginId)?.result.exact === true);
  const next = nextLesson(plugins, rec.pluginId, passed);
  const goNext = async (id: string): Promise<void> => {
    await openLesson(id);
    useLabStore.getState().closeModal();
  };
  return (
    <section className="mx-auto mb-3 max-w-[210mm] space-y-2 rounded-xl border-2 border-emerald-600 bg-white p-3 text-sm text-slate-900" aria-label="Kết quả của em" data-testid="result-card">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span>
          <b className="font-mono text-3xl">{rec.score}</b>/100
        </span>
        <b className="text-base">{rankOf(rec.score)}</b>
      </p>
      <p className="flex gap-2">
        <ThumbsUp size={16} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
        <span>
          <b>Em làm tốt:</b> <span>{advice.praise}</span>
        </span>
      </p>
      {advice.fixes.length > 0 && (
        <div className="flex gap-2">
          <Wrench size={16} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <b>Nên sửa:</b>
            <ul className="list-disc pl-4">
              {advice.fixes.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {next && (
          <button type="button" className="btn-primary min-h-[44px] max-w-full flex-1" onClick={() => void goNext(next.id)}>
            <span className="min-w-0 text-left">
              <span className="block">Bài tiếp theo</span>
              <span className="block truncate text-xs font-normal">
                <LessonText plugin={next} text={next.shortTitle} />
              </span>
            </span>
            <ArrowRight size={16} className="shrink-0" aria-hidden="true" />
          </button>
        )}
        <button type="button" className="btn min-h-[44px]" onClick={() => useLabStore.getState().openLessons(plugins.find((p) => p.id === rec.pluginId)?.subject ?? useLabStore.getState().subject)}>
          <ListChecks size={16} /> Chọn bài khác
        </button>
      </div>
    </section>
  );
}

export default function LabReportModal() {
  // Chỉ theo dõi những gì in trên phiếu (kho còn chứa camera, hiệu năng, thông báo… đổi liên tục)
  const s = useLabStore(
    useShallow((x) => ({
      plugin: x.plugin, plugins: x.plugins, session: x.session, sandboxOn: x.sandboxOn, startedAt: x.startedAt, submitted: x.submitted,
      trials: x.trials, params: x.params, hidden: x.hidden, seed: x.seed, studentValue: x.studentValue, conclusion: x.conclusion,
      completedSteps: x.completedSteps, processSkipped: x.processSkipped, processMarked: x.processMarked, ppe: x.ppe, incidentCount: x.incidentCount, meniscusErrorMl: x.meniscusErrorMl,
      preAnswers: x.preAnswers, postAnswers: x.postAnswers, preSubmitted: x.preSubmitted, postSubmitted: x.postSubmitted, schoolName: x.settings.schoolName
    }))
  );
  const st = useLabStore.getState;
  const uid = uidOf(s);
  const cached = submittedCache.get(uid);
  // Lần lưu hỏng mà sau đó em đã sửa bài → bỏ bản cũ, phiếu và mã QR phải lấy số liệu mới
  const [done, setDone] = useState<Submitted | null>(cached && (cached.saved || cached.source === workOf(s)) ? cached : null);
  // Mở lại phiếu: hiện đúng số sao và góp ý em đã chấm
  const [likert, setLikert] = useState<number[]>(cached?.rec.likert ?? [0, 0, 0, 0, 0]);
  const [comment, setComment] = useState(cached?.comment ?? '');
  /** Chỉ bài đã ghi được vào máy mới là đã nộp */
  const saved = !!done?.saved;
  const failed = !!done && (!done.saved || done.delivery === 'rejected');
  const bannerRef = useRef<HTMLDivElement>(null);
  const showBanner = (block: ScrollLogicalPosition = 'center'): void => bannerRef.current?.scrollIntoView({ block });
  useEffect(() => {
    // Nút nộp ở cuối phiếu, dải báo và thẻ kết quả ở đầu phiếu → đưa vào tầm mắt
    if (failed) showBanner();
    else if (saved) showBanner('start');
  }, [failed, saved]);
  const close = (): void => st().closeModal();
  const sheetRef = useRef<HTMLDivElement>(null);

  /** Đọc lại bài trong bộ nhớ máy: máy chủ lớp đã nhận hay từ chối */
  const refreshDelivery = async (d: Submitted): Promise<void> => {
    const row = await db.submissions.where('uid').equals(d.rec.uid).first().catch(() => undefined);
    const reasons = row?.serverRejected;
    const next: Submitted = { ...d, delivery: reasons?.length ? 'rejected' : row?.synced ? 'sent' : 'waiting', reasons };
    submittedCache.set(d.rec.uid, next);
    setDone(next);
  };
  useEffect(() => {
    // Phiếu mở lại sau khi hàng đợi có thể đã được gửi ngầm
    if (done && saved) void refreshDelivery(done);
  }, []);

  const computed = useMemo(() => {
    // Công thức bài lỗi → NaN: phiếu vẫn mở được, đáp án hiện "không tính được" thay vì làm sập ứng dụng
    const { truth: trueValue, estimate: dataEstimate } = computeResult(s.plugin, s.trials, st().solveContext());
    const studentValue = parseViNumber(s.studentValue);
    const report = gradeSubmission(
      { plugin: s.plugin, trials: validTrials(s.plugin, s.trials), studentValue, trueValue, completedSteps: s.completedSteps, ppe: s.ppe, incidentCount: s.incidentCount, ppeGateSkipped: s.processSkipped.includes('ppe'), conclusion: s.conclusion, meniscusErrorMl: s.meniscusErrorMl },
      dataEstimate
    );
    const pre = gradeQuiz(s.plugin.preQuiz, s.preAnswers);
    const post = gradeQuiz(s.plugin.postQuiz, s.postAnswers);
    return { report, pre, post, dataEstimate };
  }, [s.plugin, s.trials, s.studentValue, s.completedSteps, s.ppe, s.incidentCount, s.conclusion, s.meniscusErrorMl, s.preAnswers, s.postAnswers, s.processSkipped, s.params, s.hidden, s.seed, st]);

  useEffect(() => {
    if (done) return;
    if (s.postSubmitted) soundEngine.play(computed.report.total >= 50 ? 'success' : 'error');
  }, [s.postSubmitted, computed.report.total, done]);

  if (!s.postSubmitted && s.plugin.postQuiz.length > 0) {
    return (
      <ModalShell key="post-quiz" title="Câu hỏi sau thí nghiệm" onClose={close}>
        <QuizPanel phase="post" questions={s.plugin.postQuiz} onDone={() => undefined} />
      </ModalShell>
    );
  }

  const { report, pre, post } = computed;
  const session = s.session;
  const check = checkSubmission({ plugin: s.plugin, trials: s.trials, studentValue: s.studentValue, conclusion: s.conclusion, startedAt: s.startedAt, preAnswers: s.preAnswers, ctx: st().solveContext(), sandbox: s.sandboxOn });
  const preSkipped = s.plugin.preQuiz.length > 0 && s.preAnswers.every((a) => a < 0);
  const postSkipped = s.plugin.postQuiz.length > 0 && s.postSubmitted && s.postAnswers.every((a) => a < 0);
  // Trạng thái quy trình 5 bước in trung thực trên phiếu (Hoàn thành / Đã bỏ qua / điểm bài kiểm tra đầu giờ, bài kiểm tra cuối giờ)
  const processLines = processReportLines(processInputOf(s), { pre, post, postSkipped, validTrials: check.validCount });
  const guided = currentGuidedSnapshot();
  // Câu trắc nghiệm sau thí nghiệm làm sai: in kèm đáp án đúng và lời giải thích để học sinh tự sửa
  const wrongPost = s.plugin.postQuiz.map((q, i) => ({ q, chosen: s.postAnswers[i] ?? -1 })).filter((x) => x.chosen !== x.q.correctIndex);

  const submit = (): void => {
    if (check.blockers.length) {
      st().toast('warning', check.blockers[0]);
      return;
    }
    void submitGuard.run(async () => {
      const rec: SubmissionRecord = {
        uid,
        pluginId: s.plugin.id,
        studentName: session?.studentName ?? 'Khách',
        studentCode: session?.studentCode ?? 'KHACH',
        classCode: session?.classCode ?? 'TUDO',
        score: report.total,
        preScore: pre.score,
        preMax: pre.max,
        postScore: post.score,
        postMax: post.max,
        resultValue: report.studentValue,
        trueValue: report.trueValue,
        relErrorPercent: Math.min(999, Math.round(report.relativeErrorPercent * 10) / 10),
        misconceptions: post.misconceptions,
        likert,
        durationSec: Math.round((Date.now() - s.startedAt) / 1000),
        createdAt: Date.now(),
        synced: false,
        source: 'local',
        validTrials: check.validCount,
        minTrials: s.plugin.minTrials,
        dataEstimate: Number.isFinite(computed.dataEstimate) ? computed.dataEstimate : undefined,
        seed: session?.seed,
        preAnswered: s.plugin.preQuiz.length === 0 || s.preAnswers.some((a) => a >= 0),
        postAnswered: s.plugin.postQuiz.length === 0 || s.postAnswers.every((a) => a >= 0),
        events: getActionLog().slice(-200),
        sheet: { conclusion: s.conclusion, criteria: report.criteria, trials: s.trials }
      };
      const qrText = encodeQrPayload({
        classCode: rec.classCode,
        studentCode: rec.studentCode,
        pluginIndex: pluginIndexOf(rec.pluginId, s.plugins),
        score: rec.score,
        preScore: rec.preScore,
        // Bỏ qua câu hỏi trước / sau → tối đa 0, để máy giáo viên quét mã không tính vào mức tăng trưởng
        preMax: rec.preAnswered === false ? 0 : rec.preMax,
        postScore: rec.postScore,
        // Bỏ qua câu hỏi sau → tối đa 0, để máy giáo viên quét mã không tính thành 0 điểm
        postMax: rec.postAnswered === false ? 0 : rec.postMax,
        relErrorPercent: rec.relErrorPercent,
        misconceptionMask: misconceptionsToMask(rec.misconceptions),
        likert: rec.likert,
        durationSec: rec.durationSec,
        createdAtMin: Math.floor(rec.createdAt / 60000)
      });
      const qrUrl = await QRCode.toDataURL(qrText, { errorCorrectionLevel: 'L', margin: 2, width: 320 });
      const result: Submitted = { rec, qrText, qrUrl, comment, source: workOf(s), saved: false, delivery: 'waiting' };
      let stored: Submitted | null;
      try {
        stored = await store(result);
      } catch {
        // Chưa lưu được: vẫn là bài đang làm. Giữ nháp, hiện mã QR và nút thử lại
        submittedCache.set(uid, result);
        setDone(result);
        vibrate('warning');
        void st().flushDraft();
        return;
      }
      if (stored) await deliver(stored);
    });
  };

  /** Ghi bài vào máy; CHỈ khi ghi xong mới khép lượt làm (khép lượt sẽ xóa nháp). Lỗi bộ nhớ → ném lỗi cho nơi gọi */
  const store = async (d: Submitted): Promise<Submitted | null> => {
    if (!(await storeSubmission(d.rec, surveyOf(d.rec, d.comment)))) {
      // Mã lượt này đã có bài trên máy (ví dụ mở lại nháp cũ) → chưa ghi gì; cấp mã mới để lần bấm sau lưu được
      submittedCache.delete(d.rec.uid);
      setDone(null);
      st().renewAttempt();
      st().toast('warning', 'Chưa lưu: lượt làm này đã được nộp trước đó. Bấm "Xác nhận nộp bài" lần nữa để nộp thành một lượt mới.');
      return null;
    }
    const next: Submitted = { ...d, saved: true };
    submittedCache.set(d.rec.uid, next);
    setDone(next);
    // Khép lượt làm ngay khi đã lưu, không chờ mạng: đóng trang lúc đang gửi cũng không nộp trùng
    const now = st();
    if (uidOf(now) === d.rec.uid) now.markSubmitted();
    vibrate('success');
    return next;
  };

  /** Gửi hàng đợi rồi đọc lại đúng bài này (hàng đợi có thể chứa bài của bạn khác) để báo trung thực */
  const deliver = async (d: Submitted): Promise<void> => {
    await audit('submit', `${d.rec.uid} điểm ${d.rec.score}`);
    await flushSyncQueue(currentApiUrl(), 4000);
    await refreshDelivery(d);
  };

  const retrySave = (): void => {
    if (!done || done.saved) return;
    void retryGuard.run(async () => {
      let stored: Submitted | null;
      try {
        stored = await store(done);
      } catch {
        st().toast('warning', 'Vẫn chưa lưu được trên máy này. Hãy đưa mã QR cho thầy cô quét.');
        showBanner();
        return;
      }
      if (stored) await deliver(stored);
    });
  };

  /** Đưa học sinh tới câu khảo sát đầu tiên chưa chấm sao */
  const goToSurvey = (): void => {
    const row = sheetRef.current?.querySelector<HTMLElement>('[data-survey-missing="true"]');
    row?.scrollIntoView({ block: 'center' });
    row?.querySelector('button')?.focus({ preventScroll: true });
  };

  // Lí do nút "Xác nhận nộp bài" đang khóa (một dòng ngay trên nút, không bắt học sinh đoán)
  const likertMissing = likert.filter((x) => x === 0).length;
  const blockReasons = [...check.blockers, ...(likertMissing > 0 ? [`Còn ${likertMissing}/5 câu khảo sát chưa chấm sao (mục 4).`] : [])];
  const fmtResult = (x: number): string => (Number.isFinite(x) ? fmtVi(x, s.plugin.result.decimals + 1) : 'chưa nhập');

  return (
    <ModalShell
      key="report-sheet"
      title="Phiếu báo cáo thí nghiệm"
      onClose={close}
      wide
      footer={
        <>
          {!done && blockReasons.length > 0 && (
            <p className="basis-full text-right text-xs text-amber-300" role="status" id="submit-block-reason">
              Chưa nộp được: {blockReasons[0]}
              {blockReasons.length > 1 ? ` (và ${blockReasons.length - 1} mục khác)` : ''}
            </p>
          )}
          <button className="btn" onClick={() => printElement(sheetRef.current, `Phiếu báo cáo – ${s.plugin.shortTitle}`)}>
            <Printer size={16} /> In / Lưu PDF
          </button>
          {!done && (
            <button className="btn-primary" onClick={submit} disabled={blockReasons.length > 0} title={blockReasons.join('\n')} aria-describedby={blockReasons.length > 0 ? 'submit-block-reason' : undefined}>
              <Send size={16} /> Xác nhận nộp bài
            </button>
          )}
          {done && !saved && (
            <button className="btn-primary" onClick={retrySave}>
              <Send size={16} /> Thử lưu lại
            </button>
          )}
        </>
      }
    >
      <div ref={bannerRef}>
        <SubmitBanner done={done} missing={likertMissing} onSurvey={goToSurvey} onRetry={retrySave} />
        {done && saved && !failed && <ResultCard rec={done.rec} />}
      </div>
      <div ref={sheetRef} id="print-report" className="mx-auto max-w-[210mm] space-y-3 bg-white p-4 text-slate-900 sm:p-6">
        <header className="border-b-2 border-slate-800 pb-2 text-center">
          <p className="text-xs uppercase" {...(s.schoolName?.trim() ? NO_I18N : {})}>{s.schoolName?.trim() || 'Trường: ……………………………………'}</p>
          <h1 className="text-lg font-bold uppercase">{sheetHeading('Phiếu báo cáo thí nghiệm', s.plugin)}</h1>
          <p className="text-sm font-semibold">
            <LessonText plugin={s.plugin} text={s.plugin.title} /> <ExtensionBadge plugin={s.plugin} className="align-middle !text-amber-700" />
          </p>
          <p className="text-xs" {...lessonMark(s.plugin, s.plugin.sgkRef)}>{s.plugin.sgkRef}</p>
        </header>
        <section className="grid grid-cols-2 gap-x-4 text-sm sm:grid-cols-4">
          <div><b>Học sinh:</b> <span {...nameMark(session?.studentName ?? 'Khách')}>{session?.studentName ?? 'Khách'}</span></div>
          <div><b>Mã HS:</b> <span {...NO_I18N}>{session?.studentCode ?? '—'}</span></div>
          <div><b>Lớp:</b> <span {...NO_I18N}>{session?.classCode ?? '—'}</span></div>
          <div><b>Ngày:</b> {new Date().toLocaleDateString('vi-VN')}</div>
        </section>
        <section>
          <h2 className="font-bold">1. Bảng số liệu ({s.trials.length} lần đo)</h2>
          <TrialTable plugin={s.plugin} trials={s.trials} print />
          <div className="mt-2">
            <ChartGrid plugin={s.plugin} trials={s.trials} mode="print" />
          </div>
        </section>
        <section className="text-sm">
          <h2 className="font-bold">2. Kết quả & kết luận</h2>
          <p>
            <LessonText plugin={s.plugin} text={s.plugin.result.label} />: <b>{fmtResult(report.studentValue)}</b> {s.plugin.result.unit}
            {(saved || s.submitted) && (
              <>
                {' '}— Đáp án đúng cho bộ số của em: <b>{Number.isFinite(report.trueValue) ? fmtVi(report.trueValue, s.plugin.result.decimals + 1) : 'không tính được (công thức bài lỗi)'}</b> {s.plugin.result.unit}; sai số tương đối: <b>{report.relativeErrorPercent >= 999 ? '—' : `${fmtVi(report.relativeErrorPercent, 1)}%`}</b>
              </>
            )}
          </p>
          <p className="mt-1 whitespace-pre-wrap rounded border border-slate-300 p-2" {...(s.conclusion ? NO_I18N : {})}>{s.conclusion || '(Chưa viết kết luận)'}</p>
        </section>
        {equipmentLinesFor(s.plugin).length > 0 && (
          <section className="text-sm">
            <h2 className="font-bold">Dụng cụ</h2>
            <ul className="list-disc pl-5 text-xs">{equipmentLinesFor(s.plugin).map((l) => <li key={l.name}><b {...authoredMark(s.plugin, l.name)}>{l.name}:</b> <span {...authoredMark(s.plugin, l.role)}>{l.role}</span></li>)}</ul>
          </section>
        )}
        <section className="text-sm">
          <h2 className="font-bold">Quy trình thực hành 5 bước</h2>
          <table className="mt-1 w-full border-collapse text-xs">
            <tbody>
              {processLines.map((l) => (
                <tr key={l.label} className={l.skipped ? 'bg-amber-50' : ''}>
                  <td className="w-40 border border-slate-400 p-1 font-semibold">{l.label}</td>
                  <td className="border border-slate-400 p-1">{l.value}</td>
                </tr>
              ))}
              <tr>
                <td className="w-40 border border-slate-400 p-1 font-semibold">Chế độ làm bài</td>
                <td className="border border-slate-400 p-1" data-testid="guided-report-line">{guidedReportLine(guided.mode, guided.totalHints)}</td>
              </tr>
            </tbody>
          </table>
        </section>
        <section>
          <h2 className="font-bold">
            3. Đánh giá: <span className="text-lab-700">{report.total}/100 — {report.rank}</span>
          </h2>
          <table className="mt-1 w-full border-collapse text-xs">
            <thead>
              <tr>
                <th className="border border-slate-400 p-1 text-left">Tiêu chí</th>
                <th className="border border-slate-400 p-1">Điểm</th>
                <th className="border border-slate-400 p-1 text-left">Giải thích chi tiết</th>
              </tr>
            </thead>
            <tbody>
              {report.criteria.map((c) => (
                <tr key={c.id} className={c.earned < c.max ? 'bg-amber-50' : ''}>
                  <td className="border border-slate-400 p-1 font-semibold">{c.label}</td>
                  <td className="border border-slate-400 p-1 text-center font-mono">{c.earned}/{c.max}</td>
                  <td className="border border-slate-400 p-1">{c.explanation}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-sm">
            Trắc nghiệm trước: <b>{preSkipped ? 'Đã bỏ qua' : `${pre.score}/${pre.max}`}</b> → sau: <b>{postSkipped ? 'Đã bỏ qua' : `${post.score}/${post.max}`}</b>{' '}
            {!preSkipped && !postSkipped && post.score > pre.score && (
              <span className="ml-1.5 inline-flex items-center gap-0.5 whitespace-nowrap rounded-full bg-emerald-100 px-1.5 font-semibold text-emerald-800">
                <TrendingUp size={14} className="mr-0.5 inline align-[-2px]" aria-hidden="true" />
                Tiến bộ!
              </span>
            )}
            {(preSkipped || postSkipped) && <span className="block text-xs">Không so sánh tiến bộ vì đã bỏ qua {preSkipped ? 'bài kiểm tra đầu giờ' : 'bài kiểm tra cuối giờ'}.</span>}
          </p>
          {!postSkipped && wrongPost.length > 0 && (
            <div className="mt-1 rounded border border-slate-400 p-2 text-xs">
              <b>Câu trắc nghiệm sau thí nghiệm làm sai ({wrongPost.length}):</b>
              <ol className="list-decimal pl-4">
                {wrongPost.map(({ q, chosen }) => (
                  <li key={q.id} className="mt-0.5">
                    <LessonText plugin={s.plugin} text={q.prompt} />
                    <span className="block">
                      Em chọn: <i {...(chosen >= 0 ? lessonMark(s.plugin, q.options[chosen]) : {})}>{chosen >= 0 ? q.options[chosen] : 'chưa trả lời'}</i> · Đáp án đúng: <b {...lessonMark(s.plugin, q.options[q.correctIndex])}>{q.options[q.correctIndex]}</b>
                    </span>
                    <span className="block text-slate-600">Vì sao: <LessonText plugin={s.plugin} text={q.explanation} /></span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {post.misconceptions.length > 0 && (
            <div className="mt-1 rounded border border-amber-400 bg-amber-50 p-2 text-xs">
              <b>Ngộ nhận cần lưu ý:</b>
              <ul className="list-disc pl-4">
                {post.misconceptions.map((id) => {
                  const m = getMisconception(id);
                  return m ? <li key={id}><b>{m.title}</b> — {m.remedy}</li> : null;
                })}
              </ul>
            </div>
          )}
        </section>
        <section className="no-print">
          <h2 className="font-bold">4. Khảo sát (đánh giá 1–5 sao)</h2>
          {LIKERT_QUESTIONS.map((q, qi) => (
            <div key={q} className={`flex flex-wrap items-center justify-between gap-x-2 border-b border-slate-200 py-1 text-sm ${!done && likert[qi] === 0 ? 'border-l-4 border-l-amber-500 pl-2' : ''}`} data-survey-missing={!done && likert[qi] === 0}>
              <span>{q}</span>
              <StarRating label={q} value={likert[qi]} disabled={!!done} onChange={(v) => setLikert((prev) => prev.map((x, i) => (i === qi ? v : x)))} />
            </div>
          ))}
          <textarea className="mt-2 w-full rounded border border-slate-400 bg-white p-2 text-sm text-slate-900 placeholder:text-slate-500" placeholder="Góp ý thêm (không bắt buộc)" aria-label="Góp ý thêm (không bắt buộc)" value={comment} onChange={(e) => setComment(e.target.value)} disabled={!!done} />
        </section>
        {done && (
          <section className="flex flex-col items-center gap-2 border-t-2 border-dashed border-slate-400 pt-3 sm:flex-row sm:items-start">
            <img src={done.qrUrl} alt="Mã QR nộp bài" className="h-48 w-48" />
            <div className="text-sm">
              <h2 className="font-bold">Mã QR nộp bài offline</h2>
              <p>Đưa mã này cho thầy cô quét bằng Cổng giáo viên → Thu bài QR. Không cần Internet.</p>
              <p className="mt-1 break-all rounded bg-slate-100 p-1 font-mono text-[11px]">{done.qrText}</p>
              <p className="text-xs text-slate-500">{done.qrText.length} ký tự · mã kiểm tra chống sửa điểm</p>
            </div>
          </section>
        )}
      </div>
    </ModalShell>
  );
}
