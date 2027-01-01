/**
 * Máy dùng chung: bài nộp đọc lại theo đúng tài khoản (lớp + mã HS). Hai học sinh khác lớp trùng mã không thấy bài của nhau.
 */
import { describe, expect, it, vi } from 'vitest';
import { makeSubmission } from './helpers/submission';

vi.mock('dexie', () => import('./helpers/memoryDexie'));
const { db, listSubmissionsOf } = await import('../../offline/db');

describe('listSubmissionsOf', () => {
  it('chỉ trả bài của đúng lớp và mã học sinh; khách không có bài', async () => {
    await db.submissions.add(makeSubmission(1, { classCode: '10A1', studentCode: 'HS01' }));
    await db.submissions.add(makeSubmission(2, { classCode: '10A2', studentCode: 'HS01' }));
    await db.submissions.add(makeSubmission(3, { classCode: '10A1', studentCode: 'HS02' }));

    const rows = await listSubmissionsOf({ classCode: '10A2', studentCode: 'HS01' });
    expect(rows.map((r) => `${r.classCode}-${r.studentCode}`)).toEqual(['10A2-HS01']);
    expect(await listSubmissionsOf(null)).toEqual([]);
  });
});
