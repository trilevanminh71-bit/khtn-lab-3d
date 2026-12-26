/**
 * core/sceneMotion.ts — Tín hiệu "cảnh đang chuyển động" từ bộ dựng cảnh tới lõi 3D (để vẽ đủ nhịp, xem core/framePacer.ts).
 *
 *  - noteSceneMotion(): hoạt cảnh đo, rót, đặt vật… gọi mỗi khung khi đang chạy.
 *  - sceneMotionCount(): lõi 3D so số đếm trước / sau khi chạy cảnh → tăng nghĩa là vừa có chuyển động.
 *  - MotionProbe: dò chuyển động của dụng cụ trong Thí nghiệm tự do (con lắc, quạt, thanh khuấy…) bằng cách so vị trí và góc
 *    quay giữa 2 khung; trôi rất chậm thì bỏ qua vì 30 khung/giây đã đủ mượt.
 */
import type * as THREE from 'three';

let count = 0;

export function noteSceneMotion(): void {
  count++;
}
export function sceneMotionCount(): number {
  return count;
}

/** Chậm hơn chừng này coi như đứng yên (đơn vị cảnh / giây; rad / giây) */
const MIN_SPEED = 0.05;
const MIN_SPIN = 0.5;

export class MotionProbe {
  private readonly parts: THREE.Object3D[] = [];
  private readonly prev: Float32Array;

  constructor(roots: readonly THREE.Object3D[]) {
    for (const r of roots) r.traverse((o) => void this.parts.push(o));
    this.prev = new Float32Array(this.parts.length * 6);
    this.moved(1);
  }

  /** So với lần gọi trước, có bộ phận nào đang chuyển động không (dt: giây đã trôi) */
  moved(dt: number): boolean {
    let hit = false;
    const p = this.prev;
    this.parts.forEach((o, i) => {
      const k = i * 6;
      const { x, y, z } = o.position;
      const { x: rx, y: ry, z: rz } = o.rotation;
      if (!hit && dt > 0 && o.visible) {
        const d = Math.abs(x - p[k]) + Math.abs(y - p[k + 1]) + Math.abs(z - p[k + 2]);
        const a = Math.abs(rx - p[k + 3]) + Math.abs(ry - p[k + 4]) + Math.abs(rz - p[k + 5]);
        hit = d > MIN_SPEED * dt || a > MIN_SPIN * dt;
      }
      p[k] = x;
      p[k + 1] = y;
      p[k + 2] = z;
      p[k + 3] = rx;
      p[k + 4] = ry;
      p[k + 5] = rz;
    });
    return hit;
  }
}
