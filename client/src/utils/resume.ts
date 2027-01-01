/**
 * utils/resume.ts — Bản nháp nào còn làm tiếp được.
 * Đầu vào: nháp của tài khoản đang dùng (mới nhất trước) và danh sách bài. Đầu ra: nháp làm tiếp được kèm bài của nó.
 * Ý nghĩa: nháp chưa làm gì, nháp của phiên bản bài cũ (thông số đã đổi) hay của bài không còn thì không mời làm tiếp.
 */
import type { DraftRecord, LabPluginDef } from '../types/lab';

export function canResume(d: DraftRecord, p: LabPluginDef | undefined): boolean {
  return !!p && (d.pluginVersion ?? 1) === p.version && (d.trials.length > 0 || d.completedSteps.length > 0);
}

export function latestResumable(drafts: DraftRecord[], plugins: LabPluginDef[]): { draft: DraftRecord; plugin: LabPluginDef } | undefined {
  for (const draft of drafts) {
    const plugin = plugins.find((p) => p.id === draft.pluginId);
    if (plugin && canResume(draft, plugin)) return { draft, plugin };
  }
  return undefined;
}
