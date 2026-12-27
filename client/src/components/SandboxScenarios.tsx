/**
 * components/SandboxScenarios.tsx — "Lưu & gửi bàn thí nghiệm" của Thí nghiệm tự do.
 * Đầu vào : dụng cụ đang trên bàn (vị trí, cách lắp ghép) từ store; tài khoản học sinh đang đăng nhập.
 * Đầu ra  : 3 việc rõ ràng cho người mới nhìn là dùng được:
 *   1) Lưu bàn này  — lưu cách bày trên máy (tối đa 12 bàn / tài khoản) hoặc gửi cho bạn bằng mã QR / đường link `#sb=…`;
 *   2) Bàn đã lưu   — Mở lại / Gửi / Xóa từng bàn;
 *   3) Mở bàn bạn gửi — dán đường link hoặc mã nhận được (Zalo, Messenger…).
 * Chỉ lưu dụng cụ, vị trí và lắp ghép (không lưu hóa chất đã rót, không tạo số liệu, không tính điểm).
 * Mở một bàn khác khi bàn hiện tại đang có dụng cụ → hỏi lại trước khi thay.
 */
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { ChevronDown, Copy, Download, FolderOpen, HelpCircle, Link2, QrCode, Save, Trash2, X } from 'lucide-react';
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
import { isolate, NO_I18N } from '../i18n/userText';

const st = useLabStore.getState;

/** Tiêu đề nhỏ có số thứ tự cho từng việc */
function StepTitle({ n, children }: { n: number; children: string }) {
  return (
    <p className="flex items-center gap-1.5 font-semibold text-slate-200">
      <span className="grid h-4 w-4 place-items-center rounded-full bg-emerald-700 text-[10px] text-white" aria-hidden="true">
        {n}
      </span>
      {children}
    </p>
  );
}

export function SandboxScenarios() {
  const items = useLabStore((s) => s.sandboxItems);
  const world = useLabStore((s) => s.sandboxWorld);
  const [name, setName] = useState('');
  // Bàn đã lưu tách theo từng tài khoản học sinh
  const account = useLabStore((s) => accountIdOf(s.session));
  const [saved, setSaved] = useState<SandboxScenario[]>(() => loadSavedScenarios(account));
  useEffect(() => {
    setSaved(loadSavedScenarios(account));
  }, [account]);
  const [share, setShare] = useState<{ sc: SandboxScenario; url: string; img: string } | null>(null);
  const [paste, setPaste] = useState('');
  const [help, setHelp] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);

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

  const empty = items.length === 0;
  const current = (): SandboxScenario => ({
    name: name.trim() || `Bàn thí nghiệm ${new Date().toLocaleDateString('vi-VN')}`,
    items,
    pos: world.pos,
    links: world.links
  });
  const doSave = (): void => {
    if (empty) return st().toast('info', 'Bàn đang trống — bấm "Ra bàn" ở tủ dụng cụ phía trên trước rồi mới lưu.');
    const sc = current();
    const overwrite = saved.some((x) => x.name === sc.name);
    if (!saveScenario(account, sc)) return st().toast('warning', 'Trình duyệt chặn bộ nhớ (chế độ ẩn danh?) — hãy bấm "Gửi" để lấy đường link giữ lại.');
    setSaved(loadSavedScenarios(account));
    setName('');
    st().toast('success', overwrite ? `Đã cập nhật bàn "${isolate(sc.name)}".` : `Đã lưu bàn "${isolate(sc.name)}" — xem ở mục 2.`);
  };
  const doShare = (sc: SandboxScenario): void => setShare({ sc, url: scenarioUrl(sc, window.location.href), img: '' });
  const load = (sc: SandboxScenario): void => {
    const r = st().loadSandboxScenario(sc);
    st().toast(r.ok ? 'success' : 'warning', r.message);
  };
  /** Mở bàn khác: nếu bàn hiện tại đang có dụng cụ thì hỏi lại (bàn hiện tại sẽ bị thay) */
  const open = (sc: SandboxScenario): void => {
    if (empty) return load(sc);
    st().askConfirm({
      title: `Mở bàn "${isolate(sc.name)}"?`,
      message: `Dụng cụ đang bày trên bàn (${items.length} món) sẽ được cất vào tủ và thay bằng bàn này. Muốn giữ bàn hiện tại thì bấm Hủy rồi "Lưu vào máy" trước.`,
      confirmLabel: 'Mở bàn này',
      onConfirm: () => load(sc)
    });
  };
  const openPasted = (): void => {
    const code = scenarioCodeFrom(paste.trim()) ?? paste.trim();
    const sc = decodeScenario(code);
    if (!sc) return st().toast('warning', 'Đường link / mã không đúng — hãy sao chép lại đầy đủ từ tin nhắn bạn gửi.');
    setPaste('');
    open(sc);
  };
  const copy = (text: string): void => {
    navigator.clipboard
      ?.writeText(text)
      .then(() => st().toast('success', 'Đã sao chép — dán vào Zalo / Messenger để gửi cho bạn.'))
      .catch(() => st().toast('info', 'Không sao chép tự động được — hãy bôi đen đường link và sao chép.'));
  };

  return (
    <section aria-label="Lưu và gửi bàn thí nghiệm" className="space-y-2.5 rounded-lg border border-slate-700 p-2 text-xs">
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1 text-sm font-semibold text-slate-100">
            <Save size={14} aria-hidden="true" /> Lưu & gửi bàn thí nghiệm
          </p>
          <p className="text-[11px] text-slate-400">Giữ lại cách em bày dụng cụ để lần sau mở lại ngay, hoặc gửi cho bạn bè cùng làm.</p>
        </div>
        <button
          className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          onClick={() => setHelp((h) => !h)}
          aria-expanded={help}
          aria-label="Cách dùng"
          title="Cách dùng"
        >
          <HelpCircle size={15} />
        </button>
      </div>

      {help && (
        <ul className="list-disc space-y-0.5 rounded bg-slate-950/70 p-2 pl-5 text-[11px] text-slate-300">
          <li>Bày dụng cụ lên bàn, lắp ghép xong → đặt tên → bấm <b>Lưu vào máy</b>.</li>
          <li>Lần sau vào mục <b>2. Bàn đã lưu</b> bấm <b>Mở</b> là bàn được bày lại y như cũ.</li>
          <li>Bấm <b>Gửi cho bạn</b> để có mã QR / đường link; bạn quét hoặc bấm link là thấy đúng bàn đó, không cần đăng nhập.</li>
          <li>Chỉ lưu dụng cụ, vị trí và cách lắp — hóa chất đã rót, số đo không được lưu. Không tính điểm.</li>
          <li>Bàn đã lưu chỉ nằm trên máy này; sang máy khác thì dùng đường link.</li>
        </ul>
      )}

      {/* 1) Lưu bàn đang bày */}
      <div className="space-y-1">
        <StepTitle n={1}>Lưu bàn đang bày</StepTitle>
        {empty ? (
          <p className="rounded bg-slate-950/60 px-2 py-1.5 text-slate-400">Bàn đang trống — bấm <b>Ra bàn</b> ở tủ dụng cụ phía trên, bày xong quay lại đây để lưu.</p>
        ) : (
          <>
            <input
              className="input w-full py-1.5 text-xs"
              placeholder="Đặt tên, vd: Đun nước bằng đèn cồn (không bắt buộc)"
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') doSave();
              }}
              aria-label="Tên bàn thí nghiệm"
            />
            <div className="grid grid-cols-2 gap-1">
              <button className="btn btn-primary min-h-[36px] justify-center px-2 text-xs" onClick={doSave} title="Lưu dụng cụ, vị trí và cách lắp ghép hiện tại trên máy này">
                <Download size={13} /> Lưu vào máy
              </button>
              <button className="btn min-h-[36px] justify-center px-2 text-xs" onClick={() => doShare(current())} title="Tạo mã QR / đường link để bạn khác mở đúng bàn thí nghiệm này">
                <QrCode size={13} /> Gửi cho bạn
              </button>
            </div>
            <p className="text-[10px] text-slate-500">{items.length} dụng cụ trên bàn sẽ được lưu cùng vị trí và cách lắp ghép.</p>
          </>
        )}
      </div>

      {/* 2) Bàn đã lưu */}
      <div className="space-y-1">
        <StepTitle n={2}>{`Bàn đã lưu (${saved.length}/12)`}</StepTitle>
        {saved.length === 0 ? (
          <p className="px-1 text-slate-500">Chưa có bàn nào. Bàn em lưu ở mục 1 sẽ hiện ở đây.</p>
        ) : (
          <ul className="space-y-1">
            {saved.map((sc) => (
              <li key={sc.name} className="flex items-center gap-1 rounded bg-slate-950/60 px-1.5 py-1">
                <span className="min-w-0 flex-1 truncate" title={isolate(sc.name)}>
                  <b className="font-medium text-slate-100" {...NO_I18N}>{sc.name}</b> <span className="text-slate-400">· {sc.items.length} dụng cụ</span>
                </span>
                <button className="btn min-h-[30px] px-2 text-[11px]" onClick={() => open(sc)} aria-label={`Mở bàn ${isolate(sc.name)}`} title="Bày lại bàn này">
                  <FolderOpen size={12} /> Mở
                </button>
                <button className="btn min-h-[30px] px-1.5 text-[11px]" onClick={() => doShare(sc)} aria-label={`Gửi bàn ${isolate(sc.name)}`} title="Gửi cho bạn (mã QR / đường link)">
                  <QrCode size={12} />
                </button>
                <button
                  className="btn min-h-[30px] px-1.5 text-[11px]"
                  onClick={() =>
                    st().askConfirm({
                      title: 'Xóa bàn đã lưu?',
                      message: `Xóa "${isolate(sc.name)}" khỏi máy này. Không thể hoàn tác (đường link đã gửi cho bạn vẫn mở được).`,
                      confirmLabel: 'Xóa',
                      onConfirm: () => {
                        deleteScenario(account, sc.name);
                        setSaved(loadSavedScenarios(account));
                      }
                    })
                  }
                  aria-label={`Xóa bàn ${isolate(sc.name)}`}
                  title="Xóa"
                >
                  <Trash2 size={12} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 3) Mở bàn bạn gửi */}
      <div className="space-y-1">
        <button
          className="flex w-full items-center gap-1.5 text-left"
          onClick={() => setReceiveOpen((o) => !o)}
          aria-expanded={receiveOpen}
        >
          <span className="grid h-4 w-4 place-items-center rounded-full bg-emerald-700 text-[10px] font-semibold text-white" aria-hidden="true">
            3
          </span>
          <span className="flex-1 font-semibold text-slate-200">Mở bàn bạn gửi cho em</span>
          <ChevronDown size={14} className={`text-slate-400 transition-transform ${receiveOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        {receiveOpen && (
          <>
            <p className="text-[11px] text-slate-400">Nhận được đường link qua Zalo / Messenger? Bấm thẳng vào link là mở. Nếu không bấm được thì sao chép rồi dán vào đây:</p>
            <div className="flex gap-1">
              <input
                className="input min-w-0 flex-1 py-1.5 text-xs"
                placeholder="Dán đường link bạn gửi vào đây"
                value={paste}
                onChange={(e) => setPaste(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && paste.trim()) openPasted();
                }}
                aria-label="Đường link hoặc mã bàn thí nghiệm"
              />
              <button className="btn min-h-[34px] px-2 text-xs" onClick={openPasted} disabled={!paste.trim()}>
                <Link2 size={13} /> Mở bàn
              </button>
            </div>
          </>
        )}
      </div>

      {share && (
        <div className="rounded-lg border border-emerald-600/60 bg-slate-950/80 p-2" role="dialog" aria-label="Gửi bàn thí nghiệm">
          <div className="mb-1 flex items-center gap-1">
            <b className="flex-1 truncate">Gửi bàn: <span {...NO_I18N}>{share.sc.name}</span></b>
            <button className="rounded p-1 hover:bg-slate-800" onClick={() => setShare(null)} aria-label="Đóng">
              <X size={14} />
            </button>
          </div>
          <p className="mb-1 text-[11px] text-slate-300">
            <b>Cách 1:</b> bạn mở camera điện thoại, quét mã này.
          </p>
          {share.img ? (
            <img src={share.img} alt={`Mã QR bàn ${isolate(share.sc.name)}`} className="mx-auto w-44 rounded bg-white p-1" />
          ) : (
            <p className="py-6 text-center text-slate-400">Đang tạo mã QR…</p>
          )}
          <p className="mb-1 mt-2 text-[11px] text-slate-300">
            <b>Cách 2:</b> sao chép đường link, dán vào Zalo / Messenger gửi cho bạn.
          </p>
          <button className="btn btn-primary min-h-[36px] w-full justify-center text-xs" onClick={() => copy(share.url)}>
            <Copy size={13} /> Sao chép đường link
          </button>
          <p className="mt-1 text-[10px] text-slate-500">Bạn mở link là thấy đúng bàn này (không cần đăng nhập). Hóa chất đã rót không được gửi kèm.</p>
        </div>
      )}
    </section>
  );
}
