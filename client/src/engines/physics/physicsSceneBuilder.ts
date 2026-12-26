/**
 * engines/physics/physicsSceneBuilder.ts — Dựng cảnh 3D cho các bài Vật lí.
 *  - buildTrackScene  : máng nghiêng / đệm khí nằm ngang / giá rơi tự do thẳng đứng + cổng quang điện + đồng hồ hiện số.
 *  - buildCircuitScene: bảng mạch pin – khóa K – biến trở – R₀ – ampe kế – vôn kế, có hạt dòng điện chạy.
 * Đầu vào: sceneOptions của plugin. Đầu ra: SceneHandle (root, interactive, snapPoints, update, tick, dispose).
 * Trạng thái hiển thị (SceneVisualState) đọc từ solver: progress, animMs, readout, gateFlash, gatePos (m), massCount,
 * switchOn, current, rheostat, readoutA, readoutV, danger.
 */
import * as THREE from 'three';
import type { SceneOptions, SceneVisualState } from '../../types/lab';
import {
  Anim,
  box,
  cyl,
  disposeObject,
  makeBench,
  makeDisplay,
  makeLabel,
  makeSnapMarker,
  mat,
  setLabelText,
  metalMat,
  tagObject,
  vis,
  type SceneHandle,
  type SnapPoint
} from '../sceneKit';
import { SoftPlace, contactShadow, makePhotogateBody, makeRulerBar, makeTimerCase, noPick, steelBall } from '../labEquipment';
import { blackPlastic, paintedMetal, plastic, rubber, wood } from '../labMaterials';
import { makeAirTrack, makeGlider } from './practicalSceneBuilder';

/* ======================================================================= */
/* MÁNG TRƯỢT / RƠI TỰ DO                                                    */
/* ======================================================================= */
export function buildTrackScene(options: SceneOptions): SceneHandle {
  const root = new THREE.Group();
  root.add(makeBench(4.2, 2));
  const orientation = String(options.orientation ?? 'incline');
  const vertical = orientation === 'vertical';
  const interactive: THREE.Object3D[] = [];
  const snapPoints: SnapPoint[] = [];

  // Hệ quy chiếu đường đi: start → end (theo trục của máng)
  const start = new THREE.Vector3();
  const end = new THREE.Vector3();
  const metal = metalMat('#c5ccd4', 0.32);
  const rail = new THREE.Group();

  if (vertical) {
    const pole = box(0.08, 2.1, 0.08, metal);
    pole.position.set(0, 1.05, -0.2);
    const base = box(0.6, 0.06, 0.5, mat('#334155'));
    base.position.set(0, 0.03, -0.1);
    const ruler = makeRulerBar(1.9, 100, 0.04);
    ruler.rotation.set(Math.PI / 2, 0, -Math.PI / 2);
    ruler.position.set(0.07, 1.0, -0.15);
    rail.add(pole, base, ruler);
    start.set(0, 1.85, 0);
    end.set(0, 0.15, 0);
    // Nam châm điện ở đỉnh (thẻ "release")
    const magnet = cyl(0.07, 0.07, 0.12, mat('#dc2626'));
    magnet.position.set(0, 1.98, 0);
    const arm = box(0.3, 0.04, 0.04, metal);
    arm.position.set(0, 2.05, -0.1);
    rail.add(arm);
    tagObject(magnet, 'release', 'Nam châm điện');
    rail.add(magnet);
    interactive.push(magnet);
  } else {
    const incline = orientation === 'incline';
    const len = 2.6;
    const angle = incline ? 0.16 : 0;
    const beam = box(len, 0.06, 0.16, metal);
    beam.rotation.z = -angle;
    beam.position.set(0, 0.35 + (incline ? 0.2 : 0), 0);
    if (incline) {
      rail.add(beam);
      const groove = box(len, 0.02, 0.05, metalMat('#7d8794', 0.22));
      groove.rotation.z = -angle;
      groove.position.set(0, beam.position.y + 0.04, 0);
      rail.add(groove);
      for (const x of [-1.1, 1.1]) {
        const h = beam.position.y - Math.sin(angle) * x;
        const leg = box(0.05, h, 0.05, paintedMetal('#2e3640', 0.55));
        leg.position.set(x, h / 2, 0);
        rail.add(leg);
      }
    } else {
      // Băng đệm khí nhôm định hình (mặt trên ngang y ≈ 0.4)
      rail.add(makeAirTrack(len + 0.2, beam.position.y + 0.01));
    }
    const dx = Math.cos(angle) * (len / 2 - 0.15);
    const dy = Math.sin(angle) * (len / 2 - 0.15);
    start.set(-dx, beam.position.y + dy + 0.09, 0);
    end.set(dx, beam.position.y - dy + 0.09, 0);
    if (!incline) {
      // Máy bơm đệm khí + ròng rọc & quả nặng
      // Máy bơm khí: vỏ nhựa, lưới tản nhiệt, công tắc
      const pump = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.25, 0.3), plastic('#0f4c75', 0.45));
      pump.position.set(-1.6, 0.13, 0.55);
      pump.castShadow = true;
      const sw = box(0.04, 0.03, 0.02, plastic('#16a34a', 0.4));
      sw.position.set(-1.5, 0.2, 0.71);
      rail.add(pump, sw, contactShadow(0.5, 0.45, 0.5));
      rail.children[rail.children.length - 1].position.set(-1.6, 0, 0.55);
      // Ròng rọc nhẹ ở cuối băng + dây treo quả nặng
      const pulley = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 24), plastic('#e5e7eb', 0.4));
      pulley.rotation.x = Math.PI / 2;
      pulley.position.set(1.33, beam.position.y + 0.06, 0);
      const axle = cyl(0.008, 0.008, 0.06, metalMat('#9aa3ad', 0.3), 8);
      axle.rotation.x = Math.PI / 2;
      axle.position.copy(pulley.position);
      rail.add(pulley, axle);
      const weight = cyl(0.05, 0.05, 0.12, metalMat('#a8a29e', 0.35), 24);
      weight.position.set(1.4, 0.2, 0);
      weight.name = 'hangingWeight';
      const string = cyl(0.0025, 0.0025, beam.position.y + 0.06 - 0.26, mat('#f5f5f4'), 4);
      string.position.set(1.39, (beam.position.y + 0.06 + 0.26) / 2, 0);
      noPick(string);
      rail.add(weight, string);
    }
  }
  root.add(rail);

  // Vật chuyển động (bi thép / xe trượt / trụ thép)
  const objLabel = String(options.objectLabel ?? 'Vật');
  let mover: THREE.Object3D;
  const massGroup = new THREE.Group();
  if (orientation === 'horizontal') {
    const cart = new THREE.Group();
    const body = makeGlider('#ea580c');
    body.position.y = -0.07;
    const flag = box(0.01, 0.12, 0.08, blackPlastic());
    flag.position.set(0, 0.1, 0);
    cart.add(body, flag, massGroup);
    mover = cart;
  } else if (vertical) {
    mover = cyl(0.04, 0.04, 0.12, mat('#cbd5e1', { metalness: 0.8, roughness: 0.25 }));
  } else {
    mover = steelBall(0.06, 28);
  }
  mover.position.copy(start);
  tagObject(mover, 'ball', objLabel);
  root.add(mover);
  interactive.push(mover);

  // Cổng quang điện (kéo thả vào điểm gắn)
  const gate = new THREE.Group();
  const gateBody = makePhotogateBody('#1d4ed8', 0.32, 0.27, 0.09);
  gateBody.position.y = 0.01;
  const beamMat = new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.6 });
  const laser = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.3, 6), beamMat);
  laser.rotation.x = Math.PI / 2;
  laser.position.set(0, 0.09, 0);
  noPick(laser);
  gate.add(gateBody, laser);
  if (vertical) gate.rotation.z = Math.PI / 2;
  gate.position.set(1.2, 0.02, 0.75);
  tagObject(gate, 'gate', String(options.gateLabel ?? 'Cổng quang điện'), true);
  root.add(gate);
  interactive.push(gate);

  // Điểm gắn cổng quang điện: gần cuối đường đi
  const gateTarget = vertical ? new THREE.Vector3(0.0, 0.6, 0) : end.clone().lerp(start, 0.12).setY(end.y - 0.12);
  const marker = makeSnapMarker();
  marker.position.copy(gateTarget);
  root.add(marker);
  const snap: SnapPoint = { id: 'gate-slot', position: gateTarget.clone(), accepts: 'gate', marker, filled: false };
  snapPoints.push(snap);
  const gateSettle = new SoftPlace(gate);

  // Đồng hồ đo thời gian hiện số
  const tcase = makeTimerCase(0.5, 0.28, 0.25);
  const timer = tcase.group;
  const display = makeDisplay(0.26, 0.13);
  display.mesh.position.copy(tcase.displayPos);
  timer.position.set(-1.3, 0.14, 0.7);
  timer.rotation.y = 0.35;
  tagObject(timer, 'timer', `Đồng hồ hiện số (chế độ ${String(options.timerMode ?? 'A')})`);
  root.add(timer);
  interactive.push(timer);

  const readoutLabel = makeLabel('0.000 s');
  readoutLabel.position.set(-1.3, 0.55, 0.7);
  root.add(readoutLabel);

  const anim = new Anim();
  let lastNonce = -1;
  let flash = 0;
  /** Vị trí cổng dọc đường đi (0 = đầu, 1 = cuối); 0,88 ứng với s = 1 m trên băng nằm ngang */
  const FAR_GATE = 0.88;
  let gateFrac = FAR_GATE;
  /** Cổng dời theo quãng đường s do bộ giải gửi → vật dừng đúng ở cổng */
  let gateMoves = vertical;

  /** Vị trí của vật theo tiến trình p ∈ [0,1] (nhanh dần đều: quãng đường ∝ t²) */
  const place = (p: number): void => {
    const s = p * p;
    mover.position.lerpVectors(start, end, s);
    if (!vertical && orientation === 'incline') mover.rotation.z = -s * 25;
  };

  const handle: SceneHandle = {
    root,
    interactive,
    snapPoints,
    cameraPosition: vertical ? new THREE.Vector3(1.8, 1.4, 2.6) : new THREE.Vector3(0.4, 1.4, 3.1),
    cameraTarget: vertical ? new THREE.Vector3(0, 0.95, 0) : new THREE.Vector3(0, 0.35, 0),
    update(v: SceneVisualState, nonce: number) {
      display.set(vis.str(v, 'readout', '0.000 s').replace(' s', ''));
      setLabelText(readoutLabel, vis.str(v, 'readout', '0.000 s'));
      // Vị trí cổng quang điện trên giá thẳng đứng theo quãng đường s
      if (vertical && typeof v.gatePos === 'number') {
        const y = start.y - (start.y - end.y) * Math.min(1, (v.gatePos as number) / 0.85);
        snap.position.set(0, y, 0);
        marker.position.set(0, y, 0);
        if (snap.filled) gate.position.set(0, y - 0.09, 0);
        gateFrac = (start.y - y) / (start.y - end.y);
      }
      // Băng nằm ngang: cổng cách vị trí xuất phát của xe đúng tỉ lệ với s (gatePos tính bằng m)
      if (orientation === 'horizontal' && typeof v.gatePos === 'number') {
        gateMoves = true;
        gateFrac = FAR_GATE * Math.min(1, v.gatePos);
        const x = start.x + (end.x - start.x) * gateFrac;
        // Chỉ gán khi cổng thật sự dời, để không ngắt hoạt cảnh đặt cổng
        if (Math.abs(snap.position.x - x) > 1e-9) {
          snap.position.x = x;
          marker.position.x = x;
          if (snap.filled) gate.position.x = x;
        }
      }
      // Gia trọng trên xe
      const masses = vis.num(v, 'massCount', 0);
      if (massGroup.children.length !== masses) {
        disposeObject(massGroup);
        massGroup.clear();
        for (let i = 0; i < masses; i++) {
          const m = cyl(0.035, 0.035, 0.03, mat('#a16207', { metalness: 0.6 }));
          m.position.set(-0.1 + (i % 5) * 0.05, 0.07 + Math.floor(i / 5) * 0.035, 0.05);
          massGroup.add(m);
        }
      }
      if (nonce !== lastNonce) {
        lastNonce = nonce;
        if (vis.num(v, 'progress') >= 1 && vis.num(v, 'animMs') > 0) anim.start(vis.num(v, 'animMs'));
        else {
          anim.reset();
          place(0);
        }
      }
    },
    react(tag: string) {
      if (tag === 'timer') tcase.pressReset();
    },
    tick(dt: number) {
      tcase.tick(dt);
      if (!vertical) gateSettle.tick(dt);
      if (anim.active) {
        const p = anim.tick(dt);
        // Cổng dời theo s (rơi tự do, đệm khí): vật dừng tại cổng đúng lúc đồng hồ dừng; còn lại: vật chạy hết đường
        place(gateMoves ? Math.sqrt(gateFrac) * Math.min(1, p) : p);
        if (p > (orientation === 'horizontal' && gateMoves ? 0.97 : 0.85) && flash <= 0) flash = 0.4;
      }
      if (flash > 0) flash -= dt;
      beamMat.color.set(flash > 0 ? '#22c55e' : '#ef4444');
      marker.visible = !snap.filled;
      (marker.material as THREE.MeshBasicMaterial).opacity = 0.5 + 0.4 * Math.sin(performance.now() / 200);
    },
    dispose() {
      disposeObject(root);
    }
  };
  return handle;
}

/* ======================================================================= */
/* MẠCH ĐIỆN                                                                 */
/* ======================================================================= */
export function buildCircuitScene(options: SceneOptions): SceneHandle {
  const root = new THREE.Group();
  root.add(makeBench(4, 2.2));
  const interactive: THREE.Object3D[] = [];
  const snapPoints: SnapPoint[] = [];

  // Bảng lắp mạch gỗ ép phủ melamine
  const board = box(3, 0.04, 1.6, wood('#cfa676'));
  board.position.y = 0.02;
  root.add(board);

  // Pin
  const battery = new THREE.Group();
  const cell = cyl(0.12, 0.12, 0.5, plastic('#1f2937', 0.35), 28);
  cell.rotation.z = Math.PI / 2;
  const capP = cyl(0.04, 0.04, 0.05, mat('#d4d4d8', { metalness: 0.8 }));
  capP.rotation.z = Math.PI / 2;
  capP.position.x = 0.27;
  const band = cyl(0.122, 0.122, 0.12, mat('#eab308'));
  band.rotation.z = Math.PI / 2;
  band.position.x = 0.18;
  battery.add(cell, capP, band);
  battery.position.set(-0.9, 0.16, -0.45);
  tagObject(battery, 'battery', String(options.batteryLabel ?? 'Pin điện hóa'));
  root.add(battery);
  interactive.push(battery);
  const batLabel = makeLabel(String(options.batteryLabel ?? 'Pin'), { size: 32 });
  batLabel.position.set(-0.9, 0.42, -0.45);
  root.add(batLabel);

  // Khóa K
  const sw = new THREE.Group();
  const swBase = box(0.25, 0.04, 0.12, plastic('#1f2328', 0.5));
  const lever = box(0.24, 0.02, 0.03, metalMat('#d7c38a', 0.25));
  lever.position.set(-0.01, 0.06, 0);
  const pivot = new THREE.Group();
  pivot.position.set(-0.11, 0.04, 0);
  lever.position.set(0.11, 0.0, 0);
  pivot.add(lever);
  sw.add(swBase, pivot);
  sw.position.set(0.9, 0.06, -0.45);
  tagObject(sw, 'switch', 'Khóa K');
  root.add(sw);
  interactive.push(sw);

  // Biến trở con chạy
  const rheo = new THREE.Group();
  const coil = cyl(0.07, 0.07, 0.8, mat('#b45309', { metalness: 0.5 }), 16);
  coil.rotation.z = Math.PI / 2;
  const slideBar = box(0.84, 0.02, 0.02, mat('#9ca3af', { metalness: 0.8 }));
  slideBar.position.y = 0.13;
  const slider = box(0.05, 0.08, 0.1, plastic('#1d4ed8', 0.4));
  slider.position.y = 0.1;
  rheo.add(coil, slideBar, slider);
  rheo.position.set(0.9, 0.12, 0.35);
  tagObject(rheo, 'rheostat', 'Biến trở R');
  root.add(rheo);
  interactive.push(rheo);

  // Điện trở bảo vệ R₀
  const r0 = new THREE.Group();
  const r0Body = cyl(0.04, 0.04, 0.22, mat('#e7d3a6'));
  r0Body.rotation.z = Math.PI / 2;
  r0.add(r0Body);
  for (const [i, c] of ['#8b4513', '#000000', '#ffd700'].entries()) {
    const b = cyl(0.042, 0.042, 0.02, mat(c));
    b.rotation.z = Math.PI / 2;
    b.position.x = -0.06 + i * 0.05;
    r0.add(b);
  }
  r0.position.set(-0.1, 0.08, 0.35);
  r0.visible = options.showR0 !== false;
  root.add(r0);

  // Đồng hồ đo (ampe kế cố định, vôn kế kéo thả)
  const meter = (label: string, color: string): { g: THREE.Group; disp: ReturnType<typeof makeDisplay> } => {
    const g = new THREE.Group();
    const body = box(0.36, 0.08, 0.28, plastic(color, 0.45));
    const disp = makeDisplay(0.28, 0.1);
    disp.mesh.rotation.x = -Math.PI / 2;
    disp.mesh.position.set(0, 0.041, -0.03);
    const l = makeLabel(label, { size: 30 });
    l.position.set(0, 0.2, 0);
    g.add(body, disp.mesh, l);
    return { g, disp };
  };
  const am = meter('A', '#dc2626');
  am.g.position.set(-0.9, 0.06, 0.35);
  tagObject(am.g, 'ammeter', 'Ampe kế (mắc nối tiếp)');
  root.add(am.g);
  interactive.push(am.g);
  const vm = meter('V', '#2563eb');
  vm.g.position.set(-1.4, 0.06, 0.85);
  tagObject(vm.g, 'voltmeter', 'Vôn kế (mắc song song với pin)', true);
  root.add(vm.g);
  interactive.push(vm.g);

  const vTarget = new THREE.Vector3(-0.9, 0.06, -0.05);
  const marker = makeSnapMarker();
  marker.position.copy(vTarget);
  root.add(marker);
  const snap: SnapPoint = { id: 'voltmeter-slot', position: vTarget.clone(), accepts: 'voltmeter', marker, filled: false };
  snapPoints.push(snap);

  // Dây nối (vòng mạch kín) + hạt dòng điện
  const loop = [
    new THREE.Vector3(-0.62, 0.1, -0.45),
    new THREE.Vector3(0.78, 0.1, -0.45),
    new THREE.Vector3(1.32, 0.1, -0.2),
    new THREE.Vector3(1.32, 0.1, 0.35),
    new THREE.Vector3(0.02, 0.1, 0.35),
    new THREE.Vector3(-0.72, 0.1, 0.35),
    new THREE.Vector3(-1.32, 0.1, 0.1),
    new THREE.Vector3(-1.32, 0.1, -0.45),
    new THREE.Vector3(-1.15, 0.1, -0.45)
  ];
  const curve = new THREE.CatmullRomCurve3(loop, false, 'catmullrom', 0.1);
  const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.012, 6, false), rubber('#c81e1e'));
  wire.castShadow = true;
  root.add(wire);
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.018, 6, 4), new THREE.MeshBasicMaterial({ color: '#fde047' }), 24);
  root.add(dots);
  const dangerLight = new THREE.PointLight('#ef4444', 0, 2);
  dangerLight.position.set(-0.9, 0.5, -0.45);
  root.add(dangerLight);

  let switchOn = false;
  let current = 0;
  let phase = 0;
  let danger = false;
  const m4 = new THREE.Matrix4();

  return {
    root,
    interactive,
    snapPoints,
    cameraPosition: new THREE.Vector3(0, 2.2, 2.4),
    cameraTarget: new THREE.Vector3(0, 0, 0),
    update(v: SceneVisualState) {
      switchOn = vis.bool(v, 'switchOn');
      current = vis.num(v, 'current');
      danger = vis.bool(v, 'danger');
      am.disp.set(vis.str(v, 'readoutA', '0.000 A').replace(' A', ''), '#f87171');
      vm.disp.set(snap.filled ? vis.str(v, 'readoutV', '---').replace(' V', '') : '---', '#60a5fa');
      slider.position.x = -0.4 + 0.8 * Math.min(1, Math.max(0, vis.num(v, 'rheostat')));
      pivot.rotation.z = switchOn ? 0 : 0.6;
    },
    tick(dt: number) {
      phase += dt * (0.05 + current * 1.5);
      dots.count = switchOn ? 24 : 0;
      for (let i = 0; i < dots.count; i++) {
        const p = curve.getPointAt((phase + i / 24) % 1);
        m4.makeTranslation(p.x, p.y + 0.01, p.z);
        dots.setMatrixAt(i, m4);
      }
      dots.instanceMatrix.needsUpdate = true;
      dangerLight.intensity = danger ? 2 + Math.sin(performance.now() / 80) : 0;
      marker.visible = !snap.filled;
    },
    dispose() {
      disposeObject(root);
    }
  };
}
