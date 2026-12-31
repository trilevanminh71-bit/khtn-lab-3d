/**
 * Root.tsx — Luồng khởi động 2 tầng:
 *  Tầng 1 — Sảnh đăng nhập (Lobby): giao diện nhẹ, không tải Three.js/cảnh 3D.
 *  Tầng 2 — Phòng Lab (App): tải lười (React.lazy) chỉ sau khi đã đăng nhập / chọn trải nghiệm nhanh,
 *           hoặc ngay khi tải lại trang nếu localStorage đã có hồ sơ `atomix_user_profile`.
 *  Khu vực giáo viên (TeacherApp) tách riêng hoàn toàn: không có Phòng Lab, chỉ có Cổng giáo viên. Vào từ tab
 *  "Giáo viên" của sảnh trang chính (cùng địa chỉ) hoặc mở thẳng /giao-vien.
 * Áp dụng giao diện Sáng/Tối và trợ năng (cỡ chữ, mù màu, tương phản cao, giảm chuyển động) trên <html> cho cả hai tầng.
 */
import { Component, lazy, Suspense, useEffect, type ReactNode } from 'react';
import { useLabStore } from './store/useLabStore';
import { useIsLight } from './utils/theme';
import { accessibilityClasses, ACCESSIBILITY_CLASSES } from './utils/accessibilityClasses';
import { Lobby } from './components/Lobby';
import { ConfirmDialogModal } from './components/ConfirmDialogModal';
import { decodeScenario, scenarioCodeFrom } from './utils/sandboxScenario';
import { warmUpServer } from './services/serverWarmup';
import { isTeacherPath } from './utils/teacherArea';
import { assignmentCodeFrom } from './utils/assignment';
import { useAssignmentStore } from './store/useAssignmentStore';

const App = lazy(() => import('./App'));
const TeacherApp = lazy(() => import('./TeacherApp'));

function LabLoading({ text = 'Đang mở Phòng Lab…' }: { text?: string }) {
  return (
    <div
      className="flex min-h-screen-dvh flex-col items-center justify-center gap-3 bg-slate-950 text-slate-300"
      role="status"
    >
      <span
        className="h-10 w-10 animate-spin rounded-full border-4 border-[#10B981] border-t-transparent"
        aria-hidden="true"
      />
      <span className="text-sm">{text}</span>
    </div>
  );
}

/** Gói tải lười không tải được (mất mạng, vừa có bản mới) → hiện nút tải lại thay vì màn hình trắng. */
class ChunkErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex min-h-screen-dvh flex-col items-center justify-center gap-3 bg-slate-950 p-4 text-center text-slate-300" role="alert">
        <p>Không tải được phòng Lab. Hãy kiểm tra mạng rồi tải lại trang.</p>
        <button className="btn-primary" onClick={() => window.location.reload()}>
          Tải lại trang
        </button>
      </div>
    );
  }
}

/**
 * Đường link chia sẻ kịch bản Thí nghiệm tự do (`#sb=…`): mở thẳng Phòng Lab ở chế độ tự do với bàn đã bày sẵn
 * (không cần đăng nhập — thí nghiệm tự do không tính vào bài nộp). Xóa phần # khỏi thanh địa chỉ sau khi mở.
 */
function openSharedScenario(): void {
  const code = scenarioCodeFrom(window.location.hash);
  if (!code) return;
  const sc = decodeScenario(code);
  history.replaceState(null, '', window.location.pathname + window.location.search);
  const st = useLabStore.getState();
  if (!sc) {
    st.toast('warning', 'Đường link kịch bản bị lỗi hoặc không đầy đủ.');
    return;
  }
  st.closeLobby();
  st.setModeChooser(false);
  const r = st.loadSandboxScenario(sc);
  st.toast(r.ok ? 'success' : 'warning', r.message);
}

/**
 * Đường link giao bài (`#giao=…`): giữ bài được giao lại (sảnh điền sẵn lớp, Phòng Lab mở đúng bài) rồi xóa phần #
 * khỏi thanh địa chỉ.
 */
function openAssignmentLink(): void {
  const code = assignmentCodeFrom(window.location.hash);
  if (code === null) return;
  history.replaceState(history.state, '', window.location.pathname + window.location.search);
  useAssignmentStore.getState().receive(code);
  const st = useLabStore.getState();
  useLabStore.setState({ lobbyTab: 'student' });
  if (st.profile?.role === 'teacher') st.toast('info', 'Link giao bài dành cho học sinh. Máy đang đăng nhập giáo viên: bấm “Quay lại phòng Lab” để đăng xuất rồi làm bài.');
}

export default function Root() {
  const lobby = useLabStore((s) => s.lobbyOpen);
  const isTeacher = useLabStore((s) => s.profile?.role === 'teacher');
  const teacherArea = isTeacherPath(window.location.pathname);
  const light = useIsLight();
  const settings = useLabStore((s) => s.settings);
  useEffect(() => {
    // Đánh thức máy chủ AI ngay từ Sảnh, trong lúc em đăng nhập
    warmUpServer();
    const openLinks = (): void => {
      openSharedScenario();
      openAssignmentLink();
    };
    openLinks();
    window.addEventListener('hashchange', openLinks);
    return () => window.removeEventListener('hashchange', openLinks);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('theme-light', light);
    document.documentElement.style.colorScheme = light ? 'light' : 'dark';
  }, [light]);
  useEffect(() => {
    const root = document.documentElement;
    const on = accessibilityClasses(settings);
    for (const c of ACCESSIBILITY_CLASSES) root.classList.toggle(c, on.includes(c));
    root.style.setProperty('--font-scale', String(settings.fontScale));
  }, [settings]);

  // Giáo viên (đăng nhập ở tab "Giáo viên" của sảnh, hoặc mở /giao-vien) → Khu vực giáo viên ngay tại địa chỉ hiện tại;
  // không bao giờ thấy Phòng Lab của học sinh.
  if (teacherArea || isTeacher) {
    return (
      <ChunkErrorBoundary>
        <Suspense fallback={<LabLoading text="Đang mở Khu vực giáo viên…" />}>
          <TeacherApp />
        </Suspense>
      </ChunkErrorBoundary>
    );
  }
  if (lobby) {
    return (
      <>
        <Lobby />
        <ConfirmDialogModal />
      </>
    );
  }
  return (
    <ChunkErrorBoundary>
      <Suspense fallback={<LabLoading />}>
        <App />
      </Suspense>
    </ChunkErrorBoundary>
  );
}
