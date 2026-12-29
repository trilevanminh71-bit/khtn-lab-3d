/**
 * translate.ts — Bộ máy dịch thuần (không đụng DOM, test được bằng Vitest).
 * Đầu vào: một chuỗi giao diện tiếng Việt (có thể kèm khoảng trắng đầu/cuối, số liệu, tên bài).
 * Đầu ra: chuỗi tiếng Anh theo `EN_DICTIONARY`; không tìm thấy thì trả lại nguyên văn.
 * Cách khớp: (1) trùng khít sau khi chuẩn hóa khoảng trắng; (2) mẫu có chỗ trống {n} — phần điền vào
 *  được dịch tiếp nếu cũng có trong từ điển (ví dụ tên bài trong "Đã mở lại bài "{0}".").
 * Chỗ trống chứa tên người, lớp, tên bàn thí nghiệm khai báo trong `VERBATIM_HOLES` thì giữ nguyên.
 */
import { EN_DICTIONARY } from './enDictionary';
import { APP_NAMES } from './appNames';

/** Có chữ cái tiếng Việt có dấu → chắc chắn là chữ tiếng Việt chưa dịch. */
const VI_LETTER = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;

/** Chỗ trống phải giữ nguyên: từ khóa kết luận (bộ chấm so khớp chữ tiếng Việt học sinh viết) và chữ người dùng tự đặt (tên, lớp, tên bàn) */
const VERBATIM_HOLES: Record<string, number[]> = {
  'chưa nêu các ý: {0} → −{1}đ': [0],
  'Xem bài của {0}': [0],
  'Tài khoản: {0}': [0],
  'Bài của {0}': [0],
  'Ẩn tài khoản {0}': [0],
  'Xóa tài khoản {0}?': [0],
  'Đã thêm tài khoản {0}.': [0],
  'Đã cập nhật tài khoản {0}.': [0],
  'Chào {0}! Đã mở Cổng giáo viên.': [0],
  'Xin chào {0} ({1}, mã {2})! Mỗi em có bộ số liệu riêng, không trùng với bạn.': [0, 1, 2],
  '{0} • Lớp {1} • Mã {2}': [0, 1, 2],
  'Lớp {0} • Mã HS {1}': [0, 1],
  'Lớp {0}': [0],
  'lớp {0}': [0],
  '{0} — {1}': [0],
  'Mở bàn "{0}"?': [0],
  'Mở bàn {0}': [0],
  'Gửi bàn {0}': [0],
  'Xóa bàn {0}': [0],
  'Mã QR bàn {0}': [0],
  'Xóa "{0}" khỏi máy này. Không thể hoàn tác (đường link đã gửi cho bạn vẫn mở được).': [0],
  'Đã lưu bàn "{0}" — xem ở mục 2.': [0],
  'Đã cập nhật bàn "{0}".': [0],
  'Đã mở kịch bản "{0}" ({1} dụng cụ).': [0]
};
/** Mẫu mở đầu bằng từ thông dụng: chỉ nhận khi chỗ trống đúng dạng này, nếu không sẽ dịch lẫn vào câu học sinh viết
 *  ("Trong NO₃⁻: O: −2" là bước tính số oxi hóa; "Trong thí nghiệm này: …" là câu của học sinh) */
const HOLE_SHAPES: Record<string, Record<number, RegExp>> = {
  'Trong {0}: {1}': { 0: /^[A-Z([][A-Za-z0-9₀-₉⁰¹²³⁴-⁹⁺⁻()[\]·]*$/ },
  // Ô chọn giáo viên: "Cô Lan — Vật lí, Hóa học"
  '{0} — {1}': { 1: /^(Vật lí|Hóa học|Sinh học)(, (Vật lí|Hóa học|Sinh học))*$/ }
};
/** Từ đứng đầu bản dịch phải giữ chữ hoa khi nằm giữa câu */
const PROPER = /^(Newton|Ohm|Hooke|Hake|Hess|Carnoy|Gram|Lugol|Archimedes|Stokes|Avogadro|Celsius|Kelvin|Vietnam|Vietnamese|English|Excel|Gemini)\b/;

interface Pattern {
  re: RegExp;
  en: string;
  /** Thứ tự chỗ trống {n} xuất hiện trong câu tiếng Việt. */
  order: number[];
  /** Số kí tự cố định (không tính khoảng trắng) — mẫu dài hơn được thử trước, mẫu quá ngắn bị loại. */
  literal: number;
  /** Phần cố định chỉ là chữ (không có dấu phân cách) → dễ khớp nhầm giữa câu. */
  wordOnly: boolean;
  /** Đoạn cố định dài nhất — câu không chứa đoạn này thì khỏi chạy regex (nhanh hơn nhiều khi từ điển lớn). */
  anchor: string;
  verbatim: number[];
  shapes: Record<number, RegExp>;
}

const normalize = (s: string): string => s.replace(/\s+/g, ' ').trim();
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const exact = new Map<string, string>();
const patterns: Pattern[] = [];

for (const [vi, en] of Object.entries(EN_DICTIONARY)) {
  if (!/\{\d+\}/.test(vi)) {
    exact.set(normalize(vi), en);
    continue;
  }
  let src = '^';
  let literal = 0;
  const order: number[] = [];
  let anchor = '';
  for (const part of vi.split(/(\{\d+\})/)) {
    const m = /^\{(\d+)\}$/.exec(part);
    if (m) {
      src += '(.+?)';
      order.push(Number(m[1]));
    } else {
      src += escapeRe(part);
      if (part.length > anchor.length) anchor = part;
      literal += part.replace(/\s/g, '').length;
    }
  }
  // Mẫu gần như chỉ toàn chỗ trống ("{0} {1}") sẽ khớp nhầm mọi câu → bỏ
  if (literal < 2 && !HOLE_SHAPES[vi]) continue;
  patterns.push({ re: new RegExp(`${src}$`, 's'), en, order, literal, anchor, verbatim: VERBATIM_HOLES[vi] ?? [], shapes: HOLE_SHAPES[vi] ?? {}, wordOnly: !/[•·:()[\]/|–—"“”]/.test(vi.replace(/\{\d+\}/g, '')) });
}
patterns.sort((a, b) => b.literal - a.literal);

/** Mẫu một chỗ trống có phần cố định ngắn hơn ngưỡng này chỉ dùng khi phần điền vào không còn chữ tiếng Việt chưa dịch
 *  (mẫu nhiều chỗ trống như "{0} • Lớp {1} • Mã {2}" đủ đặc trưng nên vẫn nhận tên học sinh có dấu). */
const SHORT_LITERAL = 10;
const cache = new Map<string, string>();

/** Dịch từng phần của một dãy; còn phần tiếng Việt chưa dịch được thì trả null để giữ nguyên cả câu */
function translateParts(parts: string[], sep: string, depth: number): string | null {
  const out = parts.map((p) => translateCore(p, depth + 1) ?? (VI_LETTER.test(p) ? null : p));
  return out.includes(null) ? null : out.join(sep);
}

function translateCore(text: string, depth: number): string | null {
  const hit = exact.get(text);
  if (hit !== undefined) return hit;
  if (depth > 3) return null;
  // Dòng chú thích "— …" và câu ghi thêm dấu chấm cuối: tra phần còn lại
  if (text.startsWith('— ')) {
    const rest = translateCore(text.slice(2), depth + 1);
    if (rest !== null) return `— ${rest}`;
  }
  const noDot = text.endsWith('.') ? exact.get(text.slice(0, -1)) : undefined;
  if (noDot !== undefined) return `${noDot}.`;
  // Tên đại lượng viết thường giữa câu ("Chưa nhập điện trở trong r của pin.") → tra dạng viết hoa đầu câu
  if (depth > 0) {
    const up = exact.get(text.charAt(0).toLocaleUpperCase('vi-VN') + text.slice(1));
    // Kí hiệu (MnO₂, pH) và tên riêng (Newton's…) không viết thường
    if (up !== undefined) return /^[A-Z][a-z]+(?![A-Za-z0-9₀-₉'’])/.test(up) && !PROPER.test(up) ? up.charAt(0).toLowerCase() + up.slice(1) : up;
  }
  // Danh sách trong ngoặc kép: "Bật bơm đệm khí", "Đặt cổng quang điện"
  if (/^"[^"]+"(?:, "[^"]+")*$/.test(text)) {
    const items = translateParts(text.slice(1, -1).split('", "'), '", "', depth);
    if (items !== null) return `"${items}"`;
  }
  // "Thời gian t (s)", "Bước 5/5 (chưa tới)": dịch riêng phần tên và phần trong ngoặc
  // Phần trong ngoặc chưa dịch được thì để các mẫu cụ thể hơn thử trước, cuối cùng mới dùng bản dịch nửa vời
  let half: string | null = null;
  const paren = /^(.+?) \(([^()]+)\)$/.exec(text);
  if (paren) {
    const head = exact.get(paren[1]);
    if (head !== undefined) {
      const note = translateCore(paren[2], depth + 1);
      if (note !== null || !VI_LETTER.test(paren[2])) return `${head} (${note ?? paren[2]})`;
      half = `${head} (${paren[2]})`;
    }
  }
  // Nhiều ý ghép bằng "; " (nhận xét trên phiếu, tóm tắt số liệu): dịch từng ý khi mọi ý đều dịch được
  if (text.includes('; ') && VI_LETTER.test(text)) {
    const end = text.endsWith('.') ? '.' : '';
    const joined = translateParts((end ? text.slice(0, -1) : text).split('; '), '; ', depth);
    if (joined !== null) return joined + end;
  }
  for (const p of patterns) {
    if (!text.includes(p.anchor)) continue;
    const m = p.re.exec(text);
    if (!m) continue;
    const values: string[] = [];
    let ok = true;
    p.order.forEach((slot, i) => {
      const raw = m[i + 1];
      values[slot] = raw;
      if (p.shapes[slot] && !p.shapes[slot].test(raw)) ok = false;
      if (!ok || (p.verbatim.includes(slot) && !APP_NAMES.has(raw))) return;
      const inner = translateCore(normalize(raw), depth + 1);
      if (inner === null && p.literal < SHORT_LITERAL && (p.order.length === 1 || p.wordOnly) && VI_LETTER.test(raw)) ok = false;
      values[slot] = inner ?? raw;
    });
    if (!ok) continue;
    return p.en.replace(/\{(\d+)\}/g, (_s, n: string) => values[Number(n)] ?? '');
  }
  // "S: +6 (trong gốc SO₄)": phần trước ngoặc chỉ là kí hiệu, số → giữ nguyên, dịch phần trong ngoặc.
  // Đứng sau các mẫu vì phần trước có thể là từ tiếng Việt không dấu ("Trong NO₃⁻: O: −2 (…)")
  if (paren && !VI_LETTER.test(paren[1])) {
    const inner = translateCore(paren[2], depth + 1);
    if (inner !== null) return `${translateCore(paren[1], depth + 1) ?? paren[1]} (${inner})`;
  }
  // Câu ghép kết thúc bằng dấu chấm trong khi mẫu không có: "Kết luận quá ngắn (…) → −2đ."
  if (text.endsWith('.')) {
    const rest = translateCore(text.slice(0, -1), depth + 1);
    if (rest !== null) return `${rest}.`;
  }
  // Danh sách tên ngắn nằm trong câu: "thiếu kính bảo hộ, găng tay". Cả chuỗi chỉ là danh sách thì có thể là chữ học sinh viết
  // ("nhiệt độ, nồng độ", "Đạt, 10A1") → chỉ nhận khi mọi mục là nhãn nhiều từ viết hoa của giao diện ("Vật lí, Hóa học")
  if (text.includes(', ') && VI_LETTER.test(text)) {
    const parts = text.split(', ');
    if (depth > 0 || parts.every((p) => /^\p{Lu}.* /u.test(p) && exact.has(p))) return translateParts(parts, ', ', depth);
  }
  return half;
}

/** Chú giải nhiều dòng (title ghép bằng xuống dòng) → dịch từng dòng; câu JSX bị ngắt dòng thì không dòng nào khớp, dịch cả câu */
const translateBody = (body: string): string | null =>
  (body.includes('\n') ? translateParts(body.split(/\s*\n\s*/), '\n', 0) : null) ?? translateCore(normalize(body), 0);

/** Dịch một chuỗi sang tiếng Anh, giữ nguyên khoảng trắng đầu/cuối. Không có bản dịch → trả nguyên văn. */
export function translateToEnglish(raw: string): string {
  // Chuỗi không dấu (vd "VD: 10T2") vẫn tra trùng khít / mẫu; chuỗi chỉ có số, kí hiệu thì bỏ qua nhanh
  if (!/[A-Za-zÀ-ỹ]{2}/.test(raw)) return raw;
  const cached = cache.get(raw);
  if (cached !== undefined) return cached;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw);
  const lead = m?.[1] ?? '';
  const body = m?.[2] ?? raw;
  const tail = m?.[3] ?? '';
  const done = translateBody(body);
  const out = done === null ? raw : lead + done + tail;
  if (cache.size > 8000) cache.clear();
  cache.set(raw, out);
  return out;
}

/** Chuỗi có bản dịch hay không (dùng cho kiểm thử độ phủ). */
export function hasEnglish(raw: string): boolean {
  return translateToEnglish(raw) !== raw;
}
