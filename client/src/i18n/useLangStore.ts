/**
 * useLangStore.ts — Ngôn ngữ giao diện (Tiếng Việt mặc định / English).
 * Đầu vào: lựa chọn của người dùng ở nút VI/EN. Đầu ra: `lang` dùng chung cho bộ dịch DOM và các chỗ cần biết ngôn ngữ
 * (lời nhắc AI, giọng đọc). Lưu ở localStorage `atomix_lang` để mở lại trang vẫn giữ.
 */
import { create } from 'zustand';

export type Lang = 'vi' | 'en';

const STORAGE_KEY = 'atomix_lang';

function readInitial(): Lang {
  try {
    // Đường link ?lang=en (gửi cho giám khảo, đối tác nước ngoài) mở thẳng tiếng Anh và ghi nhớ
    const fromUrl = new URLSearchParams(window.location.search).get('lang');
    if (fromUrl === 'en' || fromUrl === 'vi') {
      localStorage.setItem(STORAGE_KEY, fromUrl);
      return fromUrl;
    }
    return localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'vi';
  } catch {
    return 'vi';
  }
}

interface LangState {
  lang: Lang;
  setLang: (lang: Lang) => void;
}

export const useLangStore = create<LangState>((set) => ({
  lang: readInitial(),
  setLang: (lang) => {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Trình duyệt chặn bộ nhớ (ẩn danh): vẫn đổi ngôn ngữ trong phiên hiện tại
      set({ lang });
      return;
    }
    set({ lang });
  }
}));

/** Ngôn ngữ hiện tại (đọc ngoài React). */
export const currentLang = (): Lang => useLangStore.getState().lang;
