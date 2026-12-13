/**
 * components/SandboxScenarios.tsx — Lưu & chia sẻ kịch bản "Thí nghiệm tự do".
 * Lưu cách bày dụng cụ hiện tại (dụng cụ, vị trí, lắp ghép) trên máy; mở lại; chia sẻ bằng mã QR hoặc đường link `#sb=…`
 * (quét bằng camera điện thoại hoặc bằng "Thu bài QR" là mở đúng bàn thí nghiệm). Dán mã/link để mở kịch bản người khác gửi.
 */
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, FolderOpen, QrCode, Save, Share2, Trash2, X } from 'lucide-react';
import { useLabStore } from '../store/useLabStore';
import {
  decodeScenario,
  deleteScenario,
  loadSavedScenarios,
  saveScenario,
  scenarioCodeFrom,
  scenarioUrl,
  type SandboxScenario
} from '../utils/sandboxScenario';
import { accountIdOf } from '../utils/accountKey';

const st = useLabStore.getState;

export function SandboxScenarios() {
  const items = useLabStore((s) => s.sandboxItems);
  const world = useLabStore((s) => s.sandboxWorld);
  const [name, setName] = useState('');
  // Kịch bản đã lưu tách theo từng tài khoản học sinh
  const account = useLabStore((s) => accountIdOf(s.session));
  const [saved, setSaved] = useState<SandboxScenario[]>(() => loadSavedScenarios(account));
  useEffect(() => {
    setSaved(loadSavedScenarios(account));
  }, [account]);
  const [share, setShare] = useState<{ sc: SandboxScenario; url: string; img: string } | null>(null);
  const [paste, setPaste] = useState('');

  useEffect(() => {
    if (!share || share.img) return;
    let alive = true;
    QRCode.toDataURL(share.url, { errorCorrectionLevel: 'M', margin: 2, width: 280 })
      .then((img) => {
        if (alive) setShare((s) => (s ? { ...s, img } : s));
      })
      .catch(() => st().toast('warning', 'Không tạo được mã QR — vẫn có thể sao chép đường link.'));
    return () => {
      alive = false;
    };
  }, [share]);

  const current = (): SandboxScenario => ({
    name: name.trim() || `Bàn thí nghiệm ${new Date().toLocaleDateString('vi-VN')}`,
    items,
    pos: world.pos,
    links: world.links
  });
  const doSave = (): void => {
    if (!items.length) return st().toast('info', 'Bàn đang trống — lấy dụng cụ ra bàn trước rồi mới lưu.');
    const sc = current();
    if (!saveScenario(account, sc)) return st().toast('warning', 'Trình duyệt chặn bộ nhớ (chế độ ẩn danh?) — dùng "Chia sẻ" để lấy mã QR.');
    setSaved(loadSavedScenarios(account));
    setName('');
    st().toast('success', `Đã lưu kịch bản "${sc.name}".`);
  };
  const doShare = (sc: SandboxScenario): void => setShare({ sc, url: scenarioUrl(sc, window.location.href), img: '' });
  const open = (sc: SandboxScenario): void => {
    const r = st().loadSandboxScenario(sc);
    st().toast(r.ok ? 'success' : 'warning', r.message);
  };
  const openPasted = (): void => {
    const code = scenarioCodeFrom(paste.trim()) ?? paste.trim();
    const sc = decodeScenario(code);
    if (!sc) return st().toast('warning', 'Mã kịch bản không hợp lệ — kiểm tra lại đường link hoặc mã.');
    setPaste('');
    open(sc);
  };
  const copy = (text: string): void => {
    navigator.clipboard
      ?.writeText(text)
      .then(() => st().toast('success', 'Đã sao chép đường link kịch bản.'))
      .catch(() => st().toast('info', 'Không sao chép tự động được — hãy bôi đen đường link và sao chép.'));
  };

  return (
    <section aria-label="Kịch bản thí nghiệm" className="space-y-1.5 rounded-lg border border-slate-700 p-2 text-xs">
      <p className="flex items-center gap-1 font-semibold text-slate-200">
        <Share2 size={14} aria-hidden="true" /> Kịch bản: lưu & chia sẻ cách bày bàn
      </p>
      <div className="flex gap-1">
        <input
          className="input min-w-0 flex-1 py-1.5 text-xs"
          placeholder="Tên kịch bản (vd: Đun nước bằng đèn cồn)"
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          aria-label="Tên kịch bản"
        />
        <button className="btn min-h-[34px] px-2 text-xs" onClick={doSave} disabled={!items.length} title="Lưu dụng cụ, vị trí và cách lắp ghép hiện tại trên máy này">
          <Save size={13} /> Lưu
        </button>
        <button className="btn min-h-[34px] px-2 text-xs" onClick={() => doShare(current())} disabled={!items.length} title="Tạo mã QR / đường link để bạn khác mở đúng bàn thí nghiệm này">
          <QrCode size={13} /> Chia sẻ
        </button>
      </div>
      {saved.length > 0 && (
        <ul className="space-y-1">
          {saved.map((sc) => (
            <li key={sc.name} className="flex items-center gap-1 rounded bg-slate-950/60 px-1.5 py-1">
              <span className="min-w-0 flex-1 truncate" title={sc.name}>
                {sc.name} <span className="text-slate-400">({sc.items.length} dụng cụ)</span>
              </span>
              <button className="btn min-h-[28px] px-1.5 text-[11px]" onClick={() => open(sc)} aria-label={`Mở kịch bản ${sc.name}`} title="Mở">
                <FolderOpen size={12} />
              </button>
              <button className="btn min-h-[28px] px-1.5 text-[11px]" onClick={() => doShare(sc)} aria-label={`Chia sẻ kịch bản ${sc.name}`} title="Chia sẻ QR">
                <QrCode size={12} />
              </button>
              <button
                className="btn min-h-[28px] px-1.5 text-[11px]"
                onClick={() =>
                  st().askConfirm({
                    title: 'Xóa kịch bản?',
                    message: `Xóa kịch bản "${sc.name}" khỏi máy này. Không thể hoàn tác.`,
                    confirmLabel: 'Xóa',
                    onConfirm: () => {
                      deleteScenario(account, sc.name);
                      setSaved(loadSavedScenarios(account));
                    }
                  })
                }
                aria-label={`Xóa kịch bản ${sc.name}`}
                title="Xóa"
              >
                <Trash2 size={12} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-1">
        <input
          className="input min-w-0 flex-1 py-1.5 text-xs"
          placeholder="Dán đường link / mã kịch bản bạn gửi"
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
          aria-label="Mã hoặc đường link kịch bản"
        />
        <button className="btn min-h-[34px] px-2 text-xs" onClick={openPasted} disabled={!paste.trim()}>
          Mở
        </button>
      </div>
      {share && (
        <div className="rounded-lg border border-emerald-600/60 bg-slate-950/80 p-2" role="dialog" aria-label="Chia sẻ kịch bản">
          <div className="mb-1 flex items-center gap-1">
            <b className="flex-1 truncate">Chia sẻ: {share.sc.name}</b>
            <button className="rounded p-1 hover:bg-slate-800" onClick={() => setShare(null)} aria-label="Đóng chia sẻ">
              <X size={14} />
            </button>
          </div>
          {share.img ? (
            <img src={share.img} alt={`Mã QR kịch bản ${share.sc.name}`} className="mx-auto w-48 rounded bg-white p-1" />
          ) : (
            <p className="py-6 text-center text-slate-400">Đang tạo mã QR…</p>
          )}
          <p className="mt-1 text-[10px] text-slate-400">Bạn khác quét bằng camera điện thoại (hoặc "Thu bài QR" trong ứng dụng) là mở đúng bàn thí nghiệm này.</p>
          <div className="mt-1 flex gap-1">
            <input className="input min-w-0 flex-1 py-1 font-mono text-[10px]" readOnly value={share.url} aria-label="Đường link kịch bản" onFocus={(e) => e.target.select()} />
            <button className="btn min-h-[30px] px-2 text-[11px]" onClick={() => copy(share.url)}>
              <Copy size={12} /> Sao chép
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
