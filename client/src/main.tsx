/**
 * main.tsx — Điểm vào ứng dụng (Root: Sảnh đăng nhập → Phòng Lab tải lười): đăng ký Service Worker (PWA offline), bắt lỗi toàn cục, gắn React.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import Root from './Root';
import './index.css';
import './styles/fonts.css';
import './styles/theme.css';
import { installGlobalErrorCapture } from './utils/bugSnapshot';
import { useLabStore } from './store/useLabStore';
import { showUpdateBanner } from './utils/updateBanner';
import { installDomTranslator } from './i18n/domTranslator';

installGlobalErrorCapture();
// Giao diện song ngữ: dịch DOM sang English khi người dùng bấm nút VI/EN
installDomTranslator();

// Service Worker (registerType 'prompt'): báo khi có bản mới để người dùng tự chọn cập nhật, báo khi đã sẵn sàng chạy offline
if ('serviceWorker' in navigator) {
  // Mốc mở trang: bản mới phát hiện ngay lúc vừa mở (chưa kịp làm gì) thì tự cập nhật, không để học sinh kẹt ở bản cũ
  const bootAt = Date.now();
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      if (Date.now() - bootAt < 20_000) {
        void updateSW(true);
        return;
      }
      // Đang dùng dở: thanh thông báo không chặn thao tác, học sinh tự chọn lúc cập nhật, không bị tải lại giữa lúc làm thí nghiệm
      showUpdateBanner(() => void updateSW(true));
    },
    onOfflineReady() {
      useLabStore.getState().toast('success', 'Ứng dụng đã sẵn sàng chạy hoàn toàn offline.');
    },
    // Tab để mở lâu vẫn biết có bản mới: hỏi máy chủ mỗi 15 phút và mỗi khi quay lại tab (chỉ hiện thanh thông báo, không tự tải lại)
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      const check = (): void => {
        if (navigator.onLine) void reg.update().catch(() => undefined);
      };
      setInterval(check, 15 * 60 * 1000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
    }
  });
}

// Liên kết "Bỏ qua đến nội dung chính": đưa focus vào thẻ <main> hiện có (sảnh hoặc Phòng Lab)
document.querySelector('.skip-link')?.addEventListener('click', (e) => {
  const main = document.querySelector<HTMLElement>('main, [role="main"]');
  if (!main) return;
  e.preventDefault();
  main.setAttribute('tabindex', '-1');
  main.focus();
});

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <Root />
  </StrictMode>
);
