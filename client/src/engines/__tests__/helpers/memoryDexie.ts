/**
 * Bản thay thế Dexie chạy trong bộ nhớ cho kiểm thử (Node không có IndexedDB). Chỉ có phần offline/db.ts và Cổng giáo viên dùng.
 * Giữ hai tính chất quan trọng: khóa duy nhất (&uid) và giao dịch — lỗi giữa chừng thì hoàn lại mọi bảng.
 * Dùng: vi.mock('dexie', () => import('./helpers/memoryDexie')).
 */
type Row = Record<string, unknown>;
type Change = Row | ((r: Row) => void);

export class MemoryTable {
  rows: Row[] = [];
  private next = 1;
  readonly pk: string;
  private readonly auto: boolean;
  private readonly unique: string[];
  constructor(schema: string) {
    const [pk, ...rest] = schema.split(',').map((x) => x.trim());
    this.auto = pk.startsWith('++');
    this.pk = pk.replace(/^\+\+|^&/, '');
    this.unique = rest.filter((x) => x.startsWith('&')).map((x) => x.slice(1));
  }
  private insert(value: object): unknown {
    const r = structuredClone(value) as Row;
    if (r[this.pk] === undefined && this.auto) r[this.pk] = this.next++;
    for (const k of [this.pk, ...this.unique]) if (this.rows.some((x) => x[k] === r[k])) throw new Error(`ConstraintError: ${k}`);
    this.rows.push(r);
    return r[this.pk];
  }
  async add(value: object): Promise<unknown> {
    return this.insert(value);
  }
  async bulkAdd(values: object[]): Promise<void> {
    for (const v of values) this.insert(v);
  }
  async put(value: object): Promise<unknown> {
    const key = (value as Row)[this.pk];
    this.rows = this.rows.filter((r) => r[this.pk] !== key || key === undefined);
    return this.insert(value);
  }
  async get(key: unknown): Promise<Row | undefined> {
    return structuredClone(this.rows.find((r) => r[this.pk] === key));
  }
  async update(key: unknown, change: Row): Promise<number> {
    return this.where(this.pk).equals(key).modify(change);
  }
  async delete(key: unknown): Promise<void> {
    await this.bulkDelete([key]);
  }
  async bulkDelete(keys: unknown[]): Promise<void> {
    this.rows = this.rows.filter((r) => !keys.includes(r[this.pk]));
  }
  async clear(): Promise<void> {
    this.rows = [];
  }
  async count(): Promise<number> {
    return this.rows.length;
  }
  async toArray(): Promise<Row[]> {
    return structuredClone(this.rows);
  }
  where(key: string) {
    return {
      equals: (v: unknown) => {
        const hit = (): Row[] => this.rows.filter((r) => r[key] === v);
        return {
          first: async () => structuredClone(hit()[0]),
          toArray: async () => structuredClone(hit()),
          count: async () => hit().length,
          delete: async () => {
            const gone = hit();
            this.rows = this.rows.filter((r) => !gone.includes(r));
            return gone.length;
          },
          modify: async (change: Change) => {
            for (const r of hit()) typeof change === 'function' ? change(r) : Object.assign(r, structuredClone(change));
            return hit().length;
          }
        };
      }
    };
  }
}

export default class MemoryDexie {
  constructor(readonly name: string) {}
  private tables(): MemoryTable[] {
    return Object.values(this).filter((x): x is MemoryTable => x instanceof MemoryTable);
  }
  version() {
    const chain = {
      stores: (schema: Record<string, string>) => {
        for (const [k, v] of Object.entries(schema)) (this as unknown as Record<string, MemoryTable>)[k] = new MemoryTable(v);
        return chain;
      },
      upgrade: () => chain
    };
    return chain;
  }
  async transaction<T>(_mode: string, ...args: unknown[]): Promise<T> {
    const before = this.tables().map((t) => [t, structuredClone(t.rows)] as const);
    try {
      return await (args[args.length - 1] as () => Promise<T>)();
    } catch (e) {
      for (const [t, rows] of before) t.rows = rows;
      throw e;
    }
  }
}
