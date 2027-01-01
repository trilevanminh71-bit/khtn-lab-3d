/**
 * utils/toastView.ts — Chọn thông báo nổi được hiện trong Phòng Lab.
 * Đầu vào: hàng thông báo của kho (cũ → mới) và tình trạng màn hình. Đầu ra: những thông báo cần vẽ.
 * Ý nghĩa: màn hẹp chỉ còn chỗ cho MỘT thông báo và không được đè lên hộp sự cố; câu "Xong: …" trùng với dấu tích của
 * thanh hướng dẫn nên chỉ hiện khi em không dùng hướng dẫn.
 */
export function visibleToasts<T extends { text: string }>(toasts: T[], view: { narrow: boolean; incident: boolean; coach: boolean }): T[] {
  const list = view.coach ? toasts.filter((t) => !t.text.startsWith('Xong: ')) : toasts;
  if (!view.narrow) return list;
  return view.incident ? [] : list.slice(-1);
}
