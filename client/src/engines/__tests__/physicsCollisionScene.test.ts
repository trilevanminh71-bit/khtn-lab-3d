/**
 * P7 – Bài 30: hoạt cảnh phải cho thấy va chạm ngay trên băng, giữa hai cổng quang điện, và chuyển động sau va chạm,
 * với MỌI cặp tốc độ hợp lệ. Dựng cảnh thật, dùng trạng thái do bộ giải thật trả về.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type * as THREE from 'three';
import { getSolver } from '../solverRegistry';
import { buildAirtrackScene } from '../physics/practicalSceneBuilder';
import { ctxOf, lesson, stubCanvas } from './physicsTestKit';

const p = lesson('vl10-dong-luong-va-cham');
const solver = getSolver(p.solverId);
/** Hai xe chạm nhau khi tâm cách nhau đúng một chiều dài xe + cản (0,27) */
const TOUCH = 0.27;
const GATE1 = -0.75;

describe('P7 – va chạm diễn ra trên băng', () => {
  beforeAll(stubCanvas);
  afterAll(() => vi.unstubAllGlobals());

  it('mọi cặp v₁ > v₂, hai loại va chạm, các tỉ lệ khối lượng', () => {
    const scene = buildAirtrackScene();
    const cart = (tag: string): THREE.Object3D => scene.interactive.find((o) => o.userData.tag === tag) as THREE.Object3D;
    const [c1, c2] = [cart('cart1'), cart('cart2')];
    let nonce = 0;
    let cases = 0;
    const bad: string[] = [];
    for (let v1 = 20; v1 <= 80; v1 += 5)
      for (let v2 = 0; v2 <= 40 && v2 < v1; v2 += 5)
        for (const type of [0, 1])
          for (const [m1, m2] of [[300, 200], [100, 500], [500, 100], [300, 300]]) {
            const ctx = ctxOf(p, { type, m1, m2, v1, v2 }, 5);
            scene.update(solver.preview(ctx), ++nonce);
            const start = [c1.position.x, c2.position.x];
            scene.update(solver.measure(ctx).visual, ++nonce);
            let hit: number[] | null = null;
            let after = 0;
            let overlap = false;
            for (let i = 0; i < 420; i++) {
              scene.tick(0.008);
              const [x1, x2] = [c1.position.x, c2.position.x];
              if (x2 - x1 < TOUCH - 1e-6) overlap = true;
              if (!hit && x2 - x1 <= TOUCH + 0.012) hit = [x1, x2];
              if (hit) after = Math.max(after, x2 - hit[1]);
            }
            cases++;
            const ok = !overlap && hit && start[0] < GATE1 && hit[0] > GATE1 && hit[1] <= 0.7 && after >= 0.25;
            if (!ok) bad.push(`${v1}/${v2}/${type}/${m1}/${m2}: đầu ${start.map((x) => x.toFixed(2))}, chạm ${hit?.map((x) => x.toFixed(2)) ?? 'không'}, sau ${after.toFixed(2)}${overlap ? ', hai xe chồng lên nhau' : ''}`);
          }
    expect(cases).toBe(8 * (4 + 5 + 6 + 7 + 8 + 9 * 8));
    expect(bad.slice(0, 5), `${bad.length} trường hợp hỏng`).toEqual([]);
  });

  it('thời gian và động lượng hiển thị không đổi', () => {
    const r = solver.measure(ctxOf(p, { type: 1, m1: 300, m2: 200, v1: 50, v2: 30 }, 5, { loss: 0.01 }));
    expect(r.values).toEqual({ t1: 0.2, t2: 0.332, t1p: 0.295, dir1: 1, t2p: 0.187 });
  });
});
