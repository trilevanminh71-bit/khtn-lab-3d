/**
 * utils/mobile.ts — Hook dò kích thước màn hình và thiết bị cảm ứng cho bố cục đáp ứng (mobile/tablet).
 */
import { useEffect, useState } from 'react';

function readMedia(query: string): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(query).matches;
}

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => readMedia(query));

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(query);
    setMatches(mq.matches);
    const onChange = (e: MediaQueryListEvent): void => setMatches(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}

/** Khung nhìn nhỏ (< lg: < 1024px) — bao gồm mobile dọc (390×844) và mobile ngang (844×390) */
export function useIsSmallViewport(): boolean {
  return useMediaQuery('(max-width: 1023px)');
}

/** Thiết bị cảm ứng (pointer: coarse) hoặc màn hình nhỏ (< 1024px) */
export function useIsTouchOrMobile(): boolean {
  return useMediaQuery('(pointer: coarse), (max-width: 1023px)');
}
