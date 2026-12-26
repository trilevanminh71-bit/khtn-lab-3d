/**
 * engines/labEquipment.ts — Dụng cụ thí nghiệm "như thật" dựng bằng hình học thủ tục (Lathe / Extrude / Tube), 0 KB mô hình tải về.
 *
 * Đầu vào : kích thước (đơn vị cảnh), chữ in (vạch chia, nhãn), màu chất lỏng.
 * Đầu ra  : nhóm THREE.Group + tay cầm điều khiển (mực chất lỏng, khóa burette, lò xo giãn, đèn cồn cháy…).
 * Ý nghĩa : tỉ lệ theo dụng cụ thật trong phòng thực hành THPT — cốc có mỏ rót và miệng loe, bình nón cổ hẹp,
 *           burette có khóa và vạch 0 ở trên, giá sắt đế gang + khớp nối + kẹp, kính hiển vi có mâm vật kính và ốc sơ/vi cấp,
 *           đồng hồ MC964 có ổ cắm A/B, cổng quang điện chữ U có mắt phát/thu.
 * Hiệu năng: thành thủy tinh là MỘT mặt xoay khép kín (ngoài + trong) nên chỉ 1 lệnh vẽ; vạch chia là kết cấu canvas dùng chung;
 *           số phân đoạn vừa phải (24–32) để máy yếu vẫn mượt.
 */
import * as THREE from 'three';
import { canvasText } from '../core/canvasI18n';
import { noteSceneMotion } from '../core/sceneMotion';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { localizedTexture,
  RO_GLASS,
  RO_LIQUID,
  RO_PRINT,
  blackPlastic,
  borosilicate,
  bottleLabelTexture,
  canvasTexture,
  chrome,
  contactShadowTexture,
  ghsFor,
  liquidMaterial,
  paintedMetal,
  plastic,
  rubber,
  scaleTexture,
  steel,
  type ScaleSpec
} from './labMaterials';

/** Vật trang trí không nhận chạm (bóng, vạch in) — tia chọn bỏ qua để không "bắt nhầm" vật */
export function noPick(o: THREE.Object3D): THREE.Object3D {
  o.traverse((c) => {
    c.raycast = () => undefined;
  });
  return o;
}

/** Bóng tiếp xúc mềm hình elip dưới chân dụng cụ (giả AO, chạy cả mức Nhẹ) */
export function contactShadow(w: number, d: number, opacity = 0.5): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ color: '#000000', map: contactShadowTexture(), transparent: true, opacity, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.0015;
  m.renderOrder = 0;
  m.userData.contactShadow = true;
  noPick(m);
  return m;
}

/* ------------------------------------------------------------------ */
/* Thành thủy tinh & chất lỏng                                         */
/* ------------------------------------------------------------------ */

type Pt = [number, number];

/** Bán kính nội suy tuyến tính theo độ cao y trên một mặt cắt [r, y] (y tăng dần) */
export function radiusAt(profile: Pt[], y: number): number {
  if (y <= profile[0][1]) return profile[0][0];
  for (let i = 1; i < profile.length; i++) {
    const [r1, y1] = profile[i];
    const [r0, y0] = profile[i - 1];
    if (y <= y1) return r0 + ((r1 - r0) * (y - y0)) / Math.max(1e-6, y1 - y0);
  }
  return profile[profile.length - 1][0];
}

/**
 * Mặt cắt khép kín của thành thủy tinh dày t: đi lên mặt ngoài → bo miệng → đi xuống mặt trong.
 * outer: [r, y] từ đáy (y = 0) lên miệng; đáy dày bottomT.
 */
function shellPoints(outer: Pt[], t: number, bottomT: number): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, 0)];
  for (const [r, y] of outer) pts.push(new THREE.Vector2(r, y));
  const [rTop, yTop] = outer[outer.length - 1];
  // Miệng bo tròn (vành dày như thủy tinh thật)
  pts.push(new THREE.Vector2(rTop - t * 0.15, yTop + t * 0.55));
  pts.push(new THREE.Vector2(rTop - t * 0.85, yTop + t * 0.55));
  for (let i = outer.length - 1; i >= 1; i--) {
    const [r, y] = outer[i];
    pts.push(new THREE.Vector2(Math.max(0.001, r - t), Math.max(bottomT, y)));
  }
  pts.push(new THREE.Vector2(Math.max(0.001, outer[0][0] - t), bottomT));
  pts.push(new THREE.Vector2(0, bottomT));
  return pts;
}

/** Thành thủy tinh xoay; spout > 0 → kéo mép miệng ra thành mỏ rót ở hướng +x */
export function glassShell(outer: Pt[], t: number, bottomT: number, segs = 32, spout = 0): THREE.Mesh {
  const geo = new THREE.LatheGeometry(shellPoints(outer, t, bottomT), segs);
  if (spout > 0) {
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const top = outer[outer.length - 1][1];
    const band = top * 0.16;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const phi = Math.atan2(x, z);
      const d = Math.abs(Math.atan2(Math.sin(phi - Math.PI / 2), Math.cos(phi - Math.PI / 2)));
      const k = Math.exp(-((d / 0.3) ** 2)) * THREE.MathUtils.smoothstep(y, top - band, top + t);
      if (k <= 0.001) continue;
      const s = 1 + spout * k;
      pos.setXYZ(i, x * s, y + spout * 0.25 * k * top * 0.1, z * s);
    }
    geo.computeVertexNormals();
  }
  const m = new THREE.Mesh(geo, borosilicate());
  m.renderOrder = RO_GLASS;
  m.castShadow = true;
  return m;
}

/**
 * Khối chất lỏng theo mặt cắt trong của bình, có MẶT KHUM (chất lỏng dâng nhẹ sát thành như nước thật).
 * setLevel(h): độ cao mặt thoáng (đơn vị cảnh, tính từ đáy trong). Cập nhật đỉnh tại chỗ — không cấp phát mới mỗi khung.
 */
export class LiquidFill {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshPhysicalMaterial;
  private level = -1;
  private readonly wallPts = 9;
  private readonly segs: number;
  constructor(private readonly inner: Pt[], color: string, opacity = 0.78, segs = 28, base = 0) {
    this.segs = segs;
    this.material = liquidMaterial(color, opacity);
    this.material.userData.liquid = true;
    const n = this.wallPts + 6;
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i < n; i++) pts.push(new THREE.Vector2(0.01, i * 0.01));
    this.mesh = new THREE.Mesh(new THREE.LatheGeometry(pts, segs), this.material);
    this.mesh.renderOrder = RO_LIQUID;
    this.mesh.position.y = base;
    this.material.userData.thickness = inner[0][0] * 1.6;
    this.setLevel(inner[inner.length - 1][1] * 0.5);
  }
  /** Độ cao tối đa có thể chứa */
  get maxLevel(): number {
    return this.inner[this.inner.length - 1][1];
  }
  setLevel(h: number): void {
    const hh = Math.max(0, Math.min(this.maxLevel, h));
    if (Math.abs(hh - this.level) < 0.0004) return;
    this.level = hh;
    this.mesh.visible = hh > 0.002;
    if (!this.mesh.visible) return;
    const prof: Pt[] = [[0, 0]];
    prof.push([radiusAt(this.inner, 0), 0]);
    for (let j = 1; j <= this.wallPts; j++) {
      const y = (hh * j) / this.wallPts;
      prof.push([radiusAt(this.inner, y), y]);
    }
    const rTop = radiusAt(this.inner, hh);
    const m = Math.min(hh * 0.35, rTop * 0.09, 0.012);
    prof.push([rTop * 0.93, hh - m * 0.55], [rTop * 0.72, hh - m * 0.86], [rTop * 0.4, hh - m * 0.97], [0, hh - m]);
    const pos = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const P = prof.length;
    for (let i = 0; i <= this.segs; i++) {
      const phi = (i / this.segs) * Math.PI * 2;
      const s = Math.sin(phi);
      const c = Math.cos(phi);
      for (let j = 0; j < P; j++) pos.setXYZ(i * P + j, prof[j][0] * s, prof[j][1], prof[j][0] * c);
    }
    pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
    this.mesh.geometry.computeBoundingSphere();
  }
  get height(): number {
    return this.level;
  }
}

/** Dải vạch chia in trên thành (mảnh trụ hở quay về phía người xem) */
export function scalePrint(radius: number, y0: number, height: number, spec: ScaleSpec, arc = 0.55, facing = 0): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(radius, radius, height, 12, 1, true, facing - arc / 2, arc);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: scaleTexture(spec), transparent: true, depthWrite: false, roughness: 0.5 }));
  m.position.y = y0 + height / 2;
  m.renderOrder = RO_PRINT;
  noPick(m);
  return m;
}

/* ------------------------------------------------------------------ */
/* Dụng cụ thủy tinh                                                    */
/* ------------------------------------------------------------------ */

export interface Vessel {
  group: THREE.Group;
  glass: THREE.Mesh;
  liquid: LiquidFill;
  /** Đặt mực theo tỉ lệ 0..1 dung tích */
  setFill(frac: number): void;
  /** Điểm miệng rót (toạ độ cục bộ) — dùng cho hoạt cảnh rót */
  mouth: THREE.Vector3;
}

/** Cốc thủy tinh có mỏ rót (beaker): r bán kính, h cao (tỉ lệ thật H ≈ 1,4·D), ml dung tích in trên thành */
export function makeBeaker(r = 0.17, h = 0.46, ml = 250, color = '#e0f2fe'): Vessel {
  const group = new THREE.Group();
  const t = Math.max(0.006, r * 0.045);
  const outer: Pt[] = [[r * 0.94, 0], [r, r * 0.08], [r, h]];
  const glass = glassShell(outer, t, t * 1.6, 32, 0.13);
  const inner: Pt[] = [[r * 0.94 - t, 0], [r - t, r * 0.08], [r - t, h - t]];
  const liquid = new LiquidFill(inner, color, 0.78, 28, t * 1.6);
  const step = ml >= 250 ? 50 : ml >= 100 ? 20 : 10;
  const print = scalePrint(r + 0.0015, h * 0.15, h * 0.62, { from: step, to: ml * 0.8, minor: step / 2, major: step, labelEvery: step, title: `${ml} mL` }, 0.62, -0.25);
  group.add(liquid.mesh, glass, print, contactShadow(r * 2.6, r * 2.6, 0.45));
  return {
    group,
    glass,
    liquid,
    setFill: (f) => liquid.setLevel(f * (h - t * 1.6 - 0.01)),
    mouth: new THREE.Vector3(r * 1.12, h, 0)
  };
}

/** Bình nón (Erlenmeyer): đáy rộng, cổ hẹp có vành */
export function makeErlenmeyer(r = 0.17, h = 0.4, ml = 250, color = '#fefce8'): Vessel {
  const group = new THREE.Group();
  const t = Math.max(0.005, r * 0.04);
  const neckR = r * 0.3;
  const outer: Pt[] = [[r * 0.93, 0], [r, r * 0.12], [neckR * 1.05, h * 0.72], [neckR, h * 0.8], [neckR, h]];
  const glass = glassShell(outer, t, t * 1.8, 32, 0);
  // Vành miệng dày (bead)
  const lip = new THREE.Mesh(new THREE.TorusGeometry(neckR + t * 0.3, t * 0.9, 8, 28), borosilicate());
  lip.rotation.x = Math.PI / 2;
  lip.position.y = h;
  lip.renderOrder = RO_GLASS;
  const inner: Pt[] = outer.map(([rr, y]) => [Math.max(0.002, rr - t), y]);
  const liquid = new LiquidFill(inner, color, 0.8, 28, t * 1.8);
  const print = scalePrint(r * 0.86, h * 0.1, h * 0.36, { from: 50, to: ml * 0.6, minor: 25, major: 50, labelEvery: 50, title: `${ml} mL` }, 0.5, -0.1);
  // Dải in phải khớp mặt nghiêng của bình → nghiêng nhẹ theo thành
  print.scale.set(1, 1, 1);
  group.add(liquid.mesh, glass, lip, print, contactShadow(r * 2.6, r * 2.6, 0.45));
  return { group, glass, liquid, setFill: (f) => liquid.setLevel(f * h * 0.7), mouth: new THREE.Vector3(0, h, 0) };
}

/** Ống nghiệm đáy tròn có vành loe */
export function makeTestTube(r = 0.036, h = 0.36, color = '#e2e8f0'): Vessel {
  const group = new THREE.Group();
  const t = Math.max(0.0025, r * 0.07);
  const outer: Pt[] = [];
  for (let i = 0; i <= 5; i++) {
    const a = (i / 5) * (Math.PI / 2);
    outer.push([Math.sin(a) * r + 0.0001, r - Math.cos(a) * r]);
  }
  outer.push([r, h - 0.01], [r * 1.12, h]);
  const glass = glassShell(outer, t, t, 20, 0);
  const inner: Pt[] = outer.map(([rr, y]) => [Math.max(0.0015, rr - t), y]);
  const liquid = new LiquidFill(inner, color, 0.85, 18, t);
  group.add(liquid.mesh, glass);
  return { group, glass, liquid, setFill: (f) => liquid.setLevel(f * (h - 0.02)), mouth: new THREE.Vector3(0, h, 0) };
}

/** Ống đong: đế nhựa lục giác, thân cao hẹp, mỏ rót */
export function makeGradCylinder(r = 0.05, h = 0.6, ml = 100, color = '#e0f2fe'): Vessel {
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 2.1, r * 2.3, 0.03, 6), plastic('#1d4ed8', 0.5));
  base.position.y = 0.015;
  base.castShadow = true;
  const t = Math.max(0.003, r * 0.07);
  const outer: Pt[] = [[r, 0], [r, h]];
  const glass = glassShell(outer, t, t * 2, 24, 0.2);
  glass.position.y = 0.03;
  const liquid = new LiquidFill(outer.map(([rr, y]) => [rr - t, y]), color, 0.8, 20, 0.03 + t * 2);
  const print = scalePrint(r + 0.001, 0.03 + h * 0.08, h * 0.84, { from: 0, to: ml, minor: ml / 50, major: ml / 10, labelEvery: ml / 5, title: `${ml} mL`, color: 'rgba(20,40,90,0.95)' }, 0.9, -0.3);
  group.add(base, liquid.mesh, glass, print, contactShadow(r * 5, r * 5, 0.45));
  return { group, glass, liquid, setFill: (f) => liquid.setLevel(f * h * 0.95), mouth: new THREE.Vector3(r * 1.2, h + 0.03, 0) };
}

/* ------------------------------------------------------------------ */
/* Chai hóa chất có nhãn GHS                                           */
/* ------------------------------------------------------------------ */

export interface ReagentBottle {
  group: THREE.Group;
  liquid: LiquidFill;
  cap: THREE.Object3D;
  /** Toạ độ cục bộ của miệng chai */
  mouth: THREE.Vector3;
}

/**
 * Chai thủy tinh cổ hẹp đựng dung dịch (chai nâu cho chất dễ phân hủy bởi ánh sáng: KMnO₄, AgNO₃, H₂O₂, iodine).
 * Nhãn tiếng Việt in công thức, tên IUPAC, nồng độ và kí hiệu GHS suy từ công thức.
 */
export function makeReagentBottle(formula: string, name: string, conc: string, liquidColor: string, opts: { scale?: number; amber?: boolean; hazards?: string[] } = {}): ReagentBottle {
  const s = opts.scale ?? 1;
  const group = new THREE.Group();
  const r = 0.1 * s;
  const h = 0.3 * s;
  const amber = opts.amber ?? /KMnO|AgNO|H₂O₂|iodine|I₂/i.test(formula + name);
  const outer: Pt[] = [[r * 0.95, 0], [r, r * 0.1], [r, h * 0.72], [r * 0.82, h * 0.82], [r * 0.4, h * 0.9], [r * 0.36, h]];
  const glass = glassShell(outer, r * 0.05, r * 0.08, 28, 0);
  if (amber) {
    const gm = glass.material as THREE.MeshPhysicalMaterial;
    gm.color.set('#7a3b0c');
    gm.opacity = 0.55;
  }
  const inner: Pt[] = outer.slice(0, 4).map(([rr, y]) => [rr - r * 0.05, y]);
  const liquid = new LiquidFill(inner, liquidColor, amber ? 0.9 : 0.7, 24, r * 0.08);
  liquid.setLevel(h * 0.62);
  const cap = new THREE.Group();
  const capBody = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.44, r * 0.44, h * 0.16, 24), plastic(amber ? '#1f2937' : '#0f766e', 0.55));
  capBody.castShadow = true;
  const ridges = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.455, r * 0.455, h * 0.11, 24, 1, true), blackPlastic());
  cap.add(capBody, ridges);
  cap.position.y = h + h * 0.06;
  const ghs = ghsFor(`${formula} ${name}`, opts.hazards ?? []);
  const labelMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 1.004, r * 1.004, h * 0.42, 24, 1, true, -1.15, 2.3),
    new THREE.MeshStandardMaterial({ map: bottleLabelTexture(formula, name, conc, ghs, amber ? '#7c2d12' : '#0f766e'), roughness: 0.85 })
  );
  labelMesh.position.y = h * 0.38;
  labelMesh.renderOrder = RO_PRINT;
  group.add(liquid.mesh, glass, labelMesh, cap, contactShadow(r * 2.8, r * 2.8, 0.5));
  return { group, liquid, cap, mouth: new THREE.Vector3(0, h, 0) };
}

/* ------------------------------------------------------------------ */
/* Giá sắt, kẹp, burette                                                */
/* ------------------------------------------------------------------ */

export interface RetortStand {
  group: THREE.Group;
  /** Thêm khớp nối + kẹp ở độ cao y, vươn ra tới reach theo +z; ôm vật bán kính holdR. Trả về điểm kẹp (cục bộ). */
  addClamp(y: number, reach: number, holdR: number): THREE.Vector3;
}

/** Giá sắt: đế gang sơn tĩnh điện (vát cạnh), trụ inox, khớp nối (boss head) có vít vặn, kẹp có đệm cao su */
export function makeRetortStand(rodH = 1.9, baseW = 0.36, baseD = 0.5, rodZ = -0.17): RetortStand {
  const group = new THREE.Group();
  const shape = new THREE.Shape();
  const w = baseW / 2;
  const d = baseD / 2;
  const rr = 0.03;
  shape.moveTo(-w + rr, -d);
  shape.lineTo(w - rr, -d);
  shape.quadraticCurveTo(w, -d, w, -d + rr);
  shape.lineTo(w, d - rr);
  shape.quadraticCurveTo(w, d, w - rr, d);
  shape.lineTo(-w + rr, d);
  shape.quadraticCurveTo(-w, d, -w, d - rr);
  shape.lineTo(-w, -d + rr);
  shape.quadraticCurveTo(-w, -d, -w + rr, -d);
  const baseGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 4 });
  baseGeo.rotateX(Math.PI / 2);
  baseGeo.translate(0, 0.038, 0);
  const base = new THREE.Mesh(baseGeo, paintedMetal('#2e3640', 0.62));
  base.castShadow = true;
  base.receiveShadow = true;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, rodH, 16), steel());
  rod.position.set(0, rodH / 2 + 0.03, rodZ);
  rod.castShadow = true;
  // Ren vít cắm trụ vào đế
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.03, 16), steel('#9aa3ad'));
  foot.position.set(0, 0.052, rodZ);
  group.add(base, rod, foot, contactShadow(baseW * 1.25, baseD * 1.15, 0.5));
  const bossMat = paintedMetal('#1f2328', 0.4);
  const knobMat = chrome('#d7dde3');
  const padMat = rubber('#3a2f28');
  const armMat = steel('#c3cbd4', 0.25);
  return {
    group,
    addClamp(y, reach, holdR) {
      const boss = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.05, 0.05, 2, 0.008), bossMat);
      boss.position.set(0, y, rodZ);
      boss.castShadow = true;
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.05, 8), knobMat);
      screw.rotation.z = Math.PI / 2;
      screw.position.set(0.045, y, rodZ);
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 12), bossMat);
      knob.rotation.z = Math.PI / 2;
      knob.position.set(0.07, y, rodZ);
      const len = Math.max(0.02, reach - rodZ - holdR);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, len, 10), armMat);
      arm.rotation.x = Math.PI / 2;
      arm.position.set(0, y, rodZ + len / 2 + 0.02);
      arm.castShadow = true;
      // Hai má kẹp cong ôm vật, lót cao su
      const jaw = new THREE.TorusGeometry(holdR + 0.006, 0.007, 6, 16, Math.PI * 0.8);
      for (const side of [-1, 1]) {
        const j = new THREE.Mesh(jaw, armMat);
        j.rotation.set(Math.PI / 2, 0, side > 0 ? -Math.PI * 0.1 : Math.PI * 1.1);
        j.position.set(0, y, reach);
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.025, 0.02), padMat);
        pad.position.set(side * (holdR + 0.002), y, reach);
        group.add(j, pad);
      }
      group.add(boss, screw, knob, arm);
      return new THREE.Vector3(0, y, reach);
    }
  };
}

export interface Burette {
  group: THREE.Group;
  liquid: LiquidFill;
  /** Khóa: nhóm tay vặn (xoay quanh trục x) */
  stopcock: THREE.Group;
  /** Độ mở khóa 0..1 (xoay mượt trong tick) */
  setValve(open: number): void;
  tick(dt: number): void;
  /** Toạ độ cục bộ của đầu vòi nhỏ giọt */
  tipY: number;
}

/**
 * Burette 50 mL: ống thủy tinh dài, vạch 0 ở TRÊN (đọc từ trên xuống), khóa PTFE xanh, vòi vuốt nhọn.
 * Gốc toạ độ = đầu vòi; ống chạy lên trên tới tipToTop.
 */
export function makeBurette(len = 1.1, r = 0.026, titrantColor = '#7e22ce'): Burette {
  const group = new THREE.Group();
  const cockY = 0.07;
  const tubeY0 = cockY + 0.04;
  const t = r * 0.14;
  const outer: Pt[] = [[r * 0.35, 0], [r, 0.03], [r, len], [r * 1.12, len + 0.01]];
  const tube = glassShell(outer, t, 0.004, 20, 0);
  tube.position.y = tubeY0;
  const liquid = new LiquidFill(
    [[r * 0.3, 0], [r - t, 0.03], [r - t, len - 0.01]],
    titrantColor,
    0.88,
    16,
    tubeY0 + 0.004
  );
  // Vạch chia 0 → 50 mL từ trên xuống (vùng chia chiếm 90 % thân ống)
  const print = scalePrint(r + 0.0012, tubeY0 + len * 0.06, len * 0.9, { from: 50, to: 0, minor: 1, major: 5, labelEvery: 5, title: 'mL' }, 1.0, -0.5);
  // Thân khóa (ống ngang) + vòi nhọn bằng thủy tinh
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.07, 12), borosilicate({ opacity: 0.12 }));
  barrel.rotation.z = Math.PI / 2;
  barrel.position.y = cockY;
  barrel.renderOrder = RO_GLASS;
  const stem = glassShell([[0.0025, 0], [0.006, 0.05], [0.008, cockY + 0.045]], 0.0015, 0.002, 12, 0);
  // Tay vặn PTFE: chốt + cánh dẹt; xoay 90° = mở
  const stopcock = new THREE.Group();
  stopcock.position.set(0.04, cockY, 0);
  const plug = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.02, 12), plastic('#1d4ed8', 0.35));
  plug.rotation.z = Math.PI / 2;
  const wing = new THREE.Mesh(new RoundedBoxGeometry(0.012, 0.075, 0.018, 2, 0.004), plastic('#1d4ed8', 0.35));
  wing.position.x = 0.012;
  wing.castShadow = true;
  stopcock.add(plug, wing);
  const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.012, 10), plastic('#1e3a8a', 0.4));
  nut.rotation.z = Math.PI / 2;
  nut.position.set(-0.04, cockY, 0);
  group.add(liquid.mesh, tube, print, barrel, stem, stopcock, nut);
  let want = 0;
  let cur = 0;
  return {
    group,
    liquid,
    stopcock,
    setValve: (o) => {
      want = Math.max(0, Math.min(1, o));
    },
    tick: (dt) => {
      if (Math.abs(want - cur) > 0.01) noteSceneMotion();
      cur += (want - cur) * Math.min(1, dt * 9);
      stopcock.rotation.x = cur * (Math.PI / 2);
    },
    tipY: 0
  };
}

/* ------------------------------------------------------------------ */
/* Nhiệt kế, đèn cồn                                                    */
/* ------------------------------------------------------------------ */

/** Nhiệt kế rượu −10…110 °C: ống thủy tinh dẹt có thang in, bầu và cột đỏ */
export function makeThermometer(len = 0.6): { group: THREE.Group; setTemp(t: number): void } {
  const group = new THREE.Group();
  const backing = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, len, 10), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.3, transparent: true, opacity: 0.85 }));
  backing.position.y = len / 2 + 0.02;
  const glass = glassShell([[0.016, 0], [0.016, len]], 0.003, 0.003, 14, 0);
  glass.position.y = 0.02;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.017, 14, 10), new THREE.MeshPhysicalMaterial({ color: '#dc2626', roughness: 0.15, clearcoat: 1 }));
  bulb.scale.y = 1.4;
  bulb.position.y = 0.02;
  const colMat = new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#5f0d0d', roughness: 0.3 });
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 1, 8), colMat);
  const print = scalePrint(0.0175, 0.06, len * 0.86, { from: -10, to: 110, minor: 2, major: 10, labelEvery: 20, title: '°C', color: 'rgba(15,23,42,0.95)' }, 1.2, 0);
  group.add(backing, col, bulb, glass, print);
  const setTemp = (tC: number): void => {
    const f = Math.max(0, Math.min(1, (tC + 10) / 120));
    const h = 0.04 + f * len * 0.86;
    col.scale.y = h;
    col.position.y = 0.02 + h / 2;
  };
  setTemp(25);
  return { group, setTemp };
}

/** Đèn cồn: thân thủy tinh, cổ kim loại, bấc vải, ngọn lửa xanh lõi vàng nhấp nháy (cộng màu, không đổ bóng) */
export function makeSpiritLamp(scale = 1): { group: THREE.Group; fuel: LiquidFill; flame: THREE.Group; cap: THREE.Mesh; setLit(on: boolean): void; tick(dt: number): void } {
  const s = scale;
  const group = new THREE.Group();
  const outer: Pt[] = [[0.07 * s, 0], [0.085 * s, 0.03 * s], [0.08 * s, 0.075 * s], [0.03 * s, 0.11 * s], [0.026 * s, 0.12 * s]];
  const body = glassShell(outer, 0.005 * s, 0.008 * s, 28, 0);
  const fuel = new LiquidFill(outer.slice(0, 3).map(([r, y]) => [r - 0.005 * s, y]), '#dbeafe', 0.55, 24, 0.008 * s);
  fuel.setLevel(0.05 * s);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * s, 0.028 * s, 0.025 * s, 16), chrome('#c8a96a'));
  collar.position.y = 0.13 * s;
  const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.007 * s, 0.008 * s, 0.025 * s, 8), new THREE.MeshStandardMaterial({ color: '#efe6d2', roughness: 1 }));
  wick.position.y = 0.152 * s;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.027 * s, 0.03 * s, 0.045 * s, 18), borosilicate({ opacity: 0.15 }));
  cap.position.y = 0.155 * s;
  cap.renderOrder = RO_GLASS;
  const flame = new THREE.Group();
  const outerF = new THREE.Mesh(new THREE.SphereGeometry(0.02 * s, 12, 10), new THREE.MeshBasicMaterial({ color: '#4f8dff', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  outerF.scale.set(1, 2.6, 1);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.011 * s, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  core.scale.set(1, 2.2, 1);
  core.position.y = 0.012 * s;
  flame.add(outerF, core);
  flame.position.y = 0.19 * s;
  flame.visible = false;
  noPick(flame);
  flame.userData.bloom = true;
  group.add(fuel.mesh, body, collar, wick, cap, flame, contactShadow(0.24 * s, 0.24 * s, 0.45));
  let t = 0;
  return {
    group,
    fuel,
    flame,
    cap,
    setLit: (on) => {
      flame.visible = on;
    },
    tick: (dt) => {
      if (!flame.visible) return;
      t += dt;
      flame.scale.set(1 + Math.sin(t * 21) * 0.06, 1 + Math.sin(t * 13) * 0.1 + Math.sin(t * 31) * 0.04, 1 + Math.cos(t * 19) * 0.06);
      flame.rotation.z = Math.sin(t * 3.1) * 0.05;
    }
  };
}

/* ------------------------------------------------------------------ */
/* Vật lí: cổng quang điện, đồng hồ MC964, lò xo, lực kế, thước, bi   */
/* ------------------------------------------------------------------ */

/** Cổng quang điện chữ U (nhựa ABS), mắt phát hồng ngoại & mắt thu đối diện, đèn LED, dây cáp ra sau */
export function makePhotogateBody(color: string, height = 0.32, gap = 0.265, beamY = 0): THREE.Group {
  const g = new THREE.Group();
  const w = gap / 2 + 0.035;
  const yb = beamY - 0.1;
  const yt = yb + height;
  const shape = new THREE.Shape();
  shape.moveTo(-w, yb);
  shape.lineTo(-gap / 2, yb);
  shape.lineTo(-gap / 2, yt - 0.04);
  shape.lineTo(gap / 2, yt - 0.04);
  shape.lineTo(gap / 2, yb);
  shape.lineTo(w, yb);
  shape.lineTo(w, yt);
  shape.lineTo(-w, yt);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: 2 });
  geo.translate(0, 0, -0.015);
  geo.rotateY(-Math.PI / 2);
  const body = new THREE.Mesh(geo, plastic(color, 0.4));
  body.castShadow = true;
  const eyeM = new THREE.MeshStandardMaterial({ color: '#0b0d10', roughness: 0.2 });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 12), eyeM);
    eye.rotation.x = Math.PI / 2;
    eye.position.set(0, beamY, side * (gap / 2 - 0.003));
    g.add(eye);
  }
  const cable = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, yt, -gap / 4), new THREE.Vector3(0, yt + 0.05, -gap / 2), new THREE.Vector3(-0.06, yt + 0.02, -w - 0.08)]), 12, 0.005, 6),
    rubber('#15171a')
  );
  g.add(body, cable);
  return g;
}

/** Vỏ đồng hồ đo thời gian hiện số MC964: hộp nhựa bo cạnh, mặt máy in chữ, ổ cắm A/B, núm chọn MODE, nút RESET */
export function makeTimerCase(w = 0.62, h = 0.3, d = 0.28): { group: THREE.Group; reset: THREE.Mesh; knob: THREE.Group; displayPos: THREE.Vector3; pressReset(): void; tick(dt: number): void } {
  const group = new THREE.Group();
  const shell = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, 0.025), plastic('#e9ecef', 0.45));
  shell.castShadow = true;
  shell.receiveShadow = true;
  const face = localizedTexture(`mc964:${w}:${h}`, 512, 256, (ctx) => {
    ctx.fillStyle = '#2d4f7c';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#e8eef6';
    ctx.font = 'bold 22px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`MC-964  ${canvasText('ĐỒNG HỒ ĐO THỜI GIAN HIỆN SỐ')}`, 14, 26, 484);
    ctx.font = '15px "Segoe UI", Arial, sans-serif';
    ctx.fillText('MODE', 388, 210);
    ctx.fillText('A   B   A+B   A↔B   T', 330, 140);
    ctx.fillText(`${canvasText('THANG ĐO')}  9,999 s  ·  99,99 s`, 16, 242);
    ctx.fillText('RESET', 402, 70);
    ctx.fillStyle = '#0c1118';
    ctx.fillRect(12, 46, 296, 150);
    ctx.strokeStyle = '#9fb3c8';
    ctx.lineWidth = 3;
    ctx.strokeRect(12, 46, 296, 150);
    // Ổ cắm A, B
    for (const [x, l] of [[330, 'A'], [460, 'B']] as const) {
      ctx.fillStyle = '#e8eef6';
      ctx.fillText(l, x - 4, 104);
    }
  });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.94, h * 0.86), new THREE.MeshStandardMaterial({ map: face, roughness: 0.45 }));
  panel.position.z = d / 2 + 0.0015;
  const reset = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.02, 18), plastic('#dc2626', 0.35));
  reset.rotation.x = Math.PI / 2;
  reset.position.set(w * 0.3, h * 0.18, d / 2 + 0.01);
  const knob = new THREE.Group();
  const kb = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.024, 20), blackPlastic());
  kb.rotation.x = Math.PI / 2;
  const pointer = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.022, 0.004), new THREE.MeshBasicMaterial({ color: '#f8fafc' }));
  pointer.position.set(0, 0.012, 0.013);
  knob.add(kb, pointer);
  knob.position.set(w * 0.32, -h * 0.18, d / 2 + 0.012);
  group.add(shell, panel, reset, knob);
  for (const x of [w * 0.06, w * 0.48]) {
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 14), chrome('#c0c7cf'));
    sock.rotation.x = Math.PI / 2;
    sock.position.set(x - w * 0.02, h * 0.02, d / 2 + 0.006);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.006, 10), new THREE.MeshBasicMaterial({ color: '#050505' }));
    hole.position.set(x - w * 0.02, h * 0.02, d / 2 + 0.0125);
    group.add(sock, hole);
  }
  group.add(contactShadow(w * 1.2, d * 1.4, 0.5));
  group.children[group.children.length - 1].position.y = -h / 2 + 0.0015;
  let press = 0;
  return {
    group,
    reset,
    knob,
    displayPos: new THREE.Vector3(-w * 0.21, h * 0.04, d / 2 + 0.003),
    pressReset: () => {
      press = 1;
    },
    tick: (dt) => {
      if (press <= 0) return;
      noteSceneMotion();
      press = Math.max(0, press - dt * 5);
      reset.position.z = d / 2 + 0.01 - 0.008 * Math.sin(press * Math.PI);
    }
  };
}

/** Lò xo xoắn ốc (TubeGeometry dọc theo trục −y, dài 1) — scale.y = chiều dài thật, giãn đều như lò xo thật */
export function makeSpring(radius: number, turns: number, wire: number, color = '#c0c7cf'): THREE.Mesh {
  const pts: THREE.Vector3[] = [];
  const n = turns * 12;
  for (let i = 0; i <= n; i++) {
    const a = (i / 12) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, -i / n, Math.sin(a) * radius));
  }
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, wire, 5), steel(color, 0.25));
  m.castShadow = true;
  return m;
}

/**
 * Lực kế lò xo: ống nhựa trong có thang chia N, lò xo + kim chỉ trượt bên trong, móc treo.
 * Gốc = vòng treo trên đỉnh; setStretch(f ∈ 0..1) kéo dài lò xo và đưa móc xuống (đo được bao nhiêu thì giãn bấy nhiêu).
 */
export function makeForceMeter(len = 0.42, maxN = 5): { group: THREE.Group; hookEnd: THREE.Object3D; setStretch(f: number): void } {
  const group = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.004, 8, 18), steel('#b8c0c8'));
  ring.position.y = 0.02;
  const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.02, 18), plastic('#dc2626', 0.4));
  capTop.position.y = -0.005;
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, len, 18, 1, true), borosilicate({ opacity: 0.12, doubleSide: true }));
  tube.position.y = -len / 2 - 0.015;
  tube.renderOrder = RO_GLASS;
  const print = scalePrint(0.0265, -len - 0.005, len * 0.85, { from: maxN, to: 0, minor: maxN / 25, major: maxN / 5, labelEvery: maxN / 5, title: 'N', color: 'rgba(15,23,42,0.95)' }, 1.1, 0);
  const spring = makeSpring(0.014, 14, 0.0022);
  spring.position.y = -0.015;
  const slider = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.008, 14), plastic('#f59e0b', 0.4));
  const rodLen = len * 0.5;
  const hookEnd = new THREE.Group();
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, rodLen, 6), steel());
  rod.position.y = -rodLen / 2;
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0025, 6, 14, Math.PI * 1.5), steel());
  hook.position.y = -rodLen - 0.01;
  hookEnd.add(slider, rod, hook);
  const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.012, 18), plastic('#dc2626', 0.4));
  capBot.position.y = -len - 0.02;
  group.add(ring, capTop, spring, hookEnd, tube, print, capBot);
  const setStretch = (f: number): void => {
    const k = Math.max(0, Math.min(1, f));
    const L = 0.05 + k * len * 0.85;
    spring.scale.y = L;
    hookEnd.position.y = -0.015 - L;
  };
  setStretch(0);
  return { group, hookEnd, setStretch };
}

/** Thước nhôm in vạch mm/cm (kết cấu canvas, 1 lệnh vẽ) dài len ↔ cm xăng-ti-mét, nằm dọc trục x */
export function makeRulerBar(len: number, cm = 100, w = 0.05): THREE.Mesh {
  const tex = canvasTexture(`ruler:${cm}`, 2048, 64, (ctx) => {
    ctx.fillStyle = '#f2e7b8';
    ctx.fillRect(0, 0, 2048, 64);
    ctx.fillStyle = '#1f2937';
    ctx.font = 'bold 20px Arial, sans-serif';
    for (let i = 0; i <= cm; i++) {
      const x = 4 + (i / cm) * 2040;
      const tall = i % 10 === 0 ? 30 : i % 5 === 0 ? 20 : 12;
      ctx.fillRect(x - 1, 0, 2, tall);
      if (i % 10 === 0) ctx.fillText(String(i), Math.min(2000, x + 3), 54);
    }
  }, { aniso: 8 });
  const mats = [
    new THREE.MeshStandardMaterial({ color: '#cfd5dc', metalness: 0.6, roughness: 0.4 }),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 })
  ];
  const geo = new THREE.BoxGeometry(len, 0.008, w);
  // Nhóm mặt trên (+y) dùng kết cấu vạch; các mặt khác nhôm trơn
  geo.clearGroups();
  geo.addGroup(0, 12, 0);
  geo.addGroup(12, 6, 1);
  geo.addGroup(18, 18, 0);
  const m = new THREE.Mesh(geo, mats);
  m.receiveShadow = true;
  return m;
}

/* ------------------------------------------------------------------ */
/* Tiện ích chuyển động "như thật"                                      */
/* ------------------------------------------------------------------ */

/** Hàm làm mượt */
export const ease = {
  outCubic: (t: number): number => 1 - (1 - t) ** 3,
  inOutCubic: (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  /** Rơi xuống rồi nảy nhẹ một lần như đặt vật xuống bàn */
  outBack: (t: number): number => {
    const c1 = 1.4;
    const c3 = c1 + 1;
    return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
  }
};

/**
 * Đặt vật mềm mại: lõi 3D gán thẳng vị trí (gắn khớp, trả về chỗ cũ, nâng khi kéo) → ở đây nội suy tới vị trí đó
 * có nảy nhẹ khi hạ xuống. Không đổi API tương tác: vị trí cuối luôn đúng bằng vị trí lõi 3D đã gán.
 */
export class SoftPlace {
  private shown: THREE.Vector3;
  private from = new THREE.Vector3();
  private to = new THREE.Vector3();
  private t = 1;
  private dur = 0.3;
  private down = false;
  constructor(private readonly obj: THREE.Object3D) {
    this.shown = obj.position.clone();
    this.to.copy(obj.position);
  }
  tick(dt: number): void {
    const p = this.obj.position;
    if (p.distanceToSquared(this.shown) > 1e-10) {
      // Vị trí do lõi 3D vừa gán
      const jump = p.distanceTo(this.shown);
      if (jump > 0.03) {
        this.from.copy(this.shown);
        this.to.copy(p);
        this.down = p.y < this.shown.y - 0.01;
        this.dur = Math.min(0.45, 0.18 + jump * 0.35);
        this.t = 0;
      } else {
        this.shown.copy(p);
        this.to.copy(p);
        this.t = 1;
        return;
      }
    }
    if (this.t >= 1) return;
    noteSceneMotion();
    this.t = Math.min(1, this.t + dt / this.dur);
    const k = this.down ? ease.outBack(this.t) : ease.outCubic(this.t);
    p.lerpVectors(this.from, this.to, k);
    if (this.t >= 1) p.copy(this.to);
    this.shown.copy(p);
  }
}

/**
 * Hoạt cảnh rót: nhấc chai lên, đưa tới trên miệng bình, nghiêng, hiện dòng chảy, rồi đặt về chỗ cũ.
 * start(targetWorld) — điểm miệng bình nhận (toạ độ của nhóm cha). tick(dt) trả về true khi đang rót (dòng chảy hiện).
 */
export class PourMotion {
  private t = -1;
  private home = new THREE.Vector3();
  private homeRot = 0;
  private target = new THREE.Vector3();
  readonly stream: THREE.Mesh;
  private readonly streamMat: THREE.MeshPhysicalMaterial;
  constructor(private readonly bottle: THREE.Object3D, private readonly mouthLocal: THREE.Vector3, color: string) {
    this.streamMat = liquidMaterial(color, 0.75);
    this.stream = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.0045, 1, 8, 1, true), this.streamMat);
    this.stream.visible = false;
    this.stream.renderOrder = RO_LIQUID;
    noPick(this.stream);
  }
  get active(): boolean {
    return this.t >= 0;
  }
  setColor(c: string): void {
    this.streamMat.color.set(c);
  }
  start(target: THREE.Vector3): void {
    if (this.t >= 0) return;
    this.home.copy(this.bottle.position);
    this.homeRot = this.bottle.rotation.z;
    this.target.copy(target);
    this.t = 0;
  }
  tick(dt: number): boolean {
    if (this.t < 0) return false;
    noteSceneMotion();
    this.t += dt;
    const T = 2.4;
    const b = this.bottle;
    const side = Math.sign(this.home.x - this.target.x) || 1;
    // Điểm đứng chai: lệch sang bên để miệng chai nghiêng tới trên miệng bình
    const stand = new THREE.Vector3(this.target.x + side * (this.mouthLocal.y * 0.62 + 0.05), this.target.y + 0.02, this.target.z);
    const tilt = side * 1.85;
    let pour = false;
    if (this.t < 0.55) {
      const k = ease.inOutCubic(this.t / 0.55);
      b.position.lerpVectors(this.home, stand, k);
      b.position.y += Math.sin(k * Math.PI) * 0.12;
      b.rotation.z = this.homeRot;
    } else if (this.t < 0.85) {
      b.position.copy(stand);
      b.rotation.z = this.homeRot + tilt * ease.inOutCubic((this.t - 0.55) / 0.3);
    } else if (this.t < T - 0.85) {
      b.position.copy(stand);
      b.rotation.z = this.homeRot + tilt + Math.sin(this.t * 9) * 0.015;
      pour = true;
    } else if (this.t < T - 0.55) {
      b.position.copy(stand);
      b.rotation.z = this.homeRot + tilt * (1 - ease.inOutCubic((this.t - (T - 0.85)) / 0.3));
    } else if (this.t < T) {
      const k = ease.inOutCubic((this.t - (T - 0.55)) / 0.55);
      b.position.lerpVectors(stand, this.home, k);
      b.position.y += Math.sin(k * Math.PI) * 0.1;
      b.rotation.z = this.homeRot;
    } else {
      b.position.copy(this.home);
      b.rotation.z = this.homeRot;
      this.t = -1;
    }
    this.stream.visible = pour;
    if (pour) {
      b.updateMatrixWorld();
      const lip = this.mouthLocal.clone();
      b.localToWorld(lip);
      if (b.parent) b.parent.worldToLocal(lip);
      const drop = Math.max(0.02, lip.y - this.target.y);
      this.stream.scale.set(1, drop, 1);
      this.stream.position.set(lip.x, lip.y - drop / 2, lip.z);
    }
    return pour;
  }
}

/** Gắn hình cầu crôm (bi thép) — dùng chung cho các cảnh cơ học */
export function steelBall(r: number, seg = 28): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.66)), chrome());
  m.castShadow = true;
  return m;
}

export { borosilicate, liquidMaterial };
