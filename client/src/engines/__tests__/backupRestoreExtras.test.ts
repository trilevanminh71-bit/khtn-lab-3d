/**
 * Khôi phục sao lưu: khảo sát và nhật ký chỉ được thêm phần máy chưa có, không nhân đôi, không đụng dữ liệu đang có.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditEntry, SurveyRecord } from '../../types/lab';

vi.mock('dexie', () => import('./helpers/memoryDexie'));
const { db, restoreBackupTables } = await import('../../offline/db');

const survey = (over: Partial<SurveyRecord> = {}): SurveyRecord => ({ pluginId: 'bai-1', studentCode: 'HS01', ratings: [5, 4, 5], comment: 'hay', createdAt: 1000, ...over });
const entry = (over: Partial<AuditEntry> = {}): AuditEntry => ({ at: 2000, type: 'submit', detail: 'HS01', ...over });

beforeEach(async () => {
  await db.surveys.clear();
  await db.auditLog.clear();
});

describe('restoreBackupTables', () => {
  it('khôi phục trên chính máy đã sao lưu, và khôi phục lần hai, không nhân đôi', async () => {
    await db.surveys.add(survey());
    await db.auditLog.add(entry());
    const file = { surveys: [survey({ id: 1 }), survey({ id: 2, studentCode: 'HS02' })], auditLog: [entry({ id: 1 }), entry({ id: 2, at: 3000 })] };

    expect(await restoreBackupTables(file.surveys, file.auditLog)).toEqual({ surveys: 1, auditLog: 1 });
    expect(await restoreBackupTables(file.surveys, file.auditLog)).toEqual({ surveys: 0, auditLog: 0 });
    expect(await db.surveys.count()).toBe(2);
    expect(await db.auditLog.count()).toBe(2);
  });

  it('id trong file trùng id đang có thì bản ghi đang có vẫn nguyên; bản ghi sai bị bỏ qua', async () => {
    await db.surveys.add(survey({ comment: 'của máy này' }));
    await restoreBackupTables([survey({ id: 1, comment: 'của máy khác' }), { pluginId: 3 }, null], [{ at: 'x' }]);
    expect((await db.surveys.toArray()).map((s) => s.comment)).toEqual(['của máy này', 'của máy khác']);
    expect(await db.auditLog.count()).toBe(0);
  });

  it('hai bản ghi giống hệt nhau trong file là hai bản ghi thật, vẫn giữ đủ hai', async () => {
    expect(await restoreBackupTables([], [entry(), entry()])).toEqual({ surveys: 0, auditLog: 2 });
    expect(await restoreBackupTables([], [entry(), entry()])).toEqual({ surveys: 0, auditLog: 0 });
  });
});
