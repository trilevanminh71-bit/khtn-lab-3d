/**
 * utils/teacherArea.ts — Đường dẫn Khu vực giáo viên tách riêng khỏi phần học sinh.
 * Đầu vào: pathname của trình duyệt. Đầu ra: có đang ở khu vực giáo viên không.
 * Ý nghĩa: học sinh vào "/" (Phòng Lab: Làm bài tập + Thí nghiệm tự do); giáo viên vào "/giao-vien".
 */
export const TEACHER_PATH = '/giao-vien';
export const STUDENT_PATH = '/';

/** "/giao-vien", "/giao-vien/", "/GIAO-VIEN" đều tính là khu vực giáo viên */
export function isTeacherPath(pathname: string): boolean {
  return pathname.replace(/\/+$/, '').toLowerCase() === TEACHER_PATH;
}
