/**
 * engines/sceneFactory.ts — Chọn bộ dựng cảnh theo `sceneTemplate` của plugin và áp tài nguyên tùy biến
 * (ảnh tiêu bản / mô hình .glb) mà giáo viên đã tải lên IndexedDB.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { LabPluginDef } from '../types/lab';
import { disposeObject, makeBench, type SceneHandle } from './sceneKit';
import { buildCircuitScene, buildTrackScene } from './physics/physicsSceneBuilder';
import { buildBeakerScene, buildTitrationScene } from './chemistry/chemistrySceneBuilder';
import { buildMicroscopeScene } from './biology/biologySceneBuilder';
import { buildCellScene, buildMembraneScene, buildSignalScene } from './biology/cellSceneBuilder';
import { buildMoleculeScene } from './chemistry/moleculeSceneBuilder';
import { buildAirtrackScene, buildForceScene, buildFreeFall2Scene, buildMc964Scene } from './physics/practicalSceneBuilder';
import { buildFluidTubeScene } from './physics/fluidSceneBuilder';
import { getAsset } from '../offline/db';

/** Bàn thí nghiệm trống — hiện khi học sinh chưa chọn bài (không có dụng cụ, không hoạt cảnh) */
export function buildEmptyBenchScene(): SceneHandle {
  const root = new THREE.Group();
  root.add(makeBench());
  return {
    root,
    interactive: [],
    snapPoints: [],
    cameraPosition: new THREE.Vector3(0, 2.2, 3.4),
    cameraTarget: new THREE.Vector3(0, 0.2, 0),
    update: () => undefined,
    tick: () => undefined,
    dispose: () => disposeObject(root)
  };
}

/**
 * Tỉ lệ khung thiết kế (rộng / cao) mà góc nhìn mặc định của cảnh được canh cho vừa (xem core/aspectFraming.ts).
 * Cảnh trải ngang dài (máng nghiêng MC964, đệm khí, mạch điện) cần khung rộng hơn → khung hẹp sẽ lùi camera sớm hơn.
 */
export function designAspectOf(plugin: Pick<LabPluginDef, 'sceneTemplate' | 'sceneOptions'>): number {
  switch (plugin.sceneTemplate) {
    case 'track':
      // Cảnh thẳng đứng (rơi tự do, ống chất lỏng Bài 19) cần khung hẹp hơn máng nằm ngang
      return plugin.sceneOptions.rig === 'freefall2' || plugin.sceneOptions.rig === 'fluidtube' ? 1.2 : 1.6;
    case 'airtrack':
    case 'circuit':
      return 1.5;
    default:
      return 1.35;
  }
}

export function buildSceneForPlugin(plugin: LabPluginDef): SceneHandle {
  switch (plugin.sceneTemplate) {
    case 'track':
      if (plugin.sceneOptions.rig === 'mc964') return buildMc964Scene(plugin.sceneOptions);
      if (plugin.sceneOptions.rig === 'freefall2') return buildFreeFall2Scene();
      // Bài mở rộng Lực cản và lực nâng: ống chất lỏng + lực kế
      if (plugin.sceneOptions.rig === 'fluidtube') return buildFluidTubeScene();
      return buildTrackScene(plugin.sceneOptions);
    case 'circuit':
      return buildCircuitScene(plugin.sceneOptions);
    case 'beaker':
      return buildBeakerScene(plugin.sceneOptions);
    case 'titration':
      return buildTitrationScene(plugin.sceneOptions);
    case 'microscope':
      return buildMicroscopeScene(plugin.sceneOptions);
    case 'force':
      return buildForceScene();
    case 'airtrack':
      return buildAirtrackScene();
    case 'molecule':
      return buildMoleculeScene();
    case 'cell':
      return buildCellScene();
    case 'membrane':
      return buildMembraneScene();
    case 'signal':
      return buildSignalScene();
  }
}

/** Khóa lưu tài nguyên trong IndexedDB */
export const assetKey = (pluginId: string, kind: 'image' | 'glb'): string => `${pluginId}:${kind}`;

/**
 * Áp tài nguyên tùy biến: ảnh → kết cấu thị trường kính hiển vi; .glb → thêm mô hình trang trí lên bàn.
 * Trả về hàm dọn dẹp. Lỗi file hỏng → bỏ qua, giữ mô hình mặc định.
 */
export async function applyAssetOverrides(handle: SceneHandle, plugin: LabPluginDef): Promise<() => void> {
  const cleanups: Array<() => void> = [];
  try {
    const img = await getAsset(assetKey(plugin.id, 'image'));
    if (img && handle.setCustomTexture) {
      const url = URL.createObjectURL(img.blob);
      const tex = await new THREE.TextureLoader().loadAsync(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      handle.setCustomTexture(tex);
      cleanups.push(() => {
        handle.setCustomTexture?.(null);
        tex.dispose();
        URL.revokeObjectURL(url);
      });
    }
    const glb = await getAsset(assetKey(plugin.id, 'glb'));
    if (glb) {
      const buf = await glb.blob.arrayBuffer();
      const gltf = await new GLTFLoader().parseAsync(buf, '');
      const model = gltf.scene;
      // Chuẩn hóa kích thước mô hình về khoảng 0,8 đơn vị và đặt trên bàn
      const bbox = new THREE.Box3().setFromObject(model);
      const size = bbox.getSize(new THREE.Vector3());
      const s = 0.8 / Math.max(size.x, size.y, size.z, 0.001);
      model.scale.setScalar(s);
      model.position.set(1.4, -bbox.min.y * s, -0.6);
      model.userData.customModel = true;
      handle.root.add(model);
      cleanups.push(() => {
        handle.root.remove(model);
        model.traverse((o) => {
          const m = o as THREE.Mesh;
          m.geometry?.dispose();
          const mm = m.material as THREE.Material | THREE.Material[] | undefined;
          (Array.isArray(mm) ? mm : mm ? [mm] : []).forEach((x) => x.dispose());
        });
      });
    }
  } catch {
    /* tài nguyên lỗi → dùng mặc định */
  }
  return () => cleanups.forEach((c) => c());
}
