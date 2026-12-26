/**
 * core/ThreeEngineCore.ts — Lõi đồ họa Three.js thuần (không dùng react-three-fiber để giữ gói nhẹ).
 *
 * Trách nhiệm:
 *  - WebGLRenderer, PerspectiveCamera, OrbitControls (xoay/zoom bằng chuột & cảm ứng), ánh sáng.
 *  - Raycaster: chạm để thao tác (userData.tag), kéo thả vật (userData.draggable) vào SnapPoint.
 *  - Làm nổi bật dụng cụ của bước hiện tại (phát sáng nhịp nhàng).
 *  - Split-Screen: vẽ 2 cảnh cạnh nhau bằng scissor test (so sánh 2 thí nghiệm 3D).
 *  - Mức chất lượng 0 | 1 | 2 (Thấp / Trung bình / Cao — core/deviceTier.ts): trần pixelRatio 1 / 1,5 / 2, bóng đổ từ mức Trung bình (core/realism.ts),
 *    khử răng cưa & phản chiếu môi trường quyết định lúc tạo ngữ cảnh WebGL (từ mức khởi đầu, không tạo lại ngữ cảnh khi đổi mức).
 *  - Auto-Adaptive FPS: đo FPS mỗi giây, tự hạ/tăng mức (không vượt trần opts.quality = mức tự dò theo máy / mức chọn tay);
 *    đã ở mức Thấp mà vẫn giật → hạ khẩn cấp độ phân giải vẽ xuống 0,75.
 *  - Nhịp khung (core/framePacer.ts): đứng yên ~30 khung/giây, thao tác / hoạt cảnh đủ nhịp, bị hộp thoại che thì không vẽ
 *    nhưng mô phỏng vẫn chạy; trong kính VR luôn đủ nhịp.
 *  - dispose(): giải phóng triệt để GPU (geometry, material, texture, context) khi đổi bài / rời trang.
 *  - Kính VR (WebXR immersive-vr, core/xr/): vòng lặp renderer.setAnimationLoop (chạy được cả trong kính), enterVR() mở phiên
 *    "local-floor"; trong kính tắt chia đôi màn hình, OrbitControls và Auto-FPS; thoát kính → khôi phục camera, điều khiển, độ phân giải.
 *    Tay cầm dùng lại đúng logic chọn / gắn / trượt / kéo tự do của chuột (pickRay, activateObject, findSnap…).
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { PerfStats } from '../types/lab';
import { AutoQuality, type QualityAction, type QualityState } from './autoQuality';
import { FramePacer } from './framePacer';
import { sceneMotionCount } from './sceneMotion';
import { EMERGENCY_PIXEL_RATIO, isMobileOrTouchDevice, pixelRatioFor } from './deviceTier';
import type { SceneHandle, SlideSpec, SnapPoint } from '../engines/sceneKit';
import { VrLabSession } from './xr/VrLabSession';
import type { VrLabBridge } from './xr/labVrBridge';
import { useXrStore } from './xr/xrSupport';
// Lớp chân thực (core/realism.ts): môi trường, chất lỏng truyền sáng, phòng theo mức, hậu kì nạp lười
import { applyRealism, disposeRealism, renderRealism } from './realism';

export interface EngineCallbacks {
  onInteract(tag: string, label: string): void;
  onSnap(snapId: string, tag: string): void;
  /** Vật trượt theo trục (cổng quang điện…) → giá trị tham số mới */
  onSlide(param: string, value: number): void;
  /** Kéo tự do (userData.freeDrag) xong → vị trí mới (toạ độ cảnh) */
  onFreeMove?(tag: string, x: number, y: number, z: number): void;
  onHover(label: string | null): void;
  onPerf(stats: PerfStats): void;
  onQualityChange(level: number): void;
  onContextLost(): void;
  /** Đã ở mức sàn mà FPS vẫn thấp */
  onTooSlow?(): void;
  /** Cảnh 3D đang bị hộp thoại / màn hình khác che hết → không vẽ, chỉ chạy mô phỏng */
  isCovered?(): boolean;
}

export interface EngineOptions {
  /** Trần chất lượng 0 | 1 | 2: Auto-FPS chỉ tăng lại tới mức này */
  quality: number;
  /** Mức lúc khởi tạo (mặc định = quality), ví dụ 0 sau khi mất ngữ cảnh WebGL */
  startQuality?: number;
  autoAdaptive: boolean;
  /** Mức thấp nhất mà Auto-FPS được tự hạ tới (mặc định 0) */
  floor?: number;
  minFps: number;
  highContrast: boolean;
  /** Giao diện sáng: nền cảnh 3D màu nhạt */
  light?: boolean;
  /** Hiện vệt chuyển động (đối tượng có userData.isTrail) */
  showTrail?: boolean;
}

interface View {
  scene: THREE.Scene;
  handle: SceneHandle;
  lights: THREE.DirectionalLight;
}

/** Mật độ điểm ảnh hiện tại của màn hình (đổi khi kéo cửa sổ sang màn hình khác) */
function screenDpr(): number {
  return typeof window !== 'undefined' && typeof window.devicePixelRatio === 'number' && window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;
}

export class ThreeEngineCore {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  private main: View | null = null;
  private compare: View | null = null;
  /** Phiên kính VR đang chạy (null = màn hình phẳng) */
  private vr: VrLabSession | null = null;
  /** Góc nhìn trước khi vào kính → khôi phục khi thoát */
  private preVr: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;
  private clock = new THREE.Clock();
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private resizeObs: ResizeObserver;
  private orientationTimer: ReturnType<typeof setTimeout> | null = null;
  private orientationRaf = 0;
  private highlightTag: string | null = null;
  /** Vật liệu đang nhấp nháy gợi ý → màu phát sáng gốc (hex) để khôi phục khi thôi gợi ý */
  private highlighted = new Map<THREE.MeshStandardMaterial, number>();
  private debug = false;
  private axes: THREE.AxesHelper | null = null;
  private quality: number;
  /** Bản đồ môi trường (phản chiếu) dùng chung cho mọi cảnh — tạo 1 lần */
  private envMap: THREE.Texture | null = null;
  private frames = 0;
  private fpsTimer = 0;
  /** Bộ quyết định tăng / hạ mức theo FPS (core/autoQuality.ts) */
  private auto = new AutoQuality();
  private pacer = new FramePacer();
  /** Khung trước có đủ nhịp không: khung đầu sau lúc giảm nhịp dài bất thường nên không tính vào FPS */
  private wasFull = false;
  /** Đang ở chế độ khẩn cấp (mức Thấp + độ phân giải 0,75) */
  private emergency = false;
  private disposed = false;
  private camTween: { from: THREE.Vector3; to: THREE.Vector3; tFrom: THREE.Vector3; tTo: THREE.Vector3; t: number } | null = null;

  /** Hoạt cảnh camera tạm dừng trong lúc học sinh đang chạm; vị trí camera lúc bắt đầu chạm */
  private heldTween: { tween: NonNullable<ThreeEngineCore['camTween']>; pos: THREE.Vector3; target: THREE.Vector3 } | null = null;

  // Trạng thái kéo thả
  private drag: { obj: THREE.Object3D; plane: THREE.Plane; origin: THREE.Vector3; offset: THREE.Vector3 } | null = null;
  private down: { x: number; y: number; t: number; hit: THREE.Object3D | null } | null = null;
  private hovered: THREE.Object3D | null = null;
  private slide: { obj: THREE.Object3D; spec: SlideSpec; moved: boolean } | null = null;
  /** Kéo tự do: mặt phẳng ngang (X-Z) hoặc giữ Shift để nâng/hạ (Y); camera tạm khóa xoay trong lúc kéo */
  private free: { obj: THREE.Object3D; mode: 'xz' | 'y'; prev: THREE.Vector3 | null; moved: boolean } | null = null;
  private paused = false;
  private pendingStep = 0;

  constructor(
    private readonly container: HTMLElement,
    private readonly cb: EngineCallbacks,
    private opts: EngineOptions
  ) {
    this.quality = Math.max(0, Math.min(2, Math.round(opts.startQuality ?? opts.quality)));
    // Khử răng cưa chỉ chọn được lúc tạo ngữ cảnh: mức Thấp tắt hẳn để tiết kiệm GPU
    this.renderer = new THREE.WebGLRenderer({
      antialias: this.quality >= 1,
      powerPreference: this.quality === 0 ? 'low-power' : 'high-performance',
      alpha: false,
      preserveDrawingBuffer: false
    });
    this.renderer.setPixelRatio(pixelRatioFor(this.quality, screenDpr(), isMobileOrTouchDevice()));
    this.renderer.shadowMap.enabled = this.quality >= 2;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Tone mapping ACES: vùng sáng không bị cháy, kim loại / nhựa trông thật hơn
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    if (this.quality >= 1) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const room = new RoomEnvironment();
      this.envMap = pmrem.fromScene(room, 0.04).texture;
      room.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      pmrem.dispose();
    }
    this.renderer.setClearColor(this.bg());
    // WebXR: bật sẵn (không ảnh hưởng màn hình phẳng khi chưa vào kính)
    this.renderer.xr.enabled = true;
    this.renderer.xr.addEventListener('sessionend', this.onXrEnd);
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.setAttribute('aria-label', 'Không gian thí nghiệm 3D');
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.05, 60);
    this.camera.position.set(0, 1.6, 3);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.6;
    this.controls.maxDistance = 7;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.addEventListener('start', this.onControlStart);
    this.controls.addEventListener('end', this.onControlEnd);
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointermove', this.onPointerMove);
    el.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('pointercancel', this.onPointerUp);
    el.addEventListener('webglcontextlost', this.onContextLost, false);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(container);
    window.addEventListener('orientationchange', this.onOrientationChange);
    window.visualViewport?.addEventListener('resize', this.onOrientationChange);
    this.resize();
    this.renderer.setAnimationLoop(this.loop);
  }

  private onOrientationChange = (): void => {
    cancelAnimationFrame(this.orientationRaf);
    this.orientationRaf = requestAnimationFrame(() => this.resize());
    if (this.orientationTimer) clearTimeout(this.orientationTimer);
    this.orientationTimer = setTimeout(() => this.resize(), 180);
  };

  /** Học sinh chạm / lăn chuột khi camera đang tự lướt → nhường ngay, không kéo camera lại */
  private onControlStart = (): void => {
    if (!this.camTween) return;
    this.heldTween = { tween: this.camTween, pos: this.camera.position.clone(), target: this.controls.target.clone() };
    this.camTween = null;
  };

  /** Thả tay: đã xoay / phóng thì giữ góc của học sinh; chỉ chạm (chọn dụng cụ) thì lướt tiếp */
  private onControlEnd = (): void => {
    const h = this.heldTween;
    this.heldTween = null;
    if (!h || this.camTween) return;
    if (this.camera.position.distanceTo(h.pos) < 1e-3 && this.controls.target.distanceTo(h.target) < 1e-3) this.camTween = h.tween;
  };

  /* --------------------------- Quản lý cảnh --------------------------- */
  private makeView(handle: SceneHandle): View {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(this.bg());
    scene.fog = new THREE.Fog(scene.background as THREE.Color, 8, 18);
    scene.environment = this.envMap;
    scene.environmentIntensity = 0.55;
    scene.add(new THREE.HemisphereLight('#e0f2fe', '#1e293b', this.envMap ? 0.7 : 1.1));
    // Đèn viền phía sau: tách rõ mép dụng cụ khỏi nền tối
    const rim = new THREE.DirectionalLight('#bae6fd', 0.6);
    rim.position.set(-3, 2.5, -3);
    scene.add(rim);
    const sun = new THREE.DirectionalLight('#fff7ed', 1.7);
    sun.position.set(2.5, 4, 2.5);
    sun.castShadow = this.quality >= 2;
    const mapSize = isMobileOrTouchDevice() ? 1024 : 2048;
    sun.shadow.mapSize.set(mapSize, mapSize);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    sun.shadow.camera.left = -3;
    sun.shadow.camera.right = 3;
    sun.shadow.camera.top = 3;
    sun.shadow.camera.bottom = -3;
    scene.add(sun);
    scene.add(handle.root);
    applyRealism(this.renderer, scene, this.quality); // core/realism.ts
    this.applyTrail(handle.root);
    return { scene, handle, lights: sun };
  }

  /** keepCamera: giữ nguyên góc nhìn hiện tại (ví dụ chỉ thêm/bớt dụng cụ trên bàn tự do) */
  setMainScene(handle: SceneHandle, keepCamera = false): void {
    if (this.main) this.disposeView(this.main);
    // Vật liệu của cảnh cũ đã giải phóng → không theo dõi để khôi phục nữa
    this.highlighted.clear();
    this.main = this.makeView(handle);
    this.auto.settle();
    this.refresh();
    if (this.debug) this.attachDebug();
    if (this.vr) this.vr.onSceneChanged(keepCamera);
    else if (!keepCamera) this.resetCamera(true);
  }

  setCompareScene(handle: SceneHandle | null): void {
    if (this.compare) this.disposeView(this.compare);
    this.compare = handle ? this.makeView(handle) : null;
    this.auto.settle();
    this.resize();
  }

  getMainHandle(): SceneHandle | null {
    return this.main?.handle ?? null;
  }
  getCompareHandle(): SceneHandle | null {
    return this.compare?.handle ?? null;
  }

  private disposeView(v: View): void {
    v.scene.remove(v.handle.root);
    v.handle.dispose();
    v.lights.shadow.map?.dispose();
    v.lights.dispose();
    if (this.axes && this.axes.parent === v.scene) {
      v.scene.remove(this.axes);
    }
  }

  /** Về góc nhìn chuẩn của bài (có hoạt cảnh mượt) */
  resetCamera(instant = false): void {
    const h = this.main?.handle;
    if (!h) return;
    // Trong kính: "Về góc nhìn ban đầu" = về chỗ đứng chuẩn trước bàn
    if (this.vr) {
      this.vr.placeStart();
      return;
    }
    if (instant) {
      this.camera.position.copy(h.cameraPosition);
      this.controls.target.copy(h.cameraTarget);
      this.controls.update();
      this.camTween = null;
      return;
    }
    this.flyTo(h.cameraPosition, h.cameraTarget);
  }

  /** Camera đang đứng ở (hoặc đang bay về) góc nhìn chuẩn của cảnh, tức học sinh chưa tự xoay */
  isAtHome(): boolean {
    const h = this.main?.handle;
    if (!h) return true;
    const pos = this.camTween?.to ?? this.camera.position;
    const target = this.camTween?.tTo ?? this.controls.target;
    return pos.distanceTo(h.cameraPosition) < 0.05 && target.distanceTo(h.cameraTarget) < 0.05;
  }

  private flyTo(position: THREE.Vector3, target: THREE.Vector3): void {
    this.camTween = { from: this.camera.position.clone(), to: position.clone(), tFrom: this.controls.target.clone(), tTo: target.clone(), t: 0 };
  }

  /** Góc nhìn chuẩn; 'step' = cận cảnh dụng cụ (thẻ tag hoặc điểm gắn) của một bước thí nghiệm */
  setView(kind: 'overview' | 'front' | 'top' | 'side' | 'step', tag: string | null): void {
    const h = this.main?.handle;
    if (!h || this.vr) return;
    if (kind === 'overview') {
      this.resetCamera();
      return;
    }
    if (kind === 'step' && tag) {
      const bounds = new THREE.Box3();
      const snap = h.snapPoints.find((s) => s.id === tag);
      for (const o of h.interactive) if (o.userData.tag === tag || (snap && o.userData.tag === snap.accepts)) bounds.expandByObject(o);
      if (snap) bounds.expandByPoint(snap.position);
      if (bounds.isEmpty()) {
        this.resetCamera();
        return;
      }
      const center = bounds.getCenter(new THREE.Vector3());
      const radius = Math.max(0.25, bounds.getSize(new THREE.Vector3()).length() / 2);
      const dir = h.cameraPosition.clone().sub(h.cameraTarget).normalize();
      this.flyTo(center.clone().addScaledVector(dir, Math.max(0.9, radius * 2.6)), center);
      return;
    }
    const dist = h.cameraPosition.distanceTo(h.cameraTarget);
    const offset = kind === 'top' ? new THREE.Vector3(0, 1, 0.12) : kind === 'side' ? new THREE.Vector3(1, 0.18, 0.05) : new THREE.Vector3(0, 0.12, 1);
    this.flyTo(h.cameraTarget.clone().addScaledVector(offset.normalize(), dist), h.cameraTarget);
  }

  /** Khóa góc nhìn: tắt xoay / phóng / kéo camera; chạm, kéo dụng cụ và thanh trượt 3D vẫn hoạt động */
  setCameraLocked(on: boolean): void {
    this.controls.enableRotate = !on;
    this.controls.enableZoom = !on;
    this.controls.enablePan = !on;
  }

  /** Tạm dừng / chạy tiếp hoạt cảnh (camera và thao tác vẫn hoạt động) */
  setPaused(on: boolean): void {
    this.paused = on;
  }
  /** Tiến hoạt cảnh thêm `seconds` giây khi đang tạm dừng */
  stepSimulation(seconds: number): void {
    this.pendingStep += seconds;
  }

  /** Giá trị tham số ứng với vị trí con trỏ trên trục trượt */
  private slideValue(obj: THREE.Object3D, spec: SlideSpec): number {
    const parent = obj.parent;
    const a = spec.start.clone();
    const b = spec.end.clone();
    if (parent) {
      parent.updateWorldMatrix(true, false);
      parent.localToWorld(a);
      parent.localToWorld(b);
    }
    const onAxis = new THREE.Vector3();
    this.raycaster.ray.distanceSqToSegment(a, b, undefined, onAxis);
    return spec.min + (spec.max - spec.min) * (a.distanceTo(onAxis) / Math.max(1e-6, a.distanceTo(b)));
  }

  /** Cảnh vừa đổi từ bên ngoài (tham số, màu, mô hình…) → vẽ lại ngay và chạy đủ nhịp một lúc cho các chuyển động mềm */
  refresh(ms = 700): void {
    this.pacer.invalidate();
    this.pacer.wake(performance.now(), ms);
  }

  setHighlightTag(tag: string | null): void {
    this.highlightTag = tag;
  }

  setQuality(level: number): void {
    const next = Math.max(0, Math.min(2, Math.round(level)));
    if (next !== this.quality) this.auto.settle();
    this.quality = next;
    this.emergency = false;
    // Trong kính không đổi kích thước bộ đệm vẽ (WebXR quản lí) → áp lại khi thoát kính
    if (this.renderer.xr.isPresenting) return;
    this.renderer.setPixelRatio(pixelRatioFor(this.quality, screenDpr(), isMobileOrTouchDevice()));
    this.renderer.shadowMap.enabled = this.quality >= 2;
    for (const v of [this.main, this.compare]) if (v) v.lights.castShadow = this.quality >= 2;
    for (const v of [this.main, this.compare]) if (v) applyRealism(this.renderer, v.scene, this.quality); // core/realism.ts
    this.resize();
  }

  /** Ẩn/hiện mọi vệt chuyển động; sàn phòng đổi màu theo giao diện (tối: xanh than, sáng: xám nhạt) */
  private applyTrail(root: THREE.Object3D): void {
    const on = this.opts.showTrail !== false;
    const floor = this.opts.light && !this.opts.highContrast ? '#8fa1b8' : '#1e293b';
    root.traverse((o) => {
      if (o.userData.isTrail) o.visible = on;
      if (o.userData.isFloor && o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) o.material.color.set(floor);
    });
  }

  setOptions(opts: Partial<EngineOptions>): void {
    this.opts = { ...this.opts, ...opts };
    this.refresh();
    for (const v of [this.main, this.compare]) if (v) this.applyTrail(v.handle.root);
    this.renderer.setClearColor(this.bg());
    for (const v of [this.main, this.compare]) {
      if (!v) continue;
      v.scene.background = new THREE.Color(this.bg());
      v.scene.fog = new THREE.Fog(this.bg(), 8, 18);
    }
  }

  /** Màu nền cảnh theo tương phản cao / giao diện sáng */
  private bg(): string {
    return this.opts.highContrast ? '#000000' : this.opts.light ? '#dbe4ee' : '#0b1220';
  }

  setDebug(on: boolean): void {
    this.debug = on;
    if (on) this.attachDebug();
    else if (this.axes) {
      this.axes.parent?.remove(this.axes);
      this.axes.dispose();
      this.axes = null;
    }
  }

  private attachDebug(): void {
    if (!this.main) return;
    if (!this.axes) this.axes = new THREE.AxesHelper(1.2);
    this.main.scene.add(this.axes);
  }

  /* ----------------------------- Kích thước ---------------------------- */
  resize(): void {
    if (this.renderer.xr.isPresenting) return;
    this.refresh(300);
    if (!this.emergency) {
      const targetPr = pixelRatioFor(this.quality, screenDpr(), isMobileOrTouchDevice());
      if (Math.abs(this.renderer.getPixelRatio() - targetPr) > 0.01) {
        this.renderer.setPixelRatio(targetPr);
      }
    }
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    const aspect = (this.compare ? w / 2 : w) / h;
    this.camera.aspect = aspect;
    // Màn hình dọc / máy tính bảng: giữ nguyên bề ngang khung nhìn (nới góc nhìn dọc) để nhãn trên đỉnh dụng cụ không bị cắt mép
    const base = 45;
    const ref = 1.35;
    this.camera.fov = aspect >= ref ? base : Math.min(75, (2 * Math.atan(Math.tan((base * Math.PI) / 360) * (ref / aspect)) * 180) / Math.PI);
    this.camera.updateProjectionMatrix();
  }

  /* ------------------------------ Tương tác ---------------------------- */
  private setPointer(e: PointerEvent): boolean {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const w = this.compare ? rect.width / 2 : rect.width;
    const x = e.clientX - rect.left;
    if (this.compare && x > w) return false; // nửa phải chỉ để xem so sánh
    this.pointer.set((x / w) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    return true;
  }

  /** Tìm đối tượng có thẻ gần nhất (đi ngược lên cây cha) */
  private findTagged(o: THREE.Object3D | null): THREE.Object3D | null {
    let cur = o;
    while (cur) {
      if (typeof cur.userData.tag === 'string') return cur;
      cur = cur.parent;
    }
    return null;
  }

  private pick(): THREE.Object3D | null {
    if (!this.main) return null;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.main.handle.interactive, true);
    for (const h of hits) {
      const t = this.findTagged(h.object);
      if (t) return t;
    }
    return null;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (!this.setPointer(e)) return;
    this.refresh();
    const hit = this.pick();
    this.down = { x: e.clientX, y: e.clientY, t: performance.now(), hit };
    if (hit && hit.userData.slide) {
      this.slide = { obj: hit, spec: hit.userData.slide as SlideSpec, moved: false };
      this.controls.enabled = false;
      this.renderer.domElement.setPointerCapture(e.pointerId);
      return;
    }
    if (hit && hit.userData.freeDrag) {
      this.free = { obj: hit, mode: 'xz', prev: null, moved: false };
      hit.userData.dragging = true;
      this.controls.enabled = false;
      this.renderer.domElement.setPointerCapture(e.pointerId);
      return;
    }
    if (hit && hit.userData.draggable) {
      const snapped = this.main?.handle.snapPoints.find((s) => s.filled && s.accepts === hit.userData.tag);
      if (snapped) return; // đã gắn rồi thì không kéo ra nữa
      this.controls.enabled = false;
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -hit.position.y);
      const p = new THREE.Vector3();
      this.raycaster.ray.intersectPlane(plane, p);
      this.drag = { obj: hit, plane, origin: hit.position.clone(), offset: hit.position.clone().sub(p) };
      this.renderer.domElement.setPointerCapture(e.pointerId);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.setPointer(e)) return;
    if (this.slide) {
      if (this.down && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) < 4 && !this.slide.moved) return;
      this.slide.moved = true;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      this.cb.onSlide(this.slide.spec.param, this.slideValue(this.slide.obj, this.slide.spec));
      return;
    }
    if (this.free) {
      const f = this.free;
      if (this.down && !f.moved && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) < 5) return;
      f.moved = true;
      this.renderer.domElement.style.cursor = 'grabbing';
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const mode = e.shiftKey ? 'y' : 'xz';
      const pos = f.obj.position;
      let plane: THREE.Plane;
      if (mode === 'xz') plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -pos.y);
      else {
        const n = new THREE.Vector3().subVectors(this.camera.position, pos).setY(0);
        if (n.lengthSq() < 1e-6) n.set(0, 0, 1);
        plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n.normalize(), pos);
      }
      const p = new THREE.Vector3();
      if (!this.raycaster.ray.intersectPlane(plane, p)) return;
      if (f.mode !== mode || !f.prev) {
        f.mode = mode;
        f.prev = p;
        return;
      }
      const d = p.clone().sub(f.prev);
      f.prev = p;
      const b = (f.obj.userData.bounds ?? { minX: -2, maxX: 2, minY: 0, maxY: 1, minZ: -0.95, maxZ: 0.95 }) as Record<string, number>;
      if (mode === 'xz') {
        pos.x = Math.min(b.maxX, Math.max(b.minX, pos.x + d.x));
        pos.z = Math.min(b.maxZ, Math.max(b.minZ, pos.z + d.z));
      } else pos.y = Math.min(b.maxY, Math.max(b.minY, pos.y + d.y));
      return;
    }
    if (this.drag) {
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const p = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.drag.plane, p)) {
        this.drag.obj.position.set(p.x + this.drag.offset.x, this.drag.origin.y + 0.08, p.z + this.drag.offset.z);
      }
      return;
    }
    if (e.pointerType === 'mouse') {
      const hit = this.pick();
      if (hit !== this.hovered) {
        this.hovered = hit;
        this.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
        this.cb.onHover(hit ? String(hit.userData.label ?? hit.userData.tag) : null);
      }
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    this.refresh();
    const down = this.down;
    this.down = null;
    if (this.free) {
      const f = this.free;
      this.free = null;
      f.obj.userData.dragging = false;
      this.controls.enabled = true;
      this.renderer.domElement.style.cursor = 'grab';
      try {
        this.renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        /* con trỏ đã được giải phóng */
      }
      const tag = String(f.obj.userData.tag);
      if (f.moved) this.cb.onFreeMove?.(tag, f.obj.position.x, f.obj.position.y, f.obj.position.z);
      else this.cb.onInteract(tag, String(f.obj.userData.label ?? ''));
      return;
    }
    if (this.slide) {
      const { moved } = this.slide;
      this.slide = null;
      this.controls.enabled = true;
      try {
        this.renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        /* con trỏ đã được giải phóng */
      }
      if (moved) return;
    }
    if (this.drag) {
      const d = this.drag;
      this.drag = null;
      this.controls.enabled = true;
      try {
        this.renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        /* con trỏ đã được giải phóng */
      }
      const snap = this.findSnap(d.obj);
      if (snap) {
        d.obj.position.set(snap.position.x, snap.position.y, snap.position.z);
        snap.filled = true;
        this.cb.onSnap(snap.id, String(d.obj.userData.tag));
        return;
      }
      const moved = down ? Math.hypot(e.clientX - down.x, e.clientY - down.y) : 99;
      d.obj.position.copy(d.origin);
      if (moved < 6) this.cb.onInteract(String(d.obj.userData.tag), String(d.obj.userData.label ?? ''));
      return;
    }
    if (!down || !down.hit) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    if (moved < 8 && performance.now() - down.t < 600) {
      const tag = String(down.hit.userData.tag);
      this.main?.handle.react?.(tag);
      this.cb.onInteract(tag, String(down.hit.userData.label ?? ''));
    }
  };

  /** Điểm trên mặt bàn (y = 0) dưới vị trí màn hình (clientX, clientY) — dùng khi thả dụng cụ từ tủ vào khung 3D */
  groundPoint(clientX: number, clientY: number): { x: number; z: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const w = this.compare ? rect.width / 2 : rect.width;
    const x = clientX - rect.left;
    if (x < 0 || x > w) return null;
    this.pointer.set((x / w) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const p = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p) ? { x: p.x, z: p.z } : null;
  }

  /** Điểm gắn gần nhất (theo mặt phẳng ngang) nhận vật đang kéo, bán kính 0,45 */
  private findSnap(obj: THREE.Object3D): SnapPoint | null {
    if (!this.main) return null;
    let best: SnapPoint | null = null;
    let bestD = 0.45;
    for (const s of this.main.handle.snapPoints) {
      if (s.filled || s.accepts !== obj.userData.tag) continue;
      const d = Math.hypot(s.position.x - obj.position.x, s.position.z - obj.position.z);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  /** Gắn vật vào điểm gắn bằng lệnh (nút "Thực hiện bước" — hỗ trợ trợ năng / bàn phím) */
  autoSnap(snapId: string): boolean {
    const s = this.main?.handle.snapPoints.find((x) => x.id === snapId);
    if (!s || s.filled || !this.main) return false;
    const obj = this.main.handle.interactive.find((o) => o.userData.tag === s.accepts);
    if (!obj) return false;
    obj.position.copy(s.position);
    s.filled = true;
    return true;
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    // Mất ngữ cảnh khi đang ở mức Cao (hết bộ nhớ GPU…) cũng tính là một lần phải hạ từ mức Cao
    if (this.quality === 2) this.auto.retireHigh();
    this.renderer.setAnimationLoop(null);
    this.cb.onContextLost();
  };

  private onVisibility = (): void => {
    // Trong kính, trang phẳng có thể bị coi là ẩn — vòng lặp do phiên XR điều khiển, không dừng
    if (this.renderer.xr.isPresenting) return;
    if (document.hidden) this.renderer.setAnimationLoop(null);
    else if (!this.disposed) {
      this.clock.getDelta();
      this.renderer.setAnimationLoop(this.loop);
    }
  };

  /* ------------------------------ Kính VR ------------------------------ */
  get isPresentingVR(): boolean {
    return this.renderer.xr.isPresenting;
  }

  /** Tia từ tay cầm → vật có thẻ gần nhất (cùng quy tắc với chuột) */
  private pickRay(ray: THREE.Ray): THREE.Object3D | null {
    if (!this.main) return null;
    this.raycaster.ray.copy(ray);
    this.raycaster.camera = this.camera;
    const hits = this.raycaster.intersectObjects(this.main.handle.interactive, true);
    for (const h of hits) {
      const t = this.findTagged(h.object);
      if (t) return t;
    }
    return null;
  }

  /** Bấm lên vật (giống nhả chuột tại chỗ): phản ứng cục bộ của cảnh + báo store làm bước */
  private activateObject(obj: THREE.Object3D): void {
    const tag = String(obj.userData.tag);
    if (!obj.userData.freeDrag && !obj.userData.draggable) this.main?.handle.react?.(tag);
    this.cb.onInteract(tag, String(obj.userData.label ?? ''));
  }

  /**
   * Vào chế độ kính VR. Phải gọi từ sự kiện bấm của người dùng.
   * Ưu tiên hệ "local-floor" (sàn thật); kính không có → hệ "local" và giả định mắt cao 1,6 m.
   */
  async enterVR(bridge: VrLabBridge): Promise<void> {
    const xrSys = navigator.xr;
    if (!xrSys) throw new Error('Trình duyệt không hỗ trợ WebXR');
    if (this.renderer.xr.isPresenting || this.disposed) return;
    const features = ['hand-tracking', 'bounded-floor'];
    let session: XRSession;
    let floor = true;
    try {
      session = await xrSys.requestSession('immersive-vr', { requiredFeatures: ['local-floor'], optionalFeatures: features });
    } catch {
      floor = false;
      session = await xrSys.requestSession('immersive-vr', { optionalFeatures: features });
    }
    this.preVr = { pos: this.camera.position.clone(), target: this.controls.target.clone() };
    this.camTween = null;
    this.controls.enabled = false;
    // Bỏ mọi thao tác chuột dở dang
    this.drag = null;
    this.slide = null;
    this.free = null;
    this.down = null;
    this.renderer.xr.setReferenceSpaceType(floor ? 'local-floor' : 'local');
    this.renderer.xr.setFramebufferScaleFactor(this.quality >= 2 ? 1 : this.quality === 1 ? 0.9 : 0.75);
    const host = {
      renderer: this.renderer,
      camera: this.camera,
      getScene: () => this.main?.scene ?? null,
      getHandle: () => this.main?.handle ?? null,
      pick: (ray: THREE.Ray) => this.pickRay(ray),
      activate: (obj: THREE.Object3D) => this.activateObject(obj),
      slide: (obj: THREE.Object3D, spec: SlideSpec, ray: THREE.Ray) => {
        this.raycaster.ray.copy(ray);
        this.cb.onSlide(spec.param, this.slideValue(obj, spec));
      },
      dropOnSnap: (obj: THREE.Object3D) => {
        const snap = this.findSnap(obj);
        if (!snap) return false;
        obj.position.set(snap.position.x, snap.position.y, snap.position.z);
        snap.filled = true;
        this.cb.onSnap(snap.id, String(obj.userData.tag));
        return true;
      },
      freeMoved: (obj: THREE.Object3D) => this.cb.onFreeMove?.(String(obj.userData.tag), obj.position.x, obj.position.y, obj.position.z),
      isSnapped: (obj: THREE.Object3D) => !!this.main?.handle.snapPoints.some((s) => s.filled && s.accepts === obj.userData.tag),
      onEnd: () => undefined
    };
    const vr = new VrLabSession(host, bridge);
    this.vr = vr;
    vr.start(session, floor ? 0 : 1.6);
    try {
      await this.renderer.xr.setSession(session);
      this.renderer.xr.setFoveation(1);
    } catch (e) {
      this.onXrEnd();
      void session.end().catch(() => undefined);
      throw e;
    }
    useXrStore.setState({ presenting: true });
    this.cb.onHover(null);
  }

  /** Thoát kính (nút trên giao diện phẳng) */
  exitVR(): void {
    this.vr?.exit();
  }

  /** Phiên XR kết thúc (nút Thoát VR, nút hệ thống, tháo kính) → khôi phục màn hình phẳng */
  private onXrEnd = (): void => {
    const vr = this.vr;
    this.vr = null;
    vr?.dispose();
    this.camera.removeFromParent();
    this.camera.scale.set(1, 1, 1);
    this.camera.quaternion.identity();
    if (this.preVr) {
      this.camera.position.copy(this.preVr.pos);
      this.controls.target.copy(this.preVr.target);
      this.preVr = null;
    }
    this.controls.enabled = true;
    this.controls.update();
    this.auto.settle();
    if (!this.disposed) {
      this.setQuality(this.quality);
      this.clock.getDelta();
      this.renderer.setAnimationLoop(this.loop);
    }
    useXrStore.setState({ presenting: false });
  };

  /* ------------------------------ Vòng lặp ----------------------------- */
  /**
   * Nhấp nháy viền sáng cho vật thể đang được gợi ý (thẻ = highlightTag).
   * CHỈ đụng vào vật liệu của vật được gợi ý: lưu màu phát sáng gốc lúc bắt đầu sáng, khôi phục đúng màu đó khi thôi
   * gợi ý. Vật không được gợi ý thì không bị ghi đè mỗi khung hình → hiệu ứng tự phát sáng của cảnh
   * (đèn kính hiển vi, bếp đun trong Thí nghiệm tự do…) do tick() đặt vẫn giữ nguyên.
   */
  private applyHighlight(root: THREE.Object3D, time: number): void {
    const tag = this.highlightTag;
    const current = new Set<THREE.MeshStandardMaterial>();
    if (tag !== null) {
      root.traverse((o) => {
        const raw = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (!raw) return;
        // Thẻ gần nhất tính từ vật thể đi lên cha (giống cách raycaster xác định vật được bấm);
        // glowFor = phần nhìn thấy của một vùng chạm vô hình (mô hình phân tử, màng tế bào)
        let tagged: THREE.Object3D | null = o;
        while (tagged && typeof tagged.userData.tag !== 'string' && typeof tagged.userData.glowFor !== 'string') tagged = tagged.parent;
        if (!tagged || (tagged.userData.tag ?? tagged.userData.glowFor) !== tag) return;
        for (const m of Array.isArray(raw) ? raw : [raw]) if (m instanceof THREE.MeshStandardMaterial) current.add(m);
      });
    }
    // Vật vừa thôi được gợi ý → trả lại màu phát sáng gốc rồi bỏ khỏi danh sách theo dõi
    for (const [m, hex] of this.highlighted) {
      if (current.has(m)) continue;
      m.emissive.setHex(hex);
      this.highlighted.delete(m);
    }
    if (!current.size) return;
    const glow = 0.35 + 0.35 * Math.sin(time * 5);
    for (const m of current) {
      if (!this.highlighted.has(m)) this.highlighted.set(m, m.emissive.getHex());
      m.emissive.setRGB(glow * 0.2, glow * 0.8, glow * 0.4);
    }
  }

  private loop = (): void => {
    if (this.disposed) return;
    const presenting = this.renderer.xr.isPresenting;
    const now = performance.now();
    const plan = this.pacer.plan(now, {
      presenting,
      animating: this.camTween !== null || this.down !== null || (this.opts.autoAdaptive && this.auto.wantsSamples(this.qualityState())),
      covered: this.cb.isCovered?.() ?? false
    });
    if (!plan.run) return;
    // Giới hạn dt 0,5 s: máy rất chậm vẫn chạy hoạt cảnh đúng thời lượng, không "nhảy cóc" quá xa
    const dt = Math.min(0.5, this.clock.getDelta());
    const time = this.clock.elapsedTime;

    if (this.camTween) {
      this.camTween.t = Math.min(1, this.camTween.t + dt / 0.6);
      const k = 1 - (1 - this.camTween.t) ** 3;
      this.camera.position.lerpVectors(this.camTween.from, this.camTween.to, k);
      this.controls.target.lerpVectors(this.camTween.tFrom, this.camTween.tTo, k);
      if (this.camTween.t >= 1) this.camTween = null;
    }
    if (presenting) {
      // Trong kính: camera theo đầu người dùng, tay cầm cập nhật mỗi khung
      this.camTween = null;
      this.vr?.update(dt);
    } else if (this.controls.update()) this.pacer.wake(now, 150); // đang xoay / trôi theo quán tính

    const motion = sceneMotionCount();
    const simDt = this.paused ? this.pendingStep : dt;
    this.pendingStep = 0;
    if (this.main) {
      this.main.handle.tick(simDt);
      this.applyHighlight(this.main.handle.root, time);
      if (this.debug) for (const s of this.main.handle.snapPoints) s.marker.visible = true;
    }
    this.compare?.handle.tick(simDt);
    if (sceneMotionCount() !== motion) this.pacer.wake(now, 150);
    if (!plan.draw) {
      this.wasFull = false;
      return;
    }

    const w = this.renderer.domElement.width / this.renderer.getPixelRatio();
    const h = this.renderer.domElement.height / this.renderer.getPixelRatio();
    this.renderer.info.autoReset = false;
    this.renderer.info.reset();
    if (presenting) {
      // Kính VR: chỉ cảnh chính (chia đôi màn hình tắt trong kính); WebXR tự vẽ 2 mắt
      if (this.main) this.renderer.render(this.main.scene, this.camera);
    } else if (this.compare && this.main) {
      this.renderer.setScissorTest(true);
      this.renderer.setViewport(0, 0, w / 2, h);
      this.renderer.setScissor(0, 0, w / 2, h);
      this.renderer.render(this.main.scene, this.camera);
      this.renderer.setViewport(w / 2, 0, w / 2, h);
      this.renderer.setScissor(w / 2, 0, w / 2, h);
      this.renderer.render(this.compare.scene, this.camera);
      this.renderer.setScissorTest(false);
    } else if (this.main) {
      this.renderer.setViewport(0, 0, w, h);
      // Chế độ Chân thực: vẽ qua hậu kì (core/realismPost.ts); chưa nạp / mức thấp → vẽ thường
      if (!renderRealism(this.renderer, this.main.scene, this.camera)) this.renderer.render(this.main.scene, this.camera);
    }
    this.measureFps(dt, presenting, plan.full && this.wasFull);
    this.wasFull = plan.full;
  };

  private qualityState(): QualityState {
    return { level: this.quality, ceiling: this.opts.quality, floor: this.opts.floor, minFps: this.opts.minFps, emergency: this.emergency };
  }

  /** Thực hiện quyết định của bộ tự thích ứng chất lượng */
  private applyQualityAction(action: QualityAction): void {
    if (action === 'up' || action === 'down') {
      this.setQuality(this.quality + (action === 'up' ? 1 : -1));
      this.cb.onQualityChange(this.quality);
    } else if (action === 'slow') this.cb.onTooSlow?.();
    else if (action === 'recover') this.setQuality(0);
    else {
      // Đã ở mức Thấp mà vẫn giật: vẽ ở độ phân giải thấp hơn nữa (máy rất yếu / màn hình rất lớn)
      this.emergency = true;
      this.renderer.setPixelRatio(Math.min(pixelRatioFor(0, screenDpr()), EMERGENCY_PIXEL_RATIO));
      this.resize();
    }
  }

  /** Đo FPS & tự thích ứng chất lượng */
  private measureFps(dt: number, presenting: boolean, full: boolean): void {
    // Kính VR có nhịp khung cố định và bộ đệm do WebXR quản lí → không tự đổi mức chất lượng
    // Khung bị giảm nhịp lúc đứng yên không nói lên sức máy → không tính
    if (this.opts.autoAdaptive && !presenting && full) {
      const action = this.auto.frame(dt, this.qualityState());
      if (action) this.applyQualityAction(action);
    }
    this.frames++;
    this.fpsTimer += dt;
    if (this.fpsTimer < 1) return;
    const fps = this.frames / this.fpsTimer;
    this.frames = 0;
    this.fpsTimer = 0;
    const perfMem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    const info = this.renderer.info;
    this.cb.onPerf({
      fps: Math.round(fps),
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      memoryMb: perfMem ? Math.round(perfMem.usedJSHeapSize / 1048576) : null,
      pixelRatio: this.renderer.getPixelRatio()
    });
  }

  /* ------------------------------ Giải phóng --------------------------- */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    if (this.vr) {
      const s = this.renderer.xr.getSession();
      this.onXrEnd();
      if (s) void s.end().catch(() => undefined);
    }
    this.renderer.xr.removeEventListener('sessionend', this.onXrEnd);
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onPointerDown);
    el.removeEventListener('pointermove', this.onPointerMove);
    el.removeEventListener('pointerup', this.onPointerUp);
    el.removeEventListener('pointercancel', this.onPointerUp);
    el.removeEventListener('webglcontextlost', this.onContextLost);
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('orientationchange', this.onOrientationChange);
    window.visualViewport?.removeEventListener('resize', this.onOrientationChange);
    cancelAnimationFrame(this.orientationRaf);
    if (this.orientationTimer) clearTimeout(this.orientationTimer);
    this.resizeObs.disconnect();
    this.controls.removeEventListener('start', this.onControlStart);
    this.controls.removeEventListener('end', this.onControlEnd);
    this.controls.dispose();
    if (this.main) this.disposeView(this.main);
    if (this.compare) this.disposeView(this.compare);
    this.axes?.dispose();
    this.main = null;
    this.compare = null;
    this.envMap?.dispose();
    disposeRealism(this.renderer); // core/realism.ts
    this.renderer.renderLists.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    el.remove();
  }
}
