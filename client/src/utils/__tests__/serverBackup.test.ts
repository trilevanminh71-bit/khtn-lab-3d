/**
 * Kiểm thử gửi sao lưu lên máy chủ: phải kèm mã quản trị khi giáo viên đã nhập, bỏ header khi để trống.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pushBackupToServer } from '../../services/appServices';

function stubFetch(status: number) {
  const fn = vi.fn(async (_url: string, _init: RequestInit) => new Response('{"stored":0}', { status }));
  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe('pushBackupToServer', () => {
  it('gửi X-Admin-Token tới POST /api/backup', async () => {
    const fn = stubFetch(200);
    await pushBackupToServer([], 'ma-thu');
    const [url, init] = fn.mock.calls[0];
    expect(url).toMatch(/\/api\/backup$/);
    expect(init.method).toBe('POST');
    expect(new Headers(init.headers).get('X-Admin-Token')).toBe('ma-thu');
  });

  it('không gửi header khi chưa nhập mã (máy chủ LAN không đặt ADMIN_TOKEN)', async () => {
    const fn = stubFetch(200);
    await pushBackupToServer([], '');
    expect(new Headers(fn.mock.calls[0][1].headers).has('X-Admin-Token')).toBe(false);
  });

  it('báo lỗi 401 để giao diện hỏi mã', async () => {
    stubFetch(401);
    await expect(pushBackupToServer([], '')).rejects.toThrow('401');
  });
});
