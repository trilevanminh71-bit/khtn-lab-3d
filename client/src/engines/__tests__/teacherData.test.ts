/**
 * Dữ liệu ở Cổng giáo viên:
 *  B4 bỏ qua câu hỏi sau → không tính vào mức tăng trưởng · B5 không gửi bài mẫu / DEMO lên máy chủ ·
 *  B6 bài thu cả bằng QR và LAN chỉ tính một lần · B10 mã QR bài tự tạo + quét lỗi · B11 CSV · B12 file sao lưu hỏng.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeSubmission } from './helpers/submission';
import { BUILTIN_PLUGINS, pluginByIndex, pluginIndexOf } from '../../plugins/pluginRegistry';
import { decodeQrPayload, encodeQrPayload } from '../../utils/qrSyncCodec';
import { cleanSubmission, dropQrCopies, gainMeasurable, growthByClass, isSampleRecord } from '../../utils/teacherStats';
import { flagLabel } from '../../utils/integrityFlags';
import type { LabPluginDef, QrPayload } from '../../types/lab';

vi.mock('dexie', () => import('./helpers/memoryDexie'));
const { db, restoreSubmissions } = await import('../../offline/db');
const { collectQrCode, payloadToSubmission } = await import('../../components/QrScannerModal');
const { toCsv } = await import('../../components/TeacherPortal');

const lesson = BUILTIN_PLUGINS[1];
const payload = (over: Partial<QrPayload> = {}): QrPayload => ({
  classCode: '10A1', studentCode: 'HS1', pluginIndex: 1, score: 80, preScore: 1, preMax: 3, postScore: 3, postMax: 3,
  relErrorPercent: 1, misconceptionMask: 0, likert: [5, 5, 5, 5, 5], durationSec: 900, createdAtMin: Math.floor(1_790_000_600_000 / 60000), ...over
});
const custom = (id: string): LabPluginDef => ({ ...BUILTIN_PLUGINS[0], id, shortTitle: id, source: 'wizard' });

beforeEach(async () => {
  await db.submissions.clear();
});

describe('B4: bỏ qua câu hỏi sau', () => {
  it('không kéo mức tăng trưởng của lớp xuống; điểm và số bài vẫn tính', () => {
    const rows = [makeSubmission(1), makeSubmission(2, { postScore: 0, postAnswered: false }), makeSubmission(3, { postScore: 0, flags: ['bo-qua-cau-hoi-sau'] })];
    const [g] = growthByClass(rows);
    expect(g).toMatchObject({ count: 3, gain: 1, post: 100, score: 80 });
    expect(rows.map(gainMeasurable)).toEqual([true, false, false]);
    expect(flagLabel('bo-qua-cau-hoi-sau')).toBe('Bỏ qua câu hỏi sau');
  });
});

describe('B5: bài mẫu', () => {
  it('nhận ra bài mẫu, bài mẫu từng bị gửi nhầm rồi tải về lại, và bài lớp DEMO', () => {
    expect(isSampleRecord(makeSubmission(1, { source: 'seed' }))).toBe(true);
    expect(isSampleRecord(makeSubmission(1, { uid: 'seed-10T1-HS01', source: 'lan' }))).toBe(true);
    expect(isSampleRecord(makeSubmission(1, { classCode: 'DEMO' }))).toBe(true);
    expect(isSampleRecord(makeSubmission(1, { source: 'qr' }))).toBe(false);
  });
});

describe('B6: một bài thu hai đường', () => {
  const qr = (over: Partial<QrPayload> = {}) => payloadToSubmission(payload(over), lesson.id);

  it('giữ bản đầy đủ, bất kể thứ tự; bản QR tải về từ máy chủ (source "lan") cũng nhận ra', () => {
    const full = makeSubmission(1);
    expect(dropQrCopies([qr(), full])).toEqual([full]);
    expect(dropQrCopies([full, { ...qr(), source: 'lan' }])).toEqual([full]);
  });

  it('giữ bài chỉ có QR, bài nộp phút khác, hai lần làm đầy đủ cùng phút, và mọi bài của khách', () => {
    const guest = { classCode: 'TUDO', studentCode: 'KHACH' };
    const rows = [makeSubmission(1), makeSubmission(1, { uid: '10A1-HS1-x-1790000000999' }), qr({ createdAtMin: payload().createdAtMin + 1 }), qr({ studentCode: 'HS2' }), makeSubmission(1, guest), qr(guest)];
    expect(dropQrCopies(rows)).toEqual(rows);
  });

  it('quét QR của bài đã nhận qua LAN → báo trùng, không thêm', async () => {
    await db.submissions.add(makeSubmission(1, { source: 'lan' }));
    const r = await collectQrCode(encodeQrPayload(payload()), BUILTIN_PLUGINS);
    expect(r).toMatchObject({ ok: true, isNew: false });
    expect(await db.submissions.count()).toBe(1);
  });
});

describe('B10: mã QR', () => {
  it('bài tự tạo: học sinh và giáo viên có danh sách bài khác nhau vẫn ra đúng bài', () => {
    const student = [...BUILTIN_PLUGINS, custom('bai-b')];
    const teacher = [...BUILTIN_PLUGINS, custom('bai-a'), custom('bai-b')];
    expect(pluginByIndex(pluginIndexOf('bai-b', student), teacher)?.id).toBe('bai-b');
    expect(pluginByIndex(pluginIndexOf('bai-c', [custom('bai-c')]), teacher)).toBeUndefined();
  });

  it('chỉ số lớn đi qua mã QR nguyên vẹn, chuỗi vẫn ngắn', () => {
    const index = pluginIndexOf('bai-b', [custom('bai-b')]);
    const text = encodeQrPayload(payload({ classCode: 'ABCDEFGHIJKL', studentCode: 'ABCDEFGHIJKL', pluginIndex: index, misconceptionMask: 0x7fffffff }));
    expect(text.length).toBeLessThan(120);
    const d = decodeQrPayload(text);
    expect(d.ok && d.payload.pluginIndex).toBe(index);
  });

  it('mã cũ vẫn đọc được: bài mặc định theo thứ tự, bài tự tạo từ 500 theo thứ tự id', () => {
    const all = [...BUILTIN_PLUGINS, custom('bai-b'), custom('bai-a')];
    BUILTIN_PLUGINS.forEach((p, i) => {
      expect(pluginIndexOf(p.id, all)).toBe(i);
      expect(pluginByIndex(i, all)?.id).toBe(p.id);
    });
    expect(pluginByIndex(500, all)?.id).toBe('bai-a');
    expect(pluginByIndex(501, all)?.id).toBe('bai-b');
    // Chuỗi QR do bản trước khi sửa (57b5bea) tạo ra
    const old = decodeQrPayload(OLD_QR);
    expect(old.ok && old.payload).toEqual(payload());
  });

  it('máy giáo viên chưa có bài tự tạo → vẫn thu, ghi rõ là chưa có bài', async () => {
    const r = await collectQrCode(encodeQrPayload(payload({ pluginIndex: pluginIndexOf('bai-la', []) })), BUILTIN_PLUGINS);
    expect(r).toMatchObject({ ok: true, isNew: true });
    expect(r.text).toContain('chưa có trên máy này');
  });

  it('bộ nhớ lỗi → báo chưa lưu được (không nói "Trùng") và cho quét lại', async () => {
    const add = vi.spyOn(db.submissions, 'add').mockRejectedValueOnce(new Error('QuotaExceededError'));
    const text = encodeQrPayload(payload());
    const bad = await collectQrCode(text, BUILTIN_PLUGINS);
    add.mockRestore();
    expect(bad).toMatchObject({ ok: false, retry: true });
    expect(bad.text).not.toContain('Trùng');
    expect(await collectQrCode(text, BUILTIN_PLUGINS)).toMatchObject({ ok: true, isNew: true });
  });
});

describe('B11: CSV mở bằng Excel', () => {
  const cell = (v: string | number): string => toCsv([[v]]).slice(1);
  it('ô bắt đầu bằng kí tự công thức bị vô hiệu', () => {
    expect(cell('=HYPERLINK("http://x","Bấm")')).toBe('"\'=HYPERLINK(""http://x"",""Bấm"")"');
    for (const c of ['=1+1', '+1+1', '-1+1', '@SUM(A1)', '\t=1', '\r=1', '-2+3+cmd|x']) expect(cell(c).replace(/^"/, '')[0], c).toBe("'");
  });
  it('số âm, số có dấu phẩy và tên thường giữ nguyên', () => {
    expect(cell(-5)).toBe('-5');
    expect(cell('-5')).toBe('-5');
    expect(cell('-0,5')).toBe('"-0,5"');
    expect(cell('Nguyễn An')).toBe('Nguyễn An');
    expect(cell('—')).toBe('—');
  });
});

describe('B12: file sao lưu hỏng', () => {
  it('thiếu trường → điền mặc định an toàn; không nhận dạng được → bỏ', () => {
    const r = cleanSubmission({ uid: 'u', pluginId: 'p', classCode: '10A1', studentCode: 'HS1', id: 7, source: 'backup', resultValue: null, misconceptions: 'x', sheet: { conclusion: 'a' } });
    expect(r).toMatchObject({ studentName: 'HS1', misconceptions: [], likert: [], score: 0, relErrorPercent: 999, source: 'lan', synced: false });
    expect(r?.resultValue).toBeNaN();
    expect(r).not.toHaveProperty('id');
    expect(r?.sheet).toBeUndefined();
    for (const bad of [null, 5, 'x', [], {}, { uid: 'u' }, { ...makeSubmission(1), uid: '' }]) expect(cleanSubmission(bad)).toBeNull();
  });

  it('bài đầy đủ đi qua không đổi', () => {
    const r = makeSubmission(1, { flags: ['lech-so-lieu'], postAnswered: true, sheet: { conclusion: 'k', criteria: [{ id: 'a', label: 'A', max: 5, earned: 5, explanation: '' }], trials: [{ index: 1, params: { s: 50 }, values: { t: 0.3 }, at: 1 }] } });
    expect(cleanSubmission(r)).toEqual(r);
  });

  it('khôi phục: báo số thêm / trùng / hỏng; lỗi giữa chừng thì không ghi gì', async () => {
    await db.submissions.add(makeSubmission(1));
    const file = [makeSubmission(1), makeSubmission(2), makeSubmission(2), null, { uid: 'u', pluginId: 'p', classCode: 'A', studentCode: 'B' }];
    expect(await restoreSubmissions(file)).toEqual({ added: 2, duplicates: 2, invalid: 1 });
    const add = vi.spyOn(db.submissions, 'add').mockImplementationOnce(add0).mockRejectedValueOnce(new Error('QuotaExceededError'));
    await expect(restoreSubmissions([makeSubmission(8), makeSubmission(9)])).rejects.toThrow();
    add.mockRestore();
    expect(await db.submissions.count()).toBe(3);
  });
});
const add0 = db.submissions.add.bind(db.submissions);
const OLD_QR = 'K1.10A1.HS1.1.28.1/3.3/3.A.0.55555.P0.HRFJZ.M55';
