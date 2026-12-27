/**
 * translate.ts — Bộ máy dịch thuần (không đụng DOM, test được bằng Vitest).
 * Đầu vào: một chuỗi giao diện tiếng Việt (có thể kèm khoảng trắng đầu/cuối, số liệu, tên bài).
 * Đầu ra: chuỗi tiếng Anh theo `EN_DICTIONARY`; không tìm thấy thì trả lại nguyên văn.
 * Cách khớp: (1) trùng khít sau khi chuẩn hóa khoảng trắng; (2) mẫu có chỗ trống {n} — phần điền vào
 *  được dịch tiếp nếu cũng có trong từ điển (ví dụ tên bài trong "Đã mở lại bài "{0}".").
 */
import { EN_DICTIONARY } from './enDictionary';

/** Có chữ cái tiếng Việt có dấu → chắc chắn là chữ tiếng Việt chưa dịch. */
const VI_LETTER = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;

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
  if (literal < 2) continue;
  patterns.push({ re: new RegExp(`${src}$`, 's'), en, order, literal, anchor, wordOnly: !/[•·:()[\]/|–—"“”]/.test(vi.replace(/\{\d+\}/g, '')) });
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
    if (up !== undefined) return /^[A-Z][a-z]/.test(up) ? up.charAt(0).toLowerCase() + up.slice(1) : up;
  }
  // Danh sách trong ngoặc kép: "Bật bơm đệm khí", "Đặt cổng quang điện"
  if (/^"[^"]+"(?:, "[^"]+")*$/.test(text)) {
    const items = translateParts(text.slice(1, -1).split('", "'), '", "', depth);
    if (items !== null) return `"${items}"`;
  }
  // "Thời gian t (s)", "Bước 5/5 (chưa tới)": dịch riêng phần tên và phần trong ngoặc
  const paren = /^(.+?) \(([^()]+)\)$/.exec(text);
  if (paren) {
    const head = exact.get(paren[1]);
    if (head !== undefined) return `${head} (${translateCore(paren[2], depth + 1) ?? paren[2]})`;
    // "S: +6 (trong gốc SO₄)": phần trước ngoặc chỉ là kí hiệu, số → giữ nguyên, dịch phần trong ngoặc
    if (!VI_LETTER.test(paren[1])) {
      const inner = translateCore(paren[2], depth + 1);
      if (inner !== null) return `${paren[1]} (${inner})`;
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
      const inner = translateCore(normalize(raw), depth + 1);
      if (inner === null && p.literal < SHORT_LITERAL && (p.order.length === 1 || p.wordOnly) && VI_LETTER.test(raw)) ok = false;
      values[slot] = inner ?? raw;
    });
    if (!ok) continue;
    return p.en.replace(/\{(\d+)\}/g, (_s, n: string) => values[Number(n)] ?? '');
  }
  // Danh sách tên ngắn: "kính bảo hộ, găng tay"
  if (text.includes(', ') && VI_LETTER.test(text)) return translateParts(text.split(', '), ', ', depth);
  return null;
}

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
  // Chú giải nhiều dòng (title ghép bằng xuống dòng) → dịch từng dòng; câu JSX bị ngắt dòng thì không dòng nào khớp, dịch cả câu
  const done = (body.includes('\n') ? translateParts(body.split(/\s*\n\s*/), '\n', 0) : null) ?? translateCore(normalize(body), 0);
  const out = done === null ? raw : lead + done + tail;
  if (cache.size > 8000) cache.clear();
  cache.set(raw, out);
  return out;
}

/** Chuỗi có bản dịch hay không (dùng cho kiểm thử độ phủ). */
export function hasEnglish(raw: string): boolean {
  return translateToEnglish(raw) !== raw;
}
