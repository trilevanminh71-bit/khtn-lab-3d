/**
 * utils/throttle.ts — Giãn nhịp một việc lặp dồn dập (lưu nháp theo từng phím gõ).
 * Đầu vào: việc cần làm và nhịp tối thiểu (ms). Đầu ra: call() chạy ngay nếu đang rảnh, không thì gộp lại và chạy
 * một lần khi hết nhịp — nên thay đổi cuối cùng luôn được làm, trễ nhất là một nhịp.
 */
export function createThrottle(run: () => void, ms: number): { call(): void; cancel(): void } {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending = false;
  const fire = (): void => {
    pending = false;
    run();
    timer = setTimeout(() => {
      timer = null;
      if (pending) fire();
    }, ms);
  };
  return {
    call() {
      if (timer === null) fire();
      else pending = true;
    },
    cancel() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      pending = false;
    }
  };
}
