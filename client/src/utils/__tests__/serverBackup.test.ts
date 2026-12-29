/**
 * Kiểm thử gửi sao lưu lên máy chủ: phải kèm mã quản trị khi giáo viên đã nhập, bỏ header khi để trống.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pushBackupToServer } from '../../services/appServices';

function stubFetch(status: number, body: unknown = { stored: 0 }) {
  const fn = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), { status }));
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

  it('không yêu cầu mã khi máy chủ chưa đặt ADMIN_TOKEN', async () => {
    stubFetch(401, { detail: 'Máy chủ chưa đặt ADMIN_TOKEN nên từ chối thao tác quản trị.' });
    await expect(pushBackupToServer([], '')).rejects.toMatchObject({
      reason: 'server-unconfigured'
    });
  });

  it('yêu cầu nhập mã khi máy chủ đã đặt ADMIN_TOKEN', async () => {
    stubFetch(401, { detail: 'Sai hoặc thiếu mã quản trị (X-Admin-Token).' });
    await expect(pushBackupToServer([], '')).rejects.toMatchObject({
      reason: 'token-required'
    });
  });

  it('giữ trạng thái lỗi mã khi mã đã nhập không đúng', async () => {
    stubFetch(401, { detail: 'Sai hoặc thiếu mã quản trị (X-Admin-Token).' });
    await expect(pushBackupToServer([], 'ma-sai')).rejects.toMatchObject({
      reason: 'token-invalid'
    });
  });
});
