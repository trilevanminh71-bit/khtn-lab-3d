/**
 * components/SandboxPanel.tsx — "Thí nghiệm tự do": tủ dụng cụ + bàn thí nghiệm 3D.
 *  - Tủ chia ngăn: Vật lí, Hóa học, Sinh học, Bảo hộ (PPE) + ô tìm nhanh theo tên (tìm trong mọi ngăn).
 *  - Thẻ gọn: tên, 1 dòng mô tả, nút "Ra bàn" / "Thêm" / "Cất"; kéo thẻ thả thẳng vào khung 3D.
 *  - Dễ nhận biết món đang dùng: thẻ tô xanh + nhãn "Trên bàn: số k" (trùng số trên nhãn 3D, bấm để chọn món đó);
 *    ngăn tủ hiện số món đang trên bàn; danh sách bàn đánh số tròn, món đang chọn tô nổi.
 *  - Bàn: chạm chọn dụng cụ → điều khiển như đồ thật, di chuyển/lắp ghép (SandboxControls).
 *  - Kiểm tra nhẹ nhàng: cặp dụng cụ không nên để gần nhau, bảo hộ còn thiếu → nhắc, KHÔNG chặn.
 *  - Không tạo số liệu đo, không tính vào bài nộp; "Làm bài tập" quay về bài chính thức (số liệu giữ nguyên).
 *  - Bấm môn học trên thanh trên cùng khi đang ở chế độ này → mở đúng ngăn tủ của môn đó (không mở danh sách bài).
 */
import { useEffect, useState } from 'react';
import { ArrowLeft, Atom, Boxes, CircleCheck, Dna, FlaskConical, Glasses, GripVertical, Hand, Plus, Search, ShieldCheck, Tag, TriangleAlert, Undo2, X } from 'lucide-react';
import { useLabStore } from '../store/useLabStore';
import { useIsTouchOrMobile } from '../utils/mobile';
import {
  EQUIPMENT,
  equipmentById,
  SANDBOX_SLOTS,
  sandboxConflicts,
  sandboxMissingPpe,
  type EquipmentDef
} from '../data/equipmentCatalog';
import { PPE_INFO } from '../data/ppeInfo';
import type { PpeItem, SubjectId } from '../types/lab';
import { SandboxAlerts, SandboxItemControls, SandboxTimeBar } from './SandboxControls';
import { SandboxScenarios } from './SandboxScenarios';

type Drawer = SubjectId | 'ppe';

/** Kiểu dữ liệu kéo thả thẻ dụng cụ → khung 3D */
export const EQUIP_DRAG_TYPE = 'application/x-khtn-equipment';

const PPE_NAME: Record<PpeItem, string> = { goggles: PPE_INFO.goggles.name, gloves: PPE_INFO.gloves.name, labelCheck: PPE_INFO.labelCheck.name };
const PPE_DESC: Record<PpeItem, string> = { goggles: PPE_INFO.goggles.short, gloves: PPE_INFO.gloves.short, labelCheck: PPE_INFO.labelCheck.short };
const PPE_ICON: Record<PpeItem, typeof Glasses> = { goggles: Glasses, gloves: Hand, labelCheck: Tag };
const DRAWERS: Array<{ key: Drawer; label: string; Icon: typeof Atom }> = [
  { key: 'physics', label: 'Vật lí', Icon: Atom },
  { key: 'chemistry', label: 'Hóa học', Icon: FlaskConical },
  { key: 'biology', label: 'Sinh học', Icon: Dna },
  { key: 'ppe', label: 'Bảo hộ', Icon: ShieldCheck }
];

const st = useLabStore.getState;

/** Lấy dụng cụ ra bàn (kèm nhắc an toàn / bảo hộ nhẹ nhàng) */
export function takeOut(e: EquipmentDef, at?: { x: number; z: number }): void {
  const before = st().sandboxItems;
  const r = st().addSandboxItem(e.id, at);
  if (!r.ok) {
    st().toast('warning', r.message);
    return;
  }
  st().toast(
    'success',
    r.message.startsWith('Đã lắp')
      ? `${e.name}: ${r.message}`
      : `Đã đưa ${e.name} ra bàn — chạm để điều khiển, kéo để di chuyển.`
  );
  const c = sandboxConflicts([...before, e.id]).find((x) => x.a === e.id || x.b === e.id);
  if (c) st().toast('warning', `Lưu ý an toàn: ${c.reason}`);
  const need = e.ppe.filter((k) => !st().ppe[k]);
  if (need.length)
    st().toast(
      'info',
      `Khi dùng ${e.name} nên có: ${need.map((k) => PPE_NAME[k].toLowerCase()).join(', ')} (ngăn Bảo hộ).`
    );
}

/** Chọn món thứ `slot` trên bàn (mở bảng điều khiển) và cuộn tới danh sách bàn */
function focusSlot(slot: number): void {
  st().selectSandbox(slot);
  document.querySelector('[data-sandbox-bench]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/** Số món đang trên bàn thuộc một ngăn tủ */
function drawerCount(drawer: Drawer, items: string[]): number {
  return items.filter((id) => {
    const e = equipmentById(id);
    if (!e) return false;
    return drawer === 'ppe' ? e.category === 'safety' : e.category !== 'safety' && e.subjects.includes(drawer);
  }).length;
}

function putBack(id: string): void {
  const items = st().sandboxItems;
  const i = items.lastIndexOf(id);
  if (i < 0) return;
  st().removeSandboxItem(i);
  st().toast('info', `Đã cất ${equipmentById(id)?.name ?? id} vào tủ.`);
}

export function SandboxPanel({ onCloseSheet }: { onCloseSheet?: () => void }) {
  const plugin = useLabStore((s) => s.plugin);
  const items = useLabStore((s) => s.sandboxItems);
  const ppe = useLabStore((s) => s.ppe);
  const sel = useLabStore((s) => s.sandboxSel);
  const isTouchOrMobile = useIsTouchOrMobile();
  const [drawer, setDrawer] = useState<Drawer>(plugin.subject);
  const [q, setQ] = useState('');
  const query = q.trim().toLowerCase();

  // Nút môn học trên thanh trên cùng (Navbar mở danh sách bài) → ở chế độ tự do thì lọc tủ theo môn thay vì mở danh sách bài
  useEffect(() => {
    return useLabStore.subscribe((s, prev) => {
      if (!s.sandboxOn || s.modal !== 'lessons' || prev.modal === 'lessons') return;
      setDrawer(s.pickerSubject);
      setQ('');
      s.closeModal();
    });
  }, []);

  const list = EQUIPMENT.filter((e) =>
    query
      ? e.name.toLowerCase().includes(query) || e.id.includes(query)
      : drawer === 'ppe'
        ? e.category === 'safety'
        : e.category !== 'safety' && e.subjects.includes(drawer)
  );
  const ppeList = (Object.keys(PPE_NAME) as PpeItem[]).filter((k) =>
    query ? PPE_NAME[k].toLowerCase().includes(query) : drawer === 'ppe'
  );
  const conflicts = sandboxConflicts(items);
  const missing = sandboxMissingPpe(items, ppe);
  const full = items.length >= SANDBOX_SLOTS;

  return (
    <div className="flex min-h-0 flex-1 flex-col" aria-label="Thí nghiệm tự do – Tủ dụng cụ">
      <div className="space-y-1.5 border-b border-slate-700 p-2">
        <div className="flex items-center gap-1.5">
          <Boxes size={18} className="text-lab-400" />
          <h2 className="flex-1 text-sm font-bold">Thí nghiệm tự do</h2>
          <button
            className="btn min-h-[44px] px-2.5 text-xs"
            onClick={() => st().setSandbox(false)}
            title="Sang chế độ Làm bài tập (số liệu bài đã ghi vẫn giữ nguyên)"
          >
            <ArrowLeft size={14} /> Làm bài tập
          </button>
          {onCloseSheet && (
            <button
              type="button"
              className="btn-ghost min-h-[44px] min-w-[44px] p-2"
              onClick={onCloseSheet}
              aria-label="Đóng tủ dụng cụ"
              title="Đóng"
            >
              <X size={18} />
            </button>
          )}
        </div>
        <p className="rounded bg-sky-900/40 p-1.5 text-[11px] leading-snug text-sky-100">
          {isTouchOrMobile ? (
            <>Bấm <b>"Ra bàn"</b> để đặt dụng cụ; chạm dụng cụ trên bàn để <b>Nâng / Hạ / Xoay / Xóa</b>.</>
          ) : (
            <>Bấm <b>"Ra bàn"</b> hoặc kéo thẻ vào khung 3D; kéo để di chuyển, <b>Shift</b> để nâng/hạ.</>
          )}
          <br />
          Rót hóa chất: mở nắp chai rồi chọn cốc. <b>Không tính điểm.</b>{' '}
          <button type="button" className="underline underline-offset-2 hover:text-white" onClick={() => st().openModal('guide')}>
            Xem hướng dẫn
          </button>
        </p>
      </div>

      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {items.length > 0 && <SandboxTimeBar />}
        <SandboxAlerts />

        {/* Bàn thí nghiệm */}
        <section aria-label="Dụng cụ trên bàn" data-sandbox-bench>
          <div className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-300">
            <span>
              Trên bàn: {items.length}/{SANDBOX_SLOTS}
            </span>
            {items.length > 0 && (
              <button className="text-slate-400 underline hover:text-slate-200" onClick={() => st().clearSandbox()}>
                Cất hết vào tủ
              </button>
            )}
          </div>
          {items.length > 0 && (
            <p className="mb-1 text-[11px] text-slate-400">Số tròn trùng với số trên nhãn dụng cụ trong khung 3D. Bấm tên để điều khiển.</p>
          )}
          {items.length === 0 ? (
            <p className="rounded border border-dashed border-slate-600 p-2 text-center text-xs text-slate-400">
              Bàn đang trống — lấy dụng cụ từ tủ bên dưới.
            </p>
          ) : (
            <ol className="space-y-1">
              {items.map((id, i) => {
                const e = equipmentById(id);
                if (!e) return null;
                return (
                  <li
                    key={`${id}-${i}`}
                    className={`rounded-lg border p-1.5 text-sm ${sel === i ? 'border-sky-400 bg-sky-900/30 ring-1 ring-sky-400/60' : 'border-emerald-700/60 bg-emerald-950/20'}`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${sel === i ? 'bg-sky-500 text-white' : 'bg-emerald-700 text-white'}`}
                        title={`Số ${i + 1} — trùng số trên nhãn của dụng cụ trong khung 3D`}
                        aria-hidden="true"
                      >
                        {i + 1}
                      </span>
                      <button
                        className={`min-w-0 flex-1 truncate text-left hover:text-white ${sel === i ? 'font-semibold text-sky-100' : ''}`}
                        aria-expanded={sel === i}
                        onClick={() => st().selectSandbox(sel === i ? null : i)}
                        title={sel === i ? 'Thu gọn điều khiển' : 'Chọn để điều khiển'}
                      >
                        {sel === i ? '▾ ' : '▸ '}
                        {e.name}
                      </button>
                      <button
                        className="btn min-h-[44px] min-w-[44px] px-2 text-xs lg:min-h-[34px] lg:min-w-0"
                        onClick={() => st().removeSandboxItem(i)}
                        aria-label={`Cất ${e.name} vào tủ`}
                        title="Cất vào tủ"
                      >
                        <Undo2 size={13} /> Cất
                      </button>
                    </div>
                    {sel === i && <SandboxItemControls slot={i} />}
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {/* Kiểm tra an toàn nhẹ nhàng */}
        {(conflicts.length > 0 || missing.length > 0) && (
          <section
            className="space-y-1 rounded-lg border border-amber-500/60 bg-amber-900/30 p-2 text-xs text-amber-100"
            role="status"
          >
            {conflicts.map((c) => (
              <p key={`${c.a}|${c.b}`}>
                <TriangleAlert size={14} className="mr-1 inline shrink-0 align-[-2px]" aria-hidden="true" /><b>{equipmentById(c.a)?.name}</b> và <b>{equipmentById(c.b)?.name}</b>: {c.reason}
              </p>
            ))}
            {missing.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span><Hand size={14} className="mr-1 inline align-[-2px]" aria-hidden="true" />Nên có thêm:</span>
                {missing.map((k) => {
                  const Icon = PPE_ICON[k];
                  return (
                    <button
                      key={k}
                      className="btn min-h-[30px] px-2 text-xs"
                      onClick={() => st().togglePpe(k)}
                      title={`Dùng ${PPE_NAME[k].toLowerCase()}`}
                    >
                      <Icon size={12} /> {PPE_NAME[k]}
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Tủ dụng cụ */}
        <section aria-label="Tủ dụng cụ" className="space-y-1.5">
          <h3 className="text-xs font-semibold text-slate-300">Tủ dụng cụ</h3>
          <label className="relative block">
            <Search size={14} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              className="input py-1.5 pl-7 text-sm"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm nhanh theo tên (cốc, burette, kính…)"
              aria-label="Tìm dụng cụ theo tên"
            />
          </label>
          {!query && (
            <div className="grid grid-cols-4 gap-1" role="tablist" aria-label="Ngăn tủ">
              {DRAWERS.map(({ key, label, Icon }) => {
                const n = drawerCount(key, items) + (key === 'ppe' ? (Object.keys(PPE_NAME) as PpeItem[]).filter((k) => ppe[k]).length : 0);
                return (
                  <button
                    key={key}
                    role="tab"
                    aria-selected={drawer === key}
                    className={`btn relative min-h-[44px] min-w-[44px] flex-col gap-0 px-1 py-0.5 text-[11px] ${drawer === key ? 'border-lab-400 bg-lab-700 text-white' : ''}`}
                    onClick={() => setDrawer(key)}
                    title={n ? `${n} món của ngăn ${label} đang dùng` : `Ngăn ${label}`}
                  >
                    <Icon size={15} /> {label}
                    {n > 0 && (
                      <span className="absolute -right-1 -top-1.5 grid h-4 min-w-[16px] place-items-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold text-white" aria-label={`${n} đang dùng`}>
                        {n}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
          {list.length === 0 && ppeList.length === 0 && (
            <p className="p-2 text-center text-xs text-slate-400">Không có dụng cụ phù hợp.</p>
          )}
          <ul className="space-y-1">
            {ppeList.map((k) => {
              const Icon = PPE_ICON[k];
              return (
                <li
                  key={k}
                  className={`flex items-center gap-2 rounded-lg border p-1.5 text-sm ${ppe[k] ? 'border-l-4 border-emerald-500 bg-emerald-900/30' : 'border-slate-700'}`}
                >
                  <Icon size={16} className={`shrink-0 ${ppe[k] ? 'text-emerald-300' : 'text-slate-300'}`} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold leading-tight">{PPE_NAME[k]}</p>
                    {ppe[k] ? (
                      <p className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-1.5 py-px text-[11px] font-semibold text-white">
                        <CircleCheck size={11} aria-hidden="true" /> Đang dùng
                      </p>
                    ) : (
                      <p className="line-clamp-2 text-[11px] text-slate-400 sm:line-clamp-1">{PPE_DESC[k]}</p>
                    )}
                  </div>
                  <button
                    className={`${ppe[k] ? 'btn' : 'btn-primary'} min-h-[44px] min-w-[44px] shrink-0 px-2 text-xs lg:min-h-[34px] lg:min-w-0`}
                    onClick={() => st().togglePpe(k)}
                  >
                    {ppe[k] ? 'Tháo' : 'Dùng'}
                  </button>
                </li>
              );
            })}
            {list.map((e) => {
              const slots = items.flatMap((x, k) => (x === e.id ? [k] : []));
              const count = slots.length;
              return (
                <li
                  key={e.id}
                  draggable={!full}
                  onDragStart={(ev) => {
                    ev.dataTransfer.setData(EQUIP_DRAG_TYPE, e.id);
                    ev.dataTransfer.setData('text/plain', e.name);
                    ev.dataTransfer.effectAllowed = 'copy';
                  }}
                  className={`flex items-center gap-1.5 rounded-lg border p-1.5 text-sm ${count ? 'border-l-4 border-emerald-500 bg-emerald-900/30' : 'border-slate-700'} ${full ? '' : 'cursor-grab'}`}
                  title={`${e.description}${full ? '' : ' — kéo thả vào khung 3D để đặt đúng chỗ'}`}
                >
                  <GripVertical size={14} className="shrink-0 text-slate-500" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold leading-tight">{e.name}</p>
                    {count > 0 ? (
                      <div className="mt-0.5 flex flex-wrap items-center gap-1">
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-1.5 py-px text-[11px] font-semibold text-white">
                          <CircleCheck size={11} aria-hidden="true" /> Trên bàn
                        </span>
                        {slots.map((k) => (
                          <button
                            key={k}
                            className={`rounded-full border px-1.5 py-px text-[11px] font-semibold ${sel === k ? 'border-sky-400 bg-sky-600 text-white' : 'border-emerald-500 text-emerald-200 hover:bg-emerald-800'}`}
                            onClick={() => focusSlot(k)}
                            title={`Chọn dụng cụ số ${k + 1} trên bàn để điều khiển`}
                            aria-label={`Chọn ${e.name} số ${k + 1} trên bàn`}
                          >
                            số {k + 1}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="line-clamp-2 text-[11px] text-slate-400 sm:line-clamp-1">{e.description}</p>
                    )}
                  </div>
                  {count > 0 && (
                    <button
                      className="btn min-h-[44px] min-w-[44px] shrink-0 px-2 text-xs lg:min-h-[34px] lg:min-w-0"
                      onClick={() => putBack(e.id)}
                      aria-label={`Cất ${e.name} vào tủ`}
                    >
                      <Undo2 size={13} /> Cất
                    </button>
                  )}
                  <button
                    className="btn-primary min-h-[44px] min-w-[44px] shrink-0 px-2 text-xs lg:min-h-[34px] lg:min-w-0"
                    onClick={() => takeOut(e)}
                    disabled={full}
                    title={full ? `Bàn đã đủ ${SANDBOX_SLOTS} dụng cụ` : count ? 'Đưa thêm 1 cái nữa ra bàn' : 'Đưa ra bàn'}
                    aria-label={`Đưa ${e.name} ra bàn`}
                  >
                    <Plus size={13} /> {count ? 'Thêm' : 'Ra bàn'}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
        <SandboxScenarios />
      </div>
    </div>
  );
}
