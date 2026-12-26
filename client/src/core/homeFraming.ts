/**
 * core/homeFraming.ts — Góc nhìn "nhà" (chuẩn) của camera cho từng cảnh theo tỉ lệ khung hiện tại.
 *
 * Đầu vào: cảnh (vị trí camera thiết kế, các dụng cụ), tỉ lệ khung và góc nhìn dọc của camera.
 * Đầu ra : ghi vị trí / điểm nhìn mới vào cameraPosition, cameraTarget của cảnh (nút "Về góc nhìn ban đầu" dùng hai giá trị này).
 * Giữ riêng giá trị thiết kế gốc nên gọi lại bao nhiêu lần cũng không cộng dồn. Thí nghiệm tự do (aroundItems): khoảng chiếm chỗ
 * của dụng cụ được đo lại ở mỗi lần gọi, vì học sinh có thể đã kéo dụng cụ sang chỗ khác.
 */
import { Box3, Vector3 } from 'three';
import type { SceneHandle } from '../engines/sceneKit';
import { DEFAULT_DESIGN_ASPECT, framingFactor, itemsHome, pulledBackPosition, type ItemSpan } from './aspectFraming';

type FramedScene = Pick<SceneHandle, 'interactive' | 'cameraPosition' | 'cameraTarget'>;
interface Home {
  position: Vector3;
  target: Vector3;
  design: number;
  aroundItems: boolean;
}

/** Khoảng mỗi dụng cụ (kể cả nhãn) chiếm trên bàn tự do */
function itemSpans(h: FramedScene): ItemSpan[] {
  return h.interactive.map((o) => {
    const box = new Box3().setFromObject(o);
    const c = box.getCenter(new Vector3());
    return { x: c.x, y: c.y, z: box.max.z, half: (box.max.x - box.min.x) / 2 };
  });
}

export class HomeFraming {
  private readonly homes = new WeakMap<FramedScene, Home>();

  /** design / aroundItems chỉ có tác dụng ở lần gọi đầu cho mỗi cảnh */
  fit(h: FramedScene, aspect: number, fovDeg: number, opts: { design?: number; aroundItems?: boolean } = {}): void {
    let home = this.homes.get(h);
    if (!home) {
      home = { position: h.cameraPosition.clone(), target: h.cameraTarget.clone(), design: opts.design ?? DEFAULT_DESIGN_ASPECT, aroundItems: opts.aroundItems ?? false };
      this.homes.set(h, home);
    }
    if (home.aroundItems) {
      const v = itemsHome(home.position, home.target, aspect, fovDeg, itemSpans(h));
      h.cameraPosition.copy(v.position);
      h.cameraTarget.copy(v.target);
    } else h.cameraPosition.copy(pulledBackPosition(home.position, h.cameraTarget, framingFactor(aspect, fovDeg, home.design)));
  }
}
