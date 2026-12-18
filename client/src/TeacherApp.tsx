/**
 * TeacherApp.tsx — KHU VỰC GIÁO VIÊN tách riêng hoàn toàn, không tải cảnh 3D / Phòng Lab. Hiện ngay tại
 * trang chính khi tài khoản giáo viên đăng nhập (tab "Giáo viên" của sảnh), hoặc khi mở thẳng /giao-vien.
 * Đầu vào: hồ sơ + phiên mở khóa PIN trong store. Đầu ra:
 *  - Chưa đăng nhập (hoặc hết phiên 30 phút): trang đăng nhập giáo viên (tên + mã PIN hiện hành, kiểm bằng SHA-256).
 *  - Đã đăng nhập: Cổng giáo viên hiển thị TOÀN TRANG (Tổng quan lớp, Ngộ nhận, Tăng trưởng Pre/Post, KHKT, Quản lý)
 *    cùng các công cụ đi kèm: Thu bài QR, CMS sửa đề, Tạo bài mới, Ảnh tiêu bản, Cài đặt (đổi PIN).
 * Học sinh không thấy khu vực này trong Phòng Lab.
 */
import { lazy, Suspense, useEffect, useState } from 'react';
import { ArrowLeft, FlaskConical, GraduationCap, LogOut, Moon, Sun } from 'lucide-react';
import { useLabStore } from './store/useLabStore';
import { useIsLight } from './utils/theme';
import { APP_CONFIG } from './config/appConfig';
import { isTeacherPath, STUDENT_PATH } from './utils/teacherArea';
import { TeacherForm } from './components/LoginForms';
import { ConfirmDialogModal } from './components/ConfirmDialogModal';
import { PinGuardModal } from './components/PinGuardModal';
import { loadTeachers, SUBJECT_LABEL } from './utils/teachers';

const TeacherPortal = lazy(() => import('./components/TeacherPortal'));
const QrScannerModal = lazy(() => import('./components/QrScannerModal'));
const CmsEditorModal = lazy(() => import('./components/CmsEditorModal'));
const NoCodeLessonWizard = lazy(() => import('./components/NoCodeLessonWizard'));
const AssetOverrideModal = lazy(() => import('./components/AssetOverrideModal'));
const SettingsModal = lazy(() => import('./components/SettingsModal'));

/** Sang sảnh học sinh: thoát hồ sơ giáo viên (nếu có) rồi về trang chính */
function toStudentArea(): void {
  if (useLabStore.getState().profile?.role === 'teacher') useLabStore.getState().logout();
  if (isTeacherPath(window.location.pathname)) window.location.assign(STUDENT_PATH);
}

const TOAST_STYLE = { info: 'border-sky-500', success: 'border-ok', warning: 'border-amber-400', danger: 'border-danger' } as const;
const st = useLabStore.getState;

/** Phiên PIN còn hạn — kiểm tra lại mỗi 30 giây để tự về trang đăng nhập khi hết phiên */
function usePinSessionValid(): boolean {
  const pinUntil = useLabStore((s) => s.pinUntil);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);
  return Math.max(now, Date.now()) < pinUntil;
}

export default function TeacherApp() {
  const profile = useLabStore((s) => s.profile);
  const modal = useLabStore((s) => s.modal);
  const toasts = useLabStore((s) => s.toasts);
  const light = useIsLight();
  const pinOk = usePinSessionValid();
  const teacherId = profile?.role === 'teacher' ? profile.teacherId : undefined;
  const account = teacherId ? loadTeachers().find((t) => t.id === teacherId) : undefined;
  // Tài khoản đã bị xóa → coi như chưa đăng nhập
  const authed = profile?.role === 'teacher' && pinOk && (!teacherId || !!account);
  const name = profile?.role === 'teacher' ? profile.name : '';
  const roleNote = account ? account.subjects.map((s) => SUBJECT_LABEL[s]).join(', ') : '';

  useEffect(() => {
    const prev = document.title;
    document.title = `Khu vực giáo viên — ${APP_CONFIG.appName}`;
    return () => {
      document.title = prev;
    };
  }, []);

  return (
    <div className="lobby-bg flex min-h-screen-dvh flex-col bg-slate-950">
      <header className="no-print sticky top-0 z-30 flex items-center gap-2 border-b border-slate-800 bg-slate-950/95 px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] backdrop-blur">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-[#3B82F6] to-[#6366F1] text-white" aria-hidden="true">
          <GraduationCap size={20} />
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <b className="block text-sm">Khu vực giáo viên</b>
          <span className="block truncate text-xs text-slate-400">{authed ? (roleNote ? `${name} · ${roleNote}` : name) : APP_CONFIG.appName}</span>
        </div>
        <button className="btn min-h-[44px] px-2.5" onClick={() => st().updateSettings({ theme: light ? 'dark' : 'light' })} aria-label={light ? 'Chuyển giao diện tối' : 'Chuyển giao diện sáng'} title={light ? 'Giao diện tối' : 'Giao diện sáng'}>
          {light ? <Moon size={18} /> : <Sun size={18} />}
        </button>
        <button
          className="btn min-h-[44px] px-2.5"
          aria-label="Quay lại phòng Lab"
          onClick={() =>
            profile?.role === 'teacher'
              ? st().askConfirm({ title: 'Về phòng Lab?', message: 'Phòng Lab dành cho học sinh, nên tài khoản giáo viên sẽ đăng xuất trên máy này.', confirmLabel: 'Đăng xuất và về', onConfirm: toStudentArea })
              : toStudentArea()
          }
        >
          <ArrowLeft size={18} /> <span className="hidden sm:inline">Quay lại phòng Lab</span>
        </button>
        {profile?.role === 'teacher' && (
          <button className="btn min-h-[44px] px-2.5 text-red-400" onClick={() => st().logout()} aria-label="Đăng xuất">
            <LogOut size={18} /> <span className="hidden sm:inline">Đăng xuất</span>
          </button>
        )}
      </header>

      <main className="flex flex-1 flex-col">
        {authed ? (
          <Suspense fallback={<p className="p-6 text-center text-sm text-slate-400">Đang tải Cổng giáo viên…</p>}>
            <TeacherPortal page />
          </Suspense>
        ) : (
          <div className="flex flex-1 items-center justify-center p-4">
            <section className="card w-full max-w-md overflow-hidden rounded-2xl" aria-labelledby="teacher-login-title">
              <div className="h-1.5 bg-gradient-to-r from-[#3B82F6] to-[#6366F1]" aria-hidden="true" />
              <div className="p-5 sm:p-6">
                <GraduationCap size={40} className="mx-auto text-blue-500" aria-hidden="true" />
                <h1 id="teacher-login-title" className="mt-2 text-center text-xl font-bold">
                  Đăng nhập giáo viên
                </h1>
                <p className="mb-4 text-center text-sm text-slate-400">
                  {profile?.role === 'teacher' ? 'Phiên làm việc đã hết hạn — nhập lại mã PIN để tiếp tục.' : 'Giao bài, thu bài, xem bài nộp và thống kê lớp.'}
                </p>
                <TeacherForm />
                <p className="mt-4 text-center text-xs text-slate-500">
                  <FlaskConical size={13} className="mr-1 inline align-[-2px]" aria-hidden="true" />
                  Học sinh vào Phòng Lab tại{' '}
                  <button type="button" className="text-emerald-500 underline underline-offset-2" onClick={toStudentArea}>
                    trang học sinh
                  </button>
                  .
                </p>
              </div>
            </section>
          </div>
        )}
      </main>

      <ConfirmDialogModal />
      <PinGuardModal />
      {authed && (
        <Suspense fallback={<div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 text-white backdrop-blur-sm">Đang tải…</div>}>
          {modal === 'scanner' && <QrScannerModal />}
          {modal === 'cms' && <CmsEditorModal />}
          {modal === 'wizard' && <NoCodeLessonWizard />}
          {modal === 'assets' && <AssetOverrideModal />}
          {modal === 'settings' && <SettingsModal />}
        </Suspense>
      )}

      <div className="pointer-events-none fixed left-1/2 top-14 z-[90] flex w-[min(92vw,420px)] -translate-x-1/2 flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`pointer-events-auto rounded-lg border-l-4 bg-slate-900/95 px-3 py-2 text-sm text-slate-100 shadow-lg ${TOAST_STYLE[t.kind]}`} onClick={() => st().dismissToast(t.id)}>
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
