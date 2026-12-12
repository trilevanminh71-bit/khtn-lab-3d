/**
 * engines/sandboxPlusScene.ts — MÔ HÌNH 3D bộ thiết bị bổ sung cho cả 3 môn (chế độ Tự do thí nghiệm).
 * Đầu vào : mã thiết bị, chỗ trên bàn; mỗi lần mô phỏng đổi thì apply(trạng thái, thế giới, danh sách) cập nhật hình.
 * Đầu ra  : nhóm Three.js dựng từ khối cơ bản (siêu nhẹ, không tải tệp ngoài), màn hình số hiển thị giá trị thật và
 *           chuyển động: xe lăn chạy trên ray, lò xo giãn, đòn bẩy nghiêng, sóng trên dao động kí, kim la bàn quay,
 *           bọt khí điện phân / quang hợp, rotor li tâm, xoắn kép DNA xoay, vòi sen xả nước.
 * Ý nghĩa : học sinh thấy hình dạng và cách đọc thiết bị trước khi vào phòng thí nghiệm thật.
 */
import * as THREE from 'three';
import { mixLook } from './sandboxMixing';
import {
  bubbleRate,
  compassHeading,
  DENSITY_OBJECTS,
  electrolysisI,
  generatorFreq,
  leverTilt,
  plusReadouts,
  springStretch
} from './sandboxPlus';
import type { ProBuilt } from './sandboxProScene';
import { box, cyl, glassMat, makeDisplay, makeLabel, mat, metalMat, plasticMat, sphere } from './sceneKit';

const noop = (): void => undefined;
const fmt = (v: number, d = 2): string => v.toFixed(d).replace('.', ',');
const stdMat = (m: THREE.Mesh): THREE.MeshStandardMaterial => m.material as THREE.MeshStandardMaterial;

function fluid(color: string, r: number, h: number): THREE.Mesh {
  const m = cyl(r, r, h, mat(color, { transparent: true, opacity: 0.7, roughness: 0.2 }), 20);
  m.geometry.translate(0, h / 2, 0);
  return m;
}
function reading(w: Parameters<typeof plusReadouts>[0], items: string[], slot: number, k = 0): string {
  return plusReadouts(w, items, slot)?.[k]?.value ?? '';
}
/** Chuỗi bọt khí nhỏ dâng lên trong ống, tốc độ đặt bằng rate (0 = không có bọt) */
function bubbleColumn(n: number, r: number, h: number): { g: THREE.Group; tick(dt: number, rate: number): void } {
  const g = new THREE.Group();
  const bs: THREE.Mesh[] = [];
  for (let k = 0; k < n; k++) {
    const b = sphere(0.004, mat('#f8fafc', { transparent: true, opacity: 0.8 }), 6);
    b.position.set((Math.random() - 0.5) * r, (k / n) * h, (Math.random() - 0.5) * r);
    bs.push(b);
    g.add(b);
  }
  return {
    g,
    tick: (dt, rate) => {
      g.visible = rate > 0;
      for (const b of bs) {
        b.position.y += dt * 0.06 * Math.min(3, rate);
        if (b.position.y > h) b.position.y = 0;
      }
    }
  };
}

/** Dựng thiết bị; null = không phải thiết bị của module này */
export function buildPlusEquipment(id: string, slot: number): ProBuilt | null {
  const g = new THREE.Group();
  switch (id) {
    case 'dong-ho-bam-giay': {
      const body = cyl(0.045, 0.045, 0.018, metalMat('#cbd5e1'), 28);
      body.rotation.x = Math.PI / 2;
      body.position.y = 0.06;
      const face = makeDisplay(0.06, 0.025);
      face.mesh.position.set(0, 0.06, 0.0095);
      const crown = cyl(0.007, 0.007, 0.015, metalMat('#94a3b8'), 10);
      crown.position.y = 0.112;
      const stand = box(0.05, 0.015, 0.03, plasticMat('#1e293b'));
      stand.position.y = 0.0075;
      g.add(body, face.mesh, crown, stand);
      return { g, apply: (s) => face.set(`${fmt(s.t, 2)} s`, s.run ? '#86efac' : '#22d3ee'), tick: noop };
    }
    case 'thuoc-met': {
      const caseM = box(0.08, 0.08, 0.035, plasticMat('#facc15'));
      caseM.position.y = 0.04;
      const tape = box(0.25, 0.002, 0.02, mat('#fde68a'));
      tape.geometry.translate(0.125, 0, 0);
      tape.position.set(0.04, 0.01, 0);
      g.add(caseM, tape);
      return {
        g,
        apply: (s) => {
          tape.scale.x = s.d >= 0 ? Math.min(6, Math.max(0.2, s.d / 0.25)) : 0.2;
        },
        tick: noop
      };
    }
    case 'xe-lan': {
      const rail = box(1.1, 0.02, 0.08, metalMat('#94a3b8'));
      rail.position.y = 0.01;
      const pulley = cyl(0.025, 0.025, 0.012, plasticMat('#0f172a'), 18);
      pulley.rotation.x = Math.PI / 2;
      pulley.position.set(0.57, 0.06, 0);
      const cart = new THREE.Group();
      const cb = box(0.12, 0.04, 0.07, plasticMat('#2563eb'));
      cb.position.y = 0.04;
      cart.add(cb);
      for (const [x, z] of [[-0.04, -0.038], [0.04, -0.038], [-0.04, 0.038], [0.04, 0.038]]) {
        const wh = cyl(0.012, 0.012, 0.008, plasticMat('#0f172a'), 12);
        wh.rotation.x = Math.PI / 2;
        wh.position.set(x, 0.022, z);
        cart.add(wh);
      }
      const hang = box(0.03, 0.04, 0.03, metalMat('#475569'));
      const string = box(0.002, 0.002, 0.002, mat('#f8fafc'));
      g.add(rail, pulley, cart, hang, string);
      let x = 0;
      return {
        g,
        apply: (s) => {
          x = s.x;
          hang.scale.y = 0.6 + s.m / 200;
        },
        tick: () => {
          cart.position.x = -0.48 + x;
          hang.position.set(0.6, Math.max(0.02, 0.05 - x * 0.03), 0);
          const sx = 0.6 - (cart.position.x + 0.06);
          string.scale.set(sx / 0.002, 1, 1);
          string.position.set(cart.position.x + 0.06 + sx / 2, 0.06, 0);
        }
      };
    }
    case 'lo-xo-hooke': {
      const base = box(0.16, 0.02, 0.12, metalMat('#475569'));
      base.position.y = 0.01;
      const pole = cyl(0.008, 0.008, 0.6, metalMat(), 10);
      pole.position.set(-0.06, 0.3, 0);
      const arm = box(0.12, 0.01, 0.01, metalMat());
      arm.position.set(0, 0.59, 0);
      const ruler = box(0.02, 0.45, 0.004, mat('#fef9c3'));
      ruler.position.set(0.05, 0.36, -0.02);
      const spring = new THREE.Group();
      const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1, 12, 8, true), mat('#64748b', { wireframe: true }));
      coil.geometry.translate(0, -0.5, 0);
      spring.add(coil);
      spring.position.set(0, 0.585, 0);
      const weights = new THREE.Group();
      g.add(base, pole, arm, ruler, spring, weights);
      return {
        g,
        apply: (s) => {
          const L = 0.1 + springStretch(s.n) * 1.5 + (s.over ? 0.018 : 0);
          coil.scale.y = L;
          weights.clear();
          for (let k = 0; k < s.n; k++) {
            const wgt = cyl(0.016, 0.016, 0.018, metalMat('#a16207'), 14);
            wgt.position.y = -k * 0.02;
            weights.add(wgt);
          }
          weights.position.set(0, 0.585 - L - 0.012, 0);
        },
        tick: noop
      };
    }
    case 'don-bay': {
      const stand = cyl(0.01, 0.01, 0.3, metalMat(), 10);
      stand.position.y = 0.15;
      const foot = box(0.18, 0.015, 0.1, metalMat('#475569'));
      foot.position.y = 0.0075;
      const beam = new THREE.Group();
      beam.position.y = 0.3;
      const bar = box(0.66, 0.02, 0.012, plasticMat('#e2e8f0'));
      beam.add(bar);
      const loads = new THREE.Group();
      beam.add(loads);
      g.add(stand, foot, beam);
      let want = 0;
      return {
        g,
        apply: (s) => {
          want = -leverTilt(s);
          loads.clear();
          const hangAt = (n: number, d: number, side: number): void => {
            for (let k = 0; k < n; k++) {
              const wgt = cyl(0.012, 0.012, 0.016, metalMat('#a16207'), 12);
              wgt.position.set(side * d * 0.05, -0.04 - k * 0.018, 0);
              loads.add(wgt);
            }
          };
          hangAt(s.nL, s.dL, -1);
          hangAt(s.nR, s.dR, 1);
        },
        tick: (dt) => {
          beam.rotation.z += (want - beam.rotation.z) * Math.min(1, dt * 3);
        }
      };
    }
    case 'may-phat-am': {
      const body = box(0.2, 0.09, 0.14, plasticMat('#e2e8f0'));
      body.position.y = 0.045;
      const disp = makeDisplay(0.1, 0.035);
      disp.mesh.position.set(-0.03, 0.055, 0.071);
      const knob = cyl(0.015, 0.015, 0.02, plasticMat('#0f172a'), 14);
      knob.rotation.x = Math.PI / 2;
      knob.position.set(0.065, 0.05, 0.075);
      const spk = cyl(0.05, 0.05, 0.03, plasticMat('#1e293b'), 24);
      spk.rotation.x = Math.PI / 2;
      spk.position.set(0, 0.06, -0.15);
      const cone = cyl(0.035, 0.01, 0.02, mat('#475569'), 20);
      cone.rotation.x = -Math.PI / 2;
      cone.position.set(0, 0.06, -0.13);
      g.add(body, disp.mesh, knob, spk, cone);
      let on = 0;
      let t = 0;
      return {
        g,
        apply: (s) => {
          on = s.on;
          disp.set(s.on ? `${s.f} Hz` : '', '#86efac');
        },
        tick: (dt) => {
          t += dt;
          cone.position.z = -0.13 + (on ? Math.sin(t * 60) * 0.003 : 0);
        }
      };
    }
    case 'dao-dong-ky': {
      const body = box(0.3, 0.18, 0.2, plasticMat('#cbd5e1'));
      body.position.y = 0.09;
      const scr = box(0.17, 0.11, 0.002, mat('#052e16'));
      scr.position.set(-0.04, 0.1, 0.101);
      const pts = 80;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(pts * 3), 3));
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: '#4ade80', toneMapped: false }));
      line.position.set(-0.04, 0.1, 0.103);
      const grid = new THREE.Group();
      for (let k = -4; k <= 4; k++) {
        const v = box(0.0006, 0.11, 0.0005, mat('#166534'));
        v.position.set(-0.04 + k * 0.017, 0.1, 0.1025);
        grid.add(v);
      }
      const knobs = [0.07, 0.11].map((x) => {
        const k = cyl(0.012, 0.012, 0.015, plasticMat('#0f172a'), 12);
        k.rotation.x = Math.PI / 2;
        k.position.set(x, 0.1, 0.105);
        return k;
      });
      g.add(body, scr, grid, line, ...knobs);
      let cycles = 0;
      let phase = 0;
      return {
        g,
        apply: (s, w, items) => {
          const f = generatorFreq(w, items, slot);
          cycles = f ? (10 * s.div * f) / 1000 : 0;
        },
        tick: (dt) => {
          phase += dt * 2;
          const a = geo.getAttribute('position') as THREE.BufferAttribute;
          for (let k = 0; k < pts; k++) {
            const u = k / (pts - 1);
            const y = cycles ? 0.035 * Math.sin(2 * Math.PI * Math.min(cycles, 40) * u + phase) : 0;
            a.setXYZ(k, -0.085 + u * 0.17, y, 0);
          }
          a.needsUpdate = true;
        }
      };
    }
    case 'nam-cham': {
      const n = box(0.08, 0.025, 0.03, mat('#dc2626', { roughness: 0.5 }));
      n.position.set(0.04, 0.0125, 0);
      const sP = box(0.08, 0.025, 0.03, mat('#2563eb', { roughness: 0.5 }));
      sP.position.set(-0.04, 0.0125, 0);
      const ln = makeLabel('N', { size: 22, bg: 'rgba(0,0,0,0)', color: '#ffffff' });
      ln.scale.multiplyScalar(0.25);
      ln.position.set(0.06, 0.04, 0);
      const ls = makeLabel('S', { size: 22, bg: 'rgba(0,0,0,0)', color: '#ffffff' });
      ls.scale.multiplyScalar(0.25);
      ls.position.set(-0.06, 0.04, 0);
      const bar = new THREE.Group();
      bar.add(n, sP, ln, ls);
      g.add(bar);
      return { g, apply: (s) => { bar.rotation.y = s.flip ? Math.PI : 0; }, tick: noop };
    }
    case 'la-ban': {
      const bowl = cyl(0.05, 0.05, 0.02, plasticMat('#334155'), 28);
      bowl.position.y = 0.01;
      const dial = cyl(0.045, 0.045, 0.002, mat('#f8fafc'), 28);
      dial.position.y = 0.021;
      const needle = new THREE.Group();
      const nTip = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.04, 4), mat('#dc2626'));
      nTip.rotation.x = -Math.PI / 2;
      nTip.position.z = -0.02;
      const sTip = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.04, 4), mat('#94a3b8'));
      sTip.rotation.x = Math.PI / 2;
      sTip.position.z = 0.02;
      needle.add(nTip, sTip);
      needle.position.y = 0.026;
      const glass = cyl(0.05, 0.05, 0.002, glassMat(), 28);
      glass.position.y = 0.032;
      g.add(bowl, dial, needle, glass);
      let want = 0;
      return {
        g,
        apply: (_s, w, items) => {
          want = (-compassHeading(w, items, slot).deg * Math.PI) / 180;
        },
        tick: (dt) => {
          needle.rotation.y += (want - needle.rotation.y) * Math.min(1, dt * 4);
        }
      };
    }
    case 'bo-khoi-luong-rieng': {
      const foot = cyl(0.045, 0.045, 0.012, glassMat(), 6);
      foot.position.y = 0.006;
      const tube = cyl(0.03, 0.03, 0.3, glassMat(), 20, true);
      tube.position.y = 0.16;
      const water = fluid('#bae6fd', 0.027, 0.15);
      water.position.y = 0.012;
      const obj = box(0.03, 0.03, 0.03, metalMat('#cbd5e1'));
      const tray = box(0.12, 0.01, 0.08, plasticMat('#e2e8f0'));
      tray.position.set(0.12, 0.005, 0);
      g.add(foot, tube, water, obj, tray);
      return {
        g,
        apply: (s) => {
          const o = DENSITY_OBJECTS[s.obj] ?? DENSITY_OBJECTS[0];
          stdMat(obj).color.set(['#cbd5e1', '#64748b', '#b45309', '#d6a76c'][s.obj] ?? '#cbd5e1');
          const rise = s.inWater ? Math.min(o.V, o.m) : 0;
          water.scale.y = (50 + rise) / 50;
          if (s.inWater) obj.position.set(0, o.m < o.V ? 0.012 + 0.15 * water.scale.y - 0.01 : 0.03, 0);
          else obj.position.set(0.12, 0.025, 0);
        },
        tick: noop
      };
    }
    case 'ap-ke-chu-u': {
      const tank = cyl(0.07, 0.07, 0.26, glassMat(), 24, true);
      tank.position.set(-0.1, 0.13, 0);
      const liq = fluid('#93c5fd', 0.067, 0.22);
      liq.position.set(-0.1, 0.005, 0);
      const probe = cyl(0.004, 0.004, 0.3, metalMat(), 8);
      const left = fluid('#ef4444', 0.006, 0.1);
      const right = fluid('#ef4444', 0.006, 0.1);
      left.position.set(0.08, 0.05, 0);
      right.position.set(0.14, 0.05, 0);
      const tubes = [0.08, 0.14].map((x) => {
        const t = cyl(0.008, 0.008, 0.3, glassMat(), 10, true);
        t.position.set(x, 0.17, 0);
        return t;
      });
      const bottom = box(0.07, 0.012, 0.016, glassMat());
      bottom.position.set(0.11, 0.025, 0);
      const board = box(0.12, 0.34, 0.01, mat('#fef9c3'));
      board.position.set(0.11, 0.18, -0.02);
      g.add(tank, liq, probe, left, right, ...tubes, bottom, board);
      return {
        g,
        apply: (s) => {
          stdMat(liq).color.set(['#93c5fd', '#bfdbfe', '#fde68a'][s.liq] ?? '#93c5fd');
          probe.position.set(-0.1, 0.225 - s.h / 100 + 0.15, 0);
          const rho = [1, 1.2, 0.8][s.liq] ?? 1;
          const dh = (rho * s.h) / 100; // m chênh lệch
          left.scale.y = Math.max(0.05, (0.1 - dh / 2) / 0.1 + 0.5);
          right.scale.y = Math.max(0.05, (0.1 + dh / 2) / 0.1 + 0.5);
        },
        tick: noop
      };
    }
    case 'nhiet-luong-ke': {
      const outer = cyl(0.07, 0.07, 0.14, plasticMat('#f8fafc'), 24);
      outer.position.y = 0.07;
      const lid = cyl(0.072, 0.072, 0.012, plasticMat('#1e293b'), 24);
      lid.position.y = 0.146;
      const thermo = cyl(0.004, 0.004, 0.2, glassMat(), 8);
      thermo.position.set(0.025, 0.2, 0);
      const stirrer = cyl(0.003, 0.003, 0.18, metalMat(), 6);
      stirrer.position.set(-0.025, 0.19, 0);
      const disp = makeDisplay(0.08, 0.03);
      disp.mesh.position.set(0, 0.08, 0.071);
      g.add(outer, lid, thermo, stirrer, disp.mesh);
      return { g, apply: (s) => disp.set(`${fmt(s.T, 1)} °C`, '#fca5a5'), tick: noop };
    }
    case 'dong-ho-van-nang': {
      const body = box(0.09, 0.16, 0.035, plasticMat('#f59e0b'));
      body.position.y = 0.08;
      body.rotation.x = -0.3;
      const disp = makeDisplay(0.07, 0.03);
      disp.mesh.position.set(0, 0.12, 0.03);
      disp.mesh.rotation.x = -0.3;
      const dial = cyl(0.022, 0.022, 0.01, plasticMat('#0f172a'), 16);
      dial.rotation.x = Math.PI / 2 - 0.3;
      dial.position.set(0, 0.07, 0.033);
      const leads = [-0.02, 0.02].map((x, k) => {
        const l = cyl(0.003, 0.003, 0.2, plasticMat(k ? '#dc2626' : '#0f172a'), 6);
        l.rotation.z = Math.PI / 2;
        l.position.set(x * 4 + 0.08 * (k ? 1 : -1), 0.01, 0.05);
        return l;
      });
      g.add(body, disp.mesh, dial, ...leads);
      return {
        g,
        apply: (s, w, items) => {
          dial.rotation.y = s.mode * 0.9;
          disp.set(s.shown < 0 ? '----' : s.val < 0 ? 'OL' : reading(w, items, slot, 1), '#0f172a');
        },
        tick: noop
      };
    }
    case 'pipet': {
      const stem = cyl(0.004, 0.004, 0.4, glassMat(), 8);
      stem.position.y = 0.24;
      const bulb = sphere(0.014, glassMat(), 14);
      bulb.scale.y = 2;
      bulb.position.y = 0.2;
      const liq = sphere(0.012, mat('#bae6fd', { transparent: true, opacity: 0.8 }), 12);
      liq.scale.y = 2;
      liq.position.y = 0.2;
      const pump = sphere(0.02, plasticMat('#dc2626'), 14);
      pump.position.y = 0.45;
      const stand = box(0.04, 0.02, 0.04, plasticMat('#1e293b'));
      stand.position.y = 0.01;
      const tip = cyl(0.002, 0.004, 0.04, glassMat(), 6);
      tip.position.y = 0.04;
      g.add(stem, bulb, liq, pump, stand, tip);
      return {
        g,
        apply: (s) => {
          liq.visible = s.vol > 0.01;
          if (liq.visible) stdMat(liq).color.set(mixLook(s).color);
        },
        tick: noop
      };
    }
    case 'giay-quy': {
      const pack = box(0.08, 0.015, 0.05, plasticMat('#7c3aed'));
      pack.position.y = 0.0075;
      const strip = box(0.012, 0.002, 0.06, mat('#a78bfa'));
      strip.position.set(0.06, 0.002, 0);
      const chart = box(0.09, 0.002, 0.02, mat('#f8fafc'));
      chart.position.set(0, 0.016, 0.04);
      const sw = ['#dc2626', '#f97316', '#facc15', '#84cc16', '#22c55e', '#0ea5e9', '#4338ca'].map((c, k) => {
        const p = box(0.011, 0.001, 0.014, mat(c));
        p.position.set(-0.039 + k * 0.013, 0.018, 0.04);
        return p;
      });
      g.add(pack, strip, chart, ...sw);
      return {
        g,
        apply: (s) => {
          stdMat(strip).color.set(s.ph < 0 ? '#a78bfa' : s.ph < 5 ? '#dc2626' : s.ph > 8 ? '#2563eb' : '#8b5cf6');
        },
        tick: noop
      };
    }
    case 'que-dom': {
      const stick = cyl(0.003, 0.003, 0.22, mat('#d6a76c', { roughness: 0.9 }), 6);
      stick.rotation.z = 1.2;
      stick.position.set(0, 0.04, 0);
      const tip = sphere(0.006, mat('#1c1917'), 8);
      tip.position.set(0.1, 0.085, 0);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.035, 10), new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.85 }));
      flame.position.set(0.105, 0.11, 0);
      const holder = box(0.06, 0.02, 0.03, plasticMat('#78350f'));
      holder.position.set(-0.08, 0.01, 0);
      g.add(stick, tip, flame, holder);
      let lit = 0;
      let t = 0;
      return {
        g,
        apply: (s) => {
          lit = s.lit;
          flame.visible = s.lit === 1;
          stdMat(tip).color.set(s.ember ? '#ef4444' : '#1c1917');
          stdMat(tip).emissive.set(s.ember ? '#b91c1c' : '#000000');
        },
        tick: (dt) => {
          t += dt;
          if (lit) flame.scale.setScalar(1 + 0.15 * Math.sin(t * 25));
        }
      };
    }
    case 'may-quang-pho': {
      const body = box(0.36, 0.14, 0.26, plasticMat('#f1f5f9'));
      body.position.y = 0.07;
      const lidM = box(0.1, 0.02, 0.1, plasticMat('#334155'));
      lidM.position.set(0.1, 0.15, 0);
      const cuv = box(0.012, 0.045, 0.012, glassMat());
      cuv.position.set(0.1, 0.17, 0);
      const disp = makeDisplay(0.14, 0.045);
      disp.mesh.position.set(-0.07, 0.09, 0.131);
      g.add(body, lidM, cuv, disp.mesh);
      return {
        g,
        apply: (s) => disp.set(s.A < 0 ? `${s.nm} nm` : `A ${fmt(Math.min(3, s.A), 3)}`, '#86efac'),
        tick: noop
      };
    }
    case 'binh-dien-phan': {
      const base = box(0.22, 0.02, 0.12, plasticMat('#1e293b'));
      base.position.y = 0.01;
      const res = sphere(0.04, glassMat(), 16);
      res.position.set(0, 0.42, 0);
      const cols = [-0.06, 0.06].map((x) => {
        const c = cyl(0.016, 0.016, 0.38, glassMat(), 14, true);
        c.position.set(x, 0.21, 0);
        return c;
      });
      const water = [-0.06, 0.06].map((x) => {
        const f = fluid('#e0f2fe', 0.014, 0.36);
        f.position.set(x, 0.02, 0);
        return f;
      });
      const bridge = box(0.12, 0.016, 0.016, glassMat());
      bridge.position.set(0, 0.06, 0);
      const lblH = makeLabel('H₂ (−)', { size: 18 });
      lblH.scale.multiplyScalar(0.35);
      lblH.position.set(-0.06, 0.44, 0.03);
      const lblO = makeLabel('O₂ (+)', { size: 18 });
      lblO.scale.multiplyScalar(0.35);
      lblO.position.set(0.06, 0.44, 0.03);
      const bubH = bubbleColumn(10, 0.01, 0.3);
      bubH.g.position.set(-0.06, 0.04, 0);
      const bubO = bubbleColumn(5, 0.01, 0.3);
      bubO.g.position.set(0.06, 0.04, 0);
      g.add(base, res, ...cols, ...water, bridge, lblH, lblO, bubH.g, bubO.g);
      let I = 0;
      return {
        g,
        apply: (s) => {
          I = electrolysisI(s);
          // Khí đẩy mực nước trong cột xuống (cột dài 36 cm ≈ 50 mL)
          water[0].scale.y = Math.max(0.1, 1 - s.h2 / 55);
          water[1].scale.y = Math.max(0.1, 1 - s.o2 / 55);
        },
        tick: (dt) => {
          bubH.tick(dt, I * 2);
          bubO.tick(dt, I);
        }
      };
    }
    case 'bo-chung-cat': {
      const flask = sphere(0.07, glassMat(), 20);
      flask.position.set(-0.3, 0.12, 0);
      const liq = sphere(0.064, mat('#e0f2fe', { transparent: true, opacity: 0.7 }), 16);
      liq.position.set(-0.3, 0.12, 0);
      const heater = cyl(0.08, 0.08, 0.05, plasticMat('#475569'), 20);
      heater.position.set(-0.3, 0.025, 0);
      const neck = cyl(0.012, 0.012, 0.12, glassMat(), 10);
      neck.position.set(-0.3, 0.25, 0);
      const cond = cyl(0.025, 0.025, 0.45, glassMat(), 14);
      cond.rotation.z = Math.PI / 2 + 0.35;
      cond.position.set(-0.05, 0.25, 0);
      const jacket = cyl(0.018, 0.018, 0.44, mat('#38bdf8', { transparent: true, opacity: 0.35 }), 12);
      jacket.rotation.copy(cond.rotation);
      jacket.position.copy(cond.position);
      const recv = cyl(0.04, 0.035, 0.12, glassMat(), 16, true);
      recv.position.set(0.22, 0.06, 0);
      const dist = fluid('#e0f2fe', 0.033, 0.11);
      dist.position.set(0.22, 0.002, 0);
      const stand = cyl(0.006, 0.006, 0.4, metalMat(), 8);
      stand.position.set(-0.05, 0.2, -0.08);
      g.add(flask, liq, heater, neck, cond, jacket, recv, dist, stand);
      return {
        g,
        apply: (s) => {
          liq.scale.setScalar(Math.max(0.05, Math.cbrt(s.vol / 100)));
          stdMat(heater).emissive.set(s.heat ? '#7f1d1d' : '#000000');
          jacket.visible = s.cool === 1;
          dist.visible = s.out > 0.5;
          dist.scale.y = Math.min(1, s.out / 100);
        },
        tick: noop
      };
    }
    case 'may-ly-tam': {
      const body = cyl(0.13, 0.14, 0.14, plasticMat('#e2e8f0'), 28);
      body.position.y = 0.07;
      const lidM = cyl(0.12, 0.12, 0.015, mat('#93c5fd', { transparent: true, opacity: 0.5 }), 28);
      lidM.position.y = 0.147;
      const rotor = new THREE.Group();
      rotor.position.y = 0.12;
      const hub = cyl(0.03, 0.03, 0.02, metalMat(), 16);
      rotor.add(hub);
      const slots: THREE.Mesh[] = [];
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const t = cyl(0.008, 0.008, 0.05, plasticMat('#f97316'), 8);
        t.rotation.z = 0.6;
        t.position.set(Math.cos(a) * 0.07, 0.005, Math.sin(a) * 0.07);
        t.rotation.y = -a;
        rotor.add(t);
        slots.push(t);
      }
      const disp = makeDisplay(0.08, 0.03);
      disp.mesh.position.set(0, 0.06, 0.141);
      g.add(body, rotor, lidM, disp.mesh);
      let spin = 0;
      let wob = 0;
      let t = 0;
      return {
        g,
        apply: (s) => {
          spin = s.run ? s.rpm / 200 : 0;
          wob = s.run && s.tubes % 2 === 1 ? 1 : 0;
          // Đặt ống đối xứng: 2 ống ở vị trí 0 và 3, 4 ống ở 0, 1, 3, 4, 6 ống đủ
          const used = ({ 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 6: [0, 1, 2, 3, 4, 5] } as Record<number, number[]>)[s.tubes] ?? [];
          slots.forEach((m, k) => (m.visible = used.includes(k)));
          disp.set(s.run ? `${s.rpm}` : '0', '#86efac');
        },
        tick: (dt) => {
          t += dt;
          rotor.rotation.y += spin * dt;
          g.position.x = wob ? Math.sin(t * 40) * 0.004 : 0;
        }
      };
    }
    case 'tu-cay-vo-trung': {
      const back = box(0.9, 0.6, 0.04, plasticMat('#e2e8f0'));
      back.position.set(0, 0.3, -0.3);
      const top = box(0.9, 0.12, 0.62, plasticMat('#cbd5e1'));
      top.position.set(0, 0.66, 0);
      const sides = [-0.45, 0.45].map((x) => {
        const sd = box(0.03, 0.6, 0.62, plasticMat('#e2e8f0'));
        sd.position.set(x, 0.3, 0);
        return sd;
      });
      const sash = box(0.88, 0.4, 0.01, glassMat());
      sash.position.set(0, 0.42, 0.3);
      const uv = box(0.6, 0.015, 0.015, new THREE.MeshBasicMaterial({ color: '#a78bfa', toneMapped: false }));
      uv.position.set(0, 0.59, -0.1);
      const lamp = box(0.6, 0.015, 0.015, new THREE.MeshBasicMaterial({ color: '#f8fafc', toneMapped: false }));
      lamp.position.set(0, 0.59, 0.05);
      const label = makeLabel('TỦ CẤY VÔ TRÙNG', { size: 18 });
      label.scale.multiplyScalar(0.5);
      label.position.set(0, 0.66, 0.32);
      g.add(back, top, ...sides, sash, uv, lamp, label);
      return {
        g,
        apply: (s) => {
          uv.visible = s.uv === 1;
          lamp.visible = s.fan === 1 && !s.uv;
          sash.position.y = s.uv ? 0.32 : 0.42;
        },
        tick: noop
      };
    }
    case 'que-cay': {
      const handle = cyl(0.005, 0.005, 0.16, plasticMat('#1d4ed8'), 8);
      handle.rotation.z = Math.PI / 2;
      handle.position.set(-0.05, 0.01, 0);
      const wire = cyl(0.0015, 0.0015, 0.08, metalMat('#94a3b8'), 6);
      wire.rotation.z = Math.PI / 2;
      wire.position.set(0.07, 0.01, 0);
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.006, 0.0015, 6, 14), metalMat('#94a3b8'));
      loop.position.set(0.115, 0.01, 0);
      g.add(handle, wire, loop);
      return {
        g,
        apply: (s) => {
          const hot = Math.min(1, s.hot / 10);
          for (const m of [wire, loop]) {
            stdMat(m).color.set('#94a3b8').lerp(new THREE.Color('#f97316'), hot);
            stdMat(m).emissive.set('#b91c1c').multiplyScalar(hot);
          }
        },
        tick: noop
      };
    }
    case 'bo-quang-hop': {
      const beaker = cyl(0.06, 0.06, 0.18, glassMat(), 20, true);
      beaker.position.y = 0.09;
      const water = fluid('#bae6fd', 0.057, 0.16);
      water.position.y = 0.003;
      const funnel = cyl(0.012, 0.045, 0.05, glassMat(), 14, true);
      funnel.position.y = 0.06;
      const tube = cyl(0.01, 0.01, 0.1, glassMat(), 10);
      tube.position.y = 0.14;
      const weed = new THREE.Group();
      for (let k = 0; k < 6; k++) {
        const lf = box(0.004, 0.05, 0.012, mat('#16a34a'));
        lf.position.set(Math.sin(k) * 0.01, 0.04 + k * 0.006, Math.cos(k) * 0.01);
        lf.rotation.z = (k - 3) * 0.25;
        weed.add(lf);
      }
      const bub = bubbleColumn(8, 0.006, 0.1);
      bub.g.position.y = 0.09;
      const lampG = new THREE.Group();
      const shade = cyl(0.02, 0.05, 0.06, plasticMat('#0f172a'), 16, true);
      shade.rotation.z = Math.PI / 2;
      const bulb = sphere(0.022, new THREE.MeshBasicMaterial({ color: '#fde68a', toneMapped: false }), 12);
      bulb.position.x = 0.02;
      lampG.add(shade, bulb);
      lampG.position.y = 0.1;
      g.add(beaker, water, funnel, tube, weed, bub.g, lampG);
      let rate = 0;
      return {
        g,
        apply: (s) => {
          rate = bubbleRate(s) / 10;
          lampG.position.x = -0.06 - s.d / 100;
          bulb.visible = s.on === 1;
        },
        tick: (dt) => bub.tick(dt, rate)
      };
    }
    case 'bo-ho-hap': {
      const jar = cyl(0.06, 0.06, 0.16, glassMat(), 20, true);
      jar.position.set(-0.08, 0.08, 0);
      const seeds = new THREE.Group();
      for (let k = 0; k < 14; k++) {
        const sd = sphere(0.009, mat('#d6a76c'), 8);
        sd.scale.set(1.3, 0.9, 1);
        sd.position.set(-0.08 + (Math.random() - 0.5) * 0.08, 0.012 + Math.random() * 0.02, (Math.random() - 0.5) * 0.08);
        seeds.add(sd);
      }
      const pipe = cyl(0.004, 0.004, 0.2, glassMat(), 8);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(0, 0.2, 0);
      const tube = cyl(0.025, 0.025, 0.14, glassMat(), 16, true);
      tube.position.set(0.1, 0.07, 0);
      const lime = fluid('#f8fafc', 0.022, 0.1);
      lime.position.set(0.1, 0.002, 0);
      g.add(jar, seeds, pipe, tube, lime);
      return {
        g,
        apply: (s) => {
          stdMat(lime).opacity = 0.25 + 0.7 * s.turbid;
          stdMat(lime).color.set(s.turbid > 0.15 ? '#f1f5f9' : '#e0f2fe');
          seeds.children.forEach((c) => stdMat(c as THREE.Mesh).color.set(s.seed ? '#a16207' : '#d6a76c'));
        },
        tick: noop
      };
    }
    case 'mo-hinh-adn': {
      const helix = new THREE.Group();
      helix.position.y = 0.04;
      const pairColor = ['#ef4444', '#3b82f6', '#22c55e', '#eab308'];
      for (let k = 0; k < 20; k++) {
        const a = k * 0.6;
        const y = k * 0.018;
        const p1 = sphere(0.008, metalMat('#e2e8f0'), 8);
        p1.position.set(Math.cos(a) * 0.05, y, Math.sin(a) * 0.05);
        const p2 = sphere(0.008, metalMat('#e2e8f0'), 8);
        p2.position.set(-Math.cos(a) * 0.05, y, -Math.sin(a) * 0.05);
        const rung = cyl(0.003, 0.003, 0.1, mat(pairColor[k % 4]), 6);
        rung.rotation.z = Math.PI / 2;
        rung.rotation.y = -a;
        rung.position.set(0, y, 0);
        helix.add(p1, p2, rung);
      }
      const base = cyl(0.07, 0.07, 0.02, plasticMat('#0f172a'), 24);
      base.position.y = 0.01;
      const axis = cyl(0.003, 0.003, 0.4, metalMat(), 6);
      axis.position.y = 0.2;
      g.add(base, axis, helix);
      return { g, apply: noop, tick: (dt) => { helix.rotation.y += dt * 0.6; } };
    }
    case 'micropipet': {
      const body = cyl(0.012, 0.014, 0.16, plasticMat('#f8fafc'), 14);
      body.position.y = 0.14;
      const plunger = cyl(0.008, 0.008, 0.03, plasticMat('#2563eb'), 12);
      plunger.position.y = 0.235;
      const shaft = cyl(0.004, 0.006, 0.06, plasticMat('#e2e8f0'), 10);
      shaft.position.y = 0.03 + 0.02;
      const tipM = cyl(0.001, 0.004, 0.035, mat('#fde68a', { transparent: true, opacity: 0.8 }), 10);
      tipM.position.y = 0.0;
      const disp = makeDisplay(0.03, 0.012);
      disp.mesh.position.set(0, 0.16, 0.0135);
      const stand = box(0.06, 0.012, 0.04, plasticMat('#1e293b'));
      stand.position.set(0, 0.006, -0.03);
      g.add(body, plunger, shaft, tipM, disp.mesh, stand);
      return {
        g,
        apply: (s) => {
          tipM.visible = s.tip > 0;
          stdMat(tipM).color.set(s.held > 0 ? '#93c5fd' : '#fde68a');
          disp.set(`${fmt(s.v, 0)}`, '#0f172a');
        },
        tick: noop
      };
    }
    case 'voi-sen-khan-cap': {
      const pole = cyl(0.015, 0.015, 0.9, metalMat('#16a34a'), 10);
      pole.position.y = 0.45;
      const arm = cyl(0.012, 0.012, 0.25, metalMat('#16a34a'), 10);
      arm.rotation.z = Math.PI / 2;
      arm.position.set(0.12, 0.9, 0);
      const head = cyl(0.08, 0.04, 0.04, plasticMat('#facc15'), 20);
      head.position.set(0.24, 0.87, 0);
      const handle = cyl(0.004, 0.004, 0.25, metalMat('#16a34a'), 6);
      handle.position.set(0.18, 0.74, 0);
      const water = cyl(0.07, 0.09, 0.8, mat('#7dd3fc', { transparent: true, opacity: 0.35 }), 16, true);
      water.position.set(0.24, 0.45, 0);
      const sign = makeLabel('VÒI SEN KHẨN CẤP', { size: 18, bg: 'rgba(22,163,74,0.95)', color: '#ffffff' });
      sign.scale.multiplyScalar(0.45);
      sign.position.set(0, 1.0, 0);
      g.add(pole, arm, head, handle, water, sign);
      return { g, apply: (s) => { water.visible = s.run === 1; }, tick: noop };
    }
    case 'bo-xu-ly-tran': {
      const bucket = cyl(0.11, 0.1, 0.22, plasticMat('#facc15'), 20);
      bucket.position.y = 0.11;
      const lidM = cyl(0.115, 0.115, 0.02, plasticMat('#dc2626'), 20);
      lidM.position.y = 0.23;
      const label = makeLabel('XỬ LÍ HÓA CHẤT TRÀN', { size: 16, bg: 'rgba(220,38,38,0.95)', color: '#ffffff' });
      label.scale.multiplyScalar(0.45);
      label.position.set(0, 0.13, 0.12);
      g.add(bucket, lidM, label);
      let last = 0;
      let t = 0;
      return {
        g,
        apply: (s) => {
          if (s.uses > last) t = 1.2;
          last = s.uses;
        },
        tick: (dt) => {
          t = Math.max(0, t - dt);
          lidM.position.y = 0.23 + (t > 0 ? 0.08 : 0);
        }
      };
    }
    case 'chan-chay': {
      const pouch = box(0.22, 0.26, 0.05, plasticMat('#dc2626'));
      pouch.position.y = 0.13;
      const tabs = [-0.06, 0.06].map((x) => {
        const tb = box(0.03, 0.05, 0.01, plasticMat('#f8fafc'));
        tb.position.set(x, 0.005, 0.02);
        return tb;
      });
      const label = makeLabel('CHĂN CHỮA CHÁY', { size: 16, bg: 'rgba(220,38,38,0.95)', color: '#ffffff' });
      label.scale.multiplyScalar(0.42);
      label.position.set(0, 0.16, 0.03);
      const blanket = box(0.5, 0.004, 0.5, mat('#e7e5e4', { roughness: 0.95 }));
      blanket.position.set(0, 0.002, 0.3);
      g.add(pouch, ...tabs, label, blanket);
      return { g, apply: (s) => { blanket.visible = s.used > 0; }, tick: noop };
    }
    default:
      return null;
  }
}

/** Màu dung dịch & nhãn của chai hóa chất bổ sung */
export const PLUS_BOTTLES: Record<string, { color: string; label: string; dark?: boolean }> = {
  'chai-cuso4': { color: '#3b82f6', label: 'CuSO₄' },
  'chai-bacl2': { color: '#f8fafc', label: 'BaCl₂' },
  'chai-thio': { color: '#f8fafc', label: 'Na₂S₂O₃' }
};
