/**
 * engines/sceneKit.ts — Bộ công cụ dựng mô hình 3D bằng code (0 KB tải file mô hình).
 * Chỉ dùng hình học cơ bản (Box, Cylinder, Sphere, Torus, Lathe) với số đỉnh thấp để chạy mượt trên máy yếu.
 *
 * Quy ước tương tác (đọc bởi ThreeEngineCore):
 *  - object.userData.tag       : thẻ thao tác (khớp với StepDef.trigger) — chạm để thực hiện bước.
 *  - object.userData.draggable : true → kéo thả được; thả gần SnapPoint cùng `accepts` sẽ gắn khớp.
 *  - object.userData.label     : tên tiếng Việt hiển thị khi rê chuột.
 */
import * as THREE from 'three';
import type { SceneVisualState } from '../types/lab';
import { borosilicate, brushedTexture } from './labMaterials';
import { makeLabRoom, toneRoom } from './labRoom';
import { canvasText, onCanvasLang } from '../core/canvasI18n';
import { noteSceneMotion } from '../core/sceneMotion';

/** Điểm gắn: vị trí đích để kéo dụng cụ vào */
export interface SnapPoint {
  id: string;
  position: THREE.Vector3;
  /** Thẻ của vật được phép gắn vào điểm này */
  accepts: string;
  marker: THREE.Object3D;
  filled: boolean;
}

/** Vật trượt theo một trục: kéo trong 3D → cập nhật tham số `param` (toạ độ start/end theo hệ của vật cha) */
export interface SlideSpec {
  param: string;
  start: THREE.Vector3;
  end: THREE.Vector3;
  min: number;
  max: number;
}

/** Tay cầm của một cảnh đã dựng */
export interface SceneHandle {
  root: THREE.Group;
  interactive: THREE.Object3D[];
  snapPoints: SnapPoint[];
  cameraPosition: THREE.Vector3;
  cameraTarget: THREE.Vector3;
  /** Cập nhật theo trạng thái mô phỏng; nonce đổi = bắt đầu hoạt cảnh đo mới */
  update(visual: SceneVisualState, nonce: number): void;
  /** Gọi mỗi khung hình (dt: giây) cho hoạt cảnh */
  tick(dt: number): void;
  /** Phản ứng cục bộ khi người dùng chạm vào dụng cụ (bật đèn, nháy nút...) */
  react?(tag: string): void;
  /** Thay kết cấu tiêu bản (ảnh người dùng tải lên) — chỉ cảnh kính hiển vi dùng */
  setCustomTexture?(tex: THREE.Texture | null): void;
  dispose(): void;
}

const num = (v: SceneVisualState, k: string, d = 0): number => (typeof v[k] === 'number' ? (v[k] as number) : d);
const str = (v: SceneVisualState, k: string, d = ''): string => (typeof v[k] === 'string' ? (v[k] as string) : d);
const bool = (v: SceneVisualState, k: string): boolean => v[k] === true;
export const vis = { num, str, bool };

/** Vật liệu dùng chung (giảm số lượng shader biên dịch) */
export function mat(color: string, opts: Partial<THREE.MeshStandardMaterialParameters> = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.12, ...opts });
}
/** Kim loại xước mờ (nhôm, inox) cho khung, giá đỡ, trụ thép */
export function metalMat(color = '#cbd5e1', roughness = 0.32): THREE.MeshStandardMaterial {
  // Vân xước dọc trên bản đồ độ nhám → ánh kim loại kéo dài như inox thật
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.9, roughnessMap: brushedTexture() });
}
/** Nhựa ABS bóng nhẹ cho vỏ thiết bị đo */
export function plasticMat(color: string): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.35 });
}
/** Thủy tinh borosilicate (Fresnel: trong ở giữa, sáng ở mép) — mặt trụ hở một lớp nên vẽ hai mặt */
export function glassMat(): THREE.MeshPhysicalMaterial {
  const m = borosilicate({ doubleSide: true, opacity: 0.08 });
  return m;
}

export function box(w: number, h: number, d: number, m: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
export function cyl(rt: number, rb: number, h: number, m: THREE.Material, seg = 20, open = false): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), m);
  mesh.castShadow = true;
  return mesh;
}
export function sphere(r: number, m: THREE.Material, seg = 16): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg / 2)), m);
  mesh.castShadow = true;
  return mesh;
}

/** Gắn thẻ tương tác cho một đối tượng (và mọi con của nó) */
export function tagObject(obj: THREE.Object3D, tag: string, label: string, draggable = false): THREE.Object3D {
  obj.userData.tag = tag;
  obj.userData.label = label;
  obj.userData.draggable = draggable;
  obj.traverse((c) => {
    if (c !== obj) c.userData.parentTag = tag;
  });
  return obj;
}

/** Vẽ hình chữ nhật bo góc (thay cho ctx.roundRect — chưa có trên Safari/Chrome đời cũ) */
function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

type LabelOpts = { color?: string; bg?: string; size?: number };

/** Nhãn đang còn dùng — vẽ lại khi đổi ngôn ngữ; tự rời danh sách khi vật liệu bị giải phóng */
const liveLabels = new Set<THREE.Sprite>();

function trackLabel(sprite: THREE.Sprite): void {
  const m = sprite.material;
  liveLabels.add(sprite);
  const release = (): void => {
    m.removeEventListener('dispose', release);
    if (sprite.material === m) liveLabels.delete(sprite);
  };
  m.addEventListener('dispose', release);
}

/** Vẽ canvas chữ → vật liệu sprite + bề ngang (đơn vị canvas) */
function paintLabel(text: string, opts: LabelOpts): { material: THREE.SpriteMaterial; width: number } {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const S = 2; // vẽ gấp đôi cho chữ sắc nét trên màn hình mật độ cao
  const font = `600 ${(opts.size ?? 40) * S}px "Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width / S) + 32;
  canvas.width = w * S;
  canvas.height = 64 * S;
  ctx.scale(S, S);
  ctx.font = font.replace(`${(opts.size ?? 40) * S}px`, `${opts.size ?? 40}px`);
  ctx.fillStyle = opts.bg ?? 'rgba(15,23,42,0.88)';
  roundRectPath(ctx, 1, 1, w - 2, 62, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = opts.color ?? '#f8fafc';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 16, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { material: new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, toneMapped: false }), width: w };
}

/** Nhãn chữ dạng sprite vẽ bằng canvas. `text` là tiếng Việt; chữ hiển thị theo ngôn ngữ đang chọn. */
export function makeLabel(text: string, opts: LabelOpts = {}): THREE.Sprite {
  const shown = canvasText(text);
  const { material, width } = paintLabel(shown, opts);
  const sprite = new THREE.Sprite(material);
  sprite.scale.set((width / 64) * 0.12, 0.12, 1);
  sprite.renderOrder = 10;
  sprite.userData.labelText = text;
  sprite.userData.shownText = shown;
  sprite.userData.labelOpts = opts;
  trackLabel(sprite);
  return sprite;
}

/** Thay hình của nhãn; factor = tỉ lệ thu nhỏ mà bộ dựng cảnh đã áp (giữ nguyên khi chỉ đổi ngôn ngữ) */
function repaintLabel(sprite: THREE.Sprite, shown: string, opts: LabelOpts, factor: number): void {
  const { material, width } = paintLabel(shown, opts);
  const old = sprite.material;
  sprite.material = material;
  old.map?.dispose();
  old.dispose();
  sprite.scale.set((width / 64) * 0.12 * factor, 0.12 * factor, 1);
  sprite.userData.shownText = shown;
  sprite.userData.labelOpts = opts;
  trackLabel(sprite);
}

onCanvasLang(() => {
  for (const sprite of [...liveLabels]) {
    const shown = canvasText(sprite.userData.labelText as string);
    if (shown !== sprite.userData.shownText) repaintLabel(sprite, shown, sprite.userData.labelOpts as LabelOpts, sprite.scale.y / 0.12);
  }
});

/** Cập nhật chữ của nhãn (vẽ lại canvas) */
export function setLabelText(sprite: THREE.Sprite, text: string, opts: { color?: string; bg?: string; size?: number } = {}): void {
  if (sprite.userData.labelText === text) return;
  sprite.userData.labelText = text;
  repaintLabel(sprite, canvasText(text), opts, 1);
}

/** Màn hình hiển thị số (đồng hồ hiện số, đồng hồ đo điện) */
export function makeDisplay(width: number, height: number): { mesh: THREE.Mesh; set(text: string, color?: string): void } {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  let last = '';
  const set = (text: string, color = '#22d3ee'): void => {
    if (text === last) return;
    last = text;
    // Nền LCD tối có ánh xanh, viền trong
    const g = ctx.createLinearGradient(0, 0, 0, 192);
    g.addColorStop(0, '#0d1b24');
    g.addColorStop(1, '#05090d');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 506, 186);
    ctx.font = 'bold 92px Consolas, "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Đoạn số mờ "8" phía sau như LCD 7 đoạn thật
    ctx.fillStyle = 'rgba(148,163,184,0.08)';
    ctx.fillText(text.replace(/[0-9]/g, '8'), 256, 100);
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = color;
    ctx.fillText(text, 256, 100);
    ctx.shadowBlur = 0;
    tex.needsUpdate = true;
  };
  set('0.000');
  return { mesh, set };
}

/** Màu mặt bàn đá epoxy: giao diện sáng / tối (tối hơn một chút cho dịu mắt trên nền tối) */
export const BENCH_TOP_LIGHT = '#4a5058';
export const BENCH_TOP_DARK = '#3a4048';

/**
 * Đổi màu mặt bàn theo giao diện. Đầu vào: gốc cảnh, dark = giao diện tối (không bật tương phản cao).
 * Chỉ đổi vật có userData.isBenchTop (makeBench gắn sẵn), không đụng dụng cụ / hóa chất.
 */
export function toneBench(root: THREE.Object3D, dark: boolean): void {
  root.traverse((o) => {
    if (o.userData.isBenchTop && o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) o.material.color.set(dark ? BENCH_TOP_DARK : BENCH_TOP_LIGHT);
  });
  // Tường, tủ, gạch ốp, cửa sổ… của phòng thí nghiệm
  toneRoom(root, dark);
}

/**
 * Bàn thí nghiệm trong phòng thí nghiệm (dùng chung mọi cảnh): mặt đá epoxy, tủ dưới, tường ốp gạch, kệ hóa chất
 * (engines/labRoom.ts). Giữ tên cũ để mọi bộ dựng cảnh không phải đổi.
 */
export function makeBench(width = 4, depth = 2.2): THREE.Group {
  return makeLabRoom(width, depth);
}

/** Vòng đánh dấu điểm gắn (nhấp nháy khi đang chờ gắn) */
export function makeSnapMarker(): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.TorusGeometry(0.16, 0.018, 8, 32),
    new THREE.MeshBasicMaterial({ color: '#22c55e', transparent: true, opacity: 0.85 })
  );
  m.rotation.x = Math.PI / 2;
  return m;
}

/** Hạt bọt khí (InstancedMesh để chỉ tốn 1 draw call) */
export function makeBubbles(count: number, radius: number, height: number): { mesh: THREE.InstancedMesh; tick(dt: number, rate: number): void } {
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.012, 6, 4), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7 }), count);
  const ys = new Float32Array(count);
  const xs = new Float32Array(count);
  const zs = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    ys[i] = Math.random() * height;
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * radius;
    xs[i] = Math.cos(a) * r;
    zs[i] = Math.sin(a) * r;
  }
  const m4 = new THREE.Matrix4();
  const tick = (dt: number, rate: number): void => {
    const visible = Math.floor(count * Math.min(1, rate));
    mesh.count = visible;
    for (let i = 0; i < visible; i++) {
      ys[i] += dt * (0.15 + (i % 5) * 0.04);
      if (ys[i] > height) ys[i] = 0;
      m4.makeTranslation(xs[i], ys[i], zs[i]);
      mesh.setMatrixAt(i, m4);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  tick(0, 0);
  return { mesh, tick };
}

/** Giải phóng triệt để bộ nhớ GPU của một cây đối tượng */
export function disposeObject(root: THREE.Object3D): void {
  root.traverse((o) => {
    // InstancedMesh giữ thêm bộ đệm ma trận/màu theo từng bản sao trên GPU → phải gọi dispose() riêng
    if (o instanceof THREE.InstancedMesh) o.dispose();
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const m = (mesh as { material?: THREE.Material | THREE.Material[] }).material;
    const list = Array.isArray(m) ? m : m ? [m] : [];
    for (const mm of list) {
      for (const v of Object.values(mm)) if (v instanceof THREE.Texture) v.dispose();
      if (mm instanceof THREE.ShaderMaterial) for (const u of Object.values(mm.uniforms)) if (u.value instanceof THREE.Texture) u.value.dispose();
      mm.dispose();
    }
  });
}

/** Nội suy tuyến tính có giới hạn */
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * Math.min(1, Math.max(0, t));

/** Bộ đếm hoạt cảnh: chạy từ 0 → 1 trong durationMs */
export class Anim {
  value = 0;
  private dur = 0;
  private running = false;
  start(ms: number): void {
    this.dur = Math.max(1, ms) / 1000;
    this.value = 0;
    this.running = ms > 0;
    if (ms <= 0) this.value = 1;
  }
  reset(): void {
    this.value = 0;
    this.running = false;
  }
  tick(dt: number): number {
    if (this.running) {
      noteSceneMotion();
      this.value = Math.min(1, this.value + dt / this.dur);
      if (this.value >= 1) this.running = false;
    }
    return this.value;
  }
  get active(): boolean {
    return this.running;
  }
}
