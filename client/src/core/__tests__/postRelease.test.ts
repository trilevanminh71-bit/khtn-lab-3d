/**
 * F5: bộ đệm hậu kì (EffectComposer, GTAO, bloom, SMAA) phải được giải phóng sau khi đồ họa hạ khỏi mức Cao,
 * nhưng không bị hủy / dựng lại liên tục khi mức chỉ nhấp nháy trong chốc lát.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

const post = vi.hoisted(() => ({ created: 0, disposed: 0 }));
vi.mock('../realismPost', () => ({
  createPostPipeline: () => {
    post.created++;
    return { render: () => true, dispose: () => void post.disposed++ };
  }
}));
const { applyRealism, disposeRealism, POST_RELEASE_MS, renderRealism } = await import('../realism');

const makeRenderer = (): THREE.WebGLRenderer => ({ shadowMap: {}, xr: { isPresenting: false } }) as unknown as THREE.WebGLRenderer;
const makeScene = (): THREE.Scene => {
  const s = new THREE.Scene();
  s.environment = new THREE.Texture();
  return s;
};
const cam = new THREE.PerspectiveCamera();

describe('Giải phóng bộ đệm hậu kì sau khi hạ mức', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    post.created = 0;
    post.disposed = 0;
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('ở dưới mức Cao đủ lâu → giải phóng; lên lại mức Cao → dựng lại', async () => {
    const r = makeRenderer();
    const s = makeScene();
    applyRealism(r, s, 2);
    await vi.dynamicImportSettled();
    expect(renderRealism(r, s, cam)).toBe(true);
    applyRealism(r, s, 1);
    expect(renderRealism(r, s, cam)).toBe(false);
    expect(post.disposed).toBe(0);
    await vi.advanceTimersByTimeAsync(POST_RELEASE_MS + 10);
    expect(post.disposed).toBe(1);
    applyRealism(r, s, 2);
    await vi.dynamicImportSettled();
    expect(post.created).toBe(2);
    expect(renderRealism(r, s, cam)).toBe(true);
  });

  it('chỉ hạ thoáng qua rồi lên lại → giữ nguyên, không dựng lại', async () => {
    const r = makeRenderer();
    const s = makeScene();
    applyRealism(r, s, 2);
    await vi.dynamicImportSettled();
    applyRealism(r, s, 1);
    await vi.advanceTimersByTimeAsync(POST_RELEASE_MS / 2);
    applyRealism(r, s, 2);
    await vi.advanceTimersByTimeAsync(POST_RELEASE_MS * 2);
    expect(post).toEqual({ created: 1, disposed: 0 });
  });

  it('hạ mức hoặc hủy lõi 3D khi gói hậu kì còn đang tải → không dựng bộ đệm thừa', async () => {
    const r = makeRenderer();
    const s = makeScene();
    applyRealism(r, s, 2);
    applyRealism(r, s, 1);
    const gone = makeRenderer();
    applyRealism(gone, s, 2);
    disposeRealism(gone);
    await vi.dynamicImportSettled();
    expect(post.created).toBe(0);
  });
});
