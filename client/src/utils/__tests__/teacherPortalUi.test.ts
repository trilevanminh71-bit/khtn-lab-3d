import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const portal = readFileSync(new URL('../../components/TeacherPortal.tsx', import.meta.url), 'utf8');

describe('thông báo Cổng giáo viên', () => {
  it('xóa thông báo cũ khi chuyển mục', () => {
    expect(portal).toContain("onClick={() => { setMsg(''); setTab(key); }}");
  });

  it('chỉ chỗ chọn lớp khi đồng bộ mà chưa có mã lớp thật', () => {
    expect(portal).toContain('Chưa có mã lớp của học sinh thật. Sang Tổng quan lớp để chọn lớp, hoặc thu bài trước.');
  });
});
