/**
 * Mô hình .glb do giáo viên tải lên:
 *  - F10: GLTFLoader chỉ được nạp khi bài thật sự có mô hình (không đi kèm mọi cảnh).
 *  - F9: dọn dẹp giải phóng cả kết cấu (texture), không chỉ hình học và vật liệu.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { LabPluginDef } from '../../types/lab';
import type { SceneHandle } from '../sceneKit';

const state = vi.hoisted(() => ({ loaderLoads: 0, hasGlb: false, model: null as unknown }));
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', () => {
  state.loaderLoads++;
  return {
    GLTFLoader: class {
      parseAsync(): Promise<unknown> {
        return Promise.resolve({ scene: state.model });
      }
    }
  };
});
vi.mock('../../offline/db', () => ({
  getAsset: (key: string) => Promise.resolve(key.endsWith(':glb') && state.hasGlb ? { blob: new Blob([new Uint8Array(4)]) } : undefined)
}));

const { applyAssetOverrides } = await import('../sceneFactory');
const handle = (): SceneHandle => ({ root: new THREE.Group() }) as unknown as SceneHandle;
const plugin = { id: 'bai-thu' } as LabPluginDef;

describe('Mô hình .glb tùy biến', () => {
  beforeEach(() => {
    state.hasGlb = false;
  });

  it('không có mô hình → không nạp GLTFLoader', async () => {
    await applyAssetOverrides(handle(), plugin);
    expect(state.loaderLoads).toBe(0);
  });

  it('có mô hình → thêm vào cảnh; dọn dẹp giải phóng hình học, vật liệu và mọi kết cấu', async () => {
    const map = new THREE.Texture();
    const normalMap = new THREE.Texture();
    const mat = new THREE.MeshStandardMaterial({ map, normalMap });
    const geo = new THREE.BoxGeometry();
    const model = new THREE.Group();
    model.add(new THREE.Mesh(geo, mat));
    state.model = model;
    state.hasGlb = true;
    const freed: string[] = [];
    map.addEventListener('dispose', () => freed.push('map'));
    normalMap.addEventListener('dispose', () => freed.push('normalMap'));
    mat.addEventListener('dispose', () => freed.push('material'));
    geo.addEventListener('dispose', () => freed.push('geometry'));
    const h = handle();
    const cleanup = await applyAssetOverrides(h, plugin);
    expect(h.root.children).toContain(model);
    cleanup();
    expect(h.root.children).not.toContain(model);
    expect(freed.sort()).toEqual(['geometry', 'map', 'material', 'normalMap']);
  });
});
