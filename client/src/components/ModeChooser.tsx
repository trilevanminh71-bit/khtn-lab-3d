/**
 * components/ModeChooser.tsx — Màn hình mở đầu chọn chế độ:
 *  1) Thí nghiệm tự do (tủ dụng cụ, không chấm điểm) 2) Làm bài tập (24 bài chuẩn).
 * Chỉ dành cho học sinh / khách — giáo viên đăng nhập ở tab "Giáo viên" của sảnh và chỉ thấy Cổng giáo viên.
 * Hiện khi mới vào; sau đó đổi qua lại bằng nút "Thí nghiệm tự do" / "Làm bài tập" trên thanh trên cùng.
 * Bàn phím như mọi hộp thoại (useModalKeyboard): tiêu điểm vào hộp, Tab xoay vòng bên trong, Esc đóng.
 */
import { useEffect, useRef, useState } from 'react';
import { Boxes, ClipboardList, FlaskConical, History, X } from 'lucide-react';
import { useLabStore } from '../store/useLabStore';
import { useModalKeyboard } from './ModalShell';
import { listDrafts } from '../offline/db';
import { accountIdOf } from '../utils/accountKey';
import { latestResumable } from '../utils/resume';
import { openLesson } from '../utils/openLesson';
import { LessonText } from '../i18n/LessonText';
import type { LabPluginDef } from '../types/lab';

const st = useLabStore.getState;

export function ModeChooser() {
  const sandboxOn = useLabStore((s) => s.sandboxOn);
  const cardRef = useModalKeyboard<HTMLDivElement>(() => st().setModeChooser(false));
  // Bài làm dở mới nhất của ĐÚNG tài khoản đang đăng nhập (khách chưa có lớp → phải đăng nhập mới làm bài được)
  const session = useLabStore((s) => s.session);
  const plugins = useLabStore((s) => s.plugins);
  const [resume, setResume] = useState<LabPluginDef | null>(null);
  const resumeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!session) {
      setResume(null);
      return;
    }
    let live = true;
    void listDrafts(accountIdOf(session))
      .then((list) => {
        if (live) setResume(latestResumable(list, plugins)?.plugin ?? null);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [session, plugins]);
  useEffect(() => {
    // Nháp đọc xong sau khi hộp đã mở: chuyển tiêu điểm sang việc nên làm nhất
    if (resume && cardRef.current?.contains(document.activeElement)) resumeRef.current?.focus({ preventScroll: true });
  }, [resume, cardRef]);
  const choices = [
    {
      key: 'free',
      Icon: Boxes,
      title: 'Thí nghiệm tự do',
      text: 'Mở tủ dụng cụ, tự bày dụng cụ ra bàn 3D, lắp ghép và vận hành như đồ thật. Không chấm điểm.',
      run: () => st().setSandbox(true),
      cls: 'border-emerald-500/70 hover:bg-emerald-900/30'
    },
    {
      key: 'lesson',
      Icon: ClipboardList,
      title: 'Làm bài tập',
      text: '24 bài thí nghiệm chuẩn SGK: làm theo bước, đo số liệu, viết kết luận và nộp bài.',
      run: () => {
        st().setSandbox(false);
        // Làm bài tập bắt buộc có họ tên + lớp (để tự điền Phiếu báo cáo A4)
        if (!st().session) st().openLobby('student');
        // Vừa vào chưa chọn bài → mở ngay danh sách bài
        else if (!st().lessonPicked) st().openLessons(st().subject);
      },
      cls: 'border-sky-500/70 hover:bg-sky-900/30'
    }
  ];
  return (
    <div
      className="modal-backdrop fixed inset-0 z-[78] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mode-title"
    >
      <div ref={cardRef} tabIndex={-1} className="modal-card card relative max-h-full w-full max-w-3xl overflow-y-auto p-4 outline-none sm:p-6">
        <button
          className="absolute right-1 top-1 flex min-h-[40px] min-w-[40px] items-center justify-center rounded text-slate-400 hover:bg-slate-800"
          onClick={() => st().setModeChooser(false)}
          aria-label="Đóng, giữ chế độ hiện tại"
          title="Đóng"
        >
          <X size={18} />
        </button>
        <h1 id="mode-title" className="text-center text-xl font-bold">
          <FlaskConical size={22} className="mr-1.5 inline align-[-3px] text-emerald-500" aria-hidden="true" />
          Chọn cách làm
        </h1>
        <p className="mb-4 text-center text-sm text-slate-400">
          Đổi qua lại bất cứ lúc nào bằng nút "Thí nghiệm tự do" / "Làm bài tập" ở góc trên.
        </p>
        {resume && (
          <button
            ref={resumeRef}
            type="button"
            className="btn-primary mb-3 min-h-[52px] w-full justify-center"
            onClick={() => {
              st().setModeChooser(false);
              st().setSandbox(false);
              void openLesson(resume.id);
            }}
          >
            <History size={18} className="shrink-0" aria-hidden="true" />
            <span className="min-w-0 text-left">
              <span>Làm tiếp: </span>
              <LessonText plugin={resume} text={resume.shortTitle} />
            </span>
          </button>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {choices.map(({ key, Icon, title, text, run, cls }) => (
            <button
              key={key}
              data-autofocus={key === 'lesson' ? true : undefined}
              className={`flex min-h-[150px] flex-col items-center gap-2 rounded-xl border-2 p-4 text-center transition ${cls} ${key === 'free' && sandboxOn ? 'ring-2 ring-emerald-400' : ''}`}
              onClick={() => {
                st().setModeChooser(false);
                run();
              }}
            >
              <Icon size={36} />
              <span className="text-base font-bold">{title}</span>
              <span className="text-xs text-slate-300">{text}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
