/**
 * engines/physics/practicalSceneBuilder.ts — Cảnh 3D cho 4 bài thực hành Vật lí 10.
 *  - buildMc964Scene     (Bài 6) : máng nghiêng có thước, nam châm N, bi thép, cổng quang điện E và F TRƯỢT dọc máng, đồng hồ MC964
 *  - buildFreeFall2Scene (Bài 11): giá thẳng đứng, nam châm điện, trụ thép, hai cổng quang điện
 *  - buildForceScene     (Bài 22): bảng từ – lực kế (đồng quy) và thanh treo quả nặng (song song)
 *  - buildAirtrackScene  (Bài 30): băng đệm khí, hai xe có tấm cản quang 0,1 m, hai cổng quang điện
 * Vật kéo trượt theo trục dùng userData.slide (đọc bởi ThreeEngineCore) → cập nhật tham số của bài.
 */
import * as THREE from 'three';
import type { SceneOptions, SceneVisualState } from '../../types/lab';
import { Anim, box, cyl, disposeObject, makeBench, makeDisplay, makeLabel, makeSnapMarker, mat, metalMat, plasticMat, setLabelText, tagObject, vis, type SceneHandle, type SlideSpec, type SnapPoint } from '../sceneKit';
import { SoftPlace, contactShadow, makeForceMeter, makePhotogateBody, makeRulerBar, makeTimerCase, noPick, steelBall } from '../labEquipment';
import { blackPlastic, paintedMetal, plastic, rubber } from '../labMaterials';

const metal = (): THREE.MeshStandardMaterial => metalMat('#b6c2d1', 0.28);

const BEAM_IDLE = '#7f1d1d';
/** Tia cổng quang điện: bị chắn → chớp đỏ sáng */
function setBeam(m: THREE.MeshBasicMaterial, blocked: boolean): void {
  m.color.set(blocked ? '#ff3b3b' : BEAM_IDLE);
  m.opacity = blocked ? 1 : 0.35;
}

/** Vệt quỹ đạo: đường nối các vị trí đã qua của vật chuyển động */
class Trail {
  readonly line: THREE.Line;
  private pts: Float32Array;
  private n = 0;
  /** dashed: nét chấm mảnh, mờ — không đè lên thước đo */
  constructor(max = 160, color = '#fbbf24', dashed = false) {
    this.pts = new Float32Array(max * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pts, 3));
    g.setDrawRange(0, 0);
    const m = dashed
      ? new THREE.LineDashedMaterial({ color, transparent: true, opacity: 0.55, dashSize: 0.025, gapSize: 0.03, depthWrite: false })
      : new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 });
    this.line = new THREE.Line(g, m);
    this.line.frustumCulled = false;
    this.line.userData.isTrail = true;
  }
  clear(): void {
    this.n = 0;
    this.line.geometry.setDrawRange(0, 0);
  }
  push(p: THREE.Vector3): void {
    if (this.n * 3 >= this.pts.length) return;
    this.pts.set([p.x, p.y, p.z], this.n * 3);
    this.n++;
    const attr = this.line.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
    this.line.geometry.setDrawRange(0, this.n);
    if (this.line.material instanceof THREE.LineDashedMaterial) this.line.computeLineDistances();
  }
}

/** Số hiển thị trên đồng hồ khi đang đếm: cùng số chữ số thập phân với kết quả cuối */
function counting(value: number, final: string): string {
  const dec = final.split('.')[1]?.length ?? 3;
  return Math.max(0, value).toFixed(dec);
}

/** Cổng quang điện chữ U như thật (vỏ ABS, mắt phát/thu, dây cáp), tia sáng đỏ; trả về vật liệu tia để nháy khi bị chắn */
function makeGate(color: string, name: string): { g: THREE.Group; beam: THREE.MeshBasicMaterial } {
  const g = new THREE.Group();
  g.add(makePhotogateBody(color, 0.32, 0.265, 0));
  const beam = new THREE.MeshBasicMaterial({ color: BEAM_IDLE, transparent: true, opacity: 0.35, toneMapped: false });
  const ray = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.26, 6), beam);
  ray.rotation.x = Math.PI / 2;
  noPick(ray);
  // Đèn LED báo tín hiệu trên đỉnh cổng: sáng cùng lúc với tia bị chắn
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8), beam);
  led.position.set(0.018, 0.2, 0.06);
  const label = makeLabel(name, { size: 34 });
  label.position.set(0, 0.34, 0);
  g.add(ray, led, label);
  return { g, beam };
}

/** Thước nhôm in vạch 0–100 cm dọc trục x, dài len (đơn vị cảnh) */
function makeRuler(len: number): THREE.Group {
  const g = new THREE.Group();
  g.add(makeRulerBar(len, 100, 0.05));
  for (const cm of [0, 50, 100]) {
    const l = makeLabel(`${cm}`, { size: 30 });
    l.scale.multiplyScalar(0.6);
    l.position.set(-len / 2 + (len * cm) / 100, 0.06, 0.06);
    g.add(l);
  }
  return g;
}

/** Đồng hồ đo thời gian hiện số MC964: vỏ bo cạnh, mặt máy in chữ, LCD, ổ cắm A/B, núm MODE, nút RESET lún khi bấm */
function makeMc964(title: string): { g: THREE.Group; display: ReturnType<typeof makeDisplay>; mode: THREE.Sprite; reset: THREE.Object3D; press(): void; tick(dt: number): void } {
  const c = makeTimerCase(0.62, 0.3, 0.28);
  const g = c.group;
  const display = makeDisplay(0.32, 0.15);
  display.mesh.position.copy(c.displayPos);
  tagObject(c.reset, 'reset', 'Nút RESET');
  const mode = makeLabel(title, { size: 30 });
  mode.position.set(0, 0.26, 0.1);
  g.add(display.mesh, mode);
  return { g, display, mode, reset: c.reset, press: c.pressReset, tick: c.tick };
}

/* ========================= BÀI 6 ========================= */
export function buildMc964Scene(options: SceneOptions): SceneHandle {
  const root = new THREE.Group();
  root.add(makeBench(4.2, 2));
  const interactive: THREE.Object3D[] = [];
  const len = 2.6;
  // Máng nghiêng: nhóm xoay quanh đầu dưới; trục x cục bộ chạy từ N (trái, cao) xuống phải
  const incline = new THREE.Group();
  incline.position.set(len / 2, 0.22, 0);
  root.add(incline);
  // Máng nhôm định hình (anode mờ) có rãnh lăn
  const beam = box(len + 0.1, 0.05, 0.14, metalMat('#c5ccd4', 0.38));
  beam.position.set(-len / 2, 0, 0);
  const groove = box(len, 0.012, 0.045, metalMat('#7d8794', 0.22));
  groove.position.set(-len / 2, 0.03, 0);
  const ruler = makeRuler(len);
  ruler.position.set(-len / 2, 0.01, 0.1);
  incline.add(beam, groove, ruler);
  const legHigh = box(0.05, 1, 0.1, paintedMetal('#2e3640', 0.55));
  const legLow = box(0.05, 0.22, 0.1, paintedMetal('#2e3640', 0.55));
  legLow.position.set(len / 2, 0.11, 0);
  root.add(legHigh, legLow);

  const magnet = new THREE.Group();
  const coil = cyl(0.05, 0.05, 0.12, paintedMetal('#b91c1c', 0.4), 24);
  coil.rotation.z = Math.PI / 2;
  const core = cyl(0.018, 0.018, 0.14, metalMat('#9aa3ad', 0.3), 12);
  core.rotation.z = Math.PI / 2;
  const mBase = box(0.12, 0.03, 0.12, blackPlastic());
  mBase.position.y = -0.065;
  magnet.add(coil, core, mBase);
  magnet.position.set(-len - 0.06, 0.1, 0);
  tagObject(magnet, 'release', 'Nam châm điện N');
  incline.add(magnet);
  const magLabel = makeLabel('N', { size: 34 });
  magLabel.position.set(-len - 0.06, 0.28, 0);
  incline.add(magLabel);

  const ball = steelBall(0.055, 32);
  tagObject(ball, 'ball', String(options.objectLabel ?? 'Viên bi thép'));
  incline.add(ball);

  const E = makeGate('#1d4ed8', 'E');
  const F = makeGate('#0f766e', 'F');
  incline.add(E.g, F.g);
  const slideOf = (param: string): SlideSpec => ({ param, start: new THREE.Vector3(-len, 0.1, 0), end: new THREE.Vector3(0, 0.1, 0), min: 0, max: 100 });
  tagObject(E.g, 'gate-e', 'Cổng quang điện E — kéo để trượt');
  tagObject(F.g, 'gate-f', 'Cổng quang điện F — kéo để trượt');
  E.g.userData.slide = slideOf('xE');
  F.g.userData.slide = slideOf('xF');

  const mc = makeMc964('MC964');
  mc.g.position.set(-0.6, 0.15, 0.75);
  mc.g.rotation.y = 0.2;
  tagObject(mc.g, 'timer', 'Đồng hồ đo thời gian hiện số MC964');
  mc.reset.userData.tag = 'reset';
  root.add(mc.g);
  interactive.push(magnet, ball, E.g, F.g, mc.g);

  const anim = new Anim();
  let lastNonce = -1;
  let xE = 20;
  let xF = 70;
  let shown = '0.000';
  let modeText = '';
  let ballD = 2;
  // Vệt chỉ vẽ trong đoạn E → F (đoạn được đo), nét chấm mờ ngay trên rãnh máng
  const trail = new Trail(160, '#fcd34d', true);
  incline.add(trail.line);
  const trailPt = new THREE.Vector3();
  const xOf = (cm: number): number => -len + (len * cm) / 100;
  const place = (cm: number): void => {
    ball.position.set(xOf(cm), 0.09, 0);
    ball.rotation.z = -cm * 0.6;
  };
  place(0);
  return {
    root,
    interactive,
    snapPoints: [],
    cameraPosition: new THREE.Vector3(0.2, 1.5, 3.1),
    cameraTarget: new THREE.Vector3(0, 0.4, 0),
    react(tag) {
      if (tag === 'reset') {
        mc.display.set('0.000');
        mc.press();
      }
    },
    update(v: SceneVisualState, nonce: number) {
      const ang = (vis.num(v, 'angle', 6) * Math.PI) / 180;
      incline.rotation.z = -ang;
      const top = 0.22 + Math.sin(ang) * len;
      legHigh.scale.y = top;
      legHigh.position.set(len / 2 - Math.cos(ang) * len, top / 2, 0);
      xE = vis.num(v, 'xE', 20);
      xF = vis.num(v, 'xF', 70);
      E.g.position.set(xOf(xE), 0.1, 0);
      F.g.position.set(xOf(xF), 0.1, 0);
      const s = vis.num(v, 'ballD', 2) / 2;
      ball.scale.setScalar(s);
      shown = vis.str(v, 'readout', '0.000');
      modeText = vis.str(v, 'mode', 'MC964');
      ballD = vis.num(v, 'ballD', 2);
      setLabelText(mc.mode, modeText, { size: 30 });
      if (nonce !== lastNonce) {
        lastNonce = nonce;
        trail.clear();
        if (vis.num(v, 'animMs') > 0) {
          anim.start(vis.num(v, 'animMs'));
          mc.display.set(counting(0, shown));
          place(0);
        } else {
          anim.reset();
          place(0);
          mc.display.set(shown);
        }
      } else if (!anim.active && vis.num(v, 'animMs') === 0) {
        place(0);
        mc.display.set(shown);
      }
    },
    tick(dt) {
      mc.tick(dt);
      if (anim.active) {
        const q = anim.tick(dt);
        const cm = q * q * 100;
        place(cm);
        const lo = Math.min(xE, xF);
        const hi = Math.max(xE, xF);
        if (cm >= lo && cm <= hi + 1) trail.push(trailPt.set(xOf(Math.min(cm, hi)), 0.045, 0));
        // Đồng hồ chạy số theo thời gian thực của hoạt cảnh (q tỉ lệ với thời gian: x = 100·q²)
        const final = Number(shown);
        const r = ballD / 2;
        if (modeText.includes('↔')) {
          const qE = Math.sqrt(xE / 100);
          const qF = Math.sqrt(xF / 100);
          mc.display.set(q < qE ? counting(0, shown) : q < qF ? counting(((q - qE) / (qF - qE)) * final, shown) : shown);
        } else {
          const x = modeText.endsWith('B') ? xF : xE;
          const q0 = Math.sqrt(Math.max(0, x - r) / 100);
          const q1 = Math.sqrt((x + r) / 100);
          mc.display.set(q < q0 ? counting(0, shown) : q < q1 ? counting(((q - q0) / (q1 - q0)) * final, shown) : shown);
        }
        if (!anim.active) mc.display.set(shown);
        setBeam(E.beam, Math.abs(cm - xE) < r);
        setBeam(F.beam, Math.abs(cm - xF) < r);
      } else {
        setBeam(E.beam, false);
        setBeam(F.beam, false);
      }
    },
    dispose: () => disposeObject(root)
  };
}

/* ========================= BÀI 11 ========================= */
export function buildFreeFall2Scene(): SceneHandle {
  const root = new THREE.Group();
  root.add(makeBench(3.2, 2));
  const H = 1.9; // 100 cm ↔ 1,9 đơn vị
  const topY = 2.0;
  const y = (cm: number): number => topY - (cm / 100) * H;
  const pole = cyl(0.03, 0.03, 2.25, metal(), 20);
  pole.position.set(0, 1.12, -0.25);
  // Đế chữ T bằng gang sơn tĩnh điện, 3 vít chỉnh thăng bằng
  const base = box(0.6, 0.06, 0.6, paintedMetal('#2e3640', 0.6));
  base.position.set(0, 0.04, -0.1);
  root.add(pole, base, contactShadow(0.8, 0.8, 0.5));
  for (const [x, z] of [[-0.25, -0.35], [0.25, -0.35], [0, 0.15]]) {
    const screw = cyl(0.025, 0.025, 0.03, blackPlastic(), 14);
    screw.position.set(x, 0.012, z);
    root.add(screw);
  }
  const ruler = makeRuler(H);
  ruler.rotation.z = -Math.PI / 2;
  ruler.position.set(0.09, topY - H / 2, -0.2);
  root.add(ruler);
  const magnet = cyl(0.07, 0.07, 0.12, paintedMetal('#b91c1c', 0.4), 24);
  magnet.position.set(0, topY + 0.15, 0);
  const arm = box(0.05, 0.04, 0.3, metal());
  arm.position.set(0, topY + 0.2, -0.12);
  tagObject(magnet, 'release', 'Nam châm điện N');
  root.add(magnet, arm);
  const body = cyl(0.035, 0.035, 0.12, metalMat('#dfe5ec', 0.12), 32);
  tagObject(body, 'ball', 'Trụ thép');
  root.add(body);
  const E = makeGate('#1d4ed8', 'E');
  const F = makeGate('#0f766e', 'F');
  tagObject(E.g, 'gate-e', 'Cổng quang điện E (sát điểm thả)');
  tagObject(F.g, 'gate-f', 'Cổng quang điện F — kéo để trượt');
  root.add(E.g, F.g);
  F.g.userData.slide = { param: 's', start: new THREE.Vector3(0, y(0), 0), end: new THREE.Vector3(0, y(100), 0), min: 0, max: 100 } satisfies SlideSpec;
  // Hộp đỡ vật có đệm cao su chống nảy
  const tray = cyl(0.16, 0.13, 0.08, rubber('#2b2f35'), 28);
  tray.position.set(0, 0.1, 0);
  root.add(tray);
  const mc = makeMc964('MODE A ↔ B');
  mc.g.position.set(-1, 0.15, 0.5);
  mc.g.rotation.y = 0.35;
  tagObject(mc.g, 'timer', 'Đồng hồ MC964 (MODE A ↔ B)');
  mc.reset.userData.tag = 'reset';
  root.add(mc.g);
  const anim = new Anim();
  let lastNonce = -1;
  let shown = '0.000';
  let s = 50;
  const trail = new Trail(160, '#fbbf24');
  root.add(trail.line);
  const start = topY + 0.02;
  body.position.set(0, start, 0);
  return {
    root,
    interactive: [magnet, body, E.g, F.g, mc.g],
    snapPoints: [],
    cameraPosition: new THREE.Vector3(1.6, 1.5, 3),
    cameraTarget: new THREE.Vector3(-0.1, 1, 0),
    react(tag) {
      if (tag === 'reset') {
        mc.display.set('0.000');
        mc.press();
      }
    },
    update(v, nonce) {
      s = vis.num(v, 's', 50);
      E.g.position.set(0, start - 0.06 - (vis.num(v, 'x0') / 1000) * H, 0);
      F.g.position.set(0, y(s) - 0.04, 0);
      shown = vis.str(v, 'readout', '0.000');
      if (nonce !== lastNonce) {
        lastNonce = nonce;
        body.position.y = start;
        trail.clear();
        if (vis.num(v, 'animMs') > 0) {
          anim.start(vis.num(v, 'animMs') * 1.15);
          mc.display.set(counting(0, shown));
        } else {
          anim.reset();
          mc.display.set(shown);
        }
      } else if (!anim.active && vis.num(v, 'animMs') === 0) {
        body.position.y = start;
        mc.display.set(shown);
      }
    },
    tick(dt) {
      mc.tick(dt);
      if (!anim.active) {
        setBeam(F.beam, false);
        setBeam(E.beam, false);
        return;
      }
      const q = anim.tick(dt) * 1.15;
      const cm = s * q * q;
      body.position.y = Math.max(0.2, start - (cm / 100) * H);
      trail.push(new THREE.Vector3(0.06, body.position.y, 0));
      // Đồng hồ chạy số: E sát điểm thả nên thời gian tỉ lệ với q
      mc.display.set(q >= 1 ? shown : counting(q * Number(shown), shown));
      setBeam(E.beam, q < 0.12);
      setBeam(F.beam, Math.abs(q - 1) < 0.06);
    },
    dispose: () => disposeObject(root)
  };
}

/* ========================= BÀI 22 ========================= */
/** Mũi tên lực trong mặt phẳng bảng: gốc, độ dài, góc (rad) */
class ForceArrow {
  readonly g = new THREE.Group();
  private shaft: THREE.Mesh;
  private head: THREE.Mesh;
  readonly label: THREE.Sprite;
  constructor(color: string, text: string) {
    const m = mat(color, { emissive: color, emissiveIntensity: 0.25 });
    this.shaft = cyl(0.014, 0.014, 1, m, 8);
    this.head = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 12), m);
    this.label = makeLabel(text, { size: 34 });
    this.g.add(this.shaft, this.head, this.label);
  }
  set(origin: THREE.Vector3, length: number, angle: number): void {
    const L = Math.max(0.02, length);
    this.g.position.copy(origin);
    this.g.rotation.z = angle - Math.PI / 2;
    this.shaft.scale.y = Math.max(0.01, L - 0.08);
    this.shaft.position.y = (L - 0.08) / 2;
    this.head.position.y = L - 0.05;
    this.label.position.y = L + 0.1;
  }
}
const FORCE_UNIT = 0.11; // đơn vị cảnh trên 1 N

export function buildForceScene(): SceneHandle {
  const root = new THREE.Group();
  root.add(makeBench(3.8, 1.8));
  const interactive: THREE.Object3D[] = [];
  const boardY = 1.05;
  // Bảng thép sơn trắng có khung nhôm (gắn nam châm), chân đế sơn
  const board = box(2.4, 1.9, 0.04, mat('#f6f7f5', { roughness: 0.35, metalness: 0.05 }));
  const frame = box(2.46, 1.96, 0.03, metalMat('#b9c1ca', 0.3));
  frame.position.set(0, boardY, -0.275);
  root.add(frame);
  board.position.set(0, boardY, -0.25);
  tagObject(board, 'board', 'Bảng thí nghiệm — chạm để đọc lực kế');
  root.add(board);
  interactive.push(board);
  const O = new THREE.Vector3(0, boardY + 0.1, -0.2);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 8, 24), mat('#dc2626'));
  ring.position.copy(O);
  tagObject(ring, 'ring', 'Vòng dây tại điểm đồng quy O');
  root.add(ring);
  interactive.push(ring);
  const lo = makeLabel('O', { size: 32 });
  lo.position.copy(O).add(new THREE.Vector3(-0.12, 0.1, 0.02));
  root.add(lo);
  const a1 = new ForceArrow('#2a78d6', 'F₁');
  const a2 = new ForceArrow('#d95926', 'F₂');
  const aR = new ForceArrow('#0f9d58', 'F');
  root.add(a1.g, a2.g, aR.g);
  const lineMat = new THREE.LineDashedMaterial({ color: '#334155', dashSize: 0.04, gapSize: 0.03 });
  const para = new THREE.Line(new THREE.BufferGeometry().setFromPoints([O, O, O]), lineMat);
  root.add(para);
  // Thanh AB cho lực song song
  const bar = box(1, 0.035, 0.035, mat('#a16207'));
  root.add(bar);
  // Lực kế kéo vào điểm O
  // Lực kế lò xo thật (ống nhựa trong có thang N, lò xo, móc) đặt nằm trên bàn
  const dyn = new THREE.Group();
  const fm = makeForceMeter(0.45, 10);
  fm.setStretch(0.25);
  fm.group.rotation.z = Math.PI / 2;
  fm.group.position.set(-0.28, 0.04, 0);
  dyn.add(fm.group, contactShadow(0.7, 0.14, 0.4));
  dyn.position.set(1.35, 0.02, 0.45);
  tagObject(dyn, 'dynamometer', 'Lực kế — kéo vào điểm O', true);
  root.add(dyn);
  interactive.push(dyn);
  const target = new THREE.Vector3(0.55, 0.02, 0.15);
  const marker = makeSnapMarker();
  marker.position.copy(target).setY(0.04);
  root.add(marker);
  const snap: SnapPoint = { id: 'scale-slot', position: target.clone(), accepts: 'dynamometer', marker, filled: false };
  const dynSettle = new SoftPlace(dyn);
  const readout = makeLabel('— N');
  readout.position.set(0, boardY + 1.08, -0.15);
  root.add(readout);
  return {
    root,
    interactive,
    snapPoints: [snap],
    cameraPosition: new THREE.Vector3(0.2, 1.35, 3),
    cameraTarget: new THREE.Vector3(0, 1, 0),
    update(v) {
      const mode = vis.num(v, 'mode');
      const F1 = vis.num(v, 'F1', 3);
      const F2 = vis.num(v, 'F2', 4);
      const measured = vis.bool(v, 'measured');
      setLabelText(readout, `Lực kế: ${vis.str(v, 'readout', '— N')}`);
      para.visible = mode === 0;
      bar.visible = mode === 1;
      ring.visible = true;
      aR.g.visible = measured;
      if (mode === 0) {
        const al = (vis.num(v, 'alpha', 90) * Math.PI) / 180;
        const base = Math.PI / 2 - al / 2;
        const th1 = base + al;
        const th2 = base;
        a1.set(O, F1 * FORCE_UNIT, th1);
        a2.set(O, F2 * FORCE_UNIT, th2);
        const v1 = new THREE.Vector3(Math.cos(th1), Math.sin(th1), 0).multiplyScalar(F1 * FORCE_UNIT);
        const v2 = new THREE.Vector3(Math.cos(th2), Math.sin(th2), 0).multiplyScalar(F2 * FORCE_UNIT);
        const sum = v1.clone().add(v2);
        aR.set(O, vis.num(v, 'Ftn') * FORCE_UNIT, Math.atan2(sum.y, sum.x));
        para.geometry.setFromPoints([O.clone().add(v1), O.clone().add(sum), O.clone().add(v2)]);
        para.computeLineDistances();
        ring.position.copy(O);
        lo.position.copy(O).add(new THREE.Vector3(-0.12, -0.1, 0.02));
      } else {
        const AB = vis.num(v, 'AB', 40) / 40;
        const d1 = (vis.num(v, 'd1', 20) / Math.max(1, vis.num(v, 'AB', 40))) * AB;
        const A = new THREE.Vector3(-AB / 2, boardY + 0.5, -0.2);
        bar.scale.x = AB;
        bar.position.copy(A).setX(0);
        a1.set(A, F1 * FORCE_UNIT, -Math.PI / 2);
        a2.set(A.clone().setX(AB / 2), F2 * FORCE_UNIT, -Math.PI / 2);
        const P = A.clone().setX(-AB / 2 + d1);
        aR.set(P, vis.num(v, 'Ftn') * FORCE_UNIT, -Math.PI / 2);
        ring.position.copy(P);
        lo.position.copy(P).add(new THREE.Vector3(0, 0.12, 0.02));
      }
    },
    tick(dt) {
      dynSettle.tick(dt);
      marker.visible = !snap.filled;
    },
    dispose: () => disposeObject(root)
  };
}

/* ========================= BÀI 30 ========================= */
/** Khoảng cách tâm hai xe lúc chạm nhau (chiều dài xe + cản) */
const CART_GAP = 0.27;
/** Tâm xe 1 lúc xuất phát (trước cổng 1) và tâm xe 2 lúc va chạm (giữa cổng 1 ở −0,75 và cổng 2 ở 0,85) */
const CART1_START = -1.5;
const CART2_HIT = 0.4;
/** Tâm xe xa nhất về mỗi đầu băng: xe dừng ở cản */
const TRACK_LEFT = -1.55;
const TRACK_RIGHT = 1.55;

/**
 * Vị trí tâm hai xe theo tiến trình q ∈ [0; 1] của hoạt cảnh va chạm.
 * Đầu vào: tốc độ trước (v1, v2) và sau va chạm (u1, u2), m/s. Điểm va chạm cố định trên băng; vị trí xuất phát của xe 2
 * suy ngược từ đó nên mọi cặp v1 > v2 đều va chạm trong khung hình. Trước và sau va chạm dùng cùng một tỉ lệ thời gian
 * để so sánh được tốc độ hai xe bằng mắt. Phần sau kéo dài tới khi xe đi qua cổng cần đo, tối đa 2,5 lần phần trước.
 */
function collisionPositions(q: number, v1: number, v2: number, u1: number, u2: number): [number, number] {
  const hit1 = CART2_HIT - CART_GAP;
  const speed1 = Math.max(0.05, v1);
  const tHit = (hit1 - CART1_START) / speed1;
  // Không có va chạm (v2 ≥ v1): chỉ hiện vị trí chờ, hai xe không chồng lên nhau
  const speed2 = Math.min(v2, speed1);
  // Đi thêm 0,7 (xe 2) / 0,97 (xe 1 cùng chiều) / 1,03 (xe 1 bật ngược) là tấm cản đã qua hẳn cổng
  const clear2 = u2 > 0.01 ? 0.7 / u2 : 0;
  const clear1 = Math.abs(u1) > 0.01 ? (u1 > 0 ? 0.97 : 1.03) / Math.abs(u1) : 0;
  const tAfter = Math.min(2.5 * tHit, Math.max(clear1, clear2));
  // t = 0 đúng lúc va chạm
  const t = q * (tHit + tAfter) - tHit;
  const x1 = hit1 + (t < 0 ? speed1 : u1) * t;
  const x2 = CART2_HIT + (t < 0 ? speed2 : u2) * t;
  return [Math.max(TRACK_LEFT, Math.min(TRACK_RIGHT - CART_GAP, x1)), Math.min(TRACK_RIGHT, x2)];
}

export function buildAirtrackScene(): SceneHandle {
  const root = new THREE.Group();
  root.add(makeBench(4.4, 1.8));
  const trackY = 0.4;
  root.add(makeAirTrack(3.6, trackY));
  const pump = box(0.4, 0.28, 0.32, plasticMat('#0369a1'));
  pump.position.set(-1.6, 0.14, 0.6);
  tagObject(pump, 'pump', 'Bơm nén khí');
  const launcher = box(0.12, 0.2, 0.22, mat('#dc2626'));
  launcher.position.set(-1.78, trackY + 0.12, 0);
  tagObject(launcher, 'launcher', 'Bộ đẩy xe 1');
  root.add(pump, launcher);
  const cart = (color: string, name: string): { g: THREE.Group; body: THREE.Object3D } => {
    const g = new THREE.Group();
    const body = makeGlider(color);
    body.position.y = 0.03;
    const flag = box(0.1, 0.14, 0.006, blackPlastic());
    flag.position.y = 0.2;
    const l = makeLabel(name, { size: 32 });
    l.position.y = 0.38;
    g.add(body, flag, l);
    g.position.y = trackY + 0.04;
    return { g, body };
  };
  const c1 = cart('#f97316', 'Xe 1');
  const c2 = cart('#8b5cf6', 'Xe 2');
  tagObject(c1.g, 'cart1', 'Xe 1 (tấm cản quang L = 0,1 m)');
  tagObject(c2.g, 'cart2', 'Xe 2 (tấm cản quang L = 0,1 m)');
  root.add(c1.g, c2.g);
  const G1 = makeGate('#1d4ed8', 'Cổng 1');
  const G2 = makeGate('#0f766e', 'Cổng 2');
  G1.g.position.set(-0.75, trackY + 0.22, 0);
  G2.g.position.set(2.0, 0.1, 0.65);
  tagObject(G1.g, 'gate1', 'Cổng quang điện 1');
  tagObject(G2.g, 'gate', 'Cổng quang điện 2 — kéo vào điểm gắn', true);
  root.add(G1.g, G2.g);
  const target = new THREE.Vector3(0.85, trackY + 0.22, 0);
  const marker = makeSnapMarker();
  marker.position.copy(target).setY(trackY + 0.08);
  root.add(marker);
  const snap: SnapPoint = { id: 'gate-slot', position: target.clone(), accepts: 'gate', marker, filled: false };
  const g2Settle = new SoftPlace(G2.g);
  const mc = makeMc964('Đồng hồ hiện số');
  mc.g.position.set(0.2, 0.15, 0.72);
  tagObject(mc.g, 'timer', 'Đồng hồ đo thời gian hiện số');
  mc.reset.userData.tag = 'reset';
  root.add(mc.g);
  const anim = new Anim();
  let lastNonce = -1;
  let cur: SceneVisualState = {};
  /** Vị trí hai xe theo tiến trình q ∈ [0; 1] */
  const place = (q: number): void => {
    const [x1, x2] = collisionPositions(q, vis.num(cur, 'v1', 0.5), vis.num(cur, 'v2'), vis.num(cur, 'u1'), vis.num(cur, 'u2'));
    c1.g.position.x = x1;
    c2.g.position.x = x2;
  };
  const near = (g: THREE.Group): boolean => Math.abs(c1.g.position.x - g.position.x) < 0.06 || Math.abs(c2.g.position.x - g.position.x) < 0.06;
  return {
    root,
    interactive: [pump, launcher, c1.g, c2.g, G1.g, G2.g, mc.g],
    snapPoints: [snap],
    cameraPosition: new THREE.Vector3(0, 1.4, 3.2),
    cameraTarget: new THREE.Vector3(0, 0.4, 0),
    react(tag) {
      if (tag === 'reset') {
        mc.display.set('0.000');
        mc.press();
      }
    },
    update(v, nonce) {
      cur = v;
      c1.body.scale.set(1, 0.7 + vis.num(v, 'm1', 300) / 500, 1);
      c2.body.scale.set(1, 0.7 + vis.num(v, 'm2', 200) / 500, 1);
      mc.display.set(vis.str(v, 'readout', '0.000'));
      if (nonce !== lastNonce) {
        lastNonce = nonce;
        if (vis.num(v, 'animMs') > 0) anim.start(vis.num(v, 'animMs'));
        else {
          anim.reset();
          place(0);
        }
      } else if (!anim.active && vis.num(v, 'animMs') === 0) place(0);
    },
    tick(dt) {
      mc.tick(dt);
      g2Settle.tick(dt);
      if (anim.active) place(anim.tick(dt));
      setBeam(G1.beam, near(G1.g));
      setBeam(G2.beam, snap.filled && near(G2.g));
      marker.visible = !snap.filled;
    },
    dispose: () => disposeObject(root)
  };
}

/**
 * Băng đệm khí: thanh nhôm định hình mặt chữ V có hàng lỗ thổi khí (kết cấu canvas), hai chân chỉnh thăng bằng,
 * nút chặn cao su hai đầu. Dài len, mặt trên ở y = topY + 0.05.
 */
export function makeAirTrack(len: number, topY: number): THREE.Group {
  const g = new THREE.Group();
  const holes = document.createElement('canvas');
  holes.width = 1024;
  holes.height = 32;
  const ctx = holes.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = '#d7dde3';
  ctx.fillRect(0, 0, 1024, 32);
  ctx.fillStyle = '#3b4652';
  for (let x = 6; x < 1024; x += 12) for (const y of [9, 23]) {
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(holes);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  // Mặt cắt chữ V ngược (hai mặt nghiêng 45°) đùn dọc trục x
  const shape = new THREE.Shape();
  shape.moveTo(-0.1, -0.05);
  shape.lineTo(0.1, -0.05);
  shape.lineTo(0.1, 0.0);
  shape.lineTo(0.0, 0.07);
  shape.lineTo(-0.1, 0.0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false });
  geo.translate(0, 0, -len / 2);
  geo.rotateY(Math.PI / 2);
  const alu = new THREE.MeshStandardMaterial({ color: '#dfe4ea', map: tex, metalness: 0.75, roughness: 0.32 });
  const beam = new THREE.Mesh(geo, alu);
  beam.position.y = topY - 0.02;
  beam.castShadow = true;
  beam.receiveShadow = true;
  g.add(beam);
  // Ống dẫn khí vào đầu băng
  const hose = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-len / 2, topY, 0), new THREE.Vector3(-len / 2 - 0.15, topY - 0.1, 0.2), new THREE.Vector3(-len / 2 + 0.2, 0.1, 0.6)]), 20, 0.02, 8), rubber('#1f2328'));
  noPick(hose);
  g.add(hose);
  for (const x of [-len / 2 + 0.2, len / 2 - 0.2]) {
    const leg = box(0.06, topY - 0.06, 0.06, paintedMetal('#2e3640', 0.55));
    leg.position.set(x, (topY - 0.06) / 2, 0);
    const foot = box(0.3, 0.025, 0.08, paintedMetal('#2e3640', 0.55));
    foot.position.set(x, 0.0125, 0);
    g.add(leg, foot, contactShadow(0.4, 0.16, 0.45));
    g.children[g.children.length - 1].position.x = x;
  }
  for (const x of [-len / 2, len / 2]) {
    const stop = cyl(0.03, 0.03, 0.05, rubber('#b91c1c'), 14);
    stop.rotation.z = Math.PI / 2;
    stop.position.set(x, topY + 0.04, 0);
    g.add(stop);
  }
  return g;
}

/** Xe trượt đệm khí: thân nhôm chữ V úp ôm băng (đùn), tấm chắn quang gắn trên đỉnh do cảnh thêm */
export function makeGlider(color: string): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-0.12, -0.02);
  shape.lineTo(0.0, 0.1);
  shape.lineTo(0.12, -0.02);
  shape.lineTo(0.1, -0.035);
  shape.lineTo(0.0, 0.065);
  shape.lineTo(-0.1, -0.035);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.26, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 });
  geo.translate(0, 0, -0.13);
  geo.rotateY(Math.PI / 2);
  const body = new THREE.Mesh(geo, plastic(color, 0.35));
  body.castShadow = true;
  const top = box(0.26, 0.02, 0.06, metalMat('#c9d1da', 0.3));
  top.position.y = 0.105;
  g.add(body, top);
  return g;
}
