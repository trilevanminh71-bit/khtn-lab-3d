/**
 * core/realismPost.ts — Hậu kì của chế độ "Chân thực (đồ họa cao)" (nạp lười bằng import() từ core/realism.ts).
 *
 * Chuỗi xử lí: RenderPass (HDR nửa thực) → GTAO (che khuất môi trường: góc khuất, chân dụng cụ tối dịu như ảnh chụp thật)
 *             → Bloom rất nhẹ (chỉ vùng rất sáng: đèn, LED, màn LCD, ngọn lửa, cửa sổ) → OutputPass (AgX + sRGB)
 *             → Chỉnh màu + tối góc (GradeShader) → SMAA (khử răng cưa).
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
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export interface PostPipeline {
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera): boolean;
  dispose(): void;
}

/**
 * Chỉnh màu kiểu điện ảnh sau tone mapping (không gian hiển thị sRGB):
 *  - Bão hòa +8 %, tương phản +6 %: màu dung dịch, nhãn dụng cụ tươi hơn mà không gắt.
 *  - Tối góc (vignette) nhẹ 22 %: kéo mắt vào giữa bàn thí nghiệm, phòng phía rìa lùi ra sau.
 * Một lượt vẽ toàn màn hình, vài phép tính — gần như không tốn GPU.
 */
const GradeShader = {
  name: 'LabGradeShader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uSaturation: { value: 1.08 },
    uContrast: { value: 1.06 },
    uVignette: { value: 0.22 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uVignette;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec3 col = c.rgb;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSaturation);
      col = (col - 0.5) * uContrast + 0.5;
      vec2 d = (vUv - 0.5) * vec2(1.0, 0.82);
      col *= 1.0 - uVignette * smoothstep(0.18, 0.72, length(d) * 1.35);
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), c.a);
    }`
};

/** Lớp riêng cho nhãn chữ (vẽ sau hậu kì) */
export const LABEL_LAYER = 3;

export function createPostPipeline(renderer: THREE.WebGLRenderer): PostPipeline {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const composer = new EffectComposer(renderer);
  const dummyScene = new THREE.Scene();
  const dummyCam = new THREE.PerspectiveCamera();
  const renderPass = new RenderPass(dummyScene, dummyCam);
  const ao = new GTAOPass(dummyScene, dummyCam, size.x, size.y);
  ao.blendIntensity = 0.9;
  ao.updateGtaoMaterial({ radius: 0.25, distanceExponent: 1.4, thickness: 1.2, scale: 1, samples: 12 });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
  // Ngưỡng 1,35 (HDR tuyến tính): tường trắng dưới đèn chính (~1,0–1,2) không lóa, chỉ LED / màn LCD / lửa / cửa sổ tỏa sáng
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.3, 0.4, 1.35);
  const output = new OutputPass();
  const grade = new ShaderPass(GradeShader);
  const smaa = new SMAAPass(size.x, size.y);
  composer.addPass(renderPass);
  composer.addPass(ao);
  composer.addPass(bloom);
  composer.addPass(output);
  composer.addPass(grade);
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
      grade.dispose();
    }
  };
}
