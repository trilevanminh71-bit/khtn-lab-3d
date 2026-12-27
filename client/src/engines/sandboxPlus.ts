/**
 * engines/sandboxPlus.ts — BỘ THIẾT BỊ BỔ SUNG CHO CẢ 3 MÔN ở chế độ "Tự do thí nghiệm" (hàm thuần, test được).
 * Đầu vào : thế giới bàn thí nghiệm (SandboxWorld đã sao chép), danh sách mã dụng cụ, chỗ dụng cụ đang thao tác.
 * Đầu ra  : trạng thái ban đầu, bảng điều khiển, kết quả thao tác, diễn biến theo thời gian, số đọc và cảnh báo.
 * Ý nghĩa khoa học (giá trị gần đúng với thiết bị phổ thông, g = 9,8 m/s²):
 *  VẬT LÍ
 *  - Xe lăn kéo bằng quả nặng qua ròng rọc (bỏ qua ma sát): a = m·g / (M + m); quãng đường s = ½·a·t².
 *  - Lò xo (định luật Hooke): F = k·Δl, k = 25 N/m; treo quá 6 quả 50 g thì vượt giới hạn đàn hồi (biến dạng dư).
 *  - Đòn bẩy / moment lực: M = F·d; cân bằng khi tổng moment hai bên bằng nhau (quả nặng 0,5 N, lỗ cách nhau 5 cm).
 *  - Máy phát âm tần + dao động kí: T = 1/f, bước sóng trong không khí λ = v/f với v = 340 m/s.
 *  - Nam châm & la bàn: kim la bàn nằm dọc đường sức từ tổng hợp (từ trường nam châm ∝ 1/r² + từ trường Trái Đất).
 *  - Khối lượng riêng: D = m/V, V đo bằng thể tích nước dâng trong ống đong; vật có D < 1 g/cm³ nổi.
 *  - Áp kế chữ U: áp suất chất lỏng p = ρ·g·h; độ chênh mực nước trong áp kế Δh = ρ·h / ρ_nước.
 *  - Nhiệt lượng kế: Q tỏa = Q thu → T = Σ(m·c·T₀)/Σ(m·c), c nước = 4,18 J/(g·K), cốc nhôm 50 g (c = 0,88 J/(g·K)).
 *  - Đồng hồ vạn năng: đo U, I của bảng mạch; đo điện trở phải NGẮT nguồn.
 *  HÓA HỌC
 *  - Pipet bầu 10,00 mL: lấy chính xác thể tích, giữ nguyên thành phần dung dịch.
 *  - Giấy quỳ: pH < 5 đỏ, 5–8 tím, > 8 xanh; giấy pH vạn năng cho giá trị gần đúng.
 *  - Que đóm còn tàn đỏ bùng cháy trong khí O₂ (nhận biết oxygen).
 *  - Máy quang phổ (định luật Lambert – Beer): A = ε·l·c; KMnO₄ hấp thụ mạnh ở 525 nm (ε ≈ 2455 L·mol⁻¹·cm⁻¹),
 *    Cu²⁺ hấp thụ ở 810 nm (ε ≈ 12); độ truyền qua T = 10^(−A).
 *  - Điện phân nước (bình Hofmann): n(H₂) = I·t / (2F), F = 96 485 C/mol; V(H₂) : V(O₂) = 2 : 1 (24,79 L/mol, 25 °C).
 *  - Chưng cất nước muối: nước sôi 100 °C, hơi ngưng tụ ở ống sinh hàn → nước cất; muối ở lại bình cầu.
 *  SINH HỌC
 *  - Máy li tâm: lực li tâm tương đối RCF = 1,118·10⁻⁵ · r(cm) · (vòng/phút)², r = 10 cm; ống phải đặt đối xứng.
 *  - Tủ cấy vô trùng: luồng khí lọc HEPA giữ mẫu không nhiễm khuẩn; đèn UV chỉ bật khi không có người.
 *  - Que cấy: hơ đỏ trên lửa để vô trùng, để nguội rồi mới cấy.
 *  - Quang hợp ở rong đuôi chó: số bọt O₂/phút tăng khi cường độ sáng (∝ 1/d²) tăng rồi bão hòa; thiếu CO₂ thì chậm.
 *  - Hô hấp ở hạt nảy mầm: CO₂ làm nước vôi trong vẩn đục (CO₂ + Ca(OH)₂ → CaCO₃↓ + H₂O); hạt luộc chín không hô hấp.
 *  - Mô hình DNA: L = N/2 × 3,4 Å; H = 2A + 3G; số chu kì xoắn C = N/20; khối lượng M = 300·N amu.
 *  - Micropipet: đổi đầu tip giữa các mẫu để tránh nhiễm chéo.
 *  AN TOÀN: vòi sen khẩn cấp (≥ 15 phút), bộ xử lí hóa chất tràn (trung hòa rồi thấm), chăn chữa cháy (dập lửa nhỏ).
 */
import type { PpeItem } from '../types/lab';
import { amount, initMix, mixPh, pourBetween, takeFrom } from './sandboxMixing';
import { circuitI, circuitR, nearestOf } from './sandboxPro';
import type { SandboxWorld, SbAlert, SbControl, SbReadout, SbState } from './sandboxSim';

const ROOM_C = 25;
const G = 9.8;
const BEAKER_CAP = 250;
const FARADAY = 96485;
const ML_PER_MOL = 24790;
const fmt = (v: number, d = 2): string => v.toFixed(d).replace('.', ',');

/** Mã các thiết bị do module này phụ trách */
export const PLUS_IDS = [
  'dong-ho-bam-giay', 'thuoc-met', 'xe-lan', 'lo-xo-hooke', 'don-bay', 'may-phat-am', 'dao-dong-ky', 'nam-cham',
  'la-ban', 'bo-khoi-luong-rieng', 'ap-ke-chu-u', 'nhiet-luong-ke', 'dong-ho-van-nang',
  'pipet', 'giay-quy', 'que-dom', 'may-quang-pho', 'binh-dien-phan', 'bo-chung-cat',
  'may-ly-tam', 'tu-cay-vo-trung', 'que-cay', 'bo-quang-hop', 'bo-ho-hap', 'mo-hinh-adn', 'micropipet',
  'voi-sen-khan-cap', 'bo-xu-ly-tran', 'chan-chay'
];

/** Lò xo Hooke: độ cứng (N/m), khối lượng mỗi quả (kg), số quả tối đa còn đàn hồi */
export const SPRING_K = 25;
const HOOK_MASS = 0.05;
const ELASTIC_MAX = 6;
/** Vật đo khối lượng riêng: khối lượng (g), thể tích (cm³) */
export const DENSITY_OBJECTS = [
  { name: 'Khối nhôm', m: 54, V: 20 },
  { name: 'Khối sắt', m: 78.6, V: 10 },
  { name: 'Khối đồng', m: 89.6, V: 10 },
  { name: 'Khối gỗ', m: 12, V: 20 }
];
/** Khối lượng riêng chất lỏng trong bình áp kế (kg/m³) */
const LIQUIDS = [
  { name: 'nước', rho: 1000 },
  { name: 'nước muối', rho: 1200 },
  { name: 'dầu ăn', rho: 800 }
];
export const SOUND_F = [100, 256, 440, 512, 1000, 2000];
const SOUND_V = 340;
/** ε (L·mol⁻¹·cm⁻¹) theo bước sóng (nm) */
/** Nội suy tuyến tính theo bảng điểm (x tăng dần) */
export function interp(points: Array<[number, number]>, x: number): number {
  if (x <= points[0][0]) return points[0][1];
  for (let k = 1; k < points.length; k++) {
    const [x1, y1] = points[k];
    if (x <= x1) {
      const [x0, y0] = points[k - 1];
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  }
  return points[points.length - 1][1];
}

const EPSILON: Record<number, { kmno4: number; cuso4: number }> = {
  430: { kmno4: 250, cuso4: 0 },
  525: { kmno4: 2455, cuso4: 0.5 },
  620: { kmno4: 180, cuso4: 3 },
  810: { kmno4: 0, cuso4: 12 }
};
const SEEDS = ['hạt đậu đang nảy mầm', 'hạt đậu đã luộc chín'];

function dist(w: SandboxWorld, a: number, b: number): number {
  const p = w.pos[a];
  const q = w.pos[b];
  return p && q ? Math.hypot(p[0] - q[0], p[2] - q[2]) : Infinity;
}
function litLampNear(w: SandboxWorld, items: string[], slot: number, r: number): number {
  return items.findIndex((x, k) => x === 'den-con' && w.states[k]?.on === 1 && w.states[k]?.fuel > 0 && dist(w, slot, k) <= r);
}

/* ------------------------------ Công thức (dùng chung cho cảnh 3D và kiểm thử) ------------------------------ */

/** Gia tốc xe lăn (m/s²): M (kg) xe, mg (g) quả nặng kéo */
export function cartAccel(M: number, mg: number): number {
  const m = mg / 1000;
  return (m * G) / (M + m);
}
/** Độ giãn lò xo (m) khi treo n quả nặng */
export function springStretch(n: number): number {
  return (n * HOOK_MASS * G) / SPRING_K;
}
/** Moment hai bên đòn bẩy (N·m): n quả × 0,5 N × d lỗ × 0,05 m */
export function leverMoments(s: SbState): { left: number; right: number } {
  return { left: s.nL * 0.5 * s.dL * 0.05, right: s.nR * 0.5 * s.dR * 0.05 };
}
/** Góc nghiêng đòn bẩy (rad, dương = bên phải thấp xuống) — giới hạn ±12° bởi giá đỡ */
export function leverTilt(s: SbState): number {
  const { left, right } = leverMoments(s);
  if (Math.abs(left - right) < 1e-9) return 0;
  return Math.sign(right - left) * 0.21;
}
/** Nhiệt độ cân bằng (°C) khi đổ m1 (g) nước nóng 80 °C vào m2 (g) nước 20 °C trong cốc nhôm 50 g ở 20 °C */
export function calorimeterT(m1: number, m2: number): number {
  const cw = 4.18;
  const cup = 50 * 0.88;
  return (m1 * cw * 80 + (m2 * cw + cup) * 20) / (m1 * cw + m2 * cw + cup);
}
/** Hướng kim la bàn (độ, 0 = Bắc, dương = lệch sang Đông) và độ lớn từ trường nam châm so với Trái Đất */
export function compassHeading(w: SandboxWorld, items: string[], slot: number): { deg: number; ratio: number } {
  const p = w.pos[slot];
  let bx = 0;
  let bz = -1.5; // từ trường Trái Đất hướng Bắc (−z)
  let mag = 0;
  items.forEach((id, k) => {
    if (id !== 'nam-cham' || !p || !w.pos[k]) return;
    const dir = w.states[k]?.flip ? -1 : 1; // cực Bắc (N) ở phía +x, đảo khi lật
    for (const [q, off] of [[1, 0.08 * dir], [-1, -0.08 * dir]]) {
      const dx = p[0] - (w.pos[k][0] + off);
      const dz = p[2] - w.pos[k][2];
      const r = Math.max(0.05, Math.hypot(dx, dz));
      bx += (q * dx) / r ** 3;
      bz += (q * dz) / r ** 3;
      mag += 1 / r ** 2;
    }
  });
  return { deg: (Math.atan2(bx, -bz) * 180) / Math.PI, ratio: mag / 1.5 };
}
/** Độ hấp thụ quang A của dung dịch trong cốc ở bước sóng nm (cuvet 1 cm) */
export function absorbance(s: SbState, nm: number): number {
  // Hệ số hấp thụ ở bước sóng bất kì: nội suy giữa các bước sóng đã biết trong bảng EPSILON
  const keys = Object.keys(EPSILON).map(Number).sort((a, b) => a - b);
  const e = {
    kmno4: interp(keys.map((k): [number, number] => [k, EPSILON[k].kmno4]), nm),
    cuso4: interp(keys.map((k): [number, number] => [k, EPSILON[k].cuso4]), nm)
  };
  const L = Math.max(1, s.vol);
  const cK = (amount(s, 'kmno4') * 0.02) / L;
  const cCu = (amount(s, 'cuso4') * 0.1) / L;
  const scatter = (((s.mno2 ?? 0) + (s.agcl ?? 0) + (s.baso4 ?? 0) + (s.cuoh2 ?? 0) + (s.sulfur ?? 0)) / L) * 40;
  return e.kmno4 * cK + e.cuso4 * cCu + scatter;
}
/** Dòng điện qua bình điện phân (A): sức phản điện ≈ 2 V, điện trở dung dịch 5 Ω */
export function electrolysisI(s: SbState): number {
  return s.on ? Math.max(0, (s.U - 2) / 5) : 0;
}
/** Số bọt O₂ mỗi phút của cành rong khi đèn cách d (cm) */
export function bubbleRate(s: SbState): number {
  if (!s.on) return 0;
  const I = (20 / s.d) ** 2;
  return 40 * (I / (I + 0.5)) * (s.co2 ? 1 : 0.3);
}
/** Các đại lượng của đoạn DNA có N nucleotide, %G+X */
export function dnaStats(N: number, gc: number): { A: number; G: number; L: number; H: number; C: number; M: number } {
  const G2 = Math.round((N * gc) / 200);
  const A = N / 2 - G2;
  return { A, G: G2, L: (N / 2) * 3.4, H: 2 * A + 3 * G2, C: N / 20, M: 300 * N };
}
/** Lực li tâm tương đối (× g) với bán kính rotor 10 cm */
export function centrifugeRcf(rpm: number): number {
  return 1.118e-5 * 10 * rpm * rpm;
}
/** Tủ cấy vô trùng đang chạy quạt trong vòng 0,6 m quanh chỗ slot */
export function inSterileHood(w: SandboxWorld, items: string[], slot: number): boolean {
  return items.some((id, k) => id === 'tu-cay-vo-trung' && w.states[k]?.fan === 1 && dist(w, slot, k) <= 0.6);
}
/** Màu giấy quỳ theo pH */
export function litmusColor(ph: number): string {
  return ph < 5 ? 'đỏ' : ph > 8 ? 'xanh' : 'tím (không đổi màu)';
}
/** Tín hiệu máy phát âm tần gần nhất đang bật (Hz), 0 nếu không có */
export function generatorFreq(w: SandboxWorld, items: string[], slot: number): number {
  const k = nearestOf(w, items, slot, ['may-phat-am'], 1.5);
  return k >= 0 && w.states[k]?.on ? w.states[k].f : 0;
}

/* ------------------------------ Trạng thái ------------------------------ */

export function plusInit(id: string): SbState | null {
  switch (id) {
    case 'dong-ho-bam-giay':
      return { run: 0, t: 0 };
    case 'thuoc-met':
      return { d: -1 };
    case 'xe-lan':
      return { M: 0.5, m: 50, x: 0, v: 0, t: 0, run: 0 };
    case 'lo-xo-hooke':
      return { n: 0, over: 0 };
    case 'don-bay':
      return { nL: 2, dL: 3, nR: 1, dR: 4 };
    case 'may-phat-am':
      return { on: 0, f: 440 };
    case 'dao-dong-ky':
      return { div: 1 };
    case 'nam-cham':
      return { flip: 0 };
    case 'la-ban':
      return { reads: 0 };
    case 'bo-khoi-luong-rieng':
      return { obj: 0, weighed: 0, inWater: 0 };
    case 'ap-ke-chu-u':
      return { h: 5, liq: 0 };
    case 'nhiet-luong-ke':
      return { m1: 100, m2: 100, mixed: 0, T: 20 };
    case 'dong-ho-van-nang':
      return { mode: 0, shown: -1, val: 0 };
    case 'pipet':
      return { ...initMix(), vol: 0, T: ROOM_C, src: -1 };
    case 'giay-quy':
      return { ph: -1, used: 0 };
    case 'que-dom':
      return { lit: 0, ember: 0 };
    case 'may-quang-pho':
      return { nm: 525, A: -1 };
    case 'binh-dien-phan':
      return { U: 6, on: 0, h2: 0, o2: 0 };
    case 'bo-chung-cat':
      return { heat: 0, cool: 0, vol: 100, T: ROOM_C, out: 0, lost: 0 };
    case 'may-ly-tam':
      return { tubes: 2, rpm: 3000, run: 0, t: 0, done: 0 };
    case 'tu-cay-vo-trung':
      return { fan: 1, uv: 0 };
    case 'que-cay':
      return { sterile: 0, hot: 0 };
    case 'bo-quang-hop':
      return { on: 1, d: 20, co2: 1, n: 0 };
    case 'bo-ho-hap':
      return { seed: 0, turbid: 0 };
    case 'mo-hinh-adn':
      return { N: 3000, gc: 40 };
    case 'micropipet':
      return { v: 100, tip: 0, held: 0, uses: 0 };
    case 'voi-sen-khan-cap':
      return { run: 0, t: 0 };
    case 'bo-xu-ly-tran':
      return { uses: 0 };
    case 'chan-chay':
      return { used: 0 };
    default:
      return null;
  }
}

export function plusControls(id: string): SbControl[] | null {
  switch (id) {
    case 'dong-ho-bam-giay':
      return [
        { kind: 'action', key: 'start', label: 'Bấm chạy / dừng' },
        { kind: 'action', key: 'reset', label: 'Đưa về 0' }
      ];
    case 'thuoc-met':
      return [{ kind: 'action', key: 'measure', label: 'Đo tới dụng cụ gần nhất' }];
    case 'xe-lan':
      return [
        { kind: 'steps', key: 'M', label: 'Khối lượng xe', options: [0.25, 0.5, 0.75, 1], names: ['250 g', '500 g', '750 g', '1 kg'] },
        { kind: 'steps', key: 'm', label: 'Quả nặng kéo', options: [20, 50, 100, 200], names: ['20 g', '50 g', '100 g', '200 g'] },
        { kind: 'action', key: 'release', label: 'Thả xe' },
        { kind: 'action', key: 'reset', label: 'Kéo xe về đầu ray' }
      ];
    case 'lo-xo-hooke':
      return [{ kind: 'steps', key: 'n', label: 'Số quả nặng 50 g', options: [0, 1, 2, 3, 4, 5, 6, 7, 8] }];
    case 'don-bay':
      return [
        { kind: 'steps', key: 'nL', label: 'Quả nặng bên trái', options: [0, 1, 2, 3, 4] },
        { kind: 'steps', key: 'dL', label: 'Lỗ treo bên trái (×5 cm)', options: [1, 2, 3, 4, 5, 6] },
        { kind: 'steps', key: 'nR', label: 'Quả nặng bên phải', options: [0, 1, 2, 3, 4] },
        { kind: 'steps', key: 'dR', label: 'Lỗ treo bên phải (×5 cm)', options: [1, 2, 3, 4, 5, 6] }
      ];
    case 'may-phat-am':
      return [
        { kind: 'toggle', key: 'on', label: 'Nguồn', on: 'Đang phát', off: 'Đang tắt' },
        { kind: 'steps', key: 'f', label: 'Tần số (Hz)', options: SOUND_F }
      ];
    case 'dao-dong-ky':
      return [{ kind: 'steps', key: 'div', label: 'Thang thời gian', options: [0.5, 1, 2, 5], names: ['0,5 ms/ô', '1 ms/ô', '2 ms/ô', '5 ms/ô'] }];
    case 'nam-cham':
      return [{ kind: 'toggle', key: 'flip', label: 'Cực Bắc (N)', on: 'quay sang trái', off: 'quay sang phải' }];
    case 'la-ban':
      return [{ kind: 'action', key: 'read', label: 'Đọc hướng kim' }];
    case 'bo-khoi-luong-rieng':
      return [
        { kind: 'steps', key: 'obj', label: 'Vật', options: [0, 1, 2, 3], names: DENSITY_OBJECTS.map((o) => o.name) },
        { kind: 'action', key: 'weigh', label: 'Cân vật' },
        { kind: 'action', key: 'drop', label: 'Thả vào ống đong có 50 mL nước' },
        { kind: 'action', key: 'out', label: 'Lấy vật ra, lau khô' }
      ];
    case 'ap-ke-chu-u':
      return [
        { kind: 'range', key: 'h', label: 'Độ sâu đầu dò', min: 0, max: 20, step: 1, unit: 'cm' },
        { kind: 'steps', key: 'liq', label: 'Chất lỏng trong bình', options: [0, 1, 2], names: LIQUIDS.map((l) => l.name) }
      ];
    case 'nhiet-luong-ke':
      return [
        { kind: 'range', key: 'm1', label: 'Nước nóng 80 °C', min: 50, max: 200, step: 10, unit: 'g' },
        { kind: 'range', key: 'm2', label: 'Nước lạnh 20 °C trong cốc', min: 50, max: 200, step: 10, unit: 'g' },
        { kind: 'action', key: 'mix', label: 'Đổ nước nóng vào, khuấy, đậy nắp' },
        { kind: 'action', key: 'reset', label: 'Đổ bỏ, làm lại' }
      ];
    case 'dong-ho-van-nang':
      return [
        { kind: 'steps', key: 'mode', label: 'Thang đo', options: [0, 1, 2], names: ['V (vôn)', 'A (ampe)', 'Ω (ôm)'] },
        { kind: 'action', key: 'measure', label: 'Chạm que đo vào bảng mạch gần nhất' }
      ];
    case 'pipet':
      return [
        { kind: 'action', key: 'suck', label: 'Hút 10,00 mL từ cốc gần nhất (quả bóp)' },
        { kind: 'action', key: 'release', label: 'Xả vào cốc khác gần nhất' }
      ];
    case 'giay-quy':
      return [{ kind: 'action', key: 'dip', label: 'Chấm giấy vào dung dịch ở cốc gần nhất' }];
    case 'que-dom':
      return [
        { kind: 'action', key: 'light', label: 'Châm que đóm vào đèn cồn' },
        { kind: 'action', key: 'blow', label: 'Thổi tắt, còn tàn đỏ' },
        { kind: 'action', key: 'test', label: 'Đưa vào miệng bình / cốc gần nhất' }
      ];
    case 'may-quang-pho':
      return [
        { kind: 'steps', key: 'nm', label: 'Bước sóng (nm)', options: [430, 525, 620, 810] },
        { kind: 'action', key: 'measure', label: 'Đo dung dịch ở cốc gần nhất (cuvet 1 cm)' }
      ];
    case 'binh-dien-phan':
      return [
        { kind: 'range', key: 'U', label: 'Hiệu điện thế', min: 0, max: 12, step: 0.5, unit: 'V' },
        { kind: 'toggle', key: 'on', label: 'Nguồn', on: 'Đang điện phân', off: 'Đang tắt' },
        { kind: 'action', key: 'reset', label: 'Xả khí, nạp lại dung dịch' }
      ];
    case 'bo-chung-cat':
      return [
        { kind: 'toggle', key: 'cool', label: 'Nước làm lạnh ống sinh hàn', on: 'Đang chảy', off: 'Đang khóa' },
        { kind: 'toggle', key: 'heat', label: 'Bếp đun bình cầu', on: 'Đang đun', off: 'Đang tắt' },
        { kind: 'action', key: 'refill', label: 'Nạp 100 mL nước muối mới' }
      ];
    case 'may-ly-tam':
      return [
        { kind: 'steps', key: 'tubes', label: 'Số ống nghiệm', options: [1, 2, 3, 4, 6] },
        { kind: 'steps', key: 'rpm', label: 'Tốc độ (vòng/phút)', options: [1000, 3000, 5000] },
        { kind: 'action', key: 'start', label: 'Đóng nắp, chạy 1 phút' },
        { kind: 'action', key: 'open', label: 'Mở nắp lấy ống' }
      ];
    case 'tu-cay-vo-trung':
      return [
        { kind: 'toggle', key: 'fan', label: 'Quạt lọc HEPA', on: 'Đang chạy', off: 'Đang tắt' },
        { kind: 'toggle', key: 'uv', label: 'Đèn UV khử trùng', on: 'Đang bật', off: 'Đang tắt' }
      ];
    case 'que-cay':
      return [
        { kind: 'action', key: 'flame', label: 'Hơ đỏ đầu que trên đèn cồn' },
        { kind: 'action', key: 'streak', label: 'Cấy ria lên đĩa petri gần nhất' }
      ];
    case 'bo-quang-hop':
      return [
        { kind: 'toggle', key: 'on', label: 'Đèn chiếu', on: 'Đang sáng', off: 'Đang tắt' },
        { kind: 'range', key: 'd', label: 'Khoảng cách đèn', min: 10, max: 50, step: 5, unit: 'cm' },
        { kind: 'toggle', key: 'co2', label: 'NaHCO₃ (nguồn CO₂)', on: 'Có', off: 'Không' }
      ];
    case 'bo-ho-hap':
      return [
        { kind: 'steps', key: 'seed', label: 'Mẫu trong bình', options: [0, 1], names: SEEDS },
        { kind: 'action', key: 'reset', label: 'Thay nước vôi trong mới' }
      ];
    case 'mo-hinh-adn':
      return [
        { kind: 'range', key: 'N', label: 'Tổng số nucleotide N', min: 600, max: 6000, step: 300, unit: '' },
        { kind: 'range', key: 'gc', label: 'Tỉ lệ G + X', min: 10, max: 90, step: 5, unit: '%' }
      ];
    case 'micropipet':
      return [
        { kind: 'range', key: 'v', label: 'Thể tích đặt', min: 10, max: 1000, step: 10, unit: 'µL' },
        { kind: 'action', key: 'tip', label: 'Thay đầu tip mới' },
        { kind: 'action', key: 'suck', label: 'Ấn nấc 1, nhúng tip, thả từ từ (hút)' },
        { kind: 'action', key: 'dispense', label: 'Ấn nấc 1 rồi nấc 2 (nhả hết)' }
      ];
    case 'voi-sen-khan-cap':
      return [
        { kind: 'action', key: 'pull', label: 'Kéo tay gạt vòi sen' },
        { kind: 'action', key: 'stop', label: 'Đẩy tay gạt tắt vòi' }
      ];
    case 'bo-xu-ly-tran':
      return [{ kind: 'action', key: 'clean', label: 'Trung hòa và thấm hóa chất tràn' }];
    case 'chan-chay':
      return [{ kind: 'action', key: 'cover', label: 'Trùm chăn lên ngọn lửa gần nhất' }];
    default:
      return null;
  }
}

/* ------------------------------ Thao tác ------------------------------ */

export interface PlusResult {
  ok: boolean;
  message: string;
}
const yes = (message: string): PlusResult => ({ ok: true, message });
const fail = (message: string): PlusResult => ({ ok: false, message });

/** Lời nhắc khi gạt công tắc / đổi nấc (có thể thay đổi s) — chuỗi rỗng nếu không có gì đặc biệt */
export function plusControlMessage(w: SandboxWorld, items: string[], slot: number, key: string, v: number): string {
  const s = w.states[slot];
  switch (`${items[slot]}:${key}`) {
    case 'lo-xo-hooke:n':
      if (v > ELASTIC_MAX && !s.over) {
        s.over = 1;
        return `Treo ${v} quả (${fmt(v * 0.5, 1)} N) vượt giới hạn đàn hồi — lò xo bị giãn dư, không còn tuân theo định luật Hooke!`;
      }
      return `Treo ${v} quả nặng: F = ${fmt(v * HOOK_MASS * G, 2)} N, Δl = ${fmt(springStretch(v) * 100, 1)} cm.`;
    case 'may-phat-am:on':
      return v ? 'Loa phát âm — giữ âm lượng vừa phải, không đặt sát tai.' : 'Đã tắt máy phát.';
    case 'nam-cham:flip':
      return 'Đã lật nam châm — quan sát kim la bàn quay ngược lại.';
    case 'binh-dien-phan:on':
      return v ? 'Đóng mạch: bọt khí xuất hiện ở cả hai điện cực.' : 'Đã ngắt nguồn điện phân.';
    case 'bo-chung-cat:heat':
      if (v && !s.cool) return 'Chưa mở nước làm lạnh! Phải cho nước chảy qua ống sinh hàn TRƯỚC khi đun.';
      return v ? 'Bắt đầu đun — cho vài viên đá bọt để sôi êm, không bịt kín hệ thống.' : 'Đã tắt bếp — để nước làm lạnh chảy tới khi nguội.';
    case 'bo-chung-cat:cool':
      return v ? 'Nước lạnh vào từ dưới, ra ở trên ống sinh hàn (ngược chiều hơi).' : 'Đã khóa nước làm lạnh.';
    case 'tu-cay-vo-trung:uv':
      return v ? 'Đèn UV đang bật: rời xa tủ, kéo kính chắn xuống — UV gây hại da và mắt.' : 'Đã tắt UV — có thể làm việc trong tủ.';
    case 'tu-cay-vo-trung:fan':
      return v ? 'Quạt lọc chạy — đợi 5 phút cho luồng khí ổn định rồi mới thao tác.' : 'Đã tắt quạt — tủ không còn vô trùng.';
    case 'bo-quang-hop:d':
      return `Đèn cách cành rong ${fmt(v, 0)} cm — cường độ sáng gấp ${fmt((20 / v) ** 2, 2)} lần so với 20 cm.`;
    case 'bo-ho-hap:seed':
      s.turbid = 0;
      return 'Đã thay mẫu và nước vôi trong mới — bật chạy thời gian để quan sát.';
    default:
      return '';
  }
}

/** Thực hiện thao tác (w đã được sao chép); null = không phải thiết bị của module này */
export function plusAction(
  w: SandboxWorld,
  items: string[],
  slot: number,
  key: string,
  ppe: Record<PpeItem, boolean>
): PlusResult | null {
  const id = items[slot];
  const s = w.states[slot];
  if (!PLUS_IDS.includes(id) || !s) return null;
  const near = (ids: string[], r: number, skip: number[] = []): number => nearestOf(w, items, slot, ids, r, skip);
  switch (`${id}:${key}`) {
    case 'dong-ho-bam-giay:start':
      s.run = s.run ? 0 : 1;
      return yes(s.run ? 'Đồng hồ đang chạy.' : `Dừng ở ${fmt(s.t, 2)} s — phản xạ tay của người bấm sai số khoảng 0,1–0,2 s.`);
    case 'dong-ho-bam-giay:reset':
      s.run = 0;
      s.t = 0;
      return yes('Đã đưa đồng hồ về 0,00 s.');
    case 'thuoc-met:measure': {
      let best = -1;
      let bd = Infinity;
      items.forEach((_, k) => {
        if (k === slot) return;
        const d = dist(w, slot, k);
        if (d < bd) {
          bd = d;
          best = k;
        }
      });
      if (best < 0) return fail('Không có dụng cụ khác trên bàn để đo khoảng cách.');
      s.d = bd;
      return yes(`Khoảng cách tới dụng cụ gần nhất: ${fmt(bd * 100, 1)} cm (độ chia nhỏ nhất 1 mm).`);
    }
    case 'xe-lan:release':
      if (s.x >= 0.999) return fail('Xe đã chạm cuối ray — kéo xe về đầu ray trước.');
      s.run = 1;
      return yes(`Thả xe: lực kéo ${fmt((s.m / 1000) * G, 3)} N, gia tốc lí thuyết a = mg/(M+m) = ${fmt(cartAccel(s.M, s.m), 3)} m/s².`);
    case 'xe-lan:reset':
      Object.assign(s, { x: 0, v: 0, t: 0, run: 0 });
      return yes('Đã kéo xe về đầu ray, giữ yên.');
    case 'la-ban:read': {
      s.reads += 1;
      const { deg, ratio } = compassHeading(w, items, slot);
      const side = Math.abs(deg) < 3 ? 'chỉ đúng hướng Bắc' : `lệch ${fmt(Math.abs(deg), 0)}° về phía ${deg > 0 ? 'Đông' : 'Tây'}`;
      return yes(ratio > 0.3 ? `Kim ${side} — bị từ trường nam châm làm lệch (mạnh gấp ${fmt(ratio, 1)} lần từ trường Trái Đất).` : `Kim ${side} — chỉ có từ trường Trái Đất.`);
    }
    case 'bo-khoi-luong-rieng:weigh': {
      const o = DENSITY_OBJECTS[s.obj] ?? DENSITY_OBJECTS[0];
      s.weighed = 1;
      return yes(`${o.name}: m = ${fmt(o.m, 1)} g.`);
    }
    case 'bo-khoi-luong-rieng:drop': {
      const o = DENSITY_OBJECTS[s.obj] ?? DENSITY_OBJECTS[0];
      s.inWater = 1;
      const floats = o.m / o.V < 1;
      return yes(floats ? `${o.name} NỔI — nước chỉ dâng ${fmt(50 + o.m, 0)} mL; dùng kim ấn chìm hẳn thì mực nước lên ${fmt(50 + o.V, 0)} mL.` : `Nghiêng ống đong, thả nhẹ vật: nước dâng từ 50 lên ${fmt(50 + o.V, 0)} mL → V = ${fmt(o.V, 0)} cm³.`);
    }
    case 'bo-khoi-luong-rieng:out':
      s.inWater = 0;
      return yes('Đã lấy vật ra và lau khô.');
    case 'nhiet-luong-ke:mix':
      if (s.mixed) return fail('Đã trộn rồi — đổ bỏ để làm lại.');
      s.mixed = 1;
      s.T = calorimeterT(s.m1, s.m2);
      return yes(`Nhiệt độ cân bằng ≈ ${fmt(s.T, 1)} °C (nhiệt lượng nước nóng tỏa ra = nước lạnh + cốc nhôm thu vào).`);
    case 'nhiet-luong-ke:reset':
      s.mixed = 0;
      s.T = 20;
      return yes('Đã đổ bỏ, lau khô cốc.');
    case 'dong-ho-van-nang:measure': {
      const b = near(['bang-mach-dien'], 1.2);
      if (b < 0) return fail('Đặt đồng hồ vạn năng gần bảng mạch điện (≤ 1,2 m).');
      const bs = w.states[b];
      s.shown = s.mode;
      if (s.mode === 0) {
        s.val = bs.k ? bs.U : 0;
        return yes(`Mắc song song với tải: U = ${fmt(s.val, 2)} V.`);
      }
      if (s.mode === 1) {
        s.val = circuitI(bs);
        return yes(`Mắc nối tiếp vào mạch: I = ${fmt(s.val, 3)} A.`);
      }
      if (bs.k) {
        s.val = -1;
        return fail('Không đo điện trở khi mạch đang có điện — mở khóa K trước (có thể hỏng đồng hồ)!');
      }
      s.val = circuitR({ ...bs, U: 0 });
      return yes(`Điện trở tải (mạch đã ngắt): R = ${fmt(s.val, 1)} Ω${bs.R === 0 ? ' — dây tóc nguội nên nhỏ hơn khi đèn sáng' : ''}.`);
    }
    case 'pipet:suck': {
      if (s.vol > 0.01) return fail('Pipet đang chứa dung dịch — xả ra trước.');
      const b = near(['coc-thuy-tinh'], 0.8);
      if (b < 0 || w.states[b].vol < 10) return fail('Cần cốc có ít nhất 10 mL dung dịch ở gần pipet (≤ 0,8 m).');
      const { left, part } = takeFrom(w.states[b], 10);
      w.states[b] = left;
      Object.assign(s, part, { src: b });
      return yes('Dùng quả bóp hút lên quá vạch, rồi cho chảy từ từ tới khi đáy mặt khum chạm vạch 10,00 mL. KHÔNG hút bằng miệng.');
    }
    case 'pipet:release': {
      if (s.vol <= 0.01) return fail('Pipet đang rỗng.');
      const b = near(['coc-thuy-tinh'], 1.2, s.src >= 0 ? [s.src] : []);
      if (b < 0) return fail('Cần một cốc khác (không phải cốc vừa hút) ở gần pipet.');
      const r = pourBetween(s, w.states[b], s.vol, BEAKER_CAP);
      if (!r.ok) return fail(r.message);
      w.states[b] = r.b;
      Object.assign(s, initMix(), { vol: 0, T: ROOM_C, src: -1 });
      return yes(`Chạm đầu pipet vào thành cốc, để chảy hết rồi đợi 15 giây (giọt cuối không thổi). ${r.message.replace('Đã rót', 'Đã chuyển')}`);
    }
    case 'giay-quy:dip': {
      const b = near(['coc-thuy-tinh'], 0.6);
      if (b < 0 || w.states[b].vol <= 0.5) return fail('Đưa giấy quỳ tới gần cốc có dung dịch (≤ 0,6 m).');
      s.ph = mixPh(w.states[b]);
      s.used += 1;
      return yes(`Dùng đũa thủy tinh chấm 1 giọt lên giấy: quỳ hóa ${litmusColor(s.ph)}; giấy pH vạn năng ứng với pH ≈ ${Math.round(s.ph)}.`);
    }
    case 'que-dom:light':
      if (litLampNear(w, items, slot, 0.8) < 0) return fail('Cần đèn cồn ĐANG CHÁY ở gần (≤ 0,8 m) để châm que đóm.');
      s.lit = 1;
      s.ember = 0;
      return yes('Que đóm đang cháy — cầm xa người, không để gần chai cồn.');
    case 'que-dom:blow':
      if (!s.lit) return fail('Que đóm chưa cháy.');
      s.lit = 0;
      s.ember = 1;
      return yes('Thổi tắt ngọn lửa — đầu que còn tàn đỏ.');
    case 'que-dom:test': {
      const t = near(['binh-non', 'coc-thuy-tinh'], 0.6);
      if (t < 0) return fail('Đưa que đóm tới gần miệng bình nón hoặc cốc (≤ 0,6 m).');
      const o2 = w.states[t].o2 ?? 0;
      if (s.ember && o2 > 5) {
        s.ember = 0;
        s.lit = 1;
        return yes(`Que đóm còn tàn đỏ BÙNG CHÁY — trong bình có khí oxygen (≈ ${fmt(o2, 0)} mL O₂ đã sinh ra).`);
      }
      if (s.ember) {
        s.ember = 0;
        return yes('Tàn đỏ tắt dần — không có (hoặc quá ít) khí oxygen trong bình.');
      }
      if (s.lit) return yes(o2 > 5 ? 'Ngọn lửa cháy sáng mạnh hơn — có O₂. Muốn nhận biết rõ hãy dùng que còn tàn đỏ.' : 'Que đóm vẫn cháy bình thường.');
      return fail('Châm que đóm rồi thổi tắt cho còn tàn đỏ trước khi thử.');
    }
    case 'may-quang-pho:measure': {
      const b = near(['coc-thuy-tinh'], 0.8);
      if (b < 0 || w.states[b].vol <= 2) return fail('Cần cốc dung dịch ở gần máy (≤ 0,8 m) để lấy mẫu vào cuvet.');
      s.A = absorbance(w.states[b], s.nm);
      return yes(`Đã đo mẫu trắng (nước cất) rồi mẫu: A = ${fmt(Math.min(3, s.A), 3)}, T = ${fmt(100 * 10 ** -s.A, 1)}% ở ${s.nm} nm.${s.A > 2 ? ' A > 2 quá lớn — nên pha loãng mẫu.' : ''}`);
    }
    case 'binh-dien-phan:reset':
      s.h2 = 0;
      s.o2 = 0;
      return yes('Đã mở khóa xả khí và nạp đầy dung dịch (nước có ít H₂SO₄ để dẫn điện).');
    case 'bo-chung-cat:refill':
      if (s.T > 50) return fail('Bình cầu đang nóng — tắt bếp, đợi nguội mới nạp.');
      Object.assign(s, { vol: 100, out: 0, lost: 0, T: ROOM_C });
      return yes('Đã nạp 100 mL nước muối và vài viên đá bọt vào bình cầu (không quá 2/3 thể tích).');
    case 'may-ly-tam:start':
      if (s.run) return fail('Máy đang quay.');
      if (s.tubes % 2 === 1)
        return fail(`Mất cân bằng! ${s.tubes} ống không đặt đối xứng được — thêm một ống nước có cùng khối lượng đặt đối diện.`);
      s.run = 1;
      s.t = 0;
      s.done = 0;
      return yes(`Đóng nắp, chạy ${s.rpm} vòng/phút (≈ ${fmt(centrifugeRcf(s.rpm), 0)} × g) trong 1 phút.`);
    case 'may-ly-tam:open':
      if (s.run) return fail('Không mở nắp khi rotor đang quay — đợi dừng hẳn.');
      return yes(s.done ? 'Lấy ống nhẹ nhàng: phần lắng (cặn tế bào/kết tủa) ở đáy, dịch trong ở trên.' : 'Nắp đã mở — chưa li tâm.');
    case 'que-cay:flame':
      if (litLampNear(w, items, slot, 0.8) < 0) return fail('Cần đèn cồn ĐANG CHÁY ở gần (≤ 0,8 m) để hơ que cấy.');
      s.sterile = 1;
      s.hot = 10;
      return yes('Hơ đầu que cấy tới đỏ rực, hơ cả phần cán gần đầu — que đã vô trùng. Đợi khoảng 10 giây cho nguội.');
    case 'que-cay:streak': {
      const d = near(['dia-petri'], 0.6);
      if (d < 0) return fail('Đưa que cấy tới gần đĩa petri (≤ 0,6 m).');
      const ds = w.states[d];
      if (ds.lid) return fail('Hé mở nắp đĩa petri (một bên) trước khi cấy.');
      if (s.hot > 0) {
        s.sterile = 0;
        return yes('Que còn nóng — chạm vào thạch làm chết vi khuẩn và chảy thạch. Đợi nguội rồi cấy lại.');
      }
      ds.cover = Math.max(ds.cover, 3);
      if (!s.sterile) ds.contam = Math.min(100, ds.contam + 20);
      s.sterile = 0;
      return yes(ds.contam > 0 && !inSterileHood(w, items, d) ? 'Đã cấy ria 3 vùng — que chưa vô trùng/đĩa ngoài tủ cấy nên có thể nhiễm tạp.' : 'Đã cấy ria 3 vùng theo hình chữ Z, hơ lại que sau khi cấy. Đậy nắp đĩa.');
    }
    case 'micropipet:tip':
      s.tip = 1;
      return yes('Ấn nút đẩy bỏ đầu tip cũ vào thùng thải, cắm đầu tip mới vô trùng.');
    case 'micropipet:suck':
      if (!s.tip) return fail('Chưa có đầu tip — không bao giờ hút khi chưa lắp tip.');
      if (s.held > 0) return fail('Đang chứa mẫu — nhả ra trước.');
      s.held = s.v;
      s.uses += 1;
      if (s.tip === 2) {
        return yes(`Đã hút ${fmt(s.v, 0)} µL nhưng dùng lại đầu tip cũ — có nguy cơ nhiễm chéo mẫu!`);
      }
      s.tip = 2;
      return yes(`Đã hút ${fmt(s.v, 0)} µL: giữ pipet thẳng đứng, nhúng tip sâu 2–3 mm.`);
    case 'micropipet:dispense':
      if (s.held <= 0) return fail('Tip đang rỗng.');
      s.held = 0;
      return yes('Chạm tip vào thành ống, ấn nấc 1 rồi nấc 2 để đẩy hết; rút tip ra rồi mới thả nút.');
    case 'voi-sen-khan-cap:pull':
      s.run = 1;
      s.t = 0;
      return yes('Đứng dưới vòi, cởi bỏ quần áo dính hóa chất, xả liên tục ít nhất 15 phút. Nhờ bạn báo giáo viên.');
    case 'voi-sen-khan-cap:stop':
      if (!s.run) return fail('Vòi đang tắt.');
      s.run = 0;
      return yes(s.t >= 900 ? 'Đã xả đủ 15 phút — đến phòng y tế.' : `Mới xả ${fmt(s.t / 60, 1)} phút — phải đủ 15 phút!`);
    case 'bo-xu-ly-tran:clean': {
      if (w.spill <= 0) return fail('Không có hóa chất tràn trên bàn.');
      const how = w.spillHazard >= 2
        ? 'Rắc bột trung hòa (NaHCO₃ cho acid, acid citric cho base) từ mép vào giữa, đợi hết sủi bọt'
        : 'Quây bằng gối thấm';
      const ml = w.spill;
      w.spill = 0;
      w.spillHazard = 0;
      s.uses += 1;
      return yes(`${how}, rồi thấm ${fmt(ml, 0)} mL bằng gối thấm, cho vào túi kín, dán nhãn chất thải.${ppe.gloves ? '' : ' Phải đeo găng tay!'}`);
    }
    case 'chan-chay:cover': {
      const k = litLampNear(w, items, slot, 1);
      s.used += 1;
      if (k < 0) return yes('Không có ngọn lửa gần — chăn chữa cháy dùng để trùm kín đám cháy nhỏ hoặc quấn người bị cháy quần áo.');
      w.states[k].on = 0;
      return yes('Trùm kín chăn lên ngọn lửa (che tay sau mép chăn), để nguyên vài phút cho hết oxygen — lửa đã tắt.');
    }
    default:
      return fail('Thao tác chưa hỗ trợ.');
  }
}

/* ------------------------------ Theo thời gian ------------------------------ */

/** Tiến các thiết bị của module thêm dt giây (w đã sao chép) */
export function plusAdvance(w: SandboxWorld, items: string[], slot: number, dt: number): void {
  const s = w.states[slot];
  if (!s) return;
  switch (items[slot]) {
    case 'dong-ho-bam-giay':
      if (s.run) s.t += dt;
      break;
    case 'xe-lan':
      if (s.run) {
        const a = cartAccel(s.M, s.m);
        s.t += dt;
        s.x = 0.5 * a * s.t * s.t;
        s.v = a * s.t;
        if (s.x >= 1) {
          s.t = Math.sqrt(2 / a);
          s.x = 1;
          s.v = a * s.t;
          s.run = 0;
        }
      }
      break;
    case 'binh-dien-phan': {
      const I = electrolysisI(s);
      const n = (I * dt) / (2 * FARADAY);
      s.h2 += n * ML_PER_MOL;
      s.o2 += (n / 2) * ML_PER_MOL;
      break;
    }
    case 'bo-chung-cat': {
      const P = s.heat && s.vol > 0.5 ? 300 : 0;
      const C = (s.vol / 1000) * 4186 + 250; // nước + bình cầu
      s.T += (P / C - 0.004 * (s.T - ROOM_C)) * dt;
      if (s.T >= 100) {
        const steam = ((s.T - 100) * C) / 2.26e6; // kg hơi
        s.T = 100;
        const ml = Math.min(s.vol, steam * 1000);
        s.vol -= ml;
        if (s.cool) s.out += ml * 0.97;
        s.lost += s.cool ? ml * 0.03 : ml;
      }
      break;
    }
    case 'may-ly-tam':
      if (s.run) {
        s.t += dt;
        if (s.t >= 60) {
          s.run = 0;
          s.done = 1;
        }
      }
      break;
    case 'que-cay':
      s.hot = Math.max(0, s.hot - dt);
      break;
    case 'bo-quang-hop':
      s.n += (bubbleRate(s) / 60) * dt;
      break;
    case 'bo-ho-hap':
      if (s.seed === 0) s.turbid = Math.min(1, s.turbid + dt / 900);
      break;
    case 'voi-sen-khan-cap':
      if (s.run) s.t += dt;
      break;
    default:
  }
}

/* ------------------------------ Số đọc ------------------------------ */

export function plusReadouts(w: SandboxWorld, items: string[], slot: number): SbReadout[] | null {
  const id = items[slot];
  const s = w.states[slot];
  if (!PLUS_IDS.includes(id) || !s) return null;
  switch (id) {
    case 'dong-ho-bam-giay':
      return [{ label: 'Thời gian', value: `${fmt(s.t, 2)} s${s.run ? ' (đang chạy)' : ''}` }];
    case 'thuoc-met':
      return [{ label: 'Khoảng cách đo được', value: s.d >= 0 ? `${fmt(s.d * 100, 1)} cm` : 'chưa đo' }];
    case 'xe-lan': {
      const out: SbReadout[] = [
        { label: 'Gia tốc lí thuyết', value: `${fmt(cartAccel(s.M, s.m), 3)} m/s² (a = mg/(M+m))` },
        { label: 'Quãng đường / thời gian', value: `${fmt(s.x * 100, 1)} cm sau ${fmt(s.t, 2)} s` },
        { label: 'Vận tốc', value: `${fmt(s.v, 2)} m/s` }
      ];
      if (s.t > 0.05) out.push({ label: 'Gia tốc đo (a = 2s/t²)', value: `${fmt((2 * s.x) / (s.t * s.t), 3)} m/s²` });
      return out;
    }
    case 'lo-xo-hooke': {
      const F = s.n * HOOK_MASS * G;
      const dl = springStretch(s.n) + (s.over ? 0.012 : 0);
      return [
        { label: 'Lực kéo F', value: `${fmt(F, 2)} N` },
        { label: 'Độ giãn Δl', value: `${fmt(dl * 100, 2)} cm` },
        { label: 'k = F/Δl', value: s.n > 0 ? `${fmt(F / dl, 1)} N/m${s.over ? ' (lò xo đã biến dạng dư)' : ''}` : '—' }
      ];
    }
    case 'don-bay': {
      const { left, right } = leverMoments(s);
      const state = Math.abs(left - right) < 1e-9 ? 'CÂN BẰNG (M trái = M phải)' : left > right ? 'nghiêng về bên trái' : 'nghiêng về bên phải';
      return [
        { label: 'Moment trái', value: `${fmt(left, 3)} N·m` },
        { label: 'Moment phải', value: `${fmt(right, 3)} N·m` },
        { label: 'Đòn bẩy', value: state }
      ];
    }
    case 'may-phat-am':
      return [
        { label: 'Tần số', value: `${s.f} Hz${s.on ? '' : ' (đang tắt)'}` },
        { label: 'Chu kì T', value: `${fmt(1000 / s.f, 3)} ms` },
        { label: 'Bước sóng trong không khí', value: `${fmt(SOUND_V / s.f, 3)} m (λ = v/f, v = 340 m/s)` }
      ];
    case 'dao-dong-ky': {
      const f = generatorFreq(w, items, slot);
      return [
        { label: 'Thang thời gian', value: `${fmt(s.div, 1)} ms/ô (10 ô ngang)` },
        { label: 'Tín hiệu', value: f ? `${fmt((10 * s.div * f) / 1000, 1)} chu kì trên màn → T = ${fmt(1000 / f, 2)} ms` : 'đường thẳng — chưa có máy phát âm tần bật ở gần (≤ 1,5 m)' }
      ];
    }
    case 'nam-cham':
      return [{ label: 'Cực Bắc (N, sơn đỏ)', value: s.flip ? 'quay sang trái' : 'quay sang phải' }];
    case 'la-ban': {
      const { deg, ratio } = compassHeading(w, items, slot);
      return [
        { label: 'Hướng kim', value: Math.abs(deg) < 3 ? 'Bắc' : `lệch ${fmt(Math.abs(deg), 0)}° về phía ${deg > 0 ? 'Đông' : 'Tây'}` },
        { label: 'Từ trường nam châm', value: ratio > 0.05 ? `≈ ${fmt(ratio, 1)} × từ trường Trái Đất` : 'không đáng kể' }
      ];
    }
    case 'bo-khoi-luong-rieng': {
      const o = DENSITY_OBJECTS[s.obj] ?? DENSITY_OBJECTS[0];
      return [
        { label: 'Khối lượng', value: s.weighed ? `${fmt(o.m, 1)} g` : 'chưa cân' },
        { label: 'Mực nước ống đong', value: s.inWater ? `${fmt(50 + Math.min(o.V, o.m), 0)} mL${o.m < o.V ? ' (vật nổi)' : ''}` : '50 mL' },
        { label: 'D = m/V', value: s.weighed && s.inWater ? `${fmt(o.m / o.V, 2)} g/cm³` : 'cần cân và đo thể tích' }
      ];
    }
    case 'ap-ke-chu-u': {
      const l = LIQUIDS[s.liq] ?? LIQUIDS[0];
      const p = l.rho * G * (s.h / 100);
      return [
        { label: 'Áp suất chất lỏng', value: `${fmt(p, 0)} Pa (p = ρgh, ρ = ${l.rho} kg/m³)` },
        { label: 'Chênh mực nước áp kế', value: `${fmt((l.rho / 1000) * s.h, 1)} cm` }
      ];
    }
    case 'nhiet-luong-ke':
      return [
        { label: 'Nhiệt độ', value: `${fmt(s.T, 1)} °C` },
        { label: 'Trạng thái', value: s.mixed ? `đã trộn ${fmt(s.m1, 0)} g nước 80 °C với ${fmt(s.m2, 0)} g nước 20 °C` : 'chưa trộn' }
      ];
    case 'dong-ho-van-nang': {
      const unit = ['V', 'A', 'Ω'][s.mode] ?? 'V';
      return [
        { label: 'Thang đo', value: unit },
        { label: 'Số đọc', value: s.shown < 0 ? 'chưa đo' : s.val < 0 ? 'OL — đo sai cách' : `${fmt(s.val, s.shown === 1 ? 3 : 2)} ${['V', 'A', 'Ω'][s.shown]}` }
      ];
    }
    case 'pipet':
      return [{ label: 'Trong pipet', value: s.vol > 0.01 ? `${fmt(s.vol, 2)} mL dung dịch` : 'rỗng' }];
    case 'giay-quy':
      return [
        { label: 'Quỳ tím', value: s.ph < 0 ? 'chưa dùng' : `hóa ${litmusColor(s.ph)}` },
        { label: 'Giấy pH vạn năng', value: s.ph < 0 ? '—' : `pH ≈ ${Math.round(s.ph)}` }
      ];
    case 'que-dom':
      return [{ label: 'Que đóm', value: s.lit ? 'đang cháy' : s.ember ? 'còn tàn đỏ' : 'đã tắt' }];
    case 'may-quang-pho':
      return [
        { label: 'Bước sóng', value: `${s.nm} nm` },
        { label: 'Độ hấp thụ A', value: s.A < 0 ? 'chưa đo' : `${fmt(Math.min(3, s.A), 3)} (T = ${fmt(100 * 10 ** -s.A, 1)}%)` }
      ];
    case 'binh-dien-phan': {
      const I = electrolysisI(s);
      return [
        { label: 'Cường độ dòng điện', value: `${fmt(I, 2)} A` },
        { label: 'Khí H₂ (cực âm)', value: `${fmt(s.h2, 1)} mL` },
        { label: 'Khí O₂ (cực dương)', value: `${fmt(s.o2, 1)} mL` },
        { label: 'Tỉ lệ V(H₂) : V(O₂)', value: s.o2 > 0.05 ? `${fmt(s.h2 / s.o2, 2)} : 1` : '—' }
      ];
    }
    case 'bo-chung-cat':
      return [
        { label: 'Bình cầu', value: `${fmt(s.vol, 1)} mL, ${fmt(s.T, 0)} °C` },
        { label: 'Nước cất thu được', value: `${fmt(s.out, 1)} mL (không có muối)` },
        { label: 'Hơi thoát ra ngoài', value: `${fmt(s.lost, 1)} mL` }
      ];
    case 'may-ly-tam':
      return [
        { label: 'Lực li tâm', value: `${fmt(centrifugeRcf(s.rpm), 0)} × g ở ${s.rpm} vòng/phút` },
        { label: 'Trạng thái', value: s.run ? `đang quay ${fmt(s.t, 0)}/60 s` : s.done ? 'xong — mẫu đã tách lớp' : 'dừng' }
      ];
    case 'tu-cay-vo-trung': {
      const dishes = items.filter((x, k) => x === 'dia-petri' && inSterileHood(w, items, k)).length;
      return [
        { label: 'Luồng khí', value: s.fan ? 'đang lọc HEPA' : 'tắt — không vô trùng' },
        { label: 'Đèn UV', value: s.uv ? 'đang bật — không làm việc' : 'tắt' },
        { label: 'Đĩa petri trong tủ', value: `${dishes}` }
      ];
    }
    case 'que-cay':
      return [{ label: 'Que cấy', value: s.hot > 0 ? `đang nóng (đợi ${fmt(s.hot, 0)} s)` : s.sterile ? 'vô trùng, đã nguội' : 'chưa vô trùng' }];
    case 'bo-quang-hop':
      return [
        { label: 'Tốc độ thải O₂', value: `${fmt(bubbleRate(s), 1)} bọt/phút` },
        { label: 'Số bọt đã đếm', value: `${Math.floor(s.n)}` }
      ];
    case 'bo-ho-hap':
      return [
        { label: 'Mẫu', value: SEEDS[s.seed] ?? SEEDS[0] },
        { label: 'Nước vôi trong', value: s.turbid > 0.6 ? 'đục trắng — nhiều CO₂ (CaCO₃↓)' : s.turbid > 0.15 ? 'vẩn đục' : 'trong' }
      ];
    case 'mo-hinh-adn': {
      const d = dnaStats(s.N, s.gc);
      return [
        { label: 'A = T / G = X', value: `${d.A} / ${d.G} nucleotide` },
        { label: 'Chiều dài L', value: `${fmt(d.L, 0)} Å = ${fmt(d.L / 10, 1)} nm` },
        { label: 'Số liên kết hydrogen H', value: `${d.H} (H = 2A + 3G)` },
        { label: 'Chu kì xoắn / khối lượng', value: `${fmt(d.C, 0)} chu kì; ${d.M.toLocaleString('vi-VN')} amu` }
      ];
    }
    case 'micropipet':
      return [
        { label: 'Thể tích đặt', value: `${fmt(s.v, 0)} µL` },
        { label: 'Đầu tip', value: s.tip === 0 ? 'chưa lắp' : s.tip === 1 ? 'mới' : 'đã dùng' },
        { label: 'Trong tip', value: s.held > 0 ? `${fmt(s.held, 0)} µL` : 'rỗng' }
      ];
    case 'voi-sen-khan-cap':
      return [{ label: 'Thời gian xả', value: s.run || s.t > 0 ? `${fmt(s.t / 60, 1)} / 15 phút` : 'vòi tắt' }];
    case 'bo-xu-ly-tran':
      return [{ label: 'Trong bộ', value: 'bột trung hòa acid/base, gối thấm, xẻng nhựa, túi kín, nhãn chất thải' }];
    case 'chan-chay':
      return [{ label: 'Chăn sợi thủy tinh', value: s.used ? `đã dùng ${s.used} lần — kiểm tra, gấp lại` : 'sẵn sàng (kéo hai dây để rút chăn)' }];
    default:
      return [];
  }
}

/* ------------------------------ Cảnh báo ------------------------------ */

export function plusAlerts(w: SandboxWorld, items: string[], ppe: Record<PpeItem, boolean>): SbAlert[] {
  const out: SbAlert[] = [];
  items.forEach((id, i) => {
    const s = w.states[i];
    if (!s) return;
    const add = (level: SbAlert['level'], text: string): void => {
      out.push({ level, text, slot: i });
    };
    switch (id) {
      case 'lo-xo-hooke':
        if (s.over) add('warn', 'Lò xo đã bị kéo quá giới hạn đàn hồi — thay lò xo khác để đo tiếp.');
        break;
      case 'binh-dien-phan':
        if (s.h2 > 5 && litLampNear(w, items, i, 0.8) >= 0) add('danger', 'Khí hydrogen gần ngọn lửa có thể gây nổ — tắt đèn cồn!');
        if (s.on && !ppe.goggles) add('info', 'Dung dịch điện phân có acid — nên đeo kính bảo hộ.');
        break;
      case 'bo-chung-cat':
        if (s.heat && !s.cool) add('warn', 'Đang đun mà chưa có nước làm lạnh — hơi nước thoát ra ngoài, ống sinh hàn có thể nứt.');
        if (s.heat && s.vol < 15) add('danger', 'Bình cầu gần cạn — tắt bếp ngay, không chưng khô (muối bắn, bình nứt).');
        break;
      case 'may-ly-tam':
        if (s.run) add('info', 'Máy li tâm đang quay — không mở nắp, không chạm vào máy.');
        break;
      case 'tu-cay-vo-trung':
        if (s.uv && items.some((x, k) => x === 'dia-petri' && w.states[k]?.lid === 0 && dist(w, i, k) <= 0.6))
          add('danger', 'Đèn UV đang bật khi có người thao tác — tắt UV ngay, UV gây bỏng da và mắt.');
        break;
      case 'que-dom':
        if (s.lit && items.some((x, k) => x === 'chai-ethanol' && w.states[k]?.open === 1 && dist(w, i, k) <= 0.6))
          add('danger', 'Que đóm đang cháy cạnh chai cồn mở nắp — đậy chai, đưa lửa ra xa!');
        break;
      case 'que-cay':
        if (s.hot > 0) add('info', 'Que cấy đang nóng — đợi nguội rồi mới chạm vào thạch.');
        break;
      case 'micropipet':
        if (s.tip === 2 && s.uses > 1) add('info', 'Thay đầu tip mới khi chuyển sang mẫu khác để tránh nhiễm chéo.');
        break;
      case 'voi-sen-khan-cap':
        if (s.run && s.t < 900) add('info', `Đang xả vòi sen: ${fmt(s.t / 60, 1)}/15 phút.`);
        break;
      case 'may-phat-am':
        if (s.on && s.f >= 2000) add('info', 'Âm tần cao nghe chói — giảm âm lượng, không nghe quá lâu.');
        break;
      default:
    }
  });
  return out;
}
