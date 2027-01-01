import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assignmentStep, useAssignmentStore } from '../useAssignmentStore';
import { encodeAssignment } from '../../utils/assignment';

const A = { pluginId: 'hh10-chuan-do-permanganate', classCode: '10A1', due: '2027-01-05', note: 'Nhớ đeo kính.' };

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k)
  });
  useAssignmentStore.getState().dismiss();
});
afterEach(() => vi.unstubAllGlobals());

describe('bài được giao trong phiên của tab', () => {
  it('nhận link đúng, nhớ qua lần tải lại, đóng thì quên', async () => {
    useAssignmentStore.getState().receive(encodeAssignment(A));
    expect(useAssignmentStore.getState()).toMatchObject({ pending: A, broken: false, opened: false });
    useAssignmentStore.getState().markOpened();
    // Nạp lại mô-đun như khi tải lại trang
    vi.resetModules();
    const reloaded = await import('../useAssignmentStore');
    expect(reloaded.useAssignmentStore.getState()).toMatchObject({ pending: A, opened: true });
    useAssignmentStore.getState().dismiss();
    expect(useAssignmentStore.getState().pending).toBeNull();
    expect(store.size).toBe(0);
  });

  it('link hỏng thì báo hỏng', () => {
    useAssignmentStore.getState().receive('rác');
    expect(useAssignmentStore.getState()).toMatchObject({ pending: null, broken: true });
  });

  it('link hỏng mở sau link tốt: vẫn giữ bài đang chờ, kể cả khi tải lại trang', async () => {
    useAssignmentStore.getState().receive(encodeAssignment(A));
    useAssignmentStore.getState().markOpened();
    useAssignmentStore.getState().receive('rác');
    expect(useAssignmentStore.getState()).toMatchObject({ pending: A, broken: true, opened: true });
    vi.resetModules();
    const reloaded = await import('../useAssignmentStore');
    expect(reloaded.useAssignmentStore.getState().pending).toEqual(A);
  });

  it('có người đăng nhập sau khi đã mở bài → người đó cũng được đưa tới bài', () => {
    useAssignmentStore.getState().receive(encodeAssignment(A));
    useAssignmentStore.getState().markOpened();
    useAssignmentStore.getState().confirmAccount('10A1-HS2');
    expect(useAssignmentStore.getState()).toMatchObject({ pending: A, opened: false, confirmed: '10A1-HS2' });
  });

  it('link mới thay bài cũ và được mở lại', () => {
    useAssignmentStore.getState().receive(encodeAssignment(A));
    useAssignmentStore.getState().markOpened();
    useAssignmentStore.getState().receive(encodeAssignment({ ...A, classCode: '10A2' }));
    expect(useAssignmentStore.getState()).toMatchObject({ opened: false, confirmed: null, pending: { classCode: '10A2' } });
  });

  it('bấm đổi tài khoản ở máy dùng chung thì link giữ bài, học sinh mới phải nhập tên', () => {
    useAssignmentStore.getState().receive(encodeAssignment(A));
    useAssignmentStore.getState().switchAccount();
    expect(useAssignmentStore.getState()).toMatchObject({ pending: A, switching: true, confirmed: null });
  });
});

describe('assignmentStep — Phòng Lab nên làm gì', () => {
  const base = { pending: A, classCode: '10A1', known: true, opened: false, confirmed: true };
  it('đúng lớp, có bài, chưa mở, người này vừa đăng nhập → mở thẳng', () => expect(assignmentStep(base)).toBe('open'));
  it('tên đăng nhập từ trước (máy dùng chung) → hỏi lại trước khi mở', () => expect(assignmentStep({ ...base, confirmed: false })).toBe('confirm'));
  it('đã mở rồi → chỉ hiện thông tin', () => expect(assignmentStep({ ...base, opened: true })).toBe('info'));
  it('chưa đăng nhập → nhắc đăng nhập', () => expect(assignmentStep({ ...base, classCode: null })).toBe('login'));
  it('khác lớp → không tự mở', () => expect(assignmentStep({ ...base, classCode: '10A2' })).toBe('mismatch'));
  it('máy không có bài đó → báo và cho chọn bài khác', () => expect(assignmentStep({ ...base, known: false })).toBe('unknown'));
  it('không có bài được giao → không làm gì', () => expect(assignmentStep({ ...base, pending: null })).toBe('none'));
});
