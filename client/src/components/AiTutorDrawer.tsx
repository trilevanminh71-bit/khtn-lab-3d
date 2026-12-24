/**
 * components/AiTutorDrawer.tsx — Trợ lý gợi ý (hỏi gợi mở theo kiểu Socratic, không giải hộ).
 * Luồng trả lời: Guardrail → Cache IndexedDB → Máy chủ (/api/tutor/analyze, Gemini 2.5 Flash)
 *   → (nếu có API key riêng) gọi trực tiếp Gemini → KHO GỢI MỞ CỤC BỘ khi API lỗi. Tổng thời gian chờ tối đa 8 giây.
 * CHẶN GỬI khi: mất mạng, hết hạn mức trong ngày, hoặc API báo quá tải (429, tạm nghỉ 60 giây).
 *   Khi bị chặn, khung hiện lí do và danh sách gợi ý cục bộ chỉ để đọc (không gửi câu hỏi).
 * Giọng nói: nhận dạng tiếng Việt (Web Speech API) — micro tự ẩn khi bị chặn/không hỗ trợ; đọc câu trả lời bằng TTS.
 * Mọi API trình duyệt tùy chọn đều kiểm tra typeof === 'function' và bọc try/catch.
 * Lưới an toàn đáp số: mọi câu trả lời AI / bộ nhớ đệm được dò số; số nào sát đáp số thật (solver.trueResult, trong sai số
 *   cho phép của bài, tối thiểu 2%, kể cả khi đổi đơn vị) → bỏ câu đó, trả lời bằng trợ lý cục bộ và KHÔNG lưu vào bộ nhớ đệm.
 */
import { currentLang } from '../i18n/useLangStore';
import { useEffect, useId, useRef, useState } from 'react';
import { Bot, Lightbulb, Mic, MicOff, Send, TriangleAlert, Volume2, WifiOff, X } from 'lucide-react';
import { useLabStore } from '../store/useLabStore';
import { currentGuidedSnapshot } from '../store/useGuidedStore';
import { APP_CONFIG, SUBJECT_LABELS } from '../config/appConfig';
import { genericHints, guardrailCheck, kbForSubject } from '../data/offlineTutorKB';
import { aiContext, ANSWER_HIDDEN_NOTE, processStage, publicLessonText, revealsAnswer, smartTutorReply, suggestedQuestions, type TutorSituation } from '../engines/tutorBrain';
import { getSolver } from '../engines/solverRegistry';
import { bumpAiQuota, getAiCache, getAiQuotaUsed, setAiCache } from '../offline/db';
import { focusablesIn, hasOpenModal } from './ModalShell';
import { createGuard } from '../utils/debounceGuard';
import { hashString } from '../utils/randomizer';
import { normalizeVi } from '../engines/gradingEngine';
import { currentApiUrl } from '../services/appServices';
import { logAction } from '../utils/bugSnapshot';
import type { TutorMessage } from '../types/lab';

const askGuard = createGuard(1500);
/** Thời gian tạm nghỉ (ms) khi API báo 429 — quá hạn mức/phút */
const API_COOLDOWN_MS = 60000;

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
}
type SRCtor = new () => SpeechRecognitionLike;

function getSR(): SRCtor | null {
  const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
  const ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return typeof ctor === 'function' ? ctor : null;
}

/** Dừng nhận dạng giọng nói an toàn (một số trình duyệt ném lỗi nếu chưa bắt đầu) */
function stopRecognition(rec: SpeechRecognitionLike | null): void {
  try {
    if (rec && typeof rec.stop === 'function') rec.stop();
  } catch {
    /* đã dừng trước đó */
  }
}

/** Đọc số lượt AI đã dùng hôm nay; IndexedDB bị chặn → coi như 0 */
async function readQuota(): Promise<number> {
  try {
    const n = await getAiQuotaUsed();
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

const SYSTEM_PROMPT =
  'Bạn là gia sư Khoa học tự nhiên lớp 10 (SGK Kết nối tri thức, GDPT 2018), dạy theo phương pháp Socratic, xưng "mình", gọi học sinh là "em". ' +
  'Dựa vào NGỮ CẢNH (bài, bước đang làm, số liệu thật của em) để trả lời ĐÚNG tình huống: chỉ rõ việc cần làm tiếp, nhận xét số liệu cụ thể (lần đo lệch, đơn vị sai), ' +
  'giải thích hiện tượng ngắn gọn rồi đặt 1 câu hỏi gợi mở. KHÔNG đưa đáp án số cuối cùng của đại lượng cần tìm. ' +
  'Không lặp lại câu trả lời trước; nếu em hỏi lại thì đổi cách giải thích hoặc gợi ý cụ thể hơn một bậc. ' +
  'Trả lời ngắn: 2–4 câu, kết thúc bằng 1–2 câu hỏi gợi mở đúng trọng tâm, không rào đón hay khen xã giao, không dùng emoji. Tiếng Việt, danh pháp IUPAC (sulfuric acid, copper(II) sulfate, potassium permanganate...). Từ chối nội dung ngoài học tập.' + ' Không dùng LaTeX hay ký hiệu $ — viết công thức dạng v = s/t, Δt.';

/** Tình huống học tập hiện tại lấy từ store */
function currentSituation(): TutorSituation {
  const guided = currentGuidedSnapshot();
  const s = useLabStore.getState();
  return {
    plugin: s.plugin,
    stepIndex: s.currentStepIndex(),
    ppe: s.ppe,
    preSubmitted: s.preSubmitted,
    postSubmitted: s.postSubmitted,
    submitted: s.submitted,
    trials: s.trials,
    studentValue: s.studentValue,
    conclusion: s.conclusion,
    currentGuidedStep: guided.mode === 'guided' ? guided.step : null
  };
}

/**
 * Đáp số thật của bài theo thông số đang chọn và theo thông số của lần đo cuối (giống phiếu báo cáo).
 * Công thức lỗi / không tính được (NaN) → bỏ giá trị đó (không kiểm tra được thì không chặn).
 */
function lessonTruths(): number[] {
  const s = useLabStore.getState();
  const solver = getSolver(s.plugin.solverId);
  const base = s.solveContext();
  const last = s.trials[s.trials.length - 1];
  const out: number[] = [];
  for (const ctx of last ? [base, { ...base, params: last.params }] : [base]) {
    try {
      const v = solver.trueResult(ctx);
      if (Number.isFinite(v)) out.push(v);
    } catch {
      /* công thức bài lỗi → không có đáp số để đối chiếu */
    }
  }
  return out;
}

/** Câu trả lời có thể lộ đáp số của bài đang làm không */
function leaksAnswer(reply: string): boolean {
  const plugin = useLabStore.getState().plugin;
  const known = publicLessonText(plugin);
  return lessonTruths().some((t) => revealsAnswer(reply, t, plugin.result.tolerancePercent, known));
}

/** Gọi với thời gian chờ */
async function withTimeout<T>(p: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await p(ctrl.signal);
  } finally {
    clearTimeout(t);
  }
}

/** Hiển thị **đậm** (trợ lý cục bộ và Gemini đều dùng cú pháp này) — không dùng innerHTML */
function RichText({ text }: { text: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return <>{parts.map((x, i) => (i % 2 === 1 ? <b key={i} className="text-white">{x}</b> : <span key={i}>{x}</span>))}</>;
}

const BADGE: Record<TutorMessage['source'], string> = { ai: 'AI Gemini', offline: 'Trợ lý cục bộ', cache: 'Bộ nhớ đệm', guardrail: 'Bảo vệ', student: '', system: '' };

export default function AiTutorDrawer() {
  const plugin = useLabStore((s) => s.plugin);
  const online = useLabStore((s) => s.online);
  // Đăng kí theo dõi tiến độ (bước, Pre-test, bảo hộ, số lần đo) để câu hỏi nhanh đổi theo đúng bước em đang ở
  useLabStore((s) => `${s.completedSteps.length}|${s.preSubmitted}|${Object.values(s.ppe).filter(Boolean).length}|${s.trials.length}|${s.studentValue !== ''}`);
  const chips = suggestedQuestions(currentSituation());
  const geminiKey = useLabStore((s) => s.settings.geminiApiKey);
  const [msgs, setMsgs] = useState<TutorMessage[]>([
    { role: 'tutor', text: `Bài "${plugin.shortTitle}": em đang vướng ở bước nào? Mình gợi ý bằng câu hỏi, em tự tìm ra đáp án nhé.`, source: 'system', at: Date.now() }
  ]);
  const [text, setText] = useState('');
  const serverStatus = useLabStore((s) => s.serverStatus);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [quota, setQuota] = useState(0);
  const [cooldown, setCooldown] = useState(false);
  /** false khi máy chủ báo chưa bật AI (thiếu khóa) và cũng không có khóa riêng → dùng trợ lý cục bộ */
  const [aiReady, setAiReady] = useState(true);
  const [vpStyle, setVpStyle] = useState<{ height?: string; top?: string }>({});
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const msgsRef = useRef<TutorMessage[]>([]);
  msgsRef.current = msgs;
  const endRef = useRef<HTMLDivElement>(null);
  const cooldownTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();

  const outOfQuota = quota >= APP_CONFIG.aiDailyQuota;
  const blockReason = !online
    ? 'Đang offline — không gửi được câu hỏi cho AI. Em xem các gợi ý có sẵn trong khung này, khi có mạng khung này tự mở lại.'
    : outOfQuota
      ? `Đã hết hạn mức AI hôm nay (${quota}/${APP_CONFIG.aiDailyQuota}). Em xem các gợi ý có sẵn trong khung này, ngày mai hỏi tiếp nhé.`
      : cooldown
        ? 'Dịch vụ AI đang quá tải (hết hạn mức tạm thời). Em thử lại sau khoảng 1 phút.'
        : null;
  const blocked = blockReason !== null;
  const left = APP_CONFIG.aiDailyQuota - quota;
  const SR = getSR();
  const canVoice = !blocked && SR !== null;
  // Gợi ý cục bộ: ưu tiên của bài đang làm, luôn đúng môn hiện tại
  const subjectKb = kbForSubject(plugin.subject);
  const localHints = subjectKb.filter((e) => e.pluginIds.includes(plugin.id));

  useEffect(() => {
    void readQuota().then(setQuota);
  }, []);

  // Điều chỉnh chiều cao theo visualViewport để bàn phím ảo trên iOS/Android không che ô nhập và nút micro
  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!vv) return;
    const sync = (): void => {
      if (vv.height < window.innerHeight - 80) {
        setVpStyle({ height: `${Math.round(vv.height)}px`, top: `${Math.round(vv.offsetTop)}px` });
      } else {
        setVpStyle({});
      }
    };
    sync();
    vv.addEventListener('resize', sync);
    vv.addEventListener('scroll', sync);
    return () => {
      vv.removeEventListener('resize', sync);
      vv.removeEventListener('scroll', sync);
    };
  }, []);

  // Hành vi hộp thoại: mở → tiêu điểm vào ô câu hỏi; Esc đóng; Tab xoay vòng trong khung; đóng → trả tiêu điểm về nút đã mở khung.
  // Nếu có ModalShell đang mở phía trên thì nhường Esc / Tab cho hộp đó.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    const input = inputRef.current;
    if (input && !input.disabled) input.focus({ preventScroll: true });
    else if (panel) panel.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent): void => {
      if (hasOpenModal()) return;
      const root = panelRef.current;
      if (!root) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        useLabStore.getState().setTutorOpen(false);
        return;
      }
      if (e.key !== 'Tab') return;
      const items = focusablesIn(root);
      if (!items.length) {
        e.preventDefault();
        root.focus({ preventScroll: true });
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const inside = active instanceof Node && root.contains(active);
      if (e.shiftKey && (!inside || active === first || active === root)) {
        e.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!e.shiftKey && (!inside || active === last)) {
        e.preventDefault();
        first.focus({ preventScroll: true });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      const active = document.activeElement;
      const lost = !active || active === document.body || (panel !== null && panel.contains(active));
      if (opener && lost && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  // Cuộn xuống tin mới nhất. PHẢI dùng thân hàm { }: Chrome mới cho scrollIntoView trả về Promise,
  // nếu để effect trả giá trị đó thì React coi là hàm dọn dẹp và gọi nhầm → "t is not a function".
  useEffect(() => {
    const el = endRef.current;
    if (!el || typeof el.scrollIntoView !== 'function') return;
    try {
      el.scrollIntoView({ behavior: 'smooth' });
    } catch {
      /* trình duyệt cũ không hỗ trợ tùy chọn cuộn */
    }
  }, [msgs]);

  useEffect(() => {
    return () => {
      stopRecognition(recRef.current);
      if (cooldownTimer.current) clearTimeout(cooldownTimer.current);
    };
  }, []);

  // Vừa mất mạng / hết hạn mức → dừng micro đang nghe
  useEffect(() => {
    if (blocked) stopRecognition(recRef.current);
  }, [blocked]);

  const push = (m: TutorMessage): void => setMsgs((x) => [...x, m]);

  const startCooldown = (): void => {
    setCooldown(true);
    if (cooldownTimer.current) clearTimeout(cooldownTimer.current);
    cooldownTimer.current = setTimeout(() => setCooldown(false), API_COOLDOWN_MS);
  };

  /**
   * Ghi nhận một lượt AI thành công; lỗi IndexedDB không được làm mất câu trả lời.
   * cache = false khi câu trả lời bị lưới an toàn chặn (lộ đáp số) → vẫn tính hạn mức nhưng không lưu đệm.
   */
  const recordAiUse = async (key: string, reply: string, cache: boolean): Promise<void> => {
    try {
      setQuota(await bumpAiQuota());
      if (cache) await setAiCache(key, reply);
    } catch {
      setQuota((n) => n + 1);
    }
  };

  const answer = async (q: string): Promise<TutorMessage> => {
    const g = guardrailCheck(q);
    if (!g.allowed) return { role: 'tutor', text: g.reply ?? '', source: 'guardrail', at: Date.now() };
    const sit = currentSituation();
    // Khóa đệm gắn với bước đang ở + số lần đo: cùng câu hỏi ở tình huống khác sẽ được trả lời lại cho đúng
    const key = `${plugin.id}:${processStage(sit)}:${sit.stepIndex}:${sit.trials.length}:${sit.currentGuidedStep ? `${sit.currentGuidedStep.order}.${sit.currentGuidedStep.hintsUsed}` : '-'}:${hashString(normalizeVi(q.trim()))}`;
    const tutorTurns = msgsRef.current.filter((m) => m.role === 'tutor').length;
    // Lưới an toàn: câu trả lời lộ đáp số → thay bằng gợi ý cục bộ (không bao giờ chứa đáp số) kèm ghi chú ngắn
    const hiddenReply = (): TutorMessage => ({ role: 'tutor', text: `${smartTutorReply(currentSituation(), q, tutorTurns)}\n\n${ANSWER_HIDDEN_NOTE}`, source: 'offline', at: Date.now() });
    const cached = await getAiCache(key).catch(() => undefined);
    if (cached) {
      if (!leaksAnswer(cached)) return { role: 'tutor', text: cached, source: 'cache', at: Date.now() };
      logAction('ai-hidden', 'cache');
      return hiddenReply();
    }
    const s = useLabStore.getState();
    const paramText = s.plugin.params.map((d) => `${d.label} = ${d.options?.find((o) => o.value === s.params[d.key])?.label ?? s.params[d.key]}${d.unit ? ` ${d.unit}` : ''}`).join('; ');
    // Giao diện English: dặn AI trả lời bằng tiếng Anh (lời nhắc hệ thống gốc vẫn tiếng Việt)
    const context = aiContext(sit, paramText) + (currentLang() === 'en' ? '\nNGÔN NGỮ: học sinh đang dùng giao diện tiếng Anh — trả lời hoàn toàn bằng tiếng Anh (English), vẫn theo đúng các quy tắc trên.' : '');
    // Lịch sử hội thoại gần nhất (6 lượt) để AI không lặp lại và hiểu câu hỏi nối tiếp
    const prior = msgsRef.current.filter((m) => m.source !== 'system');
    // Câu hỏi hiện tại có thể đã được vẽ vào danh sách — bỏ nó khỏi lịch sử để không gửi trùng
    if (prior.length && prior[prior.length - 1].role === 'student' && prior[prior.length - 1].text === q) prior.pop();
    const history = prior
      .slice(-6)
      .map((m) => ({ role: m.role === 'student' ? 'user' : 'model', text: m.text.slice(0, 600) }));
    const started = Date.now();
    // Máy chủ còn đang được đánh thức (gói miễn phí ngủ khi không dùng) → chờ lâu hơn thay vì bỏ cuộc sau 8 giây
    const limit = useLabStore.getState().serverStatus === 'waking' ? APP_CONFIG.aiWakeTimeoutMs : APP_CONFIG.aiTimeoutMs;
    const remaining = (): number => Math.max(500, limit - (Date.now() - started));
    // 1) Máy chủ lớp / cloud
    try {
      const res = await withTimeout(
        (signal) =>
          fetch(`${currentApiUrl()}/api/tutor/analyze`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ plugin_id: plugin.id, subject: plugin.subject, question: q, context, history, student_code: useLabStore.getState().session?.studentCode ?? '', class_code: useLabStore.getState().session?.classCode ?? '' }),
            signal
          }),
        remaining()
      );
      if (res.status === 429) startCooldown();
      if (res.ok) {
        const data = (await res.json()) as { answer?: unknown; source?: unknown; reason?: unknown } | null;
        const reply = typeof data?.answer === 'string' ? data.answer.trim() : '';
        if (data?.source === 'offline' && data?.reason === 'no_key' && !geminiKey) setAiReady(false);
        if (data?.source === 'ai') setAiReady(true);
        if (reply && data?.source !== 'offline') {
          const leak = data?.source !== 'guardrail' && leaksAnswer(reply);
          if (data?.source === 'ai') await recordAiUse(key, reply, !leak);
          if (leak) {
            logAction('ai-hidden', 'server');
            return hiddenReply();
          }
          const source: TutorMessage['source'] = data?.source === 'cache' || data?.source === 'guardrail' ? data.source : 'ai';
          return { role: 'tutor', text: reply, source, at: Date.now() };
        }
      }
    } catch {
      /* chuyển sang phương án tiếp theo */
    }
    // 2) Gọi trực tiếp Gemini bằng API key riêng (khóa gửi qua header, không đưa vào URL)
    if (geminiKey) {
      try {
        const res = await withTimeout(
          (signal) =>
            fetch(`https://generativelanguage.googleapis.com/v1beta/models/${APP_CONFIG.geminiModel}:generateContent`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
                contents: [
                  { role: 'user', parts: [{ text: `NGỮ CẢNH:\n${context}` }] },
                  { role: 'model', parts: [{ text: 'Mình đã nắm tình huống của em.' }] },
                  ...history.map((h) => ({ role: h.role, parts: [{ text: h.text }] })),
                  { role: 'user', parts: [{ text: q }] }
                ],
                generationConfig: { temperature: 0.5, maxOutputTokens: 2048 }
              }),
              signal
            }),
          remaining()
        );
        if (res.status === 429) startCooldown();
        if (res.ok) {
          const data = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
          const t = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim();
          if (t) {
            const leak = leaksAnswer(t);
            await recordAiUse(key, t, !leak);
            if (leak) {
              logAction('ai-hidden', 'gemini');
              return hiddenReply();
            }
            return { role: 'tutor', text: t, source: 'ai', at: Date.now() };
          }
        }
      } catch {
        /* hết thời gian hoặc lỗi mạng → gợi ý cục bộ */
      }
    }
    return { role: 'tutor', text: smartTutorReply(currentSituation(), q, tutorTurns), source: 'offline', at: Date.now() };
  };

  const send = (q: string): void => {
    const question = q.trim();
    if (!question || blocked || busy) return;
    void askGuard
      .run(async () => {
        setBusy(true);
        try {
          // Kiểm tra lại ngay trước khi gửi: mạng / hạn mức có thể vừa thay đổi (kể cả ở tab khác)
          const used = await readQuota();
          setQuota((n) => Math.max(n, used));
          if (!useLabStore.getState().online || used >= APP_CONFIG.aiDailyQuota) return;
          push({ role: 'student', text: question, source: 'student', at: Date.now() });
          setText('');
          logAction('ai-ask', question.slice(0, 80));
          push(await answer(question));
        } catch (e) {
          logAction('ai-error', e instanceof Error ? e.message : String(e));
          push({ role: 'tutor', text: 'Trợ lý gặp lỗi khi trả lời. Em thử hỏi lại sau ít phút nhé.', source: 'system', at: Date.now() });
        } finally {
          setBusy(false);
        }
      })
      .catch(() => setBusy(false));
  };

  const toggleMic = (): void => {
    if (listening) {
      stopRecognition(recRef.current);
      return;
    }
    if (!SR || blocked) return;
    try {
      const rec = new SR();
      rec.lang = currentLang() === 'en' ? 'en-US' : 'vi-VN';
      rec.interimResults = false;
      rec.onresult = (e) => {
        const t = e.results?.[0]?.[0]?.transcript ?? '';
        setText(t);
        send(t);
      };
      rec.onend = () => setListening(false);
      rec.onerror = () => setListening(false);
      recRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
      useLabStore.getState().toast('warning', 'Không mở được micro trên trình duyệt này.');
    }
  };

  const speak = (t: string): void => {
    try {
      const synth = window.speechSynthesis;
      if (!synth || typeof synth.speak !== 'function' || typeof window.SpeechSynthesisUtterance !== 'function') return;
      if (typeof synth.cancel === 'function') synth.cancel();
      const u = new SpeechSynthesisUtterance(t.replace(/\*\*/g, '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ''));
      u.lang = currentLang() === 'en' ? 'en-US' : 'vi-VN';
      const voices = typeof synth.getVoices === 'function' ? synth.getVoices() : [];
      // Giao diện English: để trình duyệt tự chọn giọng tiếng Anh, chỉ ép giọng Việt khi đang ở tiếng Việt
      const vi = currentLang() === 'en' ? undefined : voices.find((v) => v.lang.startsWith('vi'));
      if (vi) u.voice = vi;
      synth.speak(u);
    } catch {
      useLabStore.getState().toast('warning', 'Trình duyệt này không đọc được thành tiếng.');
    }
  };

  return (
    <div ref={panelRef} tabIndex={-1} style={vpStyle} className="no-print fixed right-0 top-0 z-50 flex h-screen-dvh w-full max-w-md flex-col border-l border-slate-700 bg-slate-950 shadow-2xl outline-none" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <header className="flex items-center gap-2 border-b border-slate-800 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <Bot size={22} className="text-blue-500" aria-hidden="true" />
        <div className="flex-1">
          <h2 id={titleId} className="text-sm font-bold">Trợ lý gợi ý</h2>
          <p className={`text-xs ${blocked ? 'text-warn' : 'text-slate-400'}`}>
            {!online ? 'Offline' : outOfQuota ? 'Hết hạn mức' : cooldown ? 'AI đang quá tải' : aiReady ? 'Sẵn sàng' : 'Trợ lý cục bộ (AI máy chủ chưa bật)'} · Hạn mức hôm nay: {quota}/{APP_CONFIG.aiDailyQuota}
          </p>
        </div>
        <button className="btn-ghost min-h-[44px] min-w-[44px] p-1.5" onClick={() => useLabStore.getState().setTutorOpen(false)} aria-label="Đóng trợ lý">
          <X size={18} />
        </button>
      </header>
      {!online && (
        <div className="flex items-start gap-2 border-b border-amber-500/70 bg-amber-900/50 px-3 py-2 text-sm text-amber-100" role="alert">
          <WifiOff size={16} className="mt-0.5 shrink-0" />
          <span>
            <b>Đang mất mạng.</b> Trợ lý AI tạm dừng — dưới đây là gợi ý có sẵn môn <b>{SUBJECT_LABELS[plugin.subject]}</b>. Khi có mạng, em hỏi AI tiếp được ngay.
          </span>
        </div>
      )}
      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {msgs.map((m, i) => (
          <div key={i} className={`max-w-[88%] whitespace-pre-wrap rounded-xl px-3 py-2 text-sm ${m.role === 'student' ? 'ml-auto bg-lab-700 text-white' : 'bg-slate-800 text-slate-100'}`}>
            <RichText text={m.text} />
            {m.role === 'tutor' && (
              <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-400">
                {BADGE[m.source] && <span className="chip bg-slate-700">{BADGE[m.source]}</span>}
                <button className="hover:text-white" onClick={() => speak(m.text)} aria-label="Đọc to câu trả lời">
                  <Volume2 size={12} />
                </button>
              </div>
            )}
          </div>
        ))}
        {busy && (
          <div className="text-xs text-slate-400" role="status">
            {serverStatus === 'waking' ? 'Đang đánh thức máy chủ AI (lần đầu trong ngày có thể mất tới 40 giây)…' : 'Trợ lý đang suy nghĩ…'}
          </div>
        )}
        {blocked && localHints.length === 0 && (
          <section className="space-y-1 rounded-xl border border-slate-700 p-3 text-sm" aria-label="Gợi ý có sẵn">
            <h3 className="font-semibold text-lab-400">Gợi ý chung môn {SUBJECT_LABELS[plugin.subject]}</h3>
            <ul className="list-disc space-y-0.5 pl-4 text-slate-200">
              {genericHints(plugin.subject).map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </section>
        )}
        {blocked && localHints.length > 0 && (
          <section className="space-y-2 rounded-xl border border-slate-700 p-3 text-sm" aria-label="Gợi ý có sẵn">
            <h3 className="font-semibold text-lab-400">Gợi ý có sẵn cho bài này ({SUBJECT_LABELS[plugin.subject]})</h3>
            {localHints.map((e) => (
              <div key={e.id}>
                <ul className="list-disc space-y-0.5 pl-4 text-slate-200">
                  {e.questions.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
                <p className="mt-1 text-xs text-slate-400"><Lightbulb size={13} className="mr-1 inline align-[-2px] text-amber-400" aria-hidden="true" />{e.hint}</p>
              </div>
            ))}
          </section>
        )}
        <div ref={endRef} />
      </div>
      {!blocked && left > 0 && left <= 5 && (
        <p className="mx-3 rounded-lg border border-amber-500/60 bg-amber-900/30 p-2 text-xs text-amber-200" role="status">
          <TriangleAlert size={14} className="mr-1 inline shrink-0 align-[-2px]" aria-hidden="true" />Hôm nay chỉ còn {left} lượt hỏi AI. Hãy hỏi những điều quan trọng nhất.
        </p>
      )}
      {blocked ? (
        <p className="mx-3 flex items-start gap-2 rounded-lg border border-amber-500/60 bg-amber-900/30 p-2 text-xs text-amber-200" role="status">
          <WifiOff size={14} className="mt-0.5 shrink-0" /> {blockReason}
        </p>
      ) : (
        <div className="no-scrollbar flex gap-1 overflow-x-auto px-3 py-1 sm:flex-wrap sm:overflow-visible">
          {chips.map((s) => (
            <button key={s} className="chip shrink-0 bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-40" disabled={busy} onClick={() => send(s)}>
              {s}
            </button>
          ))}
        </div>
      )}
      <form
        className="flex gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <input ref={inputRef} className="input min-w-0 flex-1 disabled:opacity-50" value={text} onChange={(e) => setText(e.target.value)} disabled={blocked} placeholder={blocked ? 'Tạm thời không gửi được câu hỏi' : 'Hỏi về thí nghiệm…'} aria-label="Câu hỏi cho trợ lý" />
        {canVoice && (
          <button type="button" className={`btn min-h-[44px] min-w-[44px] shrink-0 px-2 ${listening ? 'border-danger text-danger' : ''}`} onClick={toggleMic} aria-label={listening ? 'Dừng ghi âm' : 'Hỏi bằng giọng nói'}>
            {listening ? <MicOff size={16} /> : <Mic size={16} />}
          </button>
        )}
        <button type="submit" className="btn-primary min-h-[44px] min-w-[44px] shrink-0 px-3" disabled={blocked || busy || !text.trim()} aria-label="Gửi">
          <Send size={16} />
        </button>
      </form>
    </div>
  );
}
