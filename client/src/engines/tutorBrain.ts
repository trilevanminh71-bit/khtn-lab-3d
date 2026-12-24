/**
 * engines/tutorBrain.ts — "Bộ não" Trợ lý Socratic chạy NGAY TRÊN MÁY (không cần mạng, không cần khóa AI).
 *
 * Đầu vào: TutorSituation (bài đang làm, bước đang ở, bảo hộ, Pre/Post-test, các lần đo, kết quả & kết luận em nhập),
 *          câu hỏi của học sinh, số lượt trợ lý đã trả lời (để xoay vòng, không lặp lại câu cũ).
 * Đầu ra:  câu trả lời tiếng Việt gắn đúng tình huống: em đang ở đâu trong quy trình 5 bước, việc cần làm tiếp,
 *          nhận xét số liệu THẬT của em (độ phân tán, lần đo bất thường), công thức của bài, an toàn, cách viết kết luận.
 * Nguyên tắc sư phạm: KHÔNG bao giờ đưa đáp án số của đại lượng cần tìm (không dùng thông số ẩn / lời giải);
 *          luôn kết thúc bằng một câu hỏi gợi mở để em tự suy luận (phương pháp Socratic).
 */
import type { LabPluginDef, PpeItem, PpeState, TrialRecord, TutorKbEntry } from '../types/lab';
import { OFFLINE_TUTOR_KB, genericHints } from '../data/offlineTutorKB';
import { normalizeVi } from './gradingEngine';
import { mean, stdDev } from './statistics';

/** Ảnh chụp tình huống học tập hiện tại của học sinh */
export interface TutorSituation {
  plugin: LabPluginDef;
  /** Chỉ số bước thao tác đang làm (= steps.length khi đã xong mọi bước) */
  stepIndex: number;
  ppe: PpeState;
  preSubmitted: boolean;
  postSubmitted: boolean;
  submitted: boolean;
  trials: TrialRecord[];
  studentValue: string;
  conclusion: string;
  /** Chế độ Hướng dẫn từng bước: bước nhỏ đang làm và số gợi ý đã xem (không kèm nội dung gợi ý) */
  currentGuidedStep?: { title: string; order: number; total: number; hintsUsed: number } | null;
}

/** Ý định của câu hỏi — xác định bằng từ khóa (đã bỏ dấu) */
export type TutorIntent = 'error' | 'formula' | 'conclusion' | 'safety' | 'data' | 'next' | 'unit' | 'goal' | 'theory' | 'thanks' | 'other';

const INTENT_WORDS: Array<[TutorIntent, string[]]> = [
  ['error', ['sai so', 'lech', 'sai ', 'khong dung', 'khong chinh xac', 'chenh', 'bat thuong', 'do loi', 'khac nhau']],
  ['formula', ['cong thuc', 'cach tinh', 'tinh ', 'tinh?', 'phuong trinh', 'bieu thuc']],
  ['conclusion', ['ket luan', 'nop bai', 'bao cao', 'viet gi', 'nhan xet']],
  ['safety', ['an toan', 'bao ho', 'deo kinh', 'kinh bao ho', 'gang tay', 'nhan hoa chat', 'doc nhan', 'nguy hiem', 'su co', 'bi bong', 'hoa chat']],
  ['data', ['so lieu', 'lan do', 'bang so lieu', 'du chua', 'on khong', 'dung chua', 'ket qua cua em', 'do nhieu lan']],
  ['next', ['bat dau', 'lam gi', 'huong dan', 'tiep theo', 'buoc', 'tiep tuc', 'lam sao', 'nen lam', 'khong biet', 'giup', 'lam the nao', 'bi ket', 'vuong']],
  ['unit', ['don vi', 'doi sang', 'doi ra', 'quy doi']],
  ['goal', ['muc tieu', 'hoc duoc', 'de lam gi', 'muc dich']],
  ['theory', ['vi sao', 'tai sao', 'giai thich', 'la gi', 'nguyen ly', 'nguyen li', 'ly thuyet', 'li thuyet', 'y nghia', 'hien tuong']],
  ['thanks', ['cam on', 'thank', 'hieu roi', 'ok', 'duoc roi']]
];

/** Nhận diện ý định chính của câu hỏi (ý định đứng trước trong bảng được ưu tiên khi trùng điểm) */
export function detectIntent(question: string): TutorIntent {
  const q = ` ${normalizeVi(question).replace(/[^a-z0-9?]+/g, ' ')} `;
  let best: TutorIntent = 'other';
  let bestScore = 0;
  for (const [intent, words] of INTENT_WORDS) {
    const score = words.reduce((n, w) => n + (q.includes(w.startsWith(' ') ? w : ` ${w}`) ? 1 : 0), 0);
    if (score > bestScore) {
      best = intent;
      bestScore = score;
    }
  }
  return best;
}

const PPE_NAMES: Record<PpeItem, string> = { goggles: 'đeo kính bảo hộ', gloves: 'đeo găng tay', labelCheck: 'đọc nhãn hóa chất' };

function fmt(x: number, decimals: number): string {
  return x.toFixed(Math.min(6, Math.max(0, decimals))).replace('.', ',');
}

function ownKb(plugin: LabPluginDef): TutorKbEntry[] {
  return OFFLINE_TUTOR_KB.filter((e) => e.pluginIds.includes(plugin.id));
}

/** Câu hỏi gợi mở của bài, xoay vòng theo lượt để không lặp lại */
function socratic(plugin: LabPluginDef, turn: number): string {
  const pool = ownKb(plugin).flatMap((e) => e.questions);
  const list = pool.length ? pool : genericHints(plugin.subject);
  return list[Math.abs(turn) % list.length];
}

function kbHint(plugin: LabPluginDef): string {
  const own = ownKb(plugin);
  return own.length ? own[0].hint : plugin.result.hint;
}

/** Hai câu đầu của một đoạn văn (để trích lí thuyết ngắn gọn) */
function firstSentences(text: string, n: number): string {
  const parts = text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/);
  return parts.slice(0, n).join(' ');
}

/** Các lần đo hợp lệ (chưa bị đánh dấu lỗi) */
function validTrials(trials: TrialRecord[]): TrialRecord[] {
  return trials.filter((t) => !t.flagged);
}

/** Bước trong quy trình 5 bước mà học sinh đang ở */
export function processStage(s: TutorSituation): 1 | 2 | 3 | 4 | 5 | 6 {
  const missingPpe = s.plugin.ppeRequired.filter((k) => !s.ppe[k]);
  if (!s.preSubmitted && s.plugin.preQuiz.length > 0) return 1;
  if (missingPpe.length > 0) return 2;
  if (s.stepIndex < s.plugin.steps.length || validTrials(s.trials).length < s.plugin.minTrials) return 3;
  if (!s.studentValue.trim() || !s.conclusion.trim()) return 4;
  if (!s.postSubmitted || !s.submitted) return 5;
  return 6;
}

/** Hướng dẫn việc cần làm ngay bây giờ — dựa trên đúng bước em đang ở */
function nextAction(s: TutorSituation): string {
  const p = s.plugin;
  const valid = validTrials(s.trials).length;
  switch (processStage(s)) {
    case 1:
      return `Em đang ở **Bước 1/5 – Pre-test**. Hãy làm ${p.preQuiz.length} câu hỏi khởi động trước: chúng giúp em nhớ lại kiến thức cần cho ${p.shortTitle}, và đọc kĩ phần giải thích sau khi nộp.`;
    case 2: {
      const missing = p.ppeRequired.filter((k) => !s.ppe[k]).map((k) => PPE_NAMES[k]);
      return `Em đang ở **Bước 2/5 – Bảo hộ (PPE)**. Em còn thiếu: ${missing.join(', ')}. Nút Đo bị khóa cho tới khi em trang bị đủ — đây là thói quen an toàn bắt buộc trong phòng thí nghiệm thật.`;
    }
    case 3: {
      const step = p.steps[s.stepIndex];
      if (step) {
        const extra = step.hint ? `\nMẹo: ${step.hint}` : '';
        return `Em đang ở **Bước 3/5 – Thực hành**, thao tác ${s.stepIndex + 1}/${p.steps.length}: **${step.title}**.\nViệc cần làm: ${step.instruction}${extra}`;
      }
      return `Em đã làm đủ các thao tác, nhưng mới có ${valid}/${p.minTrials} lần đo hợp lệ. Hãy đo thêm ${p.minTrials - valid} lần nữa (giữ nguyên bố trí) rồi bấm "Ghi vào bảng" sau mỗi lần.`;
    }
    case 4:
      return `Em đang ở **Bước 4/5 – Xử lí số liệu**. Em đã có ${valid} lần đo. Việc tiếp theo: ${s.studentValue.trim() ? 'viết kết luận' : `tính ${p.result.label} (${p.result.unit}) từ giá trị trung bình rồi nhập vào ô kết quả`}${s.studentValue.trim() && !s.conclusion.trim() ? ` — gợi ý: ${p.conclusionPrompt}` : ''}.`;
    case 5:
      return `Em đang ở **Bước 5/5 – Post-test & báo cáo**. Hãy bấm "Nộp bài", làm Post-test để so sánh với Pre-test, rồi xem phiếu báo cáo A4 và "In / Lưu PDF".`;
    default:
      return 'Em đã hoàn thành cả 5 bước của bài này. Em có thể thử thay đổi thông số trong chế độ Tự do thí nghiệm để kiểm tra dự đoán của mình.';
  }
}

/** Phân tích số liệu thật của em: nhóm theo cùng thông số, tìm độ phân tán và lần đo bất thường */
export function analyzeTrials(plugin: LabPluginDef, trials: TrialRecord[]): string {
  const valid = validTrials(trials);
  if (valid.length === 0) return 'Em chưa ghi lần đo nào vào bảng, nên mình chưa nhận xét được số liệu. Hãy đo và bấm "Ghi vào bảng" trước nhé.';
  const candidates = [plugin.result.key, ...plugin.measurements.map((m) => m.key)];
  const key = candidates.find((k) => valid.filter((t) => Number.isFinite(t.values[k])).length >= 2);
  if (!key) {
    return `Em mới có ${valid.length} lần đo hợp lệ; cần ít nhất ${Math.max(2, plugin.minTrials)} lần để đánh giá độ lặp lại của phép đo.`;
  }
  const meta = plugin.measurements.find((m) => m.key === key);
  const label = meta?.label ?? plugin.result.label;
  const unit = meta?.unit ?? plugin.result.unit;
  const dec = (meta?.decimals ?? plugin.result.decimals) + 1;
  // Chỉ so sánh các lần đo cùng bố trí (cùng thông số) — đổi thông số thì số đo khác là đương nhiên
  const groups = new Map<string, TrialRecord[]>();
  for (const t of valid) {
    if (!Number.isFinite(t.values[key])) continue;
    const g = JSON.stringify(t.params);
    groups.set(g, [...(groups.get(g) ?? []), t]);
  }
  const group = [...groups.values()].sort((a, b) => b.length - a.length)[0] ?? [];
  const lines: string[] = [];
  if (groups.size > 1) lines.push(`Em có ${groups.size} nhóm lần đo với thông số khác nhau; mình xét nhóm nhiều lần đo nhất (${group.length} lần).`);
  if (group.length < 2) {
    lines.push(`Mỗi bố trí mới có 1 lần đo — chưa đủ để đánh giá sai số ngẫu nhiên. Hãy đo lặp ít nhất ${Math.max(3, plugin.minTrials)} lần với cùng thông số.`);
    return lines.join('\n');
  }
  const xs = group.map((t) => t.values[key]);
  const m = mean(xs);
  const sd = xs.length > 1 ? stdDev(xs) : 0;
  const rel = m !== 0 ? (sd / Math.abs(m)) * 100 : 0;
  lines.push(`${label}: trung bình các lần đo ≈ ${fmt(m, dec)}${unit ? ` ${unit}` : ''}, độ phân tán ≈ ${fmt(rel, 1)}%.`);
  // Lần đo lệch xa nhất so với trung bình của CÁC LẦN CÒN LẠI
  // (so với độ phân tán của chính các lần còn lại, để lần đo lỗi không tự làm "phình" ngưỡng)
  let worst: { t: TrialRecord; dev: number; othersRel: number } | null = null;
  if (group.length >= 3) {
    for (const t of group) {
      const others = group.filter((o) => o !== t).map((o) => o.values[key]);
      const mo = mean(others);
      const dev = mo !== 0 ? Math.abs(t.values[key] - mo) / Math.abs(mo) : 0;
      const othersRel = mo !== 0 && others.length > 1 ? stdDev(others) / Math.abs(mo) : 0;
      if (!worst || dev > worst.dev) worst = { t, dev, othersRel };
    }
  }
  if (worst && worst.dev > Math.max(0.05, 3 * worst.othersRel)) {
    lines.push(`Chú ý: Lần đo ${worst.t.index} lệch khoảng ${fmt(worst.dev * 100, 0)}% so với các lần còn lại — có thể là sai số thô (thao tác nhầm, đọc sai). Em xem lại lần đó; nếu đúng là đo lỗi thì bấm "Đánh dấu lần ${worst.t.index} đo lỗi" để loại khỏi tính toán.`);
  } else if (rel <= 2) {
    lines.push('Các lần đo khá sát nhau — phép đo của em có độ lặp lại tốt.');
  } else if (rel <= 8) {
    lines.push('Các lần đo dao động vừa phải — đó là sai số ngẫu nhiên, vì vậy cần lấy trung bình nhiều lần.');
  } else {
    lines.push('Các lần đo dao động khá lớn. Em kiểm tra: thao tác có giống nhau giữa các lần không? Có đổi thông số giữa chừng không?');
  }
  if (valid.length < plugin.minTrials) lines.push(`Bài yêu cầu ít nhất ${plugin.minTrials} lần đo hợp lệ, em đang có ${valid.length}.`);
  return lines.join('\n');
}

/**
 * Trả lời câu hỏi của học sinh bằng bộ não cục bộ.
 * turn = số câu trợ lý đã trả lời trong cuộc trò chuyện (xoay vòng câu hỏi gợi mở, tránh lặp).
 */
export function smartTutorReply(s: TutorSituation, question: string, turn: number): string {
  const p = s.plugin;
  const intent = detectIntent(question);
  const ask = socratic(p, turn);
  const hint = kbHint(p);
  const parts: string[] = [];
  switch (intent) {
    case 'next': {
      const g = s.currentGuidedStep;
      parts.push(
        nextAction(s),
        g ? `Trong thẻ Hướng dẫn, em đang ở bước ${g.order}/${g.total}: **${g.title}**.${g.hintsUsed < 3 ? ' Nếu còn vướng, em mở thêm "Gợi ý" ngay trên thẻ đó (không tốn lượt hỏi).' : ''}` : '',
        ask
      );
      break;
    }
    case 'formula':
      parts.push(
        `${p.shortTitle} — đại lượng cần tìm: **${p.result.label}**${p.result.unit ? ` (đơn vị ${p.result.unit})` : ''}.`,
        p.equation ? `Công thức chính: ${p.equation}` : '',
        `Gợi ý: ${hint}`,
        ask
      );
      break;
    case 'error':
      parts.push(
        analyzeTrials(p, s.trials),
        'Nhớ phân biệt: sai số **ngẫu nhiên** (giảm bằng cách đo nhiều lần, lấy trung bình) và sai số **hệ thống** (do dụng cụ/cách bố trí — đo nhiều lần không hết).',
        `Gợi ý: ${p.result.hint}`,
        'Theo em, trong bài này nguyên nhân nào gây sai số lớn nhất, và cách nào làm nó nhỏ đi?'
      );
      break;
    case 'data':
      parts.push(analyzeTrials(p, s.trials), ask);
      break;
    case 'safety': {
      const missing = p.ppeRequired.filter((k) => !s.ppe[k]).map((k) => PPE_NAMES[k]);
      const chem = p.chemicals.length ? `Hóa chất trong bài: ${p.chemicals.map((c) => `${c.name} (${c.formula}, ${c.concentration})`).join('; ')}.` : '';
      parts.push(
        p.ppeRequired.length
          ? missing.length
            ? `Bài này yêu cầu: ${p.ppeRequired.map((k) => PPE_NAMES[k]).join(', ')}. Em còn thiếu: **${missing.join(', ')}**.`
            : 'Em đã trang bị đủ bảo hộ cho bài này.'
          : 'Bài này không dùng hóa chất nguy hiểm, nhưng em vẫn cần thao tác cẩn thận với dụng cụ (đèn, nguồn điện, vật nặng).',
        chem,
        'Nếu chẳng may hóa chất bắn vào mắt hoặc da, việc đầu tiên em cần làm là gì?'
      );
      break;
    }
    case 'conclusion':
      parts.push(
        `Yêu cầu kết luận của bài: ${p.conclusionPrompt}`,
        p.conclusionKeywords.length ? `Một kết luận tốt nên nói tới: ${p.conclusionKeywords.join(', ')}.` : '',
        'Cấu trúc gợi ý: (1) Kết quả đo dạng giá trị trung bình ± sai số kèm đơn vị; (2) So sánh với lí thuyết/dự đoán; (3) Nguyên nhân sai số và cách khắc phục.',
        s.conclusion.trim() ? 'Đọc lại kết luận của em: đã có đủ 3 ý trên chưa?' : 'Kết quả của em lớn hơn hay nhỏ hơn em dự đoán ban đầu? Vì sao?'
      );
      break;
    case 'unit': {
      const units = p.params.filter((d) => d.unit).map((d) => `${d.label}: ${d.unit}`);
      parts.push(
        `Kết quả cần ghi theo đơn vị **${p.result.unit || 'không có đơn vị'}**.`,
        units.length ? `Thông số trên bảng điều khiển: ${units.join('; ')}.` : '',
        'Trong công thức, đại lượng nào đang ở đơn vị chưa phải SI (cm, g, mL, °C...)? Em đổi nó thế nào?'
      );
      break;
    }
    case 'goal':
      parts.push(`Mục tiêu của ${p.shortTitle}:\n${p.objectives.map((o) => `• ${o}`).join('\n')}`, ask);
      break;
    case 'theory':
      parts.push(firstSentences(p.theory, 2), `Gợi ý: ${hint}`, ask);
      break;
    case 'thanks':
      parts.push(nextAction(s));
      break;
    default:
      parts.push(nextAction(s), ask, `Gợi ý: ${hint}`);
  }
  return parts.filter((x) => x.trim().length > 0).join('\n\n');
}

/** Câu hỏi nhanh phù hợp với bước em đang ở */
export function suggestedQuestions(s: TutorSituation): string[] {
  const stage = processStage(s);
  const base = ['Em nên làm gì tiếp theo?', 'Công thức nào cần dùng?'];
  if (stage <= 2) return [...base, 'Bài này cần bảo hộ gì?'];
  if (stage === 3) return [...base, s.trials.length >= 2 ? 'Số liệu của em có ổn không?' : 'Vì sao phải đo nhiều lần?'];
  return ['Vì sao kết quả của em bị lệch?', 'Viết kết luận thế nào?', 'Công thức nào cần dùng?'];
}

/* ------------------------- Lưới an toàn: không lộ đáp số ------------------------- */

/** Câu ghi chú gắn vào câu trả lời cục bộ khi trợ lý đã bỏ một câu trả lời AI có thể lộ đáp số */
export const ANSWER_HIDDEN_NOTE = '(Trợ lý đã ẩn một gợi ý có thể lộ đáp số.)';

/** Sai số tương đối tối thiểu (%) khi so một số trong câu trả lời với đáp số thật */
const MIN_REVEAL_TOL_PCT = 2;

/** Các phép đổi đơn vị hay gặp (m ↔ cm/mm, kg ↔ g, L ↔ mL, tỉ lệ ↔ %) — AI có thể nêu đáp số theo đơn vị khác */
const UNIT_FACTORS = [1, 100, 1000, 0.01, 0.001];

/**
 * Đọc một cụm số theo cả cách viết Việt Nam (1.234,5 — phẩy thập phân) lẫn quốc tế (1,234.5 — chấm thập phân).
 * Đầu vào: cụm chữ số có dấu . hoặc , (không dấu âm). Đầu ra: mọi cách hiểu hợp lệ (có thể 1 hoặc 2 giá trị).
 */
function readNumberToken(token: string): number[] {
  const dots = (token.match(/\./g) ?? []).length;
  const commas = (token.match(/,/g) ?? []).length;
  const out: number[] = [];
  const push = (s: string): void => {
    const v = Number(s);
    if (Number.isFinite(v)) out.push(v);
  };
  if (dots === 0 && commas === 0) push(token);
  else if (dots > 0 && commas > 0) {
    // Dấu đứng sau cùng là dấu thập phân, dấu còn lại phân cách hàng nghìn
    const decComma = token.lastIndexOf(',') > token.lastIndexOf('.');
    push(decComma ? token.replace(/\./g, '').replace(',', '.') : token.replace(/,/g, ''));
  } else {
    const sep = dots > 0 ? '.' : ',';
    const groups = token.split(sep);
    const thousandsLike = groups.slice(1).every((g) => g.length === 3);
    if (groups.length === 2) {
      // Một dấu: thường là thập phân; nếu sau dấu đúng 3 chữ số thì cũng có thể là hàng nghìn (1.000 / 1,000)
      push(`${groups[0]}.${groups[1]}`);
      if (thousandsLike) push(groups.join(''));
    } else if (thousandsLike) push(groups.join(''));
  }
  return out;
}

/**
 * Trích mọi số xuất hiện trong một đoạn văn tiếng Việt.
 * Hỗ trợ: dấu âm (- hoặc −), phẩy/chấm thập phân, phân cách hàng nghìn, lũy thừa 10 (1,2·10^5; 3 × 10^-2; 2e-3).
 * Bỏ qua chữ số dính sau chữ cái (công thức hóa học H2O, CuSO4; nhãn v1, t2) — đó không phải giá trị đo.
 * Đầu ra: danh sách số (một cụm có thể cho 2 cách hiểu).
 */
export function extractNumbers(text: string): number[] {
  const re = /(?<![\p{L}\d_])([-−–]?)(\d+(?:[.,]\d+)*)(?:\s*(?:e|E)([-−+]?\d+)|\s*[×x·*]\s*10\s*\^\s*\(?([-−+]?\d+)\)?)?/gu;
  const out: number[] = [];
  for (const m of text.matchAll(re)) {
    const sign = m[1] ? -1 : 1;
    const expRaw = m[3] ?? m[4];
    const exp = expRaw ? Number(expRaw.replace('−', '-')) : 0;
    for (const v of readNumberToken(m[2])) out.push(sign * v * 10 ** exp);
  }
  return out;
}

/**
 * Bỏ các bộ đếm tiến độ của quy trình ("Bước 3/5", "bước 2", "thao tác 1/4", "(2/3 lần hợp lệ)") — đó là vị trí
 * của học sinh trong bài, không phải giá trị đại lượng, và trợ lý (AI lẫn cục bộ) nhắc tới thường xuyên.
 */
function stripProgressCounters(text: string): string {
  return text
    .replace(/(bước|thao tác|câu)\s*\d+(\s*\/\s*\d+)?/giu, ' ')
    .replace(/\(?\s*\d+\s*\/\s*\d+\s*\)?(?=\s*(lần|câu|bước|thao tác|\)))/giu, ' ')
    .replace(/\(\s*\d+\s*\/\s*\d+\s*\)/gu, ' ');
}

/**
 * Văn bản công khai định danh bài (tên bài, mục SGK, phương trình) — số trong đó (lớp 10, Bài 5, hệ số phản ứng)
 * học sinh đã thấy sẵn nên không tính là "lộ đáp số" khi AI nhắc lại.
 */
export function publicLessonText(plugin: LabPluginDef): string {
  return [plugin.title, plugin.shortTitle, plugin.sgkRef, plugin.equation ?? ''].join(' \n ');
}

/**
 * Câu trả lời có nêu (gần đúng) đáp số thật của bài không?
 * Đầu vào: reply — câu trả lời của AI; trueValue — đáp số thật do solver tính; tolPct — sai số cho phép của bài (%);
 *   publicText — (tùy chọn) văn bản học sinh đã thấy sẵn: số xuất hiện trong đó không bị tính.
 * Đầu ra: true nếu có một số trong câu trả lời nằm trong khoảng max(tolPct, 2)% quanh |đáp số|
 *   (xét cả khi đổi đơn vị ×100, ×1000, /100, /1000). Đáp số không tính được (NaN/∞) hoặc bằng 0 → false
 *   (không có sai số tương đối để so).
 * Ý nghĩa sư phạm: AI dù được dặn vẫn có thể "lỡ lời" đưa đáp án; bộ lọc này chặn lại để học sinh tự tính.
 */
export function revealsAnswer(reply: string, trueValue: number, tolPct: number, publicText = ''): boolean {
  if (!Number.isFinite(trueValue) || Math.abs(trueValue) < 1e-12) return false;
  const tol = Math.max(MIN_REVEAL_TOL_PCT, Number.isFinite(tolPct) ? tolPct : 0) / 100;
  const known = new Set(extractNumbers(publicText).map(Math.abs));
  const nums = extractNumbers(stripProgressCounters(reply))
    .map(Math.abs)
    .filter((x) => !known.has(x));
  return UNIT_FACTORS.some((f) => {
    const target = Math.abs(trueValue) * f;
    return nums.some((x) => Math.abs(x - target) <= tol * target);
  });
}

/** Ngữ cảnh gửi cho AI thật (Gemini): đủ chi tiết để trả lời đúng bài, KHÔNG chứa đáp án/thông số ẩn */
export function aiContext(s: TutorSituation, paramText: string): string {
  const p = s.plugin;
  const step = p.steps[s.stepIndex];
  const valid = validTrials(s.trials);
  const last = valid.slice(-5).map((t) => `lần ${t.index}: ${Object.entries(t.values).map(([k, v]) => `${p.measurements.find((m) => m.key === k)?.label ?? k}=${v}`).join(', ')}`);
  return [
    `Bài: ${p.title} (${p.sgkRef}). Đại lượng cần tìm: ${p.result.label} (${p.result.unit}).`,
    `Lí thuyết tóm tắt: ${firstSentences(p.theory, 3)}`,
    p.equation ? `Công thức: ${p.equation}. Cách tính: ${p.result.hint}` : `Cách tính: ${p.result.hint}`,
    `Quy trình 5 bước, học sinh đang ở bước ${Math.min(5, processStage(s))}/5.`,
    step ? `Thao tác đang làm (${s.stepIndex + 1}/${p.steps.length}): ${step.title} — ${step.instruction}` : 'Đã xong các thao tác.',
    ...(s.currentGuidedStep ? [`Hướng dẫn từng bước: em đang ở bước ${s.currentGuidedStep.order}/${s.currentGuidedStep.total} "${s.currentGuidedStep.title}", đã xem ${s.currentGuidedStep.hintsUsed}/3 gợi ý của bước này.`] : []),
    `Thông số đang chọn: ${paramText}.`,
    `Bảo hộ còn thiếu: ${p.ppeRequired.filter((k) => !s.ppe[k]).map((k) => PPE_NAMES[k]).join(', ') || 'không'}.`,
    `Số liệu (${valid.length}/${p.minTrials} lần hợp lệ): ${last.join('; ') || 'chưa có'}.`,
    `Kết quả học sinh nhập: ${s.studentValue || 'chưa nhập'}. Kết luận: ${s.conclusion ? s.conclusion.slice(0, 200) : 'chưa viết'}.`,
    `Yêu cầu kết luận: ${p.conclusionPrompt}`
  ].join('\n');
}
