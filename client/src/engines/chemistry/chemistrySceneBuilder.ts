/**
 * engines/chemistry/chemistrySceneBuilder.ts — Dựng cảnh 3D cho các bài Hóa học (và bài enzyme dạng ống nghiệm).
 *  - buildBeakerScene   : các biến thể "beaker" (cốc + giấy dấu X), "flask-syringe" (bình nón + xi lanh thu khí),
 *                         "calorimeter" (cốc xốp + nhiệt kế), "tubes" (giá ống nghiệm + bể ổn nhiệt).
 *  - buildTitrationScene: giá sắt + kẹp burette, burette 50 mL có khóa PTFE, bình nón trên tấm sứ trắng, chai sulfuric acid.
 * Dụng cụ dựng bằng engines/labEquipment.ts (tỉ lệ thật, thủy tinh Fresnel, chất lỏng có mặt khum, nhãn GHS).
 * Thao tác như thật: rót hóa chất = nhấc chai, nghiêng, có dòng chảy; mở khóa burette = tay vặn xoay mượt, giọt rơi,
 * vừa nhỏ vừa lắc bình nón; đặt bình vào điểm gắn có hạ xuống nảy nhẹ.
 * Trạng thái đọc từ solver: liquidColor, liquidLevel, turbidity, bubbles, temperature, gasVolume, tubeColor,
 * readout, animMs, burettePercent, flaskColor, drip.
 */
import * as THREE from 'three';
import type { SceneOptions, SceneVisualState } from '../../types/lab';
import { Anim, disposeObject, lerp, makeBench, makeBubbles, makeLabel, makeSnapMarker, setLabelText, tagObject, vis, type SceneHandle, type SnapPoint } from '../sceneKit';
import { canvasText } from '../../core/canvasI18n';
import { noteSceneMotion } from '../../core/sceneMotion';
import {
  PourMotion,
  SoftPlace,
  contactShadow,
  makeBeaker,
  makeBurette,
  makeErlenmeyer,
  makeReagentBottle,
  makeRetortStand,
  makeTestTube,
  makeThermometer,
  noPick,
  scalePrint,
  type ReagentBottle
} from '../labEquipment';
import { borosilicate, ceramic, liquidMaterial, paintedMetal, plastic, rubber, steel, wood } from '../labMaterials';

/** Tên IUPAC tiếng Việt của các nhãn ngắn dùng trong bài (in lên nhãn chai) */
const NAMES: Record<string, { formula: string; name: string; color: string }> = {
  'Na₂S₂O₃': { formula: 'Na₂S₂O₃', name: 'sodium thiosulfate', color: '#eef6fb' },
  'H₂SO₄': { formula: 'H₂SO₄', name: 'sulfuric acid', color: '#f7f7f2' },
  'H₂O₂': { formula: 'H₂O₂', name: 'hydrogen peroxide', color: '#eef6fb' },
  'MnO₂': { formula: 'MnO₂', name: 'manganese(IV) oxide (xúc tác)', color: '#1e1b18' },
  'AgNO₃': { formula: 'AgNO₃', name: 'silver nitrate', color: '#f1f5f9' },
  'KMnO₄': { formula: 'KMnO₄', name: 'potassium permanganate', color: '#6b21a8' },
  'Thuốc thử iodine': { formula: 'I₂/KI', name: 'Thuốc thử iodine', color: '#92400e' },
  Amylase: { formula: 'Amylase', name: 'Enzyme amylase 1%', color: '#fdf6dc' }
};

/** Tách "H₂SO₄ 1 M" → công thức + nồng độ; tra tên IUPAC */
function bottleSpec(text: string): { formula: string; name: string; conc: string; color: string } {
  const m = /^(.*?)\s+([\d,.]+\s*(?:M|%|mL))$/.exec(text.trim());
  const head = m ? m[1] : text.trim();
  const conc = m ? m[2] : 'xem phiếu';
  const hit = NAMES[head];
  if (hit) return { ...hit, conc };
  return { formula: head.length <= 10 ? head : head.slice(0, 10), name: head, conc, color: '#eef4f8' };
}

function labelledBottle(text: string, tag: string, title: string, x: number, z: number): ReagentBottle & { label: THREE.Sprite } {
  const sp = bottleSpec(text);
  const b = makeReagentBottle(sp.formula, canvasText(sp.name), canvasText(sp.conc), sp.color, { scale: 1.15 });
  const l = makeLabel(text, { size: 30 });
  l.position.set(0, 0.56, 0);
  b.group.add(l);
  b.group.position.set(x, 0, z);
  tagObject(b.group, tag, title);
  return { ...b, label: l };
}

/* ======================================================================= */
export function buildBeakerScene(options: SceneOptions): SceneHandle {
  const root = new THREE.Group();
  root.add(makeBench(3.6, 2));
  const variant = String(options.variant ?? 'beaker');
  const interactive: THREE.Object3D[] = [];
  const snapPoints: SnapPoint[] = [];

  // Bình chứa chính (kéo thả)
  const vessel = new THREE.Group();
  let liquidMat: THREE.MeshPhysicalMaterial;
  let setLevel: (f: number) => void = () => undefined;
  const tubeMats: THREE.MeshPhysicalMaterial[] = [];
  const tubeX: number[] = [];
  let mouthY = 0.46;
  if (variant === 'tubes') {
    // Giá gỗ hai tầng lỗ + 5 ống nghiệm đáy tròn
    const w = wood('#b98552');
    const plateGeo = new THREE.BoxGeometry(0.76, 0.025, 0.16);
    const upper = new THREE.Mesh(plateGeo, w);
    upper.position.y = 0.24;
    const lower = new THREE.Mesh(plateGeo, w);
    lower.position.y = 0.035;
    for (const m of [upper, lower]) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
    for (const x of [-0.37, 0.37]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.25, 0.14), w);
      post.position.set(x, 0.135, 0);
      post.castShadow = true;
      vessel.add(post);
    }
    vessel.add(upper, lower, contactShadow(0.95, 0.3, 0.45));
    for (let i = 0; i < 5; i++) {
      const t = makeTestTube(0.036, 0.38, String(options.tubeBase ?? '#312e81'));
      t.setFill(0.5);
      t.group.position.set(-0.26 + i * 0.13, 0.05, 0);
      // Lỗ trên tầng gỗ: vòng tối quanh ống
      const hole = new THREE.Mesh(new THREE.RingGeometry(0.036, 0.046, 18), new THREE.MeshBasicMaterial({ color: '#3b2412' }));
      hole.rotation.x = -Math.PI / 2;
      hole.position.set(-0.26 + i * 0.13, 0.2535, 0);
      vessel.add(t.group, noPick(hole));
      tubeMats.push(t.liquid.material);
      tubeX.push(-0.26 + i * 0.13);
    }
    liquidMat = liquidMaterial('#e0f2fe');
    mouthY = 0.43;
  } else if (variant === 'flask-syringe') {
    const f = makeErlenmeyer(0.17, 0.4, 250, '#eef6fb');
    f.setFill(0.28);
    vessel.add(f.group);
    // Nút cao su + ống dẫn khí ra xi lanh
    const stopper = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.05, 18), rubber('#7a2e1d'));
    stopper.position.y = 0.42;
    vessel.add(stopper);
    liquidMat = f.liquid.material;
    mouthY = 0.42;
  } else if (variant === 'calorimeter') {
    // Cốc xốp polystyrene 2 lớp + nắp có lỗ cắm nhiệt kế
    const foam = new THREE.MeshStandardMaterial({ color: '#fbfbf9', roughness: 0.95 });
    const cup = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(0.16, 0), new THREE.Vector2(0.205, 0.42), new THREE.Vector2(0.215, 0.43), new THREE.Vector2(0.19, 0.43), new THREE.Vector2(0.15, 0.02), new THREE.Vector2(0, 0.02)], 32), foam);
    cup.castShadow = true;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.218, 0.218, 0.025, 32), new THREE.MeshStandardMaterial({ color: '#eef0f0', roughness: 0.9 }));
    lid.position.y = 0.442;
    lid.castShadow = true;
    vessel.add(cup, lid, contactShadow(0.55, 0.55, 0.45));
    const f = makeBeaker(0.17, 0.4, 100, '#93c5fd');
    f.glass.visible = false;
    vessel.add(f.liquid.mesh);
    f.liquid.mesh.position.y = 0.02;
    setLevel = (lv) => f.setFill(lv);
    liquidMat = f.liquid.material;
    mouthY = 0.45;
  } else {
    const b = makeBeaker(0.17, 0.44, 250, '#e0f2fe');
    vessel.add(b.group);
    setLevel = (lv) => b.setFill(lv);
    liquidMat = b.liquid.material;
    mouthY = 0.44;
  }
  const bubbles = makeBubbles(60, 0.13, 0.22);
  bubbles.mesh.position.y = 0.02;
  noPick(bubbles.mesh);
  if (variant !== 'tubes') vessel.add(bubbles.mesh);
  vessel.position.set(-0.9, 0, 0.55);
  tagObject(vessel, 'beaker', variant === 'tubes' ? 'Giá ống nghiệm' : variant === 'calorimeter' ? 'Cốc nhiệt lượng kế' : 'Bình phản ứng', true);
  root.add(vessel);
  interactive.push(vessel);
  const settle = new SoftPlace(vessel);

  // Vị trí đích: giấy dấu X / bể ổn nhiệt
  const target = new THREE.Vector3(0, 0.01, 0);
  if (variant === 'beaker' && options.showCross !== false) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.fillStyle = '#fbfbf7';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(60, 60);
    ctx.lineTo(196, 196);
    ctx.moveTo(196, 60);
    ctx.lineTo(60, 196);
    ctx.stroke();
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
    paper.rotation.x = -Math.PI / 2;
    paper.rotation.z = 0.06;
    paper.position.set(0, 0.002, 0);
    paper.receiveShadow = true;
    root.add(paper);
  }
  let bathWater: THREE.MeshPhysicalMaterial | null = null;
  if (variant === 'tubes' && options.showBath !== false) {
    // Bể ổn nhiệt inox: thành bể + mặt nước + bảng điều khiển nhiệt độ
    const bath = new THREE.Group();
    const st = steel('#c7ced6', 0.35);
    const W = 0.95;
    const D = 0.42;
    const H = 0.22;
    for (const [w, d, x, z] of [[W, 0.02, 0, D / 2], [W, 0.02, 0, -D / 2], [0.02, D, W / 2, 0], [0.02, D, -W / 2, 0]] as const) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), st);
      wall.position.set(x, H / 2, z);
      wall.castShadow = true;
      bath.add(wall);
    }
    const floorB = new THREE.Mesh(new THREE.BoxGeometry(W, 0.015, D), st);
    floorB.position.y = 0.008;
    bathWater = liquidMaterial('#7cc4ec', 0.45);
    const water = new THREE.Mesh(new THREE.BoxGeometry(W - 0.03, H * 0.7, D - 0.03), bathWater);
    water.position.y = H * 0.35 + 0.01;
    water.renderOrder = 1;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.12, 0.02), plastic('#1f2937', 0.4));
    panel.position.set(W / 2 - 0.15, H * 0.55, D / 2 + 0.015);
    bath.add(floorB, water, panel, contactShadow(W * 1.15, D * 1.3, 0.5));
    tagObject(bath, 'water-bath', 'Bể ổn nhiệt');
    root.add(bath);
    interactive.push(bath);
  }
  const marker = makeSnapMarker();
  marker.position.copy(target).setY(0.03);
  root.add(marker);
  const snap: SnapPoint = { id: 'beaker-slot', position: target.clone(), accepts: 'beaker', marker, filled: false };
  snapPoints.push(snap);

  // Chai hóa chất (nhãn GHS)
  const textA = String(options.reagentA ?? 'A');
  const textB = String(options.reagentB ?? 'B');
  const bottleA = labelledBottle(textA, 'reagent-a', `Chai ${textA} — kiểm tra nhãn`, 0.8, -0.45);
  const bottleB = labelledBottle(textB, variant === 'flask-syringe' ? 'catalyst' : 'reagent-b', textB, 1.2, -0.1);
  root.add(bottleA.group, bottleB.group);
  interactive.push(bottleA.group, bottleB.group);
  const pour = new PourMotion(bottleB.group, bottleB.mouth, bottleSpec(textB).color);
  root.add(pour.stream);

  // Nhiệt kế (cắm nghiêng trong bình)
  const thermo = makeThermometer(0.6);
  thermo.group.position.set(-0.05, 0.04, 0.02);
  thermo.group.rotation.z = -0.22;
  const thermoOn = options.showThermometer === true || variant === 'calorimeter';
  thermo.group.visible = thermoOn;
  noPick(thermo.group);
  if (variant !== 'tubes') vessel.add(thermo.group);
  else {
    thermo.group.position.set(0.3, 0.03, 0.0);
    root.add(thermo.group);
  }

  // Xi lanh thu khí 100 mL nằm ngang trên giá kẹp, nối với bình bằng ống cao su
  const plunger = new THREE.Group();
  if (variant === 'flask-syringe') {
    const syringe = new THREE.Group();
    const barrelGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.6, 24, 1, true);
    const barrel = new THREE.Mesh(barrelGeo, borosilicate({ doubleSide: true, opacity: 0.1 }));
    barrel.rotation.z = Math.PI / 2;
    barrel.renderOrder = 2;
    const print = scalePrint(0.0505, -0.27, 0.54, { from: 0, to: 100, minor: 2, major: 10, labelEvery: 20, title: 'mL', color: 'rgba(15,23,42,0.9)' }, 0.9, 0);
    const printHolder = new THREE.Group();
    printHolder.rotation.z = -Math.PI / 2;
    printHolder.add(print);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.06, 12), borosilicate({ opacity: 0.12 }));
    nozzle.rotation.z = Math.PI / 2;
    nozzle.position.x = -0.33;
    // Pít-tông: đầu cao su + cần + đĩa đẩy
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.03, 20), rubber('#2b2b2b'));
    head.rotation.z = Math.PI / 2;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 8), borosilicate({ opacity: 0.2 }));
    rod.rotation.z = Math.PI / 2;
    rod.position.x = 0.25;
    const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 20), borosilicate({ opacity: 0.25 }));
    thumb.rotation.z = Math.PI / 2;
    thumb.position.x = 0.5;
    plunger.add(head, rod, thumb);
    plunger.position.x = -0.28;
    syringe.add(barrel, printHolder, nozzle, plunger);
    syringe.position.set(0.55, 0.65, 0);
    const stand = makeRetortStand(0.82, 0.3, 0.36, -0.15);
    stand.addClamp(0.65, 0, 0.05);
    stand.group.position.set(0.55, 0, 0);
    // Ống cao su từ nút bình tới đầu xi lanh
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-0.0, 0.45, 0), new THREE.Vector3(0.0, 0.62, 0.02), new THREE.Vector3(0.1, 0.66, 0.02), new THREE.Vector3(0.19, 0.65, 0)]), 20, 0.009, 8),
      rubber('#8a3b24')
    );
    noPick(tube);
    root.add(stand.group, syringe, tube);
  }

  const readout = makeLabel('—');
  readout.position.set(0, 0.95, 0);
  root.add(readout);

  const anim = new Anim();
  let lastNonce = -1;
  let from = { turb: 0, temp: 25, gas: 0, color: new THREE.Color('#e0f2fe'), tube: new THREE.Color('#312e81') };
  let to = { ...from, color: from.color.clone(), tube: from.tube.clone() };
  let bubbleRate = 0;
  let tubeIdx = 0;
  const pourTarget = new THREE.Vector3();

  const apply = (p: number): void => {
    const turb = lerp(from.turb, to.turb, p);
    const c = from.color.clone().lerp(to.color, p);
    liquidMat.color.copy(c).lerp(new THREE.Color('#fde68a'), turb * 0.8);
    liquidMat.opacity = 0.55 + 0.45 * turb;
    thermo.setTemp(lerp(from.temp, to.temp, p));
    plunger.position.x = -0.28 + 0.5 * Math.min(1, lerp(from.gas, to.gas, p) / 100);
    if (tubeMats.length) tubeMats[tubeIdx].color.copy(from.tube.clone().lerp(to.tube, p));
  };

  return {
    root,
    interactive,
    snapPoints,
    cameraPosition: new THREE.Vector3(0.3, 1.6, 2.7),
    cameraTarget: new THREE.Vector3(0, 0.3, 0),
    update(v: SceneVisualState, nonce: number) {
      // Chuỗi rỗng = chưa có kết quả → ẩn nhãn nổi
      const text = vis.str(v, 'readout', '—');
      readout.visible = text !== '';
      if (text) setLabelText(readout, text);
      const level = vis.num(v, 'liquidLevel', 0.5);
      if (variant !== 'tubes' && variant !== 'flask-syringe') setLevel(Math.max(0.1, Math.min(0.95, level)));
      if (bathWater) {
        const T = vis.num(v, 'temperature', 25);
        bathWater.color.set(T > 60 ? '#f3a6a0' : T < 10 ? '#cfe6fb' : '#7cc4ec');
      }
      bubbleRate = vis.num(v, 'bubbles');
      const target = {
        turb: vis.num(v, 'turbidity'),
        temp: vis.num(v, 'temperature', 25),
        gas: vis.num(v, 'gasVolume'),
        color: new THREE.Color(vis.str(v, 'liquidColor', '#e0f2fe')),
        tube: new THREE.Color(vis.str(v, 'tubeColor', '#312e81'))
      };
      if (nonce !== lastNonce) {
        const first = lastNonce === -1;
        lastNonce = nonce;
        // Đo tiếp khi hoạt cảnh trước chưa xong → chốt ngay màu cuối của ống trước
        if (anim.active) apply(1);
        if (variant === 'tubes') {
          const wanted = typeof v.tubeIndex === 'number' ? v.tubeIndex : Math.max(0, nonce - 1);
          tubeIdx = ((wanted % tubeMats.length) + tubeMats.length) % tubeMats.length;
        }
        from = { turb: 0, temp: 25, gas: 0, color: liquidMat.color.clone(), tube: tubeMats.length ? tubeMats[tubeIdx].color.clone() : new THREE.Color('#312e81') };
        to = target;
        anim.start(vis.num(v, 'animMs'));
        if (vis.num(v, 'animMs') === 0) apply(1);
        // Lần đo mới có hoạt cảnh → rót chai B vào bình như thao tác thật
        if (!first && vis.num(v, 'animMs') > 0) {
          vessel.updateMatrixWorld();
          pourTarget.set(variant === 'tubes' ? tubeX[tubeIdx] : 0, mouthY + 0.02, 0);
          vessel.localToWorld(pourTarget);
          root.worldToLocal(pourTarget);
          pour.start(pourTarget);
        }
      } else if (!anim.active) {
        // Xem trước thông số: không đổi màu ống đã phản ứng
        target.tube = tubeMats.length ? tubeMats[tubeIdx].color.clone() : target.tube;
        from = target;
        to = target;
        apply(1);
      }
    },
    tick(dt: number) {
      if (anim.active) apply(anim.tick(dt));
      bubbles.tick(dt, anim.active ? Math.max(bubbleRate, 0.15) : bubbleRate * 0.3);
      pour.tick(dt);
      settle.tick(dt);
      marker.visible = !snap.filled;
    },
    dispose() {
      disposeObject(root);
    }
  };
}

/* ======================================================================= */
export function buildTitrationScene(options: SceneOptions): SceneHandle {
  const root = new THREE.Group();
  root.add(makeBench(3.4, 2));
  const interactive: THREE.Object3D[] = [];
  const snapPoints: SnapPoint[] = [];

  // Giá sắt đế gang + 2 kẹp burette
  const stand = makeRetortStand(1.95, 0.36, 0.5, -0.2);
  stand.group.position.set(0, 0, -0.02);
  stand.addClamp(1.48, 0.02, 0.03);
  stand.addClamp(0.92, 0.02, 0.03);
  root.add(stand.group);
  // Tấm sứ trắng dưới bình nón: nhìn rõ màu hồng nhạt ở điểm tương đương
  const tile = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.012, 0.3), ceramic('#ffffff'));
  tile.position.set(0, 0.044, 0.02);
  tile.receiveShadow = true;
  tile.castShadow = true;
  root.add(tile);

  // Burette 50 mL: đỉnh ống ở y = 1.8, đầu vòi ở y ≈ 0.6
  const buretteLen = 1.1;
  const bur = makeBurette(buretteLen, 0.026, '#7e22ce');
  const tipY = 0.6;
  bur.group.position.set(0, tipY, 0.02);
  root.add(bur.group);
  // Vùng chạm rộng quanh khóa (tay vặn nhỏ khó chạm trên điện thoại)
  const cockHit = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.1), new THREE.MeshBasicMaterial({ color: '#000000' }));
  cockHit.visible = false;
  cockHit.position.set(0.02, 0.07, 0);
  const cock = new THREE.Group();
  cock.add(cockHit);
  bur.group.add(cock);
  bur.group.remove(bur.stopcock);
  cock.add(bur.stopcock);
  tagObject(cock, 'stopcock', 'Khóa burette');
  interactive.push(cock);
  const burLabel = makeLabel(String(options.titrant ?? 'KMnO₄'), { size: 30 });
  burLabel.position.set(0.3, 1.75, 0);
  root.add(burLabel);

  // Bình nón (kéo vào dưới burette)
  const flaskV = makeErlenmeyer(0.15, 0.34, 250, '#fefce8');
  flaskV.setFill(0.36);
  const flask = new THREE.Group();
  flask.add(flaskV.group);
  const flaskLiquidMat = flaskV.liquid.material;
  const flaskLabel = makeLabel(String(options.analyte ?? 'FeSO₄'), { size: 28 });
  flaskLabel.position.y = 0.5;
  flask.add(flaskLabel);
  flask.position.set(-0.9, 0, 0.5);
  tagObject(flask, 'flask', 'Bình nón chứa dung dịch cần chuẩn độ', true);
  root.add(flask);
  interactive.push(flask);
  const settle = new SoftPlace(flask);
  const target = new THREE.Vector3(0, 0.05, 0.02);
  const marker = makeSnapMarker();
  marker.position.copy(target).setY(0.06);
  root.add(marker);
  const snap: SnapPoint = { id: 'flask-slot', position: target.clone(), accepts: 'flask', marker, filled: false };
  snapPoints.push(snap);

  const acid = labelledBottle('H₂SO₄ 1 M', 'acid-bottle', 'Chai sulfuric acid 1 M — kiểm tra nhãn', 0.9, -0.3);
  root.add(acid.group);
  interactive.push(acid.group);
  // Chai nâu KMnO₄ (bày trên bàn như phòng thật, không tương tác)
  const kmno4 = makeReagentBottle('KMnO₄', 'potassium permanganate', '0,02 M', '#4c1d95', { scale: 1.05 });
  kmno4.group.position.set(1.25, 0, -0.5);
  noPick(kmno4.group);
  root.add(kmno4.group);
  // Phễu nhỏ cắm đầu burette (dùng để nạp dung dịch)
  const funnel = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0.008, 0), new THREE.Vector2(0.01, 0.05), new THREE.Vector2(0.055, 0.11), new THREE.Vector2(0.06, 0.115)], 20), borosilicate({ doubleSide: true, opacity: 0.1 }));
  funnel.position.set(0, tipY + 0.11 + buretteLen + 0.005, 0.02);
  funnel.renderOrder = 2;
  noPick(funnel);
  root.add(funnel);
  // Nắp chai nhựa bóp tia nước cất (đồ quen thuộc cạnh bình chuẩn độ)
  const washBottle = new THREE.Group();
  const wb = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(0.07, 0), new THREE.Vector2(0.075, 0.03), new THREE.Vector2(0.075, 0.2), new THREE.Vector2(0.03, 0.25), new THREE.Vector2(0.025, 0.27)], 24), new THREE.MeshPhysicalMaterial({ color: '#f3f6f8', roughness: 0.35, transparent: true, opacity: 0.85 }));
  wb.castShadow = true;
  const spout = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.27, 0), new THREE.Vector3(0, 0.34, 0), new THREE.Vector3(0.05, 0.37, 0), new THREE.Vector3(0.11, 0.33, 0)]), 12, 0.005, 6), paintedMetal('#e5e7eb', 0.5));
  washBottle.add(wb, spout, contactShadow(0.2, 0.2, 0.45));
  washBottle.position.set(-1.25, 0, -0.35);
  noPick(washBottle);
  root.add(washBottle);

  // Giọt rơi + dòng chảy khi mở khóa
  const dropMat = liquidMaterial('#7e22ce', 0.9);
  const drop = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), dropMat);
  drop.scale.y = 1.3;
  drop.visible = false;
  noPick(drop);
  root.add(drop);

  const readout = makeLabel('0.00 mL');
  readout.position.set(-0.4, 1.3, 0.1);
  root.add(readout);

  let dropT = -1;
  let dripping = false;
  let swirl = 0;
  let t = 0;
  const color = new THREE.Color('#fefce8');
  const targetColor = new THREE.Color('#fefce8');
  const pink = new THREE.Color('#f9a8d4');

  return {
    root,
    interactive,
    snapPoints,
    // Lùi xa & nâng điểm nhìn: thấy trọn đỉnh burette + nhãn chất chuẩn và bình nón (không bị thanh Bảo hộ / mép khung cắt)
    cameraPosition: new THREE.Vector3(0.7, 1.65, 2.9),
    cameraTarget: new THREE.Vector3(-0.1, 0.95, 0.1),
    react(tag: string) {
      if (tag === 'stopcock') {
        // Chạm khóa: vặn mở một nhịp rồi đóng lại (nhỏ thêm vài giọt)
        bur.setValve(1);
        dropT = 0;
        swirl = 1.2;
      }
    },
    update(v: SceneVisualState) {
      const pct = Math.min(1, Math.max(0, vis.num(v, 'burettePercent', 1)));
      bur.liquid.setLevel(0.03 + (buretteLen - 0.06) * pct);
      targetColor.set(vis.str(v, 'flaskColor', '#fefce8'));
      setLabelText(readout, `Burette: ${vis.str(v, 'readout', '0.00 mL')}`);
      dripping = vis.bool(v, 'drip');
      if (dripping) {
        dropT = 0;
        swirl = 1.5;
      }
      bur.setValve(dripping ? 1 : 0);
    },
    tick(dt: number) {
      // Đang lắc bình / giọt đang rơi → lõi 3D vẽ đủ nhịp
      if (swirl > 0 || dropT >= 0) noteSceneMotion();
      t += dt;
      bur.tick(dt);
      settle.tick(dt);
      color.lerp(targetColor, Math.min(1, dt * 3));
      flaskLiquidMat.color.copy(color);
      // Vết hồng thoáng qua chỗ giọt rơi khi đang lắc (như thật trước điểm tương đương)
      if (swirl > 0) {
        swirl = Math.max(0, swirl - dt);
        const a = Math.min(1, swirl) * 0.012;
        flaskV.group.position.set(Math.sin(t * 13) * a, 0, Math.cos(t * 13) * a);
        flaskLiquidMat.color.lerp(pink, Math.min(0.25, swirl * 0.1) * (targetColor.equals(pink) ? 0 : 1));
      } else flaskV.group.position.set(0, 0, 0);
      if (dropT >= 0) {
        dropT += dt;
        drop.visible = snap.filled;
        drop.position.set(0, tipY - 0.015 - dropT * dropT * 4.9, 0.02);
        if (drop.position.y < 0.2) {
          // Mỗi lần mở khóa chỉ rơi một giọt minh họa; sau đó tay vặn tự trả về đóng
          dropT = -1;
          drop.visible = false;
          if (!dripping) bur.setValve(0);
        }
      }
      marker.visible = !snap.filled;
    },
    dispose() {
      disposeObject(root);
    }
  };
}
