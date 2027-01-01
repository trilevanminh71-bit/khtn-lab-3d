/**
 * utils/backGuard.ts — Nút lùi của trình duyệt / điện thoại trong Phòng Lab: đóng hộp đang mở, hết hộp thì hỏi
 * "Ra sảnh?" thay vì thoát ứng dụng.
 * Cách làm: thêm MỘT mục lịch sử "lính gác" sau thao tác đầu tiên của học sinh (trình duyệt bỏ qua mục thêm khi chưa
 * ai chạm vào trang); mỗi lần lùi ăn mục đó thì xử lí rồi đặt lại. Chỉ dùng các hành động sẵn có của kho.
 */
import { useEffect } from 'react';
import { hasOpenModal } from '../components/ModalShell';
import { useLabStore } from '../store/useLabStore';

const MARK = 'khtnLab';

export type BackStep = 'dialog' | 'modal' | 'tutor' | 'sheet' | 'ask';

export function backStep(open: { dialog: boolean; modal: boolean; tutor: boolean; sheet: boolean }): BackStep {
  if (open.dialog) return 'dialog';
  if (open.modal) return 'modal';
  if (open.tutor) return 'tutor';
  return open.sheet ? 'sheet' : 'ask';
}

const guarded = (): boolean => !!(window.history.state as Record<string, unknown> | null)?.[MARK];
/** Phần # của địa chỉ lúc đặt mục lính gác gần nhất (mục lính gác giữ nguyên địa chỉ nên lùi thật về đúng phần # này) */
let armedHash = '';
const arm = (): void => {
  if (guarded()) return;
  window.history.pushState({ [MARK]: true }, '');
  armedHash = window.location.hash;
};

export function useBackGuard(): void {
  useEffect(() => {
    const onPop = (): void => {
      // Đổi phần # của địa chỉ (dán link vào tab đang mở) cũng bắn popstate, nhưng phần # khác lúc đặt lính gác.
      // Lùi thật thì phần # y nguyên, kể cả khi địa chỉ còn #main-content hay #giao%3D… không phải link.
      if (window.location.hash !== armedHash) return;
      const st = useLabStore.getState();
      const step = backStep({ dialog: hasOpenModal(), modal: st.modal !== null, tutor: st.tutorOpen, sheet: st.sandboxSheetOpen });
      arm();
      // Hộp dùng chung bàn phím: phím Esc đóng đúng hộp trên cùng theo cách riêng của hộp đó
      if (step === 'dialog') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      else if (step === 'modal') st.closeModal();
      else if (step === 'tutor') st.setTutorOpen(false);
      else if (step === 'sheet') st.setSandboxSheetOpen(false);
      else
        st.askConfirm({
          title: 'Ra sảnh?',
          message: 'Bài đang làm đã được tự lưu trên máy này, em vào lại là làm tiếp được.',
          confirmLabel: 'Ra sảnh',
          onConfirm: () => {
            void useLabStore.getState().flushDraft();
            useLabStore.getState().openLobby('student');
          }
        });
    };
    armedHash = window.location.hash;
    const events = ['pointerup', 'keydown'] as const;
    events.forEach((e) => window.addEventListener(e, arm, { capture: true, passive: true }));
    if (navigator.userActivation?.hasBeenActive) arm();
    window.addEventListener('popstate', onPop);
    return () => {
      events.forEach((e) => window.removeEventListener(e, arm, { capture: true }));
      window.removeEventListener('popstate', onPop);
    };
  }, []);
}
