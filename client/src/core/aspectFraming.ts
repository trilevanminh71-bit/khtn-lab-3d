/**
 * core/aspectFraming.ts — Khung hình 3D theo tỉ lệ khung nhìn (không sửa ThreeEngineCore).
 *
 * Mỗi cảnh được dựng để vừa khít một khung có tỉ lệ "thiết kế" (designAspect = rộng / cao, mặc định 1,35 với góc nhìn dọc 45°).
 * Lõi 3D đã nới góc nhìn dọc khi khung hẹp, nhưng chỉ tới 75° — màn hình điện thoại dọc / khung hẹp vẫn bị cắt mép.
 * Ở đây: so bề ngang thật nhìn thấy được (theo fov & aspect HIỆN TẠI của camera) với bề ngang thiết kế;
 * nếu thiếu → lùi camera ra xa theo đúng hướng nhìn (giữ điểm nhìn), tối đa ×2,2.
 *
 * Đầu vào: tỉ lệ khung hiện tại, góc nhìn dọc hiện tại (độ), tỉ lệ thiết kế của cảnh.
 * Đầu ra: hệ số lùi camera (≥ 1) và vị trí "nhà" mới của camera cho cảnh.
 */
import * as THREE from 'three';

/** Tỉ lệ thiết kế mặc định (khớp mốc nới góc nhìn của lõi 3D) */
export const DEFAULT_DESIGN_ASPECT = 1.35;
/** Góc nhìn dọc gốc của camera khi dựng cảnh (độ) */
export const BASE_FOV_DEG = 45;
/** Lùi xa tối đa so với vị trí thiết kế */
export const MAX_PULLBACK = 2.2;

/**
 * Hệ số lùi camera để bề ngang nhìn thấy không nhỏ hơn bề ngang thiết kế.
 * Nửa bề ngang nhìn thấy ở khoảng cách d: d · tan(fov/2) · aspect.
 */
export function framingFactor(aspect: number, fovDeg: number, designAspect = DEFAULT_DESIGN_ASPECT, baseFovDeg = BASE_FOV_DEG): number {
  if (!(aspect > 0) || !(fovDeg > 0)) return 1;
  const need = Math.tan((baseFovDeg * Math.PI) / 360) * designAspect;
  const have = Math.tan((fovDeg * Math.PI) / 360) * aspect;
  return Math.min(MAX_PULLBACK, Math.max(1, need / have));
}

/** Vị trí camera mới: lùi từ điểm nhìn (target) theo hướng camera thiết kế, nhân khoảng cách với hệ số */
export function pulledBackPosition(designPosition: THREE.Vector3, target: THREE.Vector3, factor: number): THREE.Vector3 {
  return target.clone().addScaledVector(designPosition.clone().sub(target), factor);
}
