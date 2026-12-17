/**
 * core/xr/xrMath.ts — Toán thuần cho chế độ kính VR (WebXR), không phụ thuộc three.js / DOM nên kiểm thử được.
 *
 * Quy ước toạ độ cảnh: mặt bàn thí nghiệm ở y = 0, sàn phòng ở y = SCENE_FLOOR_Y (−0,95), trục −z hướng vào trong bàn.
 * Hệ "local-floor" của kính: gốc nằm trên sàn thật, đơn vị mét.
 *
 *  - worldScaleFor: tỉ lệ "1 đơn vị cảnh = ? mét thật" để mặt bàn cao đúng ~0,9 m so với sàn thật (bàn cảnh cao 0,95 đơn vị).
 *  - startRigPose: vị trí đứng ban đầu (trước mép bàn, nhìn vào bàn) = phép dời hệ toạ độ kính vào cảnh (reference-space offset).
 *  - clampTeleport: giới hạn điểm dịch chuyển tức thời trong sàn phòng, không đứng xuyên vào trong bàn.
 *  - rotateAbout: xoay người dùng quanh vị trí đầu (rẽ 30° / rẽ mượt) mà đầu không bị dịch đi.
 *  - parabolaFloorHit: tia cong ném xiên từ tay cầm chạm sàn (ngắm điểm dịch chuyển).
 *  - fistClosed: nhận cử chỉ nắm tay (theo dõi bàn tay) = bóp nút cầm.
 */

/** Độ cao mặt bàn so với sàn trong cảnh (đơn vị cảnh) — makeBench: chân bàn 0,9 + mặt bàn → sàn ở y = −0,95 */
export const SCENE_FLOOR_Y = -0.95;
/** Độ cao mặt bàn mong muốn khi đứng trong kính VR (mét) — ngang thắt lưng học sinh lớp 10 */
export const VR_BENCH_HEIGHT_M = 0.9;

export interface BenchRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const DEFAULT_BENCH: BenchRect = { minX: -2, maxX: 2, minZ: -1.1, maxZ: 1.1 };

/**
 * Tỉ lệ thế giới: số mét thật ứng với 1 đơn vị cảnh.
 * Đầu vào: độ cao bàn trong cảnh (đơn vị cảnh) và độ cao bàn mong muốn (m). Đầu ra: s (m / đơn vị), kẹp trong [0,5; 1,5].
 * Ví dụ bàn cảnh 0,95 đơn vị, muốn 0,9 m → s ≈ 0,947 (dụng cụ nhỏ đi ~5 %, sàn cảnh trùng sàn thật).
 */
export function worldScaleFor(sceneBenchHeight = -SCENE_FLOOR_Y, targetMeters = VR_BENCH_HEIGHT_M): number {
  if (!(sceneBenchHeight > 0) || !(targetMeters > 0)) return 1;
  return Math.min(1.5, Math.max(0.5, targetMeters / sceneBenchHeight));
}

export interface RigPose {
  /** Vị trí gốc hệ kính (điểm sàn thật dưới chân lúc bắt đầu) trong toạ độ cảnh */
  x: number;
  y: number;
  z: number;
  /** Góc quay quanh trục đứng (rad); 0 = nhìn về −z (vào bàn) */
  yaw: number;
  /** Hệ số phóng của hệ kính = 1 / worldScale (1 m thật = ? đơn vị cảnh) */
  scale: number;
}

/**
 * Vị trí đứng ban đầu: chính giữa trước mép bàn gần người xem, cách mép `gapMeters` mét, nhìn thẳng vào bàn.
 * focusX: hoành độ dụng cụ chính (cameraTarget.x của bài) để học sinh đứng đối diện dụng cụ.
 */
export function startRigPose(bench: BenchRect, focusX: number, worldScale = worldScaleFor(), gapMeters = 0.35): RigPose {
  const scale = 1 / worldScale;
  const x = Math.min(bench.maxX, Math.max(bench.minX, Number.isFinite(focusX) ? focusX : 0));
  return { x, y: SCENE_FLOOR_Y, z: bench.maxZ + gapMeters * scale, yaw: 0, scale };
}

export interface TeleportLimits {
  /** Khoảng cách tối thiểu (đơn vị cảnh) từ điểm đứng tới mép bàn — không đứng lọt vào trong bàn */
  margin: number;
  /** Phạm vi đi lại tối đa quanh bàn (đơn vị cảnh), tính từ mép bàn */
  range: number;
}

export const DEFAULT_TELEPORT: TeleportLimits = { margin: 0.3, range: 2.5 };

/**
 * Kẹp điểm dịch chuyển (x, z) trên sàn:
 *  1. Không ra ngoài khung bàn mở rộng `range` mỗi phía.
 *  2. Nếu rơi vào trong bàn (mở rộng `margin`) → đẩy ra mép gần nhất.
 */
export function clampTeleport(x: number, z: number, bench: BenchRect, lim: TeleportLimits = DEFAULT_TELEPORT): { x: number; z: number } {
  let px = Math.min(bench.maxX + lim.range, Math.max(bench.minX - lim.range, x));
  let pz = Math.min(bench.maxZ + lim.range, Math.max(bench.minZ - lim.range, z));
  const ix0 = bench.minX - lim.margin;
  const ix1 = bench.maxX + lim.margin;
  const iz0 = bench.minZ - lim.margin;
  const iz1 = bench.maxZ + lim.margin;
  if (px > ix0 && px < ix1 && pz > iz0 && pz < iz1) {
    const d = [px - ix0, ix1 - px, pz - iz0, iz1 - pz];
    const k = d.indexOf(Math.min(...d));
    if (k === 0) px = ix0;
    else if (k === 1) px = ix1;
    else if (k === 2) pz = iz0;
    else pz = iz1;
  }
  return { x: px, z: pz };
}

/** Xoay điểm (px, pz) quanh tâm (cx, cz) góc `angle` (rad, ngược chiều kim đồng hồ nhìn từ trên xuống — cùng chiều rotation.y) */
export function rotateAbout(px: number, pz: number, cx: number, cz: number, angle: number): { x: number; z: number } {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dx = px - cx;
  const dz = pz - cz;
  // Quay quanh trục y: x' = x cosθ + z sinθ, z' = −x sinθ + z cosθ
  return { x: cx + dx * c + dz * s, z: cz - dx * s + dz * c };
}

/** Bước rẽ: rẽ nhanh 30° mỗi lần gạt cần, hoặc rẽ mượt theo độ gạt (rad/giây) */
export const SNAP_TURN_RAD = Math.PI / 6;
export const SMOOTH_TURN_RAD_PER_S = Math.PI * 0.5;

/**
 * Tia cong ném xiên dùng để ngắm điểm dịch chuyển.
 * Đầu vào: gốc và hướng tia (đơn vị cảnh), cao độ sàn, vận tốc ném v, gia tốc g. Đầu ra: các điểm trên quỹ đạo và điểm chạm sàn (null nếu không chạm).
 */
export function parabolaFloorHit(
  origin: readonly [number, number, number],
  dir: readonly [number, number, number],
  floorY: number,
  v = 7,
  g = 9.8,
  maxT = 2,
  dt = 0.04
): { points: Array<[number, number, number]>; hit: [number, number, number] | null } {
  const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  const vx = (dir[0] / len) * v;
  const vy = (dir[1] / len) * v;
  const vz = (dir[2] / len) * v;
  const points: Array<[number, number, number]> = [[origin[0], origin[1], origin[2]]];
  let prev: [number, number, number] = points[0];
  for (let t = dt; t <= maxT + 1e-9; t += dt) {
    const p: [number, number, number] = [origin[0] + vx * t, origin[1] + vy * t - 0.5 * g * t * t, origin[2] + vz * t];
    if (p[1] <= floorY) {
      // Nội suy tuyến tính đúng điểm cắt sàn
      const k = (prev[1] - floorY) / Math.max(1e-9, prev[1] - p[1]);
      const hit: [number, number, number] = [prev[0] + (p[0] - prev[0]) * k, floorY, prev[2] + (p[2] - prev[2]) * k];
      points.push(hit);
      return { points, hit };
    }
    points.push(p);
    prev = p;
  }
  return { points, hit: null };
}

/**
 * Cử chỉ nắm tay: khoảng cách trung bình (m) từ 4 đầu ngón (trỏ, giữa, áp út, út) tới cổ tay.
 * Có trễ (hysteresis) để không chập chờn: đang mở → nắm khi < closeAt; đang nắm → mở khi > openAt.
 */
export function fistClosed(tipToWrist: readonly number[], wasClosed: boolean, closeAt = 0.085, openAt = 0.11): boolean {
  const xs = tipToWrist.filter((d) => Number.isFinite(d));
  if (xs.length < 3) return false;
  const avg = xs.reduce((a, b) => a + b, 0) / xs.length;
  return wasClosed ? avg < openAt : avg < closeAt;
}
