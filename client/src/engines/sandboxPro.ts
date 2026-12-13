/**
 * engines/sandboxPro.ts — THIẾT BỊ PHÒNG THÍ NGHIỆM ĐẦY ĐỦ cho chế độ "Tự do thí nghiệm" (hàm thuần, test được).
 * Đầu vào : thế giới bàn thí nghiệm (SandboxWorld đã sao chép), danh sách mã dụng cụ, chỗ dụng cụ đang thao tác.
 * Đầu ra  : trạng thái ban đầu, bảng điều khiển, kết quả thao tác, diễn biến theo thời gian, số đọc và cảnh báo
 *           của các thiết bị: ống đong, bình định mức, cân điện tử, bếp khuấy từ, máy đo pH, đũa thủy tinh, phễu lọc,
 *           giá sắt, bình tia, chén sứ, tủ hút, bảng mạch điện, con lắc đơn, thước kẹp, bộ quang học, cảm biến nhiệt,
 *           bể ổn nhiệt, kính lúp, nồi hấp tiệt trùng, bình chữa cháy, trạm rửa mắt, tủ sơ cứu, thùng chất thải.
 * Ý nghĩa khoa học (giá trị gần đúng với thiết bị phòng thí nghiệm phổ thông):
 *  - Bếp điện: công suất 60 / 120 / 200 W, mặt bếp nóng dần (τ ≈ 30 s); khuấy từ làm phản ứng chậm nhanh hơn.
 *  - Cân 0,01 g: khối lượng vỏ cốc 105 g, ống đong 120 g, chén sứ 45 g, bình định mức 75 g; dung dịch loãng ≈ 1 g/mL.
 *  - Máy đo pH: pH = −lg[H⁺]; chưa hiệu chuẩn lệch ≈ +0,4; chưa tráng điện cực khi đổi cốc → số đo lẫn.
 *  - Cô cạn: nhiệt hóa hơi L = 2,26·10⁶ J/kg; NaCl 0,1 M → 5,85 mg muối / 1 mL dung dịch.
 *  - Mạch điện: I = U/R, P = U·I; bóng 6 V – 3 W có điện trở tăng khi nóng.
 *  - Con lắc đơn: T = 2π√(l/g), g = 9,8 m/s²; dao động nhỏ (≤ 10°), tắt dần chậm.
 *  - Khúc xạ ánh sáng thủy tinh → không khí: n·sin i = sin r (n = 1,5); i > 41,8° → phản xạ toàn phần.
 *  - Enzyme amylase: hoạt động mạnh nhất ≈ 37 °C, trên 60 °C bị biến tính (không hồi phục).
 *  - Nồi hấp: hơi nước bão hòa 121 °C, ≈ 1 atm dư, giữ 15 phút → tiêu diệt cả bào tử vi khuẩn.
 */
import type { PpeItem } from '../types/lab';
import { addWater, amount, initMix, mixPh, pourBetween, takeFrom } from './sandboxMixing';
import type { SandboxWorld, SbAlert, SbControl, SbReadout, SbState } from './sandboxSim';

const ROOM_C = 25;
const BEAKER_CAP = 250;
const G = 9.8;
const fmt = (v: number, d = 2): string => v.toFixed(d).replace('.', ',');

/** Mã các thiết bị do module này phụ trách */
export const PRO_IDS = [
  'ong-dong', 'binh-dinh-muc', 'can-dien-tu', 'bep-khuay-tu', 'may-do-ph', 'dua-thuy-tinh', 'pheu-loc', 'gia-sat',
  'binh-tia', 'chen-su', 'tu-hut', 'bang-mach-dien', 'con-lac-don', 'thuoc-kep', 'bo-quang-hoc', 'cam-bien-nhiet',
  'be-on-nhiet', 'kinh-lup', 'noi-hap', 'binh-chua-chay', 'tram-rua-mat', 'hop-so-cuu', 'thung-thai'
];

/** Công suất bếp điện theo nấc (W) */
export const HOTPLATE_W = [0, 60, 120, 200];
/** Vật thước kẹp đo được và kích thước thật (mm, bội của 0,05 mm) */
export const CALIPER_OBJECTS = [
  { name: 'Viên bi thép', mm: 20.0 },
  { name: 'Ống nghiệm (đường kính ngoài)', mm: 16.05 },
  { name: 'Lam kính (bề dày)', mm: 1.1 },
  { name: 'Dây đồng (đường kính)', mm: 0.85 }
];
/** Điện trở chọn trên bảng mạch (Ω); 0 = bóng đèn 6 V – 3 W */
export const CIRCUIT_LOADS = [10, 22, 47, 100, 0];
const GLASS_N = 1.5;
const AUTOCLAVE_HOLD_S = 900;
/** Thể tích dùng được của chén sứ (≈ 2/3 chén 45 mL) */
const CRUCIBLE_ML = 30;
const EYEWASH_S = 900;

function d2(w: SandboxWorld, a: number, b: number): number {
  const p = w.pos[a];
  const q = w.pos[b];
  return p && q ? Math.hypot(p[0] - q[0], p[2] - q[2]) : Infinity;
}
/** Dụng cụ gần nhất (thuộc `ids`) trong bán kính r quanh chỗ slot */
export function nearestOf(w: SandboxWorld, items: string[], slot: number, ids: string[], r = Infinity, skip: number[] = []): number {
  let best = -1;
  let bd = r;
  items.forEach((id, k) => {
    if (k === slot || skip.includes(k) || !ids.includes(id)) return;
    const d = d2(w, slot, k);
    if (d <= bd) {
      bd = d;
      best = k;
    }
  });
  return best;
}
const hostOf = (w: SandboxWorld, slot: number): number => w.links[slot] ?? -1;
/** Dụng cụ chủ (nếu đúng loại) mà dụng cụ ở chỗ slot đang lắp vào */
function hostIf(w: SandboxWorld, items: string[], slot: number, ids: string[]): number {
  const h = hostOf(w, slot);
  return h >= 0 && ids.includes(items[h]) ? h : -1;
}

/** Công suất nhiệt (W) truyền cho dụng cụ ở chỗ slot từ dụng cụ chủ (đèn cồn đang cháy hoặc bếp điện) */
export function hostHeatW(w: SandboxWorld, items: string[], slot: number): number {
  const h = hostOf(w, slot);
  const hs = w.states[h];
  if (h < 0 || !hs) return 0;
  if (items[h] === 'den-con') return hs.on === 1 && hs.fuel > 0 ? 60 : 0;
  if (items[h] === 'bep-khuay-tu') {
    const full = HOTPLATE_W[hs.heat] ?? 0;
    return full > 0 ? full * Math.max(0, Math.min(1, (hs.plate - ROOM_C) / (hs.heat * 100))) : 0;
  }
  return 0;
}
/** Cốc đang được con khuấy từ quay */
export function hostStirs(w: SandboxWorld, items: string[], slot: number): boolean {
  const h = hostOf(w, slot);
  return h >= 0 && items[h] === 'bep-khuay-tu' && w.states[h]?.stir === 1;
}
/** Tủ hút đang bật quạt trong vòng 0,6 m quanh chỗ slot */
export function inHood(w: SandboxWorld, items: string[], slot: number): boolean {
  return items.some((id, k) => id === 'tu-hut' && w.states[k]?.fan === 1 && d2(w, slot, k) <= 0.6);
}
/** Hệ số hoạt động của amylase trong ống nghiệm (1 = như ở nhiệt độ phòng) — theo bể ổn nhiệt nếu đặt trong bể */
export function tubeEnzymeFactor(w: SandboxWorld, items: string[], slot: number): number {
  const s = w.states[slot];
  const bath = hostIf(w, items, slot, ['be-on-nhiet']);
  const T = bath >= 0 ? w.states[bath].T : ROOM_C;
  if (s && T > 60) s.dead = 1;
  if (s?.dead) return 0;
  const act = (t: number): number => Math.exp(-(((t - 37) / 15) ** 2));
  return act(T) / act(ROOM_C);
}

/* ------------------------------ Trạng thái ------------------------------ */

export function proInit(id: string): SbState | null {
  switch (id) {
    case 'ong-dong':
      return { vol: 0, target: 50 };
    case 'binh-dinh-muc':
      return { vol: 0, mixed: 0 };
    case 'can-dien-tu':
      return { on: 1, tare: 0 };
    case 'bep-khuay-tu':
      return { heat: 0, stir: 0, plate: ROOM_C };
    case 'may-do-ph':
      return { cal: 0, rinsed: 1, last: -1 };
    case 'dua-thuy-tinh':
      return { stirs: 0 };
    case 'pheu-loc':
      return { paper: 1, residue: 0, filtered: 0, ml: 50 };
    case 'gia-sat':
      return { clamp: 0 };
    case 'binh-tia':
      return { left: 500 };
    case 'chen-su':
      return { vol: 0, salt: 0, T: ROOM_C, ml: 10 };
    case 'tu-hut':
      return { fan: 1 };
    case 'bang-mach-dien':
      return { U: 6, R: 10, k: 0 };
    case 'con-lac-don':
      return { l: 0.5, amp: 0, t: 0, n: 0 };
    case 'thuoc-kep':
      return { obj: 0, open: 0 };
    case 'bo-quang-hoc':
      return { on: 0, i: 30 };
    case 'cam-bien-nhiet':
      return { T: ROOM_C, rec: 0, max: ROOM_C, min: ROOM_C, t: 0, T0: ROOM_C };
    case 'be-on-nhiet':
      return { on: 0, set: 37, T: ROOM_C };
    case 'kinh-lup':
      return { looks: 0 };
    case 'noi-hap':
      return { run: 0, T: ROOM_C, hold: 0, done: 0 };
    case 'binh-chua-chay':
      return { charge: 100, pin: 1 };
    case 'tram-rua-mat':
      return { run: 0, t: 0 };
    case 'hop-so-cuu':
      return { opened: 0 };
    case 'thung-thai':
      return { vol: 0 };
    default:
      return null;
  }
}

export function proControls(id: string): SbControl[] | null {
  switch (id) {
    case 'ong-dong':
      return [
        { kind: 'range', key: 'target', label: 'Thể tích cần đong', min: 10, max: 100, step: 5, unit: 'mL' },
        { kind: 'action', key: 'fill', label: 'Rót nước cất tới vạch' },
        { kind: 'action', key: 'pour', label: 'Đổ vào cốc gần nhất' }
      ];
    case 'binh-dinh-muc':
      return [
        { kind: 'action', key: 'water', label: 'Thêm nước tới gần vạch' },
        { kind: 'action', key: 'drop', label: 'Nhỏ từng giọt (0,5 mL)' },
        { kind: 'action', key: 'shake', label: 'Đậy nắp, lộn ngược lắc đều' },
        { kind: 'action', key: 'empty', label: 'Đổ bỏ, tráng bình' }
      ];
    case 'can-dien-tu':
      return [
        { kind: 'toggle', key: 'on', label: 'Nguồn', on: 'Đang bật', off: 'Đang tắt' },
        { kind: 'action', key: 'tare', label: 'Trừ bì (TARE)' }
      ];
    case 'bep-khuay-tu':
      return [
        { kind: 'steps', key: 'heat', label: 'Nấc nhiệt', options: [0, 1, 2, 3], names: ['Tắt', 'Nhỏ', 'Vừa', 'Lớn'] },
        { kind: 'toggle', key: 'stir', label: 'Khuấy từ', on: 'Đang quay', off: 'Đang dừng' }
      ];
    case 'may-do-ph':
      return [
        { kind: 'action', key: 'calibrate', label: 'Hiệu chuẩn (dung dịch chuẩn pH 4 và 7)' },
        { kind: 'action', key: 'read', label: 'Đọc pH' }
      ];
    case 'dua-thuy-tinh':
      return [{ kind: 'action', key: 'stir', label: 'Khuấy đều' }];
    case 'pheu-loc':
      return [
        { kind: 'steps', key: 'ml', label: 'Lượng rót qua phễu mỗi lần (mL)', options: [5, 10, 20, 50, 100] },
        { kind: 'action', key: 'filter', label: 'Rót qua phễu lọc' },
        { kind: 'action', key: 'paper', label: 'Thay giấy lọc mới' }
      ];
    case 'gia-sat':
      return [{ kind: 'toggle', key: 'clamp', label: 'Kẹp và vòng đỡ', on: 'Đã vặn chặt', off: 'Đang lỏng' }];
    case 'binh-tia':
      return [{ kind: 'action', key: 'squirt', label: 'Xịt nước cất vào dụng cụ gần nhất' }];
    case 'chen-su':
      return [
        { kind: 'steps', key: 'ml', label: 'Lượng dung dịch lấy mỗi lần (mL)', options: [1, 2, 5, 10, 20] },
        { kind: 'action', key: 'take', label: 'Lấy dung dịch từ cốc gần nhất' },
        { kind: 'action', key: 'empty', label: 'Đổ bỏ, rửa chén' }
      ];
    case 'tu-hut':
      return [{ kind: 'toggle', key: 'fan', label: 'Quạt hút', on: 'Đang chạy', off: 'Đang tắt' }];
    case 'bang-mach-dien':
      return [
        { kind: 'range', key: 'U', label: 'Hiệu điện thế nguồn', min: 0, max: 12, step: 0.5, unit: 'V' },
        { kind: 'steps', key: 'R', label: 'Tải', options: CIRCUIT_LOADS, names: ['10 Ω', '22 Ω', '47 Ω', '100 Ω', 'Bóng 6 V–3 W'] },
        { kind: 'toggle', key: 'k', label: 'Khóa K', on: 'Đóng mạch', off: 'Ngắt mạch' }
      ];
    case 'con-lac-don':
      return [
        { kind: 'range', key: 'l', label: 'Chiều dài dây', min: 0.2, max: 1, step: 0.05, unit: 'm' },
        { kind: 'action', key: 'release', label: 'Kéo lệch 8° rồi thả' },
        { kind: 'action', key: 'stop', label: 'Giữ con lắc đứng yên' }
      ];
    case 'thuoc-kep':
      return [
        { kind: 'steps', key: 'obj', label: 'Vật cần đo', options: [0, 1, 2, 3], names: CALIPER_OBJECTS.map((o) => o.name) },
        { kind: 'action', key: 'measure', label: 'Kẹp vật và đọc số' }
      ];
    case 'bo-quang-hoc':
      return [
        { kind: 'toggle', key: 'on', label: 'Đèn laser', on: 'Đang bật', off: 'Đang tắt' },
        { kind: 'range', key: 'i', label: 'Góc tới (trong thủy tinh)', min: 0, max: 85, step: 1, unit: '°' }
      ];
    case 'cam-bien-nhiet':
      return [{ kind: 'toggle', key: 'rec', label: 'Bộ ghi dữ liệu', on: 'Đang ghi', off: 'Dừng ghi' }];
    case 'be-on-nhiet':
      return [
        { kind: 'toggle', key: 'on', label: 'Nguồn bể', on: 'Đang bật', off: 'Đang tắt' },
        { kind: 'range', key: 'set', label: 'Nhiệt độ đặt', min: 20, max: 100, step: 1, unit: '°C' }
      ];
    case 'kinh-lup':
      return [{ kind: 'action', key: 'look', label: 'Soi vật ở gần' }];
    case 'noi-hap':
      return [
        { kind: 'action', key: 'start', label: 'Chạy chu trình 121 °C – 15 phút' },
        { kind: 'action', key: 'open', label: 'Mở nắp lấy đồ' }
      ];
    case 'binh-chua-chay':
      return [
        { kind: 'action', key: 'pin', label: 'Rút chốt an toàn' },
        { kind: 'action', key: 'spray', label: 'Hướng loa vào gốc lửa và bóp cò' }
      ];
    case 'tram-rua-mat':
      return [
        { kind: 'action', key: 'wash', label: 'Bật vòi rửa mắt' },
        { kind: 'action', key: 'stop', label: 'Tắt vòi' }
      ];
    case 'hop-so-cuu':
      return [
        { kind: 'action', key: 'burn', label: 'Xử lí bỏng nhiệt' },
        { kind: 'action', key: 'cut', label: 'Xử lí đứt tay do vỡ thủy tinh' },
        { kind: 'action', key: 'chem', label: 'Xử lí hóa chất dính da' }
      ];
    case 'thung-thai':
      return [
        { kind: 'action', key: 'dispose', label: 'Đổ dung dịch ở cốc gần nhất vào thùng' },
        { kind: 'action', key: 'collect', label: 'Thu gom dung dịch tràn trên bàn' }
      ];
    default:
      return null;
  }
}

/* ------------------------------ Thao tác ------------------------------ */

export interface ProResult {
  ok: boolean;
  message: string;
}
const yes = (message: string): ProResult => ({ ok: true, message });
const fail = (message: string): ProResult => ({ ok: false, message });

/** Lời nhắc khi gạt công tắc / đổi nấc (thay đổi s nếu cần) — trả về chuỗi rỗng nếu không có gì đặc biệt */
export function proControlMessage(w: SandboxWorld, items: string[], slot: number, key: string, v: number): string {
  const id = items[slot];
  const s = w.states[slot];
  switch (`${id}:${key}`) {
    case 'bep-khuay-tu:heat':
      return v ? `Bếp ở nấc ${['', 'nhỏ', 'vừa', 'lớn'][v]} (${HOTPLATE_W[v]} W) — mặt bếp nóng dần, không chạm tay.` : 'Đã tắt bếp — mặt bếp còn nóng một lúc.';
    case 'bep-khuay-tu:stir':
      return v ? 'Con khuấy từ quay đều trong cốc.' : 'Đã dừng khuấy.';
    case 'cam-bien-nhiet:rec':
      if (v) {
        s.t = 0;
        s.max = s.T;
        s.min = s.T;
        s.T0 = s.T;
        return 'Bắt đầu ghi nhiệt độ.';
      }
      return 'Đã dừng ghi — xem số liệu cao nhất / thấp nhất.';
    case 'bo-quang-hoc:on':
      return v ? 'Đã bật laser — không nhìn thẳng vào tia, không chiếu vào mắt bạn.' : 'Đã tắt laser.';
    case 'bang-mach-dien:k':
      return v ? 'Đóng khóa K — dòng điện chạy trong mạch.' : 'Đã ngắt mạch.';
    case 'gia-sat:clamp':
      return v ? 'Đã vặn chặt kẹp — dụng cụ được giữ chắc.' : 'Kẹp đang lỏng.';
    case 'be-on-nhiet:on':
      return v ? `Bể đang đưa nước về ${fmt(s.set, 0)} °C.` : 'Đã tắt bể ổn nhiệt.';
    case 'tu-hut:fan':
      return v ? 'Quạt hút đang chạy — làm thí nghiệm sinh hơi độc bên trong tủ.' : 'Đã tắt quạt hút.';
    default:
      return '';
  }
}

/** Thực hiện thao tác trên thiết bị (w đã được sao chép); null = không phải thiết bị của module này */
export function proAction(
  w: SandboxWorld,
  items: string[],
  slot: number,
  key: string,
  ppe: Record<PpeItem, boolean>
): ProResult | null {
  const id = items[slot];
  const s = w.states[slot];
  if (!PRO_IDS.includes(id) || !s) return null;
  const beakerNear = (r: number, skip: number[] = []): number => nearestOf(w, items, slot, ['coc-thuy-tinh'], r, skip);
  switch (`${id}:${key}`) {
    case 'ong-dong:fill':
      s.vol = s.target;
      return yes(`Rót nước cất tới vạch ${fmt(s.target, 0)} mL: đặt ống trên mặt phẳng, mắt ngang đáy mặt khum.`);
    case 'ong-dong:pour': {
      if (s.vol <= 0.5) return fail('Ống đong đang rỗng — đong nước trước.');
      const b = beakerNear(0.8);
      if (b < 0) return fail('Không có cốc thủy tinh gần ống đong (≤ 0,8 m).');
      const room = BEAKER_CAP - w.states[b].vol;
      if (room < s.vol) return fail(`Cốc chỉ còn chỗ cho ${Math.max(0, Math.floor(room))} mL — đổ bớt cốc trước.`);
      const r = addWater(w.states[b], s.vol);
      w.states[b] = r.state;
      const ml = s.vol;
      s.vol = 0;
      return yes(r.warning || `Đã đổ ${fmt(ml, 0)} mL nước cất vào cốc.`);
    }
    case 'binh-dinh-muc:water':
      if (s.vol >= 95) return fail('Đã gần vạch — chuyển sang nhỏ từng giọt.');
      s.vol = 95;
      s.mixed = 0;
      return yes('Thêm nước tới cách vạch khoảng 1 cm, sau đó nhỏ từng giọt cho đáy mặt khum chạm vạch.');
    case 'binh-dinh-muc:drop':
      s.vol = Math.round((s.vol + 0.5) * 10) / 10;
      s.mixed = 0;
      if (s.vol > 100.25) return yes('QUÁ vạch rồi! Dung dịch không còn đúng nồng độ — phải đổ bỏ và pha lại.');
      return yes(Math.abs(s.vol - 100) < 0.25 ? 'Đáy mặt khum chạm đúng vạch 100 mL — dừng lại.' : `Còn thiếu ${fmt(100 - s.vol, 1)} mL tới vạch.`);
    case 'binh-dinh-muc:shake':
      if (s.vol <= 0) return fail('Bình rỗng.');
      s.mixed = 1;
      return yes('Đậy nắp, giữ chặt nắp và lộn ngược bình 10–15 lần cho dung dịch đồng nhất.');
    case 'binh-dinh-muc:empty':
      s.vol = 0;
      s.mixed = 0;
      return yes('Đã đổ bỏ và tráng bình bằng nước cất.');
    case 'can-dien-tu:tare':
      if (!s.on) return fail('Bật nguồn cân trước.');
      s.tare = grossMass(w, items, slot);
      return yes(s.tare > 0 ? `Đã trừ bì ${fmt(s.tare)} g — số chỉ về 0,00 g.` : 'Cân về 0,00 g.');
    case 'may-do-ph:calibrate':
      s.cal = 1;
      s.rinsed = 1;
      return yes('Đã hiệu chuẩn 2 điểm (pH 4,01 và 7,00) và tráng điện cực bằng nước cất.');
    case 'may-do-ph:read': {
      const h = hostIf(w, items, slot, ['coc-thuy-tinh']);
      if (h < 0) return fail('Nhúng điện cực vào cốc dung dịch trước (kéo máy đo tới cốc).');
      return yes(`pH = ${fmt(phReading(w, items, slot), 2)}${s.cal ? '' : ' (chưa hiệu chuẩn — có thể lệch)'}${s.rinsed ? '' : ' (chưa tráng điện cực — số đo bị lẫn)'}.`);
    }
    case 'dua-thuy-tinh:stir': {
      const h = hostIf(w, items, slot, ['coc-thuy-tinh']);
      if (h < 0) return fail('Kéo đũa thủy tinh vào trong cốc trước khi khuấy.');
      w.states[h].stir = Math.max(w.states[h].stir ?? 0, 15);
      s.stirs += 1;
      return yes('Khuấy nhẹ theo vòng tròn, không gõ đũa vào thành cốc — dung dịch đồng đều, phản ứng chậm diễn ra nhanh hơn.');
    }
    case 'pheu-loc:filter': {
      let recv = hostIf(w, items, slot, ['coc-thuy-tinh']);
      if (recv < 0 && hostIf(w, items, slot, ['gia-sat']) >= 0) recv = beakerNear(0.4);
      if (recv < 0) return fail('Đặt phễu lên miệng cốc hứng (hoặc lên vòng đỡ giá sắt có cốc bên dưới).');
      const src = beakerNear(1.2, [recv]);
      if (src < 0 || w.states[src].vol <= 0.5) return fail('Cần một cốc khác có dung dịch để rót qua phễu.');
      const r = pourBetween(w.states[src], w.states[recv], s.ml ?? 50, BEAKER_CAP, s.paper === 1);
      if (!r.ok) return fail(r.message);
      w.states[src] = r.a;
      w.states[recv] = r.b;
      s.residue += r.residue;
      s.filtered += 1;
      return yes(s.paper ? `${r.message} Rót theo đũa thủy tinh, mức dung dịch thấp hơn mép giấy lọc.` : `Chưa có giấy lọc — ${r.message}`);
    }
    case 'pheu-loc:paper':
      s.paper = 1;
      s.residue = 0;
      return yes('Gấp giấy lọc làm tư, đặt vào phễu và thấm ướt bằng nước cất cho áp sát thành phễu.');
    case 'binh-tia:squirt': {
      if (s.left <= 0) return fail('Bình tia hết nước cất.');
      const t = nearestOf(w, items, slot, ['may-do-ph', 'binh-dinh-muc', 'coc-thuy-tinh', 'ong-dong', 'chen-su'], 0.6);
      if (t < 0) {
        s.left -= 5;
        w.spill += 5;
        return yes('Không có dụng cụ gần — nước cất bắn ra bàn. Kéo bình tia tới gần dụng cụ cần tráng.');
      }
      const ts = w.states[t];
      switch (items[t]) {
        case 'may-do-ph':
          ts.rinsed = 1;
          s.left -= 5;
          return yes('Đã tráng điện cực pH bằng nước cất, thấm khô nhẹ bằng giấy mềm.');
        case 'binh-dinh-muc':
          ts.vol = Math.round((ts.vol + 1) * 10) / 10;
          s.left -= 1;
          return yes(ts.vol > 100.25 ? 'Xịt quá tay — dung dịch đã QUÁ vạch, phải pha lại.' : `Thêm 1 mL vào bình định mức (đang ${fmt(ts.vol, 1)} mL).`);
        case 'coc-thuy-tinh': {
          if (ts.vol + 5 > BEAKER_CAP) return fail('Cốc đã đầy.');
          w.states[t] = addWater(ts, 5).state;
          s.left -= 5;
          return yes('Tráng thành cốc bằng 5 mL nước cất.');
        }
        default:
          ts.vol = (ts.vol ?? 0) + 5;
          s.left -= 5;
          return yes('Đã xịt 5 mL nước cất.');
      }
    }
    case 'chen-su:take': {
      if (s.T > 60) return fail('Chén sứ đang nóng — dùng kẹp, đợi nguội rồi mới cho dung dịch vào.');
      const ml = s.ml ?? 10;
      if (s.vol + ml > CRUCIBLE_ML) return fail(`Chén sứ chỉ chứa khoảng ${CRUCIBLE_ML} mL — không đổ quá 2/3 chén. Chọn lượng nhỏ hơn hoặc cô cạn bớt.`);
      const b = beakerNear(1);
      if (b < 0 || w.states[b].vol < ml) return fail(`Cần cốc có ít nhất ${ml} mL dung dịch ở gần chén sứ.`);
      const { left, part } = takeFrom(w.states[b], ml);
      w.states[b] = left;
      s.vol += part.vol;
      s.salt += amount(part, 'nacl') * 5.85;
      return yes(`Đã cho ${fmt(ml, 0)} mL dung dịch vào chén sứ (chứa ≈ ${fmt(amount(part, 'nacl') * 5.85, 1)} mg NaCl). Đặt chén lên kiềng hoặc bếp để cô cạn.`);
    }
    case 'chen-su:empty':
      if (s.T > 60) return fail('Chén còn nóng — đợi nguội.');
      s.vol = 0;
      s.salt = 0;
      return yes('Đã rửa sạch chén sứ.');
    case 'con-lac-don:release':
      s.amp = 8;
      s.t = 0;
      s.n = 0;
      return yes(`Thả con lắc từ góc 8°. Bấm đồng hồ khi con lắc qua vị trí cân bằng, đếm 10 dao động.`);
    case 'con-lac-don:stop':
      s.amp = 0;
      s.t = 0;
      s.n = 0;
      return yes('Đã giữ con lắc đứng yên.');
    case 'thuoc-kep:measure': {
      s.open = s.open ? 0 : 1;
      const o = CALIPER_OBJECTS[s.obj] ?? CALIPER_OBJECTS[0];
      return yes(`Kẹp ${o.name.toLowerCase()}: ${caliperText(o.mm)}.`);
    }
    case 'kinh-lup:look': {
      s.looks += 1;
      const t = nearestOf(w, items, slot, ['chen-su', 'lam-kinh', 'dia-petri', 'pheu-loc', 'bi-thep', 'coc-thuy-tinh'], 0.6);
      if (t < 0) return yes('Đưa kính lúp lại gần vật cần soi (≤ 0,6 m), giữ kính cách vật khoảng 2 cm.');
      const ts = w.states[t];
      switch (items[t]) {
        case 'chen-su':
          return yes(ts.vol <= 0.05 && ts.salt > 0.5 ? 'Thấy các tinh thể NaCl nhỏ, hình lập phương, trong suốt bám đáy chén.' : 'Đáy chén sứ trơn — chưa có tinh thể (cần cô cạn dung dịch muối).');
        case 'lam-kinh':
          return yes('Thấy lớp biểu bì như một mạng lưới rất nhỏ — cần kính hiển vi để thấy rõ từng tế bào.');
        case 'dia-petri':
          return yes(ts.cover > 1 ? 'Thấy các khuẩn lạc tròn, bờ đều, đường kính 1–3 mm, màu trắng ngà.' : 'Mặt thạch còn trơn — vi khuẩn chưa mọc thành khuẩn lạc.');
        case 'pheu-loc':
          return yes(ts.residue > 0.01 ? 'Trên giấy lọc có lớp chất rắn mịn đọng lại (kết tủa).' : 'Giấy lọc sạch, có thớ sợi cellulose.');
        case 'bi-thep':
          return yes('Mặt viên bi nhẵn bóng, phản chiếu ảnh nhỏ như gương cầu lồi.');
        default:
          return yes((ts.agcl ?? 0) > 0.01 || (ts.mno2 ?? 0) > 0.01 ? 'Thấy các hạt kết tủa lơ lửng trong dung dịch.' : 'Dung dịch đồng nhất, không thấy hạt rắn.');
      }
    }
    case 'noi-hap:start':
      if (s.run) return fail('Nồi đang chạy chu trình.');
      s.run = 1;
      s.hold = 0;
      s.done = 0;
      return yes('Đã khóa nắp, cấp nước và chạy: nhiệt tăng lên 121 °C rồi giữ 15 phút. Không mở nắp khi còn áp suất.');
    case 'noi-hap:open':
      if (s.run || s.T > 80) return fail('Không mở! Nồi còn nóng/áp suất cao — đợi kim áp về 0 và dưới 80 °C.');
      return yes(s.done ? 'Mở nắp, đeo găng chịu nhiệt lấy đồ ra: dụng cụ và môi trường đã vô trùng.' : 'Nồi đã nguội, nắp mở được.');
    case 'binh-chua-chay:pin':
      s.pin = 0;
      return yes('Đã rút chốt an toàn — giữ thẳng bình, cầm loa phun ở tay cầm (loa rất lạnh khi phun).');
    case 'binh-chua-chay:spray': {
      if (s.pin) return fail('Rút chốt an toàn trước khi bóp cò.');
      if (s.charge <= 0) return fail('Bình đã hết khí.');
      s.charge = Math.max(0, s.charge - 25);
      let out = 0;
      items.forEach((x, k) => {
        if (x === 'den-con' && w.states[k]?.on === 1 && d2(w, slot, k) <= 1.5) {
          w.states[k].on = 0;
          out += 1;
        }
      });
      return yes(out ? `Đã dập ${out} ngọn lửa. Báo giáo viên và kiểm tra không còn hơi cồn.` : 'Không có đám cháy gần — chỉ dùng bình khi có cháy thật (đã phun phí 25%).');
    }
    case 'tram-rua-mat:wash':
      s.run = 1;
      s.t = 0;
      return yes('Mở rộng mi mắt, để dòng nước chảy nhẹ từ khóe mắt trong ra ngoài, liên tục ít nhất 15 phút. Nhờ bạn báo giáo viên.');
    case 'tram-rua-mat:stop':
      if (!s.run) return fail('Vòi đang tắt.');
      s.run = 0;
      return yes(s.t >= EYEWASH_S ? 'Đã rửa đủ 15 phút — đến phòng y tế kiểm tra.' : `Mới rửa ${fmt(s.t / 60, 1)} phút — với hóa chất phải rửa đủ 15 phút!`);
    case 'hop-so-cuu:burn':
      s.opened = 1;
      return yes('Bỏng nhiệt: xả nước mát (không dùng đá) 15–20 phút, không chọc vỡ bọng nước, che bằng gạc sạch và báo giáo viên.');
    case 'hop-so-cuu:cut':
      s.opened = 1;
      return yes('Đứt tay: đeo găng y tế, gắp mảnh thủy tinh ra (nếu nông), rửa nước muối 0,9%, ép gạc cầm máu, băng lại.');
    case 'hop-so-cuu:chem':
      s.opened = 1;
      return yes('Hóa chất dính da: cởi bỏ găng/áo bị dính, xả nhiều nước sạch ít nhất 15 phút, không tự trung hòa bằng hóa chất khác.');
    case 'thung-thai:dispose': {
      const b = beakerNear(0.8);
      if (b < 0 || w.states[b].vol <= 0.5) return fail('Không có cốc dung dịch gần thùng (≤ 0,8 m).');
      if (w.states[b].T > 60) return fail('Dung dịch còn nóng — đợi nguội mới đổ vào thùng.');
      const ml = w.states[b].vol;
      w.states[b] = { ...w.states[b], ...initMix(), vol: 0 };
      s.vol += ml;
      return yes(`Đã đổ ${fmt(ml, 0)} mL vào thùng chất thải hóa học.${ppe.gloves ? '' : ' Nhắc nhẹ: nên đeo găng tay.'}`);
    }
    case 'thung-thai:collect':
      if (w.spill <= 0) return fail('Bàn khô, không có dung dịch tràn.');
      s.vol += w.spill;
      w.spill = 0;
      w.spillHazard = 0;
      return yes('Đã thấm dung dịch tràn bằng giấy/cát và cho vào thùng chất thải.');
    default:
      return fail('Thao tác chưa hỗ trợ.');
  }
}

/* ------------------------------ Theo thời gian ------------------------------ */

/** Tiến các thiết bị của module thêm dt giây (w đã sao chép) */
export function proAdvance(w: SandboxWorld, items: string[], slot: number, dt: number): void {
  const id = items[slot];
  const s = w.states[slot];
  if (!s) return;
  const relax = (v: number, target: number, tau: number): number => v + (target - v) * (1 - Math.exp(-dt / tau));
  switch (id) {
    case 'bep-khuay-tu':
      s.plate = relax(s.plate, ROOM_C + (s.heat ?? 0) * 100, 30);
      break;
    case 'may-do-ph': {
      const h = hostIf(w, items, slot, ['coc-thuy-tinh']);
      if (h >= 0 && s.last >= 0 && h !== s.last) s.rinsed = 0;
      if (h >= 0) s.last = h;
      break;
    }
    case 'chen-su': {
      const P = hostHeatW(w, items, slot);
      const m = Math.max(0.001, s.vol / 1000);
      if (s.vol > 0.01) {
        s.T += (P / (m * 4186 + 40) - 0.003 * (s.T - ROOM_C)) * dt;
        if (s.T >= 100) {
          const excess = (s.T - 100) * (m * 4186 + 40);
          s.T = 100;
          s.vol = Math.max(0, s.vol - (excess / 2.26e6) * 1000);
        }
      } else {
        s.vol = 0;
        s.T = Math.min(400, s.T + (P / 40 - 0.01 * (s.T - ROOM_C)) * dt);
      }
      break;
    }
    case 'con-lac-don':
      if (s.amp > 0.05) {
        const T = 2 * Math.PI * Math.sqrt(s.l / G);
        s.t += dt;
        s.n = Math.floor(s.t / T);
        s.amp *= Math.exp(-dt / 400);
      }
      break;
    case 'cam-bien-nhiet': {
      const h = hostIf(w, items, slot, ['coc-thuy-tinh', 'be-on-nhiet']);
      s.T = relax(s.T, h >= 0 ? w.states[h].T : ROOM_C, 2);
      if (s.rec) {
        s.t += dt;
        s.max = Math.max(s.max, s.T);
        s.min = Math.min(s.min, s.T);
      }
      break;
    }
    case 'be-on-nhiet': {
      const target = s.on ? s.set : ROOM_C;
      const rate = target > s.T ? 0.08 : 0.02;
      s.T = s.T + Math.sign(target - s.T) * Math.min(Math.abs(target - s.T), rate * dt);
      break;
    }
    case 'noi-hap':
      if (s.run) {
        s.T = Math.min(121, s.T + 0.5 * dt);
        if (s.T >= 120.5) s.hold += dt;
        if (s.hold >= AUTOCLAVE_HOLD_S) {
          s.run = 0;
          s.done = 1;
          items.forEach((x, k) => {
            if (x === 'dia-petri' && d2(w, slot, k) <= 0.6) w.states[k].contam = 0;
          });
        }
      } else s.T = relax(s.T, ROOM_C, 300);
      break;
    case 'tram-rua-mat':
      if (s.run) s.t += dt;
      break;
    default:
  }
}

/* ------------------------------ Số đọc ------------------------------ */

function itemMass(w: SandboxWorld, items: string[], k: number): number {
  const s = w.states[k];
  const sol = (s?.vol ?? 0) + (s?.agcl ?? 0) * 0.143 + (s?.mno2 ?? 0) * 0.087;
  switch (items[k]) {
    case 'coc-thuy-tinh':
      return 105 + sol;
    case 'ong-dong':
      return 120 + (s?.vol ?? 0);
    case 'chen-su':
      return 45 + (s?.vol ?? 0) + (s?.salt ?? 0) / 1000;
    case 'binh-dinh-muc':
      return 75 + (s?.vol ?? 0);
    default:
      return 0;
  }
}
/** Tổng khối lượng (g) các dụng cụ đang đặt trên đĩa cân ở chỗ slot */
export function grossMass(w: SandboxWorld, items: string[], slot: number): number {
  return items.reduce((m, _, k) => ((w.links[k] ?? -1) === slot ? m + itemMass(w, items, k) : m), 0);
}
function phReading(w: SandboxWorld, items: string[], slot: number): number {
  const s = w.states[slot];
  const h = hostIf(w, items, slot, ['coc-thuy-tinh']);
  if (h < 0) return 7;
  let ph = mixPh(w.states[h]) + (s.cal ? 0 : 0.4);
  if (!s.rinsed) ph = (ph + 7) / 2 + 0.3;
  return Math.max(0, Math.min(14, ph));
}
/** Cách đọc thước kẹp: vạch thước chính + vạch du xích trùng */
export function caliperText(mm: number): string {
  const main = Math.floor(mm + 1e-6);
  const k = Math.round((mm - main) / 0.05);
  return `vạch 0 du xích nằm sau vạch ${main} mm, vạch thứ ${k} của du xích trùng vạch thước chính → ${main} + ${k} × 0,05 = ${fmt(mm)} mm`;
}
/** Điện trở tải (Ω) — bóng đèn nóng lên thì điện trở tăng */
export function circuitR(s: SbState): number {
  return s.R === 0 ? 4 + 8 * Math.sqrt(Math.max(0, s.U) / 6) : s.R;
}
export function circuitI(s: SbState): number {
  return s.k ? s.U / circuitR(s) : 0;
}
/** Góc khúc xạ ra không khí (độ) hoặc null nếu phản xạ toàn phần */
export function refractAngle(iDeg: number): number | null {
  const x = GLASS_N * Math.sin((iDeg * Math.PI) / 180);
  return x > 1 ? null : (Math.asin(x) * 180) / Math.PI;
}
/** Góc lệch hiện tại của con lắc (độ) */
export function pendulumAngle(s: SbState): number {
  if (!(s.amp > 0.05)) return 0;
  return s.amp * Math.cos((2 * Math.PI * s.t) / (2 * Math.PI * Math.sqrt(s.l / G)));
}

export function proReadouts(w: SandboxWorld, items: string[], slot: number): SbReadout[] | null {
  const id = items[slot];
  const s = w.states[slot];
  if (!PRO_IDS.includes(id) || !s) return null;
  switch (id) {
    case 'ong-dong':
      return [{ label: 'Nước trong ống', value: s.vol > 0 ? `${fmt(s.vol, 0)} mL (đọc ở đáy mặt khum)` : 'rỗng' }];
    case 'binh-dinh-muc': {
      const level = s.vol <= 0 ? 'rỗng' : Math.abs(s.vol - 100) < 0.25 ? 'ĐÚNG vạch 100,0 mL' : s.vol > 100 ? `QUÁ vạch ${fmt(s.vol - 100, 1)} mL — pha lại` : `dưới vạch ${fmt(100 - s.vol, 1)} mL`;
      return [
        { label: 'Mặt khum', value: level },
        { label: 'Trộn đều', value: s.mixed ? 'đã lắc đều' : 'chưa lắc' }
      ];
    }
    case 'can-dien-tu': {
      if (!s.on) return [{ label: 'Màn hình', value: 'tắt' }];
      const g = grossMass(w, items, slot);
      return [
        { label: 'Số chỉ', value: g > 2000 ? 'Err — quá tải 2000 g' : `${fmt(g - s.tare)} g` },
        { label: 'Trên đĩa cân', value: g > 0 ? `${items.filter((_, k) => (w.links[k] ?? -1) === slot).length} dụng cụ` : 'trống — kéo cốc / chén / ống đong lên đĩa' }
      ];
    }
    case 'bep-khuay-tu':
      return [
        { label: 'Công suất', value: `${HOTPLATE_W[s.heat] ?? 0} W` },
        { label: 'Mặt bếp', value: `${fmt(s.plate, 0)} °C${s.plate > 50 ? ' — NÓNG' : ''}` },
        { label: 'Khuấy từ', value: s.stir ? 'đang quay' : 'dừng' }
      ];
    case 'may-do-ph': {
      const h = hostIf(w, items, slot, ['coc-thuy-tinh']);
      return [
        { label: 'pH', value: h >= 0 ? fmt(phReading(w, items, slot), 2) : '— (chưa nhúng vào cốc)' },
        { label: 'Hiệu chuẩn', value: s.cal ? 'đã hiệu chuẩn' : 'chưa — số đo lệch' },
        { label: 'Điện cực', value: s.rinsed ? 'sạch' : 'chưa tráng sau khi đổi cốc' }
      ];
    }
    case 'dua-thuy-tinh':
      return [{ label: 'Vị trí', value: hostIf(w, items, slot, ['coc-thuy-tinh']) >= 0 ? 'trong cốc' : 'trên bàn' }];
    case 'pheu-loc':
      return [
        { label: 'Giấy lọc', value: s.paper ? (s.residue > 0.01 ? `có ${fmt(s.residue, 2)} mmol kết tủa đọng lại` : 'sạch') : 'chưa có' },
        { label: 'Số lần lọc', value: `${s.filtered}` }
      ];
    case 'gia-sat':
      return [{ label: 'Kẹp', value: s.clamp ? 'đã vặn chặt' : 'đang lỏng' }];
    case 'binh-tia':
      return [{ label: 'Nước cất còn', value: `${fmt(s.left, 0)} mL` }];
    case 'chen-su':
      return [
        { label: 'Dung dịch', value: s.vol > 0.01 ? `${fmt(s.vol, 1)} mL` : 'đã cạn' },
        { label: 'Nhiệt độ chén', value: `${fmt(s.T, 0)} °C` },
        { label: 'Muối thu được', value: s.vol <= 0.01 && s.salt > 0 ? `${fmt(s.salt, 1)} mg tinh thể NaCl` : s.salt > 0 ? `${fmt(s.salt, 1)} mg (còn tan trong nước)` : '—' }
      ];
    case 'tu-hut':
      return [{ label: 'Quạt hút', value: s.fan ? 'đang chạy (tốc độ gió ≈ 0,5 m/s)' : 'tắt' }];
    case 'bang-mach-dien': {
      const I = circuitI(s);
      return [
        { label: 'Vôn kế', value: `${fmt(s.k ? s.U : 0, 1)} V` },
        { label: 'Ampe kế', value: I > 3 ? 'Vượt thang 3 A!' : `${fmt(I, 3)} A` },
        { label: 'Điện trở tải', value: `${fmt(circuitR(s), 1)} Ω${s.R === 0 ? ' (bóng đèn, thay đổi theo nhiệt độ)' : ''}` },
        { label: 'Công suất', value: `${fmt(s.U * I, 2)} W` }
      ];
    }
    case 'con-lac-don': {
      const out: SbReadout[] = [
        { label: 'Chiều dài dây', value: `${fmt(s.l, 2)} m` },
        { label: 'Biên độ', value: s.amp > 0.05 ? `${fmt(s.amp, 1)}°` : 'đứng yên' },
        { label: 'Số dao động đã qua', value: `${s.n}` }
      ];
      if (s.n >= 10) out.push({ label: 'Chu kì đo được', value: `${fmt(s.t / Math.max(1, s.n), 3)} s (so sánh 2π√(l/g))` });
      return out;
    }
    case 'thuoc-kep': {
      const o = CALIPER_OBJECTS[s.obj] ?? CALIPER_OBJECTS[0];
      return [
        { label: 'Vật', value: o.name },
        { label: 'Số đọc', value: s.open ? caliperText(o.mm) : 'chưa kẹp vật' }
      ];
    }
    case 'bo-quang-hoc': {
      const r = refractAngle(s.i);
      return [
        { label: 'Góc tới i', value: `${fmt(s.i, 0)}°` },
        { label: 'Tia ló', value: !s.on ? 'laser đang tắt' : r === null ? 'PHẢN XẠ TOÀN PHẦN (i > 41,8°)' : `khúc xạ ra không khí, r = ${fmt(r, 1)}°` },
        { label: 'Chiết suất thủy tinh', value: 'n = 1,5 → góc giới hạn 41,8°' }
      ];
    }
    case 'cam-bien-nhiet': {
      const rate = s.t > 1 ? ((s.T - s.T0) / s.t) * 60 : 0;
      return [
        { label: 'Nhiệt độ', value: `${fmt(s.T, 2)} °C` },
        { label: 'Cao nhất / thấp nhất', value: s.rec || s.t > 0 ? `${fmt(s.max, 1)} / ${fmt(s.min, 1)} °C` : 'bật ghi để theo dõi' },
        { label: 'Tốc độ đổi nhiệt', value: s.t > 1 ? `${fmt(rate, 2)} °C/phút trong ${fmt(s.t, 0)} s` : '—' }
      ];
    }
    case 'be-on-nhiet': {
      const tube = items.findIndex((x, k) => x === 'ong-nghiem' && (w.links[k] ?? -1) === slot);
      const out: SbReadout[] = [
        { label: 'Nhiệt độ nước', value: `${fmt(s.T, 1)} °C (đặt ${fmt(s.set, 0)} °C)` }
      ];
      if (tube >= 0) {
        const f = tubeEnzymeFactor(w, items, tube);
        out.push({ label: 'Amylase trong ống nghiệm', value: f === 0 ? 'đã biến tính (> 60 °C)' : `hoạt động ×${fmt(f, 2)} so với 25 °C` });
      }
      return out;
    }
    case 'kinh-lup':
      return [{ label: 'Độ bội giác', value: '×10 (G = 25 cm / f, f = 2,5 cm)' }];
    case 'noi-hap': {
      const p = Math.max(0, ((s.T - 100) / 21) * 1.05);
      return [
        { label: 'Nhiệt độ', value: `${fmt(s.T, 0)} °C` },
        { label: 'Áp suất dư', value: `${fmt(p, 2)} atm` },
        { label: 'Trạng thái', value: s.run ? (s.T >= 120.5 ? `giữ nhiệt ${fmt(s.hold / 60, 1)}/15 phút` : 'đang gia nhiệt') : s.done ? 'xong — đồ đã vô trùng' : 'chờ' }
      ];
    }
    case 'binh-chua-chay':
      return [
        { label: 'Lượng khí CO₂', value: `${s.charge}%` },
        { label: 'Chốt an toàn', value: s.pin ? 'còn chốt' : 'đã rút' }
      ];
    case 'tram-rua-mat':
      return [{ label: 'Thời gian rửa', value: s.run || s.t > 0 ? `${fmt(s.t / 60, 1)} / 15 phút` : 'vòi tắt' }];
    case 'hop-so-cuu':
      return [{ label: 'Trong tủ', value: 'băng gạc, nước muối 0,9%, thuốc mỡ bỏng, găng y tế, kéo, nhíp' }];
    case 'thung-thai':
      return [{ label: 'Đã thu gom', value: `${fmt(s.vol, 0)} mL chất thải` }];
    default:
      return [];
  }
}

/* ------------------------------ Cảnh báo ------------------------------ */

export function proAlerts(w: SandboxWorld, items: string[], ppe: Record<PpeItem, boolean>): SbAlert[] {
  const out: SbAlert[] = [];
  items.forEach((id, i) => {
    const s = w.states[i];
    if (!s) return;
    const add = (level: SbAlert['level'], text: string): void => {
      out.push({ level, text, slot: i });
    };
    switch (id) {
      case 'chai-hcl':
        if (s.open && !inHood(w, items, i)) add('warn', 'Mở hydrochloric acid ngoài tủ hút — hơi acid gây kích ứng mũi họng. Đặt chai vào trong tủ hút.');
        break;
      case 'bep-khuay-tu':
        if (s.plate > 50 && items.some((x, k) => x === 'chai-ethanol' && w.states[k]?.open === 1 && d2(w, i, k) <= 0.6))
          add('danger', 'Chai cồn đang mở cạnh mặt bếp nóng — hơi cồn có thể bắt cháy. Đậy nắp, đưa chai ra xa!');
        if (s.heat > 0 && !items.some((_, k) => (w.links[k] ?? -1) === i)) add('info', 'Bếp đang bật mà không có cốc — tắt bếp khi không dùng.');
        break;
      case 'chen-su':
        if (s.vol > 0 && s.vol < 1.5 && hostHeatW(w, items, i) > 0)
          add('warn', 'Chén sắp cạn — tắt lửa, để nhiệt dư làm khô nốt, tránh muối bắn ra.');
        else if (s.T > 150) add('warn', 'Chén sứ rất nóng — dùng kẹp gắp, không đặt lên mặt bàn lạnh hay ướt.');
        break;
      case 'bang-mach-dien': {
        const I = circuitI(s);
        if (I > 3) add('danger', 'Dòng điện vượt thang đo 3 A của ampe kế — ngắt khóa K, giảm hiệu điện thế!');
        else if (s.R === 0 && s.k && s.U > 7) add('danger', 'Bóng đèn 6 V đang chịu quá hiệu điện thế định mức — có thể cháy dây tóc.');
        else if (s.R !== 0 && s.U * I > 5) add('warn', `Điện trở tỏa ${fmt(s.U * I, 1)} W, vượt công suất định mức 5 W — sẽ rất nóng.`);
        break;
      }
      case 'bo-quang-hoc':
        if (s.on && !ppe.goggles) add('warn', 'Laser đang bật — không nhìn thẳng vào tia; nên đeo kính bảo hộ.');
        break;
      case 'binh-dinh-muc':
        if (s.vol > 100.25) add('warn', 'Bình định mức đã quá vạch — dung dịch sai nồng độ, cần pha lại.');
        break;
      case 'gia-sat':
        if (!s.clamp && items.some((_, k) => (w.links[k] ?? -1) === i)) add('warn', 'Kẹp giá sắt đang lỏng — vặn chặt trước khi đặt dụng cụ lên.');
        break;
      case 'noi-hap':
        if (s.run) add('info', 'Nồi hấp đang chạy — không mở nắp cho tới khi kim áp về 0.');
        break;
      case 'tram-rua-mat':
        if (s.run && s.t < EYEWASH_S) add('info', `Đang rửa mắt: ${fmt(s.t / 60, 1)}/15 phút — rửa liên tục, không dụi mắt.`);
        break;
      case 'may-do-ph':
        if (!s.rinsed) add('info', 'Tráng điện cực pH bằng nước cất (bình tia) trước khi đo cốc khác.');
        break;
      default:
    }
  });
  const fire = items.some((x, k) => x === 'den-con' && w.states[k]?.on === 1);
  if (fire && !items.includes('binh-chua-chay') && items.includes('chai-ethanol'))
    out.push({ level: 'info', text: 'Có lửa và cồn trên bàn — nên để sẵn bình chữa cháy CO₂ (ngăn Bảo hộ & an toàn).', slot: -1 });
  return out;
}
