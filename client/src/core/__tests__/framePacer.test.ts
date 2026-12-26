/**
 * F1 — nhịp khung hình: đứng yên khoảng 30 khung/giây, thao tác / hoạt cảnh đủ nhịp, bị che thì không vẽ nhưng mô phỏng vẫn chạy,
 * kính VR không bao giờ bị giảm nhịp, thời gian bị giảm nhịp không làm Auto-FPS hạ mức.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { AutoQuality } from '../autoQuality';
import { FramePacer, type FrameSituation } from '../framePacer';
import { MotionProbe, sceneMotionCount } from '../sceneMotion';
import { Anim } from '../../engines/sceneKit';
import { SoftPlace } from '../../engines/labEquipment';

const idle: FrameSituation = { presenting: false, animating: false, covered: false };

/** Giả lập `seconds` giây trên màn hình hz; trả về số khung chạy / vẽ / đủ nhịp mỗi giây */
function rate(p: FramePacer, hz: number, seconds: number, s: FrameSituation, from = 0): { run: number; draw: number; full: number } {
  const n = { run: 0, draw: 0, full: 0 };
  for (let i = 0; i < hz * seconds; i++) {
    const f = p.plan(from + (i * 1000) / hz, s);
    if (f.run) n.run++;
    if (f.draw) n.draw++;
    if (f.full) n.full++;
  }
  return { run: n.run / seconds, draw: n.draw / seconds, full: n.full / seconds };
}

describe('F1 — nhịp khung hình', () => {
  it.each([60, 75, 90, 120, 144, 165, 240])('màn hình %i Hz, đứng yên → 30–38 khung/giây', (hz) => {
    const r = rate(new FramePacer(), hz, 10, idle);
    expect(r.draw).toBeGreaterThanOrEqual(29);
    expect(r.draw).toBeLessThanOrEqual(38);
    expect(r.full).toBe(0);
  });

  it('có hoạt cảnh hoặc vừa thao tác → đủ nhịp, hết thì về 30', () => {
    const p = new FramePacer();
    expect(rate(p, 120, 1, { ...idle, animating: true }).draw).toBe(120);
    p.wake(1000, 500);
    expect(rate(p, 120, 0.5, idle, 1000).draw).toBe(120);
    expect(rate(p, 120, 2, idle, 1600).draw).toBeLessThan(38);
  });

  it('bị hộp thoại che → không vẽ nhưng mô phỏng vẫn chạy ~30 nhịp/giây, kể cả khi có hoạt cảnh', () => {
    const p = new FramePacer();
    rate(p, 60, 1, idle);
    const r = rate(p, 60, 4, { ...idle, covered: true, animating: true }, 1000);
    expect(r.draw).toBe(0);
    expect(r.full).toBe(0);
    expect(r.run).toBeGreaterThanOrEqual(29);
  });

  it('cảnh đổi khi đang bị che → vẽ bù vài khung rồi dừng', () => {
    const p = new FramePacer();
    rate(p, 60, 1, idle);
    p.invalidate();
    expect(rate(p, 60, 1, { ...idle, covered: true }, 1000).draw).toBe(3);
    expect(rate(p, 60, 1, { ...idle, covered: true }, 2000).draw).toBe(0);
  });

  it('kính VR → luôn đủ nhịp, kể cả khi trang phẳng có hộp thoại', () => {
    expect(rate(new FramePacer(), 90, 5, { presenting: true, animating: false, covered: true })).toEqual({ run: 90, draw: 90, full: 90 });
  });
});

describe('F1 — nguồn báo chuyển động', () => {
  it('hoạt cảnh đo (Anim) và đặt vật (SoftPlace) báo khi đang chạy, im khi xong', () => {
    const a = new Anim();
    a.start(100);
    let c = sceneMotionCount();
    a.tick(0.05);
    expect(sceneMotionCount()).toBeGreaterThan(c);
    a.tick(1);
    c = sceneMotionCount();
    a.tick(0.05);
    expect(sceneMotionCount()).toBe(c);
    const o = new THREE.Object3D();
    const s = new SoftPlace(o);
    o.position.x = 1;
    s.tick(0.05);
    expect(sceneMotionCount()).toBeGreaterThan(c);
    s.tick(1);
    s.tick(1);
    c = sceneMotionCount();
    s.tick(0.05);
    expect(sceneMotionCount()).toBe(c);
  });

  it('MotionProbe: thấy con lắc đang đung đưa, bỏ qua vật đứng yên và trôi rất chậm', () => {
    const root = new THREE.Group();
    const pivot = new THREE.Group();
    root.add(pivot);
    const probe = new MotionProbe([root]);
    expect(probe.moved(1 / 30)).toBe(false);
    pivot.rotation.z = 0.05;
    expect(probe.moved(1 / 30)).toBe(true);
    expect(probe.moved(1 / 30)).toBe(false);
    pivot.rotation.z += 0.004;
    expect(probe.moved(1 / 30)).toBe(false);
  });
});

describe('F1 — Auto-FPS và thời gian giảm nhịp', () => {
  const s = { level: 1, ceiling: 2, minFps: 28, emergency: false };

  it('sau khi đổi bài cần đo một lúc rồi thôi; đang ở trần thì đo ngắn hơn', () => {
    const measure = (level: number): number => {
      const q = new AutoQuality({ highRetired: false });
      let t = 0;
      // 45 FPS: không tăng, không hạ
      while (q.wantsSamples({ ...s, level }) && t < 60) {
        q.frame(1 / 45, { ...s, level });
        t += 1 / 45;
      }
      return t;
    };
    expect(measure(1)).toBeGreaterThan(10);
    expect(measure(1)).toBeLessThan(15);
    expect(measure(2)).toBeLessThan(7);
  });

  it('máy 60 FPS lên được Cao ngay trong khoảng đo đầu, không cần học sinh thao tác', () => {
    const q = new AutoQuality({ highRetired: false });
    let up = false;
    while (q.wantsSamples(s) && !up) up = q.frame(1 / 60, s) === 'up';
    expect(up).toBe(true);
  });
});
