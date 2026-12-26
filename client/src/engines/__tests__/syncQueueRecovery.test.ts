/**
 * B1, B8 (phía máy học sinh) — hàng đợi gửi bài:
 *  - Máy chủ lỗi 5xx / 408 / 429 bao lâu cũng không làm bài bị bỏ; bài từng bị bỏ oan được gửi lại; lỗi 4xx thật thì không.
 *  - Một bài làm máy chủ luôn trả 500 không chặn các bài còn lại.
 * B3 (phần lưu trữ) — bài nộp, khảo sát, hàng đợi ghi trong một giao dịch.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeSubmission } from './helpers/submission';

vi.mock('dexie', () => import('./helpers/memoryDexie'));
const { db, enqueueSync, flushSyncQueue, requeueUnsent, storeSubmission } = await import('../../offline/db');

/** Máy chủ giả: `status` quyết định mã trả về theo danh sách uid trong lô; ghi lại bài đã nhận */
function server(status: (uids: string[]) => number, rejected: Array<{ uid: string; reasons: string[] }> = []) {
  const got: string[] = [];
  let calls = 0;
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    calls++;
    const uids = (JSON.parse(String(init.body)) as { submissions: Array<{ uid: string }> }).submissions.map((s) => s.uid);
    const code = status(uids);
    if (code === 200) got.push(...uids);
    return new Response(JSON.stringify({ rejected }), { status: code });
  });
  return { got, calls: () => calls };
}

const queue = async (list = [makeSubmission(1)]): Promise<void> => {
  for (const r of list) {
    await db.submissions.add(r);
    await enqueueSync(r);
  }
};

beforeEach(async () => {
  await Promise.all([db.submissions.clear(), db.syncQueue.clear(), db.surveys.clear()]);
});

describe('B1: máy chủ trục trặc lâu', () => {
  for (const code of [500, 503, 408, 429]) {
    it(`30 lần trả ${code} rồi hồi phục → bài vẫn được gửi`, async () => {
      await queue();
      server(() => code);
      for (let i = 0; i < 30; i++) expect(await flushSyncQueue('http://x')).toBe(0);
      expect((await db.syncQueue.toArray())[0].failed).toBeFalsy();
      const ok = server(() => 200);
      expect(await flushSyncQueue('http://x')).toBe(1);
      expect(ok.got).toEqual([makeSubmission(1).uid]);
      expect(await db.syncQueue.count()).toBe(0);
      expect((await db.submissions.toArray())[0].synced).toBe(true);
    });
  }

  it('bài bị bản cũ bỏ oan sau 10 lần lỗi 503 được gửi lại; bài bị từ chối thật (422) thì không', async () => {
    await queue([makeSubmission(1), makeSubmission(2)]);
    const [a, b] = await db.syncQueue.toArray();
    await db.syncQueue.update(a.id!, { failed: true, tries: 10, lastError: 'Máy chủ trả lỗi 503' });
    await db.syncQueue.update(b.id!, { failed: true, tries: 1, lastError: 'Máy chủ trả lỗi 422' });
    const ok = server(() => 200);
    expect(await flushSyncQueue('http://x')).toBe(1);
    expect(ok.got).toEqual([makeSubmission(1).uid]);
    expect((await db.syncQueue.toArray()).map((x) => [x.uid, x.failed])).toEqual([[makeSubmission(2).uid, true]]);
  });

  it('lỗi 422 vẫn gác bài sang bên ngay', async () => {
    await queue();
    const bad = server(() => 422);
    await flushSyncQueue('http://x');
    await flushSyncQueue('http://x');
    expect(bad.calls()).toBe(1);
    expect((await db.syncQueue.toArray())[0].failed).toBe(true);
  });
});

describe('B1: nút Gửi lại', () => {
  it('xếp lại mọi bài thật chưa lên máy chủ, kể cả bài mất chỗ trong hàng đợi và bài cũ bị từ chối vì bỏ qua câu hỏi sau', async () => {
    const failed = makeSubmission(1);
    await queue([failed]);
    await db.syncQueue.update((await db.syncQueue.toArray())[0].id!, { failed: true, lastError: 'Máy chủ trả lỗi 422' });
    await db.submissions.add(makeSubmission(2)); // đã lưu nhưng chưa từng vào hàng đợi
    await db.submissions.add(makeSubmission(3, { serverRejected: ['Chưa làm câu hỏi sau thí nghiệm.'] }));
    await db.submissions.add(makeSubmission(4, { serverRejected: ['Không có lần đo hợp lệ nào.'] }));
    await db.submissions.add(makeSubmission(5, { synced: true }));
    await db.submissions.add(makeSubmission(6, { classCode: 'DEMO' }));
    await db.submissions.add(makeSubmission(7, { source: 'seed' }));
    await db.submissions.add(makeSubmission(8, { source: 'qr' }));
    expect(await requeueUnsent()).toBe(3);
    const ok = server(() => 200);
    expect(await flushSyncQueue('http://x')).toBe(3);
    expect(ok.got.sort()).toEqual([1, 2, 3].map((n) => makeSubmission(n).uid));
    expect((await db.submissions.where('uid').equals(makeSubmission(3).uid).first())?.serverRejected).toBeUndefined();
    expect(await requeueUnsent()).toBe(0);
  });
});

describe('B8: một bài hỏng không chặn bài khác', () => {
  it('3 bài làm máy chủ luôn trả 500 nằm đầu hàng đợi → 57 bài còn lại vẫn tới nơi, bài mới sau đó cũng vậy', async () => {
    const all = Array.from({ length: 60 }, (_, i) => makeSubmission(i));
    const bad = new Set(all.slice(0, 3).map((r) => r.uid));
    await queue(all);
    const srv = server((uids) => (uids.some((u) => bad.has(u)) ? 500 : 200));
    for (let i = 0; i < 6; i++) await flushSyncQueue('http://x');
    expect(srv.got.length).toBe(57);
    await queue([makeSubmission(99)]);
    expect(await flushSyncQueue('http://x')).toBe(1);
    expect((await db.syncQueue.toArray()).map((x) => x.uid).sort()).toEqual([...bad].sort());
  });

  it('cả máy chủ hỏng → mỗi lượt chỉ gửi vài yêu cầu, không dội 50 yêu cầu', async () => {
    await queue(Array.from({ length: 50 }, (_, i) => makeSubmission(i)));
    const srv = server(() => 503);
    for (let i = 0; i < 10; i++) await flushSyncQueue('http://x');
    expect(srv.calls()).toBeLessThanOrEqual(40);
  });
});

describe('B3: lưu bài nộp trong một giao dịch', () => {
  const survey = { pluginId: 'p', studentCode: 'HS1', ratings: [5], comment: '', createdAt: 1 };

  it('ghi đủ ba nơi; gửi lại cùng uid thì không ghi thêm', async () => {
    expect(await storeSubmission(makeSubmission(1), survey)).toBe(true);
    expect(await storeSubmission(makeSubmission(1), survey)).toBe(false);
    expect([await db.submissions.count(), await db.surveys.count(), await db.syncQueue.count()]).toEqual([1, 1, 1]);
  });

  it('bài xem thử lớp DEMO không vào hàng đợi', async () => {
    await storeSubmission(makeSubmission(1, { classCode: 'DEMO' }), survey);
    expect([await db.submissions.count(), await db.syncQueue.count()]).toEqual([1, 0]);
  });

  it('hàng đợi ghi hỏng → không để lại bài "đã lưu" mà không bao giờ được gửi', async () => {
    const add = vi.spyOn(db.syncQueue, 'add').mockRejectedValueOnce(new Error('QuotaExceededError'));
    await expect(storeSubmission(makeSubmission(1), survey)).rejects.toThrow();
    add.mockRestore();
    expect([await db.submissions.count(), await db.surveys.count()]).toEqual([0, 0]);
    expect(await storeSubmission(makeSubmission(1), survey)).toBe(true);
  });
});
