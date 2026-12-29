/**
 * utils/viNumber.ts — Đọc số học sinh gõ. Đầu vào: chuỗi; đầu ra: số hoặc NaN.
 * Không phụ thuộc kho trạng thái nên quy trình 5 bước và bộ hướng dẫn dùng được mà không tạo import vòng.
 */

/**
 * Đọc số người dùng nhập (chấp nhận dấu phẩy hoặc chấm thập phân).
 *  - Có cả "." và "," → dấu xuất hiện SAU CÙNG là dấu thập phân, dấu còn lại là phân cách hàng nghìn:
 *    "1.234,5" (kiểu Việt) = 1234,5; "1,234.5" (kiểu Anh) = 1234.5.
 *  - Chỉ có "," → dấu phẩy thập phân ("9,81"); nhiều dấu phẩy ("1,234,567") → phân cách hàng nghìn.
 *  - Chỉ có "." → dấu chấm thập phân ("9.81"); nhiều dấu chấm ("1.234.567") → phân cách hàng nghìn.
 * Chuỗi không phải số → NaN.
 */
export function parseViNumber(s: string): number {
  // Dấu trừ kiểu in ấn "−" / "–" (chép từ đề, bàn phím điện thoại) là dấu âm
  let t = s.trim().replace(/\s/g, '').replace(/^[−–]/, '-');
  if (!t) return Number.NaN;
  const lastDot = t.lastIndexOf('.');
  const lastComma = t.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    const decimal = lastDot > lastComma ? '.' : ',';
    const thousands = decimal === '.' ? ',' : '.';
    t = t.split(thousands).join('');
    // Sau khi bỏ phân cách hàng nghìn, chỉ còn đúng một dấu thập phân mới hợp lệ
    if (t.split(decimal).length !== 2) return Number.NaN;
    t = t.replace(decimal, '.');
  } else if (lastComma >= 0) {
    t = t.split(',').length > 2 ? t.split(',').join('') : t.replace(',', '.');
  } else if (lastDot >= 0 && t.split('.').length > 2) {
    t = t.split('.').join('');
  }
  return Number(t);
}
