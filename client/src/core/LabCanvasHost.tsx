/**
 * core/LabCanvasHost.tsx — Component React gắn ThreeEngineCore vào DOM và đồng bộ với Zustand store:
 *  - Đổi bài → dựng lại cảnh (giải phóng cảnh cũ), áp tài nguyên tùy biến.
 *  - Đổi trạng thái mô phỏng (visual/visualNonce) → handle.update.
 *  - Chế độ Hướng dẫn: làm nổi bật dụng cụ của bước hiện tại (useGuidedStore.target); Tự thực hành → không nổi bật.
 *  - Split-Screen, chất lượng đồ họa (trần = "Chất lượng 3D" trong Cài đặt, Tự động → dò theo máy), Debug, Về góc nhìn chuẩn.
 *  - Chạm/kéo thả trong 3D → store.triggerInteraction → thông báo kết quả.
 *  - Khung hình theo tỉ lệ màn hình (core/aspectFraming.ts): khung hẹp hơn tỉ lệ thiết kế của cảnh → lùi camera "nhà" ra xa
 *    (lúc dựng cảnh và mỗi khi đổi kích thước, nếu học sinh chưa tự xoay camera) để dụng cụ không tràn mép.
 *  - Kính VR (WebXR): dò hỗ trợ immersive-vr, đăng kí hàm vào VR của lõi 3D cho nút "Kính VR" (core/xr/xrSupport.ts).
 *  - Giao diện tối: mặt bàn dịu màu (toneBench); Thí nghiệm tự do bàn trống → gợi ý 2 dòng + liên kết hướng dẫn.
 */
import { useEffect, useRef, useState } from 'react';
import { ThreeEngineCore } from './ThreeEngineCore';
import { useLabStore } from '../store/useLabStore';
import { useGuidedStore } from '../store/useGuidedStore';
import { applyAssetOverrides, buildEmptyBenchScene, buildSceneForPlugin, designAspectOf } from '../engines/sceneFactory';
import { toneBench, type SceneHandle } from '../engines/sceneKit';
import { DEFAULT_DESIGN_ASPECT, framingFactor, itemsHome, pulledBackPosition, type ItemSpan } from './aspectFraming';
import { buildSandboxScene, type SandboxSceneHandle } from '../engines/sandboxSceneBuilder';
import { equipmentById } from '../data/equipmentCatalog';
import { equipmentNoteForTrigger, type EquipmentLine } from '../data/equipmentNotes';
import { EquipmentNoteCard } from '../components/EquipmentNoteCard';
import { EQUIP_DRAG_TYPE, takeOut } from '../components/SandboxPanel';
import { getSolver } from '../engines/solverRegistry';
import { generateHiddenParams, mulberry32, sessionSeed } from '../utils/randomizer';
import { APP_CONFIG } from '../config/appConfig';
import { logAction } from '../utils/bugSnapshot';
import { useIsLight } from '../utils/theme';
import { qualityCeiling } from './deviceTier';
import { MotionProbe, noteSceneMotion } from './sceneMotion';
import type { LabPluginDef } from '../types/lab';
import { Box3, Vector3, type Object3D } from 'three';
import { detectXRSupport, registerVrEntry } from './xr/xrSupport';
import { createLabVrBridge } from './xr/labVrBridge';

/** Khoảng mỗi dụng cụ (kể cả nhãn) chiếm trên bàn tự do */
function itemSpans(items: readonly Object3D[]): ItemSpan[] {
  return items.map((o) => {
    const box = new Box3().setFromObject(o);
    const c = box.getCenter(new Vector3());
    return { x: c.x, y: c.y, z: box.max.z, half: (box.max.x - box.min.x) / 2 };
  });
}

// Đã hỏi "Máy đang chậm – chuyển sang Nhẹ?" trong phiên này chưa (chỉ hỏi một lần)
let slowAsked = false;

export function LabCanvasHost({ onContextLost }: { onContextLost: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ThreeEngineCore | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  /** Thẻ chú thích dụng cụ vừa chạm trong cảnh 3D */
  const [noteCard, setNoteCard] = useState<EquipmentLine | null>(null);
  const seenNotes = useRef(new Set<string>());
  /** Các thẻ đã cho cảnh 3D phản ứng (bật đèn...) khi bước được làm bằng nút bấm */
  const reactedRef = useRef(new Set<string>());
  const plugin = useLabStore((s) => s.plugin);
  const visual = useLabStore((s) => s.visual);
  const nonce = useLabStore((s) => s.visualNonce);
  const quality = useLabStore((s) => s.qualityLevel);
  const debug = useLabStore((s) => s.debugMode);
  const split = useLabStore((s) => s.splitScreen);
  const compareId = useLabStore((s) => s.comparePluginId);
  const camNonce = useLabStore((s) => s.cameraResetNonce);
  const camLocked = useLabStore((s) => s.cameraLocked);
  const completed = useLabStore((s) => s.completedSteps);
  const settings = useLabStore((s) => s.settings);
  const plugins = useLabStore((s) => s.plugins);
  const light = useIsLight();
  const sceneNonce = useLabStore((s) => s.sceneNonce);
  const lessonPicked = useLabStore((s) => s.lessonPicked);
  const paused = useLabStore((s) => s.simPaused);
  const stepNonce = useLabStore((s) => s.simStepNonce);
  const cameraView = useLabStore((s) => s.cameraView);
  const sandboxOn = useLabStore((s) => s.sandboxOn);
  const sandboxItems = useLabStore((s) => s.sandboxItems);
  const wasSandbox = useRef(false);
  const sandboxHandle = useRef<SandboxSceneHandle | null>(null);
  /** Vị trí camera thiết kế gốc + tỉ lệ thiết kế của từng cảnh (trước khi lùi theo tỉ lệ khung) */
  const homes = useRef(new WeakMap<SceneHandle, { pos: Vector3; target: Vector3; design: number; items?: ItemSpan[] }>());

  /** Đặt vị trí "nhà" của camera cho cảnh theo tỉ lệ khung hiện tại (resetCamera / góc nhìn chuẩn đều dùng vị trí này) */
  const fitHome = (h: SceneHandle, design = DEFAULT_DESIGN_ASPECT, items?: ItemSpan[]): void => {
    const engine = engineRef.current;
    if (!engine) return;
    let home = homes.current.get(h);
    if (!home) {
      home = { pos: h.cameraPosition.clone(), target: h.cameraTarget.clone(), design, items };
      homes.current.set(h, home);
    }
    if (home.items) {
      const v = itemsHome(home.pos, home.target, engine.camera.aspect, engine.camera.fov, home.items);
      h.cameraPosition.copy(v.position);
      h.cameraTarget.copy(v.target);
      return;
    }
    h.cameraPosition.copy(pulledBackPosition(home.pos, h.cameraTarget, framingFactor(engine.camera.aspect, engine.camera.fov, home.design)));
  };

  /** Khung đổi kích thước: tính lại vị trí "nhà"; camera đang đứng ở nhà cũ (học sinh chưa xoay) → chuyển ngay sang nhà mới */
  const refit = (): void => {
    const engine = engineRef.current;
    const h = engine?.getMainHandle();
    if (!engine || !h) return;
    const before = h.cameraPosition.clone();
    const atHome = engine.isAtHome();
    fitHome(h);
    if (atHome && before.distanceTo(h.cameraPosition) > 0.01) engine.resetCamera(true);
  };

  // Khởi tạo engine một lần
  useEffect(() => {
    if (!ref.current) return;
    const st = useLabStore.getState();
    // Nền mờ của mọi hộp thoại toàn màn hình (ModalShell, ModeChooser…) đều có lớp này; danh sách "sống", đọc mỗi khung không tốn
    const backdrops = document.getElementsByClassName('modal-backdrop');
    const engine = new ThreeEngineCore(
      ref.current,
      {
        onInteract: (tag) => {
          const s0 = useLabStore.getState();
          if (s0.sandboxOn) {
            // Tự do thí nghiệm: chạm = chọn dụng cụ để điều khiển ở bảng bên (không đổi số liệu bài)
            const slot = Number(tag.split(':')[1]);
            const id = s0.sandboxItems[slot] ?? '';
            const def = equipmentById(id);
            if (!def) return;
            s0.selectSandbox(slot);
            if (s0.sandboxSel !== slot) {
              const small = typeof window !== 'undefined' && window.innerWidth < 1024;
              s0.toast('info', small ? `Đã chọn ${def.name} — dùng thanh nút phía trên hoặc mở Tủ dụng cụ.` : `Đã chọn ${def.name} — điều khiển ở bảng bên trái.`);
            }
            logAction('sandbox-touch', id);
            return;
          }
          // Chạm dụng cụ có chú thích → hiện thẻ (không chặn việc làm bước như cũ)
          const note = s0.settings.showEquipNoteOnTouch !== false ? equipmentNoteForTrigger(s0.plugin, tag) : null;
          // Dụng cụ thuộc bước thao tác chỉ tự hiện thẻ một lần mỗi bài (chạm lại để làm thì không che cảnh nữa);
          // dụng cụ chỉ để xem chú thích thì chạm lần nào cũng hiện
          const isStep = s0.plugin.steps.some((x) => x.trigger === tag);
          const seenKey = `${s0.plugin.id}:${tag}`;
          if (note && !(isStep && seenNotes.current.has(seenKey))) {
            seenNotes.current.add(seenKey);
            setNoteCard(note);
          } else setNoteCard(null);
          // Dụng cụ chỉ để xem chú thích (không thuộc bước nào): không báo "chưa tới dụng cụ này"
          if (note && tag !== 'reset' && !s0.plugin.steps.some((x) => x.trigger === tag)) return;
          const r = useLabStore.getState().triggerInteraction(tag);
          useGuidedStore.getState().noteAttempt(r.ok);
          useLabStore.getState().toast(r.ok ? 'success' : 'warning', r.message);
        },
        onFreeMove: (tag, x, y, z) => {
          const s0 = useLabStore.getState();
          if (!s0.sandboxOn) return;
          const r = s0.sandboxPlace(Number(tag.split(':')[1]), x, y, z);
          if (r.message) s0.toast('success', r.message);
        },
        onSnap: (snapId) => {
          const r = useLabStore.getState().triggerInteraction(snapId);
          useGuidedStore.getState().noteAttempt(r.ok);
          useLabStore.getState().toast(r.ok ? 'success' : 'warning', r.message);
        },
        onSlide: (param, value) => {
          const s = useLabStore.getState();
          if (s.sandboxOn) {
            // Kéo bi / cổng quang dọc máng: "sbs:<chỗ>:<khóa>"
            const [, slot, key] = param.split(':');
            if (key) s.sandboxControl(Number(slot), key, value);
            return;
          }
          const def = s.plugin.params.find((x) => x.key === param);
          if (!def) return;
          const snapped = Math.round(value / def.step) * def.step;
          const next = Math.min(def.max, Math.max(def.min, Number(snapped.toFixed(4))));
          if (next !== s.params[param]) s.setParam(param, next);
        },
        onHover: setHover,
        isCovered: () => backdrops.length > 0 || useLabStore.getState().modal === 'teacher',
        onPerf: (p) => useLabStore.getState().setPerf(p),
        onQualityChange: (q) => {
          const s = useLabStore.getState();
          // Chế độ Chân thực: tự hạ FPS chỉ được lùi tới mức 1 (vẫn chân thực, bỏ hậu kì) — không tự rơi về Nhẹ;
          // thay vào đó hỏi người dùng một lần mỗi phiên
          if (s.settings.graphicsQuality === 'high' && q < 1) {
            engineRef.current?.setQuality(1);
            s.setQualityLevel(1);
            if (!slowAsked) {
              slowAsked = true;
              s.toast('warning', 'Máy đang chậm – chuyển sang Nhẹ?', { label: 'Chuyển sang Nhẹ', run: () => useLabStore.getState().updateSettings({ graphicsQuality: 'low' }) });
            }
            return;
          }
          s.setQualityLevel(q);
          logAction('auto-quality', String(q));
        },
        onContextLost: () => {
          logAction('webgl-context-lost');
          onContextLost();
        }
      },
      { quality: qualityCeiling(st.settings.graphicsQuality, st.settings.lowEndGraphics), startQuality: st.qualityLevel, autoAdaptive: st.settings.autoAdaptiveFps, minFps: APP_CONFIG.minFps, highContrast: st.settings.highContrast, light: document.documentElement.classList.contains('theme-light'), showTrail: st.settings.showTrail }
    );
    engineRef.current = engine;
    // Chế độ phát triển: cho phép kiểm tra engine từ DevTools
    if (import.meta.env.DEV) (window as unknown as { __khtnEngine?: ThreeEngineCore }).__khtnEngine = engine;
    // Nút "Kính VR" gọi hàm này (trong sự kiện bấm của người dùng)
    registerVrEntry(async () => {
      const bridge = createLabVrBridge();
      try {
        await engine.enterVR(bridge);
      } catch (e) {
        bridge.dispose();
        throw e;
      }
    });
    void detectXRSupport();
    return () => {
      registerVrEntry(null);
      engine.dispose();
      engineRef.current = null;
    };
  }, [onContextLost]);

  // Đổi bài / vào Tự do thí nghiệm → bỏ thẻ chú thích cũ
  useEffect(() => {
    setNoteCard(null);
  }, [plugin.id, sandboxOn]);

  // Khung đổi kích thước (xoay máy, thu/mở bảng bên, kéo cửa sổ) → khung hình lại theo tỉ lệ mới (sau khi lõi 3D cập nhật camera)
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    let orientTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefit = (): void => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(refit);
    };
    const onOrient = (): void => {
      scheduleRefit();
      if (orientTimer) clearTimeout(orientTimer);
      orientTimer = setTimeout(scheduleRefit, 180);
    };
    const obs = new ResizeObserver(scheduleRefit);
    obs.observe(el);
    window.addEventListener('orientationchange', onOrient);
    return () => {
      cancelAnimationFrame(raf);
      if (orientTimer) clearTimeout(orientTimer);
      window.removeEventListener('orientationchange', onOrient);
      obs.disconnect();
    };
  }, []);

  // Chế độ Tự do thí nghiệm: dựng bàn với dụng cụ đã chọn (giữ góc nhìn khi chỉ thêm/bớt dụng cụ)
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !sandboxOn) return;
    const st = useLabStore.getState();
    const h = buildSandboxScene(sandboxItems, st.sandboxWorld, st.sandboxSel, (dt) => useLabStore.getState().sandboxAdvance(dt));
    sandboxHandle.current = h;
    // Con lắc, quạt, bi lăn… đang chạy → lõi 3D vẽ đủ nhịp
    const probe = new MotionProbe(h.interactive);
    const tick = h.tick.bind(h);
    h.tick = (dt) => {
      tick(dt);
      if (probe.moved(dt)) noteSceneMotion();
    };
    fitHome(h, DEFAULT_DESIGN_ASPECT, itemSpans(h.interactive));
    // Thêm / bớt dụng cụ: giữ góc nhìn học sinh đã tự xoay; còn ở góc nhìn chuẩn thì lướt sang góc thấy đủ dụng cụ
    const atHome = engine.isAtHome();
    engine.setMainScene(h, wasSandbox.current);
    if (wasSandbox.current && atHome && !engine.isAtHome()) engine.resetCamera();
    wasSandbox.current = true;
  }, [sandboxOn, sandboxItems]);

  // Trạng thái mô phỏng đổi (thao tác / thời gian trôi) → cập nhật hình ảnh dụng cụ, không re-render React
  useEffect(() => {
    if (!sandboxOn) {
      sandboxHandle.current = null;
      return;
    }
    return useLabStore.subscribe((s, prev) => {
      // Danh sách dụng cụ đổi → cảnh được dựng lại ở effect trên (đã áp trạng thái mới)
      if (s.sandboxItems !== prev.sandboxItems) return;
      if (s.sandboxWorld !== prev.sandboxWorld || s.sandboxSel !== prev.sandboxSel) sandboxHandle.current?.apply(s.sandboxWorld, s.sandboxSel);
    });
  }, [sandboxOn]);

  // Dựng cảnh chính khi đổi bài (hoặc khi thoát chế độ tự do)
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || sandboxOn) return;
    wasSandbox.current = false;
    // Chưa chọn bài → chỉ bàn trống
    if (!lessonPicked) {
      const bench = buildEmptyBenchScene();
      fitHome(bench);
      engine.setMainScene(bench);
      return;
    }
    const handle = buildSceneForPlugin(plugin);
    fitHome(handle, designAspectOf(plugin));
    engine.setMainScene(handle);
    reactedRef.current = new Set();
    const st = useLabStore.getState();
    handle.update(st.visual, st.visualNonce);
    let cleanup: (() => void) | null = null;
    let alive = true;
    void applyAssetOverrides(handle, plugin).then((c) => {
      if (alive) {
        cleanup = c;
        engine.refresh();
      } else c();
    });
    return () => {
      alive = false;
      cleanup?.();
    };
  }, [plugin, sceneNonce, sandboxOn, lessonPicked]);

  // Cảnh so sánh (split-screen)
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const other: LabPluginDef | undefined = split && compareId ? plugins.find((p) => p.id === compareId) : undefined;
    if (!other) {
      engine.setCompareScene(null);
      return;
    }
    const h = buildSceneForPlugin(other);
    const session = useLabStore.getState().session;
    const hidden = generateHiddenParams(other.hidden, sessionSeed(session?.studentCode ?? 'KHACH', session?.classCode ?? 'TUDO', other.id));
    const params: Record<string, number> = {};
    for (const p of other.params) params[p.key] = p.default;
    try {
      h.update(getSolver(other.solverId).preview({ plugin: other, params, hidden, ppe: { goggles: true, gloves: true, labelCheck: true }, rng: mulberry32(1) }), 0);
    } catch {
      /* bài lỗi công thức vẫn hiển thị mô hình */
    }
    engine.setCompareScene(h);
  }, [split, compareId, plugins]);

  // Bật/tắt chia đôi màn hình: mỗi nửa hẹp lại → khung hình lại (kích thước khung chứa không đổi nên ResizeObserver không báo)
  useEffect(() => {
    refit();
  }, [split, compareId]);

  // Giao diện tối: mặt bàn xám dịu (không trắng lóa); dựng lại cảnh / đổi giao diện đều áp lại
  useEffect(() => {
    const engine = engineRef.current;
    const dark = !light && !settings.highContrast;
    for (const h of [engine?.getMainHandle(), engine?.getCompareHandle()]) if (h) toneBench(h.root, dark);
    engine?.refresh();
  }, [light, settings.highContrast, plugin, sceneNonce, sandboxOn, sandboxItems, lessonPicked, split, compareId, plugins]);

  useEffect(() => {
    if (useLabStore.getState().sandboxOn) return;
    engineRef.current?.getMainHandle()?.update(visual, nonce);
    engineRef.current?.refresh();
  }, [visual, nonce]);

  useEffect(() => {
    engineRef.current?.setQuality(quality);
  }, [quality]);

  // Đổi "Chất lượng 3D" trong Cài đặt → đổi trần để Auto-FPS không tăng quá mức người dùng chọn (hoặc mức tự dò)
  useEffect(() => {
    engineRef.current?.setOptions({ quality: qualityCeiling(settings.graphicsQuality, settings.lowEndGraphics) });
  }, [settings.graphicsQuality, settings.lowEndGraphics]);

  useEffect(() => {
    engineRef.current?.setOptions({ autoAdaptive: settings.autoAdaptiveFps, highContrast: settings.highContrast, light, showTrail: settings.showTrail });
  }, [settings.autoAdaptiveFps, settings.highContrast, light, settings.showTrail]);

  useEffect(() => {
    engineRef.current?.setDebug(debug);
  }, [debug]);

  useEffect(() => {
    if (camNonce > 0) engineRef.current?.resetCamera();
  }, [camNonce]);

  useEffect(() => {
    engineRef.current?.setCameraLocked(camLocked);
  }, [camLocked, sceneNonce]);

  useEffect(() => {
    engineRef.current?.setPaused(paused);
  }, [paused, sceneNonce, plugin]);

  useEffect(() => {
    if (stepNonce > 0) engineRef.current?.stepSimulation(0.1);
  }, [stepNonce]);

  useEffect(() => {
    if (cameraView.nonce > 0) engineRef.current?.setView(cameraView.kind, cameraView.tag);
  }, [cameraView]);

  // Bước "snap" được hoàn thành bằng nút → gắn vật tự động; bước "click" → cho cảnh phản ứng
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || sandboxOn) return;
    const snapIds = new Set(engine.getMainHandle()?.snapPoints.map((s) => s.id) ?? []);
    for (const s of plugin.steps) {
      if (!completed.includes(s.id) || !s.trigger) continue;
      if (snapIds.has(s.trigger)) engine.autoSnap(s.trigger);
      else if (s.action === 'click' && !reactedRef.current.has(s.trigger)) {
        reactedRef.current.add(s.trigger);
        engine.getMainHandle()?.react?.(s.trigger);
      }
    }
  }, [completed, plugin, sandboxOn]);

  // Làm nổi bật dụng cụ của bước hướng dẫn hiện tại (điểm gắn → vật cần kéo vào); không có ở chế độ Tự thực hành
  const guideTarget = useGuidedStore((s) => s.target);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const tag = !sandboxOn && lessonPicked && guideTarget?.startsWith('scene:') ? guideTarget.slice('scene:'.length) : null;
    const sp = engine.getMainHandle()?.snapPoints.find((s) => s.id === tag);
    engine.setHighlightTag(sp ? sp.accepts : tag);
  }, [guideTarget, plugin, sceneNonce, sandboxOn, lessonPicked]);

  return (
    <div className="relative h-full w-full touch-none select-none">
      <div
        ref={ref}
        className="h-full w-full touch-none select-none"
        onDragOver={(e) => {
          // Thả thẻ dụng cụ từ tủ vào khung 3D (chỉ ở chế độ Thí nghiệm tự do)
          if (sandboxOn && e.dataTransfer.types.includes(EQUIP_DRAG_TYPE)) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
          }
        }}
        onDrop={(e) => {
          const id = e.dataTransfer.getData(EQUIP_DRAG_TYPE);
          const def = equipmentById(id);
          if (!sandboxOn || !def) return;
          e.preventDefault();
          takeOut(def, engineRef.current?.groundPoint(e.clientX, e.clientY) ?? undefined);
        }}
      />
      {noteCard && !sandboxOn && <EquipmentNoteCard note={noteCard} onClose={() => setNoteCard(null)}
        onNeverShow={() => {
          useLabStore.getState().updateSettings({ showEquipNoteOnTouch: false });
          setNoteCard(null);
        }} />}
      {hover && (
        <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-slate-900/85 px-3 py-1 text-sm text-white shadow">
          {hover}
        </div>
      )}
      {/* Thí nghiệm tự do, bàn trống: gợi ý ngắn (không chặn kéo thả — chỉ liên kết nhận chạm); biến mất khi có dụng cụ đầu tiên */}
      {sandboxOn && sandboxItems.length === 0 && (
        <div className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center p-4">
          <div className="max-w-xs rounded-xl border border-slate-700 bg-slate-900/85 px-4 py-3 text-center text-sm text-slate-100 shadow-lg" role="note">
            <p className="font-semibold">Bàn thí nghiệm đang trống</p>
            <p className="mt-0.5 text-slate-300 lg:hidden">Bấm nút “Tủ dụng cụ” ở góc dưới để chọn dụng cụ “Ra bàn”.</p>
            <p className="mt-0.5 hidden text-slate-300 lg:block">Bấm “Ra bàn” trên một dụng cụ trong tủ, hoặc kéo thẻ thả vào đây.</p>
            <button type="button" className="pointer-events-auto mt-1.5 min-h-[32px] text-xs font-semibold text-lab-400 underline underline-offset-2" onClick={() => useLabStore.getState().openModal('guide')}>
              Xem hướng dẫn Thí nghiệm tự do
            </button>
          </div>
        </div>
      )}
      {split && (
        <>
          <div className="pointer-events-none absolute inset-y-0 left-1/2 w-0.5 bg-white/40" aria-hidden="true" />
          <span className="chip pointer-events-none absolute left-2 top-2 z-10 block max-w-[calc(50%-1rem)] truncate bg-slate-900/90 text-slate-100" title={plugin.shortTitle}>Bên trái: {plugin.shortTitle} (đang làm)</span>
          <label className="absolute left-[calc(50%+0.5rem)] top-2 z-10 flex max-w-[calc(50%-1rem)] flex-col items-start gap-1 rounded-lg bg-slate-900/90 px-2 py-1 text-xs text-slate-100">
            <span className="whitespace-nowrap">Bên phải (chỉ xem):</span>
            <select className="input w-full max-w-[14rem] truncate py-0.5 text-xs" value={compareId ?? ''} onChange={(e) => useLabStore.getState().setSplitScreen(true, e.target.value)} aria-label="Chọn bài hiển thị bên phải">
              {plugins.filter((p) => p.id !== plugin.id).map((p) => (
                <option key={p.id} value={p.id}>{p.shortTitle}</option>
              ))}
            </select>
          </label>
        </>
      )}
    </div>
  );
}
