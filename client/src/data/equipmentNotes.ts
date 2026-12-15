/**
 * data/equipmentNotes.ts — Danh sách "Dụng cụ & trang bị (chú thích)" của một bài.
 * Đầu vào: plugin (LabPluginDef). Đầu ra: danh sách mục {name, role, purpose, caution?, ppe?}.
 *  - Ưu tiên plugin.equipmentNotes (viết riêng cho bài);
 *  - Nếu thiếu: lấy các dụng cụ trong tủ dụng cụ (equipmentCatalog) có `lessons` chứa id bài
 *    (tên + mô tả; kèm đồ bảo hộ cần có).
 * Hàm thuần, không phụ thuộc giao diện nên kiểm thử được.
 */
import type { LabPluginDef, PpeItem } from '../types/lab';
import { EQUIPMENT } from './equipmentCatalog';

export interface EquipmentLine {
  name: string;
  /** Chức năng */
  role: string;
  /** Tác dụng trong thí nghiệm (chỉ có với chú thích viết riêng cho bài) */
  purpose?: string;
  /** Lưu ý */
  caution?: string;
  /** Đồ bảo hộ cần có khi dùng (từ tủ dụng cụ) */
  ppe: PpeItem[];
  /** Thẻ vật thể 3D (nhiều thẻ cách nhau dấu phẩy) — chạm vật đó trong cảnh thì hiện thẻ chú thích */
  trigger?: string;
}

export function equipmentLinesFor(plugin: LabPluginDef): EquipmentLine[] {
  if (plugin.equipmentNotes && plugin.equipmentNotes.length > 0) {
    return plugin.equipmentNotes.map((n) => ({ name: n.name, role: n.role, purpose: n.purpose.trim() ? n.purpose : undefined, caution: n.caution?.trim() ? n.caution : undefined, ppe: [], ...(n.trigger ? { trigger: n.trigger } : {}) }));
  }
  return EQUIPMENT.filter((e) => e.lessons.includes(plugin.id)).map((e) => ({ name: e.name, role: e.description, ppe: e.ppe }));
}

/**
 * Tìm chú thích dụng cụ ứng với thẻ vật thể 3D vừa chạm (vd. "tube" → ống thủy tinh).
 * Chỉ dùng chú thích viết riêng có `trigger`; bài không khai báo trigger thì trả null (không đoán).
 */
export function equipmentNoteForTrigger(plugin: LabPluginDef, tag: string): EquipmentLine | null {
  if (!tag || !plugin.equipmentNotes) return null;
  const idx = plugin.equipmentNotes.findIndex((n) => n.trigger?.split(',').map((t) => t.trim()).includes(tag));
  if (idx < 0) return null;
  const n = plugin.equipmentNotes[idx];
  return { name: n.name, role: n.role, purpose: n.purpose.trim() ? n.purpose : undefined, caution: n.caution?.trim() ? n.caution : undefined, ppe: [], trigger: n.trigger };
}
