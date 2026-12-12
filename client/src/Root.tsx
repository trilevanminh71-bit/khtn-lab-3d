/**
 * Root.tsx — Luồng khởi động 2 tầng:
 *  Tầng 1 — Sảnh đăng nhập (Lobby): giao diện nhẹ, không tải Three.js/cảnh 3D.
 *  Tầng 2 — Phòng Lab (App): tải lười (React.lazy) chỉ sau khi đã đăng nhập / chọn trải nghiệm nhanh,
 *           hoặc ngay khi tải lại trang nếu localStorage đã có hồ sơ `atomix_user_profile`.
 * Áp dụng giao diện Sáng/Tối cho cả hai tầng.
 */
import { lazy, Suspense, useEffect } from 'react';
import { useLabStore } from './store/useLabStore';
import { useIsLight } from './utils/theme';
import { Lobby } from './components/Lobby';
import { ConfirmDialogModal } from './components/ConfirmDialogModal';
import { decodeScenario, scenarioCodeFrom } from './utils/sandboxScenario';
import { warmUpServer } from './services/serverWarmup';

const App = lazy(() => import('./App'));

function LabLoading() {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-950 text-slate-300"
      role="status"
    >
      <span
        className="h-10 w-10 animate-spin rounded-full border-4 border-[#10B981] border-t-transparent"
        aria-hidden="true"
      />
      <span className="text-sm">Đang mở Phòng Lab…</span>
    </div>
  );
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

export default function Root() {
  const lobby = useLabStore((s) => s.lobbyOpen);
  const light = useIsLight();
  useEffect(() => {
    // Đánh thức máy chủ AI ngay từ Sảnh, trong lúc em đăng nhập
    warmUpServer();
    openSharedScenario();
    window.addEventListener('hashchange', openSharedScenario);
    return () => window.removeEventListener('hashchange', openSharedScenario);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('theme-light', light);
    document.documentElement.style.colorScheme = light ? 'light' : 'dark';
  }, [light]);

  if (lobby) {
    return (
      <>
        <Lobby />
        <ConfirmDialogModal />
      </>
    );
  }
  return (
    <Suspense fallback={<LabLoading />}>
      <App />
    </Suspense>
  );
}
