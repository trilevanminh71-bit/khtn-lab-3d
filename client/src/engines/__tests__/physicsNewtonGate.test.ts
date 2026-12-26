/** P8 – Bài 15: cổng quang điện và quãng đường xe chạy trong cảnh 3D phải theo thông số s */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type * as THREE from 'three';
import type { SceneHandle } from '../sceneKit';
import { buildTrackScene } from '../physics/physicsSceneBuilder';
import { getSolver } from '../solverRegistry';
import { ctxOf, lesson, stubCanvas } from './physicsTestKit';

const p = lesson('vl10-dinh-luat-2-newton');
const solver = getSolver(p.solverId);
const byTag = (h: SceneHandle, tag: string): THREE.Object3D => h.interactive.find((o) => o.userData.tag === tag) as THREE.Object3D;

/** Đặt s, gắn cổng, thả xe: trả về quãng đường (đơn vị cảnh) tới cổng và quãng đường xe đã chạy */
function run(h: SceneHandle, s: number, nonce: number): { gate: number; travel: number } {
  const cart = byTag(h, 'ball');
  const ctx = ctxOf(p, { s }, 3);
  h.update(solver.preview(ctx), nonce);
  const x0 = cart.position.x;
  for (let i = 0; i < 120; i++) h.tick(0.016);
  h.update(solver.measure(ctx).visual, nonce + 1);
  for (let i = 0; i < 400; i++) h.tick(0.016);
  expect(byTag(h, 'gate').position.x).toBeCloseTo(h.snapPoints[0].position.x, 6);
  return { gate: h.snapPoints[0].position.x - x0, travel: cart.position.x - x0 };
}

describe('P8 – cổng quang điện theo quãng đường s', () => {
  beforeAll(stubCanvas);
  afterAll(() => vi.unstubAllGlobals());

  it('khoảng cách tới cổng tỉ lệ với s; xe chạy tới đúng cổng', () => {
    const h = buildTrackScene(p.sceneOptions);
    const snap = h.snapPoints[0];
    byTag(h, 'gate').position.copy(snap.position);
    snap.filled = true;
    const far = run(h, 100, 1);
    for (const s of [20, 50, 80, 100]) {
      const r = run(h, s, s * 10);
      expect(r.gate / far.gate, `s = ${s}`).toBeCloseTo(s / 100, 6);
      expect(r.travel).toBeCloseTo(r.gate, 6);
    }
  });
  it('bài tự tạo không gửi vị trí cổng: cổng ở chỗ cũ, xe chạy hết băng', () => {
    const h = buildTrackScene(p.sceneOptions);
    const x = h.snapPoints[0].position.x;
    const cart = byTag(h, 'ball');
    h.update({ progress: 1, animMs: 1000 }, 1);
    for (let i = 0; i < 100; i++) h.tick(0.016);
    expect(h.snapPoints[0].position.x).toBe(x);
    expect(cart.position.x).toBeGreaterThan(x);
  });
});
