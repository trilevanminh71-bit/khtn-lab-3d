import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import UserGuideModal from '../../components/UserGuideModal';

const portal = readFileSync(new URL('../../components/TeacherPortal.tsx', import.meta.url), 'utf8');
const teacherApp = readFileSync(new URL('../../TeacherApp.tsx', import.meta.url), 'utf8');

describe('thông báo Cổng giáo viên', () => {
  it('xóa thông báo cũ khi chuyển mục', () => {
    expect(portal).toContain("onClick={() => { setMsg(''); setTab(key); }}");
  });

  it('chỉ chỗ chọn lớp khi đồng bộ mà chưa có mã lớp thật', () => {
    expect(portal).toContain('Chưa có mã lớp của học sinh thật. Sang Tổng quan lớp để chọn lớp, hoặc thu bài trước.');
  });
});

describe('Trợ giúp Cổng giáo viên', () => {
  it('chỉ hiện hướng dẫn giáo viên khi mở trong khu vực giáo viên', () => {
    const studentGuide = renderToStaticMarkup(createElement(UserGuideModal));
    const teacherGuide = renderToStaticMarkup(createElement(UserGuideModal, { showTeacherGuides: true }));
    expect(studentGuide).not.toContain('<h3 class="flex-1 font-bold">Cổng giáo viên</h3>');
    expect(teacherGuide).toContain('<h3 class="flex-1 font-bold">Cổng giáo viên</h3>');
  });

  it('nối nút Trợ giúp ở Cổng giáo viên với bài hướng dẫn', () => {
    expect(portal).toContain("onClick={() => st().openModal('guide')}");
    expect(teacherApp).toContain("{modal === 'guide' && <UserGuideModal showTeacherGuides />}");
  });
});
