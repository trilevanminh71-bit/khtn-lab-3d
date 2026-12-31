/**
 * utils/openScenarioLink.ts — Mở kịch bản Thí nghiệm tự do từ đường link chia sẻ `#sb=…` (không cần đăng nhập).
 * Đầu vào: mã kịch bản. Đầu ra: bàn trong link được bày ra; nếu đang có bàn (trên màn hình hoặc đã tự lưu) thì hỏi
 * trước, vì bàn trong link sẽ thay nó.
 */
import { useLabStore } from '../store/useLabStore';
import { accountIdOf } from './accountKey';
import { loadSandboxTable } from './sandboxAutosave';
import { decodeScenario, type SandboxScenario } from './sandboxScenario';

function load(sc: SandboxScenario): void {
  const st = useLabStore.getState();
  st.closeLobby();
  st.setModeChooser(false);
  const r = st.loadSandboxScenario(sc);
  st.toast(r.ok ? 'success' : 'warning', r.message);
}

export function openScenarioLink(code: string): void {
  const sc = decodeScenario(code);
  const st = useLabStore.getState();
  if (!sc) {
    st.toast('warning', 'Đường link kịch bản bị lỗi hoặc không đầy đủ.');
    return;
  }
  const count = st.sandboxItems.length || loadSandboxTable(accountIdOf(st.session)).items.length;
  if (!count) {
    load(sc);
    return;
  }
  st.askConfirm({
    title: `Mở bàn "${sc.name}"?`,
    message: `Bàn em đang bày (${count} món) sẽ được cất vào tủ và thay bằng bàn trong link. Muốn giữ thì bấm Hủy, vào Thí nghiệm tự do "Lưu vào máy" rồi mở lại link.`,
    confirmLabel: 'Mở bàn này',
    onConfirm: () => load(sc)
  });
}
