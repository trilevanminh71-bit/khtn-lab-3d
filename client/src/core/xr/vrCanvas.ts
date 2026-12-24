/**
 * core/xr/vrCanvas.ts — Vẽ chữ tiếng Việt lên canvas để hiển thị trong kính VR (nhãn HTML không hiện được trong WebXR).
 *
 *  - ensureVrFonts(): chờ font đóng gói (Inter, Be Vietnam Pro, JetBrains Mono — bộ Latin + tiếng Việt) tải xong
 *    bằng document.fonts.load trước khi vẽ, để dấu tiếng Việt không rơi về font hệ thống. Quá 2,5 s → vẽ luôn.
 *  - VrPanel: mặt bảng điều khiển (canvas → CanvasTexture trên mặt phẳng), vẽ theo bố cục thuần ở vrPanelLayout.
 *  - VrTextSprite: nhãn chữ nổi (tên dụng cụ đang trỏ, thông báo) luôn quay về phía người xem.
 */
import * as THREE from 'three';
import { canvasText } from '../canvasI18n';
import { FONT_BODY, PANEL_H, PANEL_W, PANEL_WIDTH_M, hitTest, layoutPanel, uvToPixel, type MeasureFn, type PanelElement, type VrActionId, type VrPanelState } from './vrPanelLayout';

let fontsReady: Promise<void> | null = null;

/** Nạp font cho canvas (canvas không tự kích hoạt tải font như chữ HTML) */
export function ensureVrFonts(): Promise<void> {
  if (fontsReady) return fontsReady;
  const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
  if (!fonts || typeof fonts.load !== 'function') {
    fontsReady = Promise.resolve();
    return fontsReady;
  }
  const sample = 'Tiếng Việt: Đo, Ghi vào bảng ạ ỹ ữ 0123';
  const loads = ['400 30px "Inter"', '600 30px "Inter"', '700 30px "Inter"', '700 40px "Be Vietnam Pro"', '500 28px "JetBrains Mono"'].map((f) =>
    fonts.load(f, sample).then(
      () => undefined,
      () => undefined
    )
  );
  const timeout = new Promise<void>((resolve) => {
    setTimeout(resolve, 2500);
  });
  fontsReady = Promise.race([Promise.all(loads).then(() => undefined), timeout]);
  return fontsReady;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Bảng điều khiển trong VR */
export class VrPanel {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly tex: THREE.CanvasTexture;
  private elements: PanelElement[] = [];
  private key = '';
  private hover: VrActionId | null = null;
  private flash: { id: VrActionId; until: number } | null = null;
  private fontsLoaded = false;
  private readonly measure: MeasureFn;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = PANEL_W;
    this.canvas.height = PANEL_H;
    this.ctx = this.canvas.getContext('2d') as CanvasRenderingContext2D;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    const h = (PANEL_WIDTH_M * PANEL_H) / PANEL_W;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(PANEL_WIDTH_M, h), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, toneMapped: false, side: THREE.DoubleSide }));
    this.mesh.name = 'vr-panel';
    this.mesh.renderOrder = 10;
    this.measure = (text, size, weight, font) => {
      this.ctx.font = `${weight} ${size}px ${font}`;
      return this.ctx.measureText(text).width;
    };
    void ensureVrFonts().then(() => {
      this.fontsLoaded = true;
      this.key = '';
    });
  }

  /** Vẽ lại khi trạng thái / nút đang trỏ đổi */
  update(state: VrPanelState): void {
    const now = performance.now();
    const fl = this.flash && this.flash.until > now ? this.flash.id : null;
    const key = `${canvasText('Thoát VR')}|${JSON.stringify(state)}|${this.hover ?? ''}|${fl ?? ''}|${this.fontsLoaded}`;
    if (key === this.key) return;
    this.key = key;
    this.elements = layoutPanel(state, this.measure, canvasText);
    this.draw(fl);
  }

  setHover(id: VrActionId | null): void {
    this.hover = id;
  }

  /** Nhấp nháy nút vừa bấm (phản hồi thị giác) */
  pressed(id: VrActionId): void {
    this.flash = { id, until: performance.now() + 220 };
  }

  /** uv của điểm tia laser chạm mặt bảng → nút */
  actionAt(uv: THREE.Vector2): VrActionId | null {
    const p = uvToPixel(uv.x, uv.y);
    return hitTest(this.elements, p.x, p.y);
  }

  private draw(flashId: VrActionId | null): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, PANEL_W, PANEL_H);
    ctx.textBaseline = 'middle';
    for (const e of this.elements) {
      if (e.kind === 'box' || e.kind === 'button') {
        const hovered = e.kind === 'button' && e.enabled && e.action === this.hover;
        const flashed = e.kind === 'button' && e.action === flashId;
        roundRect(ctx, e.x, e.y, e.w, e.h, e.kind === 'button' ? 18 : 28);
        ctx.fillStyle = flashed ? '#facc15' : hovered ? '#334155' : e.bg ?? 'transparent';
        if (e.kind === 'button' && !e.enabled) ctx.globalAlpha = 0.55;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.lineWidth = hovered ? 6 : 3;
        ctx.strokeStyle = hovered ? '#facc15' : e.border ?? 'transparent';
        ctx.stroke();
      }
      if (!e.lines.length) continue;
      ctx.font = `${e.weight} ${e.size}px ${e.font}`;
      ctx.fillStyle = e.kind === 'button' && e.action === flashId ? '#0f172a' : e.color;
      const lh = Math.round(e.size * 1.3);
      const total = e.lines.length * lh;
      e.lines.forEach((line, i) => {
        if (e.kind === 'text') {
          ctx.textAlign = 'left';
          ctx.fillText(line, e.x, e.y + lh * i + lh / 2);
        } else {
          ctx.textAlign = e.align === 'center' ? 'center' : 'left';
          const tx = e.align === 'center' ? e.x + e.w / 2 : e.x + 16;
          ctx.fillText(line, tx, e.y + (e.h - total) / 2 + lh * i + lh / 2);
        }
      });
    }
    this.tex.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.tex.dispose();
  }
}

/** Nhãn chữ nổi (sprite) cao `heightM` đơn vị, tự co bề ngang theo độ dài chữ */
export class VrTextSprite {
  readonly sprite: THREE.Sprite;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly tex: THREE.CanvasTexture;
  private text = '';
  private color = '';

  constructor(private readonly heightM: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024;
    this.canvas.height = 128;
    this.ctx = this.canvas.getContext('2d') as CanvasRenderingContext2D;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthTest: false, toneMapped: false }));
    this.sprite.renderOrder = 20;
    this.sprite.visible = false;
    void ensureVrFonts().then(() => {
      const t = this.text;
      this.text = '';
      if (t) this.set(t, this.color);
    });
  }

  set(text: string, color = '#0f172a'): void {
    if (text === this.text && color === this.color) return;
    this.text = text;
    this.color = color;
    const ctx = this.ctx;
    const size = 52;
    const font = `600 ${size}px ${FONT_BODY}`;
    ctx.font = font;
    const maxW = this.canvas.width - 48;
    let shown = canvasText(text);
    while (shown.length > 1 && ctx.measureText(shown).width > maxW) shown = shown.slice(0, -2) + '…';
    const w = Math.min(this.canvas.width, Math.ceil(ctx.measureText(shown).width) + 48);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    roundRect(ctx, (this.canvas.width - w) / 2, 8, w, this.canvas.height - 16, 40);
    ctx.fillStyle = 'rgba(15,23,42,0.88)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = color === '#0f172a' ? '#5eead4' : color;
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(shown, this.canvas.width / 2, this.canvas.height / 2 + 2);
    this.tex.needsUpdate = true;
    this.sprite.scale.set((this.heightM * this.canvas.width) / this.canvas.height, this.heightM, 1);
  }

  dispose(): void {
    this.sprite.material.dispose();
    this.tex.dispose();
  }
}
