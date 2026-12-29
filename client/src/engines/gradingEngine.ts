/**
 * engines/gradingEngine.ts — Chấm điểm phiếu báo cáo thí nghiệm (thang 100) kèm GIẢI THÍCH TỪNG TIÊU CHÍ TRỪ ĐIỂM.
 *
 * Tiêu chí (tổng luôn = 100):
 *  1. Xử lí số liệu (30đ, hoặc 25đ nếu bài có kĩ năng đọc mặt khum): kết quả HS so với giá trị suy ra từ chính số liệu đo.
 *  2. Độ chính xác thực nghiệm (15đ): kết quả HS so với giá trị thực (ẩn) — trong sai số cho phép.
 *     Đáp số đếm (result.exact): tiêu chí 1 và 2 chỉ có đúng tuyệt đối hoặc 0 điểm, không tính theo sai số phần trăm.
 *  3. Quy trình (20đ): tỉ lệ bước đã hoàn thành đúng thứ tự.
 *  4. Số lần đo (10đ): đủ số lần đo tối thiểu để tính trung bình; bài có validity.varyParam còn phải đủ số giá trị khác nhau.
 *  5. An toàn (15đ): trang bị bảo hộ (10đ) + không gây sự cố (5đ). Bỏ qua Bước 2 – PPE Gate (bài cần bảo hộ)
 *     → phần bảo hộ tối đa 5/10đ, dù sau đó có đeo bổ sung.
 *  6. Kết luận (10đ): độ dài tối thiểu + từ khóa khoa học (tiếng Việt hoặc cách nói tiếng Anh tương đương).
 *  7. Đọc mặt khum (5đ, chỉ bài có burette/ống đong).
 */
import type { GradeCriterion, GradeInput, GradeReport } from '../types/lab';
import { varyProgress } from '../utils/trialTable';

const PPE_NAMES: Record<string, string> = { goggles: 'kính bảo hộ', gloves: 'găng tay', labelCheck: 'kiểm tra nhãn hóa chất' };

/** Sai số tương đối (%) giữa a và chuẩn b */
export function relativeError(a: number, b: number): number {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return Number.POSITIVE_INFINITY;
  if (b === 0) return a === 0 ? 0 : Number.POSITIVE_INFINITY;
  return (Math.abs(a - b) / Math.abs(b)) * 100;
}

/** Chuẩn hóa chuỗi tiếng Việt để so khớp từ khóa (bỏ dấu, chữ thường) */
export function normalizeVi(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

/** Dạng so khớp từ khóa: như normalizeVi; "9,8" ≡ "9.8"; hai cách viết "tỉ"/"tỷ" và "oxi hóa"/"oxy hóa" là một */
const keywordForm = (s: string): string =>
  normalizeVi(s)
    .replace(/(\d),(?=\d)/g, '$1.')
    .replace(/\bty\b/g, 'ti')
    .replace(/\boxy hoa\b/g, 'oxi hoa');

/**
 * Cách nói tiếng Anh tương đương của từng từ khóa kết luận (biểu thức chính quy, khớp trọn từ).
 * Giữ đúng nghĩa: "tỉ lệ thuận" không nhận "inversely proportional"; "không bị tiêu hao" phải có ý phủ định.
 * Từ viết giống nhau ở hai thứ tiếng (ATP, pH, S/V, electron, enthalpy, halogen, 9.8) khớp sẵn, không cần liệt kê.
 */
export const KEYWORD_EN: Record<string, string> = {
  'nhân sơ': 'prokaryot(?:e|es|ic|ically)',
  'nhân thực': 'eukaryot(?:e|es|ic|ically)',
  'màng nhân': 'nuclear (?:membranes?|envelopes?)',
  'kích thước': 'sizes?|sized|sizing|dimensions?|dimensional(?:ly)?|larger|smaller|bigger',
  'trao đổi chất': 'exchang(?:e|es|ed|ing)|metaboli(?:sm|sms|c|cal|cally|se|ses|sed|sing|ze|zes|zed|zing)',
  'ưu trương': 'hypertonic(?:ity|ally)?',
  'nhược trương': 'hypotonic(?:ity|ally)?',
  'đẳng trương': 'isotonic(?:ity|ally)?',
  'thẩm thấu': 'osmosis|osmotic(?:al|ally)?',
  'thụ thể': 'receptors?',
  'tiếp nhận': 'reception|receptive|receiv(?:e|es|ed|ing)|bind(?:s|ing)?|bound',
  'đáp ứng': 'respons(?:e|es|ive|iveness)|respond(?:s|ed|ing)?',
  'biến tính': 'denatur(?:e|es|ed|ing|ation|ations|ant|ants)',
  'hoạt tính': 'activity|activities|active(?:ly)?',
  'nhiệt độ': 'temperatures?',
  'nhiệt độ tối ưu': 'optim(?:um|al) temperatures?|temperature optim(?:um|a)',
  'lũy thừa': 'exponential(?:ly)?|logarithmic(?:al|ally)?|log phase',
  'cân bằng': 'stationary|equilibri(?:um|a)|equilibrat(?:e|es|ed|ing|ion)|balanc(?:e|es|ed|ing)',
  'thế hệ': 'generations?|generational(?:ly)?|doubling times?',
  'nguyên phân': 'mitosis|mitotic(?:al|ally)?',
  'giảm phân': 'meiosis|meiotic(?:al|ally)?',
  'nhiễm sắc thể': 'chromosomes?',
  'độ âm điện': 'electronegativ(?:e|ely|ity|ities)',
  'phân cực': 'polar|polarly|polarit(?:y|ies)|polari[sz](?:e|es|ed|ing|ation)',
  'số oxi hóa': 'oxidation (?:numbers?|states?)',
  'chất khử': 'reducing agents?|reductants?',
  'chất oxi hóa': 'oxidi[sz]ing agents?|oxidants?',
  'tốc độ': 'speeds?|rates?|velocity|velocities',
  'tốc độ phản ứng': 'reaction rates?|rates? of (?:the |this )?reactions?',
  'nồng độ': 'concentrations?',
  'tăng': 'increas(?:e|es|ed|ing|ingly)|faster|higher|ris(?:e|es|en|ing)|rose|goes up',
  'kết tủa': 'precipitat(?:e|es|ed|ing|ion|ions)',
  'lọ': 'bottles?|jars?|vials?|flasks?',
  'điểm cuối': 'end[ -]?points?',
  'tỏa nhiệt': 'exothermic(?:al|ally)?|exothermally|releas(?:e|es|ed|ing) heat',
  'thu nhiệt': 'endothermic(?:al|ally)?|endothermally|absorb(?:s|ed|ing)? heat',
  'xúc tác': 'catalys(?:t|ts|is|e|es|ed|ing)|catalytic(?:al|ally)?|catalyz(?:e|es|ed|ing)',
  'không bị tiêu hao': "(?:not|never|n't) (?:(?:being|been|get|gets|got) )?(?:used up|consumed)|unchanged",
  'suất điện động': 'electromotive forces?|e\\.?m\\.?f',
  'điện trở trong': 'internal resistances?',
  'đồ thị': 'graphs?|graphed|graphing|graphical(?:ly)?|plots?|plotted|plotting',
  'lực cản': 'drags?|resistive forces?|resistance forces?|(?:air|fluid|water) resistance',
  'tốc độ giới hạn': 'terminal (?:speeds?|velocity|velocities)',
  'lực nâng': 'lift(?:s|ed|ing)?|upthrust|buoyan(?:cy|t|tly)',
  'hợp lực': 'resultants?|net forces?',
  'hình bình hành': 'parallelograms?',
  'sai lệch': 'deviat(?:e|es|ed|ing|ion|ions)|differ(?:s|ed|ing|ent|ently|ence|ences)?|discrepanc(?:y|ies)|errors?',
  'gia tốc': 'accelerat(?:e|es|ed|ing|ion|ions)',
  'sai số': 'errors?|uncertaint(?:y|ies)',
  'trung bình': 'average[ds]?|averaging|mean|mean values?',
  'động lượng': 'momentum|momenta',
  'bảo toàn': 'conserv(?:e|es|ed|ing|ation|ational)',
  'va chạm': 'collisions?|collid(?:e|es|ed|ing)',
  'tỉ lệ thuận': '(?:directly|linearly) proportional(?:ly)?|direct(?:ly)? proportion(?:ality)?',
  'tỉ lệ nghịch': 'inversely proportional(?:ly)?|inverse(?:ly)? proportion(?:ality|al)?',
  'khối lượng': 'mass|masses'
};

/** Kết luận (tiếng Việt hoặc tiếng Anh) có nêu từ khóa này không */
export function keywordHit(keyword: string, conclusion: string): boolean {
  const conc = keywordForm(conclusion);
  if (conc.includes(keywordForm(keyword))) return true;
  const en = KEYWORD_EN[keyword];
  return !!en && new RegExp(`(?<![a-z])(?:${en})(?![a-z])`).test(conc);
}

const pct = (x: number): string => x.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const fmt = (x: number): string => (Number.isFinite(x) ? x.toLocaleString('vi-VN', { maximumSignificantDigits: 4 }) : '—');

/** Xếp loại theo tổng điểm */
export const rankOf = (total: number): GradeReport['rank'] => (total >= 90 ? 'Xuất sắc' : total >= 75 ? 'Tốt' : total >= 50 ? 'Đạt' : 'Chưa đạt');

export function gradeSubmission(input: GradeInput, dataEstimate: number): GradeReport {
  const { plugin, trials, studentValue, trueValue } = input;
  const criteria: GradeCriterion[] = [];
  const calcMax = plugin.meniscusSkill ? 25 : 30;
  /** Đơn vị kèm dấu cách; đại lượng không có đơn vị thì bỏ trống */
  const unit = plugin.result.unit ? ` ${plugin.result.unit}` : '';

  // Đáp số đếm: chỉ chấp nhận đúng bằng (trừ sai số làm tròn của máy)
  const exact = plugin.result.exact === true;
  const same = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;

  // 1. Xử lí số liệu
  const calcErr = relativeError(studentValue, dataEstimate);
  let calc = 0;
  let calcExp: string;
  if (!Number.isFinite(studentValue)) {
    calcExp = `Chưa nhập kết quả ${plugin.result.label} → trừ ${calcMax} điểm.`;
  } else if (!Number.isFinite(dataEstimate)) {
    calcExp = `Số liệu chưa đủ để suy ra ${plugin.result.label} — ${plugin.result.hint} → trừ ${calcMax} điểm.`;
  } else if (exact && !same(studentValue, dataEstimate)) {
    calcExp = `Đáp số này phải đúng tuyệt đối: em nhập ${fmt(studentValue)}, từ số liệu của em suy ra ${fmt(dataEstimate)} → trừ ${calcMax} điểm. Gợi ý: ${plugin.result.hint}`;
  } else {
    calc = calcErr <= 1 ? calcMax : Math.max(0, Math.round(calcMax * (1 - (calcErr - 1) / 19)));
    calcExp =
      calc === calcMax
        ? `Tính đúng từ số liệu (${fmt(studentValue)} ≈ ${fmt(dataEstimate)}${unit}).`
        : `Kết quả ${fmt(studentValue)} lệch ${pct(calcErr)}% so với giá trị suy ra từ chính số liệu của em (${fmt(dataEstimate)}${unit}) → trừ ${calcMax - calc} điểm. Gợi ý: ${plugin.result.hint}`;
  }
  criteria.push({ id: 'calc', label: 'Xử lí số liệu', max: calcMax, earned: calc, explanation: calcExp });

  // 2. Độ chính xác thực nghiệm
  const relErr = relativeError(studentValue, trueValue);
  const tol = plugin.result.tolerancePercent;
  let acc = 0;
  if (exact) acc = same(studentValue, trueValue) ? 15 : 0;
  else if (relErr <= tol) acc = 15;
  else if (relErr <= 2 * tol) acc = 10;
  else if (relErr <= 4 * tol) acc = 5;
  criteria.push({
    id: 'accuracy',
    label: 'Độ chính xác thực nghiệm',
    max: 15,
    earned: acc,
    explanation: exact
      ? acc === 15
        ? 'Đáp số đúng tuyệt đối.'
        : 'Đáp số này phải đúng tuyệt đối, không tính theo sai số phần trăm → trừ 15 điểm.'
      : acc === 15
        ? `Sai số tương đối ${pct(relErr)}% ≤ ${tol}% cho phép.`
        : Number.isFinite(relErr)
          ? `Sai số tương đối ${pct(relErr)}% vượt mức ${tol}% → trừ ${15 - acc} điểm. Nguyên nhân thường gặp: ít lần đo, đọc sai dụng cụ, chưa loại bỏ lần đo bất thường.`
          : 'Không xác định được sai số do thiếu kết quả → trừ 15 điểm.'
  });

  // 3. Quy trình
  const done = plugin.steps.filter((s) => input.completedSteps.includes(s.id));
  const missing = plugin.steps.filter((s) => !input.completedSteps.includes(s.id));
  const proc = plugin.steps.length ? Math.round((done.length / plugin.steps.length) * 20) : 20;
  criteria.push({
    id: 'process',
    label: 'Quy trình thí nghiệm',
    max: 20,
    earned: proc,
    explanation: missing.length
      ? `Bỏ qua ${missing.length} bước: ${missing.map((s) => `"${s.title}"`).join(', ')} → trừ ${20 - proc} điểm.`
      : `Hoàn thành đủ ${plugin.steps.length} bước theo đúng trình tự.`
  });

  // 4. Số lần đo
  const countRatio = Math.min(1, trials.length / Math.max(1, plugin.minTrials));
  const vary = varyProgress(plugin, trials);
  const varyRatio = vary ? Math.min(1, vary.distinct / Math.max(1, vary.min)) : 1;
  const tr = Math.round(Math.min(countRatio, varyRatio) * 10);
  criteria.push({
    id: 'trials',
    label: 'Số lần đo lặp lại',
    max: 10,
    earned: tr,
    explanation:
      tr === 10
        ? `Đã đo ${trials.length} lần (tối thiểu ${plugin.minTrials}) — đủ để tính giá trị trung bình và sai số.`
        : vary && varyRatio < countRatio
          ? vary.within
            ? `Mới đo ở ${vary.distinct}/${vary.min} giá trị khác nhau của "${vary.label}" với cùng một lựa chọn "${vary.within}" → trừ ${10 - tr} điểm. Cần đủ các giá trị này trong cùng một lựa chọn mới so sánh được.`
            : `Mới đo ở ${vary.distinct}/${vary.min} giá trị khác nhau của "${vary.label}" → trừ ${10 - tr} điểm. Cần đổi thông số này giữa các lần đo mới thấy được quy luật.`
          : `Chỉ đo ${trials.length}/${plugin.minTrials} lần → trừ ${10 - tr} điểm. Đo lặp nhiều lần giúp giảm sai số ngẫu nhiên.`
  });

  // 5. An toàn
  const req = plugin.ppeRequired;
  const missingPpe = req.filter((k) => !input.ppe[k]);
  const wornScore = req.length ? Math.round(((req.length - missingPpe.length) / req.length) * 10) : 10;
  const gateSkipped = !!input.ppeGateSkipped && req.length > 0;
  const ppeScore = gateSkipped ? Math.min(wornScore, 5) : wornScore;
  const incScore = Math.max(0, 5 - Math.round(input.incidentCount * 2.5));
  const safetyParts: string[] = [];
  if (missingPpe.length) safetyParts.push(`thiếu ${missingPpe.map((k) => PPE_NAMES[k]).join(', ')} (−${10 - wornScore}đ)`);
  if (gateSkipped && ppeScore < wornScore) safetyParts.push(`bỏ qua bước kiểm tra bảo hộ trước khi thao tác (−${wornScore - ppeScore}đ)`);
  if (input.incidentCount) safetyParts.push(`gây ${input.incidentCount} sự cố trong lúc làm (−${5 - incScore}đ)`);
  criteria.push({
    id: 'safety',
    label: 'An toàn phòng thí nghiệm',
    max: 15,
    earned: ppeScore + incScore,
    explanation: safetyParts.length ? `Trừ điểm vì ${safetyParts.join('; ')}.` : 'Trang bị bảo hộ đầy đủ, không gây sự cố.'
  });

  // 6. Kết luận
  const conc = keywordForm(input.conclusion.trim());
  const kws = plugin.conclusionKeywords;
  const hits = kws.filter((k) => keywordHit(k, input.conclusion));
  const lenScore = conc.length >= 40 ? 4 : conc.length >= 15 ? 2 : 0;
  const kwScore = kws.length ? Math.round((hits.length / kws.length) * 6) : conc.length >= 40 ? 6 : 0;
  const missKw = kws.filter((k) => !hits.includes(k));
  criteria.push({
    id: 'conclusion',
    label: 'Kết luận khoa học',
    max: 10,
    earned: lenScore + kwScore,
    explanation:
      lenScore + kwScore === 10
        ? 'Kết luận đầy đủ, dùng đúng thuật ngữ khoa học.'
        : [
            lenScore < 4 ? `Kết luận quá ngắn (${conc.length} ký tự, cần ≥ 40) → −${4 - lenScore}đ` : '',
            missKw.length ? `chưa nêu các ý: ${missKw.map((k) => `"${k}"`).join(', ')} → −${6 - kwScore}đ` : ''
          ]
            .filter(Boolean)
            .join('; ') + '.'
  });

  // 7. Đọc mặt khum
  if (plugin.meniscusSkill) {
    const e = input.meniscusErrorMl;
    const m = e === null ? 0 : e <= 0.05 ? 5 : e <= 0.1 ? 3 : 1;
    criteria.push({
      id: 'meniscus',
      label: 'Kĩ năng đọc mặt khum',
      max: 5,
      earned: m,
      explanation:
        e === null
          ? 'Chưa luyện tập đọc mặt khum chất lỏng → trừ 5 điểm.'
          : m === 5
            ? `Đọc chính xác (sai lệch ${e.toFixed(2)} mL): mắt đặt ngang đáy mặt khum của chất lỏng không màu trong bài luyện.`
            : `Sai lệch ${e.toFixed(2)} mL do sai số thị sai (ở bài luyện với chất lỏng không màu, mắt chưa ngang đáy mặt khum) → trừ ${5 - m} điểm.`
    });
  }

  const total = criteria.reduce((s, c) => s + c.earned, 0);
  return {
    total,
    max: 100,
    criteria,
    relativeErrorPercent: Number.isFinite(relErr) ? relErr : 999,
    trueValue,
    studentValue,
    rank: rankOf(total)
  };
}

/** Chấm một bộ câu hỏi trắc nghiệm: trả về số câu đúng và danh sách id ngộ nhận phát hiện được */
export function gradeQuiz(
  questions: Array<{ correctIndex: number; misconceptionId?: string }>,
  answers: number[]
): { score: number; max: number; misconceptions: string[] } {
  let score = 0;
  const mis = new Set<string>();
  questions.forEach((q, i) => {
    if (answers[i] === q.correctIndex) score++;
    else if (q.misconceptionId && answers[i] !== undefined && answers[i] >= 0) mis.add(q.misconceptionId);
  });
  return { score, max: questions.length, misconceptions: [...mis] };
}
