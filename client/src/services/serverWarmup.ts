/**
 * services/serverWarmup.ts — ĐÁNH THỨC MÁY CHỦ khi mở web.
 * Máy chủ cloud gói miễn phí (Render) tự "ngủ" sau ~15 phút không ai dùng; lần gọi đầu mất khoảng 30–50 giây mới trả lời.
 * Nếu đợi đến lúc học sinh hỏi Trợ lý AI (chờ tối đa 8 giây) thì luôn hết giờ → rơi về gợi ý có sẵn.
 * Vì vậy ngay khi mở Sảnh, gửi một yêu cầu /api/health nền (chờ tối đa 60 giây) để máy chủ thức dậy trong lúc em đăng nhập.
 * Đầu ra: store.serverStatus = 'waking' (đang đánh thức) → 'online' | 'offline'. Chỉ chạy một lần mỗi lần mở trang.
 */
import { useLabStore } from '../store/useLabStore';
import { currentApiUrl } from './appServices';

/** Thời gian chờ tối đa để máy chủ ngủ thức dậy */
export const WARMUP_TIMEOUT_MS = 60000;

let started = false;

/** Gửi yêu cầu đánh thức máy chủ (gọi nhiều lần cũng chỉ chạy một lần) */
export function warmUpServer(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  const st = useLabStore.getState();
  if (st.serverStatus === 'online') return;
  st.setServerStatus('waking');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), WARMUP_TIMEOUT_MS);
  fetch(`${currentApiUrl()}/api/health`, { signal: ctrl.signal, cache: 'no-store' })
    .then((res) => {
      useLabStore.getState().setServerStatus(res.ok ? 'online' : 'offline');
    })
    .catch(() => {
      // Ping định kỳ có thể đã thấy máy chủ trước → không ghi đè trạng thái 'online'
      if (useLabStore.getState().serverStatus !== 'online') useLabStore.getState().setServerStatus('offline');
    })
    .finally(() => clearTimeout(timer));
}
