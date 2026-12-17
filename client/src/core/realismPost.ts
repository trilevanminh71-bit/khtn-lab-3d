/**
 * core/realismPost.ts — Hậu kì của chế độ "Chân thực (đồ họa cao)" (nạp lười bằng import() từ core/realism.ts).
 *
 * Chuỗi xử lí: RenderPass (HDR nửa thực) → GTAO (che khuất môi trường: góc khuất, chân dụng cụ tối dịu như ảnh chụp thật)
 *             → Bloom rất nhẹ (chỉ vùng rất sáng: đèn, LED, màn LCD, ngọn lửa) → OutputPass (ACES + sRGB) → SMAA (khử răng cưa).
 * Nhãn chữ (Sprite) không đi qua hậu kì: vẽ riêng lên trên sau cùng (lớp 3) để giữ đúng màu, sắc nét, không bị AO/bloom.
 * Đầu vào: renderer. Đầu ra: PostPipeline { render(scene, camera) → true nếu đã vẽ, dispose() }.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';

export interface PostPipeline {
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera): boolean;
  dispose(): void;
}

/** Lớp riêng cho nhãn chữ (vẽ sau hậu kì) */
export const LABEL_LAYER = 3;

export function createPostPipeline(renderer: THREE.WebGLRenderer): PostPipeline {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const composer = new EffectComposer(renderer);
  const dummyScene = new THREE.Scene();
  const dummyCam = new THREE.PerspectiveCamera();
  const renderPass = new RenderPass(dummyScene, dummyCam);
  const ao = new GTAOPass(dummyScene, dummyCam, size.x, size.y);
  ao.blendIntensity = 0.75;
  ao.updateGtaoMaterial({ radius: 0.22, distanceExponent: 1.4, thickness: 1.2, scale: 1, samples: 12 });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.22, 0.35, 0.92);
  const output = new OutputPass();
  const smaa = new SMAAPass(size.x, size.y);
  composer.addPass(renderPass);
  composer.addPass(ao);
  composer.addPass(bloom);
  composer.addPass(output);
  composer.addPass(smaa);
  let w = 0;
  let h = 0;
  let pr = 0;
  let lastScene: THREE.Scene | null = null;
  const sprites: THREE.Sprite[] = [];

  return {
    render(scene, camera) {
      const cw = renderer.domElement.width / renderer.getPixelRatio();
      const ch = renderer.domElement.height / renderer.getPixelRatio();
      if (cw !== w || ch !== h || renderer.getPixelRatio() !== pr) {
        w = cw;
        h = ch;
        pr = renderer.getPixelRatio();
        composer.setPixelRatio(pr);
        composer.setSize(w, h);
      }
      if (scene !== lastScene) {
        lastScene = scene;
        renderPass.scene = scene;
        ao.scene = scene;
      }
      renderPass.camera = camera;
      ao.camera = camera;
      // Gom nhãn sang lớp riêng (mỗi khung: cảnh có thể vừa thêm nhãn mới)
      sprites.length = 0;
      scene.traverse((o) => {
        if (o instanceof THREE.Sprite) {
          o.layers.set(LABEL_LAYER);
          sprites.push(o);
        }
      });
      camera.layers.set(0);
      composer.render();
      // Nhãn vẽ thẳng lên màn hình, giữ nguyên màu (toneMapped: false)
      camera.layers.set(LABEL_LAYER);
      const bg = scene.background;
      const fog = scene.fog;
      scene.background = null;
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      renderer.setRenderTarget(null);
      renderer.clearDepth();
      renderer.render(scene, camera);
      renderer.autoClear = auto;
      scene.background = bg;
      scene.fog = fog;
      // Camera thấy cả lớp 0 và lớp nhãn → khi tắt hậu kì nhãn vẫn hiện như cũ
      camera.layers.set(0);
      camera.layers.enable(LABEL_LAYER);
      return true;
    },
    dispose() {
      composer.dispose();
      ao.dispose();
      bloom.dispose();
      smaa.dispose();
      output.dispose();
    }
  };
}
