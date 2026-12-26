/**
 * engines/labMaterials.ts — Vật liệu PBR & kết cấu vẽ bằng canvas cho phòng thí nghiệm "nhìn như thật" (0 KB tải thêm).
 *
 * Đầu vào : màu, độ nhám, nội dung chữ in (vạch chia, nhãn chai) — tất cả sinh bằng code.
 * Đầu ra  : MeshPhysicalMaterial / MeshStandardMaterial và CanvasTexture dùng chung (kết cấu được lưu đệm theo khóa).
 * Ý nghĩa vật lí:
 *  - Thủy tinh borosilicate (ior 1,47): phản xạ Fresnel — nhìn thẳng gần như trong suốt, nhìn xiên ở mép thì sáng và hơi
 *    ngả xanh lục (do tạp chất sắt trong thủy tinh). Không dùng "transmission" thật của three.js vì nó vẽ lại toàn cảnh
 *    thêm một lượt (gấp đôi lệnh vẽ) và che mất chất lỏng trong suốt bên trong → mô phỏng Fresnel bằng shader rẻ,
 *    chạy được cả máy yếu.
 *  - Chất lỏng (ior 1,33): giữa khối dày nên đậm màu, mép mỏng nên nhạt hơn; mặt thoáng phản chiếu ánh sáng.
 *  - Kim loại: thép xước (inox), crôm bóng, sơn tĩnh điện; nhựa đen nhám, cao su, gỗ, sứ.
 * Lưu ý tô sáng: lõi 3D làm nổi bật dụng cụ bằng cách đổi màu phát sáng của VẬT LIỆU → vật liệu của dụng cụ tương tác
 * phải tạo mới cho từng dụng cụ (không dùng chung giữa các thẻ khác nhau), chỉ kết cấu và hình học mới dùng chung.
 */
import * as THREE from 'three';
import { canvasText, onCanvasLang } from '../core/canvasI18n';

/* ------------------------------------------------------------------ */
/* Thủy tinh & chất lỏng (shader Fresnel nhẹ)                          */
/* ------------------------------------------------------------------ */

/**
 * Thay đoạn xuất màu cuối của MeshPhysicalMaterial: màu khuếch tán nhân với độ đục (đã nhân trước alpha),
 * phản xạ gương cộng thẳng (không bị độ trong suốt làm mờ) → kính trong mà vẫn lấp lánh như thật.
 */
const GLASS_OUT = /* glsl */ `
  float gNV = saturate( abs( dot( geometryNormal, geometryViewDir ) ) );
  float gFr = pow( 1.0 - gNV, 3.0 );
  float gA = clamp( diffuseColor.a + gFr * 0.62, 0.0, 0.9 );
  vec3 gEdge = vec3( 0.50, 0.78, 0.66 ) * gFr * 0.22;
  // Thủy tinh gần như không tán xạ khuếch tán: chỉ giữ một phần nhỏ để thấy được khối kính dưới ánh sáng phòng
  vec3 gCol = ( totalDiffuse * 0.45 + gEdge ) * gA + totalSpecular * ( 1.0 + 2.5 * gFr ) + totalEmissiveRadiance;
  gl_FragColor = vec4( gCol, gA );
`;
const LIQUID_OUT = /* glsl */ `
  float lNV = saturate( abs( dot( geometryNormal, geometryViewDir ) ) );
  float lFr = pow( 1.0 - lNV, 4.0 );
  float lA = clamp( diffuseColor.a * ( 0.72 + 0.28 * lNV ) + lFr * 0.2, 0.0, 1.0 );
  // Dung dịch trong: màu chủ yếu do hấp thụ ánh sáng xuyên qua (không phải tán xạ) → giảm khuếch tán, nhân màu lên nền
  vec3 lCol = totalDiffuse * lA * 0.55 + totalSpecular * ( 1.0 + 1.5 * lFr ) + totalEmissiveRadiance;
  gl_FragColor = vec4( lCol, lA );
`;

function fresnelPatch(m: THREE.MeshPhysicalMaterial, body: string, key: string): void {
  m.premultipliedAlpha = true;
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <opaque_fragment>', body)
      // Màu đã nhân trước alpha ở trên → bỏ bước nhân lần hai của three.js.
      // Khi vẽ thẳng ra màn hình (không hậu kì, có TONE_MAPPING), màu "cộng thêm" đã bị đổi sang sRGB trước khi trộn
      // nên phần sáng nhỏ bị phóng to 3–4 lần → nền sáng cháy trắng. Bình phương để trả về gần đúng độ sáng tuyến tính.
      .replace('#include <premultiplied_alpha_fragment>', '#ifdef TONE_MAPPING\n  gl_FragColor.rgb *= gl_FragColor.rgb;\n#endif');
  };
  m.customProgramCacheKey = () => key;
}

/** Thứ tự vẽ trong suốt: chất lỏng → thành thủy tinh → chữ in trên thành */
export const RO_LIQUID = 1;
export const RO_GLASS = 2;
export const RO_PRINT = 3;

/**
 * Thủy tinh borosilicate. Đầu vào: opacity (độ đục ở góc nhìn thẳng), tint (màu ánh của thủy tinh).
 * Dùng FrontSide với hình học có hai lớp thành (ngoài + trong) → thấy độ dày thành ở miệng/mép như thật.
 */
export function borosilicate(opts: { opacity?: number; tint?: string; doubleSide?: boolean } = {}): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    color: opts.tint ?? '#f4fbff',
    roughness: 0.04,
    metalness: 0,
    ior: 1.47,
    specularIntensity: 1,
    transparent: true,
    opacity: opts.opacity ?? 0.07,
    depthWrite: false,
    side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    envMapIntensity: 1.4
  });
  m.userData.glass = true;
  fresnelPatch(m, GLASS_OUT, 'lab-glass');
  return m;
}

/** Chất lỏng trong bình. Đầu vào: màu, độ đục (0..1). Đổi `.color` / `.opacity` lúc chạy vẫn đúng. */
export function liquidMaterial(color: string, opacity = 0.78): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.06, metalness: 0, ior: 1.33, specularIntensity: 0.8, transparent: true, opacity, depthWrite: true, envMapIntensity: 1 });
  fresnelPatch(m, LIQUID_OUT, 'lab-liquid');
  return m;
}

/* ------------------------------------------------------------------ */
/* Vật liệu rắn                                                         */
/* ------------------------------------------------------------------ */

/** Thép không gỉ xước mờ (trụ giá đỡ, kẹp) — vân xước theo chiều dài nhờ bản đồ độ nhám */
export function steel(color = '#c9d1da', roughness = 0.3): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, metalness: 1, roughness, roughnessMap: brushedTexture(), envMapIntensity: 1.1 });
}
/** Crôm / niken bóng (bi thép, núm vặn kim loại) */
export function chrome(color = '#eef2f6'): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, metalness: 1, roughness: 0.08, envMapIntensity: 1.3 });
}
/** Kim loại sơn tĩnh điện (đế gang của giá đỡ, vỏ máy) */
export function paintedMetal(color: string, roughness = 0.5): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({ color, metalness: 0.25, roughness, clearcoat: 0.3, clearcoatRoughness: 0.45 });
}
/** Nhựa ABS / bakelite (vỏ đồng hồ, núm vặn) */
export function plastic(color: string, roughness = 0.42): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({ color, metalness: 0, roughness, clearcoat: 0.35, clearcoatRoughness: 0.35 });
}
/** Nhựa đen nhám */
export function blackPlastic(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: '#1b1e22', metalness: 0, roughness: 0.62 });
}
/** Cao su (đệm kẹp, quả bóp ống nhỏ giọt, dây dẫn) */
export function rubber(color = '#26292d'): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, metalness: 0, roughness: 0.88 });
}
/** Gỗ đã đánh vecni (giá ống nghiệm, thước gỗ) */
export function wood(tone = '#b07a45'): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: tone, map: woodTexture(), roughness: 0.55, metalness: 0 });
}
/** Sứ trắng tráng men (chén sứ, đế đèn) */
export function ceramic(color = '#f6f4ef'): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({ color, metalness: 0, roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.1 });
}

/* ------------------------------------------------------------------ */
/* Kết cấu canvas dùng chung (đệm theo khóa)                            */
/* ------------------------------------------------------------------ */

const texCache = new Map<string, THREE.CanvasTexture>();

/** Tạo (hoặc lấy lại) kết cấu canvas theo khóa. draw vẽ lên canvas w × h. */
export function canvasTexture(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, opts: { srgb?: boolean; repeat?: [number, number]; aniso?: number } = {}): THREE.CanvasTexture {
  const hit = texCache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  if (opts.srgb !== false) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = opts.aniso ?? 4;
  if (opts.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  }
  texCache.set(key, tex);
  return tex;
}

/** Kết cấu dùng chung có chữ: vẽ lại ngay trên canvas cũ khi đổi ngôn ngữ (mỗi kết cấu đăng kí một lần) */
const localized = new WeakSet<THREE.CanvasTexture>();
export function localizedTexture(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const tex = canvasTexture(key, w, h, draw);
  if (!localized.has(tex)) {
    localized.add(tex);
    onCanvasLang(() => {
      const canvas = tex.image as HTMLCanvasElement;
      canvas.width = w; // xóa hình và trạng thái vẽ cũ
      draw(canvas.getContext('2d') as CanvasRenderingContext2D);
      tex.needsUpdate = true;
    });
  }
  return tex;
}

/** Số giả ngẫu nhiên lặp lại được (kết cấu giống nhau mỗi lần dựng) */
function rand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Vân xước dọc (bản đồ độ nhám cho thép) */
export function brushedTexture(): THREE.CanvasTexture {
  return canvasTexture('brushed', 64, 256, (ctx) => {
    const r = rand(7);
    ctx.fillStyle = 'rgb(128,128,128)';
    ctx.fillRect(0, 0, 64, 256);
    for (let i = 0; i < 220; i++) {
      const v = 90 + Math.floor(r() * 90);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(Math.floor(r() * 64), 0, 1, 256);
    }
  }, { srgb: false, repeat: [1, 1] });
}

/** Vân gỗ */
export function woodTexture(): THREE.CanvasTexture {
  return canvasTexture('wood', 256, 64, (ctx) => {
    const r = rand(11);
    ctx.fillStyle = '#d9b48a';
    ctx.fillRect(0, 0, 256, 64);
    for (let i = 0; i < 26; i++) {
      ctx.strokeStyle = `rgba(110,62,25,${0.08 + r() * 0.14})`;
      ctx.lineWidth = 1 + r() * 2;
      ctx.beginPath();
      const y = r() * 64;
      ctx.moveTo(0, y);
      for (let x = 0; x <= 256; x += 32) ctx.lineTo(x, y + Math.sin(x / 40 + i) * 3);
      ctx.stroke();
    }
  });
}

/** Bóng tiếp xúc mềm: tâm đậm, mép tan dần (dùng cho mọi dụng cụ đặt trên bàn) */
export function contactShadowTexture(): THREE.CanvasTexture {
  return canvasTexture('contact-shadow', 64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(0,0,0,0.85)');
    g.addColorStop(0.45, 'rgba(0,0,0,0.45)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }, { srgb: false, aniso: 1 });
}

/** Vạch chia in men trắng/đen trên dụng cụ thủy tinh. Mỗi kiểu (khóa) chỉ vẽ một lần. */
export interface ScaleSpec {
  /** Giá trị ở đáy và đỉnh vùng chia (burette: 50 ở đáy, 0 ở đỉnh) */
  from: number;
  to: number;
  /** Bước vạch nhỏ, vạch vừa, vạch có số */
  minor: number;
  major: number;
  labelEvery: number;
  /** Chữ đơn vị / tên in phía trên */
  title: string;
  color?: string;
}
export function scaleTexture(spec: ScaleSpec): THREE.CanvasTexture {
  const key = `scale:${spec.from}:${spec.to}:${spec.minor}:${spec.major}:${spec.labelEvery}:${spec.title}:${spec.color ?? ''}`;
  return canvasTexture(key, 256, 1024, (ctx) => {
    ctx.clearRect(0, 0, 256, 1024);
    const col = spec.color ?? 'rgba(255,255,255,0.95)';
    ctx.fillStyle = col;
    ctx.strokeStyle = col;
    const top = 70;
    const bottom = 1010;
    const span = spec.to - spec.from;
    const n = Math.round(Math.abs(span) / spec.minor);
    ctx.font = 'bold 44px "Segoe UI", Arial, sans-serif';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= n; i++) {
      const v = spec.from + Math.sign(span) * i * spec.minor;
      const y = bottom - ((bottom - top) * i) / n;
      const isMajor = Math.abs(v / spec.major - Math.round(v / spec.major)) < 1e-6;
      const isLabel = Math.abs(v / spec.labelEvery - Math.round(v / spec.labelEvery)) < 1e-6;
      ctx.lineWidth = isMajor ? 5 : 3;
      ctx.beginPath();
      ctx.moveTo(8, y);
      ctx.lineTo(isLabel ? 120 : isMajor ? 92 : 58, y);
      ctx.stroke();
      if (isLabel && i > 0) ctx.fillText(String(Math.round(v * 100) / 100), 132, y);
    }
    ctx.font = 'bold 40px "Segoe UI", Arial, sans-serif';
    ctx.fillText(spec.title, 10, 30);
  }, { aniso: 8 });
}

/** Kí hiệu GHS (hình thoi viền đỏ) suy ra từ chữ cảnh báo trong dữ liệu bài / công thức hóa chất */
export type GhsKind = 'corrosive' | 'flame' | 'oxidizer' | 'exclaim' | 'toxic' | 'env';
const FORMULA_GHS: Array<[RegExp, GhsKind[]]> = [
  [/H₂SO₄|H2SO4|sulfuric/i, ['corrosive']],
  [/HCl|hydrochloric/i, ['corrosive', 'exclaim']],
  [/NaOH|sodium hydroxide|kiềm/i, ['corrosive']],
  [/KMnO₄|KMnO4|permanganate/i, ['oxidizer', 'exclaim', 'env']],
  [/H₂O₂|H2O2|peroxide/i, ['oxidizer', 'corrosive']],
  [/AgNO₃|AgNO3|silver/i, ['oxidizer', 'corrosive', 'env']],
  [/CuSO₄|CuSO4|copper/i, ['exclaim', 'env']],
  [/Cồn|ethanol|Carnoy/i, ['flame', 'exclaim']],
  [/iodine|I₂/i, ['exclaim']],
  [/MnO₂|MnO2/i, ['exclaim']],
  [/Na₂S₂O₃|thiosulfate/i, []]
];
export function ghsFor(text: string, hazards: string[] = []): GhsKind[] {
  const out = new Set<GhsKind>();
  for (const [re, kinds] of FORMULA_GHS) if (re.test(text)) kinds.forEach((k) => out.add(k));
  for (const h of hazards) {
    if (/ăn mòn/i.test(h)) out.add('corrosive');
    if (/cháy/i.test(h)) out.add('flame');
    if (/oxi hóa/i.test(h)) out.add('oxidizer');
    if (/độc/i.test(h)) out.add('toxic');
    if (/kích ứng/i.test(h)) out.add('exclaim');
  }
  return [...out].slice(0, 3);
}

/** Vẽ một kí hiệu GHS tại tâm (cx, cy), nửa đường chéo s */
function drawGhs(ctx: CanvasRenderingContext2D, kind: GhsKind, cx: number, cy: number, s: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#d0021b';
  ctx.lineWidth = s * 0.14;
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s, 0);
  ctx.lineTo(0, s);
  ctx.lineTo(-s, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#111111';
  ctx.strokeStyle = '#111111';
  const k = s * 0.42;
  if (kind === 'exclaim') {
    ctx.fillRect(-k * 0.14, -k * 0.95, k * 0.28, k * 1.25);
    ctx.beginPath();
    ctx.arc(0, k * 0.62, k * 0.17, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'flame' || kind === 'oxidizer') {
    ctx.beginPath();
    ctx.moveTo(-k * 0.55, k * 0.5);
    ctx.quadraticCurveTo(-k * 0.75, -k * 0.2, 0, -k * 1.0);
    ctx.quadraticCurveTo(k * 0.15, -k * 0.35, k * 0.45, -k * 0.5);
    ctx.quadraticCurveTo(k * 0.85, k * 0.05, k * 0.55, k * 0.5);
    ctx.closePath();
    ctx.fill();
    if (kind === 'oxidizer') {
      ctx.lineWidth = k * 0.18;
      ctx.beginPath();
      ctx.arc(0, k * 0.55, k * 0.38, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillRect(-k * 0.8, k * 0.78, k * 1.6, k * 0.16);
  } else if (kind === 'corrosive') {
    // Hai ống nghiệm nhỏ giọt xuống tay và mặt kim loại
    ctx.fillRect(-k * 0.8, -k * 0.75, k * 0.5, k * 0.18);
    ctx.fillRect(k * 0.25, -k * 0.75, k * 0.5, k * 0.18);
    ctx.fillRect(-k * 0.65, -k * 0.35, k * 0.12, k * 0.3);
    ctx.fillRect(k * 0.42, -k * 0.35, k * 0.12, k * 0.3);
    ctx.fillRect(-k * 0.95, k * 0.35, k * 0.9, k * 0.3);
    ctx.fillRect(k * 0.1, k * 0.35, k * 0.85, k * 0.18);
    ctx.fillRect(k * 0.35, k * 0.6, k * 0.3, k * 0.25);
  } else if (kind === 'toxic') {
    ctx.beginPath();
    ctx.arc(0, -k * 0.25, k * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = k * 0.18;
    ctx.beginPath();
    ctx.moveTo(-k * 0.8, k * 0.3);
    ctx.lineTo(k * 0.8, k * 0.85);
    ctx.moveTo(k * 0.8, k * 0.3);
    ctx.lineTo(-k * 0.8, k * 0.85);
    ctx.stroke();
  } else {
    // Môi trường: cây khô + cá
    ctx.lineWidth = k * 0.12;
    ctx.beginPath();
    ctx.moveTo(-k * 0.5, k * 0.6);
    ctx.lineTo(-k * 0.5, -k * 0.7);
    ctx.moveTo(-k * 0.5, -k * 0.2);
    ctx.lineTo(-k * 0.85, -k * 0.55);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(k * 0.3, k * 0.45, k * 0.45, k * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Nhãn chai hóa chất tiếng Việt: công thức, tên IUPAC, nồng độ, kí hiệu GHS */
export function bottleLabelTexture(formula: string, name: string, conc: string, ghs: GhsKind[], band = '#0f766e'): THREE.CanvasTexture {
  const key = `label:${formula}:${name}:${conc}:${ghs.join(',')}:${band}`;
  return localizedTexture(key, 512, 256, (ctx) => {
    ctx.fillStyle = '#fbfaf6';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, 512, 38);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(canvasText('HÓA CHẤT THÍ NGHIỆM'), 16, 20);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 64px "Segoe UI", Arial, sans-serif';
    ctx.fillText(formula, 16, 92, 300);
    ctx.font = '600 26px "Segoe UI", Arial, sans-serif';
    ctx.fillText(name, 16, 148, 470);
    ctx.font = '24px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#334155';
    ctx.fillText(conc, 16, 186, 300);
    ctx.fillText(canvasText('Lưu ý: đọc nhãn trước khi dùng'), 16, 222, 300);
    ghs.forEach((k, i) => drawGhs(ctx, k, 380 + (i % 2) * 74 - (ghs.length === 1 ? -36 : 0), 110 + Math.floor(i / 2) * 76 - (ghs.length <= 2 ? -20 : 0), 36));
    ctx.strokeStyle = 'rgba(15,23,42,0.25)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, 509, 253);
  });
}
