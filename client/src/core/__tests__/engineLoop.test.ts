/**
 * Chạy ThreeEngineCore thật (renderer giả, thời gian giả) để bắt lỗi ở chỗ nối giữa lõi 3D và các bộ quyết định:
 *  - Chọn tay "Chân thực" trên máy chậm: dừng ở mức sàn Trung bình, không nhảy qua lại 1 ↔ 0, không đo FPS mãi.
 *  - Camera đang tự lướt mà học sinh xoay / phóng → nhường học sinh ngay; chỉ chạm thì lướt tiếp.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EngineCallbacks, EngineOptions } from '../ThreeEngineCore';
import type { SceneHandle } from '../../engines/sceneKit';
import { fakeElement, installFakeDom } from './fakeDom';

const gl = vi.hoisted(() => ({ loop: null as null | (() => void), el: null as unknown }));
vi.mock('../realism', () => ({ applyRealism: vi.fn(), disposeRealism: vi.fn(), renderRealism: () => false }));
vi.mock('three', async (orig) => {
  const real = await orig<typeof import('three')>();
  class WebGLRenderer {
    domElement = gl.el;
    shadowMap = {};
    xr = { enabled: false, isPresenting: false, addEventListener: () => undefined, removeEventListener: () => undefined };
    info = { autoReset: true, reset: () => undefined, render: { calls: 0, triangles: 0 }, memory: { geometries: 0, textures: 0 } };
    renderLists = { dispose: () => undefined };
    private pr = 1;
    setPixelRatio(p: number): void {
      this.pr = p;
    }
    getPixelRatio(): number {
      return this.pr;
    }
    setAnimationLoop(f: null | (() => void)): void {
      gl.loop = f;
    }
    setSize(): void {}
    setViewport(): void {}
    setClearColor(): void {}
    render(): void {}
    dispose(): void {}
    forceContextLoss(): void {}
  }
  class PMREMGenerator {
    fromScene(): { texture: unknown } {
      return { texture: new real.Texture() };
    }
    dispose(): void {}
  }
  return { ...real, WebGLRenderer, PMREMGenerator };
});

const THREE = await import('three');
installFakeDom();
const { ThreeEngineCore } = await import('../ThreeEngineCore');

function setup(opts: Partial<EngineOptions>, cb: Partial<EngineCallbacks> = {}): InstanceType<typeof ThreeEngineCore> {
  gl.el = fakeElement();
  const noop = (): void => undefined;
  const e = new ThreeEngineCore(
    { clientWidth: 390, clientHeight: 600, appendChild: noop } as unknown as HTMLElement,
    { onInteract: noop, onSnap: noop, onSlide: noop, onHover: noop, onPerf: noop, onQualityChange: noop, onContextLost: noop, ...cb },
    { quality: 2, autoAdaptive: true, minFps: 28, highContrast: false, ...opts } as EngineOptions
  );
  e.setMainScene({
    root: new THREE.Group(),
    interactive: [],
    snapPoints: [],
    cameraPosition: new THREE.Vector3(0, 2, 4),
    cameraTarget: new THREE.Vector3(),
    update: noop,
    tick: noop,
    dispose: noop
  } as SceneHandle);
  return e;
}
/** Chạy `seconds` giây, mỗi khung dài ms */
function play(seconds: number, ms: number): void {
  for (let t = 0; t < seconds * 1000; t += ms) {
    vi.advanceTimersByTime(ms);
    gl.loop?.();
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance', 'Date', 'setTimeout', 'clearTimeout'] });
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Chọn tay "Chân thực" trên máy chậm', () => {
  it('chỉ lùi tới Trung bình rồi đứng yên, có báo máy chậm', () => {
    const levels: number[] = [];
    const slow = vi.fn();
    const e = setup({ startQuality: 2, floor: 1 }, { onQualityChange: (q) => void levels.push(q), onTooSlow: slow });
    const set = vi.spyOn(e, 'setQuality');
    play(60, 50); // 20 khung/giây suốt 1 phút
    expect(levels).toEqual([1]);
    expect(set).toHaveBeenCalledTimes(1);
    expect(slow).toHaveBeenCalled();
    e.dispose();
  });

  it('đã ở mức sàn và đo xong → cảnh đứng yên được giảm nhịp', () => {
    let draws = 0;
    const e = setup({ startQuality: 1, floor: 1 });
    play(20, 40); // 25 khung/giây: chậm
    vi.spyOn(e.renderer, 'render').mockImplementation(() => void draws++);
    play(2, 1000 / 120); // nhịp màn hình 120 Hz
    expect(draws / 2).toBeLessThan(40);
    e.dispose();
  });
});

describe('Chế độ Tự động trên máy chậm ở Trung bình nhưng mượt ở Thấp', () => {
  it('thử lại một lần rồi ở yên mức Thấp và cho cảnh đứng yên giảm nhịp', () => {
    const levels: number[] = [];
    let level = 1;
    const e = setup({ startQuality: 1 }, { onQualityChange: (q) => void levels.push((level = q)) });
    for (let i = 0; i < 180; i++) play(1, level >= 1 ? 50 : 1000 / 120);
    expect(levels).toEqual([0, 1, 0]);
    let draws = 0;
    vi.spyOn(e.renderer, 'render').mockImplementation(() => void draws++);
    play(2, 1000 / 120);
    expect(draws / 2).toBeLessThan(40);
    e.dispose();
  });
});

describe('Camera tự lướt nhường học sinh', () => {
  const flying = (): InstanceType<typeof ThreeEngineCore> => {
    const e = setup({ autoAdaptive: false });
    play(0.1, 16);
    e.setView('side', null);
    play(0.1, 16);
    return e;
  };
  it('học sinh xoay giữa chừng → camera ở lại góc học sinh chọn', () => {
    const e = flying();
    e.controls.dispatchEvent({ type: 'start' });
    e.camera.position.set(-1, 2, 3);
    play(0.2, 16);
    e.controls.dispatchEvent({ type: 'end' });
    play(1, 16);
    expect(e.camera.position.distanceTo(new THREE.Vector3(-1, 2, 3))).toBeLessThan(0.05);
    e.dispose();
  });

  it('lăn chuột phóng to giữa chừng → không bị kéo lại', () => {
    const e = flying();
    const wheel = Object.assign(new Event('wheel', { cancelable: true }), { deltaY: -400, deltaMode: 0, ctrlKey: false, clientX: 100, clientY: 100 });
    e.renderer.domElement.dispatchEvent(wheel);
    play(1, 16);
    expect(e.camera.position.x).toBeLessThan(3.5); // đích của góc nhìn cạnh là x ≈ 4,4
    e.dispose();
  });

  it('chỉ chạm, không xoay → lướt tiếp tới đích', () => {
    const e = flying();
    e.controls.dispatchEvent({ type: 'start' });
    play(0.05, 16);
    e.controls.dispatchEvent({ type: 'end' });
    play(1, 16);
    expect(e.camera.position.x).toBeGreaterThan(4);
    e.dispose();
  });
});
