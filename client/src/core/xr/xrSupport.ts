/**
 * core/xr/xrSupport.ts — Trạng thái hỗ trợ kính VR (WebXR immersive-vr) dùng chung cho giao diện React.
 *
 *  - detectXRSupport(): hỏi navigator.xr.isSessionSupported('immersive-vr') (không có navigator.xr → không hỗ trợ).
 *    Kính cắm thêm / rút ra (sự kiện devicechange) → dò lại.
 *  - registerVrEntry(): LabCanvasHost đăng kí hàm vào VR của lõi 3D đang chạy; nút "Kính VR" gọi requestEnterVR().
 *  - presenting: đang ở trong kính (để ẩn/khóa giao diện phẳng nếu cần).
 * Máy tính / điện thoại không có kính: support = 'unsupported', mọi thứ khác chạy như cũ.
 */
import { create } from 'zustand';

export type XrSupport = 'checking' | 'supported' | 'unsupported';

interface XrUiState {
  support: XrSupport;
  presenting: boolean;
  /** Lỗi gần nhất khi vào VR (từ chối quyền, kính bận…) — hiển thị cho học sinh */
  error: string | null;
}

export const useXrStore = create<XrUiState>(() => ({ support: 'checking', presenting: false, error: null }));

/** Ghi chú hiển thị khi máy không hỗ trợ */
export const XR_UNSUPPORTED_NOTE = 'Cần kính VR hỗ trợ WebXR (Meta Quest, Pico…) và mở trang bằng trình duyệt của kính';

let entry: (() => Promise<void>) | null = null;
let listening = false;

/** Dò khả năng immersive-vr; trả về kết quả và cập nhật store */
export async function detectXRSupport(): Promise<XrSupport> {
  const xr = typeof navigator !== 'undefined' ? navigator.xr : undefined;
  if (!xr || typeof xr.isSessionSupported !== 'function') {
    useXrStore.setState({ support: 'unsupported' });
    return 'unsupported';
  }
  if (!listening && typeof xr.addEventListener === 'function') {
    listening = true;
    xr.addEventListener('devicechange', () => {
      void detectXRSupport();
    });
  }
  let ok = false;
  try {
    ok = await xr.isSessionSupported('immersive-vr');
  } catch {
    ok = false;
  }
  const support: XrSupport = ok ? 'supported' : 'unsupported';
  useXrStore.setState({ support });
  return support;
}

/** Lõi 3D đăng kí (hoặc huỷ đăng kí bằng null) hàm vào chế độ VR */
export function registerVrEntry(fn: (() => Promise<void>) | null): void {
  entry = fn;
}

/** Nút "Kính VR": phải gọi trong sự kiện bấm của người dùng (trình duyệt yêu cầu cử chỉ người dùng) */
export async function requestEnterVR(): Promise<void> {
  if (!entry) {
    useXrStore.setState({ error: 'Phòng thí nghiệm 3D chưa sẵn sàng — đợi cảnh 3D hiện xong rồi bấm lại.' });
    return;
  }
  useXrStore.setState({ error: null });
  try {
    await entry();
  } catch (e) {
    useXrStore.setState({ error: `Không vào được chế độ VR: ${e instanceof Error ? e.message : String(e)}` });
  }
}
