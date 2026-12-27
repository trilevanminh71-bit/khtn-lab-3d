/**
 * i18n/isolate.ts — Bọc chữ của người dùng nằm lẫn trong một câu giao diện (thông báo, title, aria-label).
 * Đầu vào: chữ bất kì. Đầu ra: chữ đó đặt giữa hai kí tự cách li Unicode U+2068 … U+2069 (không nhìn thấy trên màn hình);
 * bộ dịch coi cả đoạn là một khối, dịch phần xung quanh và giữ nguyên bên trong.
 * Chữ đứng riêng một phần tử thì dùng thuộc tính `data-no-i18n` (xem userText.ts).
 */
const OPEN = '\u2068';
const CLOSE = '\u2069';

/** Mỗi đoạn đã bọc trong một chuỗi */
export const ISOLATED = /\u2068[^\u2068\u2069]*\u2069/g;

export function isolate(text: string): string {
  return text ? OPEN + text.replace(/[\u2068\u2069]/g, '') + CLOSE : text;
}
