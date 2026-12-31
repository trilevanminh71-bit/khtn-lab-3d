/**
 * domTranslator.ts — Lớp dịch giao diện chạy trên DOM (giống cách trình duyệt dịch trang).
 * Đầu vào: ngôn ngữ trong `useLangStore`. Đầu ra: khi chọn English, mọi nút chữ và thuộc tính
 * title / placeholder / aria-label / alt có trong từ điển được thay bằng tiếng Anh; chọn lại Tiếng Việt thì trả nguyên văn.
 * Ưu điểm: không phải sửa từng component; React cập nhật chữ (tiếng Việt) → MutationObserver dịch lại ngay.
 * Bỏ qua: ô nhập liệu, <script>/<style>, vùng soạn thảo và mọi phần tử có `data-no-i18n`.
 */
import { useLangStore, type Lang } from './useLangStore';

// 'label' là tên nhóm trong ô chọn (<optgroup>)
const ATTRS = ['title', 'placeholder', 'aria-label', 'alt', 'label'] as const;
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'CODE', 'PRE', 'CANVAS']);

/** Nguyên văn tiếng Việt và chữ mình đã ghi vào nút chữ (để phân biệt thay đổi do React với thay đổi do mình). */
interface TextRecord {
  orig: string;
  applied: string;
}
const textRecords = new WeakMap<Text, TextRecord>();
const attrRecords = new WeakMap<Element, Map<string, TextRecord>>();

let lang: Lang = 'vi';
/** Bộ dịch + từ điển (~150 KB) chỉ tải khi người dùng chọn English → người dùng tiếng Việt không phải tải thêm. */
let translateToEnglish: (s: string) => string = (s) => s;
let loaded: Promise<void> | null = null;
const loadTranslator = (): Promise<void> =>
  (loaded ??= import('./translate').then(
    (m) => {
      translateToEnglish = m.translateToEnglish;
    },
    (e: unknown) => {
      loaded = null; // cho phép thử tải lại ở lần bấm sau
      throw e;
    }
  ));
let observer: MutationObserver | null = null;

function skipped(el: Element | null): boolean {
  for (let e = el; e; e = e.parentElement) {
    if (SKIP_TAGS.has(e.tagName)) return true;
    if (e.hasAttribute('data-no-i18n') || (e as HTMLElement).isContentEditable) return true;
  }
  return false;
}

function writeText(node: Text, value: string): void {
  const rec = textRecords.get(node);
  if (rec) rec.applied = value;
  if (node.nodeValue !== value) node.nodeValue = value;
}

/** Lấy nguyên văn của nút chữ; nếu React vừa đổi chữ (khác chữ mình đã ghi) thì cập nhật nguyên văn. */
function originalOf(node: Text): string {
  const now = node.nodeValue ?? '';
  const rec = textRecords.get(node);
  if (!rec) {
    textRecords.set(node, { orig: now, applied: now });
    return now;
  }
  if (now !== rec.applied) {
    rec.orig = now;
    rec.applied = now;
  }
  return rec.orig;
}

/**
 * React tách JSX `Còn {n} lần` thành nhiều nút chữ liền nhau. Khi phần tử chỉ chứa nút chữ, ghép lại để dịch cả câu
 * (đúng trật tự tiếng Anh), ghi bản dịch vào nút đầu và để trống các nút sau.
 */
function translateGroup(parent: Element): boolean {
  const nodes = Array.from(parent.childNodes);
  if (nodes.length < 2 || !nodes.every((n) => n.nodeType === Node.TEXT_NODE)) return false;
  const texts = nodes.map((n) => originalOf(n as Text));
  const joined = texts.join('');
  const en = translateToEnglish(joined);
  if (en === joined) return false;
  nodes.forEach((n, i) => writeText(n as Text, i === 0 ? en : ''));
  return true;
}

function processText(node: Text): void {
  // Tiếng Việt: chỉ cần trả nguyên văn cho các nút đã từng dịch
  if (lang === 'vi' && !textRecords.has(node)) return;
  const parent = node.parentElement;
  if (!parent || skipped(parent)) return;
  if (lang === 'en' && translateGroup(parent)) return;
  // Trường hợp nhóm không dịch được cả câu: dịch từng nút (nút đã bị để trống thì trả lại nguyên văn trước)
  const nodes = parent.childNodes.length > 1 && Array.from(parent.childNodes).every((n) => n.nodeType === Node.TEXT_NODE)
    ? (Array.from(parent.childNodes) as Text[])
    : [node];
  for (const n of nodes) {
    const orig = originalOf(n);
    writeText(n, lang === 'en' ? translateToEnglish(orig) : orig);
  }
}

function processAttrs(el: Element): void {
  // Ô nhập liệu: không đụng giá trị nhưng vẫn dịch placeholder / title / aria-label của chính ô đó
  if (el.hasAttribute('data-no-i18n') || skipped(el.parentElement)) return;
  for (const name of ATTRS) {
    const now = el.getAttribute(name);
    if (now === null) continue;
    let map = attrRecords.get(el);
    if (!map) {
      map = new Map();
      attrRecords.set(el, map);
    }
    let rec = map.get(name);
    if (!rec || now !== rec.applied) {
      rec = { orig: now, applied: now };
      map.set(name, rec);
    }
    const next = lang === 'en' ? translateToEnglish(rec.orig) : rec.orig;
    rec.applied = next;
    if (now !== next) el.setAttribute(name, next);
  }
}

function processTree(root: Node): void {
  if (root.nodeType === Node.TEXT_NODE) {
    processText(root as Text);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  processAttrs(el);
  if (skipped(el)) return;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => {
      if (n.nodeType === Node.ELEMENT_NODE) {
        const e = n as Element;
        if (e.hasAttribute('data-no-i18n')) return NodeFilter.FILTER_REJECT;
        if (SKIP_TAGS.has(e.tagName)) {
          processAttrs(e);
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) processText(n as Text);
    else processAttrs(n as Element);
  }
}

function onMutations(list: MutationRecord[]): void {
  for (const m of list) {
    if (m.type === 'characterData') processText(m.target as Text);
    else if (m.type === 'attributes') processAttrs(m.target as Element);
    else m.addedNodes.forEach(processTree);
  }
}

async function applyLang(next: Lang): Promise<void> {
  if (next === 'en') await loadTranslator();
  // Người dùng có thể đã bấm đổi lại trong lúc đang tải từ điển
  if (useLangStore.getState().lang !== next) return;
  lang = next;
  document.documentElement.lang = next;
  processTree(document.body);
  const titleRec = document.title;
  if (next === 'en') {
    document.documentElement.dataset.viTitle ??= titleRec;
    document.title = translateToEnglish(document.documentElement.dataset.viTitle);
  } else if (document.documentElement.dataset.viTitle) {
    document.title = document.documentElement.dataset.viTitle;
  }
}

/** Gắn bộ dịch một lần lúc khởi động (main.tsx). Luôn theo dõi DOM để chuyển ngôn ngữ tức thì, không cần tải lại trang. */
export function installDomTranslator(): void {
  if (observer || typeof document === 'undefined') return;
  observer = new MutationObserver(onMutations);
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: [...ATTRS]
  });
  void applyLang(useLangStore.getState().lang);
  useLangStore.subscribe((s, prev) => {
    if (s.lang !== prev.lang) void applyLang(s.lang);
  });
}
