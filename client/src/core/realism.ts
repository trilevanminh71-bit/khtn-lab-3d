/**
 * core/realism.ts — Lớp "chân thực" của bộ dựng hình, tách khỏi ThreeEngineCore (chỉ cần vài dòng gọi).
 *
 * Hai chế độ đồ họa (Cài đặt → Đồ họa) ánh xạ lên mức chất lượng 0 | 1 | 2 của lõi 3D:
 *  - Mức 0 "Nhẹ (máy yếu)": phòng rút gọn, kính Fresnel rẻ, bản đồ môi trường gradient nhỏ (128×64) thay cho phòng ảo
 *    để kim loại không đen sì; không bóng đổ, không hậu kì.
 *  - Mức 1 (bước lùi bên trong Chân thực khi máy hơi chậm): đủ phòng, phản chiếu RoomEnvironment, bóng đổ mềm, chưa hậu kì.
 *  - Mức 2 "Chân thực (đồ họa cao)": chất lỏng truyền sáng thật (transmission + thickness + attenuation — định luật
 *    Beer–Lambert: lớp dày ngả màu đậm hơn), bóng đổ mềm 2048²; hậu kì GTAO (che khuất môi trường),
 *    bloom nhẹ cho đèn/LED/cửa sổ, chỉnh màu + tối góc, khử răng cưa SMAA — phần hậu kì nạp lười bằng import().
 *  - Mọi mức: tone mapping AgX (vùng sáng không bệt), bộ đèn cân lại có khối (tuneLights), sương xa dịu.
 *
 * Đầu vào : renderer, scene (đã gắn gốc cảnh), mức chất lượng.  Đầu ra: cấu hình renderer/scene/vật liệu tương ứng.
 */
import * as THREE from 'three';
import { isMobileOrTouchDevice } from './deviceTier';
import type { PostPipeline } from './realismPost';

/** Mức đang áp cho từng cảnh (tránh duyệt cây thừa) */
const applied = new WeakMap<THREE.Scene, number>();
/** Bản đồ môi trường rẻ cho mức Nhẹ, theo renderer */
const cheapEnv = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
/** Hậu kì đã nạp, theo renderer */
const post = new WeakMap<THREE.WebGLRenderer, PostPipeline>();
const loading = new WeakSet<THREE.WebGLRenderer>();
/** Hẹn giờ giải phóng hậu kì sau khi hạ khỏi mức 2, theo renderer */
const releaseTimers = new WeakMap<THREE.WebGLRenderer, ReturnType<typeof setTimeout>>();
/** Ở dưới mức 2 lâu chừng này (ms) thì trả bộ nhớ GPU của hậu kì (tránh hủy / dựng lại khi mức nhấp nháy) */
export const POST_RELEASE_MS = 8000;
/** Mức hiện tại theo renderer (để quyết định có dùng hậu kì) */
const levelOf = new WeakMap<THREE.WebGLRenderer, number>();

/** Bầu trời phòng thí nghiệm giả: trần sáng có 2 dải đèn, tường sáng, sàn tối (equirect nhỏ, three.js tự chuyển PMREM) */
function makeCheapEnv(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, '#f4f7fb');
  g.addColorStop(0.45, '#c9d2dc');
  g.addColorStop(0.55, '#8a949f');
  g.addColorStop(1, '#2e333a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(20, 6, 30, 5);
  ctx.fillRect(78, 6, 30, 5);
  ctx.fillStyle = 'rgba(255,255,240,0.9)';
  ctx.fillRect(52, 20, 18, 12);
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Bật/tắt truyền sáng thật cho chất lỏng (mức 2). Độ đục do cảnh đặt (opacity) → đổi thành độ truyền sáng mỗi khung. */
function setLiquidTransmission(m: THREE.MeshPhysicalMaterial, on: boolean): void {
  const ud = m.userData as { liquid?: boolean; tx?: boolean; patch?: THREE.MeshPhysicalMaterial['onBeforeCompile']; key?: () => string; thickness?: number };
  if (!ud.liquid || ud.tx === on) return;
  if (on) {
    ud.patch = m.onBeforeCompile;
    ud.key = m.customProgramCacheKey;
    // Bỏ bản vá Fresnel (đã nhân trước alpha) → dùng shader vật lí chuẩn của three.js có truyền sáng
    m.onBeforeCompile = THREE.Material.prototype.onBeforeCompile;
    m.customProgramCacheKey = () => 'lab-liquid-tx';
    m.transmission = 1;
    m.thickness = ud.thickness ?? 0.2;
    m.premultipliedAlpha = false;
    m.transparent = false;
    m.depthWrite = true;
  } else {
    if (ud.patch) m.onBeforeCompile = ud.patch;
    if (ud.key) m.customProgramCacheKey = ud.key;
    m.transmission = 0;
    m.premultipliedAlpha = true;
    m.transparent = true;
  }
  ud.tx = on;
  m.needsUpdate = true;
}

/** Đồng bộ mỗi khung: màu suy giảm theo màu chất lỏng, độ truyền sáng theo độ đục cảnh đặt */
function syncLiquid(m: THREE.MeshPhysicalMaterial): void {
  if (!(m.userData as { tx?: boolean }).tx) return;
  const op = m.opacity;
  // Dung dịch trong (dù có màu) truyền sáng gần hết; chỉ khi rất đục (huyền phù, kết tủa) mới chắn sáng
  m.transmission = THREE.MathUtils.clamp(0.97 - Math.max(0, op - 0.86) * 6.5, 0.04, 0.97);
  m.attenuationColor.copy(m.color);
  m.attenuationDistance = 0.22;
}

/** Độ phơi sáng theo mức 0 | 1 | 2 (AgX tối hơn ACES một chút → bù phơi sáng; mức 0 không có phòng ảo phản chiếu nên bù nhiều hơn) */
const EXPOSURE: readonly number[] = [1.3, 1.22, 1.15];

/**
 * Cân lại bộ đèn của lõi 3D (bán cầu + đèn viền + đèn chính) cho có khối, có tương phản:
 *  - Đèn chính (mặt trời ấm) mạnh hơn và đổ bóng từ mức 1 → mặt sáng / mặt tối rõ, dụng cụ có bóng dưới chân.
 *  - Đèn bán cầu (ánh sáng trời phủ đều) giảm khi đã có phòng ảo PMREM — trước đây nó làm cảnh phẳng, bệt như sương.
 *  - Đèn viền sau lạnh hơi mạnh hơn → tách mép kim loại / thủy tinh khỏi tường sáng.
 * Cường độ gốc lưu trong userData.baseIntensity để gọi lại nhiều lần (đổi mức) không cộng dồn.
 */
function tuneLights(scene: THREE.Scene, lv: number): void {
  const hasEnv = scene.environment !== null && !isCheapEnv(scene);
  scene.traverse((o) => {
    if (!(o instanceof THREE.Light)) return;
    const ud = o.userData as { baseIntensity?: number };
    if (ud.baseIntensity === undefined) ud.baseIntensity = o.intensity;
    const base = ud.baseIntensity;
    if (o instanceof THREE.HemisphereLight) o.intensity = base * (hasEnv ? 0.62 : 0.95);
    else if (o instanceof THREE.DirectionalLight) {
      const isKey = base >= 1;
      if (isKey) {
        o.intensity = base * (lv === 0 ? 1.35 : 1.55);
        o.castShadow = lv >= 1;
      } else o.intensity = base * 1.15;
    }
  });
  // Sương xa dịu hơn: chỉ làm mờ phần phòng phía xa, không phủ trắng vùng làm việc
  if (scene.fog instanceof THREE.Fog) {
    scene.fog.near = 9;
    scene.fog.far = 30;
  }
}

/** Cảnh đang dùng bầu trời gradient rẻ (mức Nhẹ) thay cho phòng ảo PMREM? */
function isCheapEnv(scene: THREE.Scene): boolean {
  const env = scene.environment;
  return env instanceof THREE.CanvasTexture;
}

/**
 * Áp cấu hình chân thực cho một cảnh theo mức chất lượng. Gọi khi dựng cảnh (makeView) và khi đổi mức (setQuality).
 */
export function applyRealism(renderer: THREE.WebGLRenderer, scene: THREE.Scene, level: number): void {
  const lv = Math.max(0, Math.min(2, Math.round(level)));
  levelOf.set(renderer, lv);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // AgX: giữ chi tiết vùng sáng (mặt bàn, tường trắng) không bị bệt như ACES, màu kim loại/chất lỏng trung thực hơn
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = EXPOSURE[lv];
  // Bóng đổ từ mức 1 (máy tầm trung vẫn gánh được 1 bản đồ bóng) — dụng cụ "đứng" trên bàn thay vì lơ lửng
  renderer.shadowMap.enabled = lv >= 1;
  tuneLights(scene, lv);
  // PCF thường + shadow.radius = lọc mềm có điều khiển (PCFSoft của three bỏ qua radius → bóng thanh mảnh bị răng cưa)
  if (renderer.shadowMap.type !== THREE.PCFShadowMap) {
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.needsUpdate = true;
  }
  // Mức Nhẹ không có phòng ảo PMREM → dùng bầu trời gradient nhỏ cho kim loại/kính có cái để phản chiếu
  const envIsCheap = scene.environment !== null && scene.environment === cheapEnv.get(renderer);
  if (scene.environment === null || envIsCheap) {
    let env = cheapEnv.get(renderer);
    if (!env) {
      env = makeCheapEnv();
      cheapEnv.set(renderer, env);
    }
    scene.environment = env;
    scene.environmentIntensity = 0.9;
  } else scene.environmentIntensity = lv === 2 ? 0.75 : 0.62;
  scene.traverse((o) => {
    if (o instanceof THREE.DirectionalLight && o.castShadow !== undefined && o.shadow) {
      // Khung bóng ôm sát bàn → bóng nét hơn với cùng cỡ bản đồ
      const cam = o.shadow.camera;
      if (cam.left !== -2.8) {
        cam.left = -2.8;
        cam.right = 2.8;
        cam.top = 2.8;
        cam.bottom = -2.8;
        cam.updateProjectionMatrix();
      }
      o.shadow.radius = isMobileOrTouchDevice() ? 2 : 3;
      // Chống "mụn bóng" (răng cưa sọc) trên thanh mảnh như trụ giá đỡ
      o.shadow.bias = -0.0004;
      o.shadow.normalBias = 0.025;
    }
    if (typeof o.userData.minTier === 'number') o.visible = lv >= (o.userData.minTier as number);
    const mesh = o as THREE.Mesh;
    const mats = mesh.material ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) : [];
    for (const m of mats) {
      if (m instanceof THREE.MeshPhysicalMaterial && m.userData.liquid) {
        setLiquidTransmission(m, lv === 2);
        if (lv === 2 && !mesh.userData.syncHooked) {
          mesh.userData.syncHooked = true;
          mesh.onBeforeRender = () => {
            const mm = mesh.material;
            if (mm instanceof THREE.MeshPhysicalMaterial) syncLiquid(mm);
          };
        }
      }
    }
  });
  applied.set(scene, lv);
  if (lv === 2) cancelRelease(renderer);
  else if (post.has(renderer) && !releaseTimers.has(renderer)) {
    // Máy vừa hạ mức là máy đang thiếu tài nguyên → không giữ hàng chục MB bộ đệm không dùng tới
    releaseTimers.set(renderer, setTimeout(() => releasePost(renderer), POST_RELEASE_MS));
  }
  if (lv === 2 && !post.get(renderer) && !loading.has(renderer)) {
    loading.add(renderer);
    // Nạp lười phần hậu kì (EffectComposer, GTAO, bloom, SMAA) — gói Nhẹ / sảnh không phải tải
    void import('./realismPost')
      .then((mod) => {
        // Trong lúc tải, mức đã hạ hoặc lõi 3D đã hủy → không dựng bộ đệm thừa
        if (levelOf.get(renderer) === 2) post.set(renderer, mod.createPostPipeline(renderer));
      })
      .catch(() => undefined)
      .finally(() => loading.delete(renderer));
  }
}

function cancelRelease(renderer: THREE.WebGLRenderer): void {
  const t = releaseTimers.get(renderer);
  if (t !== undefined) clearTimeout(t);
  releaseTimers.delete(renderer);
}

/** Trả toàn bộ bộ đệm hậu kì cho GPU; lên lại mức 2 thì applyRealism dựng lại */
function releasePost(renderer: THREE.WebGLRenderer): void {
  cancelRelease(renderer);
  post.get(renderer)?.dispose();
  post.delete(renderer);
}

/** Mức đã áp cho cảnh (−1 nếu chưa) — để kiểm thử */
export function realismLevelOf(scene: THREE.Scene): number {
  return applied.get(scene) ?? -1;
}

/**
 * Vẽ một khung có hậu kì (chỉ mức 2, một khung nhìn, không VR). Trả false → lõi 3D tự vẽ như thường.
 */
export function renderRealism(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): boolean {
  if (levelOf.get(renderer) !== 2 || renderer.xr.isPresenting) return false;
  const p = post.get(renderer);
  if (!p) return false;
  return p.render(scene, camera);
}

/** Giải phóng tài nguyên của lớp chân thực khi lõi 3D bị hủy */
export function disposeRealism(renderer: THREE.WebGLRenderer): void {
  cheapEnv.get(renderer)?.dispose();
  cheapEnv.delete(renderer);
  releasePost(renderer);
  levelOf.delete(renderer);
}
