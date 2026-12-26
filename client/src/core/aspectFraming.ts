/**
 * core/aspectFraming.ts — Khung hình 3D theo tỉ lệ khung nhìn (không sửa ThreeEngineCore).
 *
 * Mỗi cảnh được dựng để vừa khít một khung có tỉ lệ "thiết kế" (designAspect = rộng / cao, mặc định 1,35 với góc nhìn dọc 45°).
 * Lõi 3D đã nới góc nhìn dọc khi khung hẹp, nhưng chỉ tới 75° — màn hình điện thoại dọc / khung hẹp vẫn bị cắt mép.
 * Ở đây: so bề ngang thật nhìn thấy được (theo fov & aspect HIỆN TẠI của camera) với bề ngang thiết kế;
 * nếu thiếu → lùi camera ra xa theo đúng hướng nhìn (giữ điểm nhìn), tối đa ×2,2.
 * Khung DỌC (điện thoại, lõi 3D đã nới góc nhìn): bề ngang thiết kế có lề trống hai bên → bớt lề, camera đứng gần hơn để dụng cụ to rõ.
 *
 * Đầu vào: tỉ lệ khung hiện tại, góc nhìn dọc hiện tại (độ), tỉ lệ thiết kế của cảnh.
 * Đầu ra: hệ số lùi camera (≥ 1; khung dọc có thể nhỏ hơn 1 = tiến gần) và vị trí "nhà" mới của camera cho cảnh.
 */
import * as THREE from 'three';

/** Tỉ lệ thiết kế mặc định (khớp mốc nới góc nhìn của lõi 3D) */
export const DEFAULT_DESIGN_ASPECT = 1.35;
/** Góc nhìn dọc gốc của camera khi dựng cảnh (độ) */
export const BASE_FOV_DEG = 45;
/** Lùi xa tối đa so với vị trí thiết kế */
export const MAX_PULLBACK = 2.2;

/**
 * Khung dọc hẹp chỉ cần chừng này bề ngang thiết kế (bỏ bớt lề trống hai bên dụng cụ).
 * Cảnh đứng (≤ 1,2) chừa lề rộng; máng dài (≥ 1,6) chừa lề vừa; các cảnh còn lại bày dụng cụ gần sát mép nên chỉ bớt rất ít;
 * đệm khí / mạch điện (1,5) có đồng hồ, ròng rọc ở sát mép → cần rộng hơn thiết kế một chút để không bị cắt.
 */
const PORTRAIT_FILL_ROOMY = 0.8;
const PORTRAIT_FILL_TRACK = 0.92;
const PORTRAIT_FILL_TIGHT = 0.95;
const PORTRAIT_FILL_WIDE = 1.1;
/** Từ tỉ lệ này trở lên giữ nguyên lề thiết kế; tới PORTRAIT_FULL thì bớt lề tối đa */
const PORTRAIT_START = 1.2;
const PORTRAIT_FULL = 0.9;

/** Phần bề ngang thiết kế cần thấy: 1 với khung rộng, giảm dần với khung dọc đã được lõi 3D nới góc nhìn */
function widthShare(aspect: number, fovDeg: number, designAspect: number, baseFovDeg: number): number {
  if (fovDeg <= baseFovDeg + 0.5) return 1;
  const t = Math.min(1, Math.max(0, (PORTRAIT_START - aspect) / (PORTRAIT_START - PORTRAIT_FULL)));
  const fill = designAspect <= 1.2 ? PORTRAIT_FILL_ROOMY : designAspect >= 1.6 ? PORTRAIT_FILL_TRACK : designAspect > DEFAULT_DESIGN_ASPECT ? PORTRAIT_FILL_WIDE : PORTRAIT_FILL_TIGHT;
  return 1 - t * (1 - fill);
}

/**
 * Hệ số lùi camera để bề ngang nhìn thấy không nhỏ hơn bề ngang thiết kế.
 * Nửa bề ngang nhìn thấy ở khoảng cách d: d · tan(fov/2) · aspect.
 */
export function framingFactor(aspect: number, fovDeg: number, designAspect = DEFAULT_DESIGN_ASPECT, baseFovDeg = BASE_FOV_DEG): number {
  if (!(aspect > 0) || !(fovDeg > 0)) return 1;
  const share = widthShare(aspect, fovDeg, designAspect, baseFovDeg);
  const need = Math.tan((baseFovDeg * Math.PI) / 360) * designAspect * share;
  const have = Math.tan((fovDeg * Math.PI) / 360) * aspect;
  return Math.min(MAX_PULLBACK, Math.max(Math.min(1, share), need / have));
}

/** Vị trí camera mới: lùi từ điểm nhìn (target) theo hướng camera thiết kế, nhân khoảng cách với hệ số */
export function pulledBackPosition(designPosition: THREE.Vector3, target: THREE.Vector3, factor: number): THREE.Vector3 {
  return target.clone().addScaledVector(designPosition.clone().sub(target), factor);
}

/** Khoảng một dụng cụ chiếm trên bàn, kể cả nhãn: tâm (x, y, z) và nửa bề ngang */
export interface ItemSpan {
  x: number;
  y: number;
  z: number;
  half: number;
}
/** Phần bề ngang khung hình dùng để bày dụng cụ (chừa lề nhỏ hai bên) */
const ITEMS_FILL = 0.94;
/** Giới hạn phóng xa của OrbitControls trong lõi 3D */
const MAX_DISTANCE = 7;

/**
 * Vị trí "nhà" của camera cho Thí nghiệm tự do. Lưới chỗ đặt rộng 3 đơn vị và dụng cụ đầu tiên nằm ở mép trái, trong khi khung
 * dọc của điện thoại chỉ thấy phần giữa bàn → khung hẹp thì hướng camera vào giữa các dụng cụ đang có và lùi vừa đủ thấy hết.
 * Màn hình rộng hoặc bàn trống: giữ góc nhìn thiết kế.
 */
export function itemsHome(
  designPosition: THREE.Vector3,
  target: THREE.Vector3,
  aspect: number,
  fovDeg: number,
  items: readonly ItemSpan[]
): { position: THREE.Vector3; target: THREE.Vector3 } {
  if (!items.length || !(aspect > 0) || aspect >= PORTRAIT_START) {
    return { position: pulledBackPosition(designPosition, target, framingFactor(aspect, fovDeg)), target: target.clone() };
  }
  const shift = (Math.min(...items.map((i) => i.x - i.half)) + Math.max(...items.map((i) => i.x + i.half))) / 2;
  const newTarget = target.clone().setX(target.x + shift);
  const back = designPosition.clone().sub(target);
  const design = back.length();
  back.normalize();
  const slope = Math.tan((fovDeg * Math.PI) / 360) * aspect * ITEMS_FILL;
  let distance = design;
  for (const i of items) {
    // Vật đứng gần camera hơn điểm nhìn thì khung hình tại đó hẹp hơn → cộng phần chênh theo hướng nhìn
    const nearer = new THREE.Vector3(0, i.y - newTarget.y, i.z - newTarget.z).dot(back);
    distance = Math.max(distance, (Math.abs(i.x - newTarget.x) + i.half) / slope + nearer);
  }
  return { position: newTarget.clone().addScaledVector(back, Math.min(MAX_DISTANCE, distance)), target: newTarget };
}
