/**
 * Q12: Thí nghiệm tự do trên điện thoại — dụng cụ đặt ở mép trái lưới (x = −1,5) và nhãn của nó phải nằm trọn trong khung hình.
 * Kiểm bằng phép chiếu của camera thật (three.js), không chỉ bằng công thức khung hình.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { framingFactor, itemsHome, pulledBackPosition, type ItemSpan } from '../aspectFraming';
import { HomeFraming } from '../homeFraming';

const POS = new THREE.Vector3(0, 1.75, 3.1);
const TARGET = new THREE.Vector3(0, 0.2, -0.05);
/** Khung 3D của điện thoại 390×844 (đo trong trình duyệt): tỉ lệ 0,496, góc nhìn dọc 75° */
const PHONE = { aspect: 0.496, fov: 75 };

/** Toạ độ ngang trên màn hình (−1…1) của hai mép dụng cụ */
function edges(cam: { position: THREE.Vector3; target: THREE.Vector3 }, s: ItemSpan, v = PHONE): number[] {
  const c = new THREE.PerspectiveCamera(v.fov, v.aspect, 0.05, 60);
  c.position.copy(cam.position);
  c.lookAt(cam.target);
  c.updateMatrixWorld();
  return [s.x - s.half, s.x + s.half].map((x) => new THREE.Vector3(x, s.y, s.z).project(c).x);
}
const beaker: ItemSpan = { x: -1.5, y: 0.35, z: 0.35, half: 0.42 };

describe('Q12 — khung hình Thí nghiệm tự do trên điện thoại', () => {
  it('góc nhìn cũ cắt mất nhãn của dụng cụ đầu tiên (tái hiện lỗi)', () => {
    const old = { position: pulledBackPosition(POS, TARGET, framingFactor(PHONE.aspect, PHONE.fov)), target: TARGET };
    expect(Math.min(...edges(old, beaker))).toBeLessThan(-1);
  });

  it('dụng cụ đầu tiên và nhãn nằm trọn trong khung', () => {
    const home = itemsHome(POS, TARGET, PHONE.aspect, PHONE.fov, [beaker]);
    for (const e of edges(home, beaker)) expect(Math.abs(e)).toBeLessThan(0.97);
  });

  it('kín hàng ngang (4 dụng cụ) → vẫn thấy đủ, camera không vượt giới hạn phóng xa 7', () => {
    const row = [-1.5, -0.5, 0.5, 1.5].map((x) => ({ ...beaker, x }));
    const home = itemsHome(POS, TARGET, PHONE.aspect, PHONE.fov, row);
    for (const s of row) for (const e of edges(home, s)) expect(Math.abs(e)).toBeLessThan(1);
    expect(home.position.distanceTo(home.target)).toBeLessThanOrEqual(7);
  });

  it('bàn trống hoặc màn hình rộng → giữ nguyên góc nhìn cũ', () => {
    const wide = itemsHome(POS, TARGET, 1.6, 45, [beaker]);
    expect(wide.target).toEqual(TARGET);
    expect(wide.position).toEqual(pulledBackPosition(POS, TARGET, framingFactor(1.6, 45)));
    expect(itemsHome(POS, TARGET, PHONE.aspect, PHONE.fov, []).target).toEqual(TARGET);
  });

  it('điểm nhìn thiết kế lệch tâm (x ≠ 0) → vẫn hướng đúng giữa các dụng cụ', () => {
    const home = itemsHome(POS.clone().setX(0.8), TARGET.clone().setX(0.8), PHONE.aspect, PHONE.fov, [beaker]);
    expect(home.target.x).toBeCloseTo(-1.5, 6);
  });
});

describe('Vị trí "nhà" sau khi kéo dụng cụ sang chỗ khác', () => {
  it('về góc nhìn chuẩn hoặc xoay máy → ngắm chỗ mới của dụng cụ, không phải chỗ cũ', () => {
    const item = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4));
    item.position.set(-1.5, 0.2, 0.35);
    const h = { interactive: [item], cameraPosition: POS.clone(), cameraTarget: TARGET.clone() };
    const homes = new HomeFraming();
    homes.fit(h, PHONE.aspect, PHONE.fov, { aroundItems: true });
    expect(h.cameraTarget.x).toBeCloseTo(-1.5, 5);
    item.position.x = 1.2;
    homes.fit(h, PHONE.aspect, PHONE.fov);
    expect(h.cameraTarget.x).toBeCloseTo(1.2, 5);
    // Tính lại nhiều lần không cộng dồn
    const d = h.cameraPosition.distanceTo(h.cameraTarget);
    homes.fit(h, PHONE.aspect, PHONE.fov);
    expect(h.cameraPosition.distanceTo(h.cameraTarget)).toBeCloseTo(d, 6);
  });
});
