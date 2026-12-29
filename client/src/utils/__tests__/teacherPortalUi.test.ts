import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import UserGuideModal from '../../components/UserGuideModal';
import { KhktView } from '../../components/teacher/KhktView';

const portal = readFileSync(new URL('../../components/TeacherPortal.tsx', import.meta.url), 'utf8');
const teacherApp = readFileSync(new URL('../../TeacherApp.tsx', import.meta.url), 'utf8');
const khktView = readFileSync(new URL('../../components/teacher/KhktView.tsx', import.meta.url), 'utf8');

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

  it('không mời xem lại tour ở khu vực giáo viên (ở đó không có tour)', () => {
    const studentGuide = renderToStaticMarkup(createElement(UserGuideModal));
    const teacherGuide = renderToStaticMarkup(createElement(UserGuideModal, { showTeacherGuides: true }));
    expect(studentGuide).toContain('Xem lại tour hướng dẫn');
    expect(teacherGuide).not.toContain('Xem lại tour hướng dẫn');
  });

  it('nối nút Trợ giúp ở Cổng giáo viên với bài hướng dẫn', () => {
    expect(portal).toContain("onClick={() => st().openModal('guide')}");
    expect(teacherApp).toContain("{modal === 'guide' && <UserGuideModal showTeacherGuides />}");
  });
});

describe('nút dữ liệu mẫu KHKT', () => {
  it('chỉ giữ nút nạp trong thẻ KHKT và vẫn cho xóa dữ liệu mẫu', () => {
    expect(portal).not.toContain('onClick={() => void loadSeed()}');
    expect(khktView).toContain('Nạp dữ liệu mẫu 80 HS (10T1 & 10T2)');
    expect(khktView).toContain('Xóa dữ liệu mẫu');
    const markup = renderToStaticMarkup(createElement(KhktView, { mine: [], onLoadSeed: vi.fn(), onClearSeed: vi.fn() }));
    expect(markup.match(/Nạp dữ liệu mẫu/g)).toHaveLength(1);
    expect(markup).toContain('Xóa dữ liệu mẫu');
  });
});
