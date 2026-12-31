/**
 * components/AssignmentCard.tsx — Thẻ "Bài được giao" khi học sinh mở link: tên bài, lớp, hạn nộp, lời dặn.
 *  - Ở sảnh: nhắc đăng nhập (ô Lớp đã được điền sẵn).
 *  - Trong Phòng Lab: đúng lớp thì tự mở bài một lần (nháp các bài khác giữ nguyên, bài kiểm tra đầu giờ và bảo hộ
 *    vẫn như cũ); khác lớp thì hỏi đổi tài khoản; máy không có bài đó thì cho chọn bài khác.
 * Chữ lấy từ link chỉ hiện dưới dạng chữ thuần.
 */
import { useEffect, useState } from 'react';
import { ClipboardList, X } from 'lucide-react';
import { useLabStore } from '../store/useLabStore';
import { assignmentStep, useAssignmentStore } from '../store/useAssignmentStore';
import { reloadPlugins } from '../services/appServices';
import { openLesson } from '../utils/openLesson';
import { dueState, formatDue } from '../utils/assignment';
import { lessonMark, NO_I18N } from '../i18n/userText';

const st = useLabStore.getState;

/** Đưa em vào bài được giao; việc đang làm dở ở bài khác được lưu trước khi chuyển */
async function enterAssigned(id: string): Promise<void> {
  useAssignmentStore.getState().markOpened();
  st().setSandbox(false);
  st().setModeChooser(false);
  st().closeModal();
  if (st().lessonPicked && st().plugin.id === id) return;
  await st().flushDraft();
  await openLesson(id);
}

export function AssignmentCard({ placement }: { placement: 'lobby' | 'lab' }) {
  const pending = useAssignmentStore((s) => s.pending);
  const broken = useAssignmentStore((s) => s.broken);
  const opened = useAssignmentStore((s) => s.opened);
  const dismiss = useAssignmentStore((s) => s.dismiss);
  const plugins = useLabStore((s) => s.plugins);
  const plugin = useLabStore((s) => s.plugin);
  const lessonPicked = useLabStore((s) => s.lessonPicked);
  const classCode = useLabStore((s) => s.session?.classCode ?? null);
  const lesson = plugins.find((p) => p.id === pending?.pluginId);
  // Bài tự soạn nằm trong IndexedDB, nạp sau khi trang mở → nạp xong mới kết luận "máy không có bài này"
  const [checkedFor, setCheckedFor] = useState<typeof pending>(null);
  const checked = pending !== null && checkedFor === pending;
  useEffect(() => {
    if (!pending) return;
    let live = true;
    void reloadPlugins().then(() => {
      if (live) setCheckedFor(pending);
    });
    return () => {
      live = false;
    };
  }, [pending]);

  const step = assignmentStep({ pending, classCode, known: !!lesson, opened });
  useEffect(() => {
    if (placement !== 'lab' || !pending || !checked) return;
    if (step === 'open') void enterAssigned(pending.pluginId);
    // Hộp "Chọn cách làm" che mất lời giải thích
    else if (step === 'unknown' || step === 'mismatch') st().setModeChooser(false);
  }, [placement, pending, checked, step]);

  if (!pending && !broken) return null;

  const due = pending ? dueState(pending.due) : 'none';
  return (
    <section
      aria-label="Bài được giao"
      className={`no-print flex items-start gap-2 border-emerald-600 bg-slate-900 text-sm ${placement === 'lab' ? 'max-h-[30vh] overflow-y-auto border-b px-3 py-1.5' : 'mb-4 rounded-xl border-2 p-3'}`}
    >
      <ClipboardList size={18} className="mt-0.5 shrink-0 text-emerald-500" aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-0.5" role="status">
        {!pending ? (
          <p>Link giao bài bị lỗi hoặc không đầy đủ. Em nhờ thầy cô gửi lại, hoặc tự chọn bài.</p>
        ) : (
          <>
            <p>
              <b>Bài được giao: </b>
              {lesson ? <span className="font-semibold" {...lessonMark(lesson, lesson.shortTitle)}>{lesson.shortTitle}</span> : <span className="font-mono" {...NO_I18N}>{pending.pluginId}</span>}
            </p>
            <p className="text-xs text-slate-400">
              <span>{`Lớp ${pending.classCode}`}</span>
              {pending.due && <span> · </span>}
              {pending.due && <span>{`Hạn nộp: ${formatDue(pending.due)}`}</span>}
            </p>
            {due === 'overdue' && <p className="text-xs font-semibold text-amber-300">Đã quá hạn, em vẫn làm và nộp được.</p>}
            {due === 'today' && <p className="text-xs font-semibold text-amber-300">Hạn nộp là hôm nay.</p>}
            {pending.note && (
              <p className="break-words">
                <b>Lời dặn: </b>
                <span {...NO_I18N}>{pending.note}</span>
              </p>
            )}
            {placement === 'lobby' && <p className="text-xs">Điền họ tên rồi bấm “Vào phòng thí nghiệm” là tới thẳng bài này.</p>}
            {checked && step === 'unknown' && <p className="text-amber-300">Máy này không có bài được giao (có thể là bài thầy cô tự soạn trên máy khác). Em chọn bài khác hoặc hỏi lại thầy cô.</p>}
            {placement === 'lab' && step === 'mismatch' && <p className="text-amber-300">{`Bài này giao cho lớp ${pending.classCode}, em đang đăng nhập lớp ${classCode}.`}</p>}
          </>
        )}
        {placement === 'lab' && (
          <div className="flex flex-wrap gap-2 empty:hidden">
            {(broken || (checked && step === 'unknown')) && (
              <button type="button" className="btn min-h-[40px]" onClick={() => st().openLessons(plugin.subject)}>Chọn bài khác</button>
            )}
            {(step === 'mismatch' || step === 'login') && (
              <button type="button" className="btn-primary min-h-[40px]" onClick={() => st().openLobby('student')}>{step === 'login' ? 'Đăng nhập' : 'Đổi tài khoản'}</button>
            )}
            {pending && lesson && (step === 'mismatch' || (step === 'info' && !(lessonPicked && plugin.id === lesson.id))) && (
              <button type="button" className="btn min-h-[40px]" onClick={() => void enterAssigned(pending.pluginId)}>Mở bài này</button>
            )}
          </div>
        )}
      </div>
      <button type="button" className="btn min-h-[40px] min-w-[40px] shrink-0 px-2" onClick={dismiss} aria-label="Đóng thông tin bài được giao" title="Đóng">
        <X size={16} aria-hidden="true" />
      </button>
    </section>
  );
}
