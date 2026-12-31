/**
 * utils/base64url.ts — Chữ UTF-8 ↔ base64 an toàn cho đường link (không có + / =). Dùng cho link kịch bản và link giao bài.
 */
export function toB64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Ném lỗi khi chuỗi không phải base64 (người gọi bắt và coi là link hỏng) */
export function fromB64Url(code: string): string {
  const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}
