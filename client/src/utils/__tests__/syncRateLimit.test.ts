/**
 * Máy chủ trả 429 (giới hạn tần suất): bài phải nằm nguyên trong hàng đợi, không bị tính lần thử, gửi lại sau.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { db, flushSyncQueue, SYNC_MAX_TRIES } from '../../offline/db';

type Queue = Awaited<ReturnType<typeof db.syncQueue.toArray>>;

/** Hàng đợi 2 bài đã sắp chạm trần số lần thử */
function stubQueue() {
  const items = [1, 2].map((id) => ({ id, kind: 'submission', uid: `u${id}`, payload: { uid: `u${id}` }, tries: SYNC_MAX_TRIES - 1, createdAt: id })) as unknown as Queue;
  vi.spyOn(db.syncQueue, 'toArray').mockReturnValue(Promise.resolve(items) as never);
  return {
    update: vi.spyOn(db.syncQueue, 'update').mockReturnValue(Promise.resolve(1) as never),
    remove: vi.spyOn(db.syncQueue, 'bulkDelete').mockReturnValue(Promise.resolve() as never)
  };
}

function stubFetch(...statuses: number[]) {
  const fn = vi.fn(async () => new Response('{}', { status: statuses.shift() ?? 429 }));
  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('flushSyncQueue khi máy chủ trả 429', () => {
  it('giữ nguyên bài, không tăng số lần thử, không gác bài', async () => {
    const q = stubQueue();
    stubFetch(429);
    await expect(flushSyncQueue('http://x')).resolves.toBe(0);
    expect(q.update).not.toHaveBeenCalled();
    expect(q.remove).not.toHaveBeenCalled();
  });

  it('đang gửi từng bài mà gặp 429 thì dừng, các bài còn lại giữ nguyên', async () => {
    const q = stubQueue();
    const fetchFn = stubFetch(422, 429);
    await flushSyncQueue('http://x');
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(q.update).not.toHaveBeenCalled();
    expect(q.remove).not.toHaveBeenCalled();
  });
});
