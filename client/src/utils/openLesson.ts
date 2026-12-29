/**
 * utils/openLesson.ts — Mở một bài theo mã: còn bản nháp đúng phiên bản thì làm tiếp, không thì mở mới.
 * Đầu vào: mã bài. Đầu ra: phòng Lab chuyển sang bài đó (mở mới khi còn nháp sẽ bị tự lưu ghi đè, mất số liệu).
 */
import { useLabStore } from '../store/useLabStore';
import { loadDraft } from '../offline/db';
import { accountIdOf } from './accountKey';

export async function openLesson(id: string): Promise<void> {
  const st = useLabStore.getState;
  const d = await loadDraft(accountIdOf(st().session), id).catch(() => undefined);
  const p = st().plugins.find((x) => x.id === id);
  if (d && p && (d.pluginVersion ?? 1) === p.version && (d.trials.length > 0 || d.completedSteps.length > 0)) st().resumeDraft(d);
  else st().loadPlugin(id);
}
