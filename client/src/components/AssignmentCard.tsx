/**
 * components/AssignmentCard.tsx — Thẻ "Bài được giao" khi học sinh mở link: tên bài, lớp, hạn nộp, lời dặn.
 *  - Ở sảnh: nhắc đăng nhập (ô Lớp đã được điền sẵn).
 *  - Trong Phòng Lab: đúng lớp thì tự mở bài một lần cho người vừa đăng nhập; tên còn nhớ từ trước (máy dùng chung)
 *    thì ghi rõ đang làm với tên nào và hỏi trước (nháp các bài khác giữ nguyên, bài kiểm tra đầu giờ và bảo hộ
 *    vẫn như cũ); khác lớp thì hỏi đổi tài khoản; máy không có bài đó thì cho chọn bài khác.
 *    Đã vào đúng bài → thẻ thu còn một dòng (tên bài, hạn) để không đẩy nút chính ra khỏi màn điện thoại;
 *    lời dặn mở khi bấm. Đã nộp bài được giao thì thẻ ghi rõ, để tải lại không tưởng là chưa nộp.
 * Chữ lấy từ link chỉ hiện dưới dạng chữ thuần.
 */
import { useEffect, useState } from 'react';
import { ClipboardList, X } from 'lucide-react';
import { useLabStore } from '../store/useLabStore';
import { assignmentStep, useAssignmentStore } from '../store/useAssignmentStore';
import { reloadPlugins } from '../services/appServices';
import { listSubmissionsOf } from '../offline/db';
import { openLesson } from '../utils/openLesson';
import { submittedSince } from '../utils/assignmentList';
import { dueState, formatDue } from '../utils/assignment';
import { accountIdOf } from '../utils/accountKey';
import { lessonMark, nameMark, NO_I18N } from '../i18n/userText';

const st = useLabStore.getState;

/** Ngày/tháng của một mốc thời gian, viết như hạn nộp (dd/mm) */
const dayMonth = (at: number): string => {
  const d = new Date(at);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/** Ra sảnh để người khác (hoặc đúng lớp) đăng nhập */
function switchAccount(): void {
  useAssignmentStore.getState().switchAccount();
  st().openLobby('student');
}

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
  const switching = useAssignmentStore((s) => s.switching);
  const plugins = useLabStore((s) => s.plugins);
  const plugin = useLabStore((s) => s.plugin);
  const lessonPicked = useLabStore((s) => s.lessonPicked);
  const profile = useLabStore((s) => s.profile);
  const session = useLabStore((s) => s.session);
  const classCode = session?.classCode ?? null;
  const confirmed = useAssignmentStore((s) => s.confirmed);
  const lesson = plugins.find((p) => p.id === pending?.pluginId);
  const lobbyStudent = placement === 'lobby' && profile?.role === 'student' && !switching ? profile : null;
  const lobbyAccountId = lobbyStudent ? accountIdOf(lobbyStudent) : null;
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

  const step = assignmentStep({ pending, classCode, known: !!lesson, opened, confirmed: !!session && confirmed === accountIdOf(session) });
  const inLesson = !!lesson && lessonPicked && plugin.id === lesson.id;
  useEffect(() => {
    if (placement !== 'lab' || !pending || !checked) return;
    if (step === 'open') void enterAssigned(pending.pluginId);
    // Đang ở đúng bài rồi thì không còn gì phải hỏi
    else if (step === 'confirm' && inLesson) useAssignmentStore.getState().markOpened();
    // Hộp "Chọn cách làm" che mất lời giải thích
    else if (step === 'unknown' || step === 'mismatch' || step === 'confirm') st().setModeChooser(false);
  }, [placement, pending, checked, step, inLesson]);

  // Đã mở / đổi link khác → thu gọn lại
  const [expandedFor, setExpandedFor] = useState<typeof pending>(null);

  // Lần nộp gần nhất bài này của em đang đăng nhập (đọc từ bài nộp trên máy, đọc lại khi vừa nộp)
  const submitted = useLabStore((s) => s.submitted);
  const [sentAt, setSentAt] = useState<{ key: string; at: number } | null>(null);
  const sentKey = placement === 'lab' && pending && session && pending.issued !== undefined ? `${accountIdOf(session)}::${pending.pluginId}::${pending.issued}` : '';
  useEffect(() => {
    if (!sentKey || !pending || !session) return;
    let live = true;
    void listSubmissionsOf(session)
      .then((rows) => {
        // Chỉ bài nộp từ lúc giao trở đi; link không ghi mốc giao thì không báo "đã nộp"
        const at = submittedSince(pending, rows);
        if (live && at !== null) setSentAt({ key: sentKey, at });
      })
      .catch(() => undefined); // không đọc được bộ nhớ máy thì thẻ chỉ không ghi "đã nộp"
    return () => {
      live = false;
    };
  }, [sentKey, pending, session, submitted]);
  const sent = sentAt && sentAt.key === sentKey ? sentAt.at : null;

  if (!pending && !broken) return null;

  const due = pending ? dueState(pending.due) : 'none';
  const asking = placement === 'lab' && step === 'confirm' && checked && !inLesson;
  const compact = placement === 'lab' && !!pending && !!lesson && (step === 'info' || (step === 'mismatch' && inLesson));
  const expanded = expandedFor === pending;

  const details = (
    <div className="min-w-0 flex-1 space-y-0.5" role="status">
      {!pending ? (
        <p>Link giao bài bị lỗi hoặc không đầy đủ. Em nhờ thầy cô gửi lại, hoặc tự chọn bài.</p>
      ) : (
        <>
          <p>
            <b>Bài được giao: </b>
            {lesson ? <span className="font-semibold" {...lessonMark(lesson, lesson.shortTitle)}>{lesson.shortTitle}</span> : <span className="font-mono" {...NO_I18N}>{pending.pluginId}</span>}
          </p>
          {asking && session && (
            <p className="break-words">
              <span>Đang làm với tên: </span>
              <b {...nameMark(session.studentName)}>{session.studentName}</b>
              <span> · </span>
              <span>{`Lớp ${session.classCode}`}</span>
            </p>
          )}
          {asking && (
            <div className="flex flex-wrap gap-2 py-0.5">
              <button type="button" className="btn-primary min-h-[40px]" onClick={() => session && useAssignmentStore.getState().confirmAccount(accountIdOf(session))}>Đúng, vào bài</button>
              <button type="button" className="btn min-h-[40px]" onClick={switchAccount}>Không phải em? Đổi tài khoản</button>
            </div>
          )}
          {placement === 'lobby' && lobbyStudent && pending && (
            <div className="space-y-1.5 py-0.5">
              <p className="break-words">
                <span>Đang làm với tên: </span>
                <b {...nameMark(lobbyStudent.name)}>{lobbyStudent.name}</b>
                <span>{` · Lớp ${lobbyStudent.classCode}`}</span>
              </p>
              {lobbyStudent.classCode === pending.classCode ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn-primary min-h-[40px]"
                    onClick={() => {
                      if (lobbyAccountId) useAssignmentStore.getState().confirmAccount(lobbyAccountId);
                      st().closeLobby();
                    }}
                  >
                    Đúng, vào bài
                  </button>
                  <button type="button" className="btn min-h-[40px]" onClick={switchAccount}>Không phải em? Đổi tài khoản</button>
                </div>
              ) : (
                <button type="button" className="btn min-h-[40px]" onClick={switchAccount}>Đổi tài khoản</button>
              )}
            </div>
          )}
          <p className="text-xs text-slate-400">
            <span>{`Lớp ${pending.classCode}`}</span>
            {pending.due && <span> · </span>}
            {pending.due && <span>{`Hạn nộp: ${formatDue(pending.due)}`}</span>}
          </p>
          {sent !== null && <p className="text-xs font-semibold text-emerald-500">{`Em đã nộp bài này ngày ${dayMonth(sent)}. Làm lại cũng được, bài đã nộp vẫn còn.`}</p>}
          {broken && <p className="text-amber-300">Link vừa mở bị lỗi hoặc không đầy đủ, nên em vẫn giữ bài được giao trước đó.</p>}
          {due === 'overdue' && <p className="text-xs font-semibold text-amber-300">Đã quá hạn, em vẫn làm và nộp được.</p>}
          {due === 'today' && <p className="text-xs font-semibold text-amber-300">Hạn nộp là hôm nay.</p>}
          {pending.note && !asking && (
            <p className="break-words">
              <b>Lời dặn: </b>
              <span {...NO_I18N}>{pending.note}</span>
            </p>
          )}
          {placement === 'lobby' && !lobbyStudent && <p className="text-xs">Điền họ tên rồi bấm “Vào phòng thí nghiệm” là tới thẳng bài này.</p>}
          {checked && step === 'unknown' && <p className="text-amber-300">Máy này không có bài được giao (có thể là bài thầy cô tự soạn trên máy khác). Em chọn bài khác hoặc hỏi lại thầy cô.</p>}
          {placement === 'lab' && step === 'mismatch' && <p className="text-amber-300">{`Bài này giao cho lớp ${pending.classCode}, em đang đăng nhập lớp ${classCode}.`}</p>}
        </>
      )}
      {placement === 'lab' && (
        <div className="flex flex-wrap gap-2 empty:hidden">
          {(!pending || (checked && step === 'unknown')) && (
            <button type="button" className="btn min-h-[40px]" onClick={() => st().openLessons(plugin.subject)}>Chọn bài khác</button>
          )}
          {(step === 'mismatch' || step === 'login') && (
            <button type="button" className="btn-primary min-h-[40px]" onClick={switchAccount}>{step === 'login' ? 'Đăng nhập' : 'Đổi tài khoản'}</button>
          )}
          {!compact && pending && lesson && (step === 'mismatch' || step === 'info') && !inLesson && (
            <button type="button" className="btn min-h-[40px]" onClick={() => void enterAssigned(pending.pluginId)}>Mở bài này</button>
          )}
        </div>
      )}
    </div>
  );
  const close = (
    <button type="button" className="btn min-h-[40px] min-w-[40px] shrink-0 px-2" onClick={dismiss} aria-label="Đóng thông tin bài được giao" title="Đóng">
      <X size={16} aria-hidden="true" />
    </button>
  );
  const icon = <ClipboardList size={18} className="mt-0.5 shrink-0 text-emerald-500" aria-hidden="true" />;

  if (compact) {
    return (
      <section aria-label="Bài được giao" className="no-print flex flex-wrap items-center gap-x-2 border-b border-emerald-600 bg-slate-900 px-3 py-1 text-sm">
        {icon}
        <p className="min-w-[5rem] flex-1 truncate font-semibold" {...lessonMark(lesson, lesson.shortTitle)}>{lesson.shortTitle}</p>
        {broken ? (
          <span className="shrink-0 text-xs font-semibold text-amber-300">Link mới lỗi</span>
        ) : step === 'mismatch' ? (
          <span className="shrink-0 text-xs font-semibold text-amber-300">Khác lớp</span>
        ) : sent !== null ? (
          <span className="shrink-0 text-xs font-semibold text-emerald-500">Đã nộp</span>
        ) : (
          pending.due && (
            <span className={`shrink-0 text-xs ${due === 'ok' ? 'text-slate-400' : 'font-semibold text-amber-300'}`}>
              {due === 'overdue' ? 'Quá hạn' : due === 'today' ? 'Hạn hôm nay' : `Hạn ${formatDue(pending.due).slice(0, 5)}`}
            </span>
          )
        )}
        {!inLesson && (
          <button type="button" className="btn min-h-[40px] shrink-0 px-2 text-xs" onClick={() => void enterAssigned(pending.pluginId)}>Mở bài này</button>
        )}
        <button type="button" className="btn min-h-[40px] shrink-0 px-2 text-xs" aria-expanded={expanded} onClick={() => {
            // Đóng lại = em đã đọc lời báo link lỗi
            if (expanded && broken) useAssignmentStore.setState({ broken: false });
            setExpandedFor(expanded ? null : pending);
          }}>
          {pending.note ? (expanded ? 'Ẩn lời dặn' : 'Xem lời dặn') : expanded ? 'Thu gọn' : 'Chi tiết'}
        </button>
        {close}
        {expanded && <div className="flex max-h-[30vh] w-full overflow-y-auto py-1">{details}</div>}
      </section>
    );
  }
  return (
    <section
      aria-label="Bài được giao"
      className={`no-print flex items-start gap-2 border-emerald-600 bg-slate-900 text-sm ${placement === 'lab' ? 'max-h-[30vh] overflow-y-auto border-b px-3 py-1.5' : 'mb-4 rounded-xl border-2 p-3'}`}
    >
      {icon}
      {details}
      {close}
    </section>
  );
}
