/**
 * i18n/userText.ts — Đánh dấu chữ do học sinh / giáo viên viết để bộ dịch EN không đụng tới.
 * Đầu vào: tên, lớp, chữ trong bài học. Đầu ra: thuộc tính `data-no-i18n` để rải vào phần tử, hoặc câu đã bọc phần của người dùng.
 * Bài mặc định vẫn dịch bình thường. Bài tự tạo giữ nguyên toàn bộ; bài mặc định bị sửa đề chỉ giữ nguyên những câu đã sửa.
 */
import { BUILTIN_PLUGINS } from '../plugins/pluginRegistry';
import type { LabPluginDef } from '../types/lab';
import { isolate, ISOLATED } from './isolate';

export { isolate };

export type NoI18n = { 'data-no-i18n'?: '' };
export const NO_I18N: NoI18n = { 'data-no-i18n': '' };

/** Tên do ứng dụng tự đặt (không phải người dùng gõ) → vẫn dịch */
const APP_NAMES = new Set(['Khách', 'Khách dùng thử', 'Quản trị', 'Giáo viên', 'Tất cả']);
export const nameMark = (name: string): NoI18n => (APP_NAMES.has(name) ? {} : NO_I18N);
export const nameText = (name: string): string => (APP_NAMES.has(name) ? name : isolate(name));

/** Trường chứa mã, công thức máy tính… không phải chữ hiện cho người đọc */
const CODE_FIELDS = new Set(['id', 'key', 'solverId', 'sceneTemplate', 'source', 'subject', 'kind', 'action', 'x', 'y', 'unit', 'targetTag', 'highlight']);

function collect(value: unknown, out: Set<string>): Set<string> {
  if (typeof value === 'string') out.add(value.trim());
  else if (Array.isArray(value)) value.forEach((v) => collect(v, out));
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) if (!CODE_FIELDS.has(k)) collect(v, out);
  return out;
}

const cache = new WeakMap<LabPluginDef, string[]>();

/** Các câu do giáo viên viết trong bài, câu dài đứng trước; bài mặc định → rỗng */
function authoredStrings(plugin: LabPluginDef): string[] {
  const known = cache.get(plugin);
  if (known) return known;
  const original = BUILTIN_PLUGINS.find((p) => p.id === plugin.id);
  let list: string[] = [];
  if (original !== plugin) {
    const same = original ? collect(original, new Set()) : new Set<string>();
    list = [...collect(plugin, new Set())].filter((s) => /\p{L}{2}/u.test(s) && !same.has(s)).sort((a, b) => b.length - a.length);
  }
  cache.set(plugin, list);
  return list;
}

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Chỉ khớp trọn từ: nhãn "Nồng" không được cắt đôi chữ khác */
const finder = (list: string[]): RegExp => new RegExp(`(?<![\\p{L}\\p{N}])(?:${list.map(escapeRe).join('|')})(?![\\p{L}\\p{N}])`, 'giu');

/** Thuộc tính cho phần tử CHỈ chứa chữ của bài học (tên bài, nhãn thông số, câu hỏi…) */
export function lessonMark(plugin: LabPluginDef | undefined, text: string | undefined): NoI18n {
  if (!plugin || !text) return {};
  const list = authoredStrings(plugin);
  if (!list.length) return {};
  // Bài tự tạo: mọi chữ của bài đều do giáo viên viết. Bài sửa đề: chỉ những câu khác bản gốc.
  if (!BUILTIN_PLUGINS.some((p) => p.id === plugin.id)) return NO_I18N;
  return finder(list).test(text) ? NO_I18N : {};
}

/** Ô chỉ ghi tên bài của một bài nộp; máy không có bài đó thì hiện mã bài → cũng không dịch */
export function lessonNameMark(plugins: LabPluginDef[], id: string): NoI18n {
  const plugin = plugins.find((p) => p.id === id);
  return plugin ? lessonMark(plugin, plugin.shortTitle) : NO_I18N;
}

/** Phần tử có thể chứa chữ của giáo viên HOẶC chữ có sẵn của ứng dụng (chú thích dụng cụ, hướng dẫn mặc định) → chỉ đánh dấu khi đúng là chữ giáo viên viết */
export function authoredMark(plugin: LabPluginDef | undefined, text: string | undefined): NoI18n {
  const list = plugin && text ? authoredStrings(plugin) : [];
  return text && list.length && finder(list).test(text) ? NO_I18N : {};
}

/** Câu giao diện có chèn chữ của bài học → bọc riêng phần do giáo viên viết, phần khung câu vẫn dịch */
export function lessonText(plugin: LabPluginDef | undefined, sentence: string): string {
  const list = plugin ? authoredStrings(plugin) : [];
  if (!list.length || !sentence) return sentence;
  const re = finder(list);
  let out = '';
  let last = 0;
  const wrap = (s: string): string => s.replace(re, (m) => isolate(m));
  for (const m of sentence.matchAll(ISOLATED)) {
    out += wrap(sentence.slice(last, m.index)) + m[0];
    last = m.index + m[0].length;
  }
  return out + wrap(sentence.slice(last));
}
