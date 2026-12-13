/**
 * Kiểm thử tách dữ liệu theo TỪNG TÀI KHOẢN học sinh dùng chung một máy:
 *  - mã tài khoản / khóa nháp / khóa kịch bản Thí nghiệm tự do khác nhau giữa hai học sinh;
 *  - nháp mang tên tài khoản; nháp của học sinh khác không khôi phục được;
 *  - trạng thái quy trình 5 bước (bỏ qua Pre-test) của học sinh A không lộ sang học sinh B;
 *  - kịch bản đã lưu của A không hiện trong danh sách của B.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { accountIdOf, draftKey } from '../../utils/accountKey';
import { loadSavedScenarios, saveScenario, scenarioKeyFor, SCENARIO_KEY } from '../../utils/sandboxScenario';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import { useLabStore } from '../../store/useLabStore';

/** Kho giả thay localStorage (môi trường Node không có) */
function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, v)
  };
}

const A = { studentName: 'Nguyễn Văn An', classCode: '10A1', studentCode: 'HS001', seed: 11 };
const B = { studentName: 'Trần Thị Bình', classCode: '10A1', studentCode: 'HS002', seed: 22 };

describe('Tách dữ liệu theo tài khoản — khóa lưu trữ', () => {
  it('hai học sinh có mã tài khoản, khóa nháp và khóa kịch bản khác nhau', () => {
    expect(accountIdOf(A)).toBe('10A1-HS001');
    expect(accountIdOf(null)).toBe('khach');
    expect(accountIdOf(A)).not.toBe(accountIdOf(B));
    expect(draftKey(accountIdOf(A), 'vl10-x')).not.toBe(draftKey(accountIdOf(B), 'vl10-x'));
    expect(scenarioKeyFor(accountIdOf(A))).not.toBe(scenarioKeyFor(accountIdOf(B)));
    // Khách giữ khóa cũ → kịch bản lưu trước khi tách tài khoản không mất
    expect(scenarioKeyFor('khach')).toBe(SCENARIO_KEY);
  });
});

describe('Tách dữ liệu theo tài khoản — store', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', { value: memoryStorage(), configurable: true, writable: true });
  });

  const plugin = BUILTIN_PLUGINS[0];
  const st = useLabStore.getState;

  it('nháp ghi tên tài khoản; nháp của học sinh A không mở được khi B đăng nhập', () => {
    useLabStore.setState({ plugins: BUILTIN_PLUGINS });
    st().setSession(A);
    st().loadPlugin(plugin.id);
    const draftA = st().getDraft();
    expect(draftA.accountId).toBe('10A1-HS001');

    st().setSession(B);
    expect(st().restoreDraft(draftA)).toBe(false);

    st().setSession(A);
    expect(st().restoreDraft(draftA)).toBe(true);
  });

  it('bỏ qua Pre-test của học sinh A không ảnh hưởng học sinh B trên cùng máy', () => {
    useLabStore.setState({ plugins: BUILTIN_PLUGINS });
    st().setSession(A);
    st().loadPlugin(plugin.id);
    st().submitQuiz('pre'); // A bỏ qua Pre-test
    expect(st().processSkipped).toContain('pretest');

    st().setSession(B);
    st().loadPlugin(plugin.id);
    expect(st().processSkipped).not.toContain('pretest');
    expect(st().preSubmitted).toBe(false);

    st().setSession(A);
    st().loadPlugin(plugin.id);
    expect(st().processSkipped).toContain('pretest');
  });

  it('kịch bản Thí nghiệm tự do đã lưu của A không hiện với B', () => {
    const sc = { name: 'Bàn của An', items: ['den-con', 'coc-thuy-tinh'], pos: [[-0.5, 0, 0.35], [-0.5, 0.225, 0.35]], links: [-1, 0] };
    expect(saveScenario(accountIdOf(A), sc)).toBe(true);
    expect(loadSavedScenarios(accountIdOf(A)).map((x) => x.name)).toEqual(['Bàn của An']);
    expect(loadSavedScenarios(accountIdOf(B))).toEqual([]);
  });
});
