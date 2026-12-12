/**
 * engines/sandboxProScene.ts — MÔ HÌNH 3D các thiết bị phòng thí nghiệm đầy đủ (chế độ Tự do thí nghiệm).
 * Đầu vào : mã thiết bị, chỗ trên bàn; mỗi lần mô phỏng đổi thì apply(trạng thái, thế giới, danh sách) cập nhật hình.
 * Đầu ra  : nhóm Three.js dựng từ khối cơ bản (siêu nhẹ, không tải tệp ngoài) + màn hình số hiển thị giá trị đo thật
 *           (cân, máy đo pH, bếp điện, bảng mạch, cảm biến, bể ổn nhiệt, nồi hấp) + chuyển động (con lắc, tia laser,
 *           con khuấy từ, kim áp suất, vòi rửa mắt).
 * Ý nghĩa : giúp học sinh nhận ra hình dạng thật và cách đọc số của từng thiết bị trước khi vào phòng thí nghiệm.
 */
import * as THREE from 'three';
import {
  CALIPER_OBJECTS,
  circuitI,
  grossMass,
  HOTPLATE_W,
  proReadouts,
  refractAngle
} from './sandboxPro';
import type { SandboxWorld, SbState } from './sandboxSim';
import { box, cyl, glassMat, makeDisplay, makeLabel, mat, metalMat, plasticMat, sphere } from './sceneKit';

export interface ProBuilt {
  g: THREE.Group;
  apply(s: SbState, w: SandboxWorld, items: string[]): void;
  tick(dt: number): void;
}
const noop = (): void => undefined;
const G = 9.8;
const fmt = (v: number, d = 2): string => v.toFixed(d).replace('.', ',');

function fluid(color: string, r: number, h: number): THREE.Mesh {
  const m = cyl(r, r, h, mat(color, { transparent: true, opacity: 0.7, roughness: 0.2 }), 20);
  m.geometry.translate(0, h / 2, 0);
  return m;
}
const stdMat = (m: THREE.Mesh): THREE.MeshStandardMaterial => m.material as THREE.MeshStandardMaterial;
/** Tia sáng mảnh xuất phát từ tâm, hướng (sin θ, 0, cos θ) */
function ray(len: number, color: string): { pivot: THREE.Group; mesh: THREE.Mesh } {
  const pivot = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, len), new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true }));
  mesh.position.z = len / 2;
  pivot.add(mesh);
  return { pivot, mesh };
}
/** Giá trị số đọc đầu tiên của thiết bị (để hiện trên màn hình 3D) */
function firstReading(w: SandboxWorld, items: string[], slot: number): string {
  return proReadouts(w, items, slot)?.[0]?.value ?? '';
}

/** Dựng thiết bị; null = không phải thiết bị của module này */
export function buildProEquipment(id: string, slot: number): ProBuilt | null {
  const g = new THREE.Group();
  switch (id) {
    case 'ong-dong': {
      const foot = cyl(0.05, 0.05, 0.012, glassMat(), 6);
      foot.position.y = 0.006;
      const tube = cyl(0.026, 0.026, 0.34, glassMat(), 20, true);
      tube.position.y = 0.18;
      const liq = fluid('#bae6fd', 0.023, 0.3);
      liq.position.y = 0.014;
      const marks = new THREE.Group();
      for (let k = 1; k <= 10; k++) {
        const m = box(k % 5 === 0 ? 0.016 : 0.009, 0.0015, 0.002, mat('#0f172a'));
        m.position.set(0.012, 0.014 + k * 0.03, 0.026);
        marks.add(m);
      }
      g.add(foot, tube, liq, marks);
      return {
        g,
        apply: (s) => {
          liq.visible = s.vol > 0.5;
          liq.scale.y = Math.max(0.01, s.vol / 100);
        },
        tick: noop
      };
    }
    case 'binh-dinh-muc': {
      const bulb = sphere(0.07, glassMat(), 24);
      bulb.position.y = 0.07;
      const neck = cyl(0.013, 0.013, 0.2, glassMat(), 14, true);
      neck.position.y = 0.23;
      const mark = new THREE.Mesh(new THREE.TorusGeometry(0.0135, 0.0015, 6, 20), mat('#0f172a'));
      mark.rotation.x = Math.PI / 2;
      mark.position.y = 0.25;
      const stopper = cyl(0.015, 0.012, 0.03, plasticMat('#1d4ed8'), 12);
      stopper.position.y = 0.345;
      const inBulb = sphere(0.066, mat('#bae6fd', { transparent: true, opacity: 0.6 }), 20);
      inBulb.position.y = 0.07;
      const inNeck = fluid('#bae6fd', 0.011, 0.14);
      inNeck.position.y = 0.13;
      g.add(bulb, neck, mark, stopper, inBulb, inNeck);
      return {
        g,
        apply: (s) => {
          inBulb.visible = s.vol > 0.5;
          inBulb.scale.setScalar(Math.min(1, Math.cbrt(s.vol / 90)));
          // Cổ bình: 90 → 100 mL dâng từ 0,13 m tới vạch 0,25 m
          const over = Math.max(0, s.vol - 90);
          inNeck.visible = over > 0;
          inNeck.scale.y = Math.max(0.01, Math.min(1.3, over / 11.7));
          stopper.visible = s.mixed === 1;
        },
        tick: noop
      };
    }
    case 'can-dien-tu': {
      const body = box(0.24, 0.05, 0.26, plasticMat('#e2e8f0'));
      body.position.y = 0.025;
      const pan = cyl(0.085, 0.085, 0.01, metalMat('#cbd5e1'), 28);
      pan.position.set(0, 0.06, 0.01);
      const disp = makeDisplay(0.12, 0.035);
      disp.mesh.position.set(0, 0.04, 0.131);
      disp.mesh.rotation.x = -0.35;
      const btn = box(0.03, 0.01, 0.015, plasticMat('#1d4ed8'));
      btn.position.set(0.085, 0.052, 0.1);
      g.add(body, pan, disp.mesh, btn);
      return {
        g,
        apply: (s, w, items) => {
          const v = s.on ? grossMass(w, items, slot) - s.tare : 0;
          disp.set(s.on ? `${fmt(v)} g` : '', '#86efac');
        },
        tick: noop
      };
    }
    case 'bep-khuay-tu': {
      const body = box(0.24, 0.08, 0.24, plasticMat('#f8fafc'));
      body.position.y = 0.04;
      const plate = cyl(0.095, 0.095, 0.01, mat('#64748b', { roughness: 0.4 }), 28);
      plate.position.y = 0.085;
      const knobs = [-0.06, 0.06].map((x) => {
        const k = cyl(0.018, 0.018, 0.02, plasticMat('#0f172a'), 14);
        k.rotation.x = Math.PI / 2;
        k.position.set(x, 0.04, 0.125);
        return k;
      });
      const bar = box(0.035, 0.008, 0.008, plasticMat('#f8fafc'));
      bar.position.y = 0.1;
      const disp = makeDisplay(0.08, 0.03);
      disp.mesh.position.set(0, 0.06, 0.121);
      g.add(body, plate, ...knobs, bar, disp.mesh);
      let spin = 0;
      return {
        g,
        apply: (s, w, items) => {
          const hot = Math.max(0, Math.min(1, (s.plate - 25) / 250));
          stdMat(plate).color.set('#64748b').lerp(new THREE.Color('#ef4444'), hot);
          stdMat(plate).emissive.set('#7f1d1d').multiplyScalar(hot);
          knobs[0].rotation.z = -(s.heat ?? 0) * 0.8;
          spin = s.stir ? 12 : 0;
          bar.visible = items.some((_, k) => (w.links[k] ?? -1) === slot);
          disp.set(`${HOTPLATE_W[s.heat] ?? 0} W ${fmt(s.plate, 0)}°`, s.plate > 50 ? '#fca5a5' : '#86efac');
        },
        tick: (dt) => {
          bar.rotation.y += spin * dt;
        }
      };
    }
    case 'may-do-ph': {
      const probe = cyl(0.007, 0.007, 0.3, plasticMat('#1e293b'), 10);
      probe.position.y = 0.17;
      const tip = sphere(0.009, glassMat(), 10);
      tip.position.y = 0.02;
      const meter = box(0.07, 0.11, 0.03, plasticMat('#facc15'));
      meter.position.set(0, 0.37, 0);
      const disp = makeDisplay(0.055, 0.03);
      disp.mesh.position.set(0, 0.39, 0.016);
      g.add(probe, tip, meter, disp.mesh);
      return {
        g,
        apply: (_s, w, items) => {
          const v = firstReading(w, items, slot);
          disp.set(v.startsWith('—') ? 'pH --' : `pH ${v}`, '#86efac');
        },
        tick: noop
      };
    }
    case 'dua-thuy-tinh': {
      const rod = cyl(0.005, 0.005, 0.3, glassMat(), 8);
      rod.position.y = 0.15;
      const pivot = new THREE.Group();
      pivot.rotation.z = 0.22;
      pivot.add(rod);
      g.add(pivot);
      let last = -1;
      let t = -1;
      return {
        g,
        apply: (s) => {
          if (last >= 0 && s.stirs > last) t = 0;
          last = s.stirs;
        },
        tick: (dt) => {
          if (t < 0) return;
          t += dt;
          pivot.rotation.y = t * 9;
          if (t > 2) t = -1;
        }
      };
    }
    case 'pheu-loc': {
      const stem = cyl(0.006, 0.006, 0.07, glassMat(), 8, true);
      stem.position.y = 0.035;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.09, 24, 1, true), glassMat());
      cone.rotation.x = Math.PI;
      cone.position.y = 0.115;
      const paperM = mat('#f8fafc', { side: THREE.DoubleSide, roughness: 0.9 });
      const paper = new THREE.Mesh(new THREE.ConeGeometry(0.066, 0.08, 4, 1, true), paperM);
      paper.rotation.x = Math.PI;
      paper.position.y = 0.12;
      const residue = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.03, 12), mat('#f1f5f9', { roughness: 1 }));
      residue.rotation.x = Math.PI;
      residue.position.y = 0.095;
      g.add(stem, cone, paper, residue);
      return {
        g,
        apply: (s) => {
          paper.visible = s.paper === 1;
          residue.visible = s.paper === 1 && s.residue > 0.01;
          residue.scale.setScalar(Math.min(1.6, 0.6 + s.residue));
        },
        tick: noop
      };
    }
    case 'gia-sat': {
      const base = box(0.3, 0.02, 0.18, metalMat('#334155', 0.5));
      base.position.set(0.05, 0.01, 0);
      const rod = cyl(0.008, 0.008, 0.7, metalMat('#94a3b8'), 10);
      rod.position.set(-0.06, 0.36, 0);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.005, 8, 24), metalMat('#94a3b8'));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0.16, 0.42, 0);
      const arm = box(0.16, 0.008, 0.008, metalMat('#94a3b8'));
      arm.position.set(0.02, 0.42, 0);
      const boss = box(0.03, 0.03, 0.03, metalMat('#475569'));
      boss.position.set(-0.06, 0.42, 0);
      const screw = cyl(0.006, 0.006, 0.04, metalMat('#475569'), 8);
      screw.rotation.x = Math.PI / 2;
      screw.position.set(-0.06, 0.42, 0.03);
      g.add(base, rod, ring, arm, boss, screw);
      return {
        g,
        apply: (s) => {
          screw.position.z = s.clamp ? 0.022 : 0.035;
          boss.rotation.y = s.clamp ? 0 : 0.12;
        },
        tick: noop
      };
    }
    case 'binh-tia': {
      const body = cyl(0.045, 0.05, 0.16, mat('#f8fafc', { transparent: true, opacity: 0.85, roughness: 0.5 }), 20);
      body.position.y = 0.08;
      const water = fluid('#bae6fd', 0.042, 0.14);
      water.position.y = 0.005;
      const cap = cyl(0.02, 0.025, 0.03, plasticMat('#e11d48'), 12);
      cap.position.y = 0.175;
      const nozzle = cyl(0.004, 0.004, 0.1, plasticMat('#f8fafc'), 6);
      nozzle.rotation.z = Math.PI / 2.6;
      nozzle.position.set(0.04, 0.21, 0);
      g.add(body, water, cap, nozzle);
      return {
        g,
        apply: (s) => {
          water.scale.y = Math.max(0.02, s.left / 500);
        },
        tick: noop
      };
    }
    case 'chen-su': {
      const geo = new THREE.SphereGeometry(0.055, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
      const bowl = new THREE.Mesh(geo, mat('#f8fafc', { side: THREE.DoubleSide, roughness: 0.35 }));
      bowl.position.y = 0.055;
      const sol = cyl(0.04, 0.04, 0.004, mat('#bae6fd', { transparent: true, opacity: 0.75 }), 20);
      sol.position.y = 0.02;
      const crystals = new THREE.Group();
      for (let k = 0; k < 14; k++) {
        const c = box(0.006, 0.006, 0.006, mat('#ffffff', { roughness: 0.2 }));
        const a = k * 2.4;
        const r = 0.006 + (k % 5) * 0.006;
        c.position.set(Math.cos(a) * r, 0.006, Math.sin(a) * r);
        c.rotation.set(a, a * 0.7, 0);
        crystals.add(c);
      }
      const steamM = new THREE.MeshBasicMaterial({ color: '#f8fafc', transparent: true, opacity: 0 });
      const steam = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 12, 1, true), steamM);
      steam.rotation.x = Math.PI;
      steam.position.y = 0.11;
      g.add(bowl, sol, crystals, steam);
      return {
        g,
        apply: (s) => {
          sol.visible = s.vol > 0.01;
          sol.scale.set(0.5 + Math.min(1, s.vol / 10) * 0.5, 1, 0.5 + Math.min(1, s.vol / 10) * 0.5);
          sol.position.y = 0.006 + Math.min(1, s.vol / 10) * 0.025;
          crystals.visible = s.vol <= 0.01 && s.salt > 0.5;
          steamM.opacity = s.T > 85 && s.vol > 0.01 ? 0.3 : 0;
          stdMat(bowl).color.set(s.T > 250 ? '#fecaca' : '#f8fafc');
        },
        tick: noop
      };
    }
    case 'tu-hut': {
      const frame = metalMat('#e2e8f0', 0.5);
      const back = box(0.8, 0.8, 0.02, frame);
      back.position.set(0, 0.4, -0.24);
      const left = box(0.02, 0.8, 0.5, frame);
      left.position.set(-0.4, 0.4, 0);
      const right = left.clone();
      right.position.x = 0.4;
      const top = box(0.82, 0.12, 0.5, frame);
      top.position.set(0, 0.86, 0);
      const sash = box(0.76, 0.32, 0.01, mat('#bae6fd', { transparent: true, opacity: 0.18, roughness: 0.05 }));
      sash.position.set(0, 0.62, 0.25);
      const ledM = new THREE.MeshBasicMaterial({ color: '#22c55e', toneMapped: false });
      const led = new THREE.Mesh(new THREE.CircleGeometry(0.015, 12), ledM);
      led.position.set(0.3, 0.86, 0.252);
      const fan = new THREE.Group();
      fan.position.set(0, 0.86, 0.252);
      for (let k = 0; k < 3; k++) {
        const blade = box(0.09, 0.02, 0.004, plasticMat('#475569'));
        blade.rotation.z = (k * Math.PI * 2) / 3;
        fan.add(blade);
      }
      const label = makeLabel('TỦ HÚT', { size: 22, bg: 'rgba(15,23,42,0.85)' });
      label.scale.multiplyScalar(0.6);
      label.position.set(-0.22, 0.86, 0.26);
      g.add(back, left, right, top, sash, led, fan, label);
      let spin = 0;
      return {
        g,
        apply: (s) => {
          ledM.color.set(s.fan ? '#22c55e' : '#64748b');
          spin = s.fan ? 10 : 0;
        },
        tick: (dt) => {
          fan.rotation.z += spin * dt;
        }
      };
    }
    case 'bang-mach-dien': {
      const board = box(0.42, 0.02, 0.26, plasticMat('#166534'));
      board.position.y = 0.01;
      const psu = box(0.1, 0.06, 0.08, plasticMat('#1e293b'));
      psu.position.set(-0.15, 0.05, -0.07);
      const psuDisp = makeDisplay(0.07, 0.025);
      psuDisp.mesh.position.set(-0.15, 0.06, -0.029);
      const resistor = cyl(0.012, 0.012, 0.06, mat('#d6b38a'), 12);
      resistor.rotation.z = Math.PI / 2;
      resistor.position.set(0.05, 0.035, -0.07);
      const bulbM = new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#facc15', emissiveIntensity: 0, transparent: true, opacity: 0.85 });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.025, 16, 12), bulbM);
      bulb.position.set(0.15, 0.06, -0.07);
      const socket = cyl(0.015, 0.015, 0.02, metalMat('#94a3b8'), 12);
      socket.position.set(0.15, 0.03, -0.07);
      const meters = [-0.07, 0.1].map((x, k) => {
        const face = cyl(0.04, 0.04, 0.02, plasticMat(k ? '#1d4ed8' : '#b91c1c'), 20);
        face.position.set(x, 0.03, 0.07);
        const d = makeDisplay(0.06, 0.022);
        d.mesh.rotation.x = -Math.PI / 2;
        d.mesh.position.set(x, 0.042, 0.07);
        g.add(face, d.mesh);
        return d;
      });
      const wireM = mat('#dc2626');
      const wire = box(0.36, 0.004, 0.004, wireM);
      wire.position.set(0, 0.024, 0);
      const keyLever = box(0.05, 0.006, 0.012, metalMat('#cbd5e1'));
      keyLever.position.set(-0.17, 0.03, 0.08);
      g.add(board, psu, psuDisp.mesh, resistor, bulb, socket, wire, keyLever);
      return {
        g,
        apply: (s) => {
          const I = circuitI(s);
          psuDisp.set(`${fmt(s.U, 1)} V`, '#86efac');
          meters[0].set(I > 3 ? 'OVER' : `${fmt(I, 2)} A`, I > 3 ? '#fca5a5' : '#86efac');
          meters[1].set(`${fmt(s.k ? s.U : 0, 1)} V`, '#93c5fd');
          resistor.visible = s.R !== 0;
          bulb.visible = s.R === 0;
          bulbM.emissiveIntensity = s.R === 0 ? Math.min(3, ((s.U * I) / 3) * 1.5) : 0;
          keyLever.rotation.z = s.k ? 0 : 0.5;
          stdMat(resistor).color.set(s.R !== 0 && s.U * I > 5 ? '#f97316' : '#d6b38a');
        },
        tick: noop
      };
    }
    case 'con-lac-don': {
      const base = box(0.22, 0.02, 0.16, metalMat('#334155', 0.5));
      base.position.y = 0.01;
      const rod = cyl(0.008, 0.008, 1.05, metalMat('#94a3b8'), 10);
      rod.position.set(-0.08, 0.53, 0);
      const arm = box(0.14, 0.012, 0.012, metalMat('#94a3b8'));
      arm.position.set(-0.01, 1.05, 0);
      const pivot = new THREE.Group();
      pivot.position.set(0.05, 1.045, 0);
      const string = cyl(0.0012, 0.0012, 1, mat('#f8fafc'), 4);
      string.geometry.translate(0, -0.5, 0);
      const bob = sphere(0.022, metalMat('#f59e0b', 0.25), 16);
      pivot.add(string, bob);
      const scale = box(0.004, 0.2, 0.004, mat('#0f172a'));
      scale.position.set(0.05, 0.12, -0.03);
      g.add(base, rod, arm, pivot, scale);
      let amp = 0;
      let len = 0.5;
      let t = 0;
      return {
        g,
        apply: (s) => {
          if (Math.abs(s.l - len) > 1e-6 || (s.amp > 0.05 && amp <= 0.05)) t = s.t;
          len = s.l;
          amp = s.amp;
          if (amp <= 0.05) t = 0;
          string.scale.y = len;
          bob.position.y = -len;
        },
        tick: (dt) => {
          if (amp <= 0.05) {
            pivot.rotation.z = 0;
            return;
          }
          t += dt;
          pivot.rotation.z = ((amp * Math.PI) / 180) * Math.cos(t * Math.sqrt(G / len));
        }
      };
    }
    case 'thuoc-kep': {
      const beam = box(0.22, 0.012, 0.02, metalMat('#e2e8f0', 0.25));
      beam.position.set(0, 0.03, 0);
      const fixed = box(0.012, 0.05, 0.02, metalMat('#e2e8f0', 0.25));
      fixed.position.set(-0.1, 0.005, 0);
      const slider = new THREE.Group();
      const sliderBody = box(0.04, 0.02, 0.024, metalMat('#cbd5e1', 0.25));
      sliderBody.position.y = 0.03;
      const jaw = box(0.012, 0.05, 0.02, metalMat('#cbd5e1', 0.25));
      jaw.position.set(-0.014, 0.005, 0);
      slider.add(sliderBody, jaw);
      const obj = sphere(0.01, metalMat('#94a3b8'), 12);
      obj.position.set(-0.085, -0.005, 0);
      const stand = box(0.24, 0.006, 0.06, plasticMat('#1e293b'));
      stand.position.y = -0.025;
      const holder = new THREE.Group();
      holder.position.y = 0.03;
      holder.add(beam, fixed, slider, obj, stand);
      g.add(holder);
      let want = -0.06;
      return {
        g,
        apply: (s) => {
          const mm = (CALIPER_OBJECTS[s.obj] ?? CALIPER_OBJECTS[0]).mm;
          obj.visible = s.open === 1;
          obj.scale.setScalar(Math.max(0.15, mm / 20));
          want = s.open ? -0.094 + 0.012 + mm / 1000 : -0.03;
        },
        tick: (dt) => {
          slider.position.x += (want - slider.position.x) * Math.min(1, dt * 6);
        }
      };
    }
    case 'bo-quang-hoc': {
      const disc = cyl(0.16, 0.16, 0.01, mat('#f8fafc'), 40);
      disc.position.y = 0.005;
      const ticks = new THREE.Group();
      for (let k = 0; k < 36; k++) {
        const tk = box(0.002, 0.001, k % 9 === 0 ? 0.02 : 0.01, mat('#0f172a'));
        const a = (k / 36) * Math.PI * 2;
        tk.position.set(Math.sin(a) * 0.15, 0.011, Math.cos(a) * 0.15);
        tk.rotation.y = a;
        ticks.add(tk);
      }
      const blockGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.03, 32, 1, false, -Math.PI / 2, Math.PI);
      const block = new THREE.Mesh(blockGeo, glassMat());
      block.position.y = 0.025;
      const normal = box(0.001, 0.001, 0.3, mat('#94a3b8'));
      normal.position.y = 0.012;
      const center = new THREE.Group();
      center.position.y = 0.028;
      const inc = ray(0.15, '#ef4444');
      const refr = ray(0.15, '#ef4444');
      const refl = ray(0.15, '#ef4444');
      center.add(inc.pivot, refr.pivot, refl.pivot);
      const laser = box(0.03, 0.025, 0.06, plasticMat('#1e293b'));
      laser.position.z = 0.17;
      inc.pivot.add(laser);
      g.add(disc, ticks, block, normal, center);
      return {
        g,
        apply: (s) => {
          const iRad = (s.i * Math.PI) / 180;
          inc.pivot.rotation.y = iRad;
          const r = refractAngle(s.i);
          inc.mesh.visible = s.on === 1;
          refr.mesh.visible = s.on === 1 && r !== null;
          refl.mesh.visible = s.on === 1;
          if (r !== null) refr.pivot.rotation.y = Math.PI + (r * Math.PI) / 180;
          refl.pivot.rotation.y = -iRad;
          // Gần góc giới hạn: tia khúc xạ mờ dần, tia phản xạ sáng dần
          const k = r === null ? 1 : Math.pow(Math.sin(iRad) / Math.sin((41.8 * Math.PI) / 180), 6);
          (refl.mesh.material as THREE.MeshBasicMaterial).opacity = 0.15 + 0.85 * Math.min(1, k);
          (refr.mesh.material as THREE.MeshBasicMaterial).opacity = r === null ? 0 : 1 - 0.8 * Math.min(1, k);
        },
        tick: noop
      };
    }
    case 'cam-bien-nhiet': {
      const probe = cyl(0.005, 0.005, 0.26, metalMat('#cbd5e1'), 8);
      probe.position.y = 0.15;
      const handle = cyl(0.01, 0.01, 0.06, plasticMat('#1e293b'), 10);
      handle.position.y = 0.31;
      const logger = box(0.09, 0.06, 0.03, plasticMat('#0ea5e9'));
      logger.position.set(0, 0.38, 0);
      const disp = makeDisplay(0.075, 0.03);
      disp.mesh.position.set(0, 0.385, 0.016);
      const ledM = new THREE.MeshBasicMaterial({ color: '#64748b', toneMapped: false });
      const led = new THREE.Mesh(new THREE.CircleGeometry(0.005, 10), ledM);
      led.position.set(0.035, 0.36, 0.016);
      g.add(probe, handle, logger, disp.mesh, led);
      let blink = 0;
      let rec = false;
      return {
        g,
        apply: (s) => {
          disp.set(`${fmt(s.T, 1)}°C`, '#86efac');
          rec = s.rec === 1;
        },
        tick: (dt) => {
          blink += dt;
          ledM.color.set(rec && Math.sin(blink * 6) > 0 ? '#ef4444' : '#64748b');
        }
      };
    }
    case 'be-on-nhiet': {
      const steel = metalMat('#cbd5e1', 0.35);
      const floor = box(0.36, 0.01, 0.24, steel);
      floor.position.y = 0.005;
      const walls = [
        [0, 0.07, 0.12, 0.36, 0.14, 0.01],
        [0, 0.07, -0.12, 0.36, 0.14, 0.01],
        [0.18, 0.07, 0, 0.01, 0.14, 0.24],
        [-0.18, 0.07, 0, 0.01, 0.14, 0.24]
      ].map(([x, y, z, w, h, d]) => {
        const m = box(w, h, d, steel);
        m.position.set(x, y, z);
        return m;
      });
      const water = box(0.35, 0.002, 0.23, mat('#7dd3fc', { transparent: true, opacity: 0.6, roughness: 0.05 }));
      water.position.y = 0.11;
      const panel = box(0.12, 0.05, 0.02, plasticMat('#1e293b'));
      panel.position.set(0, 0.06, 0.13);
      const disp = makeDisplay(0.1, 0.03);
      disp.mesh.position.set(0, 0.06, 0.141);
      g.add(floor, ...walls, water, panel, disp.mesh);
      let t = 0;
      let warm = 0;
      return {
        g,
        apply: (s) => {
          disp.set(`${fmt(s.T, 1)}/${fmt(s.set, 0)}°C`, s.on ? '#86efac' : '#94a3b8');
          warm = Math.max(0, Math.min(1, (s.T - 25) / 75));
          stdMat(water).color.set('#7dd3fc').lerp(new THREE.Color('#fda4af'), warm * 0.4);
        },
        tick: (dt) => {
          t += dt;
          water.position.y = 0.11 + Math.sin(t * 4) * 0.0015 * (0.3 + warm);
        }
      };
    }
    case 'kinh-lup': {
      const handle = cyl(0.01, 0.012, 0.1, plasticMat('#1e293b'), 10);
      handle.position.set(0, 0.05, 0);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.006, 8, 28), plasticMat('#1e293b'));
      ring.position.set(0, 0.145, 0);
      const lens = cyl(0.04, 0.04, 0.006, glassMat(), 28);
      lens.rotation.x = Math.PI / 2;
      lens.position.copy(ring.position);
      g.add(handle, ring, lens);
      return { g, apply: noop, tick: noop };
    }
    case 'noi-hap': {
      const body = cyl(0.17, 0.17, 0.36, metalMat('#e2e8f0', 0.3), 32);
      body.position.y = 0.18;
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.17, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2.6), metalMat('#cbd5e1', 0.3));
      lid.position.y = 0.36;
      const gaugeFace = cyl(0.04, 0.04, 0.01, mat('#f8fafc'), 24);
      gaugeFace.position.set(0, 0.47, 0.03);
      gaugeFace.rotation.x = Math.PI / 2.4;
      const needle = box(0.003, 0.03, 0.002, mat('#dc2626'));
      needle.geometry.translate(0, 0.015, 0);
      const needlePivot = new THREE.Group();
      needlePivot.position.set(0, 0.475, 0.038);
      needlePivot.rotation.x = -(Math.PI / 2 - Math.PI / 2.4);
      needlePivot.add(needle);
      const disp = makeDisplay(0.11, 0.035);
      disp.mesh.position.set(0, 0.22, 0.172);
      const handles = [-1, 1].map((sgn) => {
        const h = box(0.06, 0.015, 0.03, plasticMat('#0f172a'));
        h.position.set(sgn * 0.19, 0.33, 0);
        return h;
      });
      g.add(body, lid, gaugeFace, needlePivot, disp.mesh, ...handles);
      let want = 0;
      return {
        g,
        apply: (s) => {
          const p = Math.max(0, ((s.T - 100) / 21) * 1.05);
          want = -Math.min(1.5, p) * 1.8 + 1.3;
          disp.set(`${fmt(s.T, 0)}°C ${fmt(p, 2)}atm`, s.run ? '#fca5a5' : s.done ? '#86efac' : '#94a3b8');
        },
        tick: (dt) => {
          needle.rotation.z += (want - needle.rotation.z) * Math.min(1, dt * 4);
        }
      };
    }
    case 'binh-chua-chay': {
      const tank = cyl(0.06, 0.06, 0.36, mat('#dc2626', { roughness: 0.3, metalness: 0.3 }), 24);
      tank.position.y = 0.18;
      const dome = sphere(0.06, mat('#dc2626', { roughness: 0.3, metalness: 0.3 }), 16);
      dome.position.y = 0.36;
      const valve = box(0.04, 0.05, 0.03, metalMat('#1e293b'));
      valve.position.y = 0.43;
      const lever = box(0.1, 0.008, 0.02, metalMat('#1e293b'));
      lever.position.set(0.03, 0.465, 0);
      const pinM = mat('#facc15');
      const pin = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.003, 6, 14), pinM);
      pin.position.set(-0.03, 0.44, 0.02);
      const hose = cyl(0.008, 0.008, 0.26, plasticMat('#0f172a'), 8);
      hose.position.set(0.075, 0.3, 0);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.09, 14, 1, true), plasticMat('#0f172a'));
      horn.position.set(0.075, 0.15, 0);
      const cloudM = new THREE.MeshBasicMaterial({ color: '#f8fafc', transparent: true, opacity: 0 });
      const cloud = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), cloudM);
      cloud.position.set(0.09, 0.08, 0.15);
      const label = makeLabel('CO₂', { size: 22, bg: 'rgba(248,250,252,0.95)', color: '#b91c1c' });
      label.scale.multiplyScalar(0.5);
      label.position.set(0, 0.2, 0.065);
      g.add(tank, dome, valve, lever, pin, hose, horn, cloud, label);
      let charge = 100;
      let puff = 0;
      return {
        g,
        apply: (s) => {
          pin.visible = s.pin === 1;
          if (s.charge < charge) puff = 1.2;
          charge = s.charge;
        },
        tick: (dt) => {
          puff = Math.max(0, puff - dt);
          cloudM.opacity = puff > 0 ? Math.min(0.6, puff) : 0;
          cloud.scale.setScalar(1 + (1.2 - puff));
        }
      };
    }
    case 'tram-rua-mat': {
      const post = cyl(0.025, 0.035, 0.3, metalMat('#94a3b8'), 12);
      post.position.y = 0.15;
      const bowl = cyl(0.13, 0.08, 0.06, mat('#16a34a', { side: THREE.DoubleSide }), 24, true);
      bowl.position.y = 0.33;
      const bottom = cyl(0.08, 0.08, 0.005, mat('#16a34a'), 24);
      bottom.position.y = 0.3;
      const nozzles = [-0.04, 0.04].map((x) => {
        const n = cyl(0.012, 0.012, 0.04, plasticMat('#facc15'), 10);
        n.position.set(x, 0.33, 0);
        return n;
      });
      const jets = [-0.04, 0.04].map((x) => {
        const j = cyl(0.006, 0.012, 0.1, mat('#bae6fd', { transparent: true, opacity: 0.6 }), 8);
        j.position.set(x, 0.4, 0);
        return j;
      });
      const sign = makeLabel('RỬA MẮT', { size: 20, bg: 'rgba(22,163,74,0.95)' });
      sign.scale.multiplyScalar(0.5);
      sign.position.set(0, 0.2, 0.05);
      g.add(post, bowl, bottom, ...nozzles, ...jets, sign);
      let run = false;
      let t = 0;
      return {
        g,
        apply: (s) => {
          run = s.run === 1;
        },
        tick: (dt) => {
          t += dt;
          jets.forEach((j) => {
            j.visible = run;
            j.scale.y = 1 + Math.sin(t * 12) * 0.08;
          });
        }
      };
    }
    case 'hop-so-cuu': {
      const cab = box(0.26, 0.2, 0.1, mat('#f8fafc'));
      cab.position.y = 0.1;
      const door = new THREE.Group();
      door.position.set(-0.13, 0.1, 0.05);
      const panel = box(0.26, 0.2, 0.01, mat('#f8fafc'));
      panel.position.x = 0.13;
      const crossV = box(0.03, 0.1, 0.004, mat('#dc2626'));
      crossV.position.set(0.13, 0, 0.007);
      const crossH = box(0.1, 0.03, 0.004, mat('#dc2626'));
      crossH.position.set(0.13, 0, 0.007);
      door.add(panel, crossV, crossH);
      const items = [
        [-0.07, '#f1f5f9'],
        [0, '#bfdbfe'],
        [0.07, '#fde68a']
      ].map(([x, c]) => {
        const it = box(0.05, 0.08, 0.05, mat(c as string));
        it.position.set(x as number, 0.06, 0);
        return it;
      });
      g.add(cab, door, ...items);
      let want = 0;
      return {
        g,
        apply: (s) => {
          want = s.opened ? -1.9 : 0;
        },
        tick: (dt) => {
          door.rotation.y += (want - door.rotation.y) * Math.min(1, dt * 5);
        }
      };
    }
    case 'thung-thai': {
      const bin = cyl(0.11, 0.09, 0.3, plasticMat('#facc15'), 20);
      bin.position.y = 0.15;
      const lid = cyl(0.115, 0.115, 0.02, plasticMat('#1e293b'), 20);
      lid.position.y = 0.31;
      const band = cyl(0.111, 0.111, 0.04, plasticMat('#1e293b'), 20);
      band.position.y = 0.2;
      const label = makeLabel('CHẤT THẢI HÓA HỌC', { size: 18, bg: 'rgba(250,204,21,0.95)', color: '#0f172a' });
      label.scale.multiplyScalar(0.5);
      label.position.set(0, 0.12, 0.12);
      g.add(bin, lid, band, label);
      let want = 0;
      let last = 0;
      let t = 0;
      return {
        g,
        apply: (s) => {
          if (s.vol > last) t = 1;
          last = s.vol;
        },
        tick: (dt) => {
          t = Math.max(0, t - dt);
          want = t > 0 ? -0.9 : 0;
          lid.rotation.x += (want - lid.rotation.x) * Math.min(1, dt * 6);
        }
      };
    }
    default:
      return null;
  }
}

/** Màu dung dịch của chai hóa chất mới */
export const PRO_BOTTLES: Record<string, { color: string; label: string; dark?: boolean }> = {
  'chai-naoh': { color: '#f8fafc', label: 'NaOH' },
  'chai-hcl': { color: '#f8fafc', label: 'HCl' },
  'chai-phenol': { color: '#fdf2f8', label: 'Phenolphthalein' },
  'chai-nacl': { color: '#f0f9ff', label: 'NaCl' },
  'chai-agno3': { color: '#f8fafc', label: 'AgNO₃', dark: true }
};