/**
 * core/xr/VrLabSession.ts — Phiên kính VR (WebXR immersive-vr) của Phòng thí nghiệm 3D.
 *
 * Đầu vào: renderer + camera của lõi 3D, các hàm thao tác cảnh dùng chung với chuột (XrHost), cầu nối bảng điều khiển (VrLabBridge).
 * Chức năng:
 *  - "Giàn" người dùng (rig): camera + 2 tay cầm + 2 bàn tay; đặt học sinh đứng trước bàn, mặt bàn cao ~0,9 m (tỉ lệ 1:1 theo mét).
 *  - Tia laser + vòng con trỏ ở mỗi tay; bóp cò (select) = bấm chuột lên dụng cụ (cùng thẻ, cùng bước như trên máy tính).
 *  - Bóp nút cầm (squeeze) / nắm tay = nhấc dụng cụ kéo được (dụng cụ bàn tự do, vật lắp vào điểm gắn, vật trượt theo trục
 *    như mốc A Bài 19, cổng quang điện…) rồi thả → dùng đúng logic gắn/thả của chuột.
 *  - Theo dõi bàn tay: chụm ngón = bóp cò (do trình duyệt phát select), nắm tay = bóp nút cầm; khớp tay vẽ bằng khối cầu.
 *  - Di chuyển: cần gạt trái/phải rẽ 30° (hoặc rẽ mượt), gạt lên để ngắm tia cong, buông để dịch chuyển tức thời quanh bàn;
 *    viền tối giảm say khi rẽ / dịch chuyển (bật tắt được).
 *  - Bảng điều khiển nổi (canvas) cạnh bàn hoặc trên tay trái; nhãn tên dụng cụ đang trỏ và thông báo dạng chữ nổi.
 *  - Rung phản hồi (gamepad.hapticActuators) khi trỏ trúng / bấm.
 */
import * as THREE from 'three';
import type { SceneHandle, SlideSpec } from '../../engines/sceneKit';
import { VrPanel, VrTextSprite } from './vrCanvas';
import type { VrLabBridge } from './labVrBridge';
import type { VrActionId, VrPrefs } from './vrPanelLayout';
import { DEFAULT_BENCH, SCENE_FLOOR_Y, SMOOTH_TURN_RAD_PER_S, SNAP_TURN_RAD, clampTeleport, fistClosed, parabolaFloorHit, rotateAbout, startRigPose, worldScaleFor, type BenchRect } from './xrMath';

/** Những gì phiên VR cần từ lõi 3D (dùng lại đúng logic chọn / gắn / trượt của chuột) */
export interface XrHost {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  getScene(): THREE.Scene | null;
  getHandle(): SceneHandle | null;
  /** Vật có thẻ gần nhất bị tia trúng */
  pick(ray: THREE.Ray): THREE.Object3D | null;
  /** Bấm lên vật (giống nhả chuột không kéo): phản ứng cục bộ + làm bước */
  activate(obj: THREE.Object3D): void;
  /** Kéo vật trượt: giá trị tham số theo tia → báo lên store */
  slide(obj: THREE.Object3D, spec: SlideSpec, ray: THREE.Ray): void;
  /** Thả vật kéo-gắn: gắn vào điểm gắn gần (true) hoặc không có điểm gắn (false) */
  dropOnSnap(obj: THREE.Object3D): boolean;
  /** Vật kéo tự do (bàn tự do) đã được đặt ở chỗ mới */
  freeMoved(obj: THREE.Object3D): void;
  /** Vật kéo-gắn đã gắn rồi thì không nhấc ra nữa */
  isSnapped(obj: THREE.Object3D): boolean;
  onEnd(): void;
}

type GrabKind = 'snap' | 'free' | 'slide';

interface Grab {
  obj: THREE.Object3D;
  kind: GrabKind;
  via: 'select' | 'squeeze';
  /** Vị trí ban đầu (toạ độ cha) để trả về khi thả hụt */
  origin: THREE.Vector3;
  /** Vị trí vật trong hệ toạ độ tia tay cầm (vật "dính" theo tay như cầm que) */
  rel: THREE.Vector3;
  startWorld: THREE.Vector3;
  startDir: THREE.Vector3;
  moved: boolean;
}

interface HandState {
  index: number;
  ray: THREE.Group;
  grip: THREE.Group;
  hand: THREE.Group & { joints?: Partial<Record<string, THREE.Object3D & { jointRadius?: number }>> };
  source: XRInputSource | null;
  laser: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  cursor: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  model: THREE.Group;
  joints: THREE.InstancedMesh;
  hoverObj: THREE.Object3D | null;
  hoverPanel: VrActionId | null;
  press: { obj: THREE.Object3D | null; panel: VrActionId | null } | null;
  grab: Grab | null;
  fist: boolean;
  aiming: boolean;
  turnLatch: boolean;
  teleportHit: THREE.Vector3 | null;
  listeners: Array<[string, (e: { data?: XRInputSource }) => void]>;
}

const HAND_JOINTS = [
  'wrist',
  'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip',
  'index-finger-metacarpal', 'index-finger-phalanx-proximal', 'index-finger-phalanx-intermediate', 'index-finger-phalanx-distal', 'index-finger-tip',
  'middle-finger-metacarpal', 'middle-finger-phalanx-proximal', 'middle-finger-phalanx-intermediate', 'middle-finger-phalanx-distal', 'middle-finger-tip',
  'ring-finger-metacarpal', 'ring-finger-phalanx-proximal', 'ring-finger-phalanx-intermediate', 'ring-finger-phalanx-distal', 'ring-finger-tip',
  'pinky-finger-metacarpal', 'pinky-finger-phalanx-proximal', 'pinky-finger-phalanx-intermediate', 'pinky-finger-phalanx-distal', 'pinky-finger-tip'
] as const;
const FIST_TIPS = ['index-finger-tip', 'middle-finger-tip', 'ring-finger-tip', 'pinky-finger-tip'] as const;

const PREFS_KEY = 'atomix_vr_prefs';
const LASER_MAX = 4;

function loadPrefs(): VrPrefs {
  const d: VrPrefs = { turnMode: 'snap', vignette: true, anchor: 'bench' };
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<VrPrefs>;
    return {
      turnMode: raw.turnMode === 'smooth' ? 'smooth' : 'snap',
      vignette: raw.vignette !== false,
      anchor: raw.anchor === 'hand' ? 'hand' : 'bench'
    };
  } catch {
    return d;
  }
}

/** Kết cấu viền tối: giữa trong suốt, mép đen (giảm say khi chuyển động nhân tạo) */
function vignetteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  const g = ctx.createRadialGradient(128, 128, 40, 128, 128, 128);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.55, 'rgba(0,0,0,0)');
  g.addColorStop(0.85, 'rgba(0,0,0,0.92)');
  g.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

/** Tay cầm vẽ bằng hình khối (không tải mô hình từ mạng → chạy offline) */
function makeControllerModel(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.11, 12), new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5 }));
  body.rotation.x = Math.PI / 2 - 0.45;
  body.position.set(0, -0.015, 0.045);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.006, 8, 24), new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.4 }));
  ring.rotation.x = Math.PI / 2 - 0.3;
  ring.position.set(0, 0.01, -0.02);
  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.02, 0.014), new THREE.MeshStandardMaterial({ color: '#94a3b8' }));
  trigger.position.set(0, -0.022, -0.005);
  g.add(body, ring, trigger);
  return g;
}

export class VrLabSession {
  readonly rig = new THREE.Group();
  private readonly hands: HandState[] = [];
  private readonly panel = new VrPanel();
  private readonly hoverLabel = new VrTextSprite(0.06);
  private readonly toastLabel = new VrTextSprite(0.07);
  private readonly vignette: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly arc: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private readonly marker: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly world: THREE.Group = new THREE.Group();
  private readonly raycaster = new THREE.Raycaster();
  private prefs: VrPrefs = loadPrefs();
  private bench: BenchRect = DEFAULT_BENCH;
  private worldScale = worldScaleFor();
  /** Hệ "local" (gốc ở mắt, không có sàn): chiều cao mắt giả định (m) để nâng giàn cho đúng độ cao */
  private eyeOffset = 0;
  private noteTag: string | null = null;
  private toastId = -1;
  private toastUntil = 0;
  private panelTimer = 0;
  private vignetteBoost = 0;
  private smoothTurning = false;
  private session: XRSession | null = null;

  constructor(private readonly host: XrHost, private readonly bridge: VrLabBridge) {
    this.rig.name = 'vr-rig';
    this.world.name = 'vr-world';
    const vm = new THREE.MeshBasicMaterial({ map: vignetteTexture(), transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false });
    this.vignette = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), vm);
    this.vignette.position.z = -0.3;
    this.vignette.renderOrder = 999;
    this.vignette.visible = false;
    this.arc = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.9 }));
    this.arc.frustumCulled = false;
    this.arc.visible = false;
    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.24, 32), new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
    this.marker.rotation.x = -Math.PI / 2;
    this.marker.visible = false;
    this.world.add(this.arc, this.marker, this.hoverLabel.sprite, this.toastLabel.sprite);
    for (let i = 0; i < 2; i++) this.hands.push(this.makeHand(i));
  }

  /* ----------------------------- Vòng đời ----------------------------- */
  /** Gắn giàn vào cảnh, đặt camera vào giàn. eyeOffset > 0 khi kính chỉ có hệ "local" (gốc ở mắt). */
  start(session: XRSession, eyeOffset: number): void {
    this.session = session;
    this.eyeOffset = eyeOffset;
    this.host.camera.add(this.vignette);
    this.rig.add(this.host.camera);
    this.attachToScene();
    this.placeStart();
    this.placePanel();
  }

  /** Đổi bài trong lúc đang ở VR → chuyển giàn sang cảnh mới và đặt lại chỗ đứng */
  onSceneChanged(keepPlace: boolean): void {
    for (const h of this.hands) this.endGrab(h, false);
    this.attachToScene();
    if (!keepPlace) this.placeStart();
  }

  private attachToScene(): void {
    const scene = this.host.getScene();
    if (!scene) return;
    scene.add(this.rig, this.world);
    this.bench = this.measureBench();
  }

  /** Kích thước mặt bàn của cảnh hiện tại (vật userData.isBenchTop), toạ độ cảnh */
  private measureBench(): BenchRect {
    const root = this.host.getHandle()?.root;
    if (!root) return DEFAULT_BENCH;
    const box = new THREE.Box3();
    root.updateWorldMatrix(true, true);
    root.traverse((o) => {
      if (o.userData.isBenchTop) box.expandByObject(o);
    });
    if (box.isEmpty()) return DEFAULT_BENCH;
    return { minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z };
  }

  /** Về chỗ đứng chuẩn: trước mép bàn, nhìn vào dụng cụ chính */
  placeStart(): void {
    const target = this.host.getHandle()?.cameraTarget;
    const pose = startRigPose(this.bench, target?.x ?? 0, this.worldScale);
    this.rig.position.set(pose.x, pose.y + this.eyeOffset * pose.scale, pose.z);
    this.rig.rotation.set(0, pose.yaw, 0);
    this.rig.scale.setScalar(pose.scale);
    this.rig.updateMatrixWorld(true);
    this.vignetteBoost = 0.35;
  }

  /** Bảng điều khiển: cạnh bàn bên trái (theo giàn) hoặc trên tay trái */
  private placePanel(): void {
    const m = this.panel.mesh;
    m.removeFromParent();
    const left = this.hands.find((h) => h.source?.handedness === 'left');
    if (this.prefs.anchor === 'hand' && left) {
      left.grip.add(m);
      m.position.set(0, 0.06, -0.2);
      m.rotation.set(-Math.PI / 3.2, 0, 0);
      m.scale.setScalar(0.6);
      return;
    }
    this.rig.add(m);
    // Bên trái phía trước, quay mặt về phía người đứng, hơi ngả ra sau như giá đọc
    m.position.set(-0.62, 1.1 - this.eyeOffset, -0.42);
    m.rotation.set(-0.15, Math.atan2(0.62, 0.42), 0, 'YXZ');
    m.scale.setScalar(1);
  }

  /** Thoát VR (nút "Thoát VR" hoặc phím hệ thống) */
  exit(): void {
    const s = this.session;
    if (s) void s.end().catch(() => undefined);
  }

  dispose(): void {
    for (const h of this.hands) {
      this.endGrab(h, false);
      for (const [type, fn] of h.listeners) (h.ray as unknown as THREE.EventDispatcher<Record<string, { data?: XRInputSource }>>).removeEventListener(type, fn);
      h.ray.remove(h.laser, h.cursor);
      h.grip.remove(h.model);
      h.hand.remove(h.joints);
      h.laser.geometry.dispose();
      h.laser.material.dispose();
      h.cursor.geometry.dispose();
      h.cursor.material.dispose();
      h.joints.geometry.dispose();
      (h.joints.material as THREE.Material).dispose();
      h.model.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      this.rig.remove(h.ray, h.grip, h.hand);
    }
    this.host.camera.remove(this.vignette);
    this.rig.remove(this.host.camera);
    this.rig.removeFromParent();
    this.world.removeFromParent();
    this.panel.mesh.removeFromParent();
    this.panel.dispose();
    this.hoverLabel.dispose();
    this.toastLabel.dispose();
    this.vignette.geometry.dispose();
    this.vignette.material.map?.dispose();
    this.vignette.material.dispose();
    this.arc.geometry.dispose();
    this.arc.material.dispose();
    this.marker.geometry.dispose();
    this.marker.material.dispose();
    this.bridge.dispose();
    this.session = null;
  }

  /* ---------------------------- Tay cầm / tay ---------------------------- */
  private makeHand(index: number): HandState {
    const xr = this.host.renderer.xr;
    const ray = xr.getController(index);
    const grip = xr.getControllerGrip(index);
    const hand = xr.getHand(index);
    const lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
    const laser = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: '#e2e8f0', transparent: true, opacity: 0.8 }));
    laser.scale.z = LASER_MAX;
    laser.frustumCulled = false;
    const cursor = new THREE.Mesh(new THREE.RingGeometry(0.012, 0.02, 24), new THREE.MeshBasicMaterial({ color: '#f8fafc', transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }));
    cursor.renderOrder = 30;
    cursor.visible = false;
    ray.add(laser, cursor);
    const model = makeControllerModel();
    grip.add(model);
    const joints = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: '#fcd9b8', roughness: 0.6 }), HAND_JOINTS.length);
    joints.frustumCulled = false;
    joints.count = 0;
    hand.add(joints);
    this.rig.add(ray, grip, hand);
    const st: HandState = {
      index,
      ray,
      grip,
      hand: hand as HandState['hand'],
      source: null,
      laser,
      cursor,
      model,
      joints,
      hoverObj: null,
      hoverPanel: null,
      press: null,
      grab: null,
      fist: false,
      aiming: false,
      turnLatch: false,
      teleportHit: null,
      listeners: []
    };
    const on = (type: string, fn: (e: { data?: XRInputSource }) => void): void => {
      (ray as unknown as THREE.EventDispatcher<Record<string, { data?: XRInputSource }>>).addEventListener(type, fn);
      st.listeners.push([type, fn]);
    };
    on('connected', (e) => {
      st.source = e.data ?? null;
      const isHand = !!st.source?.hand;
      model.visible = !isHand;
      if (this.prefs.anchor === 'hand') this.placePanel();
    });
    on('disconnected', () => {
      this.endGrab(st, false);
      st.source = null;
      st.press = null;
      cursor.visible = false;
      if (this.panel.mesh.parent === grip) this.placePanel();
    });
    on('selectstart', () => this.onSelectStart(st));
    on('selectend', () => this.onSelectEnd(st));
    on('squeezestart', () => {
      // Bàn tay: dùng cử chỉ nắm tay tự nhận (tránh trùng với squeeze của trình duyệt)
      if (!st.source?.hand) this.beginGrab(st, 'squeeze');
    });
    on('squeezeend', () => {
      if (!st.source?.hand && st.grab?.via === 'squeeze') this.endGrab(st, true);
    });
    return st;
  }

  /** Rung nhẹ tay cầm (nếu có bộ rung) */
  private pulse(h: HandState, intensity: number, ms: number): void {
    const gp = h.source?.gamepad as (Gamepad & { hapticActuators?: ReadonlyArray<{ pulse?: (v: number, d: number) => Promise<boolean> }> }) | undefined;
    const act = gp?.hapticActuators?.[0];
    if (act && typeof act.pulse === 'function') void act.pulse(intensity, ms).catch(() => false);
  }

  private rayOf(h: HandState): THREE.Ray {
    h.ray.updateWorldMatrix(true, false);
    const origin = new THREE.Vector3().setFromMatrixPosition(h.ray.matrixWorld);
    const dir = new THREE.Vector3(0, 0, -1).transformDirection(h.ray.matrixWorld);
    return new THREE.Ray(origin, dir);
  }

  /** Tia trúng bảng điều khiển? → nút + khoảng cách */
  private panelHit(ray: THREE.Ray): { action: VrActionId | null; dist: number; point: THREE.Vector3 } | null {
    const m = this.panel.mesh;
    if (!m.parent) return null;
    this.raycaster.ray.copy(ray);
    this.raycaster.camera = this.host.camera;
    const hit = this.raycaster.intersectObject(m, false)[0];
    if (!hit || !hit.uv) return null;
    return { action: this.panel.actionAt(hit.uv), dist: hit.distance, point: hit.point };
  }

  private grabKind(obj: THREE.Object3D): GrabKind | null {
    if (obj.userData.slide) return 'slide';
    if (obj.userData.freeDrag) return 'free';
    if (obj.userData.draggable && !this.host.isSnapped(obj)) return 'snap';
    return null;
  }

  private onSelectStart(h: HandState): void {
    if (h.aiming) return;
    const ray = this.rayOf(h);
    const ph = this.panelHit(ray);
    const obj = this.host.pick(ray);
    if (ph && (!obj || ph.dist <= ray.origin.distanceTo(obj.getWorldPosition(new THREE.Vector3())))) {
      h.press = { obj: null, panel: ph.action };
      return;
    }
    if (obj && this.grabKind(obj)) {
      this.beginGrab(h, 'select', obj);
      return;
    }
    h.press = { obj, panel: null };
  }

  private onSelectEnd(h: HandState): void {
    if (h.grab?.via === 'select') {
      this.endGrab(h, true);
      return;
    }
    const p = h.press;
    h.press = null;
    if (!p) return;
    if (p.panel) {
      const now = this.panelHit(this.rayOf(h));
      if (now?.action === p.panel) this.runPanel(h, p.panel);
      return;
    }
    if (p.obj) {
      const now = this.host.pick(this.rayOf(h));
      if (now === p.obj) {
        this.pulse(h, 0.5, 40);
        this.noteTag = String(p.obj.userData.tag);
        this.host.activate(p.obj);
      }
    }
  }

  private runPanel(h: HandState, id: VrActionId): void {
    this.pulse(h, 0.4, 30);
    this.panel.pressed(id);
    switch (id) {
      case 'exit':
        this.exit();
        return;
      case 'turn':
        this.prefs = { ...this.prefs, turnMode: this.prefs.turnMode === 'snap' ? 'smooth' : 'snap' };
        break;
      case 'vignette':
        this.prefs = { ...this.prefs, vignette: !this.prefs.vignette };
        break;
      case 'anchor':
        this.prefs = { ...this.prefs, anchor: this.prefs.anchor === 'bench' ? 'hand' : 'bench' };
        this.placePanel();
        break;
      case 'recenter':
        this.placeStart();
        return;
      default:
        this.bridge.run(id);
        return;
    }
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(this.prefs));
    } catch {
      /* bộ nhớ đầy / chế độ riêng tư: tuỳ chọn chỉ giữ trong phiên */
    }
  }

  private beginGrab(h: HandState, via: Grab['via'], target?: THREE.Object3D): void {
    if (h.grab) return;
    const ray = this.rayOf(h);
    const obj = target ?? this.host.pick(ray);
    if (!obj) return;
    const kind = this.grabKind(obj);
    if (!kind) return;
    // Hai tay không cầm cùng một vật
    if (this.hands.some((o) => o !== h && o.grab?.obj === obj)) return;
    const wp = obj.getWorldPosition(new THREE.Vector3());
    const rel = h.ray.worldToLocal(wp.clone());
    h.grab = { obj, kind, via, origin: obj.position.clone(), rel, startWorld: wp, startDir: ray.direction.clone(), moved: false };
    if (kind === 'free') obj.userData.dragging = true;
    this.pulse(h, 0.6, 50);
  }

  /** Thả vật. commit = false: huỷ (đổi cảnh / mất tay cầm) → không báo lên store */
  private endGrab(h: HandState, commit: boolean): void {
    const g = h.grab;
    if (!g) return;
    h.grab = null;
    if (g.kind === 'free') g.obj.userData.dragging = false;
    if (!commit) {
      if (g.kind === 'snap') g.obj.position.copy(g.origin);
      return;
    }
    this.pulse(h, 0.35, 35);
    this.noteTag = String(g.obj.userData.tag);
    if (g.kind === 'slide') {
      if (!g.moved) this.host.activate(g.obj);
      return;
    }
    if (g.kind === 'free') {
      if (g.moved) this.host.freeMoved(g.obj);
      else this.host.activate(g.obj);
      return;
    }
    if (this.host.dropOnSnap(g.obj)) return;
    g.obj.position.copy(g.origin);
    if (!g.moved) this.host.activate(g.obj);
  }

  /** Cập nhật vật đang cầm theo tay */
  private moveGrab(h: HandState, g: Grab, stickY: number, dt: number): void {
    const ray = this.rayOf(h);
    if (g.kind === 'slide') {
      // Chưa xoay tay đủ (≈1,5°) → vẫn có thể chỉ là một cú bấm
      if (!g.moved && ray.direction.angleTo(g.startDir) < 0.025) return;
      g.moved = true;
      this.host.slide(g.obj, g.obj.userData.slide as SlideSpec, ray);
      return;
    }
    // Gạt cần lên/xuống khi đang cầm: đẩy vật ra xa / kéo lại gần dọc tia
    if (Math.abs(stickY) > 0.2) {
      const len = g.rel.length();
      const next = Math.min(6, Math.max(0.08, len * (1 - stickY * dt * 1.5)));
      g.rel.multiplyScalar(next / Math.max(1e-6, len));
    }
    const world = h.ray.localToWorld(g.rel.clone());
    if (!g.moved && world.distanceTo(g.startWorld) < 0.025) return;
    g.moved = true;
    const parent = g.obj.parent;
    const local = parent ? parent.worldToLocal(world.clone()) : world;
    const pos = g.obj.position;
    if (g.kind === 'snap') {
      pos.set(local.x, Math.max(g.origin.y, local.y), local.z);
      return;
    }
    const b = (g.obj.userData.bounds ?? { minX: -2, maxX: 2, minY: 0, maxY: 1, minZ: -0.95, maxZ: 0.95 }) as Record<string, number>;
    pos.set(Math.min(b.maxX, Math.max(b.minX, local.x)), Math.min(b.maxY, Math.max(b.minY, local.y)), Math.min(b.maxZ, Math.max(b.minZ, local.z)));
  }

  /* ------------------------------ Mỗi khung ------------------------------ */
  update(dt: number): void {
    this.rig.updateMatrixWorld(true);
    const visible = !this.session || this.session.visibilityState === 'visible';
    let labelHand: HandState | null = null;
    this.smoothTurning = false;
    for (const h of this.hands) {
      this.updateHandJoints(h);
      if (!h.source || !visible) {
        h.cursor.visible = false;
        h.laser.visible = !!h.source;
        continue;
      }
      h.laser.visible = true;
      const axes = this.stick(h);
      this.locomotion(h, axes, dt);
      if (h.grab) {
        this.moveGrab(h, h.grab, axes.y, dt);
        this.drawLaser(h, h.grab.rel.length() * (this.rig.scale.x || 1), '#facc15');
        continue;
      }
      if (h.aiming) {
        h.cursor.visible = false;
        h.laser.visible = false;
        continue;
      }
      const ray = this.rayOf(h);
      const ph = this.panelHit(ray);
      const obj = this.host.pick(ray);
      let objDist = Infinity;
      let objPoint: THREE.Vector3 | null = null;
      if (obj) {
        this.raycaster.ray.copy(ray);
        const hit = this.raycaster.intersectObject(obj, true)[0];
        objDist = hit?.distance ?? ray.origin.distanceTo(obj.getWorldPosition(new THREE.Vector3()));
        objPoint = hit?.point ?? null;
      }
      const onPanel = !!ph && ph.dist <= objDist;
      const newPanel = onPanel && ph ? ph.action : null;
      const newObj = onPanel ? null : obj;
      if ((newObj && newObj !== h.hoverObj) || (newPanel && newPanel !== h.hoverPanel)) this.pulse(h, 0.12, 15);
      h.hoverObj = newObj;
      h.hoverPanel = newPanel;
      if (newObj) {
        const tag = String(newObj.userData.tag);
        this.noteTag = tag;
        if (!labelHand || h.source.handedness === 'right') labelHand = h;
      }
      const dist = onPanel && ph ? ph.dist : newObj ? objDist : LASER_MAX * this.rig.scale.x;
      const point = onPanel && ph ? ph.point : objPoint;
      this.drawLaser(h, dist, onPanel ? '#38bdf8' : newObj ? '#4ade80' : '#e2e8f0', point);
    }
    const hp = this.hands.map((h) => h.hoverPanel).find((x) => x !== null) ?? null;
    this.panel.setHover(hp);
    this.updateHoverLabel(labelHand);
    this.updateToast(dt);
    this.updateVignette(dt);
    this.panelTimer -= dt;
    if (this.panelTimer <= 0) {
      this.panelTimer = 0.15;
      this.panel.update(this.bridge.getState(this.prefs, this.noteTag));
    }
  }

  /** Cần gạt (thumbstick) — chuẩn xr-standard: trục 2, 3; tay cầm cũ chỉ có trục 0, 1 */
  private stick(h: HandState): { x: number; y: number } {
    const a = h.source?.gamepad?.axes;
    if (!a || a.length < 2) return { x: 0, y: 0 };
    const x = a.length >= 4 ? a[2] : a[0];
    const y = a.length >= 4 ? a[3] : a[1];
    return { x: Math.abs(x) > 0.12 ? x : 0, y: Math.abs(y) > 0.12 ? y : 0 };
  }

  private headWorld(): THREE.Vector3 {
    return new THREE.Vector3().setFromMatrixPosition(this.host.camera.matrixWorld);
  }

  private turn(angle: number): void {
    const head = this.headWorld();
    const p = rotateAbout(this.rig.position.x, this.rig.position.z, head.x, head.z, angle);
    this.rig.position.x = p.x;
    this.rig.position.z = p.z;
    this.rig.rotation.y += angle;
    this.rig.updateMatrixWorld(true);
  }

  private locomotion(h: HandState, axes: { x: number; y: number }, dt: number): void {
    if (h.grab) return;
    // Rẽ
    if (this.prefs.turnMode === 'snap') {
      if (!h.turnLatch && Math.abs(axes.x) > 0.7) {
        h.turnLatch = true;
        this.turn(axes.x > 0 ? -SNAP_TURN_RAD : SNAP_TURN_RAD);
        this.vignetteBoost = 0.2;
      } else if (Math.abs(axes.x) < 0.3) h.turnLatch = false;
    } else if (Math.abs(axes.x) > 0.2) {
      this.turn(-axes.x * SMOOTH_TURN_RAD_PER_S * dt);
      this.smoothTurning = true;
    }
    // Ngắm & dịch chuyển: gạt lên (y < −0,6) để ngắm, buông để đi
    const others = this.hands.some((o) => o !== h && o.aiming);
    if (!h.aiming && axes.y < -0.6 && !others && Math.abs(axes.x) < 0.5) h.aiming = true;
    if (h.aiming) {
      const ray = this.rayOf(h);
      const res = parabolaFloorHit([ray.origin.x, ray.origin.y, ray.origin.z], [ray.direction.x, ray.direction.y, ray.direction.z], SCENE_FLOOR_Y, 5 * this.rig.scale.x);
      const pts = res.points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
      this.arc.geometry.setFromPoints(pts);
      this.arc.visible = true;
      if (res.hit) {
        const c = clampTeleport(res.hit[0], res.hit[2], this.bench);
        h.teleportHit = new THREE.Vector3(c.x, SCENE_FLOOR_Y + 0.005, c.z);
        this.marker.position.copy(h.teleportHit);
        this.marker.visible = true;
        this.arc.material.color.set('#22d3ee');
      } else {
        h.teleportHit = null;
        this.marker.visible = false;
        this.arc.material.color.set('#f87171');
      }
      if (axes.y > -0.3) {
        h.aiming = false;
        this.arc.visible = false;
        this.marker.visible = false;
        if (h.teleportHit) {
          const head = this.headWorld();
          this.rig.position.x += h.teleportHit.x - head.x;
          this.rig.position.z += h.teleportHit.z - head.z;
          this.rig.updateMatrixWorld(true);
          this.vignetteBoost = 0.3;
          this.pulse(h, 0.3, 30);
        }
        h.teleportHit = null;
      }
    }
  }

  private drawLaser(h: HandState, dist: number, color: string, point?: THREE.Vector3 | null): void {
    // Độ dài trong hệ toạ độ tia (đã nhân tỉ lệ giàn)
    const s = this.rig.scale.x || 1;
    h.laser.scale.z = Math.max(0.02, dist / s);
    h.laser.material.color.set(color);
    if (point) {
      h.cursor.visible = true;
      h.cursor.position.set(0, 0, -dist / s + 0.002);
      h.cursor.material.color.set(color);
    } else h.cursor.visible = false;
  }

  /** Khớp bàn tay (khối cầu) + nhận cử chỉ nắm tay = cầm */
  private updateHandJoints(h: HandState): void {
    const joints = h.hand.joints;
    if (!h.source?.hand || !joints) {
      h.joints.count = 0;
      return;
    }
    const m = new THREE.Matrix4();
    const sc = new THREE.Vector3();
    let n = 0;
    for (const name of HAND_JOINTS) {
      const j = joints[name];
      if (!j || !j.visible) continue;
      const r = j.jointRadius ?? 0.008;
      sc.setScalar(r);
      m.compose(j.position, j.quaternion, sc);
      h.joints.setMatrixAt(n++, m);
    }
    h.joints.count = n;
    h.joints.instanceMatrix.needsUpdate = true;
    const wrist = joints.wrist;
    if (!wrist || !wrist.visible) return;
    const d = FIST_TIPS.map((k) => {
      const j = joints[k];
      return j && j.visible ? j.position.distanceTo(wrist.position) : NaN;
    });
    const closed = fistClosed(d, h.fist);
    if (closed && !h.fist) this.beginGrab(h, 'squeeze');
    if (!closed && h.fist && h.grab?.via === 'squeeze') this.endGrab(h, true);
    h.fist = closed;
  }

  private updateHoverLabel(h: HandState | null): void {
    const spr = this.hoverLabel;
    const obj = h?.hoverObj;
    if (!obj) {
      spr.sprite.visible = false;
      return;
    }
    const raw = String(obj.userData.label ?? obj.userData.tag ?? '');
    // Nhãn bàn tự do có hướng dẫn chuột ("bấm giữ & kéo… Shift") → chỉ giữ tên dụng cụ
    const name = raw.split(' — ')[0];
    if (!name) {
      spr.sprite.visible = false;
      return;
    }
    spr.set(name);
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3());
    spr.sprite.position.set(c.x, box.max.y + 0.09, c.z);
    spr.sprite.visible = true;
  }

  private updateToast(dt: number): void {
    const t = this.bridge.latestToast();
    const spr = this.toastLabel.sprite;
    if (t && t.id !== this.toastId) {
      this.toastId = t.id;
      this.toastUntil = performance.now() + 3500;
      this.toastLabel.set(t.text, t.kind === 'success' ? '#4ade80' : t.kind === 'warning' ? '#facc15' : t.kind === 'error' ? '#f87171' : '#38bdf8');
      const target = this.toastTarget();
      spr.position.copy(target);
    }
    spr.visible = performance.now() < this.toastUntil;
    if (spr.visible) spr.position.lerp(this.toastTarget(), Math.min(1, dt * 4));
  }

  /** Thông báo nổi: trước mặt ~1,1 m, thấp hơn mắt một chút, đi theo đầu chậm rãi */
  private toastTarget(): THREE.Vector3 {
    const head = this.headWorld();
    const fwd = new THREE.Vector3(0, 0, -1).transformDirection(this.host.camera.matrixWorld).setY(0);
    if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
    fwd.normalize().multiplyScalar(1.1 * this.rig.scale.x);
    return head.add(fwd).add(new THREE.Vector3(0, -0.28 * this.rig.scale.x, 0));
  }

  private updateVignette(dt: number): void {
    this.vignetteBoost = Math.max(0, this.vignetteBoost - dt);
    const want = this.prefs.vignette && (this.smoothTurning || this.vignetteBoost > 0) ? 1 : 0;
    const m = this.vignette.material;
    m.opacity += (want - m.opacity) * Math.min(1, dt * 12);
    this.vignette.visible = m.opacity > 0.02;
  }
}
