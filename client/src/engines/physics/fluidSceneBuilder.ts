/**
 * engines/physics/fluidSceneBuilder.ts — Cảnh 3D bài mở rộng Vật lí 10 KNTT, Bài 19: Lực cản và lực nâng
 * (sceneTemplate "track" + sceneOptions.rig = "fluidtube").
 *
 * Dụng cụ dựng bằng hình học cơ bản (không tải file mô hình):
 *  - Ống thủy tinh cao chứa chất lỏng sâu 1 m (nước / dầu ăn / glycerol), thước dọc, ba vạch A, B, C (AB = BC = s);
 *    vạch A kéo trượt được (tham số x1). Vật rơi: bi cầu, khối thuôn hoặc đĩa dẹt cùng thể tích, màu theo vật liệu.
 *  - Đồng hồ bấm giây hiện số: chạy khi vật qua A, hiện t_AB, t_BC khi qua B, C.
 *  - Giá treo lực kế, quả nặng hình trụ (thể tích V) và cốc chất lỏng: hạ quả nặng vào cốc, số chỉ giảm từ P xuống P′.
 *
 * Đầu vào (trạng thái cảnh từ bộ giải fluid-drag-lift): mode, liquid, material, shape, d, x1, s, vol;
 * khi đo: tA, tB, tC (thời điểm thật qua các vạch), tAB, tBC (số đọc), P, Pp (số chỉ lực kế), animMs.
 * Đầu ra: hoạt cảnh vật rơi nhanh dần rồi đều — đúng thời điểm qua vạch theo mô hình lực cản; hoạt cảnh lực kế.
 */
import * as THREE from 'three';
import type { SceneVisualState } from '../../types/lab';
import { Anim, box, cyl, disposeObject, glassMat, makeBench, makeDisplay, makeLabel, mat, metalMat, plasticMat, setLabelText, tagObject, vis, type SceneHandle, type SlideSpec } from '../sceneKit';
import { LIQUIDS, MATERIALS } from './fluidSolver';

/** 1 m chất lỏng ↔ H đơn vị cảnh; mặt thoáng ở độ cao TOP */
const H = 1.7;
const BASE_Y = 0.1;
const TOP = BASE_Y + H;
const TUBE_X = -0.45;
const TUBE_R = 0.1;
/** Độ cao (đơn vị cảnh) của điểm sâu `cm` dưới mặt thoáng */
const yAt = (cm: number): number => TOP - (Math.min(98, Math.max(0, cm)) / 100) * H;
/** Bán kính hiển thị của vật (phóng to so với thật để dễ quan sát) theo cỡ d (mm) */
const shownRadius = (d: number): number => 0.01 + d * 0.0018;

/** Vạch đánh dấu quanh ống + nhãn */
function makeMark(name: string, color: string): { g: THREE.Group; label: THREE.Sprite } {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(TUBE_R + 0.006, 0.006, 6, 32), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
  ring.rotation.x = Math.PI / 2;
  const label = makeLabel(name, { size: 30, bg: color });
  label.position.set(TUBE_R + 0.17, 0, 0.02);
  g.add(ring, label);
  return { g, label };
}

/** Vị trí vật (cm dưới mặt thoáng) ở thời điểm thật t: nhanh dần tới A (dạng 1 − e^(−t/τ)), nội suy giữa các vạch, đều sau C */
export function fallDepthAt(t: number, k: { tA: number; tB: number; tC: number; x1: number; s: number; tau: number }): number {
  if (t <= 0) return 0;
  if (t <= k.tA) {
    const tau = Math.max(1e-4, k.tau);
    const f = (u: number): number => u - tau * (1 - Math.exp(-u / tau));
    return (k.x1 * f(t)) / Math.max(1e-9, f(k.tA));
  }
  if (t <= k.tB) return k.x1 + (k.s * (t - k.tA)) / Math.max(1e-9, k.tB - k.tA);
  if (t <= k.tC) return k.x1 + k.s + (k.s * (t - k.tB)) / Math.max(1e-9, k.tC - k.tB);
  return k.x1 + 2 * k.s + (k.s * (t - k.tC)) / Math.max(1e-9, k.tC - k.tB);
}

export function buildFluidTubeScene(): SceneHandle {
  const root = new THREE.Group();
  root.add(makeBench(3.4, 2));

  /* ---------- Ống chất lỏng ---------- */
  const tube = new THREE.Group();
  tube.position.set(TUBE_X, 0, 0);
  const foot = box(0.42, 0.06, 0.42, metalMat('#334155', 0.45));
  foot.position.y = 0.03;
  const glass = cyl(TUBE_R, TUBE_R, H + 0.18, glassMat(), 32, true);
  glass.position.y = BASE_Y + (H + 0.18) / 2 - 0.02;
  const bottom = cyl(TUBE_R, TUBE_R, 0.04, mat('#cbd5e1'), 32);
  bottom.position.y = BASE_Y - 0.02;
  const liquidMat = new THREE.MeshStandardMaterial({ color: LIQUIDS[2].color, transparent: true, opacity: 0.55, roughness: 0.15, metalness: 0, depthWrite: false });
  const liquid = cyl(TUBE_R - 0.006, TUBE_R - 0.006, H, liquidMat, 32);
  liquid.castShadow = false;
  liquid.position.y = BASE_Y + H / 2;
  const surface = new THREE.Mesh(new THREE.CircleGeometry(TUBE_R - 0.006, 32), new THREE.MeshBasicMaterial({ color: LIQUIDS[2].color, transparent: true, opacity: 0.6, depthWrite: false }));
  surface.rotation.x = -Math.PI / 2;
  surface.position.y = TOP;
  // Kẹp giữ ống vào giá
  const rod = box(0.04, H + 0.3, 0.04, metalMat('#64748b', 0.4));
  rod.position.set(0, (H + 0.3) / 2, -0.2);
  const clampMat = metalMat('#94a3b8', 0.35);
  for (const y of [0.5, 1.5]) {
    const c = box(0.05, 0.03, 0.2, clampMat);
    c.position.set(0, y, -0.1);
    tube.add(c);
  }
  tube.add(foot, rod, bottom, liquid, surface, glass);
  tagObject(tube, 'tube', 'Ống thủy tinh chứa chất lỏng (sâu 1 m)');
  root.add(tube);

  // Thước dọc 0–100 cm cạnh ống
  const ruler = new THREE.Group();
  ruler.add(box(0.05, H, 0.01, mat('#fde68a')));
  for (let i = 0; i <= 20; i++) {
    const tick = box(i % 2 ? 0.02 : 0.035, 0.004, 0.004, mat('#1f2937'));
    tick.position.set(-0.025 + (i % 2 ? 0.01 : 0.0175), H / 2 - (H * i) / 20, 0.007);
    ruler.add(tick);
  }
  for (const cm of [0, 50, 100]) {
    const l = makeLabel(`${cm} cm`, { size: 26 });
    l.scale.multiplyScalar(0.7);
    l.position.set(-0.13, H / 2 - (H * cm) / 100, 0.02);
    ruler.add(l);
  }
  ruler.position.set(TUBE_X - TUBE_R - 0.07, BASE_Y + H / 2, 0.02);
  root.add(ruler);

  const A = makeMark('A', '#dc2626');
  const B = makeMark('B', '#16a34a');
  const C = makeMark('C', '#2563eb');
  for (const m of [A, B, C]) m.g.position.x = TUBE_X;
  tagObject(A.g, 'mark-a', 'Vạch A — kéo lên/xuống để dời');
  A.g.userData.slide = { param: 'x1', start: new THREE.Vector3(TUBE_X, yAt(0), 0), end: new THREE.Vector3(TUBE_X, TOP - H, 0), min: 0, max: 100 } satisfies SlideSpec;
  tagObject(B.g, 'mark-b', 'Vạch B — chạm để xem chú thích');
  tagObject(C.g, 'mark-c', 'Vạch C — chạm để xem chú thích');
  root.add(A.g, B.g, C.g);

  /* ---------- Vật rơi: 3 hình dạng cùng thể tích ---------- */
  const bodyMat = new THREE.MeshStandardMaterial({ color: MATERIALS[1].color, roughness: 0.3, metalness: 0.6 });
  const ball = new THREE.Group();
  const sphereM = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), bodyMat);
  const slimM = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), bodyMat);
  slimM.scale.set(0.8, 1.5625, 0.8); // elip tròn xoay cùng thể tích quả cầu, đầu thuôn hướng theo chiều rơi
  const diskM = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.52, 32), bodyMat); // πR²h = 4/3·π·r³
  ball.add(sphereM, slimM, diskM);
  tagObject(ball, 'ball', 'Vật thả rơi — chạm để thả');
  root.add(ball);

  /* ---------- Đồng hồ bấm giây ---------- */
  const watch = new THREE.Group();
  watch.add(box(0.5, 0.26, 0.12, plasticMat('#e8ebef')));
  const display = makeDisplay(0.42, 0.16);
  display.mesh.position.set(0, 0.01, 0.062);
  display.set('0.00');
  const watchTitle = makeLabel('Đồng hồ bấm giây ⓘ', { size: 26 });
  watchTitle.position.set(0, 0.22, 0.05);
  watch.add(display.mesh, watchTitle);
  tagObject(watch, 'stopwatch', 'Đồng hồ bấm giây — chạm để xem chú thích');
  watch.position.set(TUBE_X + 0.05, 0.16, 0.55);
  watch.rotation.x = -0.25;
  root.add(watch);
  const lapAB = makeLabel('t_AB = …', { size: 26 });
  const lapBC = makeLabel('t_BC = …', { size: 26 });
  lapAB.visible = false;
  lapBC.visible = false;
  root.add(lapAB, lapBC);

  /* ---------- Lực kế, quả nặng, cốc chất lỏng ---------- */
  const STAND_X = 0.75;
  const standRod = box(0.04, 1.75, 0.04, metalMat('#64748b', 0.4));
  standRod.position.set(STAND_X + 0.3, 0.875, -0.2);
  const standFoot = box(0.36, 0.04, 0.36, metalMat('#334155', 0.45));
  standFoot.position.set(STAND_X + 0.3, 0.02, -0.1);
  root.add(standRod, standFoot);
  const hanger = new THREE.Group();
  const arm = box(0.34, 0.04, 0.04, metalMat('#94a3b8', 0.35));
  arm.position.set(0.15, 0, -0.2);
  const armDrop = box(0.03, 0.03, 0.22, metalMat('#94a3b8', 0.35));
  armDrop.position.set(0, 0, -0.1);
  const meterBody = cyl(0.045, 0.045, 0.42, plasticMat('#f1f5f9'), 20);
  meterBody.position.y = -0.24;
  const meterDisplay = makeDisplay(0.2, 0.08);
  meterDisplay.mesh.position.set(0, -0.2, 0.047);
  meterDisplay.set('0.00 N');
  const hook = cyl(0.004, 0.004, 0.18, metalMat('#475569', 0.3), 6);
  hook.position.y = -0.54;
  const weight = cyl(1, 1, 2.2, metalMat(MATERIALS[1].color, 0.3), 24);
  const meterLabel = makeLabel('Lực kế ⓘ', { size: 26 });
  meterLabel.position.set(0.16, -0.05, 0.05);
  hanger.add(arm, armDrop, meterBody, meterDisplay.mesh, hook, weight, meterLabel);
  tagObject(hanger, 'dynamometer', 'Lực kế — chạm để chỉnh về 0');
  tagObject(weight, 'ball', 'Quả nặng — chạm để đo P và P′');
  const HANG_UP = 1.62;
  const HANG_DOWN = 0.95;
  hanger.position.set(STAND_X, HANG_UP, 0);
  root.add(hanger);
  const beaker = cyl(0.17, 0.17, 0.5, glassMat(), 32, true);
  beaker.position.set(STAND_X, 0.25, 0);
  const beakerBottom = cyl(0.17, 0.17, 0.01, glassMat(), 32);
  beakerBottom.position.set(STAND_X, 0.005, 0);
  const beakerLiqMat = new THREE.MeshStandardMaterial({ color: LIQUIDS[2].color, transparent: true, opacity: 0.55, roughness: 0.15, metalness: 0, depthWrite: false });
  const beakerLiquid = cyl(0.164, 0.164, 0.4, beakerLiqMat, 32);
  beakerLiquid.castShadow = false;
  beakerLiquid.position.set(STAND_X, 0.2, 0);
  tagObject(beaker, 'beaker', 'Cốc đựng chất lỏng — chạm để xem chú thích');
  root.add(beaker, beakerBottom, beakerLiquid);

  /* ---------- Trạng thái & hoạt cảnh ---------- */
  const anim = new Anim();
  let lastNonce = -1;
  let mode = 0;
  let x1 = 10;
  let s = 30;
  let radius = shownRadius(10);
  let kin = { tA: 1, tB: 2, tC: 3, x1: 10, s: 30, tau: 0.01 };
  let tEnd = 3;
  let readAB = 0;
  let readBC = 0;
  let total = '0.00';
  let P = 0;
  let Pp = 0;
  let wHalf = 0.1;
  const fmt = (x: number): string => Math.max(0, x).toFixed(2);

  const placeBall = (cm: number): void => {
    ball.position.set(TUBE_X, yAt(cm) - radius * 0.6, 0);
  };
  const placeLaps = (): void => {
    lapAB.position.set(TUBE_X + TUBE_R + 0.45, (yAt(x1) + yAt(x1 + s)) / 2, 0.02);
    lapBC.position.set(TUBE_X + TUBE_R + 0.45, (yAt(x1 + s) + yAt(x1 + 2 * s)) / 2, 0.02);
  };
  /** Đặt quả nặng: sâu = 0 (trong không khí) → 1 (chìm hẳn trong cốc); số chỉ lực kế giảm theo phần thể tích chìm */
  const placeHanger = (q: number): void => {
    hanger.position.y = HANG_UP + (HANG_DOWN - HANG_UP) * q;
    const bottomY = hanger.position.y + weight.position.y - wHalf;
    const level = 0.4;
    const sub = Math.min(1, Math.max(0, (level - bottomY) / (2 * wHalf)));
    meterDisplay.set(`${fmt(P - (P - Pp) * sub)} N`);
  };

  return {
    root,
    interactive: [tube, A.g, B.g, C.g, ball, hanger, watch, beaker],
    snapPoints: [],
    cameraPosition: new THREE.Vector3(0.95, 1.35, 3.3),
    cameraTarget: new THREE.Vector3(0.15, 0.95, 0),
    react(tag) {
      if (tag === 'dynamometer') meterDisplay.set('0.00 N');
    },
    update(v: SceneVisualState, nonce: number) {
      mode = vis.num(v, 'mode');
      const liq = LIQUIDS[Math.round(vis.num(v, 'liquid', 2))] ?? LIQUIDS[2];
      for (const m of [liquidMat, beakerLiqMat, surface.material as THREE.MeshBasicMaterial]) m.color.set(liq.color);
      const mtl = MATERIALS[Math.round(vis.num(v, 'material', 1))] ?? MATERIALS[1];
      bodyMat.color.set(mtl.color);
      (weight.material as THREE.MeshStandardMaterial).color.set(mtl.color);
      const shape = Math.round(vis.num(v, 'shape'));
      sphereM.visible = shape === 0;
      slimM.visible = shape === 1;
      diskM.visible = shape === 2;
      radius = shownRadius(vis.num(v, 'd', 10));
      ball.scale.setScalar(radius);
      x1 = vis.num(v, 'x1', 10);
      s = vis.num(v, 's', 30);
      A.g.position.y = yAt(x1);
      B.g.position.y = yAt(x1 + s);
      C.g.position.y = yAt(x1 + 2 * s);
      placeLaps();
      // Quả nặng hình trụ cao = 2,2 × bán kính, bán kính theo căn bậc ba của thể tích
      const rw = 0.05 * Math.cbrt(vis.num(v, 'vol', 50) / 50);
      wHalf = 1.1 * rw;
      weight.scale.setScalar(rw);
      weight.position.y = -0.63 - wHalf;
      ball.visible = mode === 0;
      if (nonce === lastNonce) {
        if (!anim.active && vis.num(v, 'animMs') === 0) {
          placeBall(0);
          placeHanger(0);
        }
        return;
      }
      lastNonce = nonce;
      lapAB.visible = false;
      lapBC.visible = false;
      if (vis.num(v, 'animMs') <= 0) {
        anim.reset();
        placeBall(0);
        P = 0;
        Pp = 0;
        placeHanger(0);
        display.set('0.00');
        return;
      }
      if (mode === 1) {
        P = vis.num(v, 'P');
        Pp = vis.num(v, 'Pp');
        placeHanger(0);
      } else {
        kin = { tA: vis.num(v, 'tA', 1), tB: vis.num(v, 'tB', 2), tC: vis.num(v, 'tC', 3), x1, s, tau: vis.num(v, 'tau', 0.01) };
        tEnd = Math.min(kin.tC + 0.6 * (kin.tC - kin.tB), kin.tC * 1.25);
        readAB = vis.num(v, 'tAB');
        readBC = vis.num(v, 'tBC');
        total = vis.str(v, 'readout', '0.00');
        placeBall(0);
        display.set('0.00');
      }
      anim.start(vis.num(v, 'animMs'));
    },
    tick(dt) {
      if (!anim.active) return;
      const q = anim.tick(dt);
      if (mode === 1) {
        // 0–25%: treo trong không khí (đọc P); 25–80%: hạ dần vào cốc; 80–100%: chìm hẳn (đọc P′)
        placeHanger(Math.min(1, Math.max(0, (q - 0.25) / 0.55)));
        return;
      }
      const t = q * tEnd;
      placeBall(fallDepthAt(t, kin));
      // Đồng hồ chạy từ lúc vật qua A; qua B hiện t_AB, qua C dừng và hiện t_BC
      if (t < kin.tA) display.set('0.00');
      else if (t < kin.tC) display.set(fmt(t - kin.tA));
      else display.set(total);
      if (t >= kin.tB && !lapAB.visible) {
        setLabelText(lapAB, `t_AB = ${fmt(readAB).replace('.', ',')} s`, { size: 26 });
        lapAB.visible = true;
      }
      if (t >= kin.tC && !lapBC.visible) {
        setLabelText(lapBC, `t_BC = ${fmt(readBC).replace('.', ',')} s`, { size: 26 });
        lapBC.visible = true;
      }
    },
    dispose: () => disposeObject(root)
  };
}
