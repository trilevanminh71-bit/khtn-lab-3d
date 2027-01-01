/**
 * Kiểm thử tự lưu bàn "Thí nghiệm tự do": tải lại trang không mất, máy dùng chung không lẫn bàn giữa các tài khoản,
 * dữ liệu lưu bị hỏng thì coi như bàn trống.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const memory = vi.hoisted(() => {
  const data = new Map<string, string>();
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() {
      return data.size;
    }
  };
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
  return data;
});
vi.mock('dexie', () => import('./helpers/memoryDexie'));

const student = (code: string) => ({ role: 'student' as const, name: `Học sinh ${code}`, classCode: '10A1', studentCode: code, autoCode: false, savedAt: 1 });
const teacher = { role: 'teacher' as const, name: 'Cô giáo', savedAt: 1 };

/** Mở lại ứng dụng như sau khi tải lại trang (bộ nhớ trình duyệt giữ nguyên) */
async function open() {
  vi.resetModules();
  const { useLabStore } = await import('../../store/useLabStore');
  return () => useLabStore.getState();
}
/** Chờ tới lượt tự lưu */
const settle = (): void => void vi.advanceTimersByTime(2000);

beforeEach(() => {
  memory.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('tự lưu bàn thí nghiệm tự do', () => {
  it('tải lại trang: còn nguyên dụng cụ, vị trí và trạng thái', async () => {
    let st = await open();
    st().loginStudent(student('01'));
    st().addSandboxItem('coc-thuy-tinh');
    st().addSandboxItem('chai-hcl');
    st().sandboxPlace(0, 0.4, 0, 0.2);
    st().togglePpe('goggles');
    st().togglePpe('gloves');
    st().togglePpe('labelCheck');
    st().sandboxControl(1, 'open', 1);
    expect(st().sandboxWorld.states[1].open).toBe(1);
    const before = st().sandboxWorld;
    settle();

    st = await open();
    expect(st().sandboxItems).toEqual(['coc-thuy-tinh', 'chai-hcl']);
    expect(st().sandboxWorld.pos).toEqual(before.pos);
    expect(st().sandboxWorld.states).toEqual(before.states);
  });

  it('đổi học sinh: mỗi người một bàn, không ai thấy bàn của người khác', async () => {
    const st = await open();
    st().loginStudent(student('01'));
    st().addSandboxItem('coc-thuy-tinh');
    // đổi người ngay, chưa tới lượt tự lưu
    st().loginStudent(student('02'));
    expect(st().sandboxItems).toEqual([]);
    st().addSandboxItem('den-con');
    st().loginStudent(student('01'));
    expect(st().sandboxItems).toEqual(['coc-thuy-tinh']);
    st().loginStudent(student('02'));
    expect(st().sandboxItems).toEqual(['den-con']);
  });

  it('đăng xuất hoặc giáo viên vào: không còn bàn của học sinh; đăng nhập lại thì có lại', async () => {
    const st = await open();
    st().loginStudent(student('01'));
    st().addSandboxItem('coc-thuy-tinh');
    st().logout();
    expect(st().sandboxItems).toEqual([]);
    st().loginStudent(student('01'));
    expect(st().sandboxItems).toEqual(['coc-thuy-tinh']);
    st().loginTeacher(teacher);
    expect(st().sandboxItems).toEqual([]);
  });

  it('tab cũ (chưa đụng vào bàn) đăng xuất hay đổi người không xóa bàn tab khác đã lưu', async () => {
    const stale = await open();
    stale().loginStudent(student('01'));
    const other = await open();
    other().loginStudent(student('01'));
    other().addSandboxItem('coc-thuy-tinh');
    settle();
    stale().logout();
    const fresh = await open();
    fresh().loginStudent(student('01'));
    expect(fresh().sandboxItems).toEqual(['coc-thuy-tinh']);
  });

  /** Hai tab cùng một học sinh: tab cũ mở bàn một món, tab kia bày thành hai món và đã lưu */
  async function twoTabs() {
    const first = await open();
    first().loginStudent(student('01'));
    first().setSandbox(true);
    first().addSandboxItem('coc-thuy-tinh');
    settle();
    const second = await open();
    second().loginStudent(student('01'));
    second().addSandboxItem('den-con');
    settle();
    return { stale: first, fresh: second };
  }
  const saved = (): string[] => (JSON.parse(memory.get('atomix_sandbox_table:10A1-01') ?? '{"items":[]}') as { items: string[] }).items;
  const run = (st: Awaited<ReturnType<typeof open>>): void => {
    for (let n = 0; n < 5; n++) {
      st().sandboxAdvance(0.5);
      settle();
    }
  };

  it('tab cũ chỉ để mô phỏng chạy thì không ghi đè bàn tab khác đã lưu, đăng xuất cũng vậy', async () => {
    const { stale } = await twoTabs();
    stale().setSandbox(true);
    run(stale);
    expect(saved()).toEqual(['coc-thuy-tinh', 'den-con']);
    stale().sandboxAdvance(0.5);
    stale().logout();
    expect(saved()).toEqual(['coc-thuy-tinh', 'den-con']);
  });

  it('em thao tác thật ở tab cũ thì thao tác đó vẫn được lưu', async () => {
    const { stale } = await twoTabs();
    stale().setSandbox(true);
    stale().addSandboxItem('chai-hcl');
    run(stale);
    expect(saved()).toEqual(['coc-thuy-tinh', 'chai-hcl']);
  });

  it('quay lại tab cũ: nạp bàn mới nhất trước khi em làm tiếp, không mất món nào', async () => {
    const { stale } = await twoTabs();
    stale().setSandbox(true);
    stale().syncSandboxBench(); // chạy khi tab được hiện / được chọn lại
    expect(stale().sandboxItems).toEqual(['coc-thuy-tinh', 'den-con']);
    stale().addSandboxItem('chai-hcl');
    settle();
    expect(saved()).toEqual(['coc-thuy-tinh', 'den-con', 'chai-hcl']);
  });

  it('chỉ một tab: kết quả mô phỏng chạy vẫn được lưu như cũ', async () => {
    const st = await open();
    st().loginStudent(student('01'));
    st().setSandbox(true);
    st().addSandboxItem('coc-thuy-tinh');
    settle();
    run(st);
    const t = st().sandboxWorld.t;
    expect(t).toBeGreaterThan(0);
    const again = await open();
    expect(again().sandboxWorld.t).toBe(t);
  });

  const scenario = { name: 'Bàn thử', items: ['den-con'], pos: [[0, 0, 0]], links: [-1] };

  it('chưa đăng nhập đang xem bàn rồi đăng nhập: bàn đi theo em, khi tài khoản chưa có bàn', async () => {
    const st = await open();
    st().loadSandboxScenario(scenario);
    st().loginStudent(student('01'));
    expect(st().sandboxItems).toEqual(['den-con']);
    // bàn giờ là của em: bàn khách không còn bản sao cho người sau
    st().logout();
    st().loginStudent(student('02'));
    expect(st().sandboxItems).toEqual([]);
    st().loginStudent(student('01'));
    expect(st().sandboxItems).toEqual(['den-con']);
  });

  it('tài khoản đã có bàn riêng: giữ bàn của em, bàn khách được cất và báo cho em biết', async () => {
    const st = await open();
    st().loginStudent(student('01'));
    st().addSandboxItem('coc-thuy-tinh');
    st().logout();
    st().loadSandboxScenario(scenario);
    st().loginStudent(student('01'));
    expect(st().sandboxItems).toEqual(['coc-thuy-tinh']);
    expect(st().toasts.map((t) => t.text).join()).toContain('cất riêng');
    expect(memory.get('atomix_sandbox_table:khach')).toContain('den-con');
  });

  it('bàn khách cũ còn trong máy (em không hề xem) thì không bị gán cho người đăng nhập', async () => {
    let st = await open();
    st().loadSandboxScenario(scenario);
    settle();
    st = await open();
    st().loginStudent(student('01'));
    expect(st().sandboxItems).toEqual([]);
    expect(memory.get('atomix_sandbox_table:khach')).toContain('den-con');
  });

  it('đăng xuất xong không bày bàn khách ra cho người sau, mà cũng không xóa nó', async () => {
    let st = await open();
    st().loadSandboxScenario(scenario);
    settle();
    st = await open();
    st().loginStudent(student('01'));
    st().logout();
    expect(st().sandboxItems).toEqual([]);
    // người tiếp theo không bị gán bàn lạ
    st().loginStudent(student('02'));
    expect(st().sandboxItems).toEqual([]);
    expect(memory.get('atomix_sandbox_table:khach')).toContain('den-con');
  });

  /** Mở một link chia sẻ kịch bản trong đúng phiên bản ứng dụng vừa mở */
  const openLink = async (): Promise<void> => {
    const { openScenarioLink } = await import('../../utils/openScenarioLink');
    const { encodeScenario } = await import('../../utils/sandboxScenario');
    openScenarioLink(encodeScenario(scenario));
  };

  it('link chia sẻ không ghi đè bàn đang bày khi chưa hỏi', async () => {
    const st = await open();
    st().loginStudent(student('01'));
    st().addSandboxItem('coc-thuy-tinh');
    settle();
    await openLink();
    expect(st().sandboxItems).toEqual(['coc-thuy-tinh']);
    expect(st().confirm?.message).toContain('(1 món)');
    st().confirm?.onConfirm();
    expect(st().sandboxItems).toEqual(['den-con']);
  });

  it('link chia sẻ: bàn trống thì mở luôn; bàn khách đã lưu cũng được hỏi trước', async () => {
    let st = await open();
    await openLink();
    expect(st().confirm).toBeNull();
    expect(st().sandboxItems).toEqual(['den-con']);
    settle();
    st = await open();
    st().loginStudent(student('03'));
    st().logout();
    await openLink();
    expect(st().confirm).not.toBeNull();
    // bàn khách không bày trên màn hình nhưng vẫn còn trong máy nên phải hỏi
    expect(st().sandboxItems).toEqual([]);
  });

  it('dọn bàn rồi tải lại: bàn trống', async () => {
    let st = await open();
    st().loginStudent(student('01'));
    st().addSandboxItem('coc-thuy-tinh');
    settle();
    st().clearSandbox();
    settle();
    st = await open();
    expect(st().sandboxItems).toEqual([]);
  });

  it.each(['không phải JSON', '{"v":1,"items":["dụng-cụ-lạ"],"world":{}}', '{"v":1,"items":"coc","world":{}}', 'null'])('dữ liệu lưu hỏng (%s) → bàn trống, không sập', async (raw) => {
    let st = await open();
    st().loginStudent(student('01'));
    st().addSandboxItem('coc-thuy-tinh');
    settle();
    const key = [...memory.keys()].find((k) => k.startsWith('atomix_sandbox_table:')) as string;
    memory.set(key, raw);
    st = await open();
    expect(st().sandboxItems).toEqual([]);
  });
});
