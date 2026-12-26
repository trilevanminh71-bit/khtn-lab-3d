/**
 * Tính màu theo đúng CSS thật của ứng dụng (index.css qua Tailwind + theme.css) trong Node, không cần trình duyệt.
 * Đầu vào: lớp trên <html>, chuỗi phần tử cha → con (mỗi phần tử là danh sách lớp). Đầu ra: giá trị thuộc tính thắng trong thứ tự ưu tiên.
 */
import { readFileSync } from 'node:fs';
import postcss, { type Rule } from 'postcss';
import tailwindcss from 'tailwindcss';

interface Decl {
  parts: string[];
  spec: number;
  order: number;
  important: boolean;
  value: string;
}
export type Rgba = [number, number, number, number];

export class CssCascade {
  private readonly byProp = new Map<string, Decl[]>();

  static async load(): Promise<CssCascade> {
    const css = await postcss([tailwindcss({ config: './tailwind.config.js' })]).process(readFileSync('src/index.css', 'utf8'), { from: 'src/index.css' });
    const c = new CssCascade();
    const root = postcss.parse(css.css + readFileSync('src/styles/theme.css', 'utf8'));
    let order = 0;
    root.walkRules((rule: Rule) => {
      if (rule.parent?.type === 'atrule') return; // @media, @keyframes
      for (const selector of rule.selectors) {
        const parts = selector.split(/\s+(?![^(]*\))/);
        if (parts.some((p) => !/^(?:[a-z]*|:root|\*)(?:\.(?:\\.|[\w-])+|:not\(\.(?:\\.|[\w-])+\)|#[\w-]+|::placeholder)*$/.test(p))) continue;
        const spec = (selector.match(/#/g)?.length ?? 0) * 10000 + (selector.replace(/\\./g, '').match(/\.|:root/g)?.length ?? 0) * 100 + parts.filter((p) => /^[a-z]/.test(p)).length;
        rule.walkDecls((d) => {
          const prop = d.prop === 'background' ? 'background-color' : d.prop;
          const list = c.byProp.get(prop) ?? [];
          list.push({ parts, spec, order: order++, important: !!d.important, value: d.value });
          c.byProp.set(prop, list);
        });
      }
    });
    return c;
  }

  private static hit(part: string, tag: string, classes: string[]): boolean {
    if (/[#]|::/.test(part)) return false;
    const t = /^[a-z]+/.exec(part)?.[0];
    if (t && t !== tag) return false;
    if (part.startsWith(':root') && tag !== 'html') return false;
    if (part.startsWith('*')) return false;
    const names = (s: string): string[] => [...s.matchAll(/\.((?:\\.|[\w-])+)/g)].map((m) => m[1].replace(/\\/g, ''));
    const nots = [...part.matchAll(/:not\(([^)]*)\)/g)].flatMap((m) => names(m[1]));
    return names(part.replace(/:not\([^)]*\)/g, '')).every((n) => classes.includes(n)) && !nots.some((n) => classes.includes(n));
  }

  /** Giá trị thắng của thuộc tính trên phần tử cuối trong chain (chain[0] là <html>) */
  value(prop: string, chain: string[][]): string | null {
    const tagOf = (i: number): string => (i === 0 ? 'html' : i === 1 ? 'body' : 'div');
    const last = chain.length - 1;
    let best: Decl | null = null;
    for (const d of this.byProp.get(prop) ?? []) {
      if (!CssCascade.hit(d.parts[d.parts.length - 1], tagOf(last), chain[last])) continue;
      let i = last - 1;
      let ok = true;
      for (let p = d.parts.length - 2; p >= 0 && ok; p--) {
        while (i >= 0 && !CssCascade.hit(d.parts[p], tagOf(i), chain[i])) i--;
        ok = i >= 0;
        i--;
      }
      if (!ok) continue;
      if (!best || Number(d.important) - Number(best.important) || d.spec - best.spec || d.order - best.order) {
        const cmp = best ? Number(d.important) - Number(best.important) || d.spec - best.spec || d.order - best.order : 1;
        if (cmp > 0) best = d;
      }
    }
    return best?.value ?? null;
  }

  private rgba(value: string, chain: string[][]): Rgba | null {
    let v = value.trim();
    const variable = /^var\((--[\w-]+)/.exec(v);
    if (variable) v = this.value(variable[1], [chain[0]]) ?? '';
    if (v === 'transparent') return [0, 0, 0, 0];
    const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v)?.[1];
    if (hex) {
      const h = hex.length === 3 ? [...hex].map((x) => x + x).join('') : hex;
      return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1) as Rgba;
    }
    const m = /^rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)(?:\s*[/,]\s*([\d.]+|var\(.*\)))?\)$/.exec(v);
    if (!m) return null;
    return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined || m[4].startsWith('var') ? 1 : Number(m[4])];
  }

  /** Tỉ lệ tương phản chữ / nền (WCAG 2.1) của phần tử cuối trong chain, nền trong suốt được trộn với nền phía dưới */
  contrast(chain: string[][]): number {
    let bg: Rgba = [255, 255, 255, 1];
    let color: Rgba = [0, 0, 0, 1];
    for (let i = 1; i < chain.length; i++) {
      const sub = chain.slice(0, i + 1);
      const b = this.rgba(this.value('background-color', sub) ?? 'transparent', sub);
      if (b) bg = over(b, bg);
      const c = this.value('color', sub);
      const parsed = c ? this.rgba(c, sub) : null;
      if (parsed) color = parsed;
    }
    return ratio(over(color, bg), bg);
  }
}

function over(a: Rgba, b: Rgba): Rgba {
  return [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1) as Rgba;
}

function ratio(a: Rgba, b: Rgba): number {
  const lum = (c: Rgba): number => {
    const [r, g, bl] = c.slice(0, 3).map((x) => (x / 255 <= 0.03928 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
