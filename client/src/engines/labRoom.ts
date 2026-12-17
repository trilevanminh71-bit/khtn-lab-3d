/**
 * engines/labRoom.ts — Phòng thí nghiệm dựng bằng code: bàn thí nghiệm mặt đá epoxy + tủ dưới, sàn vinyl, tường ốp gạch men,
 * cửa sổ kính mờ, kệ chai hóa chất, bảng tuần hoàn treo tường.
 *
 * Đầu vào : bề rộng / bề sâu vùng làm việc trên bàn (đơn vị cảnh, mặt bàn ở y = 0, sàn ở y = −0,95).
 * Đầu ra  : THREE.Group (gốc phòng). Vật có userData.minTier chỉ hiện từ mức chất lượng đó (core/realism.ts bật/tắt):
 *           mức Nhẹ chỉ còn bàn + tủ + sàn + tường trơn (ít lệnh vẽ); userData.roomTone = màu sáng/tối cho toneBench.
 * Ý nghĩa : bối cảnh quen thuộc của phòng thực hành trường THPT — tạo cảm giác "đang đứng trước bàn thí nghiệm thật"
 *           nhưng dịu màu, mờ dần về phía sau để không tranh chú ý với dụng cụ.
 * Chi phí : ~12 lệnh vẽ ở mức Cao/Trung bình, ~6 ở mức Nhẹ; kết cấu canvas dùng chung (vẽ một lần cho mọi cảnh).
 */
import * as THREE from 'three';
import { canvasTexture } from './labMaterials';

export const FLOOR_Y = -0.95;

/** Màu theo giao diện sáng / tối của từng mảng phòng */
export interface RoomTone {
  light: string;
  dark: string;
}
function toned<T extends THREE.Mesh>(m: T, tone: RoomTone): T {
  m.userData.roomTone = tone;
  return m;
}

/* ---------------- Kết cấu ---------------- */

/** Mặt đá epoxy đen xám có hạt li ti (màu nhân với màu vật liệu) */
function epoxyTexture(): THREE.CanvasTexture {
  return canvasTexture('room:epoxy', 512, 512, (ctx) => {
    ctx.fillStyle = '#d6d6d6';
    ctx.fillRect(0, 0, 512, 512);
    let s = 3;
    const r = (): number => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 5200; i++) {
      const v = 150 + Math.floor(r() * 105);
      ctx.fillStyle = `rgba(${v},${v},${v},${0.25 + r() * 0.5})`;
      ctx.fillRect(r() * 512, r() * 512, 1 + r() * 1.6, 1 + r() * 1.6);
    }
    // Vệt lau mờ (mặt bàn đã dùng lâu)
    for (let i = 0; i < 6; i++) {
      const g = ctx.createRadialGradient(r() * 512, r() * 512, 10, r() * 512, r() * 512, 160);
      g.addColorStop(0, 'rgba(255,255,255,0.06)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);
    }
  }, { repeat: [2, 1] });
}

/** Gạch men trắng ốp tường (gạch thẻ 2:1, mạch vữa xám) */
function tileTexture(): THREE.CanvasTexture {
  return canvasTexture('room:tiles', 256, 256, (ctx) => {
    ctx.fillStyle = '#b9bdc2';
    ctx.fillRect(0, 0, 256, 256);
    let s = 9;
    const r = (): number => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let row = 0; row < 4; row++) {
      for (let col = -1; col < 3; col++) {
        const x = col * 128 + (row % 2 ? 64 : 0) + 3;
        const y = row * 64 + 3;
        const v = 236 + Math.floor(r() * 12);
        const g = ctx.createLinearGradient(x, y, x, y + 58);
        g.addColorStop(0, `rgb(${v + 4},${v + 5},${v + 6})`);
        g.addColorStop(1, `rgb(${v - 10},${v - 9},${v - 7})`);
        ctx.fillStyle = g;
        ctx.fillRect(x, y, 122, 58);
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fillRect(x + 4, y + 3, 114, 3);
      }
    }
  }, { repeat: [1, 1] });
}

/** Sàn vinyl ô vuông xám nhạt (màu sàn đổi theo giao diện do lõi 3D nhân màu) */
function floorTexture(): THREE.CanvasTexture {
  return canvasTexture('room:floor', 256, 256, (ctx) => {
    let s = 21;
    const r = (): number => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 2; j++) {
        const v = 220 + Math.floor(r() * 24);
        ctx.fillStyle = `rgb(${v},${v},${v + 2})`;
        ctx.fillRect(i * 128, j * 128, 128, 128);
        for (let k = 0; k < 160; k++) {
          const w = v - 25 + Math.floor(r() * 40);
          ctx.fillStyle = `rgba(${w},${w},${w},0.5)`;
          ctx.fillRect(i * 128 + r() * 128, j * 128 + r() * 128, 2, 2);
        }
      }
    }
    ctx.strokeStyle = 'rgba(90,96,104,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, 256, 256);
    ctx.beginPath();
    ctx.moveTo(128, 0);
    ctx.lineTo(128, 256);
    ctx.moveTo(0, 128);
    ctx.lineTo(256, 128);
    ctx.stroke();
  }, { repeat: [14, 14], aniso: 8 });
}

/** Mặt trước tủ dưới bàn: cánh tủ, khe hở, tay nắm, chân đế lùi (bóng đổ vẽ sẵn) */
function cabinetTexture(): THREE.CanvasTexture {
  return canvasTexture('room:cabinet', 256, 512, (ctx) => {
    ctx.fillStyle = '#e9ebee';
    ctx.fillRect(0, 0, 256, 512);
    // Ngăn kéo trên
    ctx.fillStyle = '#f3f4f6';
    ctx.fillRect(6, 6, 244, 96);
    // Cánh tủ
    const door = ctx.createLinearGradient(0, 110, 0, 450);
    door.addColorStop(0, '#f4f5f7');
    door.addColorStop(1, '#dfe2e6');
    ctx.fillStyle = door;
    ctx.fillRect(6, 110, 244, 340);
    ctx.strokeStyle = 'rgba(60,66,74,0.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(6, 6, 244, 96);
    ctx.strokeRect(6, 110, 244, 340);
    // Tay nắm inox
    const handle = (x: number, y: number, w: number): void => {
      const g = ctx.createLinearGradient(0, y, 0, y + 10);
      g.addColorStop(0, '#f8fafc');
      g.addColorStop(0.5, '#9aa3ad');
      g.addColorStop(1, '#5d6670');
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(x + 2, y + 5, w, 10);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, 10);
    };
    handle(98, 46, 60);
    handle(98, 128, 60);
    // Chân đế lùi vào trong (tối)
    const kick = ctx.createLinearGradient(0, 456, 0, 512);
    kick.addColorStop(0, '#2b2f35');
    kick.addColorStop(1, '#16181b');
    ctx.fillStyle = kick;
    ctx.fillRect(0, 456, 256, 56);
  });
}

/** Tường sơn: sáng ở giữa, tối dần lên trần (giả chiếu sáng từ đèn trần, không tốn đèn) */
function wallTexture(): THREE.CanvasTexture {
  return canvasTexture('room:wall', 16, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#9aa1aa');
    g.addColorStop(0.55, '#f2f2f0');
    g.addColorStop(1, '#e2e3e1');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 16, 256);
  }, { aniso: 1 });
}

/** Cửa sổ kính mờ có rèm lá (tự phát sáng nhẹ như ánh sáng ban ngày) */
function windowTexture(): THREE.CanvasTexture {
  return canvasTexture('room:window', 256, 256, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 256);
    sky.addColorStop(0, '#f8fbff');
    sky.addColorStop(1, '#dbe8f3');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 8; y < 256; y += 14) {
      ctx.fillStyle = 'rgba(160,172,186,0.35)';
      ctx.fillRect(0, y, 256, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillRect(0, y - 2, 256, 2);
    }
    ctx.fillStyle = '#cfd5dc';
    ctx.fillRect(0, 0, 256, 10);
    ctx.fillRect(0, 246, 256, 10);
    ctx.fillRect(0, 0, 10, 256);
    ctx.fillRect(246, 0, 10, 256);
    ctx.fillRect(123, 0, 10, 256);
  });
}

/** Bảng tuần hoàn treo tường (ô màu theo nhóm, chữ kí hiệu nhỏ) */
function periodicTexture(): THREE.CanvasTexture {
  return canvasTexture('room:periodic', 512, 320, (ctx) => {
    ctx.fillStyle = '#fbfbf8';
    ctx.fillRect(0, 0, 512, 320);
    ctx.fillStyle = '#0f3d5e';
    ctx.font = 'bold 22px "Segoe UI", Arial, sans-serif';
    ctx.fillText('BẢNG TUẦN HOÀN CÁC NGUYÊN TỐ HÓA HỌC', 20, 30);
    const colors = ['#fca5a5', '#fdba74', '#fde68a', '#86efac', '#93c5fd', '#c4b5fd', '#f9a8d4', '#a5f3fc'];
    const cw = 26;
    const ch = 30;
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 18; col++) {
        const blank = (row === 0 && col > 0 && col < 17) || (row < 3 && col > 1 && col < 12);
        if (blank) continue;
        const x = 14 + col * (cw + 1.5);
        const y = 48 + row * (ch + 2);
        ctx.fillStyle = colors[(col < 2 ? 0 : col < 12 ? 2 : col < 16 ? 3 + (col % 3) : col === 16 ? 6 : 7) % colors.length];
        ctx.fillRect(x, y, cw, ch);
      }
    }
    // Kí hiệu vài nguyên tố quen thuộc (đọc được khi phóng to)
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 13px Arial, sans-serif';
    const sym: Array<[string, number, number]> = [['H', 0, 0], ['He', 17, 0], ['Li', 0, 1], ['C', 13, 1], ['N', 14, 1], ['O', 15, 1], ['F', 16, 1], ['Na', 0, 2], ['Mg', 1, 2], ['Al', 12, 2], ['S', 15, 2], ['Cl', 16, 2], ['K', 0, 3], ['Ca', 1, 3], ['Fe', 7, 3], ['Cu', 10, 3], ['Zn', 11, 3], ['Br', 16, 3], ['Ag', 10, 4], ['I', 16, 4]];
    for (const [t, c, rr] of sym) ctx.fillText(t, 14 + c * 27.5 + 4, 48 + rr * 32 + 20);
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(14, 286, 484, 22);
    ctx.fillStyle = '#334155';
    ctx.font = '13px Arial, sans-serif';
    ctx.fillText('Kim loại kiềm · Kim loại chuyển tiếp · Phi kim · Halogen · Khí hiếm', 22, 302);
  });
}

/* ---------------- Dựng phòng ---------------- */

/** Kệ chai lọ nền: thân chai, nắp, nhãn — mỗi loại 1 InstancedMesh (3 lệnh vẽ cho cả kệ) */
function makeShelf(x0: number, x1: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  const board = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.03, 0.26), new THREE.MeshStandardMaterial({ color: '#c8ccd2', roughness: 0.6 }));
  board.position.set((x0 + x1) / 2, y, z + 0.13);
  board.receiveShadow = true;
  g.add(toned(board, { light: '#d3d6db', dark: '#4b5360' }));
  const count = Math.max(4, Math.floor((x1 - x0) / 0.19));
  const bodies = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.06, 0.2, 14), new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0.05 }), count);
  const caps = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.032, 0.05, 10), new THREE.MeshStandardMaterial({ color: '#1f2328', roughness: 0.5 }), count);
  const labels = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.08), new THREE.MeshStandardMaterial({ color: '#f5f5f0', roughness: 0.9 }), count);
  const tints = ['#5b3415', '#e8eef2', '#6b3a17', '#cfe3ee', '#2a1a0c', '#dfe7d8', '#7a4a1e'];
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < count; i++) {
    const x = x0 + 0.1 + i * ((x1 - x0 - 0.2) / Math.max(1, count - 1));
    const h = 0.8 + ((i * 37) % 5) * 0.08;
    m4.compose(new THREE.Vector3(x, y + 0.015 + 0.1 * h, z + 0.12), q, new THREE.Vector3(1, h, 1));
    bodies.setMatrixAt(i, m4);
    bodies.setColorAt(i, new THREE.Color(tints[i % tints.length]));
    m4.compose(new THREE.Vector3(x, y + 0.015 + 0.2 * h + 0.025, z + 0.12), q, one);
    caps.setMatrixAt(i, m4);
    m4.compose(new THREE.Vector3(x, y + 0.015 + 0.09 * h, z + 0.181), q, one);
    labels.setMatrixAt(i, m4);
  }
  for (const im of [bodies, caps, labels]) {
    im.castShadow = false;
    im.receiveShadow = false;
    g.add(im);
  }
  return g;
}

/**
 * Phòng thí nghiệm quanh vùng làm việc width × depth. Giữ cờ isBenchTop (mặt bàn) & isFloor (sàn) cho toneBench / lõi 3D.
 */
export function makeLabRoom(width = 4, depth = 2.2): THREE.Group {
  const g = new THREE.Group();
  g.userData.labRoom = true;
  // Bàn chạy dọc tường dài hơn vùng làm việc (như dãy bàn thật trong phòng thực hành)
  const runW = Math.max(width + 2.4, 7.5);
  const back = -depth / 2;

  // Mặt bàn đá epoxy (dày 3 cm thật ↔ 0,05) — có nẹp mép trước bo tròn bằng hình trụ
  const topMat = new THREE.MeshPhysicalMaterial({ color: '#4a5058', map: epoxyTexture(), roughness: 0.34, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.28 });
  topMat.map?.repeat.set(runW / 3, depth / 3);
  const top = new THREE.Mesh(new THREE.BoxGeometry(runW, 0.05, depth + 0.06), topMat);
  top.position.set(0, -0.025, 0.03);
  top.receiveShadow = true;
  top.userData.isBenchTop = true;
  g.add(top);
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, runW, 12, 1), topMat);
  nose.rotation.z = Math.PI / 2;
  nose.position.set(0, -0.025, depth / 2 + 0.06);
  nose.receiveShadow = true;
  g.add(nose);

  // Tủ dưới bàn: khối thân + mặt trước in cánh tủ (1 lệnh vẽ cho cả dãy cánh)
  const bodyH = -FLOOR_Y - 0.05;
  const body = new THREE.Mesh(new THREE.BoxGeometry(runW - 0.04, bodyH, depth - 0.1), new THREE.MeshStandardMaterial({ color: '#c9cdd3', roughness: 0.7 }));
  body.position.set(0, FLOOR_Y + bodyH / 2, 0);
  g.add(toned(body, { light: '#c9cdd3', dark: '#3b424d' }));
  const fronts = cabinetTexture();
  const frontMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: fronts, roughness: 0.55 });
  const front = new THREE.Mesh(new THREE.PlaneGeometry(runW - 0.04, bodyH), frontMat);
  front.position.set(0, FLOOR_Y + bodyH / 2, depth / 2 - 0.05 + 0.001);
  // Mỗi cánh tủ rộng ~0,62 đơn vị; lặp kết cấu theo chiều ngang (UV nhân thay vì clone kết cấu)
  const doors = Math.max(1, Math.round((runW - 0.04) / 0.62));
  const uv = front.geometry.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * doors);
  fronts.wrapS = THREE.RepeatWrapping;
  g.add(toned(front, { light: '#ffffff', dark: '#6d7684' }));

  // Sàn
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshStandardMaterial({ color: '#8fa1b8', map: floorTexture(), roughness: 0.62, metalness: 0 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, FLOOR_Y, 6);
  floor.receiveShadow = true;
  floor.userData.isFloor = true;
  g.add(floor);

  // Tường sau sơn trắng ngà
  const wallZ = back - 0.02;
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(26, 6.2), new THREE.MeshStandardMaterial({ color: '#d9dde1', map: wallTexture(), roughness: 0.92 }));
  wall.position.set(0, FLOOR_Y + 3.1, wallZ);
  wall.receiveShadow = true;
  g.add(toned(wall, { light: '#d9dde1', dark: '#454e5b' }));

  // Gạch ốp chân tường sau bàn (cao 0,62): mức Trung bình trở lên
  const tilesTex = tileTexture();
  const tileMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: tilesTex, roughness: 0.22, metalness: 0, envMapIntensity: 0.8 });
  const tiles = new THREE.Mesh(new THREE.PlaneGeometry(runW, 0.62), tileMat);
  const uvt = tiles.geometry.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uvt.count; i++) uvt.setXY(i, uvt.getX(i) * (runW / 0.5), uvt.getY(i) * (0.62 / 0.5));
  tilesTex.wrapS = THREE.RepeatWrapping;
  tilesTex.wrapT = THREE.RepeatWrapping;
  tiles.position.set(0, 0.31, wallZ + 0.004);
  tiles.receiveShadow = true;
  tiles.userData.minTier = 1;
  g.add(toned(tiles, { light: '#ffffff', dark: '#7b8594' }));

  // Cửa sổ kính mờ phía trái (nguồn sáng dịu, tự phát sáng → không cần thêm đèn)
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.45), new THREE.MeshBasicMaterial({ map: windowTexture(), color: '#dfe5ec' }));
  win.position.set(-width / 2 - 1.55, 1.55, wallZ + 0.005);
  win.userData.minTier = 1;
  g.add(toned(win, { light: '#dfe5ec', dark: '#7d899b' }));

  // Bảng tuần hoàn treo tường (đặc trưng phòng Hóa) — phía phải, cao hơn dụng cụ
  const poster = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.78), new THREE.MeshStandardMaterial({ map: periodicTexture(), roughness: 0.85 }));
  poster.position.set(width / 2 + 1.25, 1.7, wallZ + 0.006);
  poster.userData.minTier = 1;
  g.add(toned(poster, { light: '#ffffff', dark: '#8b93a0' }));

  // Kệ chai hóa chất phía phải trên cao (nền, không tương tác)
  const shelf = makeShelf(width / 2 + 0.55, width / 2 + 2.0, 1.02, wallZ);
  shelf.userData.minTier = 1;
  g.add(shelf);
  return g;
}

/** Đổi màu các mảng phòng theo giao diện (gọi từ toneBench) */
export function toneRoom(root: THREE.Object3D, dark: boolean): void {
  root.traverse((o) => {
    const tone = o.userData.roomTone as RoomTone | undefined;
    if (!tone || !(o instanceof THREE.Mesh)) return;
    const m = o.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
    m.color.set(dark ? tone.dark : tone.light);
  });
}
