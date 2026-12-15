/**
 * utils/updateBanner.ts — Thanh thông báo "Có phiên bản mới" KHÔNG chặn thao tác (khác hộp thoại xác nhận).
 * Đầu vào: hàm onUpdate (tải lại để dùng bản mới). Đầu ra: thanh nhỏ ở góc dưới màn hình với 2 nút "Cập nhật ngay" / "Để sau".
 * Ý nghĩa: học sinh đang làm thí nghiệm không bị tải lại giữa chừng; chỉ cập nhật khi chủ động bấm.
 */
const BANNER_ID = 'khtn-update-banner';

export function showUpdateBanner(onUpdate: () => void): void {
  if (document.getElementById(BANNER_ID)) return;
  const bar = document.createElement('div');
  bar.id = BANNER_ID;
  bar.setAttribute('role', 'status');
  bar.setAttribute('aria-live', 'polite');
  Object.assign(bar.style, {
    position: 'fixed',
    right: '12px',
    bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))',
    zIndex: '9999',
    maxWidth: 'min(360px, calc(100vw - 24px))',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    padding: '12px 14px',
    borderRadius: '12px',
    background: '#1f2937',
    color: '#f1f5f9',
    border: '1px solid #0f766e',
    boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
    fontSize: '14px',
    lineHeight: '1.4'
  });
  const text = document.createElement('div');
  text.textContent = 'Có phiên bản mới của KHTN-Lab 3D. Bài làm đã được tự lưu nháp; cập nhật khi bạn sẵn sàng.';
  const row = document.createElement('div');
  Object.assign(row.style, { display: 'flex', gap: '8px', justifyContent: 'flex-end' });

  const mk = (label: string, primary: boolean, onClick: () => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    Object.assign(b.style, {
      minHeight: '36px',
      padding: '6px 12px',
      borderRadius: '8px',
      fontSize: '14px',
      fontWeight: '600',
      cursor: 'pointer',
      border: primary ? '1px solid #0f766e' : '1px solid #4b5563',
      background: primary ? '#0f766e' : 'transparent',
      color: '#ffffff'
    });
    b.addEventListener('click', onClick);
    return b;
  };
  row.append(
    mk('Để sau', false, () => bar.remove()),
    mk('Cập nhật ngay', true, () => {
      bar.remove();
      onUpdate();
    })
  );
  bar.append(text, row);
  document.body.append(bar);
}
