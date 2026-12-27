/**
 * i18n/userText.ts — Đánh dấu chữ do học sinh / giáo viên viết để bộ dịch EN không đụng tới.
 * Đầu vào: tên, lớp, chữ trong bài học. Đầu ra: thuộc tính `data-no-i18n` để rải vào phần tử chỉ chứa chữ đó.
 * Không sửa nội dung chữ. Tên nằm trong câu ghép (thông báo, aria-label) do `VERBATIM_HOLES` của translate.ts giữ nguyên;
 * chữ của bài học nằm trong câu ghép không được bảo vệ (có thể bị dịch) để không làm hỏng câu của ứng dụng.
 * Bài mặc định vẫn dịch bình thường. Bài tự tạo giữ nguyên toàn bộ; bài mặc định bị sửa đề chỉ giữ nguyên những câu đã sửa.
 */
import { BUILTIN_PLUGINS } from '../plugins/pluginRegistry';
import type { LabPluginDef } from '../types/lab';
import { APP_NAMES } from './appNames';

export type NoI18n = { 'data-no-i18n'?: '' };
export const NO_I18N: NoI18n = { 'data-no-i18n': '' };

export const nameMark = (name: string): NoI18n => (APP_NAMES.has(name) ? {} : NO_I18N);

/** Mã, công thức máy tính, và các trường không hiện thành một phần tử riêng */
const SKIPPED_FIELDS = new Set(['id', 'key', 'solverId', 'sceneTemplate', 'source', 'subject', 'kind', 'action', 'x', 'y', 'unit', 'targetTag', 'highlight', 'conclusionKeywords', 'chapter', 'tags', 'sceneOptions']);

function collect(value: unknown, out: Set<string>): Set<string> {
  if (typeof value === 'string') out.add(value.trim());
  else if (Array.isArray(value)) value.forEach((v) => collect(v, out));
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) if (!SKIPPED_FIELDS.has(k)) collect(v, out);
  return out;
}

const cache = new WeakMap<LabPluginDef, Set<string>>();

/** Các câu do giáo viên viết trong bài; bài mặc định → rỗng */
function authoredStrings(plugin: LabPluginDef): Set<string> {
  const known = cache.get(plugin);
  if (known) return known;
  const original = BUILTIN_PLUGINS.find((p) => p.id === plugin.id);
  const out = original === plugin ? new Set<string>() : collect(plugin, new Set());
  if (original && original !== plugin) for (const s of collect(original, new Set())) out.delete(s);
  cache.set(plugin, out);
  return out;
}

/** Phần tử có thể chứa chữ của giáo viên HOẶC chữ có sẵn của ứng dụng → chỉ đánh dấu khi trùng khít một câu giáo viên viết ("nhãn" hoặc "nhãn (đơn vị)") */
export function authoredMark(plugin: LabPluginDef | undefined, text: string | undefined): NoI18n {
  if (!plugin || !text) return {};
  const list = authoredStrings(plugin);
  const t = text.trim();
  return list.has(t) || list.has(t.replace(/ \([^()]*\)$/, '')) ? NO_I18N : {};
}

/** Phần tử CHỈ chứa chữ của bài học (tên bài, nhãn thông số, câu hỏi…): bài tự tạo giữ nguyên hết, bài sửa đề chỉ giữ câu khác bản gốc */
export function lessonMark(plugin: LabPluginDef | undefined, text: string | undefined): NoI18n {
  if (!plugin || !text) return {};
  return BUILTIN_PLUGINS.some((p) => p.id === plugin.id) ? authoredMark(plugin, text) : NO_I18N;
}

/** Ô chỉ ghi tên bài của một bài nộp; máy không có bài đó thì hiện mã bài → cũng không dịch */
export function lessonNameMark(plugins: LabPluginDef[], id: string): NoI18n {
  const plugin = plugins.find((p) => p.id === id);
  return plugin ? lessonMark(plugin, plugin.shortTitle) : NO_I18N;
}
