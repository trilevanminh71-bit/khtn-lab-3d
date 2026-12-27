/**
 * B3 — làm lại bài đã nộp là một LƯỢT MỚI: thời điểm bắt đầu mới, không mang theo bước đã bỏ qua của lượt trước.
 * B9 — máy dùng chung: nhật kí thao tác của học sinh trước không đi kèm bài của học sinh sau.
 * F7 — số đo hiệu năng mỗi giây chỉ vào kho khi có khung đang hiện nó.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('dexie', () => import('./helpers/memoryDexie'));
const { useLabStore } = await import('../../store/useLabStore');
const { getActionLog, logAction } = await import('../../utils/bugSnapshot');
const { loadLatestProcess } = await import('../../utils/processSteps');

const A = { studentName: 'Nguyễn Văn An', classCode: '10A1', studentCode: 'HS001', seed: 11 };
const B = { studentName: 'Trần Thị Bình', classCode: '10A1', studentCode: 'HS002', seed: 22 };
const st = useLabStore.getState;
const PERF = { fps: 60, drawCalls: 1, triangles: 1, geometries: 1, textures: 1, memoryMb: null, pixelRatio: 1 };

beforeEach(() => {
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) },
    configurable: true,
    writable: true
  });
});

describe('B3: lượt làm thứ hai', () => {
  const reopen = async (after?: () => void) => {
    st().setSession(A);
    st().loadPlugin(st().plugins[0].id);
    st().skipProcessStep('ppe');
    st().markProcessStep('simulate');
    const first = st().startedAt;
    // Chưa nộp: mở lại bài vẫn nối tiếp đúng lượt cũ
    await new Promise((r) => setTimeout(r, 5));
    st().loadPlugin(st().plugins[0].id);
    expect(st().startedAt).toBe(first);
    st().markSubmitted();
    after?.();
    await new Promise((r) => setTimeout(r, 5));
    st().loadPlugin(st().plugins[0].id);
    return first;
  };

  it('nộp xong mở lại bài → startedAt mới, không còn bước bỏ qua', async () => {
    const first = await reopen();
    expect(st().startedAt).toBeGreaterThan(first);
    expect(st().processSkipped).toEqual([]);
    expect(st().processMarked).toEqual([]);
    expect(st().submitted).toBe(false);
  });

  it('bấm thêm bước quy trình SAU khi nộp không làm sống lại lượt cũ', async () => {
    const first = await reopen(() => st().markProcessStep('data'));
    expect(st().startedAt).toBeGreaterThan(first);
    expect(loadLatestProcess(localStorage, '10A1-HS001', st().plugin.id)?.marked ?? []).toEqual([]);
  });

  it('renewAttempt: đổi mã lượt nhưng giữ số liệu và gần như giữ thời gian làm bài', () => {
    st().loadPlugin(st().plugins[0].id);
    st().setConclusion('abc');
    const t = st().startedAt;
    st().renewAttempt();
    expect(st().startedAt).toBe(t + 1);
    expect(st().conclusion).toBe('abc');
  });
});

describe('B9: nhật kí thao tác', () => {
  it('đổi học sinh hoặc đăng xuất → nhật kí chỉ còn của người mới', () => {
    st().setSession(A);
    logAction('measure', 'của An');
    st().setSession(B);
    expect(JSON.stringify(getActionLog())).not.toMatch(/HS001|của An/);
    expect(JSON.stringify(getActionLog())).toContain('HS002');
    logAction('measure', 'của Bình');
    st().logout();
    expect(JSON.stringify(getActionLog())).not.toMatch(/HS002|của Bình/);
  });

  it('đăng nhập qua sảnh vẫn ghi dòng đăng nhập của chính người đó', () => {
    logAction('measure', 'người trước');
    st().loginStudent({ role: 'student', name: B.studentName, classCode: '10A2', studentCode: 'HS009', autoCode: false, savedAt: 1 });
    const log = JSON.stringify(getActionLog());
    expect(log).toContain('login-student');
    expect(log).not.toContain('người trước');
  });
});

describe('F7: hiệu năng', () => {
  it('không mở KHKT / Debug → setPerf không làm kho đổi', () => {
    useLabStore.setState({ khktMode: false, debugMode: false, perf: null });
    const seen = vi.fn();
    const off = useLabStore.subscribe(seen);
    st().setPerf(PERF);
    expect(seen).not.toHaveBeenCalled();
    st().setKhktMode(true);
    st().setPerf(PERF);
    expect(st().perf).toEqual(PERF);
    st().setKhktMode(false);
    off();
  });
});
