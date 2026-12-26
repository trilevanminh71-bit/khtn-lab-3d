/** Đồ giả tối thiểu để chạy lõi 3D / bộ dựng cảnh trong Node (không có DOM, không có WebGL). Chỉ dùng cho kiểm thử. */
import { vi } from 'vitest';

/** Canvas 2D giả: mọi lệnh vẽ không làm gì, đo chữ trả bề rộng cố định */
function fakeCanvas(): unknown {
  const gradient = { addColorStop: () => undefined };
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (t, k: string) =>
      k in t ? t[k] : k === 'measureText' ? () => ({ width: 100 }) : k.startsWith('create') ? () => gradient : () => undefined
  });
  return { width: 1, height: 1, style: {}, getContext: () => ctx };
}

export function installFakeDom(): void {
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false, createElement: () => fakeCanvas() }));
  vi.stubGlobal('window', Object.assign(new EventTarget(), { innerWidth: 390, innerHeight: 844, devicePixelRatio: 2, setInterval: () => 1 }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      disconnect(): void {}
    }
  );
}

/** Phần tử canvas của renderer giả: nhận sự kiện, có kích thước điện thoại */
export function fakeElement(): HTMLCanvasElement {
  const el = new EventTarget() as unknown as Record<string, unknown>;
  Object.assign(el, {
    style: {},
    width: 390,
    height: 600,
    clientWidth: 390,
    clientHeight: 600,
    setAttribute: () => undefined,
    remove: () => undefined,
    setPointerCapture: () => undefined,
    releasePointerCapture: () => undefined,
    getRootNode: () => globalThis.document,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 600 })
  });
  el.ownerDocument = globalThis.document;
  return el as unknown as HTMLCanvasElement;
}
