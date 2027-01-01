/**
 * App.tsx — Bố cục chính và các dịch vụ nền:
 *  - Nạp bài tùy biến từ IndexedDB, kiểm tra gói cập nhật Remote JSON khi có mạng.
 *  - Theo dõi online/offline, ping máy chủ LAN (/api/health) mỗi 30 giây, đẩy hàng đợi đồng bộ.
 *  - Bộ lọc hiệu chỉnh mù màu cho cảnh 3D (cỡ chữ, bảng màu, tương phản cao, giảm chuyển động áp ở Root.tsx).
 *  - Modal lớn nạp lười bằng React.lazy để giảm dung lượng tải lần đầu.
 */
import { TriangleAlert } from 'lucide-react';
import { Component, lazy, Suspense, useCallback, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import { Navbar } from './components/Navbar';
import { AssignmentCard } from './components/AssignmentCard';
import { LessonPicker } from './components/LessonPicker';
import { LabHUD } from './components/LabHUD';
import { TutorErrorBoundary } from './components/TutorErrorBoundary';
import { SafetyPpeBar } from './components/SafetyPpeBar';
import { FloatingLabTools } from './components/FloatingLabTools';
import { SimControls } from './components/SimControls';
import { SandboxTouchBar } from './components/SandboxTouchBar';
import { SceneDock } from './components/SceneDock';
import { GuidedCoach } from './components/GuidedCoach';
import { ConfirmDialogModal } from './components/ConfirmDialogModal';
import { PinGuardModal } from './components/PinGuardModal';
import { OnboardingTour } from './components/OnboardingTour';
import { ToastCard } from './components/ToastCard';
import { ModeChooser } from './components/ModeChooser';
import { KhktDemoOverlay } from './components/KhktDemoOverlay';
import { DevDebugPanel } from './components/DevDebugPanel';
import { LabCanvasHost } from './core/LabCanvasHost';
import { SceneErrorBoundary } from './core/SceneErrorBoundary';
import { WebGLCheckGuard } from './core/WebGLCheckGuard';
import { useLabStore } from './store/useLabStore';
import { flushSyncQueue } from './offline/db';
import { currentApiUrl, reloadPlugins } from './services/appServices';
import { RemoteSyncManager } from './offline/RemoteSyncManager';
import { SOLVER_IDS } from './engines/solverRegistry';
import { logAction } from './utils/bugSnapshot';
import { authoredMark } from './i18n/userText';
import { useGuidedStore } from './store/useGuidedStore';
import { useIsSmallViewport } from './utils/mobile';
import { visibleToasts } from './utils/toastView';
import { createThrottle } from './utils/throttle';
import { useBackGuard } from './utils/backGuard';

const UserGuideModal = lazy(() => import('./components/UserGuideModal'));
const LabReportModal = lazy(() => import('./components/LabReportModal'));
const QrScannerModal = lazy(() => import('./components/QrScannerModal'));
const CmsEditorModal = lazy(() => import('./components/CmsEditorModal'));
const NoCodeLessonWizard = lazy(() => import('./components/NoCodeLessonWizard'));
const AssetOverrideModal = lazy(() => import('./components/AssetOverrideModal'));
const TeacherPortal = lazy(() => import('./components/TeacherPortal'));
const SettingsModal = lazy(() => import('./components/SettingsModal'));
const WorksheetModal = lazy(() => import('./components/WorksheetModal'));
const MeniscusReaderModal = lazy(() => import('./components/MeniscusReaderModal'));
const AiTutorDrawer = lazy(() => import('./components/AiTutorDrawer'));

const PPE_TEXT = { goggles: 'đeo kính', gloves: 'đeo găng tay', labelCheck: 'đọc nhãn' } as const;

const closeTutor = (): void => useLabStore.getState().setTutorOpen(false);

interface AppErrorBoundaryProps {
  children: ReactNode;
  /** Có thì hiện thêm nút "Đóng và quay lại" (ví dụ đóng cửa sổ đang lỗi) rồi thử hiển thị lại */
  onDismiss?: () => void;
}

/**
 * Lưới an toàn cấp ứng dụng: một lỗi bất ngờ (công thức bài lỗi, dữ liệu hỏng…) trong cửa sổ/bảng
 * không được làm trắng cả trang. Bắt lỗi → lưu nháp ngay → hiện màn hình khôi phục tiếng Việt.
 */
class AppErrorBoundary extends Component<AppErrorBoundaryProps, { error: string | null }> {
  state = { error: null as string | null };

  static getDerivedStateFromError(err: unknown): { error: string } {
    return { error: err instanceof Error ? err.message : String(err) };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    logAction('app-crash', `${error.message} ${info.componentStack ?? ''}`.slice(0, 280));
    // Bảo đảm câu "Bài làm đã được lưu nháp" là thật
    void useLabStore.getState().flushDraft();
  }

  private dismiss = (): void => {
    this.props.onDismiss?.();
    this.setState({ error: null });
  };

  render(): ReactNode {
    if (this.state.error === null) return this.props.children;
    return (
      <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm" role="alertdialog" aria-modal="true" aria-labelledby="app-crash-title">
        <div className="w-full max-w-md space-y-3 rounded-xl border border-amber-400/60 bg-slate-900 p-5 text-center text-slate-100 shadow-2xl">
          <TriangleAlert size={36} className="mx-auto text-amber-300" aria-hidden="true" />
          <h2 id="app-crash-title" className="text-lg font-bold text-amber-200">Ứng dụng gặp sự cố nhỏ</h2>
          <p className="text-sm">Bài làm đã được lưu nháp. Em có thể quay lại hoặc tải lại trang rồi chọn "Làm tiếp" để tiếp tục.</p>
          <p className="break-words rounded bg-slate-800 p-2 text-left text-xs text-slate-400">Chi tiết: {this.state.error}</p>
          <div className="flex flex-wrap justify-center gap-2">
            {this.props.onDismiss && (
              <button className="btn" onClick={this.dismiss}>
                Đóng và quay lại
              </button>
            )}
            <button className="btn-primary" onClick={() => window.location.reload()}>
              Tải lại trang
            </button>
          </div>
        </div>
      </div>
    );
  }
}

/** Đóng cửa sổ đang mở (cửa sổ gây lỗi) để người dùng quay lại phòng Lab */
const dismissCrashedModal = (): void => useLabStore.getState().closeModal();

/** Ứng dụng phòng Lab, bọc lưới an toàn ngoài cùng: lỗi ở bất kì đâu cũng không làm trắng trang */
export default function App() {
  return (
    <AppErrorBoundary>
      <LabApp />
    </AppErrorBoundary>
  );
}

function LabApp() {
  const modal = useLabStore((s) => s.modal);
  const modeChooser = useLabStore((s) => s.modeChooser);
  const settings = useLabStore((s) => s.settings);
  const toasts = useLabStore((s) => s.toasts);
  const khkt = useLabStore((s) => s.khktMode);
  const debug = useLabStore((s) => s.debugMode);
  const tutorOpen = useLabStore((s) => s.tutorOpen);
  const activeIncidents = useLabStore((s) => s.activeIncidents);
  const ppe = useLabStore((s) => s.ppe);
  const plugin = useLabStore((s) => s.plugin);
  const [glKey, setGlKey] = useState(0);
  const missingPpe = plugin.ppeRequired.filter((k) => !ppe[k]);
  // Cảnh báo bảo hộ chỉ hiện khi thật sự còn thiếu (trừ khi giám khảo giả lập trong chế độ KHKT)
  const incidents = activeIncidents.filter((id) => id !== 'ppe-missing' || missingPpe.length > 0 || khkt);

  // Khởi động: nạp bài tùy biến + kiểm tra gói cập nhật từ xa
  useEffect(() => {
    void reloadPlugins().then(async () => {
      const url = useLabStore.getState().settings.remoteUpdateUrl;
      if (!url) return;
      const r = await new RemoteSyncManager(SOLVER_IDS).checkForUpdates(url);
      if (r.status === 'updated') {
        await reloadPlugins();
        useLabStore.getState().toast('success', r.message);
      }
    });
  }, []);

  // Online/offline + ping máy chủ LAN + đẩy hàng đợi
  useEffect(() => {
    const st = useLabStore.getState();
    const on = (): void => st.setOnline(true);
    const off = (): void => st.setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    let stop = false;
    const ping = async (): Promise<void> => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 4000);
      try {
        const res = await fetch(`${currentApiUrl()}/api/health`, { signal: ctrl.signal });
        const ok = res.ok;
        if (!stop) useLabStore.getState().setServerOnline(ok);
        if (ok) {
          const n = await flushSyncQueue(currentApiUrl());
          if (n > 0) useLabStore.getState().toast('success', `Đã đồng bộ ${n} bài nộp lên máy chủ lớp.`);
        }
      } catch {
        if (!stop) useLabStore.getState().setServerOnline(false);
      } finally {
        clearTimeout(t);
      }
    };
    void ping();
    const id = setInterval(() => void ping(), 30000);
    return () => {
      stop = true;
      clearInterval(id);
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  // Ẩn tab / chuyển ứng dụng / đóng trang: lưu nháp NGAY (không chờ chu kì tự lưu 5 giây).
  // pagehide chạy cả khi trình duyệt di động đóng tab hoặc đưa trang vào bộ nhớ đệm quay lại (bfcache).
  useEffect(() => {
    const onVisibility = (): void => {
      if (document.visibilityState === 'hidden') void useLabStore.getState().flushDraft();
    };
    const onPageHide = (): void => {
      void useLabStore.getState().flushDraft();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, []);

  // Chữ học sinh đang gõ (kết quả, kết luận, ghi chép) lưu nháp ngay, giãn nhịp 0,15 giây: tải lại trang liền tay cũng
  // không mất (chu kì tự lưu 5 giây quá thưa, còn lần lưu lúc đóng trang có thể không kịp ghi)
  useEffect(() => {
    const save = createThrottle(() => void useLabStore.getState().flushDraft(), 150);
    const stop = useLabStore.subscribe((s, prev) => {
      if (s.studentValue !== prev.studentValue || s.conclusion !== prev.conclusion || s.notes !== prev.notes) save.call();
    });
    return () => {
      stop();
      save.cancel();
    };
  }, []);

  // Nút lùi: đóng hộp đang mở hoặc hỏi "Ra sảnh?" thay vì thoát ứng dụng
  useBackGuard();

  const onContextLost = useCallback(() => {
    useLabStore.getState().toast('warning', 'Mất ngữ cảnh đồ họa — đang khôi phục cảnh 3D…');
    useLabStore.getState().setQualityLevel(0);
    setTimeout(() => setGlKey((k) => k + 1), 800);
  }, []);

  const sandboxOn = useLabStore((s) => s.sandboxOn);
  const lessonPicked = useLabStore((s) => s.lessonPicked);
  const inLab = !modal && !tutorOpen;
  const narrow = useIsSmallViewport();
  // Thanh hướng dẫn đang hiện (cùng điều kiện với GuidedCoach) thì nó đã báo "Xong" thay thông báo
  const coachShown = useLabStore((s) => s.lessonPicked && !s.sandboxOn && !s.modeChooser && !s.lobbyOpen && !s.settings.showOnboarding);
  const guidedMode = useGuidedStore((s) => s.rec.mode === 'guided');
  const shownToasts = visibleToasts(toasts, { narrow, incident: inLab && incidents.length > 0, coach: coachShown && guidedMode });
  const toastStack = (
    <div
      className={`pointer-events-none z-[90] flex gap-2 ${
        inLab
          ? sandboxOn
            ? 'absolute bottom-[max(4.25rem,calc(env(safe-area-inset-bottom)+3.75rem))] left-[max(0.5rem,env(safe-area-inset-left))] w-[min(calc(100%-11.25rem),420px)] flex-col max-h-[24%] overflow-hidden lg:left-1/2 lg:w-[min(92%,420px)] lg:-translate-x-1/2'
            : 'absolute bottom-[max(4.25rem,calc(env(safe-area-inset-bottom)+3.75rem))] left-1/2 max-h-[24%] w-[min(92%,420px)] -translate-x-1/2 flex-col overflow-hidden'
          : modal
            ? // Đang mở hộp thoại: điện thoại dùng dải trống phía trên tấm trượt, màn rộng nép góc dưới-trái → không đè tiêu đề, ô tìm, nút ở chân hộp
              'fixed left-1/2 top-[max(0.25rem,env(safe-area-inset-top))] w-[min(92vw,420px)] -translate-x-1/2 flex-col sm:bottom-3 sm:left-3 sm:top-auto sm:w-[min(40vw,360px)] sm:translate-x-0'
            : 'fixed left-1/2 top-[max(3.5rem,calc(env(safe-area-inset-top)+3rem))] w-[min(92vw,420px)] -translate-x-1/2 flex-col sm:top-16'
      }`}
      aria-live="polite"
      data-toast-region
    >
      {shownToasts.map((t) => (
        <ToastCard key={t.id} toast={t} />
      ))}
    </div>
  );

  const canvasFilter = settings.colorBlindMode !== 'none' ? `url(#cbf-${settings.colorBlindMode})` : undefined;

  return (
    <div className="flex h-screen-dvh flex-col">
      {/* Bộ lọc hiệu chỉnh màu (daltonize) cho cảnh 3D */}
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <filter id="cbf-deuteranopia">
          <feColorMatrix type="matrix" values="1 0 0 0 0  0.7 0.3 0 0 0  0.7 0 0.3 0 0  0 0 0 1 0" />
        </filter>
        <filter id="cbf-protanopia">
          <feColorMatrix type="matrix" values="0.3 0.7 0 0 0  0 1 0 0 0  0 0.7 0.3 0 0  0 0 0 1 0" />
        </filter>
        <filter id="cbf-tritanopia">
          <feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0.3 0.7 0 0 0  0 0 0 1 0" />
        </filter>
      </svg>
      {/* Phòng Lab chỉ dành cho học sinh / khách — giáo viên có Khu vực riêng (/giao-vien, xem TeacherApp.tsx) */}
      <Navbar />
      <AssignmentCard placement="lab" />
      <SafetyPpeBar />
      <GuidedCoach placement="bar" quiet={incidents.length > 0} />
      {/* Điện thoại dọc mở đầy đủ bảng bài học: thu bớt cảnh 3D để bảng số liệu / kết quả có chỗ */}
      <main className="relative flex min-h-0 flex-1 flex-col landscape:flex-row lg:flex-row [&:has([data-expanded=true])>section]:portrait:min-h-[24vh]">
        <section className="relative min-h-[42vh] min-w-0 flex-1" style={{ filter: canvasFilter }} data-tour="canvas">
          <WebGLCheckGuard>
            <SceneErrorBoundary resetKey={glKey}>
              <LabCanvasHost key={glKey} onContextLost={onContextLost} />
            </SceneErrorBoundary>
          </WebGLCheckGuard>
          {incidents.length > 0 && (
            <div className="pointer-events-none absolute inset-x-2 top-2 z-10 mx-auto max-h-[30%] max-w-lg space-y-1 overflow-y-auto" role="alert">
              {incidents.map((id) => {
                const def = plugin.incidents.find((d) => d.id === id);
                const title = def?.title ?? (id === 'ppe-missing' ? 'Thiếu trang bị bảo hộ' : 'Sự cố giả lập');
                const msg = def?.message ?? (id === 'ppe-missing' ? `Còn thiếu: ${(missingPpe.length ? missingPpe : plugin.ppeRequired).map((k) => PPE_TEXT[k]).join(', ') || 'trang bị bảo hộ'}.` : 'Giám khảo vừa kích hoạt sự cố giả lập để kiểm tra phản ứng an toàn.');
                return (
                  <div key={id} className="pointer-events-auto flex items-start gap-2 rounded-lg border-2 border-danger bg-red-950/90 p-1.5 text-xs text-red-100 shadow-lg sm:p-2 sm:text-sm">
                    <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                    <div className="flex-1">
                      <b {...authoredMark(plugin, def?.title)}>{title}</b>
                      <p {...authoredMark(plugin, def?.message)}>{msg}</p>
                    </div>
                    <button className="btn min-h-[36px] shrink-0 px-2 py-1 text-xs" onClick={() => useLabStore.getState().dismissIncident(id)}>
                      Đã hiểu
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          {khkt && <KhktDemoOverlay />}
          {incidents.length === 0 && <SceneDock />}
          <GuidedCoach placement="float" quiet={incidents.length > 0} />
          <SandboxTouchBar />
          <SimControls />
          <FloatingLabTools />
          {/* Thông báo của Phòng Lab: giữa-đáy khung 3D, phía trên thanh điều khiển mô phỏng → không bao giờ che thanh Bảo hộ */}
          {!modal && !tutorOpen && toastStack}
        </section>
        <LabHUD />
      </main>

      {debug && <DevDebugPanel />}
      {modal === 'lessons' && <LessonPicker />}
      {modeChooser && <ModeChooser />}
      {/* Hướng dẫn lần đầu chỉ hiện khi đã ở trong bài / bàn tự do và không có hộp nào đang mở */}
      {settings.showOnboarding && !modeChooser && !modal && !tutorOpen && (lessonPicked || sandboxOn) && <OnboardingTour />}
      <ConfirmDialogModal />
      <PinGuardModal />

      {/* Cửa sổ lỗi (ví dụ công thức bài No-Code sai) chỉ đóng cửa sổ đó, không làm trắng cả phòng Lab */}
      <AppErrorBoundary onDismiss={dismissCrashedModal}>
      <Suspense fallback={<div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 text-white backdrop-blur-sm">Đang tải…</div>}>
        {modal === 'guide' && <UserGuideModal />}
        {modal === 'report' && <LabReportModal />}
        {modal === 'scanner' && <QrScannerModal />}
        {modal === 'cms' && <CmsEditorModal />}
        {modal === 'wizard' && <NoCodeLessonWizard />}
        {modal === 'assets' && <AssetOverrideModal />}
        {modal === 'teacher' && <TeacherPortal />}
        {modal === 'settings' && <SettingsModal />}
        {modal === 'meniscus' && <MeniscusReaderModal />}
        {modal === 'worksheet' && <WorksheetModal />}
      </Suspense>
      </AppErrorBoundary>

      {/* Trợ lý AI có Suspense + Error Boundary riêng: lỗi ở đây không được làm sập ứng dụng */}
      {tutorOpen && (
        <TutorErrorBoundary onClose={closeTutor}>
          <Suspense fallback={<div className="fixed bottom-4 right-4 z-50 rounded-lg bg-slate-900 px-3 py-2 text-sm text-white">Đang mở trợ lý…</div>}>
            <AiTutorDrawer />
          </Suspense>
        </TutorErrorBoundary>
      )}

      {/* Đang mở hộp thoại hoặc Trợ lý: thông báo nổi nằm trên nền mờ, tránh phần đầu và chân hộp */}
      {(modal || tutorOpen) && toastStack}
    </div>
  );
}
