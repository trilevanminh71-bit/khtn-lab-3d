/**
 * Kiểm thử nâng cấp di động & Thí nghiệm tự do:
 *  - pixelRatioFor giới hạn tối đa 1,5 trên thiết bị di động / cảm ứng, giữ nguyên hành vi desktop khi không bật cờ.
 *  - rotateItem xoay dụng cụ quanh trục Y theo góc radian và đồng bộ mảng rot khi xóa dụng cụ.
 *  - Store: sandboxRotate và sandboxSheetOpen đặt lại đúng khi thoát Thí nghiệm tự do hoặc đăng xuất.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { pixelRatioFor } from '../../core/deviceTier';
import { createWorld, removeFromWorld, rotateItem } from '../sandboxSim';
import { useLabStore } from '../../store/useLabStore';

describe('Giới hạn pixelRatio cho WebGL trên di động', () => {
  it('chỉ kẹp tối đa 1,5 khi mobileCap = true, giữ nguyên desktop khi mobileCap = false', () => {
    expect(pixelRatioFor(2, 3)).toBe(2);
    expect(pixelRatioFor(2, 3, true)).toBe(1.5);
    expect(pixelRatioFor(1, 1.25, true)).toBe(1.25);
    expect(pixelRatioFor(0, 3, true)).toBe(1);
  });
});

describe('Xoay dụng cụ trên bàn thí nghiệm tự do', () => {
  it('rotateItem xoay đúng slot quanh trục Y và chuẩn hóa góc trong [0, 2π)', () => {
    const items = ['den-con', 'coc-thuy-tinh'];
    let w = createWorld(items);
    expect(w.rot).toEqual([0, 0]);
    w = rotateItem(w, 1, Math.PI / 4);
    expect(w.rot?.[0]).toBe(0);
    expect(w.rot?.[1]).toBeCloseTo(Math.PI / 4, 6);
    w = rotateItem(w, 1, -Math.PI / 2);
    expect(w.rot?.[1]).toBeCloseTo(Math.PI * 1.75, 6);
    // Slot ngoài phạm vi → giữ nguyên không lỗi
    expect(rotateItem(w, 5, Math.PI / 4)).toBe(w);
    // Xóa slot 0 → rot của slot 1 dịch về vị trí 0
    const next = removeFromWorld(w, 0);
    expect(next.rot).toHaveLength(1);
    expect(next.rot?.[0]).toBeCloseTo(Math.PI * 1.75, 6);
  });
});

describe('Store: trạng thái bottom sheet & xoay dụng cụ', () => {
  beforeEach(() => {
    useLabStore.setState({ sandboxOn: false, sandboxItems: [], sandboxSel: null, sandboxSheetOpen: false });
  });

  it('sandboxRotate cập nhật góc xoay cho dụng cụ đang có trên bàn', () => {
    const st = useLabStore.getState();
    st.setSandbox(true);
    st.addSandboxItem('coc-thuy-tinh');
    st.sandboxRotate(0, Math.PI / 4);
    expect(useLabStore.getState().sandboxWorld.rot?.[0]).toBeCloseTo(Math.PI / 4, 6);
  });

  it('sandboxSheetOpen tự đóng khi thoát Thí nghiệm tự do hoặc đăng xuất', () => {
    const st = useLabStore.getState();
    st.setSandbox(true);
    st.setSandboxSheetOpen(true);
    expect(useLabStore.getState().sandboxSheetOpen).toBe(true);
    st.setSandbox(false);
    expect(useLabStore.getState().sandboxSheetOpen).toBe(false);
    st.setSandbox(true);
    st.setSandboxSheetOpen(true);
    st.logout();
    expect(useLabStore.getState().sandboxSheetOpen).toBe(false);
  });
});
