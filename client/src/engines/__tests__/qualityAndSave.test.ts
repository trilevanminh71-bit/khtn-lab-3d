/**
 * Kiểm thử hai nâng cấp trải nghiệm:
 *  - Chất lượng 3D theo máy (core/deviceTier): RAM / CPU / màn hình → Thấp / Trung bình / Cao; trần pixelRatio 1 / 1,5 / 2;
 *    cài đặt cũ "Đồ họa máy yếu" chuyển đúng sang mức Thấp; store đổi mức khi người dùng chọn trong Cài đặt.
 *  - Chip "Đã lưu": flushDraft cập nhật saveState / lastSavedAt khi IndexedDB ghi được, báo lỗi khi ghi hỏng,
 *    không làm gì khi chưa có bài để lưu.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { detectQualityTier, pixelRatioFor, qualityCeiling, resolveQualityLevel, type DeviceProbe } from '../../core/deviceTier';

const saveDraftMock = vi.hoisted(() => vi.fn<(d: unknown) => Promise<void>>());
vi.mock('../../offline/db', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../offline/db')>();
  return { ...real, saveDraft: saveDraftMock };
});

const { draftStatusKey, useLabStore } = await import('../../store/useLabStore');

const probe = (over: Partial<DeviceProbe>): DeviceProbe => ({ screenW: 1920, screenH: 1080, dpr: 1, ...over });

describe('Chất lượng 3D tự dò theo máy', () => {
  it('máy yếu (RAM ≤ 2 GB hoặc ≤ 2 luồng, hoặc 4 GB + 4 luồng) → Thấp', () => {
    expect(detectQualityTier(probe({ deviceMemory: 2, cores: 8 }))).toBe('low');
    expect(detectQualityTier(probe({ deviceMemory: 8, cores: 2 }))).toBe('low');
    expect(detectQualityTier(probe({ deviceMemory: 4, cores: 4 }))).toBe('low');
  });

  it('điện thoại → Trung bình kể cả khi cấu hình cao', () => {
    expect(detectQualityTier(probe({ deviceMemory: 8, cores: 8, screenW: 412, screenH: 915, dpr: 2.6 }))).toBe('medium');
  });

  it('máy tính mạnh → Cao; trình duyệt không cho biết RAM vẫn xét theo CPU', () => {
    expect(detectQualityTier(probe({ deviceMemory: 8, cores: 8 }))).toBe('high');
    expect(detectQualityTier(probe({ cores: 10, screenW: 1440, screenH: 900, dpr: 2 }))).toBe('high');
  });

  it('máy tầm trung → Trung bình', () => {
    expect(detectQualityTier(probe({ deviceMemory: 8, cores: 4 }))).toBe('medium');
    expect(detectQualityTier(probe({}))).toBe('medium');
  });

  it('trần pixelRatio 1 / 1,5 / 2 và không vượt mật độ màn hình', () => {
    expect(pixelRatioFor(0, 3)).toBe(1);
    expect(pixelRatioFor(1, 3)).toBe(1.5);
    expect(pixelRatioFor(2, 3)).toBe(2);
    expect(pixelRatioFor(2, 1)).toBe(1);
    expect(pixelRatioFor(1, 1.25)).toBe(1.25);
  });

  it('chọn tay ghi đè mức tự dò; cài đặt cũ "Đồ họa máy yếu" = Thấp', () => {
    const strong = probe({ deviceMemory: 8, cores: 16 });
    // Tự động: bắt đầu ở Trung bình, trần vẫn là Cao (F3)
    expect(resolveQualityLevel('auto', false, strong)).toBe(1);
    expect(qualityCeiling('auto', false, strong)).toBe(2);
    expect(resolveQualityLevel('high', false, strong)).toBe(2);
    expect(resolveQualityLevel('low', false, strong)).toBe(0);
    expect(resolveQualityLevel('medium', false, strong)).toBe(1);
    expect(resolveQualityLevel(undefined, true, strong)).toBe(0);
    expect(resolveQualityLevel(undefined, false, strong)).toBe(1);
  });

  it('store: chọn mức trong Cài đặt đổi qualityLevel và giữ cờ cũ khớp', () => {
    useLabStore.getState().updateSettings({ graphicsQuality: 'low' });
    expect(useLabStore.getState().qualityLevel).toBe(0);
    expect(useLabStore.getState().settings.lowEndGraphics).toBe(true);
    useLabStore.getState().updateSettings({ graphicsQuality: 'high' });
    expect(useLabStore.getState().qualityLevel).toBe(2);
    expect(useLabStore.getState().settings.lowEndGraphics).toBe(false);
    // Đổi cài đặt khác không đụng tới mức hiện tại (Auto-FPS có thể đang hạ)
    useLabStore.getState().setQualityLevel(1);
    useLabStore.getState().updateSettings({ soundEnabled: false });
    expect(useLabStore.getState().qualityLevel).toBe(1);
  });
});

describe('Chip "Đã lưu" — trạng thái lưu nháp', () => {
  beforeEach(() => {
    saveDraftMock.mockReset();
    useLabStore.setState({ submitted: false, trials: [], completedSteps: [], saveState: 'idle', lastSavedAt: null, saveKey: '' });
  });

  it('chưa có bài để lưu → không ghi, không đổi trạng thái', async () => {
    await useLabStore.getState().flushDraft();
    expect(saveDraftMock).not.toHaveBeenCalled();
    expect(useLabStore.getState().saveState).toBe('idle');
  });

  it('ghi thành công → "Đang lưu…" rồi "Đã lưu" kèm thời điểm, đúng lượt bài hiện tại', async () => {
    let finish: () => void = () => undefined;
    saveDraftMock.mockImplementationOnce(() => new Promise<void>((r) => (finish = r)));
    useLabStore.setState({ completedSteps: [useLabStore.getState().plugin.steps[0].id] });
    const p = useLabStore.getState().flushDraft();
    expect(useLabStore.getState().saveState).toBe('saving');
    finish();
    await p;
    const s = useLabStore.getState();
    expect(s.saveState).toBe('saved');
    expect(s.lastSavedAt).not.toBeNull();
    expect(s.saveKey).toBe(draftStatusKey(s.getDraft()));
  });

  it('tự lưu lặp lại nội dung cũ → lưu lặng lẽ, không nháy "Đang lưu…"', async () => {
    saveDraftMock.mockResolvedValue(undefined);
    useLabStore.setState({ completedSteps: [useLabStore.getState().plugin.steps[0].id] });
    await useLabStore.getState().flushDraft();
    const p = useLabStore.getState().flushDraft();
    expect(useLabStore.getState().saveState).toBe('saved');
    await p;
    expect(saveDraftMock).toHaveBeenCalledTimes(2);
  });

  it('IndexedDB lỗi → trạng thái lỗi, promise không bị từ chối', async () => {
    saveDraftMock.mockRejectedValueOnce(new Error('QuotaExceededError'));
    useLabStore.setState({ completedSteps: [useLabStore.getState().plugin.steps[0].id], conclusion: 'nội dung mới' });
    await expect(useLabStore.getState().flushDraft()).resolves.toBeUndefined();
    expect(useLabStore.getState().saveState).toBe('error');
  });
});
