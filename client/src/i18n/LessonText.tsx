/**
 * i18n/LessonText.tsx — Chữ của bài học đặt lẫn trong một phần tử có chữ khác.
 * Đầu vào: bài học + câu chữ. Đầu ra: bài mặc định → chữ trần (bộ dịch ghép được cả câu); chữ giáo viên viết → <span data-no-i18n>.
 */
import type { LabPluginDef } from '../types/lab';
import { lessonMark } from './userText';

export function LessonText({ plugin, text }: { plugin: LabPluginDef | undefined; text: string }) {
  const mark = lessonMark(plugin, text);
  return 'data-no-i18n' in mark ? <span {...mark}>{text}</span> : <>{text}</>;
}
