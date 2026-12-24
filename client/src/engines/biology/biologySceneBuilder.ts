/**
 * engines/biology/biologySceneBuilder.ts — Dựng cảnh kính hiển vi quang học 3D + màn hình thị trường (shader).
 * Dụng cụ có thẻ tương tác: tiêu bản (kéo vào "stage-slot"), đèn ("light"), mâm vật kính ("objective-turret"),
 * ốc sơ cấp ("coarse-knob"), ốc vi cấp ("fine-knob"), ống nhỏ giọt ("dropper").
 * Trạng thái đọc từ solver: specimen, magnification, blur, protoplast, stain, mitoticIndex, fieldSeed, readout, animMs.
 */
import * as THREE from 'three';
import type { SceneOptions, SceneVisualState } from '../../types/lab';
import {
  Anim,
  box,
  cyl,
  disposeObject,
  lerp,
  makeBench,
  makeLabel,
  makeSnapMarker,
  mat,
  setLabelText,
  tagObject,
  vis,
  type SceneHandle,
  type SnapPoint
} from '../sceneKit';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SoftPlace, contactShadow } from '../labEquipment';
import { blackPlastic, borosilicate, chrome, paintedMetal, rubber } from '../labMaterials';
import { createMicroscopeMaterial, fieldOfViewUm, specimenCode } from './microscopeShader';

export function buildMicroscopeScene(options: SceneOptions): SceneHandle {
  const root = new THREE.Group();
  root.add(makeBench(3.6, 2));
  const interactive: THREE.Object3D[] = [];
  const snapPoints: SnapPoint[] = [];
  // Vỏ kính hiển vi: thân đúc sơn men trắng ngà, chi tiết đen nhám, ống kính crôm
  const body = paintedMetal('#eceae4', 0.35);
  const dark = blackPlastic();
  const chromeM = chrome('#e3e8ee');
  const scope = new THREE.Group();

  // Đế hình chữ nhật bo góc (đùn có vát)
  const baseShape = new THREE.Shape();
  const bw = 0.25;
  const bd = 0.3;
  baseShape.moveTo(-bw + 0.06, -bd);
  baseShape.lineTo(bw - 0.06, -bd);
  baseShape.quadraticCurveTo(bw, -bd, bw, -bd + 0.06);
  baseShape.lineTo(bw, bd - 0.06);
  baseShape.quadraticCurveTo(bw, bd, bw - 0.06, bd);
  baseShape.lineTo(-bw + 0.06, bd);
  baseShape.quadraticCurveTo(-bw, bd, -bw, bd - 0.06);
  baseShape.lineTo(-bw, -bd + 0.06);
  baseShape.quadraticCurveTo(-bw, -bd, -bw + 0.06, -bd);
  const baseGeo = new THREE.ExtrudeGeometry(baseShape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 4 });
  baseGeo.rotateX(Math.PI / 2);
  baseGeo.translate(0, 0.062, 0);
  const foot = new THREE.Mesh(baseGeo, body);
  foot.castShadow = true;
  foot.receiveShadow = true;
  // Thân cong chữ C (đùn theo bề dày) nối đế với đầu quan sát
  const armShape = new THREE.Shape();
  armShape.moveTo(-0.07, 0);
  armShape.lineTo(0.07, 0);
  armShape.quadraticCurveTo(0.13, 0.45, 0.02, 0.86);
  armShape.lineTo(-0.1, 0.84);
  armShape.quadraticCurveTo(0.0, 0.45, -0.07, 0);
  const armGeo = new THREE.ExtrudeGeometry(armShape, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2, curveSegments: 10 });
  armGeo.translate(0, 0, -0.05);
  armGeo.rotateY(-Math.PI / 2);
  const arm = new THREE.Mesh(armGeo, body);
  arm.position.set(0, 0.06, -0.22);
  arm.castShadow = true;
  // Bàn kính vuông đen có lỗ sáng, 2 kẹp tiêu bản crôm, tụ quang phía dưới
  const stage = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.03, 0.36, 2, 0.008), dark);
  stage.position.set(0, 0.42, 0.02);
  stage.castShadow = true;
  stage.receiveShadow = true;
  const aperture = new THREE.Mesh(new THREE.CircleGeometry(0.025, 20), new THREE.MeshBasicMaterial({ color: '#0a0a0a' }));
  aperture.rotation.x = -Math.PI / 2;
  aperture.position.set(0, 0.4355, 0.02);
  for (const x of [-0.11, 0.11]) {
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.004, 0.14), chromeM);
    clip.position.set(x, 0.438, 0.02);
    clip.rotation.y = x > 0 ? -0.25 : 0.25;
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.018, 10), chromeM);
    pin.position.set(x, 0.444, -0.04);
    scope.add(clip, pin);
  }
  const condenser = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.07, 20), dark);
  condenser.position.set(0, 0.37, 0.02);
  // Đầu quan sát + ống thị kính nghiêng 45°
  const head = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.12, 0.2, 2, 0.02), body);
  head.position.set(0, 0.86, -0.05);
  head.castShadow = true;
  const tubeHead = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.22, 20), dark);
  tubeHead.position.set(0, 0.97, 0.02);
  tubeHead.rotation.x = -0.6;
  const eyepiece = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.08, 20), chromeM);
  eyepiece.position.set(0, 1.06, 0.075);
  eyepiece.rotation.x = -0.6;
  const eyeCup = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.03, 20), rubber());
  eyeCup.position.set(0, 1.1, 0.1);
  eyeCup.rotation.x = -0.6;
  scope.add(foot, arm, stage, aperture, condenser, head, tubeHead, eyepiece, eyeCup, contactShadow(0.7, 0.8, 0.55));

  // Mâm vật kính xoay với 4 vật kính crôm có vạch màu (đỏ 4×, vàng 10×, xanh 40×, trắng 100×)
  const turret = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.04, 28), chromeM);
  disc.castShadow = true;
  turret.add(disc);
  const objColors = ['#ef4444', '#eab308', '#3b82f6', '#f8fafc'];
  objColors.forEach((c, i) => {
    const a = (i / 4) * Math.PI * 2;
    const len = 0.09 + i * 0.014;
    const o = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, len, 16), chromeM);
    o.position.set(Math.cos(a) * 0.055, -0.02 - len / 2, Math.sin(a) * 0.055);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0225, 0.0225, 0.01, 16), new THREE.MeshStandardMaterial({ color: c, roughness: 0.35 }));
    band.position.set(o.position.x, -0.035, o.position.z);
    turret.add(o, band);
  });
  turret.position.set(0, 0.62, 0.02);
  tagObject(turret, 'objective-turret', 'Mâm vật kính');
  scope.add(turret);
  interactive.push(turret);

  // Ốc sơ cấp (to) + ốc vi cấp (nhỏ) hai bên thân, có khía nhám (knurl) → xoay khi chỉnh nét
  const knurl = (r: number, w: number, m: THREE.Material): THREE.Mesh => {
    const geo = new THREE.CylinderGeometry(r, r, w, 36);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const rr = Math.hypot(x, z);
      if (rr < r * 0.98) continue;
      const k = 1 + 0.05 * Math.sign(Math.sin(Math.atan2(z, x) * 18));
      pos.setX(i, x * k);
      pos.setZ(i, z * k);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, m);
    mesh.rotation.z = Math.PI / 2;
    mesh.castShadow = true;
    return mesh;
  };
  const coarse = new THREE.Group();
  for (const side of [-1, 1]) {
    const k = knurl(0.065, 0.035, dark);
    k.position.x = side * 0.1;
    coarse.add(k);
  }
  coarse.position.set(0, 0.3, -0.2);
  tagObject(coarse, 'coarse-knob', 'Ốc sơ cấp (chỉnh thô)');
  const fine = new THREE.Group();
  for (const side of [-1, 1]) {
    const k = knurl(0.04, 0.03, paintedMetal('#3f4650', 0.5));
    k.position.x = side * 0.15;
    fine.add(k);
  }
  fine.position.set(0, 0.3, -0.2);
  tagObject(fine, 'fine-knob', 'Ốc vi cấp (chỉnh tinh)');
  scope.add(coarse, fine);
  interactive.push(coarse, fine);

  // Đèn LED ở đế (sáng dần khi bật)
  const lampMat = new THREE.MeshStandardMaterial({ color: '#fefbe8', emissive: '#000000', roughness: 0.2 });
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.03, 24), lampMat);
  lamp.position.set(0, 0.088, 0.02);
  const lampRing = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.008, 8, 24), chromeM);
  lampRing.rotation.x = Math.PI / 2;
  lampRing.position.set(0, 0.1, 0.02);
  tagObject(lamp, 'light', 'Đèn chiếu sáng');
  lamp.userData.bloom = true;
  scope.add(lamp, lampRing);
  interactive.push(lamp);
  const lampLight = new THREE.PointLight('#fef3c7', 0, 1.2);
  lampLight.position.set(0, 0.25, 0.05);
  scope.add(lampLight);
  scope.position.set(-0.55, 0, 0);
  root.add(scope);

  // Tiêu bản (lam kính) kéo thả
  const slide = new THREE.Group();
  // Lam kính 76 × 26 mm + lá kính phủ, mẫu nhuộm ở giữa, nhãn mờ một đầu
  const glass = box(0.28, 0.008, 0.1, borosilicate({ opacity: 0.25, doubleSide: true }));
  glass.renderOrder = 2;
  const sample = box(0.05, 0.002, 0.05, mat('#c084fc', { transparent: true, opacity: 0.75 }));
  sample.position.y = 0.005;
  const cover = box(0.07, 0.002, 0.07, borosilicate({ opacity: 0.2, doubleSide: true }));
  cover.position.y = 0.007;
  const frost = box(0.06, 0.0085, 0.098, mat('#f4f4f2', { roughness: 0.95 }));
  frost.position.x = 0.105;
  slide.add(glass, sample, cover, frost);
  slide.position.set(0.35, 0.01, 0.7);
  tagObject(slide, 'slide', String(options.slideLabel ?? 'Tiêu bản'), true);
  root.add(slide);
  interactive.push(slide);
  const target = new THREE.Vector3(-0.55, 0.44, 0.02);
  const marker = makeSnapMarker();
  marker.position.copy(target).setY(0.45);
  root.add(marker);
  const snap: SnapPoint = { id: 'stage-slot', position: target.clone(), accepts: 'slide', marker, filled: false };
  snapPoints.push(snap);

  // Ống nhỏ giọt
  const dropper = new THREE.Group();
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), rubber('#b91c1c'));
  bulb.scale.y = 1.4;
  bulb.position.y = 0.2;
  const pipe = cyl(0.01, 0.005, 0.2, borosilicate({ opacity: 0.15, doubleSide: true }), 12);
  pipe.position.y = 0.1;
  dropper.add(bulb, pipe);
  dropper.position.set(0.7, 0.01, 0.3);
  dropper.rotation.z = 0.4;
  tagObject(dropper, 'dropper', 'Ống nhỏ giọt dung dịch');
  root.add(dropper);
  interactive.push(dropper);

  // Màn hình thị trường (những gì mắt nhìn qua thị kính)
  const viewMat = createMicroscopeMaterial();
  const view = new THREE.Mesh(new THREE.CircleGeometry(0.55, 64), viewMat);
  view.position.set(0.75, 0.95, -0.3);
  view.rotation.y = -0.35;
  const frame = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.6, 64), new THREE.MeshStandardMaterial({ color: '#1f2328', roughness: 0.5 }));
  frame.position.copy(view.position);
  frame.rotation.copy(view.rotation);
  root.add(view, frame);
  const viewLabel = makeLabel('Thị trường kính hiển vi');
  viewLabel.position.set(0.75, 1.65, -0.3);
  root.add(viewLabel);
  // Lời nhắc trên thị trường tối mờ khi chưa đủ điều kiện quan sát
  const hint = makeLabel('Bật đèn để quan sát', { size: 34 });
  hint.position.set(0.72, 0.95, -0.21);
  root.add(hint);
  const readout = makeLabel('K = 40×', { size: 34 });
  readout.position.set(0.75, 0.3, -0.25);
  root.add(readout);

  let lightOn = false;
  const anim = new Anim();
  let lastNonce = -1;
  let protoFrom = 0;
  let protoTo = 0;
  let targetRot = 0;
  let knobSpin = 0;
  let lampGlow = 0;
  const slideSettle = new SoftPlace(slide);

  return {
    root,
    interactive,
    snapPoints,
    // Lùi xa & nâng nhẹ điểm nhìn: nhãn "Thị trường kính hiển vi" phía trên đĩa thị trường không bị mép khung cắt
    cameraPosition: new THREE.Vector3(0.6, 1.5, 2.75),
    cameraTarget: new THREE.Vector3(0.1, 0.8, 0),
    react(tag: string) {
      if (tag === 'light') lightOn = true;
      if (tag === 'objective-turret') targetRot += Math.PI / 2;
      if (tag === 'coarse-knob' || tag === 'fine-knob') knobSpin += tag === 'coarse-knob' ? Math.PI : Math.PI / 3;
    },
    update(v: SceneVisualState, nonce: number) {
      const u = viewMat.uniforms;
      u.uSpec.value = specimenCode(vis.str(v, 'specimen', 'onion'));
      u.uFov.value = fieldOfViewUm(vis.num(v, 'magnification', 100));
      u.uBlur.value = vis.num(v, 'blur');
      u.uStain.value = vis.num(v, 'stain', 0.7);
      u.uMI.value = vis.num(v, 'mitoticIndex', 0.12);
      u.uSeed.value = vis.num(v, 'fieldSeed', 1);
      u.uLight.value = snap.filled && lightOn ? 1 : snap.filled ? 0.35 : 0.08;
      setLabelText(readout, vis.str(v, 'readout', ''));
      const proto = vis.num(v, 'protoplast');
      if (nonce !== lastNonce) {
        // Mỗi lần đo: vặn ốc vi cấp một chút để lấy nét (như thao tác thật)
        if (lastNonce !== -1) knobSpin += Math.PI / 2;
        lastNonce = nonce;
        protoFrom = Number(u.uProto.value);
        protoTo = proto;
        anim.start(vis.num(v, 'animMs'));
      } else if (!anim.active) {
        u.uProto.value = proto;
      }
    },
    tick(dt: number) {
      if (anim.active) viewMat.uniforms.uProto.value = lerp(protoFrom, protoTo, anim.tick(dt));
      turret.rotation.y += (targetRot - turret.rotation.y) * Math.min(1, dt * 6);
      // Đèn LED sáng dần, ốc vặn quay mượt tới góc đích
      lampGlow += ((lightOn ? 1 : 0) - lampGlow) * Math.min(1, dt * 5);
      lampMat.emissive.setRGB(lampGlow * 1.6, lampGlow * 1.5, lampGlow * 1.1);
      lampLight.intensity = lampGlow * 1.5;
      const spin = knobSpin * Math.min(1, dt * 5);
      knobSpin -= spin;
      fine.rotation.x += spin;
      coarse.rotation.x += spin * 0.25;
      slideSettle.tick(dt);
      viewMat.uniforms.uLight.value = snap.filled && lightOn ? 1 : snap.filled ? 0.35 : 0.08;
      marker.visible = !snap.filled;
      hint.visible = !(snap.filled && lightOn);
      setLabelText(hint, lightOn ? 'Đặt tiêu bản lên bàn kính' : 'Bật đèn để quan sát', { size: 34 });
    },
    setCustomTexture(tex: THREE.Texture | null) {
      viewMat.uniforms.uTex.value = tex;
      viewMat.uniforms.uUseTex.value = tex ? 1 : 0;
    },
    dispose() {
      disposeObject(root);
    }
  };
}
