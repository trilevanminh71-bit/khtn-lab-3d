/** Hoạt cảnh lắc bình (chuẩn độ) và tế bào đáp ứng (truyền tin) báo "đang chuyển động" để lõi 3D vẽ đủ nhịp; xong thì thôi. */
import { describe, expect, it } from 'vitest';
import { installFakeDom } from '../../core/__tests__/fakeDom';
import { sceneMotionCount } from '../../core/sceneMotion';
import type { SceneHandle } from '../sceneKit';

installFakeDom();
const { buildTitrationScene } = await import('../chemistry/chemistrySceneBuilder');
const { buildSignalScene } = await import('../biology/cellSceneBuilder');

/** Số khung có báo chuyển động trong `seconds` giây */
function moving(h: SceneHandle, seconds: number): number {
  let n = 0;
  for (let i = 0; i < seconds * 60; i++) {
    const c = sceneMotionCount();
    h.tick(1 / 60);
    if (sceneMotionCount() !== c) n++;
  }
  return n;
}

describe('Báo chuyển động', () => {
  it('chuẩn độ: đủ nhịp suốt 1,5 s lắc bình, sau đó trở về yên', () => {
    const h = buildTitrationScene({});
    moving(h, 3);
    h.update({ drip: true, flaskColor: '#f9a8d4' }, 1);
    expect(moving(h, 1.4)).toBe(84);
    h.update({ drip: false, flaskColor: '#f9a8d4' }, 1);
    moving(h, 3);
    expect(moving(h, 2)).toBe(0);
  });

  it('truyền tin tế bào: đủ nhịp khi tế bào đích đang đổi trạng thái', () => {
    const h = buildSignalScene();
    h.update({ stage: 2, response: 1, L: 50 }, 1);
    expect(moving(h, 1)).toBeGreaterThan(50);
    moving(h, 15);
    expect(moving(h, 1)).toBe(0);
  });
});
