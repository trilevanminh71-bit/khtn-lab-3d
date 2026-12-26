/**
 * engines/sandboxMixing.ts — TRỘN CHẤT & PHẢN ỨNG trong cốc thủy tinh ở chế độ "Tự do thí nghiệm" (hàm thuần, test được).
 * Đầu vào : trạng thái cốc (thể tích tổng `vol` mL, nhiệt độ `T` °C, thể tích từng dung dịch đã cho vào `x_<chất>` mL),
 *           thao tác: thêm dung dịch từ chai đang mở, rót từ cốc này sang cốc khác, thời gian trôi.
 * Đầu ra  : trạng thái mới (chất bị tiêu thụ, kết tủa MnO₂, thể tích khí O₂, thời gian sủi bọt), màu dung dịch nhìn thấy,
 *           các phản ứng đã quan sát được (kèm phương trình) và lời nhắc an toàn.
 * Ý nghĩa hóa học / sinh học (nồng độ như trong phòng thí nghiệm phổ thông):
 *  - KMnO₄ 0,02 M + H₂O₂ 3% (0,88 M) có H₂SO₄: 2MnO₄⁻ + 5H₂O₂ + 6H⁺ → 2Mn²⁺ + 5O₂↑ + 8H₂O → MẤT MÀU TÍM, sủi bọt O₂.
 *  - KMnO₄ + H₂O₂ khi KHÔNG đủ acid: 2MnO₄⁻ + 3H₂O₂ → 2MnO₂↓ + 3O₂↑ + 2OH⁻ + 2H₂O → kết tủa NÂU ĐEN, sủi bọt.
 *  - H⁺ có thể lấy từ HCl, nhưng KHÔNG nên acid hóa KMnO₄ bằng HCl: Cl⁻ có thể bị oxi hóa thành khí Cl₂ độc và làm sai lượng
 *    KMnO₄ → dùng H₂SO₄ loãng. Ứng dụng chỉ nhắc, không mô phỏng việc tạo Cl₂.
 *  - KMnO₄ + ethanol: ethanol bị oxi hóa CHẬM (vài phút); môi trường acid → mất màu, trung tính → vẩn nâu MnO₂.
 *  - Hồ tinh bột + iodine → phức XANH TÍM; đun nóng > 70 °C màu nhạt đi, để nguội màu trở lại (thuận nghịch).
 *  - Pha loãng KMnO₄ bằng nước: màu tím nhạt dần (không phải phản ứng).
 *  - Trung hòa: H⁺ + OH⁻ → H₂O (tỏa nhiệt ≈ 57 kJ/mol); pH ≈ −lg[H⁺] dư hoặc 14 + lg[OH⁻] dư.
 *  - Phenolphthalein: không màu trong acid/trung tính, HỒNG khi pH > 8,3 (dư NaOH).
 *  - AgNO₃ + NaCl (hoặc HCl) → AgCl↓ TRẮNG; lọc qua giấy lọc thì kết tủa ở lại trên giấy, nước lọc trong.
 *  - Khuấy bằng đũa thủy tinh: phản ứng chậm (KMnO₄ + cồn) nhanh hơn khoảng 3 lần.
 *  - CuSO₄ 0,1 M màu xanh lam; + NaOH → Cu(OH)₂↓ XANH LAM (sau khi đã trung hòa hết acid).
 *  - BaCl₂ 0,1 M + ion sulfate (H₂SO₄, CuSO₄) → BaSO₄↓ TRẮNG, không tan trong acid. Ion SO₄²⁻ theo dõi riêng (`so4`, mmol)
 *    vì trung hòa hay tạo kết tủa Cu(OH)₂ không làm mất sulfate.
 *  - H⁺, Cl⁻, Ba²⁺ cũng được bảo toàn: `x_hcl`, `x_nacl`, `x_bacl2` là phần còn nguyên cặp ion; phần đã mất ion đi kèm giữ ở
 *    `hno3` (H⁺ còn lại khi Cl⁻ của HCl đã thành AgCl), `cl` (Cl⁻ còn lại khi H⁺ đã phản ứng hoặc Ba²⁺ đã kết tủa),
 *    `ba` (Ba²⁺ còn lại khi Cl⁻ đã kết tủa). Ví dụ HCl + AgNO₃ → AgCl↓ + HNO₃: dung dịch vẫn có tính acid.
 *  - Na₂S₂O₃ 0,1 M + acid: S₂O₃²⁻ + 2H⁺ → S↓ + SO₂ + H₂O — CHẬM, dung dịch đục vàng dần (bài tốc độ phản ứng):
 *    nồng độ thiosulfate / acid lớn hơn hoặc nhiệt độ cao hơn → đục nhanh hơn (≈ gấp đôi mỗi 10 °C).
 *  - Na₂S₂O₃ + iodine (0,1% ≈ 0,004 M I₂): 2S₂O₃²⁻ + I₂ → S₄O₆²⁻ + 2I⁻ — NHANH, mất màu vàng nâu / xanh tím; dư iodine thì còn màu.
 *  - Quy tắc an toàn: rót acid vào nước, KHÔNG rót nước vào acid; không đun dung dịch chứa cồn trên lửa trần.
 * Chế độ tự do chỉ để khám phá: không tạo số liệu đo, không ảnh hưởng bài nộp chính thức.
 */
import type { SbState } from './sandboxSim';

/** Các dung dịch cho được vào cốc */
export const MIX_SPECIES = ['kmno4', 'h2so4', 'h2o2', 'ethanol', 'iodine', 'starch', 'naoh', 'hcl', 'phenol', 'nacl', 'agno3', 'cuso4', 'bacl2', 'thio'] as const;
/** Kết tủa (mmol) — bị giữ lại khi lọc */
export const PRECIPITATES = ['mno2', 'agcl', 'cuoh2', 'baso4', 'sulfur'] as const;
/** Ion tan theo dõi riêng (mmol) — chia theo tỉ lệ khi rót, không bị giữ lại khi lọc */
const IONS = ['so4', 'hno3', 'cl', 'ba'] as const;
export type MixSpecies = (typeof MIX_SPECIES)[number];

/** Chai trong tủ dụng cụ → dung dịch trong cốc */
export const BOTTLE_SPECIES: Record<string, MixSpecies> = {
  'chai-kmno4': 'kmno4',
  'chai-h2so4': 'h2so4',
  'chai-h2o2': 'h2o2',
  'chai-ethanol': 'ethanol',
  'chai-iodine': 'iodine',
  'chai-tinh-bot': 'starch',
  'chai-naoh': 'naoh',
  'chai-hcl': 'hcl',
  'chai-phenol': 'phenol',
  'chai-nacl': 'nacl',
  'chai-agno3': 'agno3',
  'chai-cuso4': 'cuso4',
  'chai-bacl2': 'bacl2',
  'chai-thio': 'thio'
};

export const SPECIES_NAME: Record<MixSpecies, string> = {
  kmno4: 'potassium permanganate 0,02 M',
  h2so4: 'sulfuric acid 1 M',
  h2o2: 'hydrogen peroxide 3%',
  ethanol: 'cồn 96°',
  iodine: 'dung dịch iodine',
  starch: 'hồ tinh bột 1%',
  naoh: 'sodium hydroxide 0,1 M',
  hcl: 'hydrochloric acid 0,1 M',
  phenol: 'phenolphthalein',
  nacl: 'sodium chloride 0,1 M',
  agno3: 'silver nitrate 0,1 M',
  cuso4: 'copper(II) sulfate 0,1 M',
  bacl2: 'barium chloride 0,1 M',
  thio: 'sodium thiosulfate 0,1 M'
};

/** Phản ứng / hiện tượng quan sát được (bit trong `rx`) */
export interface MixReaction {
  bit: number;
  title: string;
  equation: string;
  observe: string;
}
export const MIX_REACTIONS: MixReaction[] = [
  { bit: 1, title: 'KMnO₄ oxi hóa H₂O₂ trong môi trường acid', equation: '2MnO₄⁻ + 5H₂O₂ + 6H⁺ → 2Mn²⁺ + 5O₂↑ + 8H₂O', observe: 'Màu tím mất dần, sủi bọt khí O₂.' },
  { bit: 2, title: 'KMnO₄ + H₂O₂ khi thiếu acid', equation: '2KMnO₄ + 3H₂O₂ → 2MnO₂↓ + 2KOH + 3O₂↑ + 2H₂O', observe: 'Kết tủa nâu đen MnO₂, sủi bọt khí.' },
  { bit: 4, title: 'KMnO₄ oxi hóa ethanol (chậm)', equation: 'CH₃CH₂OH + [O] → CH₃CHO + H₂O (KMnO₄ bị khử)', observe: 'Màu tím nhạt dần sau vài phút; không có acid thì có vẩn nâu MnO₂.' },
  { bit: 8, title: 'Tinh bột gặp iodine', equation: 'Tinh bột + I₂ → phức chất xanh tím', observe: 'Dung dịch chuyển xanh tím; đun nóng màu nhạt, để nguội màu trở lại.' },
  { bit: 16, title: 'Pha loãng potassium permanganate', equation: 'Không có phản ứng — nồng độ giảm', observe: 'Màu tím nhạt hơn khi thêm nước.' },
  { bit: 32, title: 'Pha loãng acid đúng cách', equation: 'H₂SO₄ + H₂O → dung dịch loãng hơn (tỏa nhiệt nhẹ)', observe: 'Rót acid vào nước: nóng lên rất ít, an toàn.' },
  { bit: 64, title: 'Phản ứng trung hòa acid – base', equation: 'HCl + NaOH → NaCl + H₂O  (H₂SO₄ + 2NaOH → Na₂SO₄ + 2H₂O)', observe: 'Dung dịch ấm lên nhẹ; pH tiến về 7 khi đủ lượng.' },
  { bit: 128, title: 'Phenolphthalein trong môi trường base', equation: 'pH > 8,3: phenolphthalein chuyển màu hồng', observe: 'Dư NaOH → hồng; thêm acid tới trung hòa → mất màu.' },
  { bit: 256, title: 'Nhận biết ion chloride bằng silver nitrate', equation: 'AgNO₃ + NaCl → AgCl↓ + NaNO₃', observe: 'Kết tủa trắng AgCl; lọc thì kết tủa ở lại trên giấy lọc.' },
  { bit: 512, title: 'Copper(II) sulfate gặp base', equation: 'CuSO₄ + 2NaOH → Cu(OH)₂↓ + Na₂SO₄', observe: 'Kết tủa xanh lam Cu(OH)₂ (chỉ xuất hiện khi acid đã bị trung hòa hết).' },
  { bit: 1024, title: 'Nhận biết ion sulfate bằng barium chloride', equation: 'BaCl₂ + H₂SO₄ → BaSO₄↓ + 2HCl  (BaCl₂ + CuSO₄ → BaSO₄↓ + CuCl₂)', observe: 'Kết tủa trắng BaSO₄, không tan trong acid.' },
  { bit: 2048, title: 'Sodium thiosulfate trong môi trường acid (chậm)', equation: 'Na₂S₂O₃ + 2HCl → 2NaCl + S↓ + SO₂↑ + H₂O', observe: 'Dung dịch đục vàng dần do sulfur; đậm đặc hơn hoặc nóng hơn thì đục nhanh hơn.' },
  { bit: 4096, title: 'Sodium thiosulfate khử iodine', equation: '2Na₂S₂O₃ + I₂ → Na₂S₄O₆ + 2NaI', observe: 'Màu của iodine (vàng nâu, hoặc xanh tím khi có hồ tinh bột) mất đi khi đủ thiosulfate.' }
];

const KMNO4_M = 0.02;
const H2O2_M = 0.88;
const ACID_M = 1;
/** Cồn 96° ≈ 16,4 mol/L ethanol */
const ETHANOL_M = 16.4;
/** Dung dịch iodine 0,1% (1 g/L ÷ 254 g/mol ≈ 0,004 mol/L) */
const IODINE_M = 0.004;
/** Nồng độ NaOH, HCl, NaCl, AgNO₃ (mol/L) */
const DILUTE_M = 0.1;
/** mL khí O₂ (25 °C, 24,79 L/mol) ứng với 1 mol */
const ML_PER_MOL = 24790;

const key = (sp: MixSpecies): string => `x_${sp}`;
export const amount = (s: SbState, sp: MixSpecies): number => s[key(sp)] ?? 0;
const setAmt = (s: SbState, sp: MixSpecies, v: number): void => {
  s[key(sp)] = Math.max(0, v < 1e-6 ? 0 : v);
};

/** Trạng thái hóa chất ban đầu của cốc (chỉ có nước) */
export function initMix(): SbState {
  const s: SbState = { mno2: 0, agcl: 0, cuoh2: 0, baso4: 0, sulfur: 0, so4: 0, hno3: 0, cl: 0, ba: 0, o2: 0, fizz: 0, rx: 0, stir: 0 };
  for (const sp of MIX_SPECIES) s[key(sp)] = 0;
  return s;
}

/** Thể tích nước trong cốc (mL) = tổng − các dung dịch đã cho */
export function waterMl(s: SbState): number {
  return Math.max(0, s.vol - MIX_SPECIES.reduce((n, sp) => n + amount(s, sp), 0));
}

/** Còn đủ iodine và tinh bột để thấy màu xanh tím */
const hasStarchIodine = (s: SbState): boolean => amount(s, 'iodine') > 0.05 && amount(s, 'starch') > 0.5;

/** Tổng số mol H⁺ của acid mạnh còn trong cốc (H₂SO₄ cho 2 H⁺, HCl, HNO₃ sinh ra khi tạo AgCl) */
function acidMol(s: SbState): number {
  return (amount(s, 'h2so4') * ACID_M * 2 + amount(s, 'hcl') * DILUTE_M + (s.hno3 ?? 0)) * 1e-3;
}

/** Tiêu thụ `mol` H⁺: HNO₃ trước, rồi HCl (Cl⁻ ở lại dung dịch), cuối cùng H₂SO₄ (SO₄²⁻ theo dõi ở `so4`) */
function consumeAcid(s: SbState, mol: number): void {
  let need = mol * 1e3; // mmol
  const fromNitric = Math.min(need, s.hno3 ?? 0);
  s.hno3 = (s.hno3 ?? 0) - fromNitric;
  need -= fromNitric;
  const fromHcl = Math.min(need, amount(s, 'hcl') * DILUTE_M);
  setAmt(s, 'hcl', amount(s, 'hcl') - fromHcl / DILUTE_M);
  s.cl = (s.cl ?? 0) + fromHcl;
  need -= fromHcl;
  if (need > 0) setAmt(s, 'h2so4', amount(s, 'h2so4') - need / (2 * ACID_M));
}

/**
 * Phản ứng nhanh xảy ra ngay khi trộn: trung hòa, KMnO₄ + H₂O₂, tạo kết tủa, thiosulfate + iodine. Trả về các bit phản ứng mới xảy ra.
 * Thay đổi trực tiếp `s` (đã được sao chép bởi nơi gọi).
 */
export function reactNow(s: SbState): number {
  let fired = 0;
  // Trung hòa trước tiên (H⁺ + OH⁻ nhanh nhất) — chỉ acid còn dư mới làm môi trường cho KMnO₄
  const oh = amount(s, 'naoh') * DILUTE_M * 1e-3;
  const n = Math.min(oh, acidMol(s));
  if (n > 1e-9) {
    consumeAcid(s, n);
    setAmt(s, 'naoh', amount(s, 'naoh') - (n / DILUTE_M) * 1e3);
    s.T += (n * 57000) / (Math.max(1, s.vol) * 4.18);
    fired |= 64;
  }
  const kMol = amount(s, 'kmno4') * KMNO4_M * 1e-3;
  const pMol = amount(s, 'h2o2') * H2O2_M * 1e-3;
  if (kMol > 1e-9 && pMol > 1e-9) {
    const hMol = acidMol(s);
    // Môi trường acid: cần 3 mol H⁺ cho 1 mol MnO₄⁻
    const acidK = Math.min(kMol, pMol / 2.5, hMol / 3);
    if (acidK > 1e-9) {
      setAmt(s, 'kmno4', amount(s, 'kmno4') - (acidK / KMNO4_M) * 1e3);
      setAmt(s, 'h2o2', amount(s, 'h2o2') - ((acidK * 2.5) / H2O2_M) * 1e3);
      consumeAcid(s, acidK * 3);
      s.o2 += acidK * 2.5 * ML_PER_MOL;
      s.fizz = Math.max(s.fizz, 8);
      fired |= 1;
    }
    const k2 = Math.min(amount(s, 'kmno4') * KMNO4_M * 1e-3, (amount(s, 'h2o2') * H2O2_M * 1e-3) / 1.5);
    if (k2 > 1e-9) {
      setAmt(s, 'kmno4', amount(s, 'kmno4') - (k2 / KMNO4_M) * 1e3);
      setAmt(s, 'h2o2', amount(s, 'h2o2') - ((k2 * 1.5) / H2O2_M) * 1e3);
      s.mno2 += k2 * 1e3; // mmol MnO₂
      s.o2 += k2 * 1.5 * ML_PER_MOL;
      s.fizz = Math.max(s.fizz, 6);
      fired |= 2;
    }
  }
  // Ion bạc gặp ion chloride → AgCl kết tủa trắng
  // Lấy Cl⁻ tự do trước, rồi NaCl, HCl (H⁺ ở lại thành HNO₃), BaCl₂ (Ba²⁺ ở lại dung dịch). Đơn vị mmol.
  const ag = amount(s, 'agno3') * DILUTE_M;
  const clTotal = (s.cl ?? 0) + (amount(s, 'nacl') + amount(s, 'hcl') + 2 * amount(s, 'bacl2')) * DILUTE_M;
  const m = Math.min(ag, clTotal);
  if (m > 1e-6) {
    setAmt(s, 'agno3', amount(s, 'agno3') - m / DILUTE_M);
    let need = m;
    const fromFree = Math.min(need, s.cl ?? 0);
    s.cl = (s.cl ?? 0) - fromFree;
    need -= fromFree;
    const fromNacl = Math.min(need, amount(s, 'nacl') * DILUTE_M);
    setAmt(s, 'nacl', amount(s, 'nacl') - fromNacl / DILUTE_M);
    need -= fromNacl;
    const fromHcl = Math.min(need, amount(s, 'hcl') * DILUTE_M);
    setAmt(s, 'hcl', amount(s, 'hcl') - fromHcl / DILUTE_M);
    s.hno3 = (s.hno3 ?? 0) + fromHcl;
    need -= fromHcl;
    if (need > 1e-9) {
      setAmt(s, 'bacl2', amount(s, 'bacl2') - need / 2 / DILUTE_M);
      s.ba = (s.ba ?? 0) + need / 2;
    }
    s.agcl = (s.agcl ?? 0) + m;
    fired |= 256;
  }
  // Cu²⁺ + 2OH⁻ → Cu(OH)₂↓ (OH⁻ còn lại sau trung hòa)
  const cu = amount(s, 'cuso4') * DILUTE_M * 1e-3;
  const ohLeft = amount(s, 'naoh') * DILUTE_M * 1e-3;
  const c = Math.min(cu, ohLeft / 2);
  if (c > 1e-9) {
    setAmt(s, 'cuso4', amount(s, 'cuso4') - (c / DILUTE_M) * 1e3);
    setAmt(s, 'naoh', amount(s, 'naoh') - ((2 * c) / DILUTE_M) * 1e3);
    s.cuoh2 = (s.cuoh2 ?? 0) + c * 1e3;
    fired |= 512;
  }
  // Xét sau khi Cu²⁺ đã lấy OH⁻; cùng điều kiện với màu hồng ở mixLook
  if (amount(s, 'phenol') > 0.05 && mixPh(s) > 8.3) fired |= 128;
  // Ba²⁺ + SO₄²⁻ → BaSO₄↓
  const baFree = s.ba ?? 0; // mmol
  const b = Math.min(baFree + amount(s, 'bacl2') * DILUTE_M, s.so4 ?? 0);
  if (b > 1e-6) {
    const fromFree = Math.min(b, baFree);
    s.ba = baFree - fromFree;
    setAmt(s, 'bacl2', amount(s, 'bacl2') - (b - fromFree) / DILUTE_M);
    s.cl = (s.cl ?? 0) + 2 * (b - fromFree); // Cl⁻ của BaCl₂ ở lại dung dịch
    s.so4 = Math.max(0, (s.so4 ?? 0) - b);
    s.baso4 = (s.baso4 ?? 0) + b;
    fired |= 1024;
  }
  // 2S₂O₃²⁻ + I₂ → S₄O₆²⁻ + 2I⁻ (nhanh hơn nhiều so với thiosulfate + acid)
  const i2 = Math.min(amount(s, 'iodine') * IODINE_M, (amount(s, 'thio') * DILUTE_M) / 2); // mmol
  if (i2 > 1e-6) {
    setAmt(s, 'iodine', amount(s, 'iodine') - i2 / IODINE_M);
    setAmt(s, 'thio', amount(s, 'thio') - (2 * i2) / DILUTE_M);
    fired |= 4096;
  }
  if (hasStarchIodine(s)) fired |= 8;
  s.rx = (s.rx ?? 0) | fired;
  return fired;
}

/** pH gần đúng của dung dịch trong cốc (25 °C) */
export function mixPh(s: SbState): number {
  const L = Math.max(1e-3, s.vol / 1000);
  const h = acidMol(s);
  const oh = amount(s, 'naoh') * DILUTE_M * 1e-3;
  if (h > oh + 1e-9) return Math.max(0, -Math.log10((h - oh) / L));
  if (oh > h + 1e-9) return Math.min(14, 14 + Math.log10((oh - h) / L));
  return 7;
}

/** Phản ứng chậm theo thời gian dt (giây): KMnO₄ + ethanol; bọt khí lắng dần */
export function reactOverTime(s: SbState, dt: number): void {
  s.fizz = Math.max(0, (s.fizz ?? 0) - dt);
  const stirring = (s.stir ?? 0) > 0;
  s.stir = Math.max(0, (s.stir ?? 0) - dt);
  const k = amount(s, 'kmno4');
  if (k > 1e-4 && amount(s, 'ethanol') > 0.05) {
    // t½ ≈ 60 s ở 25 °C, nhanh gấp đôi mỗi 10 °C; khuấy đều nhanh hơn ~3 lần
    const rate = (Math.LN2 / 60) * Math.pow(2, (s.T - 25) / 10) * (stirring ? 3 : 1);
    // Có acid: 2MnO₄⁻ + 5C₂H₅OH + 6H⁺ → 2Mn²⁺ + 5CH₃CHO + 8H₂O; hết acid: 2MnO₄⁻ + 3C₂H₅OH → 2MnO₂↓ + 3CH₃CHO + …
    const want = k * (1 - Math.exp(-rate * dt)) * KMNO4_M * 1e-3; // mol MnO₄⁻
    const ethMol = amount(s, 'ethanol') * ETHANOL_M * 1e-3;
    const toMn = Math.min(want, acidMol(s) / 3, ethMol / 2.5);
    const toMnO2 = Math.max(0, Math.min(want - toMn, (ethMol - 2.5 * toMn) / 1.5)); // chặn sai số làm tròn âm
    consumeAcid(s, 3 * toMn);
    setAmt(s, 'kmno4', k - ((toMn + toMnO2) / KMNO4_M) * 1e3);
    setAmt(s, 'ethanol', amount(s, 'ethanol') - ((2.5 * toMn + 1.5 * toMnO2) / ETHANOL_M) * 1e3);
    s.mno2 = (s.mno2 ?? 0) + toMnO2 * 1e3; // mmol
    s.rx = (s.rx ?? 0) | 4;
  }
  const th = amount(s, 'thio');
  const hFree = acidMol(s) - amount(s, 'naoh') * DILUTE_M * 1e-3;
  if (th > 1e-4 && hFree > 1e-7) {
    // Tốc độ ∝ [S₂O₃²⁻]·[H⁺] (bậc 1 theo mỗi chất, [H⁺] bão hòa ở 0,1 M); gấp đôi mỗi 10 °C
    const L = Math.max(1e-3, s.vol / 1000);
    const hM = Math.min(0.1, hFree / L);
    const rate = 0.08 * (hM / 0.1) * Math.pow(2, (s.T - 25) / 10) * (stirring ? 1.5 : 1);
    const d = Math.min(th, th * (1 - Math.exp(-rate * dt)), (hFree / 2 / (DILUTE_M * 1e-3)));
    setAmt(s, 'thio', th - d);
    consumeAcid(s, 2 * d * DILUTE_M * 1e-3); // 2 mol H⁺ cho 1 mol S₂O₃²⁻
    s.sulfur = (s.sulfur ?? 0) + d * DILUTE_M; // mmol
    s.rx = (s.rx ?? 0) | 2048;
  }
}

/** Lời nhắc khi dùng HCl làm môi trường acid cho KMnO₄ */
export const HCL_KMNO4_NOTE =
  'Không nên dùng hydrochloric acid để acid hóa KMnO₄: ion Cl⁻ có thể bị oxi hóa thành khí Cl₂ độc — hãy dùng sulfuric acid loãng.';
/** KMnO₄ và HCl (phần còn dư sau khi trung hòa NaOH, cùng nồng độ 0,1 M) đang cùng có mặt trong cốc */
export const hclWithKmno4 = (s: SbState): boolean => amount(s, 'kmno4') > 0.01 && amount(s, 'hcl') - amount(s, 'naoh') > 0.01;

/** Lời mô tả khi thiosulfate vừa khử iodine */
const thioIodineText = (s: SbState): string =>
  amount(s, 'iodine') > 1e-4 ? 'Màu iodine nhạt bớt: thiosulfate mới khử được một phần iodine.' : 'Màu của iodine biến mất: thiosulfate đã khử hết iodine.';

export interface MixResult {
  state: SbState;
  ok: boolean;
  message: string;
}

/** Thêm `ml` dung dịch `sp` vào cốc (từ chai đang mở) */
export function addToBeaker(beaker: SbState, sp: MixSpecies, ml: number, capacity: number): MixResult {
  const s = { ...beaker };
  if (s.vol + ml > capacity) return { state: beaker, ok: false, message: 'Cốc sắp đầy — đổ bớt hoặc dùng cốc khác.' };
  const acidRich = amount(s, 'h2so4') > 0 && amount(s, 'h2so4') >= waterMl(s);
  const before = amount(s, 'kmno4');
  s.vol += ml;
  setAmt(s, sp, amount(s, sp) + ml);
  if (sp === 'h2so4') s.so4 = (s.so4 ?? 0) + ml * ACID_M;
  if (sp === 'cuso4') s.so4 = (s.so4 ?? 0) + ml * DILUTE_M;
  if (sp === 'h2so4' && waterMl(s) > ml) {
    s.rx = (s.rx ?? 0) | 32;
    s.T += 0.4 * (ml / s.vol) * 10;
  }
  const hclNote = hclWithKmno4(s); // xét trước khi phản ứng dùng hết KMnO₄ hoặc HCl
  const fired = reactNow(s);
  const parts: string[] = [`Đã rót ${ml} mL ${SPECIES_NAME[sp]} vào cốc.`];
  if (sp === 'h2so4' && acidRich && waterMl(s) < ml) parts.push('Nên rót acid vào nước đã có sẵn trong cốc.');
  if (fired & 1) parts.push('Màu tím biến mất, sủi bọt khí O₂ — KMnO₄ đã oxi hóa H₂O₂ trong môi trường acid.');
  if (fired & 2) parts.push('Xuất hiện kết tủa nâu đen MnO₂ và bọt khí — thiếu acid nên Mn chỉ bị khử tới MnO₂.');
  if (fired & 8 && !hasStarchIodine(beaker)) parts.push('Dung dịch chuyển xanh tím: tinh bột gặp iodine.');
  if (fired & 64) parts.push(`Trung hòa acid – base: dung dịch ấm lên nhẹ, pH ≈ ${mixPh(s).toFixed(1).replace('.', ',')}.`);
  if (fired & 128) parts.push('Phenolphthalein chuyển HỒNG: dung dịch có tính base (dư NaOH).');
  if (fired & 256) parts.push('Xuất hiện kết tủa TRẮNG AgCl: có ion chloride trong cốc.');
  if (fired & 512) parts.push('Xuất hiện kết tủa XANH LAM Cu(OH)₂.');
  if (fired & 1024) parts.push('Xuất hiện kết tủa TRẮNG BaSO₄: có ion sulfate trong cốc.');
  if (fired & 4096) parts.push(thioIodineText(s));
  if (['thio', 'hcl', 'h2so4'].includes(sp) && amount(s, 'thio') > 0.05 && mixPh(s) < 7)
    parts.push('Thiosulfate gặp acid: dung dịch sẽ đục vàng dần do sulfur — bật chạy thời gian và bấm giờ.');
  if (hclNote) parts.push(HCL_KMNO4_NOTE);
  if (sp === 'ethanol' && before > 0) parts.push('KMnO₄ sẽ oxi hóa cồn chậm — quan sát màu trong vài phút (bật chạy thời gian).');
  return { state: s, ok: true, message: parts.join(' ') };
}

/** Rót thêm nước vào cốc — cảnh báo nếu trong cốc chủ yếu là acid (rót nước vào acid là sai quy tắc) */
export function addWater(beaker: SbState, ml: number): { state: SbState; warning: string } {
  const s = { ...beaker };
  const acidRich = amount(s, 'h2so4') > 0 && amount(s, 'h2so4') >= waterMl(s);
  const hadPurple = amount(s, 'kmno4') > 0;
  s.vol += ml;
  if (hadPurple) s.rx = (s.rx ?? 0) | 16;
  return {
    state: s,
    warning: acidRich ? 'Sai quy tắc: rót NƯỚC VÀO ACID có thể làm acid sôi bắn ra. Luôn rót acid vào nước!' : ''
  };
}

/** Lấy bớt `ml` khỏi cốc — các chất giảm theo cùng tỉ lệ (dung dịch đã trộn đều) */
export function takeFrom(beaker: SbState, ml: number): { left: SbState; part: SbState } {
  const s = { ...beaker };
  const f = s.vol > 0 ? Math.min(1, ml / s.vol) : 0;
  const part: SbState = { ...initMix(), vol: s.vol * f, T: s.T };
  for (const sp of MIX_SPECIES) {
    part[key(sp)] = amount(s, sp) * f;
    setAmt(s, sp, amount(s, sp) * (1 - f));
  }
  for (const k of [...PRECIPITATES, ...IONS]) {
    part[k] = (s[k] ?? 0) * f;
    s[k] = (s[k] ?? 0) * (1 - f);
  }
  s.vol -= part.vol;
  return { left: s, part };
}

/** Rót `ml` từ cốc A sang cốc B: trộn chất, nhiệt độ trung bình theo khối lượng, phản ứng ngay nếu có */
export function pourBetween(
  a: SbState,
  b: SbState,
  ml: number,
  capacity: number,
  filter = false
): { a: SbState; b: SbState; ok: boolean; message: string; overflow: number; residue: number } {
  if (a.vol <= 0.5) return { a, b, ok: false, message: 'Cốc nguồn đang rỗng.', overflow: 0, residue: 0 };
  const { left, part } = takeFrom(a, Math.min(ml, a.vol));
  // Rót qua phễu có giấy lọc: kết tủa ở lại trên giấy, nước lọc trong đi xuống cốc
  let residue = 0;
  if (filter) {
    for (const k of PRECIPITATES) {
      residue += part[k] ?? 0;
      part[k] = 0;
    }
  }
  const t = { ...b };
  const total = t.vol + part.vol;
  t.T = total > 0 ? (t.T * t.vol + part.T * part.vol) / total : t.T;
  t.vol = total;
  for (const sp of MIX_SPECIES) setAmt(t, sp, amount(t, sp) + amount(part, sp));
  for (const k of [...PRECIPITATES, ...IONS]) t[k] = (t[k] ?? 0) + (part[k] ?? 0);
  const hclNote = hclWithKmno4(t);
  const fired = reactNow(t);
  let overflow = 0;
  if (t.vol > capacity) {
    overflow = t.vol - capacity;
    const cut = takeFrom(t, overflow).left;
    Object.assign(t, cut);
  }
  const parts = [filter ? `Đã lọc ${Math.round(part.vol)} mL qua giấy lọc.` : `Đã rót ${Math.round(part.vol)} mL sang cốc kia.`];
  if (residue > 1e-4) parts.push('Kết tủa được giữ lại trên giấy lọc, nước lọc trong.');
  if (overflow > 0) parts.push(`Tràn ${Math.round(overflow)} mL ra bàn!`);
  if (fired & 1) parts.push('Màu tím mất, sủi bọt O₂.');
  if (fired & 2) parts.push('Có kết tủa nâu đen MnO₂ và bọt khí.');
  if (fired & 8 && !hasStarchIodine(b)) parts.push('Xuất hiện màu xanh tím (tinh bột + iodine).');
  if (fired & 64) parts.push(`Trung hòa acid – base, pH ≈ ${mixPh(t).toFixed(1).replace('.', ',')}.`);
  if (fired & 128) parts.push('Phenolphthalein hóa hồng.');
  if (fired & 256) parts.push('Có kết tủa trắng AgCl.');
  if (fired & 512) parts.push('Có kết tủa xanh lam Cu(OH)₂.');
  if (fired & 1024) parts.push('Có kết tủa trắng BaSO₄.');
  if (fired & 4096) parts.push(thioIodineText(t));
  if (hclNote) parts.push(HCL_KMNO4_NOTE);
  return { a: left, b: t, ok: true, message: parts.join(' '), overflow, residue };
}

export interface MixLook {
  /** Màu dung dịch (hex) */
  color: string;
  /** Độ đục vì kết tủa 0..1 */
  turbid: number;
  /** Mô tả màu bằng lời */
  text: string;
}

function mixHex(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}
const toHex = (c: [number, number, number]): string =>
  '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');

/** Màu nhìn thấy của dung dịch trong cốc */
export function mixLook(s: SbState): MixLook {
  const vol = Math.max(1, s.vol);
  let c: [number, number, number] = [147, 197, 253]; // nước (xanh nhạt như hiện có)
  const words: string[] = [];
  const purple = Math.min(1, (amount(s, 'kmno4') / vol) * 12);
  const iod = Math.min(1, (amount(s, 'iodine') / vol) * 25);
  const complex = hasStarchIodine(s) ? Math.max(0, Math.min(1, (75 - s.T) / 10)) : 0;
  const turbid = Math.min(1, ((s.mno2 ?? 0) / vol) * 400);
  const white = Math.min(1, ((s.agcl ?? 0) / vol) * 300);
  const blue = Math.min(1, (amount(s, 'cuso4') / vol) * 4);
  const cuP = Math.min(1, ((s.cuoh2 ?? 0) / vol) * 300);
  const baP = Math.min(1, ((s.baso4 ?? 0) / vol) * 300);
  const sP = Math.min(1, ((s.sulfur ?? 0) / vol) * 250);
  const pink = amount(s, 'phenol') > 0.05 && mixPh(s) > 8.3 ? Math.min(1, (mixPh(s) - 8.3) / 2.5 + 0.35) : 0;
  if (purple > 0.02) {
    c = mixHex(c, [126, 34, 206], 0.35 + 0.65 * purple);
    words.push(purple > 0.4 ? 'tím đậm' : purple > 0.1 ? 'tím' : 'tím hồng nhạt');
  }
  if (blue > 0.02) {
    c = mixHex(c, [37, 99, 235], 0.3 + 0.5 * blue);
    words.push('xanh lam (ion Cu²⁺)');
  }
  if (complex > 0.05) {
    c = mixHex(c, [30, 27, 120], complex);
    words.push('xanh tím (tinh bột + iodine)');
  } else if (iod > 0.02) {
    c = mixHex(c, [180, 83, 9], 0.3 + 0.6 * iod);
    words.push('vàng nâu (iodine)');
  }
  if (pink > 0.02) {
    c = mixHex(c, [236, 72, 153], pink);
    words.push('hồng (phenolphthalein, môi trường base)');
  }
  if (white > 0.02) {
    c = mixHex(c, [241, 245, 249], 0.5 + 0.5 * white);
    words.push('đục trắng, có kết tủa AgCl');
  }
  if (cuP > 0.02) {
    c = mixHex(c, [56, 120, 220], 0.5 + 0.5 * cuP);
    words.push('kết tủa xanh lam Cu(OH)₂');
  }
  if (baP > 0.02) {
    c = mixHex(c, [248, 250, 252], 0.5 + 0.5 * baP);
    words.push('đục trắng, có kết tủa BaSO₄');
  }
  if (sP > 0.02) {
    c = mixHex(c, [250, 230, 140], 0.3 + 0.7 * sP);
    words.push(sP > 0.6 ? 'đục vàng đặc (sulfur) — không nhìn thấy dấu X' : 'vẩn đục vàng nhạt (sulfur)');
  }
  if (turbid > 0.02) {
    c = mixHex(c, [87, 54, 27], 0.3 + 0.7 * turbid);
    words.push('đục, có kết tủa nâu đen');
  }
  return { color: toHex(c), turbid: Math.max(turbid, white, cuP, baP, sP), text: words.length ? words.join(', ') : 'trong suốt, không màu' };
}

/** Có chất dễ cháy trong cốc (không được đun trên lửa trần) */
export function hasFlammable(s: SbState): boolean {
  return amount(s, 'ethanol') > 0.5;
}
