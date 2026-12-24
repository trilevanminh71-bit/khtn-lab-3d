/**
 * core/canvasI18n.ts — Dịch chữ vẽ trên canvas / kết cấu WebGL (bộ dịch DOM không chạm tới được).
 * Đầu vào: chuỗi tiếng Việt + ngôn ngữ trong `useLangStore`. Đầu ra: chuỗi theo ngôn ngữ đang chọn.
 * Từ điển lớn chỉ tải khi chọn English (import động, dùng chung gói với bộ dịch DOM); tải xong / đổi ngôn ngữ
 * thì báo cho nơi đã đăng kí vẽ lại.
 */
import { currentLang, useLangStore } from '../i18n/useLangStore';

/** Cặp VI → EN chỉ xuất hiện trên canvas, chưa có trong từ điển giao diện */
const LOCAL: Readonly<Record<string, string>> = {
  'Bật đèn để quan sát': 'Turn on the lamp',
  'Đặt tiêu bản lên bàn kính': 'Place the slide on the stage',
  'AN TOÀN': 'SAFETY',
  'LÀ TRÊN HẾT': 'COMES FIRST',
  'Kim loại kiềm · Kim loại chuyển tiếp · Phi kim · Halogen · Khí hiếm': 'Alkali metals · Transition metals · Nonmetals · Halogens · Noble gases',
  'xem phiếu': 'see sheet',
  'HÓA CHẤT THÍ NGHIỆM': 'LABORATORY CHEMICAL',
  'Lưu ý: đọc nhãn trước khi dùng': 'Note: read the label before use',
  'ĐỒNG HỒ ĐO THỜI GIAN HIỆN SỐ': 'DIGITAL TIMER',
  'THANG ĐO': 'RANGE',
  'manganese(IV) oxide (xúc tác)': 'manganese(IV) oxide (catalyst)'
};

let translate: ((s: string) => string) | null = null;
let loading = false;
const listeners = new Set<() => void>();
const notify = (): void => listeners.forEach((f) => f());

function load(): void {
  if (translate || loading) return;
  loading = true;
  void import('../i18n/translate').then(
    (m) => {
      translate = m.translateToEnglish;
      loading = false;
      if (currentLang() === 'en') notify();
    },
    () => {
      loading = false; // thử lại ở lần vẽ sau
    }
  );
}

/** Chữ để vẽ lên canvas theo ngôn ngữ hiện tại (chưa tải xong từ điển → tạm giữ tiếng Việt, tải xong vẽ lại). */
export function canvasText(vi: string): string {
  if (currentLang() !== 'en') return vi;
  const local = LOCAL[vi];
  if (local !== undefined) return local;
  if (!translate) {
    load();
    return vi;
  }
  // Nhãn đánh số "1. Tên dụng cụ" (bàn Thí nghiệm tự do): dịch riêng phần tên
  const numbered = /^(\d+\. )(.+)$/.exec(vi);
  return numbered ? numbered[1] + translate(numbered[2]) : translate(vi);
}

/** Đăng kí vẽ lại khi đổi ngôn ngữ (hoặc từ điển vừa tải xong) */
export function onCanvasLang(repaint: () => void): () => void {
  listeners.add(repaint);
  return () => listeners.delete(repaint);
}

useLangStore.subscribe((s, prev) => {
  if (s.lang === prev.lang) return;
  if (s.lang === 'en' && !translate) load();
  else notify();
});
