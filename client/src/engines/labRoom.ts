/**
 * engines/labRoom.ts — Phòng thí nghiệm dựng bằng code: bàn thí nghiệm mặt đá epoxy + tủ dưới, sàn vinyl, tường ốp gạch men,
 * cửa sổ kính mờ, kệ chai hóa chất, bảng tuần hoàn treo tường.
 *
 * Đầu vào : bề rộng / bề sâu vùng làm việc trên bàn (đơn vị cảnh, mặt bàn ở y = 0, sàn ở y = −0,95).
 * Đầu ra  : THREE.Group (gốc phòng). Vật có userData.minTier chỉ hiện từ mức chất lượng đó (core/realism.ts bật/tắt):
 *           mức Nhẹ chỉ còn bàn + tủ + sàn + tường trơn (ít lệnh vẽ); userData.roomTone = màu sáng/tối cho toneBench.
 * Ý nghĩa : bối cảnh quen thuộc của phòng thực hành trường THPT — tạo cảm giác "đang đứng trước bàn thí nghiệm thật"
 *           nhưng dịu màu, mờ dần về phía sau để không tranh chú ý với dụng cụ.
 * Chi tiết thêm (đều minTier ≥ 1 → mức Nhẹ bỏ qua toàn bộ):
 *   - Máng điện/khí inox dọc tường sau trên mép gạch (y 0,66–0,74): ổ cắm + van gas đồng thau, thưa ở giữa, dày ở hai bên — 4 lệnh vẽ.
 *   - Bồn rửa inox âm bàn + vòi cổ ngỗng ở đầu phải dãy bàn (ngoài vùng làm việc) — 2 lệnh vẽ.
 *   - Dải sơn nhấn xanh ngọc ngang tường (y ≈ 0,975) — 1 lệnh vẽ.
 *   - Tủ treo tường cánh kính bên phải (cạnh bảng tuần hoàn), thấy lờ mờ chai bên trong — 3 lệnh vẽ.
 *   - Đồng hồ treo tường + biển "AN TOÀN LÀ TRÊN HẾT" bên phải ngoài vùng làm việc (y ≈ 2,0–2,24) — 3 lệnh vẽ.
 *   - Cửa sổ phát sáng mạnh hơn (màu nhân 1,6) để hậu kì bloom bắt được.
 *   (Không dùng mặt phẳng vệt nắng: lượt độ sâu/pháp tuyến của GTAO coi chúng là vật đặc → thành mảng đen.)
 * Chi phí : ~12 lệnh vẽ nền + ~13 lệnh vẽ chi tiết ở mức Trung bình/Cao, ~6 ở mức Nhẹ;
 *           kết cấu canvas dùng chung (vẽ một lần cho mọi cảnh).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTexture, localizedTexture } from './labMaterials';
import { canvasText } from '../core/canvasI18n';

export const FLOOR_Y = -0.95;

/** Màu theo giao diện sáng / tối của từng mảng phòng; gain > 1 nhân sáng màu (vật tự phát sáng như cửa sổ → bloom) */
export interface RoomTone {
  light: string;
  dark: string;
  gain?: number;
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
  return localizedTexture('room:periodic', 512, 320, (ctx) => {
    ctx.fillStyle = '#fbfbf8';
    ctx.fillRect(0, 0, 512, 320);
    ctx.fillStyle = '#0f3d5e';
    ctx.font = 'bold 22px "Segoe UI", Arial, sans-serif';
    ctx.fillText(canvasText('BẢNG TUẦN HOÀN CÁC NGUYÊN TỐ HÓA HỌC'), 20, 30, 476);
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
    ctx.fillText(canvasText('Kim loại kiềm · Kim loại chuyển tiếp · Phi kim · Halogen · Khí hiếm'), 22, 302, 470);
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

/* ---------------- Chi tiết tăng độ thật ---------------- */

/** Mặt ổ cắm điện: nhựa trắng bo góc, 2 lỗ cắm tối, vít giữa */
function socketTexture(): THREE.CanvasTexture {
  return canvasTexture('room:socket', 128, 112, (ctx) => {
    ctx.fillStyle = '#9ca3af';
    ctx.fillRect(0, 0, 128, 112);
    const g = ctx.createLinearGradient(0, 0, 0, 112);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, '#e4e6e9');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(4, 4, 120, 104, 14);
    ctx.fill();
    ctx.fillStyle = '#1f2328';
    for (const x of [44, 84]) {
      ctx.beginPath();
      ctx.ellipse(x, 52, 7, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#b8bec6';
    ctx.beginPath();
    ctx.arc(64, 88, 5, 0, Math.PI * 2);
    ctx.fill();
  }, { aniso: 2 });
}

/** Lòng bồn rửa inox nhìn từ trên: tối dần vào giữa (giả độ sâu), lỗ thoát nước, vân xước */
function sinkTexture(): THREE.CanvasTexture {
  return canvasTexture('room:sink', 256, 192, (ctx) => {
    const g = ctx.createRadialGradient(128, 96, 8, 128, 96, 150);
    g.addColorStop(0, '#5b626b');
    g.addColorStop(0.6, '#8d959f');
    g.addColorStop(1, '#c5cbd2');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 192);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    for (let x = 0; x < 256; x += 3) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 2, 192);
      ctx.stroke();
    }
    // Viền trong (thành bồn dốc)
    ctx.strokeStyle = 'rgba(30,34,40,0.45)';
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 12, 228, 168);
    // Lỗ thoát nước
    ctx.fillStyle = '#2b2f35';
    ctx.beginPath();
    ctx.arc(128, 96, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d1d5db';
    ctx.lineWidth = 3;
    ctx.stroke();
  });
}

/** Biển an toàn: nền xanh lá, biểu tượng kính bảo hộ, chữ trắng "AN TOÀN LÀ TRÊN HẾT" */
function safetySignTexture(): THREE.CanvasTexture {
  return localizedTexture('room:safetySign', 512, 192, (ctx) => {
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.strokeRect(9, 9, 494, 174);
    // Ô biểu tượng tròn trắng
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(96, 96, 64, 0, Math.PI * 2);
    ctx.fill();
    // Kính bảo hộ: dây đeo + hai mắt kính + cầu mũi
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(38, 92);
    ctx.lineTo(154, 92);
    ctx.stroke();
    ctx.fillStyle = '#15803d';
    for (const x of [72, 120]) {
      ctx.beginPath();
      ctx.ellipse(x, 98, 22, 17, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (const x of [66, 114]) {
      ctx.beginPath();
      ctx.ellipse(x, 93, 8, 5, -0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 46px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
    ctx.fillText(canvasText('AN TOÀN'), 186, 70, 310);
    ctx.font = 'bold 40px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
    ctx.fillText(canvasText('LÀ TRÊN HẾT'), 186, 124, 310);
  });
}

/** Mặt đồng hồ: nền trắng, 60 vạch phút, 12 vạch giờ đậm, số 12-3-6-9, kim chỉ giờ thật của máy */
function drawClock(ctx: CanvasRenderingContext2D, now: Date): void {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#fbfbf9';
    ctx.fillRect(0, 0, 256, 256);
    ctx.translate(128, 128);
    ctx.fillStyle = '#111827';
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const big = i % 5 === 0;
      ctx.save();
      ctx.rotate(a);
      ctx.fillRect(big ? -3 : -1, -122, big ? 6 : 2, big ? 18 : 8);
      ctx.restore();
    }
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('12', 0, -84);
    ctx.fillText('3', 86, 0);
    ctx.fillText('6', 0, 86);
    ctx.fillText('9', -86, 0);
    const hand = (angle: number, len: number, w: number, color: string): void => {
      ctx.save();
      ctx.rotate(angle);
      ctx.fillStyle = color;
      ctx.fillRect(-w / 2, -len, w, len + 14);
      ctx.restore();
    };
    const min = now.getMinutes() + now.getSeconds() / 60;
    hand((((now.getHours() % 12) + min / 60) / 12) * Math.PI * 2, 64, 8, '#111827');
    hand((min / 60) * Math.PI * 2, 98, 5, '#111827');
    hand((now.getSeconds() / 60) * Math.PI * 2, 104, 2, '#dc2626');
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
}

let clockTimer = 0;
/** Mặt đồng hồ dùng chung; kim chạy nhờ một hẹn giờ vẽ lại mỗi giây (ngoài lúc renderer đang vẽ khung hình) */
function clockTexture(): THREE.CanvasTexture {
  const tex = canvasTexture('room:clock', 256, 256, (ctx) => drawClock(ctx, new Date()), { aniso: 2 });
  if (!clockTimer && typeof window !== 'undefined') {
    clockTimer = window.setInterval(() => {
      drawClock((tex.image as HTMLCanvasElement).getContext('2d') as CanvasRenderingContext2D, new Date());
      tex.needsUpdate = true;
    }, 1000);
  }
  return tex;
}

/**
 * Máng kỹ thuật điện/khí chạy dọc tường sau ngay trên mép gạch ốp (y 0,66–0,74) — như dãy bàn thực hành thật có ổ điện, van gas.
 * Đầu vào : runW (chiều dài dãy bàn), width (vùng làm việc — đặt thưa ở đây cho đỡ rối mắt), wallZ.
 * Chi phí : 4 lệnh vẽ (thân máng, mặt ổ cắm instanced, thân van đồng thau instanced, tay van vàng/xanh instanced).
 */
function makeServiceTrunking(runW: number, width: number, wallZ: number): THREE.Group {
  const g = new THREE.Group();
  const y = 0.7;
  const depthT = 0.06;
  const front = wallZ + 0.004 + depthT;
  const trunk = new THREE.Mesh(new THREE.BoxGeometry(runW, 0.08, depthT), new THREE.MeshStandardMaterial({ color: '#c3c8ce', metalness: 0.7, roughness: 0.42 }));
  trunk.position.set(0, y, wallZ + 0.004 + depthT / 2);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(toned(trunk, { light: '#c3c8ce', dark: '#5a6270' }));

  // Vị trí: bước 1,2 trong vùng làm việc, 0,42 ở hai bên; xen kẽ ổ cắm / van khí
  const half = runW / 2 - 0.3;
  const sockets: number[] = [];
  const valves: number[] = [];
  let x = -half;
  let i = 0;
  while (x <= half) {
    (i % 2 === 0 ? sockets : valves).push(x);
    x += Math.abs(x) < width / 2 ? 1.2 : 0.42;
    i++;
  }
  const one = new THREE.Vector3(1, 1, 1);
  const q = new THREE.Quaternion();
  const m4 = new THREE.Matrix4();

  const plates = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.072, 0.063), new THREE.MeshStandardMaterial({ map: socketTexture(), roughness: 0.4 }), sockets.length);
  sockets.forEach((sx, k) => {
    m4.compose(new THREE.Vector3(sx, y, front + 0.002), q, one);
    plates.setMatrixAt(k, m4);
  });
  g.add(plates);

  // Thân van đồng thau (trục nhô ra trước + đuôi chuột cắm ống cao su chúc xuống) gộp 1 hình
  const stem = new THREE.CylinderGeometry(0.011, 0.014, 0.07, 10);
  stem.rotateX(Math.PI / 2);
  stem.translate(0, 0, 0.035);
  const barb = new THREE.CylinderGeometry(0.006, 0.008, 0.04, 8);
  barb.translate(0, -0.022, 0.062);
  const brassGeo = mergeGeometries([stem, barb]) ?? stem;
  const brass = new THREE.InstancedMesh(brassGeo, new THREE.MeshStandardMaterial({ color: '#c89b3c', metalness: 0.9, roughness: 0.32 }), valves.length);
  const handles = new THREE.InstancedMesh(new THREE.BoxGeometry(0.055, 0.011, 0.012), new THREE.MeshStandardMaterial({ roughness: 0.45 }), valves.length);
  const handleColors = [new THREE.Color('#facc15'), new THREE.Color('#2563eb')];
  valves.forEach((vx, k) => {
    m4.compose(new THREE.Vector3(vx, y, front), q, one);
    brass.setMatrixAt(k, m4);
    m4.compose(new THREE.Vector3(vx, y, front + 0.048), q, one);
    handles.setMatrixAt(k, m4);
    handles.setColorAt(k, handleColors[k % 2]);
  });
  for (const im of [brass, handles]) {
    im.castShadow = true;
    g.add(im);
  }
  return g;
}

/**
 * Bồn rửa inox âm bàn + vòi cổ ngỗng (đường cong TubeGeometry) ở đầu phải dãy bàn, sát tường.
 * Đầu vào : x tâm bồn, back (mép sau vùng bàn), wallZ. Chi phí: 2 lệnh vẽ (lòng bồn có kết cấu, khối inox gộp: viền + vòi + chân + tay gạt).
 */
function makeSink(x: number, back: number, wallZ: number): THREE.Group {
  const g = new THREE.Group();
  const bw = 0.56;
  const bd = 0.38;
  const bz = back + 0.34;
  const basin = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.004, bd), new THREE.MeshStandardMaterial({ color: '#ffffff', map: sinkTexture(), metalness: 0.75, roughness: 0.38 }));
  basin.position.set(x, 0.002, bz);
  basin.receiveShadow = true;
  g.add(basin);

  const parts: THREE.BufferGeometry[] = [];
  const box = (w: number, h: number, d: number, px: number, py: number, pz: number): void => {
    const b = new THREE.BoxGeometry(w, h, d);
    b.translate(px, py, pz);
    parts.push(b);
  };
  const rim = 0.026;
  box(bw + rim * 2, 0.01, rim, x, 0.005, bz - bd / 2 - rim / 2);
  box(bw + rim * 2, 0.01, rim, x, 0.005, bz + bd / 2 + rim / 2);
  box(rim, 0.01, bd, x - bw / 2 - rim / 2, 0.005, bz);
  box(rim, 0.01, bd, x + bw / 2 + rim / 2, 0.005, bz);
  // Vòi cổ ngỗng: chân tròn sát tường, cổ cong vươn ra giữa bồn
  const fz = Math.max(wallZ + 0.06, bz - bd / 2 - rim - 0.05);
  const base = new THREE.CylinderGeometry(0.028, 0.032, 0.03, 16);
  base.translate(x, 0.015, fz);
  parts.push(base);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(x, 0.02, fz),
    new THREE.Vector3(x, 0.26, fz),
    new THREE.Vector3(x, 0.39, fz + 0.05),
    new THREE.Vector3(x, 0.4, fz + 0.15),
    new THREE.Vector3(x, 0.31, bz - 0.02),
  ]);
  parts.push(new THREE.TubeGeometry(curve, 40, 0.011, 10, false));
  // Tay gạt nước nằm ngang trên thân vòi
  box(0.12, 0.012, 0.014, x, 0.12, fz);
  const inox = new THREE.Mesh(mergeGeometries(parts) ?? parts[0], new THREE.MeshStandardMaterial({ color: '#d4d9df', metalness: 0.9, roughness: 0.22 }));
  inox.castShadow = true;
  inox.receiveShadow = true;
  g.add(inox);
  return g;
}

/**
 * Tủ treo tường gỗ phủ trắng, 2 cánh kính, 2 tầng chai bên trong thấy lờ mờ — đặt cạnh phải bảng tuần hoàn (ngoài vùng làm việc).
 * Đầu vào : tâm (cx, cy), wallZ. Chi phí: 3 lệnh vẽ (khung gộp, kính, chai instanced).
 */
function makeWallCabinet(cx: number, cy: number, wallZ: number): THREE.Group {
  const g = new THREE.Group();
  const W = 0.95;
  const H = 0.8;
  const D = 0.3;
  const t = 0.02;
  const parts: THREE.BufferGeometry[] = [];
  const box = (w: number, h: number, d: number, px: number, py: number, pz: number): void => {
    const b = new THREE.BoxGeometry(w, h, d);
    b.translate(px, py, pz);
    parts.push(b);
  };
  const zc = wallZ + D / 2;
  const zf = wallZ + D + 0.01;
  box(W, H, 0.012, cx, cy, wallZ + 0.006);
  box(t, H, D, cx - W / 2 + t / 2, cy, zc);
  box(t, H, D, cx + W / 2 - t / 2, cy, zc);
  box(W, t, D, cx, cy + H / 2 - t / 2, zc);
  box(W, t, D, cx, cy - H / 2 + t / 2, zc);
  box(W - 2 * t, 0.015, D - 0.04, cx, cy, zc);
  // Khung cánh: hai mép ngoài, đố giữa, ray trên/dưới
  box(0.035, H, 0.02, cx - W / 2 + 0.0175, cy, zf);
  box(0.035, H, 0.02, cx + W / 2 - 0.0175, cy, zf);
  box(0.03, H, 0.02, cx, cy, zf);
  box(W, 0.04, 0.02, cx, cy + H / 2 - 0.02, zf);
  box(W, 0.04, 0.02, cx, cy - H / 2 + 0.02, zf);
  const frame = new THREE.Mesh(mergeGeometries(parts) ?? parts[0], new THREE.MeshStandardMaterial({ color: '#f3f4f6', roughness: 0.6 }));
  frame.castShadow = true;
  frame.receiveShadow = true;
  g.add(toned(frame, { light: '#f3f4f6', dark: '#5b6472' }));

  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(W - 0.06, H - 0.07),
    new THREE.MeshPhysicalMaterial({ color: '#dbeafe', roughness: 0.06, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false, clearcoat: 1, clearcoatRoughness: 0.05 }),
  );
  glass.position.set(cx, cy, zf + 0.002);
  g.add(glass);

  const perRow = 5;
  const bottles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 0.18, 10), new THREE.MeshStandardMaterial({ roughness: 0.15, metalness: 0.05 }), perRow * 2);
  const tints = ['#7a4a1e', '#e8eef2', '#2a1a0c', '#cfe3ee', '#5b3415'];
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (let row = 0; row < 2; row++) {
    const floorY = row === 0 ? cy - H / 2 + t : cy + 0.0075;
    for (let k = 0; k < perRow; k++) {
      const idx = row * perRow + k;
      const h = 0.75 + ((idx * 29) % 4) * 0.1;
      const bx = cx - W / 2 + 0.12 + k * ((W - 0.24) / (perRow - 1));
      m4.compose(new THREE.Vector3(bx, floorY + 0.09 * h, zc), q, new THREE.Vector3(1, h, 1));
      bottles.setMatrixAt(idx, m4);
      bottles.setColorAt(idx, new THREE.Color(tints[(idx + row) % tints.length]));
    }
  }
  g.add(bottles);
  return g;
}

/**
 * Đồng hồ treo tường (gần mép phải vùng làm việc, y ≈ 2,03) + biển an toàn ngay bên phải, ngoài vùng làm việc
 * (x từ width/2 tới width/2 + 0,61, y 2,0–2,24 — sát trái bảng tuần hoàn nhưng không chồng lên). Chi phí: 3 lệnh vẽ.
 */
function makeSignAndClock(width: number, wallZ: number): THREE.Group {
  const g = new THREE.Group();
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.2325), new THREE.MeshStandardMaterial({ map: safetySignTexture(), roughness: 0.5 }));
  sign.position.set(width / 2 + 0.3, 2.12, wallZ + 0.007);
  g.add(toned(sign, { light: '#ffffff', dark: '#9aa3ae' }));

  const cx = width / 2 - 0.5;
  const cy = 2.03;
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.16, 40), new THREE.MeshStandardMaterial({ map: clockTexture(), roughness: 0.3 }));
  face.position.set(cx, cy, wallZ + 0.022);
  g.add(toned(face, { light: '#ffffff', dark: '#9aa3ae' }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.166, 0.014, 8, 48), new THREE.MeshStandardMaterial({ color: '#16181b', roughness: 0.35, metalness: 0.2 }));
  rim.position.set(cx, cy, wallZ + 0.024);
  rim.castShadow = true;
  g.add(rim);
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
  // Màu nhân 1,6 (vượt 1) để hậu kì bloom bắt viền sáng; toneMapped mặc định nên không cháy trắng hẳn
  const winMat = new THREE.MeshBasicMaterial({ map: windowTexture(), color: '#ffffff' });
  winMat.color.multiplyScalar(1.6);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.45), winMat);
  win.position.set(-width / 2 - 1.55, 1.55, wallZ + 0.005);
  win.userData.minTier = 1;
  g.add(toned(win, { light: '#ffffff', dark: '#8a96a8', gain: 1.6 }));

  // Bảng tuần hoàn treo tường (đặc trưng phòng Hóa) — phía phải, cao hơn dụng cụ
  const poster = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.78), new THREE.MeshStandardMaterial({ map: periodicTexture(), roughness: 0.85 }));
  poster.position.set(width / 2 + 1.25, 1.7, wallZ + 0.006);
  poster.userData.minTier = 1;
  g.add(toned(poster, { light: '#ffffff', dark: '#8b93a0' }));

  // Kệ chai hóa chất phía phải trên cao (nền, không tương tác)
  const shelf = makeShelf(width / 2 + 0.55, width / 2 + 2.0, 1.02, wallZ);
  shelf.userData.minTier = 1;
  g.add(shelf);

  // ---- Chi tiết tăng độ thật (mức Trung bình trở lên) ----
  // Dải sơn nhấn xanh ngọc ngang tường: tạo nhịp màu, nằm dưới kệ chai và bị cửa sổ che phần bên trái (1 lệnh vẽ)
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(26, 0.04, 0.008), new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.55 }));
  stripe.position.set(0, 0.975, wallZ + 0.004);
  stripe.receiveShadow = true;
  stripe.userData.minTier = 1;
  g.add(toned(stripe, { light: '#0f766e', dark: '#134e4a' }));

  const trunk = makeServiceTrunking(runW, width, wallZ);
  trunk.userData.minTier = 1;
  g.add(trunk);

  // Bồn rửa ở đầu phải dãy bàn, luôn nằm trên bàn và ngoài vùng làm việc
  const sinkX = Math.max(width / 2 + 0.5, Math.min(width / 2 + 1.25, runW / 2 - 0.45));
  const sink = makeSink(sinkX, back, wallZ);
  sink.userData.minTier = 1;
  g.add(sink);

  const cabinet = makeWallCabinet(width / 2 + 2.6, 1.6, wallZ);
  cabinet.userData.minTier = 1;
  g.add(cabinet);

  const signage = makeSignAndClock(width, wallZ);
  signage.userData.minTier = 1;
  g.add(signage);

  return g;
}

/** Đổi màu các mảng phòng theo giao diện (gọi từ toneBench) */
export function toneRoom(root: THREE.Object3D, dark: boolean): void {
  root.traverse((o) => {
    const tone = o.userData.roomTone as RoomTone | undefined;
    if (!tone || !(o instanceof THREE.Mesh)) return;
    const m = o.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
    m.color.set(dark ? tone.dark : tone.light);
    if (tone.gain !== undefined) m.color.multiplyScalar(tone.gain);
  });
}
