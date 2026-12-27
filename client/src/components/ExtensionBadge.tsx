/**
 * components/ExtensionBadge.tsx — Nhãn nhỏ "Mở rộng" cạnh tên bài ngoài chương trình lớp 10.
 * Di chuột / giữ ngón tay để xem nguồn (sgkRef). Không hiện gì với bài lớp 10 thường.
 */
import { isExtensionLesson } from '../utils/lessonMeta';
import type { LabPluginDef } from '../types/lab';
import { lessonText } from '../i18n/userText';

export function ExtensionBadge({ plugin, className = '' }: { plugin: LabPluginDef; className?: string }) {
  if (!isExtensionLesson(plugin)) return null;
  const ref = lessonText(plugin, plugin.sgkRef);
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full border border-amber-500 bg-amber-500/15 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-amber-300 ${className}`} title={ref} aria-label={`Bài mở rộng: ${ref}`}>
      Mở rộng
    </span>
  );
}
